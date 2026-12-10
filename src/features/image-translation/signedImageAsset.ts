const ASSET_ORIGIN = process.env.NEXT_PUBLIC_IMAGE_TRANSLATION_ASSET_ORIGIN?.trim();
const ID = "[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
const ASSET_PATH = new RegExp(`^/api/v1/image-translation/jobs/${ID}/files/${ID}/(upload|original)$`);

/**
 * 서명 티켓의 Core 공개 경로, 작업 동작 및 구성된 자산 origin을 검사한다.
 * 잘못된 티켓에는 null을 반환하며 네트워크 요청을 시작하지 않는다.
 */
export function signedImageAssetUrl(
    value: string | undefined,
    action: "upload" | "original",
    allowedOrigin: string | undefined = ASSET_ORIGIN,
): URL | null {
    try {
        if (!value) return null;
        const url = new URL(value);
        const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
        if (
            url.username || url.password || url.hash
            || (url.protocol !== "https:" && !(url.protocol === "http:" && local))
            || ASSET_PATH.exec(url.pathname)?.[1] !== action
        ) {
            return null;
        }

        // 분리 배치에서는 Core의 공개 주소를 지정해 원본·업로드가 다른 서비스에 넘어가지 않게 한다.
        if (allowedOrigin) {
            const expected = new URL(allowedOrigin);
            if (expected.href !== expected.origin + "/" || url.origin !== expected.origin) return null;
        }

        // 원점과 동작을 확인하고 나서 티켓과 만료 값이 각각 한 번만 주어졌는지 검사한다.
        if (
            url.searchParams.getAll("ticket").length !== 1
            || !url.searchParams.get("ticket")
            || url.searchParams.getAll("expires").length !== 1
            || !/^[1-9][0-9]{0,15}$/.test(url.searchParams.get("expires") ?? "")
        ) {
            return null;
        }
        return url;
    } catch {
        return null;
    }
}
