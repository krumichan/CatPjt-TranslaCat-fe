import { ServiceArt } from "@/components/service-select/ServiceArt";
import type { ReactNode } from "react";
import BrandWordmark from "@/components/layout/BrandWordmark";

/** 인증 화면의 제목과 안내 본문을 받아 공통 페이지 틀 안에 표시한다. */
export function AuthPageFrame({ title, description, children }: {
    title: string;
    description: string;
    children: ReactNode;
}) {
    return (
        <main className="grid min-h-dvh place-items-center bg-gradient-to-br from-indigo-50 via-white to-sky-50 px-5 py-8 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
            <div className="mx-auto grid w-full max-w-md gap-x-12 lg:max-w-4xl lg:grid-cols-2">
                {/* 인증 화면도 앱 헤더와 같은 고양이 워드마크를 사용합니다. */}
                <div className="mb-6 flex flex-col items-center justify-center gap-6">
                    <BrandWordmark alt="TranslaCat" className="w-[220px]" priority />
                    <ServiceArt name="tm-hello" className="hidden h-64 w-full lg:block" />
                </div>
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/40 dark:border-slate-700 dark:bg-slate-900 dark:shadow-none sm:p-8">
                    <h1 className="text-2xl font-black text-slate-900 dark:text-white">{title}</h1>
                    <p className="mb-6 mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
                    {children}
                </section>
                <p className="mt-8 text-center lg:col-span-2 text-xs text-slate-400">© 2026 TranslaCat</p>
            </div>
        </main>
    );
}
