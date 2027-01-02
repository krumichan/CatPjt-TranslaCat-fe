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
    await expect(sidebar.getByRole("link", { name: "사진 번역", exact: true })).toHaveAttribute("href", /camera-translation$/);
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
    // 뜻을 가리면 본문과 문맥을 함께 숨기고, 원하는 표현만 다시 열 수 있다.
    await page.getByRole("switch", { name: "뜻 가리기" }).check();
    await expect(page.getByText("출구", { exact: true })).toHaveCount(0);
    await page.getByRole("listitem").getByRole("button", { name: "뜻 보기" }).click();
    await expect(page.getByText("출구", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "삭제", exact: true }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "확인", exact: true }).click();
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

test("카메라 거절 후 파일로 진행하고 사라진 인식 작업은 같은 사진으로 다시 읽는다", async ({ page }) => {
    // 준비. 실제 장치에 접근하지 않고 첫 조회에서만 작업 만료를 재현한다.
    await mockCommonPageDependencies(page);
    await mockIdleWebSocket(page);
    await page.addInitScript(() => {
        Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
            value: async () => { throw new DOMException("denied", "NotAllowedError"); },
        });
    });
    const images: string[] = [];
    await page.route("**/api/v1/image-translation/ocr-jobs", async (route) => {
        const id = /name="imageId"\r\n\r\n([0-9a-f-]+)/.exec(route.request().postData() ?? "")?.[1];
        images.push(id ?? "");
        await route.fulfill({ status: 202, json: responseDto({ jobId: String(images.length), status: "QUEUED" }) });
    });
    await page.route("**/api/v1/image-translation/ocr-jobs/*", async (route) => {
        if (route.request().method() === "DELETE") return route.fulfill({ status: 204 });
        if (images.length === 1) return route.fulfill({ status: 404, json: {} });
        return route.fulfill({ json: responseDto({
            status: "SUCCEEDED",
            result: {
                schemaVersion: 1, imageId: images[1],
                regions: [{ segmentId: "station", sourceText: "東京駅", readingOrder: 0 }],
            },
        }) });
    });

    // 실행. 현재 사진을 유지해야 파일을 다시 고르지 않고 인식을 요청할 수 있다.
    await page.goto("/ko/camera-translation");
    await page.getByRole("button", { name: "카메라 켜기" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    const image = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
    await page.locator('input[type="file"]').setInputFiles({
        name: "station.png", mimeType: "image/png", buffer: Buffer.from(image, "base64"),
    });
    const read = page.getByRole("button", { name: "글자 읽기" });
    await read.click();
    await expect(page.getByText(/작업이 만료됐어요/)).toBeVisible();

    // 검증. 자동 재과금 없이 사용자 재시도로만 새 인식 작업을 만든다.
    expect(images).toHaveLength(1);
    await read.click();
    await expect(page.getByText("東京駅")).toBeVisible();
    expect(new Set(images).size).toBe(2);
});
