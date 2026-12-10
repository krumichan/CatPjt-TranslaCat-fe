import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";

import { authOptions } from "@/lib/auth";

/** 세션의 관리자 역할을 확인한 뒤 소설 하위 경로를 연다. 접근할 수 없는 세션은 404로 처리한다. */
export default async function NovelLayout({
    children,
}: {
    children: ReactNode;
}) {
    const session = await getServerSession(authOptions);

    if (session?.user?.role !== "ADMIN") {
        notFound();
    }

    return children;
}
