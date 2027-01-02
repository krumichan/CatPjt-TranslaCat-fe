import { expect, installMockAuthCookie, test } from "../fixtures/mock-test";
import { mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { TEST_USERS } from "../support/test-users";

for (const [width, theme] of [[390, "dark"], [1280, "light"]] as const) {
    test(`통합 B안 대화상자, 탭 전환, 문서 상태와 기본 동작 - ${theme}`, async ({ page, context }, info) => {
        // 모의 계정과 테마를 먼저 적용하고 네트워크 의존성을 격리한다.
        await page.setViewportSize({ width, height: 844 });
        await page.emulateMedia({ colorScheme: theme });
        await installMockAuthCookie(context, "USER");
        await mockCommonPageDependencies(page, TEST_USERS.A, "USER");
        await mockIdleWebSocket(page);
        await page.goto("/ko");
        await expect(page.getByTestId("service-home")).toBeVisible();

        // 포털 안에서도 선택 항목이 하나뿐이고 키보드로 전환할 수 있어야 한다.
        const bell = page.locator(".tc-top button[aria-haspopup='dialog']").first();
        await bell.click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveCSS("border-radius", "22px");
        if (width > 740) await expect(dialog).toHaveCSS("width", "468px");
        const tabs = dialog.locator(".tc-tabs button");
        await expect(tabs).toHaveCount(3);
        await tabs.nth(1).focus();
        await page.keyboard.press("Enter");
        await expect(tabs.nth(1)).toHaveAttribute("aria-pressed", "true");
        await expect(dialog.locator(".tc-tabs [aria-pressed=true]")).toHaveCount(1);
        await expect(tabs.nth(1)).toHaveCSS("border-radius", "9px");
        await tabs.first().click();
        await expect(tabs.first()).toHaveAttribute("aria-pressed", "true");
        await page.screenshot({ animations: "disabled", path: info.outputPath(`modal-${theme}.png`) });
        await dialog.locator("header button").first().click();
        await expect(dialog).not.toBeVisible();

        // 파일을 선택하지 않은 상태에서는 실제 접수 없이 버튼과 두 패널만 검증한다.
        await page.getByTestId("service-card-documentTranslation").click();
        const start = page.locator("form.tc-split button[type=submit]");
        await expect(start).toBeDisabled();
        await expect(start).toHaveCSS("border-radius", "11px");
        await expect(start).toHaveCSS("background-color", "rgb(40, 102, 177)");
        await expect(page.locator("form.tc-split")).toBeVisible();
        const columns = await page.locator("form.tc-split").evaluate((form) =>
            getComputedStyle(form).gridTemplateColumns.split(" ").length,
        );
        expect(columns).toEqual(width > 740 ? 2 : 1);
        // 언어 선택과 취소가 원래 폼 상태와 제출 가능 여부를 바꾸지 않는지 확인한다.
        const language = page.locator("form.tc-split select").first();
        const original = await language.inputValue();
        await language.click();
        const rows = page.locator("dialog.tc-options .b-row");
        await expect(rows).toHaveCount(4);
        await expect(rows.first()).toHaveCSS("border-radius", "13px");
        await expect(rows.first()).toHaveCSS("height", "49px");
        await page.keyboard.press("Escape");
        await expect(rows).toHaveCount(0);
        await expect(language).toHaveValue(original);
        await expect(start).toBeDisabled();
        await page.screenshot({ path: info.outputPath(`doc-${theme}.png`), fullPage: true });
    });
}
