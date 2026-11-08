"use client";

import Link from "next/link";
import { useState } from "react";
import { useAppState } from "@/components/app-state";
import { chapterById, chapters, moduleSections, modules } from "@/content/course";

export default function TeacherPage() {
  const {
    majors,
    addMajor,
    removeMajor,
    updateMajor,
    toggleChapter,
    toggleSection,
    applyChapterRange,
    resetMajors,
  } = useAppState();

  const [newName, setNewName] = useState("");
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(
    {},
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-600">教师端</p>
            <h1 className="mt-1 text-xl font-semibold text-slate-900">
              专业变体与学情监管
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              为每个专业组勾选可见范围与学时要求。可整章勾选，也可以点「选到节」
              精确到某一节。修改后学生端立即生效。
            </p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Link
              href="/teacher/projects"
              className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 sm:px-4"
            >
              项目工坊
            </Link>
            <Link
              href="/teacher/homework"
              className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 sm:px-4"
            >
              作业辅导
            </Link>
            <Link
              href="/teacher/tasks"
              className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 sm:px-4"
            >
              预习导航
            </Link>
            <Link
              href="/teacher/push"
              className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 sm:px-4"
            >
              分层推送
            </Link>
            <Link
              href="/teacher/quiz"
              className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 sm:px-4"
            >
              课堂快测
            </Link>
            <Link
              href="/teacher/diagnostics"
              className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 sm:px-4"
            >
              诊断学情
            </Link>
            <Link
              href="/teacher/questions"
              className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 sm:px-4"
            >
              题库管理
            </Link>
            <Link
              href="/teacher/resources"
              className="rounded-lg bg-blue-600 px-3 py-2 text-center text-sm font-medium text-white transition hover:bg-blue-700 sm:px-4"
            >
              资源编辑
            </Link>
            <button
              onClick={resetMajors}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500 transition hover:border-slate-300"
            >
              恢复默认
            </button>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        {majors.map((m) => (
          <div
            key={m.id}
            className="rounded-2xl border border-slate-200 bg-white p-6"
          >
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={m.name}
                onChange={(e) => updateMajor(m.id, { name: e.target.value })}
                className="w-40 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-400"
              />
              <select
                value={m.level}
                onChange={(e) =>
                  updateMajor(m.id, { level: e.target.value as "A" | "B" })
                }
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-400"
              >
                <option value="A">A 型 · 要求较高</option>
                <option value="B">B 型 · 要求较低</option>
              </select>
              <input
                value={m.note ?? ""}
                placeholder="备注（可选）"
                onChange={(e) => updateMajor(m.id, { note: e.target.value })}
                className="min-w-56 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 outline-none focus:border-blue-400"
              />
              <button
                onClick={() => removeMajor(m.id)}
                disabled={majors.length <= 1}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-500 transition hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                删除
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">学时要求：</span>
              <input
                type="number"
                min={0}
                value={m.hours}
                onChange={(e) =>
                  updateMajor(m.id, { hours: Number(e.target.value) || 0 })
                }
                className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-400"
              />
              <span className="text-xs text-slate-400">学时</span>
              <span className="ml-3 text-xs text-slate-500">快捷范围：</span>
              {[3, 4, 5, 6, 7, 8].map((n) => (
                <button
                  key={n}
                  onClick={() => applyChapterRange(m.id, n)}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                >
                  前 {n} 章
                </button>
              ))}
              <span className="ml-auto text-xs text-slate-400">
                已选 {m.chapterIds.length} 章 / {m.sectionIds.length} 节
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {chapters.map((c) => {
                const chSections = c.sections.map((s) => s.id);
                const selectedCount = chSections.filter((s) =>
                  m.sectionIds.includes(s),
                ).length;
                const allOn = selectedCount === chSections.length;
                const partial = selectedCount > 0 && !allOn;
                const key = `${m.id}:${c.id}`;
                const expanded = Boolean(expandedChapters[key]);
                return (
                  <div
                    key={c.id}
                    className={`rounded-xl border transition ${
                      allOn
                        ? "border-blue-300 bg-blue-50/50"
                        : partial
                          ? "border-blue-200 bg-white"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <button
                        onClick={() => toggleChapter(m.id, c.id)}
                        className="flex items-center gap-2"
                      >
                        <span
                          className={`grid h-4 w-4 shrink-0 place-items-center rounded border text-[10px] ${
                            allOn
                              ? "border-blue-600 bg-blue-600 text-white"
                              : partial
                                ? "border-blue-500 bg-blue-100 text-blue-700"
                                : "border-slate-300 text-transparent"
                          }`}
                        >
                          {partial ? "–" : "✓"}
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          第 {c.no} 章
                        </span>
                      </button>
                      <span className="text-[11px] text-slate-500">{c.title}</span>
                      <span className="ml-auto text-[11px] text-slate-400">
                        {selectedCount}/{chSections.length} 节
                      </span>
                      <button
                        onClick={() =>
                          setExpandedChapters((prev) => ({
                            ...prev,
                            [key]: !expanded,
                          }))
                        }
                        className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-500 transition hover:border-blue-300 hover:text-blue-700"
                      >
                        {expanded ? "收起" : "选到节"}
                      </button>
                    </div>
                    {expanded ? (
                      <div className="grid gap-1.5 border-t border-slate-100 px-3 py-2 sm:grid-cols-2 lg:grid-cols-3">
                        {c.sections.map((s) => {
                          const on = m.sectionIds.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              onClick={() => toggleSection(m.id, s.id)}
                              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                                on
                                  ? "bg-blue-50 text-blue-800"
                                  : "text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              <span
                                className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded border text-[9px] ${
                                  on
                                    ? "border-blue-600 bg-blue-600 text-white"
                                    : "border-slate-300 text-transparent"
                                }`}
                              >
                                ✓
                              </span>
                              <span className="w-10 shrink-0 text-[10px] text-slate-400">
                                {s.id.replace(/^s/, "")}
                              </span>
                              <span className="flex-1 truncate text-xs">
                                {s.title}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-lg bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">
                学生端预览：
                {(() => {
                  const visible = m.sectionIds.length;
                  const mods = modules
                    .map((mod) => ({
                      order: mod.order,
                      count: moduleSections(mod, m.chapterIds).filter((s) =>
                        m.sectionIds.includes(s.id),
                      ).length,
                    }))
                    .filter((x) => x.count > 0);
                  return `共 ${visible} 节 · 学时要求 ${m.hours} 学时 · 覆盖 ${
                    mods.map((x) => `模块${x.order}`).join("、") || "无"
                  }`;
                })()}
              </p>
            </div>
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/60 p-5">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="新增专业名称，例如：能源动力类"
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-blue-400 sm:w-64"
          />
          <button
            onClick={() => {
              addMajor(newName);
              setNewName("");
            }}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            添加专业
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-900">模块划分</h2>
        <p className="mt-1 text-xs text-slate-500">
          模块是内容组织的单位，由章节分组得出。当前划分见下表，归属可在方案确认后调整。
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 pr-4 font-medium">模块</th>
                <th className="py-2 pr-4 font-medium">覆盖内容</th>
                <th className="py-2 pr-4 font-medium">三翼侧重</th>
                <th className="py-2 font-medium">节数</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {modules.map((mod) => {
                const sectionCount = moduleSections(
                  mod,
                  chapters.map((c) => c.id),
                ).length;
                const label = mod.sectionIds
                  ? mod.sectionIds
                      .map((sid) => {
                        const ch = [...chapterById.values()].find((c) =>
                          c.sections.some((s) => s.id === sid),
                        );
                        return `第 ${ch?.no} 章 ${sid.replace(/^s/, "")} 节`;
                      })
                      .filter((v, i, a) => a.indexOf(v) === i)
                      .join("、")
                  : mod.chapterIds
                      .map((cid) => `第 ${chapterById.get(cid)?.no} 章`)
                      .join("、");
                return (
                  <tr key={mod.id}>
                    <td className="py-2.5 pr-4 text-slate-800">
                      模块 {mod.order}　{mod.name}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">{label}</td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {mod.wingFocus
                        .map((w) =>
                          w === "design" ? "设计" : w === "engineering" ? "工程" : "管理",
                        )
                        .join(" / ")}
                    </td>
                    <td className="py-2.5 text-slate-600">{sectionCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
