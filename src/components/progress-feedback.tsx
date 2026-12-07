"use client";

import { useAccount } from "@/components/account-state";

export function ProgressFeedback({ showImport = false }: { showImport?: boolean }) {
  const { user, pending, error, legacyCount, importProgress } = useAccount();
  if (!pending && !error && !(showImport && user && legacyCount)) return null;
  return (
    <div className="mt-3 text-sm">
      {pending ? <p role="status" className="text-slate-500">正在保存学习进度…</p> : null}
      {error ? <p role="alert" className="text-red-700">{error}</p> : null}
      {showImport && user && legacyCount ? (
        <button type="button" disabled={pending} className="text-blue-700 underline disabled:opacity-50"
          onClick={() => {
            if (confirm(`将此浏览器的 ${legacyCount} 节旧进度导入 ${user.email}？`)) void importProgress();
          }}>
          导入本机旧进度（{legacyCount} 节）
        </button>
      ) : null}
    </div>
  );
}
