import { NextRequest } from "next/server";
import { buildTeacherSystemPrompt, type ChatMessage } from "@/lib/agent";
import { digestToText, type TeachingDigest } from "@/lib/teaching-digest";
import { streamChat } from "@/lib/llm";
import { LEARNING_SUMMARY_PATH, type LearningSummary } from "@/lib/learning-contract";
import { learningSummaryToText } from "@/lib/learning-summary";
import { getServerAccount, requestAccountWorker } from "@/lib/account-server";
import { CLASSROOM_PATH, type ClassroomSnapshot } from "@/lib/classroom-contract";
import type { ProjectBoard } from "@/lib/project";
import type { TaskBoard } from "@/lib/task";
import type { QuizSession, QuizResponse } from "@/lib/quiz";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const account = await getServerAccount(req.headers);
  if (!account) return Response.json({ error: "账号服务暂不可用" }, { status: 503 });
  if (account.user?.role !== "teacher") return Response.json({ error: "需要教师账号" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as
    | { messages?: ChatMessage[]; digest?: TeachingDigest }
    | null;

  const messages = (body?.messages ?? []).filter(
    (m) =>
      (m.role === "user" || m.role === "assistant") &&
      typeof m.content === "string" &&
      m.content.trim().length > 0,
  );

  if (messages.length === 0) {
    return Response.json({ error: "没有收到消息内容" }, { status: 400 });
  }

  const [cloudResponse, ...classroomResponses] = await Promise.all([
    requestAccountWorker(LEARNING_SUMMARY_PATH, { headers: req.headers }),
    ...["projects", "tasks", "quiz"].map((kind) => requestAccountWorker(`${CLASSROOM_PATH}?kind=${kind}`, { headers: req.headers })),
  ]);
  if (!cloudResponse.ok) return Response.json({ error: "线上学情暂不可用，请稍后重试" }, { status: 503 });
  const cloudSummary: LearningSummary = await cloudResponse.json();
  if (classroomResponses.some((response) => !response.ok)) return Response.json({ error: "线上课堂数据暂不可用，请稍后重试" }, { status: 503 });
  const [projects, tasks, quiz] = await Promise.all(classroomResponses.map((response) => response.json())) as ClassroomSnapshot[];
  const projectBoard = projects.shared.data as ProjectBoard | null;
  const taskBoard = tasks.shared.data as TaskBoard | null;
  const session = quiz.shared.data as QuizSession | null;
  const lines = ["【线上课堂数据，范围为整个平台】"];
  for (const project of (projectBoard?.projects ?? []).slice(0, 30)) {
    lines.push(`项目：${project.title}，${project.published ? "已发布" : "草稿"}，里程碑 ${project.milestones.length} 个`);
    for (const student of projects.students.slice(0, 100)) {
      const record = student.document.data as ProjectBoard | null;
      const progress = record?.progress?.[project.id];
      const submissions = (record?.submissions ?? []).filter((item) => item.projectId === project.id);
      if (progress || submissions.length) lines.push(`- ${student.email}：完成 ${Object.values(progress ?? {}).filter((item) => item.done).length} 个里程碑，提交 ${submissions.length} 份作品`);
    }
  }
  for (const task of (taskBoard?.tasks ?? []).slice(0, 30)) {
    lines.push(`预习任务：${task.title}，共 ${task.sectionIds.length} 节`);
    for (const student of tasks.students.slice(0, 100)) {
      const record = student.document.data as TaskBoard | null;
      const count = record?.completions?.[task.id]?.length ?? 0;
      const questions = (record?.questions ?? []).filter((item) => item.taskId === task.id);
      if (count || questions.length) lines.push(`- ${student.email}：完成 ${count} 节，疑问 ${questions.map((item) => item.text.slice(0, 300)).join("；") || "无"}`);
    }
  }
  if (session) {
    const responses = quiz.students.flatMap((student) => {
      const record = student.document.data as { code?: string; createdAt?: number; response?: QuizResponse } | null;
      return record?.code === session.code && record.createdAt === session.createdAt && record.response ? [{ email: student.email, ...record.response }] : [];
    });
    lines.push(`课堂快测：${session.title}，${session.status === "open" ? "进行中" : "已结束"}，${responses.length} 人提交`);
    for (const response of responses.slice(0, 100)) lines.push(`- ${response.email}：${response.score}/${response.total}`);
  }
  const digestText = [learningSummaryToText(cloudSummary), lines.join("\n"), body?.digest ? digestToText(body.digest) : ""].join("\n\n");

  return streamChat({
    system: buildTeacherSystemPrompt(digestText),
    messages,
    sources: body?.digest ? ["线上账号学情与课堂记录", "本机教学记录"] : ["线上账号学情与课堂记录"],
  });
}
