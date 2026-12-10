export type ProfileImageKind = "profile" | "background";

export type ProfileImageValidationErrorCode =
    | "UNSUPPORTED_TYPE"
    | "FILE_TOO_LARGE";

const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

export const PROFILE_IMAGE_ACCEPT =
    "image/jpeg,image/png,image/webp";

export const PROFILE_IMAGE_MAX_BYTES: Record<ProfileImageKind, number> = {
    profile: 5 * 1024 * 1024,
    background: 10 * 1024 * 1024,
};

/** 選んだ画像ファイルの種類と用途別サイズを検査し、最初のエラーを返す。選択できる場合は null。 */
export function validateProfileImageFile(
    file: File,
    kind: ProfileImageKind,
): ProfileImageValidationErrorCode | null {
    // 拡張子を最初に検査する。ブラウザーから MIME が渡された場合はその値も許可リストに照合する。
    const extension = file.name
        .split(".")
        .pop()
        ?.trim()
        .toLowerCase();

    if (
        !extension ||
        !ALLOWED_EXTENSIONS.has(extension) ||
        (file.type && !ALLOWED_MIME_TYPES.has(file.type))
    ) {
        return "UNSUPPORTED_TYPE";
    }

    // 対応する画像形式に限り、プロフィールと背景で異なる上限を適用する。
    if (file.size > PROFILE_IMAGE_MAX_BYTES[kind]) {
        return "FILE_TOO_LARGE";
    }

    return null;
}

/** バイト数を画像の制限表示に使う KB または MB の文字列へ変換する。 */
export function formatFileSize(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
