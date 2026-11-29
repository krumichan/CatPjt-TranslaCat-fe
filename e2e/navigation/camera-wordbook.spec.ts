import { expect, test } from "../fixtures/mock-test";
import { mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { responseDto } from "../support/mock-data";

test.use({
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});

test("홈과 왼쪽 메뉴에서 사진 번역과 개인 단어장을 사용한다", async ({ page }) => {
    // 준비: 실제 UI를 사용하되 합성 OCR과 저장 응답을 같은 세션에 제공한다.
    await mockCommonPageDependencies(page);
    await mockIdleWebSocket(page);
    const jobId = "b17b6b94-5027-4dfa-9713-5ec3f3c212f1";
    const entry = {
        id: "ae1cc75e-8bf2-4c73-8015-a74d2b43aa3a",
        sourceLanguage: "ja", targetLanguage: "ko", sourceText: "出口", targetText: "출구",
        context: null, sourceLabel: null, sourceKind: "SCREENSHOT_PICKER", version: 1,
    };
    let imageId = "";
    let stored = false;
    let released = false;
    await page.route("**/api/v1/image-translation/ocr-jobs", async (route) => {
        const request = route.request();
        expect(request.method()).toBe("POST");
        expect(request.headers()["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
        imageId = /name="imageId"\r\n\r\n([0-9a-f-]+)/.exec(request.postData() ?? "")?.[1] ?? "";
        expect(imageId).toMatch(/^[0-9a-f-]{36}$/);
        await route.fulfill({ status: 202, json: responseDto({ jobId, status: "QUEUED" }) });
    });
    await page.route(`**/api/v1/image-translation/ocr-jobs/${jobId}`, async (route) => {
        if (route.request().method() === "DELETE") {
            released = true;
            await route.fulfill({ status: 204 });
            return;
        }
        await route.fulfill({ json: responseDto({
            jobId, status: "SUCCEEDED", result: {
                schemaVersion: 1, imageId,
                regions: [{ segmentId: "exit", sourceText: "出口", readingOrder: 0 }],
            },
        }) });
    });
    await page.route("**/api/v1/image-translation/translations", async (route) => {
        const payload = route.request().postDataJSON();
        expect(payload.segments).toEqual([{ id: "exit", text: "出口" }]);
        await route.fulfill({ json: responseDto({
            requestId: payload.requestId,
            segments: [{ id: "exit", status: "TRANSLATED", translatedText: "출구" }],
        }) });
    });
    await page.route("**/api/v1/wordbook/entries**", async (route) => {
        const request = route.request();
        if (request.method() === "POST") {
            expect(request.headers()["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
            expect(request.postDataJSON()).toMatchObject({
                sourceText: "出口", targetText: "출구", sourceKind: "SCREENSHOT_PICKER",
            });
            stored = true;
            await route.fulfill({ status: 201, json: responseDto({ entry, duplicate: false }) });
        } else if (request.method() === "DELETE") {
            expect(request.headers()["if-match"]).toBe('"1"');
            stored = false;
            await route.fulfill({ status: 204 });
        } else {
            await route.fulfill({ json: responseDto({ items: stored ? [entry] : [], nextCursor: null }) });
        }
    });

    // 실행: 운영용 라우트로 이동해 파일을 올리고 선택한 표현을 저장한다.
    await page.goto("/ko");
    const sidebar = page.getByTestId("app-sidebar");
    await expect(sidebar.getByRole("link", { name: "카메라·스크린샷 번역" })).toHaveAttribute("href", /camera-translation$/);
    await expect(sidebar.getByRole("link", { name: "단어장", exact: true })).toHaveAttribute("href", /wordbook$/);
    await expect(page.getByTestId("service-card-wordbook")).toHaveAttribute("href", /wordbook$/);
    await page.getByTestId("service-card-cameraTranslation").click();
    const png = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        return canvas.toDataURL("image/png").split(",")[1];
    });
    await page.locator('input[type="file"]').setInputFiles({
        name: "screenshot.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
    });
    await page.getByRole("button", { name: "글자 읽기" }).click();
    await page.getByRole("button", { name: "선택 항목 번역" }).click();
    await page.getByRole("button", { name: "단어장에 저장" }).click();
    await expect(page.getByRole("button", { name: "저장됨" })).toBeVisible();

    // 검증: OCR 작업은 정리되며 별도 화면 진입 후 저장한 표현을 다시 읽고 삭제한다.
    await expect.poll(() => released).toBe(true);
    await sidebar.getByRole("link", { name: "단어장", exact: true }).click();
    await expect(page.getByRole("main").getByText("출구", { exact: true })).toBeVisible();
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "삭제", exact: true }).click();
    await expect(page.getByText("아직 저장한 표현이 없습니다.")).toBeVisible();
});

test("가상 카메라에서 사진을 찍고 카메라 스트림을 종료한다", async ({ page }) => {
    // 준비: 사용자 카메라 대신 Chromium의 합성 영상 입력을 사용한다.
    await mockCommonPageDependencies(page);
    await mockIdleWebSocket(page);

    // 실행: 카메라를 열고 첫 프레임을 캡처한다.
    await page.goto("/ko/camera-translation");
    await page.getByRole("button", { name: "카메라 켜기" }).click();
    const capture = page.getByRole("button", { name: "사진 찍기" });
    await expect(capture).toBeEnabled();
    await capture.click();

    // 검증: 촬영한 사진이 표시되고 영상 입력은 즉시 해제된다.
    await expect(page.locator('img[src^="blob:"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "글자 읽기" })).toBeEnabled();
    await expect.poll(() => page.locator("video").evaluate(
        (video: HTMLVideoElement) => video.srcObject === null,
    )).toBe(true);
});
