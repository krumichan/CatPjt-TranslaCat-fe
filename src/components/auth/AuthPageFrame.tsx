import type { ReactNode } from "react";
import BrandWordmark from "@/components/layout/BrandWordmark";

/** 인증 화면의 제목과 안내 본문을 받아 공통 페이지 틀 안에 표시한다. */
export function AuthPageFrame({ title, description, children }: {
    title: string;
    description: string;
    children: ReactNode;
}) {
    return (
        <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:py-12">
            <div className="mx-auto max-w-md">
                {/* 인증 화면도 앱 헤더와 같은 고양이 워드마크를 사용합니다. */}
                <div className="mb-7 flex justify-center">
                    <BrandWordmark alt="TranslaCat" className="w-[220px]" priority />
                </div>
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/40 dark:border-slate-700 dark:bg-slate-900 dark:shadow-none sm:p-8">
                    <h1 className="text-2xl font-black text-slate-900 dark:text-white">{title}</h1>
                    <p className="mb-6 mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
                    {children}
                </section>
                <p className="mt-8 text-center text-xs text-slate-400">© 2026 TranslaCat</p>
            </div>
        </main>
    );
}
