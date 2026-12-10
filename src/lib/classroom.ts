"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/account-state";
import { CLASSROOM_PATH, type ClassroomDocument, type ClassroomKind, type ClassroomSnapshot } from "@/lib/classroom-contract";

type Update = (data: unknown) => unknown;
const emptyDoc = (): ClassroomDocument => ({ revision: 0, data: null });
const emptySnapshot = (): ClassroomSnapshot => ({ shared: emptyDoc(), personal: emptyDoc(), evaluation: emptyDoc(), students: [] });

async function fetchSnapshot(kind: ClassroomKind): Promise<ClassroomSnapshot> {
  const response = await fetch(`${CLASSROOM_PATH}?kind=${kind}`, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "加载教学数据失败");
  return data as ClassroomSnapshot;
}

export function useClassroom(kind: ClassroomKind) {
  const { user } = useAccount();
  const [snapshot, setSnapshot] = useState<ClassroomSnapshot>(emptySnapshot);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<ClassroomSnapshot>(emptySnapshot());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const activeUser = useRef(user?.id);
  useEffect(() => { activeUser.current = user?.id; }, [user?.id]);

  const apply = useCallback((value: ClassroomSnapshot) => {
    current.current = value;
    setSnapshot(value);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const refresh = async () => {
      if (pending.current) return;
      try {
        const result = await fetchSnapshot(kind);
        if (active && pending.current === 0 && activeUser.current === user.id) apply(result);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "加载教学数据失败");
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [user, kind, apply]);

  const update = useCallback((scope: "shared" | "personal" | "evaluation", targetId: string, transform: Update) => {
    if (!user || !ready || activeUser.current !== user.id) {
      setError("教学数据尚未加载完成，请稍后再试。");
      return Promise.resolve(false);
    }
    setError("");
    const optimistic = current.current;
    if (scope === "personal" && kind === "quiz") {
      // A submitted answer is displayed only after the server confirms it.
    } else if (scope === "shared" || scope === "personal") {
      apply({ ...optimistic, [scope]: { ...optimistic[scope], data: transform(optimistic[scope].data) } });
    } else {
      apply({ ...optimistic, students: optimistic.students.map((student) => student.userId === targetId
        ? { ...student, evaluation: { ...student.evaluation, data: transform(student.evaluation.data) } } : student) });
    }
    pending.current += 1;
    const operation = queue.current.then(async () => {
      try {
        for (let attempt = 0; attempt < 4; attempt += 1) {
          if (activeUser.current !== user.id) throw new Error("账号已切换，请刷新页面后重试");
          const fresh = await fetchSnapshot(kind);
          const doc = scope === "shared" ? fresh.shared : scope === "personal" ? fresh.personal
            : fresh.students.find((student) => student.userId === targetId)?.evaluation ?? emptyDoc();
          const data = transform(doc.data);
          const response = await fetch(CLASSROOM_PATH, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, scope, userId: targetId, revision: doc.revision, data }),
          });
          if (response.status === 409) continue;
          const result = await response.json();
          if (!response.ok) throw new Error(result.error ?? "保存失败");
          try {
            const next = await fetchSnapshot(kind);
            if (activeUser.current === user.id && pending.current === 1) apply(next);
          } catch {
            setError("内容已保存，最新显示暂时刷新失败，请稍后刷新页面。");
          }
          return true;
        }
        throw new Error("数据正在被同时修改，请重试");
      } catch (err) {
        if (pending.current === 1 && activeUser.current === user.id) {
          try { apply(await fetchSnapshot(kind)); } catch { /* Keep the last visible data if the service is unavailable. */ }
        }
        setError(err instanceof Error ? err.message : "保存失败，请重试");
        return false;
      } finally {
        pending.current -= 1;
      }
    });
    queue.current = operation.then(() => undefined);
    return operation;
  }, [user, ready, kind, apply]);

  return { snapshot, ready, error, update, user };
}
