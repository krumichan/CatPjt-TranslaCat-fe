import { ROUTES } from "@/constants/routes";
import type { BoardSort, BoardTopicType } from "@/types/board";

/** 카테고리 목록으로 돌아가도 해당 유형이 열린 상태를 유지한다. */
export function boardGroupPath(type: BoardTopicType = "MEMBER") {
    return type === "MEMBER" ? ROUTES.BOARDS : ROUTES.BOARDS + "?group=" + type;
}

/** 게시판 ID와 선택한 글이 공유 주소에 남도록 인코딩한다. 최신순과 글 미선택의 기본값은 쿼리에서 생략한다. */
export function boardPath(
    forumId: string,
    sort: BoardSort = "LATEST",
    post?: string
) {
    const query = new URLSearchParams({ forum: forumId });

    // 정렬을 지정하지 않은 기존 주소와 같게 유지하기 위해 인기순일 때만 값을 넣는다.
    if (sort === "POPULAR") {
        query.set("sort", sort);
    }
    if (post) {
        query.set("post", post);
    }
    return ROUTES.BOARDS + "?" + query;
}
