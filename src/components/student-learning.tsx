"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { accountRequest } from "@/components/account-state";
import { loadHomeworkBoard } from "@/lib/homework";
import { LEARNING_PATH, learningChange, type LearningChange, type LearningSnapshot } from "@/lib/learning-contract";

const Context = createContext<{
  records: LearningSnapshot["records"];
  pending: boolean;
  save: (change: LearningChange) => Promise<boolean>;
} | null>(null);

function legacyChanges(): LearningChange[] {
  try {
    const diagnostics: unknown = JSON.parse(localStorage.getItem("et.diagnostics.v1") ?? "[]");
    const board = loadHomeworkBoard();
    const candidates: unknown[] = [
      ...(Array.isArray(diagnostics) ? diagnostics.map((record) => ({ action: "diagnostic", record })) : []),
      ...board.practice.map((record) => ({ action: "practice", record })),
      ...board.submissions.flatMap(({ student, ...submission }) => {
        const homework = board.homeworks.find((item) => item.id === submission.homeworkId);
        return student === "本机学生" && homework ? [{ action: "submission", record: { homework, submission } }] : [];
      }),
    ];
    return candidates.flatMap((candidate) => {
      const parsed = learningChange.safeParse(candidate);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}

export function StudentLearning({ userId, children }: { userId: string; children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<LearningSnapshot | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [legacy, setLegacy] = useState<LearningChange[]>([]);
  const busy = useRef(false);
  const importedKey = "et.learning-imported.v1";

  useEffect(() => {
    let active = true;
    accountRequest<LearningSnapshot>(LEARNING_PATH).then((data) => {
      if (!active) return;
      if (data.userId !== userId) throw new Error("当前账号已切换，请刷新页面");
      setSnapshot(data);
      setError("");
      try {
        if (!localStorage.getItem(importedKey)) setLegacy(legacyChanges());
      } catch { /* Cloud records do not depend on browser storage. */ }
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [userId, retry]);

  async function persist(changes: LearningChange[]) {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      for (const change of changes) {
        setSnapshot(await accountRequest<LearningSnapshot>(LEARNING_PATH, { userId, change }));
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请重试。");
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const retryNotice = error && (
    <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
      {error}{" "}
      {!snapshot && <button className="underline" onClick={() => setRetry((value) => value + 1)}>重新加载</button>}
    </p>
  );

  return (
    <>
      {retryNotice}
      {snapshot ? (
        <Context.Provider value={{ records: snapshot.records, pending, save: (change) => persist([change]) }}>
          {legacy.length > 0 && (
            <div className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
              本浏览器有 {legacy.length} 条旧学习记录。如果这些记录属于你，可以导入当前账号。
              <button className="ml-2 underline" disabled={pending} onClick={async () => {
                if (!confirm("确认这些旧学习记录属于当前登录的账号？") || !await persist(legacy)) return;
                try { localStorage.setItem(importedKey, "1"); } catch { /* Records are already saved. */ }
                setLegacy([]);
              }}>导入学习记录</button>
            </div>
          )}
          {children}
        </Context.Provider>
      ) : !error && <p role="status" className="p-4 text-sm text-slate-500">正在加载账号学习记录…</p>}
    </>
  );
}

export function useStudentLearning() {
  const value = useContext(Context);
  if (!value) throw new Error("StudentLearning is missing");
  return value;
}
