import type { D1Database } from "@cloudflare/workers-types";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { chapters } from "../src/content/course";
import {
  ACCOUNT_PATH, PROGRESS_PATH, SEND_CODE_PATH, SIGN_IN_PATH, SIGN_OUT_PATH,
  type AccountRole, type AccountUser,
} from "../src/lib/account-contract";

import { LEARNING_PATH, LEARNING_SUMMARY_PATH, LEARNING_STUDENTS_PATH } from "../src/lib/learning-contract";
import { readLearning, readStudents, saveLearning, summarizeLearning } from "./learning";
import { CLASSROOM_PATH } from "../src/lib/classroom-contract";
import { readClassroom, writeClassroom } from "./classroom";

type Env = {
  DB: D1Database;
  APP_ORIGIN: string;
  BETTER_AUTH_SECRET: string;
  PROXY_SHARED_SECRET: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  TEACHER_EMAILS?: string;
};

const sectionIds = new Set(chapters.flatMap((c) => c.sections.map((s) => s.id)));
const DAY = 86_400_000;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function roleForEmail(env: Env, email: string): AccountRole {
  const teachers = (env.TEACHER_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase());
  return teachers.includes(email) ? "teacher" : "student";
}

function makeAuth(
  env: Env,
  loginRole: AccountRole = "student",
  reportDeliveryFailure?: (error: string) => void,
) {
  return betterAuth({
    database: env.DB,
    baseURL: env.APP_ORIGIN,
    secret: env.BETTER_AUTH_SECRET,
    session: {
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 24 * 14,
      additionalFields: {
        loginRole: { type: "string", defaultValue: "student", input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async () => ({ data: { loginRole } }),
        },
      },
    },
    rateLimit: { enabled: false },
    logger: { disabled: true },
    plugins: [emailOTP({
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: "encrypted",
      async sendVerificationOTP({ email, otp }) {
        const result = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: env.EMAIL_FROM,
            to: [email],
            subject: "电工技术 PBL 平台登录验证码",
            text: `你的登录验证码是 ${otp}，10 分钟内有效。请勿向他人透露验证码。`,
          }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => null);
        if (result?.status === 403 && /@resend\.dev\s*>?\s*$/i.test(env.EMAIL_FROM ?? "")) {
          reportDeliveryFailure?.("当前使用 Resend 测试发件地址，只能向注册 Resend 的邮箱发送验证码。给其他邮箱发信需要先验证发件域名。");
        } else if (!result?.ok) {
          reportDeliveryFailure?.("验证码邮件发送失败，请稍后重试。");
        }
      },
    })],
  });
}

async function takeQuota(db: D1Database, bucket: string, now: number, duration: number, limit: number) {
  const entry = await db.prepare(`
    INSERT INTO email_send_limit (bucket, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET
      count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END,
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
    WHERE expires_at <= ? OR count < ?
    RETURNING count
  `).bind(bucket, now + duration, now, now, now, limit).first();
  return entry !== null;
}

async function completedSections(db: D1Database, userId: string) {
  const result = await db.prepare("SELECT section_id FROM section_progress WHERE user_id = ? ORDER BY section_id")
    .bind(userId).all<{ section_id: string }>();
  return result.results.map((row) => row.section_id);
}

async function handle(request: Request, env: Env) {
  if (!env.PROXY_SHARED_SECRET || request.headers.get("x-pbl-proxy-secret") !== env.PROXY_SHARED_SECRET) {
    return json({ error: "禁止访问" }, 403);
  }
  const path = new URL(request.url).pathname;
  if (path === "/api/account/health" && request.method === "GET") {
    await env.DB.prepare("SELECT id FROM \"user\" LIMIT 1").first();
    return json({ ok: true });
  }
  if (request.method === "POST" && request.headers.get("origin") !== env.APP_ORIGIN) {
    return json({ error: "请求来源不符合站点配置" }, 403);
  }
  if (request.method === "POST" && (path === SEND_CODE_PATH || path === SIGN_IN_PATH || path === SIGN_OUT_PATH)) {
    let loginRole: AccountRole = "student";
    if (path !== SIGN_OUT_PATH) {
      const body = await request.clone().json().catch(() => null) as {
        email?: unknown;
        type?: unknown;
        role?: unknown;
      } | null;
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: "请输入有效的邮箱地址" }, 400);
      }
      if (body?.role !== undefined && body.role !== "student" && body.role !== "teacher") {
        return json({ error: "请选择登录身份" }, 400);
      }
      if (body?.role === "teacher" && roleForEmail(env, email) !== "teacher") {
        return json({ error: "此邮箱无法使用教师入口，请确认教师邮箱或选择学生登录。" }, 403);
      }
      if (path === SIGN_IN_PATH && body?.role === "teacher") loginRole = "teacher";
      if (path === SEND_CODE_PATH) {
        if (body?.type !== "sign-in") return json({ error: "无效的验证码用途" }, 400);
        if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return json({ error: "发信服务尚未配置" }, 503);
        const now = Date.now();
        const domain = new TextEncoder().encode(email);
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", domain)),
          (byte) => byte.toString(16).padStart(2, "0")).join("");
        await env.DB.prepare("DELETE FROM email_send_limit WHERE expires_at <= ?").bind(now).run();
        if (!await takeQuota(env.DB, `recipient:${hash}`, now, 60_000, 1)) {
          return json({ error: "请间隔 60 秒后再发送验证码" }, 429);
        }
        if (!await takeQuota(env.DB, "daily", now, DAY - now % DAY, 100)) {
          return json({ error: "今天的验证码发送额度已用完" }, 429);
        }
      }
    }
    let deliveryError: string | undefined;
    const auth = makeAuth(env, loginRole, (error) => { deliveryError = error; });
    const response = await auth.handler(new Request(new URL(path, env.APP_ORIGIN), request));
    return response.ok && deliveryError ? json({ error: deliveryError }, 502) : response;
  }
  if (![ACCOUNT_PATH, PROGRESS_PATH, LEARNING_PATH, LEARNING_SUMMARY_PATH, LEARNING_STUDENTS_PATH, CLASSROOM_PATH].includes(path)) return json({ error: "接口不存在" }, 404);

  const session = await makeAuth(env).api.getSession({ headers: request.headers, query: { disableRefresh: true } });
  const email = session?.user.email.toLowerCase();
  const teacherSession = session?.session.loginRole === "teacher" && email && roleForEmail(env, email) === "teacher";
  const user: AccountUser | null = session && email && session.user.emailVerified
    ? { id: session.user.id, email, role: teacherSession ? "teacher" : "student" }
    : null;
  if (path === ACCOUNT_PATH && request.method === "GET") {
    return json({ user, completedSections: user ? await completedSections(env.DB, user.id) : [] });
  }
  if (!user) return json({ error: "请重新登录后继续" }, 401);
  if (path === CLASSROOM_PATH && request.method === "GET") {
    const snapshot = await readClassroom(env.DB, user, new URL(request.url).searchParams.get("kind"));
    return snapshot ? json(snapshot) : json({ error: "教学类型无效" }, 400);
  }
  if (path === CLASSROOM_PATH && request.method === "POST") {
    const result = await writeClassroom(env.DB, user, await request.json().catch(() => null));
    return json(result, result.status);
  }
  if (path === LEARNING_SUMMARY_PATH && request.method === "GET") {
    return user.role === "teacher" ? json(await summarizeLearning(env.DB)) : json({ error: "需要教师账号" }, 403);
  }
  if (path === LEARNING_STUDENTS_PATH && request.method === "GET") {
    return user.role === "teacher" ? json(await readStudents(env.DB)) : json({ error: "需要教师账号" }, 403);
  }
  if (path === LEARNING_PATH && request.method === "GET") return json(await readLearning(env.DB, user.id));
  if (path === LEARNING_PATH && request.method === "POST") {
    const body = await request.json().catch(() => null);
    if (body?.userId !== user.id) return json({ error: "当前账号已切换，请刷新页面" }, 409);
    if (!await saveLearning(env.DB, user.id, body.change)) return json({ error: "学习记录格式无效" }, 400);
    return json(await readLearning(env.DB, user.id));
  }
  if (path !== PROGRESS_PATH || request.method !== "POST") {
    return json({ error: "请求方法不支持" }, 405);
  }
  const body = await request.json().catch(() => null) as {
    userId?: unknown; action?: unknown; sectionId?: unknown; completed?: unknown; sectionIds?: unknown;
  } | null;
  if (body?.userId !== user.id) return json({ error: "当前账号已切换，请刷新页面" }, 409);
  if (body.action === "mark" && typeof body.sectionId === "string" &&
      sectionIds.has(body.sectionId) && typeof body.completed === "boolean") {
    if (body.completed) {
      await env.DB.prepare("INSERT OR IGNORE INTO section_progress VALUES (?, ?, ?)")
        .bind(user.id, body.sectionId, Date.now()).run();
    } else {
      await env.DB.prepare("DELETE FROM section_progress WHERE user_id = ? AND section_id = ?")
        .bind(user.id, body.sectionId).run();
    }
  } else if (body.action === "reset") {
    await env.DB.prepare("DELETE FROM section_progress WHERE user_id = ?").bind(user.id).run();
  } else if (body.action === "import" && Array.isArray(body.sectionIds) &&
      body.sectionIds.length <= sectionIds.size &&
      body.sectionIds.every((id) => typeof id === "string" && sectionIds.has(id))) {
    const unique = [...new Set<string>(body.sectionIds)];
    if (unique.length) {
      await env.DB.batch(unique.map((id) => env.DB.prepare(
        "INSERT OR IGNORE INTO section_progress VALUES (?, ?, ?)",
      ).bind(user.id, id, Date.now())));
    }
  } else {
    return json({ error: "学习进度参数无效" }, 400);
  }
  return json({ completedSections: await completedSections(env.DB, user.id) });
}

export default {
  async fetch(request: Request, env: Env) {
    try {
      return await handle(request, env);
    } catch {
      return json({ error: "账号服务暂不可用，请稍后重试" }, 503);
    }
  },
};
