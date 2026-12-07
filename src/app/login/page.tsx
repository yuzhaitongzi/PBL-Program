"use client";

import { useState, type FormEvent } from "react";
import { accountRequest } from "@/components/account-state";
import { ACCOUNT_PATH, SEND_CODE_PATH, SIGN_IN_PATH, type AccountRole, type AccountSnapshot } from "@/lib/account-contract";

export default function LoginPage() {
  const [role, setRole] = useState<AccountRole | null>(null);
  const [email, setEmail] = useState("");
  const [recipient, setRecipient] = useState("");
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function resetVerification() {
    setRecipient("");
    setOtp("");
    setNotice("");
    setError("");
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (pending || !role) return;
    const signingIn = !!recipient && !!event;
    const address = (recipient || email).trim().toLowerCase();
    setPending(true);
    setError("");
    setNotice("");
    let verified = false;
    try {
      if (signingIn) {
        await accountRequest(SIGN_IN_PATH, { email: address, otp, role });
        verified = true;
        const { user } = await accountRequest<AccountSnapshot>(ACCOUNT_PATH);
        if (!user) throw new Error("浏览器未保存登录状态，请检查 Cookie 设置后重试。");
        window.location.replace(role === "teacher" && user.role === "teacher" ? "/teacher" : "/student");
      } else {
        await accountRequest(SEND_CODE_PATH, { email: address, type: "sign-in", role });
        setRecipient(address);
        setOtp("");
        setNotice("验证码已发送，10 分钟内有效。");
      }
    } catch (err) {
      setError(signingIn && !verified ? "登录未完成，请确认验证码正确且仍有效，或重新获取验证码。" :
        err instanceof Error ? err.message : "发送失败，请稍后重试。");
    } finally {
      setPending(false);
    }
  }

  const field = "mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base outline-none focus:border-blue-500";
  return (
    <section className="mx-auto mt-4 max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:mt-10 sm:p-8">
      <h1 className="text-xl font-semibold text-slate-900">邮箱登录</h1>
      {!role ? (
        <fieldset className="mt-5">
          <legend className="text-sm text-slate-600">请选择登录身份</legend>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setRole("student")}
              className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-4 text-sm font-medium text-blue-800 hover:bg-blue-100">
              学生登录
            </button>
            <button type="button" onClick={() => setRole("teacher")}
              className="rounded-xl border border-slate-200 px-3 py-4 text-sm font-medium text-slate-800 hover:bg-slate-50">
              教师登录
            </button>
          </div>
        </fieldset>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-700">{role === "teacher" ? "教师登录" : "学生登录"}</p>
            <button type="button" disabled={pending} className="text-sm text-blue-700 hover:underline" onClick={() => {
              resetVerification();
              setRole(null);
            }}>更换身份</button>
          </div>
          {role === "teacher" ? <p className="text-sm text-slate-600">请使用已登记的教师邮箱。</p> : null}
          {recipient ? (
            <>
              <p className="break-all text-sm text-slate-600">收件邮箱 {recipient}</p>
              <label className="block text-sm font-medium">
                六位验证码
                <input className={field} value={otp} autoComplete="one-time-code" inputMode="numeric"
                  pattern="[0-9]{6}" required maxLength={6} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))} />
              </label>
            </>
          ) : (
            <label className="block text-sm font-medium">
              邮箱地址
              <input className={field} type="email" autoComplete="email" value={email} required
                maxLength={254} onChange={(event) => setEmail(event.target.value)} />
            </label>
          )}
          <button disabled={pending} className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">
            {pending ? "处理中…" : recipient ? "验证并登录" : "发送验证码"}
          </button>
          {recipient ? (
            <div className="flex justify-between gap-3 text-sm text-blue-700">
              <button type="button" disabled={pending} onClick={resetVerification}>更换邮箱</button>
              <button type="button" disabled={pending} onClick={() => void submit()}>重新发送</button>
            </div>
          ) : null}
          {notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        </form>
      )}
    </section>
  );
}
