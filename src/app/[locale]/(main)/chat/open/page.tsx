import { OpenChatExplorePage } from "@/components/chat/open-explore/OpenChatExplorePage";

interface OpenChatExploreRoutePageProps {
    searchParams: Promise<{
        q?: string | string[];
    }>;
}

/** 공개채팅 탐색 화면의 초기 검색어를 정한다. 중복 쿼리는 첫 값, 빈 값은 빈 문자열로 처리한다. */
export default async function OpenChatExploreRoutePage({
    searchParams,
}: OpenChatExploreRoutePageProps) {
    const { q } = await searchParams;
    const initialKeyword = Array.isArray(q) ? q[0] ?? "" : q ?? "";

    return <OpenChatExplorePage initialKeyword={initialKeyword.slice(0, 100)} />;
}
