import { apiClient } from "@/lib/apiClient";
import { ApiResponseError, parseResponseBody } from "@/services/common/responseParser";
import type {
    Board,
    BoardForum,
    BoardDraft,
    BoardEntry,
    BoardLocale,
    BoardPage,
    BoardReaction,
    BoardReactions,
    BoardSort,
} from "@/types/board";

interface UploadStatus {
    id: string;
    partBytes: number;
    completedParts: number[];
    ready: boolean;
}

interface Created {
    id: string;
}

interface SignedUrl {
    url: string;
}

export const BOARD_FILE_LIMIT = 30_000_000;
export const BOARD_R2_LIMIT = 5 * 2 ** 40 - 5 * 2 ** 30;

// 모든 게시판 API는 현재 로그인 세션에만 요청하고 잠금 해제 응답을 캐시하지 않는다.
async function requestBoard<T>(path: string, session: string, options: RequestInit = {}) {
    const response = await apiClient(`/boards${path}`, { ...options, cache: "no-store" }, session);
    return parseResponseBody<T>(response, "Board");
}

/** 로그인한 사용자가 열 수 있는 게시판을 조회하고 관리자가 독립 게시판을 개설한다. */
/** 指定ログインで掲示板の一覧・作成・投稿の所属掲示板を検索する API を返す。各操作に同じセッションを渡す。 */
export function boardDirectory(session: string) {
    return {
        list: () => requestBoard<BoardForum[]>("", session),
        create: (name: string, type: Board) => requestBoard<BoardForum>("", session, {
            method: "POST",
            body: JSON.stringify({ name, type }),
        }),
        locate: (type: Board, post: string) =>
            requestBoard<{ id: string }>(`/${type}/posts/${post}/location`, session),
    };
}

/** 선택한 게시판 ID와 로그인 세션을 고정한 게시글 API를 만든다. */
export function boardService(forumId: string, session: string) {
    // 이 호출 묶음이 선택한 게시판과 세션에 상대 경로를 연결한다. 게시판 ID는 하나의 URL 구간으로 인코딩한다.
    function request<T>(path: string, options: RequestInit = {}) {
        return requestBoard<T>(`/${encodeURIComponent(forumId)}${path}`, session, options);
    }

    // 게시판 변경 요청의 입력을 JSON으로 직렬화한다.
    function write<T>(
        path: string,
        method: string,
        body?: BoardDraft | { password: string } | { reaction: BoardReaction },
    ) {
        return request<T>(path, { method, body: body && JSON.stringify(body) });
    }

    // 답글 ID가 있으면 같은 게시글 아래 답글 경로를 만들고, 생략하면 게시글 경로를 반환한다.
    function pathFor(post: string, reply?: string) {
        return reply ? `/posts/${post}/replies/${reply}` : `/posts/${post}`;
    }

    /** 파일을 분할 전송하고 서버가 확정한 첨부 ID를 반환한다. 재시작용 ID와 진행률을 알리고, 전송 취소와 실패는 호출자에게 전달한다. */
    async function upload(
        file: File,
        previousId: string | undefined,
        signal: AbortSignal,
        remember: (uploadId: string) => void,
        progress: (fraction: number) => void,
    ) {
        // 이미 R2에 올라간 파트는 현재 페이지에서 같은 파일의 전송을 재시도할 때 건너뛴다.
        const upload = previousId
            ? await request<UploadStatus>(`/uploads/${previousId}`, { signal })
            : await request<UploadStatus>("/uploads", {
                method: "POST",
                body: JSON.stringify({ filename: file.name, bytes: file.size }),
                signal,
            });

        // 이 자리에서 업로드 ID를 먼저 남겨 다음 파트가 실패해도 같은 작업으로 재시도할 수 있게 한다.
        remember(upload.id);
        if (upload.ready) {
            progress(1);
            return upload.id;
        }

        const completed = new Set(upload.completedParts);
        const count = Math.ceil(file.size / upload.partBytes);

        // 파일 본문은 조각 단위로 R2에 직접 전송한다. 백엔드 인증 헤더는 R2 요청에 포함하지 않는다.
        for (let number = 1; number <= count; number++) {
            if (!completed.has(number)) {
                const { url } = await request<SignedUrl>(`/uploads/${upload.id}/parts/${number}`, {
                    method: "POST",
                    signal,
                });
                // 서명 URL을 받은 파트 번호의 바이트 범위만 전송한다. 호출자 취소 신호는 두 요청에 같이 적용한다.
                const start = (number - 1) * upload.partBytes;
                const response = await fetch(url, {
                    method: "PUT",
                    body: file.slice(start, start + upload.partBytes),
                    credentials: "omit",
                    referrerPolicy: "no-referrer",
                    signal,
                });
                if (!response.ok) {
                    throw new Error("R2 upload failed");
                }
            }
            progress(number / count);
        }

        // 백엔드가 R2의 실제 크기를 검증한 뒤에만 첨부 ID를 글 작성 화면에 넘긴다.
        const result = await request<Created>(`/uploads/${upload.id}/complete`, { method: "POST", signal });
        return result.id;
    }

    return {
        list: (locale: BoardLocale, page: number, sort: BoardSort) =>
            request<BoardPage>(`/posts?${new URLSearchParams({
                locale,
                page: String(page),
                sort,
            })}`),
        post: (id: string, locale: BoardLocale) =>
            request<BoardEntry>(`/posts/${id}?locale=${locale}`),
        recordView: (id: string) => write<number>(`/posts/${id}/views`, "POST"),
        vote: (id: string, reaction: BoardReaction) =>
            write<BoardReactions>(`/posts/${id}/vote`, "PUT", { reaction }),
        replies: (post: string, parent: string | undefined, locale: BoardLocale, page: number) =>
            request<BoardPage>(`/posts/${post}/replies?${new URLSearchParams({
                locale,
                page: String(page),
                ...(parent ? { parent } : {}),
            })}`),
        createPost: (draft: BoardDraft) => write<Created>("/posts", "POST", draft),
        reply: (post: string, parent: string | undefined, draft: BoardDraft) =>
            write<Created>(`/posts/${post}/replies${parent ? `?parent=${parent}` : ""}`, "POST", draft),
        update: (post: string, reply: string | undefined, draft: BoardDraft) =>
            write<Created>(pathFor(post, reply), "PUT", draft),
        remove: (post: string, reply?: string) => write<boolean>(pathFor(post, reply), "DELETE"),
        unlock: (post: string, reply: string | undefined, password: string) =>
            write<boolean>(`${pathFor(post, reply)}/unlock`, "POST", { password }),
        download: (post: string, id: string) => request<SignedUrl>(`/posts/${post}/attachments/${id}`),
        upload,
    };
}

export type BoardApi = ReturnType<typeof boardService>;

/** 게시판 요청 오류를 화면 메시지 키로 바꾼다. API가 보내는 세부 코드가 없으면 알려진 상태 코드나 일반 실패를 사용한다. */
export function boardError(error: unknown) {
    if (error instanceof ApiResponseError) {
        switch (error.errorCode) {
            case "BOARD_WRONG_PASSWORD": return "wrongPassword";
            case "BOARD_STORAGE_UNAVAILABLE": return "storageError";
            case "BOARD_INVALID_INPUT": return "invalid";
            case "BOARD_FORUM_DUPLICATE": return "duplicateForum";
        }

        // 구체적인 게시판 코드에 해당하지 않을 때만 공통 접근·요청 제한 상태로 분류한다.
        if (error.status === 429) return "retryLater";
        if (error.status === 403 || error.status === 404) return "accessError";
    }

    return "error";
}
