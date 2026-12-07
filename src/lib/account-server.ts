import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ACCOUNT_PATH, type AccountSnapshot } from "@/lib/account-contract";

export async function requestAccountWorker(path: string, request: {
  method?: string;
  headers: Headers;
  body?: ArrayBuffer;
}): Promise<Response> {
  const worker = process.env.ACCOUNT_WORKER_URL;
  const secret = process.env.PROXY_SHARED_SECRET;
  const origin = process.env.APP_ORIGIN;
  const noCache = { "Cache-Control": "no-store" };
  if (!worker || !secret || !origin) {
    return Response.json({ error: "账号服务尚未配置" }, { status: 503, headers: noCache });
  }
  const upstreamHeaders = new Headers({ "x-pbl-proxy-secret": secret });
  for (const name of ["cookie", "content-type", "origin", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) upstreamHeaders.set(name, value);
  }
  if (request.method === "POST" && upstreamHeaders.get("origin") !== origin) {
    return Response.json({ error: "请求来源不符合站点配置" }, { status: 403, headers: noCache });
  }
  try {
    const upstream = await fetch(new URL(path, worker), {
      method: request.method ?? "GET",
      headers: upstreamHeaders,
      body: request.body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    const responseHeaders = new Headers(noCache);
    responseHeaders.set("Content-Type", upstream.headers.get("content-type") ?? "application/json");
    for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("Set-Cookie", cookie);
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ error: "暂时无法连接账号服务" }, { status: 503, headers: noCache });
  }
}

export async function getServerAccount(requestHeaders: Headers): Promise<AccountSnapshot | null> {
  if (!requestHeaders.has("cookie")) return { user: null, completedSections: [] };
  const response = await requestAccountWorker(ACCOUNT_PATH, { headers: requestHeaders });
  return response.ok ? response.json() : null;
}

export async function requirePageAccount(area: "student" | "teacher") {
  const snapshot = await getServerAccount(new Headers(await headers()));
  if (!snapshot?.user) redirect("/login");
  if (area === "teacher" && snapshot.user.role !== "teacher") redirect("/student");
  return snapshot.user;
}
