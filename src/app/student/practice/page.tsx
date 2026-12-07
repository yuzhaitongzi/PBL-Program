"use client";

import Link from "next/link";
import { useStudentLearning } from "@/components/student-learning";
import { useMemo, useState } from "react";
import { useAppState } from "@/components/app-state";
import { QUESTION_TYPE_LABEL } from "@/content/questions";
import {
  generatePracticeIds,
  gradeItem,
  pointsMatchLoose,
  snapshotItem,
} from "@/lib/homework";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default function StudentPracticePage() {
  const { questions } = useAppState();
  const { records, pending, save } = useStudentLearning();
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});

  const wrongPoints = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    function add(points: string[], correct: boolean) {
      for (const point of points) {
        const row = map.get(point) ?? { correct: 0, total: 0 };
        row.total += 1;
        if (correct) row.correct += 1;
        map.set(point, row);
      }
    }
    for (const record of records.diagnostic) {
      for (const item of record.items) add(item.points, item.correct);
    }
    for (const { homework, submission } of records.submission) {
      for (const result of submission.results) {
        const item = homework.items.find((item) => item.questionId === result.questionId);
        if (item) add(item.points, result.correct);
      }
    }
    return [...map.entries()]
      .map(([point, row]) => ({ point, ...row, rate: row.correct / row.total }))
      .filter((row) => row.rate < 1)
      .sort((a, b) => a.rate - b.rate);
  }, [records]);

  const homeworkQuestionIds = records.submission.flatMap(({ homework }) =>
    homework.items.map((item) => item.questionId),
  );

  function itemsFor(task: (typeof records.practice)[number]) {
    return task.items ?? questions.filter((question) => task.questionIds.includes(question.id)).map(snapshotItem);
  }

  function createPractice(point: string, createdAt: number) {
    const ids = generatePracticeIds(point, questions, homeworkQuestionIds, 3);
    const items = ids.flatMap((id) => {
      const question = questions.find((q) => q.id === id);
      return question ? [snapshotItem(question)] : [];
    });
    if (!items.length) return;
    void save({ action: "practice", record: {
      id: crypto.randomUUID(), point, createdAt, questionIds: ids,
      items, answers: {}, completedAt: null, score: null, total: items.length,
    } });
  }

  function submitPractice(task: (typeof records.practice)[number], completedAt: number) {
    const items = itemsFor(task);
    if (items.length !== task.questionIds.length) return;
    const chosen = answers[task.id] ?? {};
    const score = items.filter((item) => gradeItem(item, chosen[item.questionId] ?? "")).length;
    void save({ action: "practice", record: {
      ...task, answers: chosen, score, completedAt, items,
    } });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <Link href="/student" className="text-xs text-blue-600 hover:underline">
          ← 返回课程地图
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">个性化补练</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          系统从诊断测评和作业错题中提取薄弱知识点，自动匹配新的练习题。
          完成补练后会记录效果，用于观察该知识点的掌握变化。
        </p>
      </section>

      {wrongPoints.length === 0 && records.practice.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center">
          <p className="text-sm text-slate-500">
            完成诊断测评或课后作业后，系统会根据错题生成补练建议。
          </p>
          <Link
            href="/student/diagnostic"
            className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            去做诊断测评
          </Link>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-900">待巩固知识点</h2>
            <p className="mt-1 text-xs text-slate-500">
              按知识点统计诊断测评和作业正确率，正确率低的排在前面。
            </p>
            <div className="mt-4 space-y-2">
              {wrongPoints.map((row) => {
                const task = records.practice.find((p) => p.point === row.point);
                return (
                  <div
                    key={row.point}
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3"
                  >
                    <span className="flex-1 truncate text-sm text-slate-800">
                      {row.point}
                    </span>
                    <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          row.rate < 0.6
                            ? "bg-red-400"
                            : row.rate < 0.85
                              ? "bg-amber-400"
                              : "bg-emerald-500"
                        }`}
                        style={{ width: `${Math.round(row.rate * 100)}%` }}
                      />
                    </div>
                    <span className="w-16 shrink-0 text-right text-xs text-slate-500">
                      {row.correct}/{row.total}
                    </span>
                    {task ? (
                      <span className="w-24 shrink-0 text-right text-xs text-slate-400">
                        {task.completedAt === null ? "补练待完成" : "补练已完成"}
                      </span>
                    ) : (
                      <button
                        disabled={pending}
                        onClick={() => createPractice(row.point, Date.now())}
                        className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700"
                      >
                        生成补练
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {records.practice.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">
                补练任务（{records.practice.length}）
              </h2>
              {[...records.practice]
                .sort((a, b) => b.createdAt - a.createdAt)
                .map((task) => {
                  const items = itemsFor(task);
                  const done = task.completedAt !== null;
                  const before = wrongPoints.find((w) =>
                    pointsMatchLoose(w.point, task.point),
                  );
                  return (
                    <div
                      key={task.id}
                      className="rounded-2xl border border-slate-200 bg-white p-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {task.point} · 补练
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {items.length} 题 ·{" "}
                            {new Date(task.createdAt).toLocaleString("zh-CN")}
                          </p>
                        </div>
                        {done ? (
                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-700">
                            完成 {task.score}/{task.total}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-700">
                            待完成
                          </span>
                        )}
                      </div>

                      <div className="mt-4 space-y-3">
                        {items.map((q, idx) => {
                          const chosen = done
                            ? (task.answers[q.questionId] ?? "")
                            : (answers[task.id]?.[q.questionId] ?? "");
                          const isCorrect =
                            q.answer.trim().toUpperCase() ===
                            chosen.trim().toUpperCase();
                          return (
                            <div
                              key={q.questionId}
                              className={`rounded-xl border p-4 ${
                                done
                                  ? isCorrect
                                    ? "border-emerald-200 bg-emerald-50/40"
                                    : "border-red-200 bg-red-50/40"
                                  : "border-slate-200"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-400">
                                  第 {idx + 1} 题
                                </span>
                                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-600 ring-1 ring-slate-200">
                                  {QUESTION_TYPE_LABEL[q.type]}
                                </span>
                                {done ? (
                                  <span
                                    className={`ml-auto text-[11px] ${
                                      isCorrect ? "text-emerald-700" : "text-red-600"
                                    }`}
                                  >
                                    {isCorrect ? "正确" : "错误"}
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-2 text-sm leading-6 text-slate-800">
                                {q.stem}
                              </p>

                              {q.type === "single" ? (
                                <div className="mt-2 space-y-1.5">
                                  {(q.options ?? []).map((opt, i) => {
                                    const letter = LETTERS[i] ?? String(i + 1);
                                    const on = chosen === letter;
                                    const correct = done && q.answer === letter;
                                    return (
                                      <button
                                        key={i}
                                        disabled={done}
                                        onClick={() =>
                                          setAnswers((prev) => ({
                                            ...prev,
                                            [task.id]: {
                                              ...(prev[task.id] ?? {}),
                                              [q.questionId]: letter,
                                            },
                                          }))
                                        }
                                        className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition ${
                                          correct
                                            ? "border-emerald-400 bg-emerald-50"
                                            : done && on
                                              ? "border-red-300 bg-red-50"
                                              : on
                                                ? "border-blue-500 bg-blue-50"
                                                : "border-slate-200 text-slate-700 hover:border-slate-300"
                                        }`}
                                      >
                                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-slate-300 text-xs text-slate-500">
                                          {letter}
                                        </span>
                                        {opt}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="mt-2 flex gap-2">
                                  {["对", "错"].map((v) => {
                                    const on = chosen === v;
                                    const correct = done && q.answer === v;
                                    return (
                                      <button
                                        key={v}
                                        disabled={done}
                                        onClick={() =>
                                          setAnswers((prev) => ({
                                            ...prev,
                                            [task.id]: {
                                              ...(prev[task.id] ?? {}),
                                              [q.questionId]: v,
                                            },
                                          }))
                                        }
                                        className={`rounded-lg border px-5 py-1.5 text-sm transition ${
                                          correct
                                            ? "border-emerald-400 bg-emerald-50"
                                            : done && on
                                              ? "border-red-300 bg-red-50"
                                              : on
                                                ? "border-blue-500 bg-blue-50 font-medium text-blue-700"
                                                : "border-slate-200 text-slate-600 hover:border-slate-300"
                                        }`}
                                      >
                                        {v}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {done ? (
                                <div className="mt-2 rounded-lg bg-white p-3 ring-1 ring-slate-200">
                                  <p className="text-xs text-slate-500">
                                    正确答案：
                                    <span className="font-medium text-slate-800">
                                      {q.answer}
                                    </span>
                                  </p>
                                  {q.explanation ? (
                                    <p className="mt-1 text-sm leading-6 text-slate-700">
                                      {q.explanation}
                                    </p>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>

                      {!done ? (
                        <div className="mt-4 flex items-center gap-3">
                          <button
                            disabled={pending || items.length !== task.questionIds.length}
                            onClick={() => submitPractice(task, Date.now())}
                            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
                          >
                            提交补练
                          </button>
                          <span className="text-xs text-slate-500">
                            已答{" "}
                            {
                              Object.values(answers[task.id] ?? {}).filter(Boolean)
                                .length
                            }{" "}
                            / {items.length} 题
                          </span>
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl bg-slate-50 p-4">
                          <p className="text-xs font-medium text-slate-600">
                            效果追踪
                          </p>
                          <p className="mt-1 text-sm text-slate-700">
                            该知识点诊断与作业正确率{" "}
                            {before ? `${Math.round(before.rate * 100)}%` : "—"}
                            ，补练正确率{" "}
                            <span className="font-medium text-slate-900">
                              {Math.round(
                                ((task.score ?? 0) / Math.max(1, task.total)) * 100,
                              )}
                              %
                            </span>
                            。
                            {before &&
                            (task.score ?? 0) / Math.max(1, task.total) >
                              before.rate
                              ? "补练后掌握度上升。"
                              : "建议继续巩固该知识点。"}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
