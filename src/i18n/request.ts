import { notFound } from "next/navigation";
import { getRequestConfig } from "next-intl/server";

import { Locale, locales } from "@/i18n/config";

type Messages = Record<string, unknown>;

const MESSAGE_FILE_NAMES = [
    "common",
    "login",
    "auth",
    "navigation",
    "notification",
    "support",
    "board",
    "serviceSelect",
    "voice",
    "platform",
    "ranking",
    "accountBook",
    "settings",
    "chat",
    "social",
    "friendGroup",
    "languageLearning",
] as const;

function isObject(value: unknown): value is Messages {
    return (
        typeof value === "object" &&
        value !== null &&
        !Array.isArray(value)
    );
}

// メッセージをコピーして結合する。両方がオブジェクトなら再帰的に統合し、それ以外の値は後の入力で置き換える。
function mergeMessages(base: Messages, next: Messages): Messages {
    const merged: Messages = { ...base };

    Object.entries(next).forEach(([key, value]) => {
        const currentValue = merged[key];

        if (isObject(currentValue) && isObject(value)) {
            merged[key] = mergeMessages(currentValue, value);
            return;
        }

        merged[key] = value;
    });

    return merged;
}

async function loadMessageFile(locale: Locale, fileName: string) {
    try {
        return (
            await import(`../../messages/${locale}/${fileName}.json`)
        ).default as Messages;
    } catch {
        return {};
    }
}

// 対象ロケールの既定ファイルを読み、登録順で統合した翻訳辞書を返す。読み込めないファイルは空の辞書として扱う。
async function loadMessages(locale: Locale) {
    const messageFiles = await Promise.all(
        MESSAGE_FILE_NAMES.map((fileName) =>
            loadMessageFile(locale, fileName),
        ),
    );

    // 各ファイルを並行取得してから登録順で重ね、応答時刻が同じキーの優先順を変えないようにする。
    return messageFiles.reduce(
        (mergedMessages, messageFile) =>
            mergeMessages(mergedMessages, messageFile),
        {},
    );
}

export default getRequestConfig(async ({ requestLocale }) => {
    const locale = await requestLocale;
    const isValidLocale = locales.includes(locale as Locale);

    if (!locale || !isValidLocale) {
        notFound();
    }

    const validLocale = locale as Locale;

    return {
        locale: validLocale,
        messages: await loadMessages(validLocale),
    };
});
