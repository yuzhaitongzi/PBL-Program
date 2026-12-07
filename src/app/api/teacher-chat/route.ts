import { NextRequest } from "next/server";
import { buildTeacherSystemPrompt, type ChatMessage } from "@/lib/agent";
import { digestToText, type TeachingDigest } from "@/lib/teaching-digest";
import { streamChat } from "@/lib/llm";
import { LEARNING_SUMMARY_PATH, type LearningSummary } from "@/lib/learning-contract";
import { learningSummaryToText } from "@/lib/learning-summary";
import { getServerAccount, requestAccountWorker } from "@/lib/account-server";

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

  const cloudResponse = await requestAccountWorker(LEARNING_SUMMARY_PATH, { headers: req.headers });
  if (!cloudResponse.ok) return Response.json({ error: "线上学情暂不可用，请稍后重试" }, { status: 503 });
  const cloudSummary: LearningSummary = await cloudResponse.json();
  const digestText = [learningSummaryToText(cloudSummary), body?.digest ? digestToText(body.digest) : ""].join("\n\n");

  return streamChat({
    system: buildTeacherSystemPrompt(digestText),
    messages,
    sources: body?.digest ? ["线上账号学情", "本机教学记录"] : ["线上账号学情"],
  });
}
