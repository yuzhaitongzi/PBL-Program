import { chapters } from "@/content/course";
import type { LearningSummary } from "@/lib/learning-contract";

const rate = (correct: number, total: number) =>
  total ? `${Math.round(correct / total * 100)}%（${correct}/${total}）` : "暂无作答";
const sectionTitles = new Map(chapters.flatMap((chapter) =>
  chapter.sections.map((section) => [section.id, section.title]),
));

export function learningSummaryToText(summary: LearningSummary) {
  return [
    "【线上账号学情】",
    `平台共有 ${summary.students} 个账号产生了学习记录。统计范围为当前平台，未按班级或专业筛选。`,
    `诊断测评 ${summary.diagnostics.attempts} 次，整体正确率 ${rate(summary.diagnostics.correct, summary.diagnostics.total)}。`,
    "章节完成情况（最多 15 节，按完成人数排列）",
    ...summary.sections.map((s) => `- ${sectionTitles.get(s.sectionId) ?? s.sectionId}：${s.students} 人完成`),
    "诊断薄弱知识点（最多 12 项，按正确率从低到高排列）",
    ...summary.points.map((p) => `- ${p.point}：${rate(p.correct, p.total)}`),
    "补练情况（最多 12 项）",
    ...summary.practice.map((p) => `- ${p.point}：完成 ${p.completed}/${p.assigned} 份，正确率 ${rate(p.correct, p.total)}`),
    "作业情况（最多 12 项）",
    ...summary.homework.map((h) => `- ${h.title}：提交 ${h.submissions} 份，正确率 ${rate(h.correct, h.total)}`),
  ].join("\n");
}
