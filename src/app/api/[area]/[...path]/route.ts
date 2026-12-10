import { LEARNING_BODY_LIMIT, LEARNING_PATH, LEARNING_STUDENTS_PATH } from "@/lib/learning-contract";
import { requestAccountWorker } from "@/lib/account-server";
import { ACCOUNT_PATH, PROGRESS_PATH, SEND_CODE_PATH, SIGN_IN_PATH, SIGN_OUT_PATH } from "@/lib/account-contract";
import { CLASSROOM_BODY_LIMIT, CLASSROOM_PATH } from "@/lib/classroom-contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowed = new Set([
  `GET ${LEARNING_PATH}`, `POST ${LEARNING_PATH}`,
  `GET ${LEARNING_STUDENTS_PATH}`,
  `GET ${CLASSROOM_PATH}`, `POST ${CLASSROOM_PATH}`,
  `GET ${ACCOUNT_PATH}`, "GET /api/account/health",
  `POST ${PROGRESS_PATH}`, `POST ${SEND_CODE_PATH}`, `POST ${SIGN_IN_PATH}`, `POST ${SIGN_OUT_PATH}`,
]);

async function forward(request: Request) {
  const path = new URL(request.url).pathname;
  if (!allowed.has(`${request.method} ${path}`)) return Response.json({ error: "接口不存在" }, { status: 404 });
  let body: ArrayBuffer | undefined;
  if (request.method === "POST") {
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return Response.json({ error: "请求格式无效" }, { status: 415 });
    }
    // Cap the body before forwarding it to the account service.
    const reader = request.body?.getReader();
    const bytes = new Uint8Array(path === CLASSROOM_PATH ? CLASSROOM_BODY_LIMIT : path === LEARNING_PATH ? LEARNING_BODY_LIMIT : 4096);
    let length = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (length + value.length > bytes.length) {
          await reader.cancel();
          return Response.json({ error: "请求内容过长" }, { status: 413 });
        }
        bytes.set(value, length);
        length += value.length;
      }
    }
    body = bytes.slice(0, length).buffer;
  }
  return requestAccountWorker(path + new URL(request.url).search, { method: request.method, headers: request.headers, body });
}

export { forward as GET, forward as POST };
