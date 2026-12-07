import Link from "next/link";
import { notFound } from "next/navigation";
import { courseGraph, courseRelationLabels } from "@/content/course";

export const dynamicParams = false;

export function generateStaticParams() {
  return courseGraph.map(({ id }) => ({ id }));
}

export default async function CourseIntroductionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const course = courseGraph.find((node) => node.id === id);
  if (!course) notFound();

  return (
    <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
      <Link href="/courses" className="text-sm font-medium text-blue-700 hover:underline">
        ← 返回课程关系图
      </Link>

      <header className="mt-5 border-b border-slate-200 pb-5">
        <p className="text-sm font-medium text-blue-700">
          {courseRelationLabels[course.relation]}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">{course.name}</h1>
        <p className="mt-3 text-sm leading-7 text-slate-700">{course.overview}</p>
      </header>

      <section className="mt-5">
        <h2 className="font-semibold text-slate-900">主要学习内容</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-7 text-slate-700">
          {course.topics.map((topic) => <li key={topic}>{topic}</li>)}
        </ul>
      </section>

      {course.connection && (
        <section className="mt-5 rounded-xl bg-blue-50 p-4">
          <h2 className="font-semibold text-slate-900">与《电工技术》的衔接</h2>
          <p className="mt-2 text-sm leading-7 text-slate-700">{course.connection}</p>
        </section>
      )}

      {course.relation === "self" && (
        <Link href="/student" className="mt-5 inline-block font-medium text-blue-700 hover:underline">
          查看《电工技术》课程地图 →
        </Link>
      )}
      {course.url && (
        <a href={course.url} target="_blank" rel="noreferrer" className="mt-5 inline-block font-medium text-blue-700 hover:underline">
          前往课程平台 ↗
        </a>
      )}
    </article>
  );
}
