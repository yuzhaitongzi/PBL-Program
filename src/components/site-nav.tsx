"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useAppState } from "@/components/app-state";

const links = [
  { href: "/", label: "首页" },
  { href: "/student", label: "学生端" },
  { href: "/teacher", label: "教师端" },
  { href: "/courses", label: "课程关系图" },
];

export function SiteNav() {
  const pathname = usePathname();
  const { role, setRole } = useAppState();

  const renderLinks = (className: string) => (
    <nav className={className} aria-label="主导航">
      {links.map((l) => {
        const active =
          l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-center transition ${
              active
                ? "bg-blue-50 font-medium text-blue-700"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto max-w-6xl px-3 sm:px-4">
        <div className="flex min-h-14 items-center gap-3 py-2 lg:h-14 lg:gap-6 lg:py-0">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <Image
              src="/logo.png"
              alt="三旋翼"
              width={28}
              height={28}
              className="shrink-0 rounded-md"
              priority
            />
            <span className="truncate text-sm font-semibold text-slate-900">
              <span className="sm:hidden">电工技术 · PBL 平台</span>
              <span className="hidden sm:inline">电工技术 · PBL 智能教学平台</span>
            </span>
          </Link>

          {renderLinks("hidden items-center gap-1 text-sm lg:flex")}

          <div className="ml-auto flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
            {(["student", "teacher"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRole(r)}
                className={`rounded-md px-2.5 py-1.5 transition sm:px-3 ${
                  role === r
                    ? "bg-white font-medium text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                <span className="sm:hidden">{r === "student" ? "学生" : "教师"}</span>
                <span className="hidden sm:inline">
                  {r === "student" ? "学生视角" : "教师视角"}
                </span>
              </button>
            ))}
          </div>
        </div>

        {renderLinks(
          "grid w-full grid-cols-4 gap-1 border-t border-slate-100 py-2 text-sm lg:hidden",
        )}
      </div>
    </header>
  );
}
