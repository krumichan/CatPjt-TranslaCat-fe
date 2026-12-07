import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson } from "../support/api-mocks";
import { LANGUAGE_LEARNING_SETTING, mockLanguageLearningBase } from "../support/language-learning-mocks";
import { responseDto } from "../support/mock-data";

test("리스닝 음성만 저장하고 새로고침 후에도 선택을 표시한다", async ({ page }) => {
    // 준비: 계정의 기본 음성과 다음 학습일의 변경 예약을 설정한다.
    await mockLanguageLearningBase(page);
    const setting = {
        ...LANGUAGE_LEARNING_SETTING,
        listeningVoiceId: "fish-audio-01",
        pendingFeedbackLanguage: "en",
        pendingEffectiveDate: "2026-12-02",
    };
    let savedVoice = setting.listeningVoiceId;
    const patches: unknown[] = [];
    await page.route("**/api/v1/language-learning/settings", (route) => {
        if (route.request().method() === "PATCH") {
            const payload = route.request().postDataJSON();
            patches.push(payload);
            savedVoice = payload.listeningVoiceId;
        }
        return fulfillApiJson(route, responseDto({ ...setting, listeningVoiceId: savedVoice }));
    });

    // 실행: 마이 페이지의 기본 설정에서 보이스 2를 저장한다.
    await page.goto("/ko/language-learning/settings");
    await page.getByRole("link", { name: "기본 설정 열기" }).click();
    const voice = page.getByRole("combobox", { name: /리스닝 음성/ });
    await expect(voice).toHaveValue("fish-audio-01");
    await expect(voice.locator("option")).toHaveText(["보이스 1", "보이스 2"]);
    await voice.selectOption("fish-audio-02");
    await page.getByRole("button", { name: "설정 저장", exact: true }).click();

    // 검증: 음성만 PATCH하고 새로 불러온 응답에서 저장값을 복원한다.
    await expect(page.getByText("리스닝 음성을 저장했습니다.")).toBeVisible();
    expect(patches).toEqual([{ listeningVoiceId: "fish-audio-02" }]);
    await page.reload();
    await expect(voice).toHaveValue("fish-audio-02");
});
