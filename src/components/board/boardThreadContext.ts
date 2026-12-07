import { type BoardApi } from "@/services/board/boardService";
import type { Board, BoardLocale } from "@/types/board";

export interface ThreadContext {
    api: BoardApi;
    board: Board;
    post: string;
    locale: BoardLocale;
    login: string;
}
