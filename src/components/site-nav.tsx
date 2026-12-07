"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { accountRequest, useAccount } from "@/components/account-state";
import { SIGN_OUT_PATH } from "@/lib/account-contract";

const links = [
  { href: "/", label: "首页" },
  { href: "/student", label: "学生端" },
  { href: "/teacher", label: "教师端" },
  { href: "/courses", label: "课程关系图" },
];

export function SiteNav() {
  const pathname = usePathname();
  const { user } = useAccount();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      await accountRequest(SIGN_OUT_PATH, {});
      window.location.replace("/login");
    } catch {
      setError("退出失败，请重试。");
      setSigningOut(false);
    }
  }

  const renderLinks = (className: string) => (
    <nav className={className} aria-label="主导航">
      {links.filter((l) => l.href !== "/teacher" || user?.role === "teacher").map((l) => {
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

          <div className="ml-auto flex min-w-0 items-center gap-2 text-xs">
            {user ? (
              <>
                <span className="hidden truncate text-slate-500 sm:inline" title={user.email}>{user.email}</span>
                <button type="button" disabled={signingOut} onClick={signOut}
                  className="shrink-0 rounded-md bg-slate-100 px-3 py-2 text-slate-700 disabled:opacity-50">
                  {signingOut ? "退出中…" : "退出登录"}
                </button>
              </>
            ) : (
              <Link href="/login" className="shrink-0 rounded-md bg-blue-50 px-3 py-2 font-medium text-blue-700">
                邮箱登录
              </Link>
            )}
          </div>
        </div>
        {error ? <p role="alert" className="pb-2 text-xs text-red-700">{error}</p> : null}

        {renderLinks(
          `grid w-full gap-1 border-t border-slate-100 py-2 text-sm lg:hidden ${user?.role === "teacher" ? "grid-cols-4" : "grid-cols-3"}`,
        )}
      </div>
    </header>
  );
}
