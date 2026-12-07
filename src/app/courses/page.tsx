import Link from "next/link";
import { courseGraph, courseRelationLabels, type CourseNode } from "@/content/course";

const RELATION_STYLE: Record<CourseNode["relation"], string> = {
  self: "border-blue-500 bg-blue-600 text-white",
  prerequisite: "border-slate-300 bg-white text-slate-800",
  "follow-up": "border-emerald-300 bg-emerald-50 text-emerald-900",
  related: "border-amber-300 bg-amber-50 text-amber-900",
};

const RX = 36;
const RY = 38;

function CourseCard({ node, className = "" }: { node: CourseNode; className?: string }) {
  const isMain = node.relation === "self";

  return (
    <Link
      href={`/courses/${node.id}`}
      className={`group block rounded-xl border px-3.5 py-3 shadow-sm transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${RELATION_STYLE[node.relation]} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold group-hover:underline">{node.name}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {!isMain && (
            <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[10px]">
              {courseRelationLabels[node.relation]}
            </span>
          )}
          <span aria-hidden="true" className="text-xs">→</span>
        </div>
      </div>
      <p className="mt-1 text-[11px] leading-4 opacity-85">{node.desc}</p>
    </Link>
  );
}

export default function CoursesPage() {
  const self = courseGraph.find((n) => n.relation === "self")!;
  const others = courseGraph.filter((n) => n.relation !== "self");

  const positioned = others.map((node, i) => {
    const angle = ((-90 + i * (360 / others.length)) * Math.PI) / 180;
    return {
      node,
      left: 50 + Math.cos(angle) * RX,
      top: 50 + Math.sin(angle) * RY,
    };
  });

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-xs font-medium text-blue-600">课程关系图</p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">
          《电工技术》与关联课程
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          点击任意课程，查看主要学习内容与课程衔接。
        </p>
      </section>

      <section className="hidden rounded-2xl border border-slate-200 bg-white p-4 md:block">
        <div className="relative h-[520px] w-full">
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            {positioned.map(({ node, left, top }) => (
              <line
                key={node.id}
                x1={50}
                y1={50}
                x2={left}
                y2={top}
                stroke="#cbd5e1"
                strokeWidth={0.35}
                strokeDasharray={node.relation === "related" ? "1.5 1.5" : undefined}
              />
            ))}
          </svg>

          <div className="absolute top-1/2 left-1/2 w-44 -translate-x-1/2 -translate-y-1/2">
            <CourseCard node={self} className="border-2" />
          </div>

          {positioned.map(({ node, left, top }) => (
            <div
              key={node.id}
              className="absolute w-44 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${left}%`, top: `${top}%` }}
            >
              <CourseCard node={node} />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3 md:hidden">
        <CourseCard node={self} className="border-2" />
        {others.map((node) => <CourseCard key={node.id} node={node} />)}
      </section>
    </div>
  );
}
