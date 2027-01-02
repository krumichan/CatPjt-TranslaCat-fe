import {
    expect,
    installMockAuthCookie,
    test,
} from "../fixtures/mock-test";
import {
    mockCommonPageDependencies,
    mockIdleWebSocket,
} from "../support/api-mocks";
import { TEST_USERS } from "../support/test-users";

// 한국어 문구를 검증하므로 실행기 기본 언어와 분리한다.
test.use({ locale: "ko-KR" });

test("홈 카드와 왼쪽 메뉴에서 각 서비스로 바로 이동한다", async ({
    page,
    context,
}) => {
    // 준비: 일반 사용자 세션과 다크 모드에서 접근 가능한 서비스를 연다.
    await installMockAuthCookie(context, "USER");
    await mockCommonPageDependencies(page, TEST_USERS.A, "USER");
    await mockIdleWebSocket(page);
    await page.addInitScript(() => {
        window.localStorage.setItem("theme", "dark");
    });

    await page.goto("/");

    // 검증: 홈은 권한에 맞는 전체 서비스와 이미지 로고를 보여준다.
    const serviceRoutes = {
        voice: "/voice",
        accountBook: "/account-books",
        chat: "/chat",
        languageLearning: "/language-learning",
        support: "/support",
    };

    for (const [service, route] of Object.entries(serviceRoutes)) {
        await expect(page.getByTestId(`service-card-${service}`)).toHaveAttribute(
            "href",
            new RegExp(`${route}$`),
        );
    }

    await expect(page.getByTestId("service-card-novel")).toHaveCount(0);
    // 공개 듣기와 학습 세션은 서로 다른 경로다. 꺼진 환경에는 공개 카드가 없어야 한다.
    const listening = page.getByTestId("service-card-listening");
    if (process.env.NEXT_PUBLIC_LISTENING_ENABLED === "false") {
        await expect(listening).toHaveCount(0);
    } else {
        await expect(listening).toHaveAttribute("href", /\/listening$/);
        await expect(listening).toContainText("일본어 듣기");
    }
    await expect(page.getByTestId("service-card-voice")).toContainText("음성 번역");
    // 실제 로고는 투명 PNG를 공유하며 어두운 테마에서 앞 글자만 보조 이미지로 밝힌다.
    const logo = page.getByRole("link", { name: "TranslaCat", exact: true });
    const base = logo.locator('img:not([aria-hidden="true"])');
    const overlay = logo.locator('img[aria-hidden="true"]');
    await expect(base).toHaveAttribute("src", /translacat-wordmark-light\.png/);
    await expect(base).toBeVisible();
    await expect(overlay).toHaveAttribute("src", /translacat-wordmark-light\.png/);
    await expect(overlay).toBeVisible();

    const backgroundColor = await page.evaluate(() =>
        getComputedStyle(document.documentElement)
            .getPropertyValue("--background")
            .trim(),
    );
    expect(backgroundColor).toBe("#0e1824");

    // 통합 B안에서는 서비스별 상단 띠 없이 패널과 동일한 테두리를 사용한다.
    const supportAppearance = await page
        .getByTestId("service-card-support")
        .evaluate((card) => {
            const style = getComputedStyle(card);
            return {
                background: style.backgroundColor,
                border: style.borderTopColor,
                radius: style.borderRadius,
                borderWidth: style.borderTopWidth,
            };
        });
    expect(supportAppearance).toEqual({
        background: "rgb(21, 38, 57)",
        border: "rgb(48, 70, 90)",
        radius: "18px",
        borderWidth: "1px",
    });

    await page.screenshot({
        path: test.info().outputPath("home-dark.png"),
        animations: "disabled",
    });

    // 검증: 테마를 바꿔도 배경에 맞는 이미지 워드마크가 표시된다.
    await page.getByRole("button", { name: "Toggle Theme" }).click();
    await expect(base).toBeVisible();
    await expect(overlay).toBeHidden();
    await page.screenshot({
        path: test.info().outputPath("home-light.png"),
        animations: "disabled",
    });

    // 실행·검증: 홈 카드와 사이드바 링크가 각각 서비스 화면으로 이동한다.
    await page.getByTestId("service-card-support").click();
    await expect(page).toHaveURL(/\/support$/);

    await page
        .getByTestId("app-sidebar")
        .getByRole("link", { name: "음성 번역" })
        .click();
    await expect(page).toHaveURL(/\/voice$/);
});
