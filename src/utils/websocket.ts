const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

/** チャット接続先を返す。専用の設定がなければ公開 API の基点から WebSocket の URL を組み立てる。 */
export function getChatWebSocketUrl() {
    const explicitWsUrl = process.env.NEXT_PUBLIC_WS_URL;

    if (explicitWsUrl) {
        return explicitWsUrl;
    }

    // 公開 REST の接尾辞だけを除去してから、HTTP(S) と対応する WS(S) に切り替える。
    const apiRootUrl = API_BASE_URL.replace(/\/api\/v1\/?$/, "");
    const wsRootUrl = apiRootUrl.replace(/^http/, "ws");

    return `${wsRootUrl}/ws/chat`;
}