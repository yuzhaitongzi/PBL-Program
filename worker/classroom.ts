import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import type { AccountUser } from "../src/lib/account-contract";
import type { ClassroomDocument, ClassroomKind } from "../src/lib/classroom-contract";

const kindSchema = z.enum(["projects", "tasks", "homework", "quiz"]);
const bodySchema = z.object({
  kind: kindSchema,
  scope: z.enum(["shared", "personal", "evaluation"]),
  revision: z.number().int().nonnegative(),
  userId: z.string().min(1).max(200),
  data: z.unknown(),
});
const object = z.record(z.string(), z.unknown());
const arrays = z.array(object).max(500);
const definitions = {
  projects: z.object({ projects: arrays }),
  tasks: z.object({ tasks: arrays }),
  homework: z.object({ homeworks: arrays }),
  quiz: z.object({ code: z.string().regex(/^\d{6}$/), createdAt: z.number(), title: z.string(),
    chapterIds: z.array(z.string()), questions: arrays, status: z.enum(["open", "closed"]), responses: arrays }).nullable(),
};
const personal = {
  projects: z.object({ progress: object, submissions: arrays, evaluations: arrays }),
  tasks: z.object({ completions: object, questions: arrays }),
  homework: z.never(),
  quiz: z.object({ code: z.string().regex(/^\d{6}$/), createdAt: z.number(), response: z.object({
    id: z.string(), student: z.string(), answers: z.record(z.string(), z.string()),
    submittedAt: z.number(), score: z.number(), total: z.number(),
  }) }),
};
const empty = (): ClassroomDocument => ({ revision: 0, data: null });

async function document(db: D1Database, kind: string, owner: string): Promise<ClassroomDocument> {
  const row = await db.prepare("SELECT revision, payload FROM classroom_document WHERE kind = ? AND owner_id = ?")
    .bind(kind, owner).first<{ revision: number; payload: string }>();
  return row ? { revision: row.revision, data: JSON.parse(row.payload) } : empty();
}

export async function readClassroom(db: D1Database, user: AccountUser, kindInput: string | null) {
  const parsed = kindSchema.safeParse(kindInput);
  if (!parsed.success) return null;
  const kind: ClassroomKind = parsed.data;
  const [shared, personal, evaluation, rows, evaluations] = await Promise.all([
    document(db, kind, "shared"),
    document(db, kind, user.id),
    document(db, kind, `evaluation:${user.id}`),
    user.role === "teacher" ? db.prepare(`SELECT d.owner_id, d.revision, d.payload, u.email
      FROM classroom_document d JOIN "user" u ON u.id = d.owner_id
      WHERE d.kind = ? ORDER BY u.email`).bind(kind).all<{ owner_id: string; revision: number; payload: string; email: string }>() : null,
    user.role === "teacher" ? db.prepare("SELECT owner_id, revision, payload FROM classroom_document WHERE kind = ? AND owner_id LIKE 'evaluation:%'")
      .bind(kind).all<{ owner_id: string; revision: number; payload: string }>() : null,
  ]);
  if (user.role !== "teacher" && kind === "projects" && shared.data && typeof shared.data === "object") {
    const value = shared.data as { projects?: { published?: boolean }[] };
    shared.data = { ...value, projects: (value.projects ?? []).filter((project) => project.published) };
  }
  const byOwner = new Map((evaluations?.results ?? []).map((row) => [row.owner_id, { revision: row.revision, data: JSON.parse(row.payload) }]));
  return { shared, personal, evaluation, students: (rows?.results ?? []).map((row) => ({
    userId: row.owner_id, email: row.email,
    document: { revision: row.revision, data: JSON.parse(row.payload) },
    evaluation: byOwner.get(`evaluation:${row.owner_id}`) ?? empty(),
  })) };
}

export async function writeClassroom(db: D1Database, user: AccountUser, input: unknown) {
  const result = bodySchema.safeParse(input);
  if (!result.success) return { status: 400, error: "教学数据格式无效" };
  const { kind, scope, revision, userId, data } = result.data;
  let storedData = data;
  if (scope === "shared" && userId !== user.id) return { status: 403, error: "账号已切换，请刷新页面" };
  if ((scope === "shared" || scope === "evaluation") && user.role !== "teacher") return { status: 403, error: "需要教师账号" };
  if (scope === "personal" && userId !== user.id) return { status: 403, error: "账号已切换，请刷新页面" };
  if (scope === "evaluation" && kind !== "projects") return { status: 400, error: "评价类型无效" };
  if (scope === "shared" && !definitions[kind].safeParse(data).success) return { status: 400, error: "发布内容格式无效" };
  if (scope === "personal" && !personal[kind].safeParse(data).success) return { status: 400, error: "学生记录格式无效" };
  if (scope === "evaluation" && (!arrays.safeParse(data).success || !await db.prepare('SELECT id FROM "user" WHERE id = ?').bind(userId).first())) {
    return { status: 400, error: "学生评价格式无效" };
  }
  if (kind === "quiz" && scope === "personal") {
    const current = await document(db, "quiz", "shared");
    const session = definitions.quiz.safeParse(current.data);
    const response = personal.quiz.safeParse(data);
    if (!session.success || !session.data || session.data.status !== "open" || !response.success || response.data.code !== session.data.code || response.data.createdAt !== session.data.createdAt) {
      return { status: 400, error: "快测已结束或已更换，请刷新页面" };
    }
    const existing = await document(db, "quiz", user.id);
    const old = personal.quiz.safeParse(existing.data);
    if (old.success && old.data.code === response.data.code && old.data.createdAt === response.data.createdAt) return { status: 400, error: "本次快测已提交" };
    const questions = z.array(z.object({ questionId: z.string(), answer: z.string() })).max(50).safeParse(session.data.questions);
    if (!questions.success || questions.data.length === 0) return { status: 400, error: "快测题目无效" };
    const score = questions.data.filter((question) => {
      const answer = response.data.response.answers[question.questionId] ?? "";
      return answer !== "" && answer.trim().toUpperCase() === question.answer.trim().toUpperCase();
    }).length;
    storedData = { ...response.data, response: { ...response.data.response, student: user.email,
      submittedAt: Date.now(), score, total: questions.data.length } };
  }
  const owner = scope === "shared" ? "shared" : scope === "evaluation" ? `evaluation:${userId}` : user.id;
  const payload = JSON.stringify(storedData);
  if (!payload || payload.length > 3_500_000) return { status: 413, error: "内容过大，请减少图片或使用作品链接" };
  const row = revision === 0
    ? await db.prepare("INSERT OR IGNORE INTO classroom_document (kind, owner_id, revision, payload) VALUES (?, ?, 1, ?) RETURNING revision").bind(kind, owner, payload).first()
    : await db.prepare("UPDATE classroom_document SET payload = ?, revision = revision + 1 WHERE kind = ? AND owner_id = ? AND revision = ? RETURNING revision").bind(payload, kind, owner, revision).first();
  if (!row) return { status: 409, error: "数据已更新，请重试" };
  return { status: 200, revision: revision + 1 };
}
