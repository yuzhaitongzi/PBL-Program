"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accountRequest } from "@/components/account-state";
import { chapters } from "@/content/course";
import { masteryByPoint, masteryLevel } from "@/lib/diagnostic";
import { LEARNING_STUDENTS_PATH, type StudentLearningOverview } from "@/lib/learning-contract";

export default function TeacherDiagnosticsPage() {
  const [students, setStudents] = useState<StudentLearningOverview[] | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    accountRequest<StudentLearningOverview[]>(LEARNING_STUDENTS_PATH)
      .then((data) => { if (active) { setStudents(data); setError(""); } })
      .catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [refresh]);

  const points = masteryByPoint(students?.flatMap((student) =>
    student.records.diagnostic.flatMap((record) => record.items)) ?? []);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <Link href="/teacher" className="text-xs text-blue-600 hover:underline">← 返回教师端</Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-slate-900">诊断结果与学情</h1>
          <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm" onClick={() => setRefresh((value) => value + 1)}>刷新学情</button>
        </div>
        <p className="mt-2 text-sm text-slate-600">显示产生过云端学习记录的账号，当前统计范围为整个平台。</p>
      </section>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">加载学情失败：{error}</p>}
      {!students && !error && <p className="text-sm text-slate-500">正在加载学情…</p>}
      {students?.length === 0 && <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-500">暂无云端学习记录。</p>}
      {points.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">诊断知识点掌握情况</h2>
        <div className="mt-4 space-y-2">{points.slice(0, 20).map((point) => <div key={point.key} className="flex items-center gap-3 text-sm">
          <span className="flex-1">{point.label}</span><span>{point.correct}/{point.total}</span><span className={masteryLevel(point.rate).className}>{masteryLevel(point.rate).label}</span>
        </div>)}</div>
      </section>}
      {students?.map((student) => (
        <section key={student.userId} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="break-all font-semibold text-slate-900">{student.email}</h2>
          <p className="text-sm text-slate-600">已完成 {student.completedSections.length} 节 · 诊断 {student.records.diagnostic.length} 次 · 补练 {student.records.practice.filter((item) => item.completedAt !== null).length}/{student.records.practice.length} 项 · 提交作业 {student.records.submission.length} 份</p>
          {student.completedSections.length > 0 && <p className="text-sm text-slate-600">已完成章节：{student.completedSections.map((id) => {
            const section = chapters.flatMap((chapter) => chapter.sections).find((item) => item.id === id);
            return section ? `${id} ${section.title}` : id;
          }).join("、")}</p>}
          {student.records.diagnostic.map((record) => <p key={record.id} className="text-sm text-slate-600">诊断 · {new Date(record.at).toLocaleString("zh-CN")} · {record.majorName} · {record.score}/{record.total}</p>)}
          {student.records.practice.map((record) => <p key={record.id} className="text-sm text-slate-600">补练 · {record.point} · {record.completedAt === null ? "待完成" : `已完成 ${record.score}/${record.total}`}</p>)}
          {student.records.submission.map(({ homework, submission }) => <p key={submission.id} className="text-sm text-slate-600">作业 · {homework.title} · {submission.score}/{submission.total} · {new Date(submission.submittedAt).toLocaleString("zh-CN")}</p>)}
        </section>
      ))}
    </div>
  );
}
