import { expect, test } from "../fixtures/mock-test";
import { mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { responseDto } from "../support/mock-data";

test("붙여넣은 이미지 전체를 분할 번역하고 편집한 PNG를 저장한다", async ({ page }) => {
    // 새 브라우저의 최초 Next.js 컴파일을 포함한다. 각 기대값의 대기 시간은 유지한다.
    test.setTimeout(90_000);

    // 실제 계정과 클립보드 없이 요청 순서와 다른 응답 순서도 검사한다.
    await mockCommonPageDependencies(page);
    await mockIdleWebSocket(page);
    let requests = 0;
    let reads = 0;
    const jobId = "b17b6b94-5027-4dfa-9713-5ec3f3c212f1";
    const regions = Array.from({ length: 13 }, (_, i) => {
        const y = 24 + 94 * i;
        return {
            segmentId: "s" + i, readingOrder: i, sourceText: i === 0 ? "文".repeat(4001) : "例" + i,
            polygon: [[50, y], [550, y], [550, y + 64], [50, y + 64]],
        };
    });
    await page.route("**/api/v1/image-translation/ocr-jobs", async route => {
        const imageId = /name="imageId"\r\n\r\n([0-9a-f-]+)/.exec(route.request().postData() ?? "")?.[1];
        // 두 번째 요청은 확대된 한 구역만 인식한다. 원본과 다른 후보를 돌려준다.
        const recognized = ++reads === 1 ? regions : [{ ...regions[0], sourceText: "新しい候補" }];
        await route.fulfill({ json: responseDto({
            jobId, status: "SUCCEEDED", result: {
                schemaVersion: 1, imageId, image: { inputToImage: [1, 0, 0, 0, 1, 0] }, regions: recognized,
            },
        }) });
    });
    await page.route("**/api/v1/image-translation/ocr-jobs/*", route => route.fulfill({ status: 204 }));
    await page.route("**/api/v1/image-translation/translations", async route => {
        requests++;
        const body = route.request().postDataJSON();
        const items: { id: string; text: string; context?: string }[] = body.segments;
        expect(items.length).toBeLessThanOrEqual(12);
        expect(items.every(item => [...item.text].length <= 500)).toBeTruthy();
        expect(items.reduce((n, item) => n + [...item.text, ...(item.context ?? "")].length, 0))
            .toBeLessThanOrEqual(4000);
        await route.fulfill({ json: responseDto({
            requestId: body.requestId,
            segments: items.reverse().map(item => ({
                id: item.id, status: "TRANSLATED", translatedText: "번역 " + item.id,
            })),
        }) });
    });

    // 웹 페이지에서 생성한 PNG로 붙여넣기 동작을 수행한다.
    await page.goto("/ko/camera-translation");
    const start = page.getByRole("button", { name: "이미지 번역", exact: true });
    await expect(start).toBeVisible();
    await page.evaluate(async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 600;
        canvas.height = 1280;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob>(resolve => canvas.toBlob(value => resolve(value!)));
        const data = new DataTransfer();
        data.items.add(new File([blob], "test.png", { type: "image/png" }));
        document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, cancelable: true }));
    });
    await start.click();
    const download = page.getByRole("button", { name: "PNG 저장" });
    await expect(download).toBeVisible();
    await expect(page.getByText("번역 s12", { exact: true })).toBeVisible();
    expect(requests).toBeGreaterThan(1);

    // 번역문 교정은 서버를 다시 호출하지 않고 현재 페이지 합성본만 교체해야 한다.
    const before = requests;
    await page.getByRole("button", { name: "비교", exact: true }).click();
    await expect(page.getByRole("slider", { name: "비교" })).toBeVisible();
    await page.getByRole("button", { name: "편집", exact: true }).click();
    const result = page.getByRole("img", { name: "번역 결과" });
    const first = await result.getAttribute("src");
    await page.getByRole("textbox", { name: "번역 결과" }).first().fill("직접 교정");
    await expect(result).toHaveAttribute("src", /^blob:/);
    await expect(result).not.toHaveAttribute("src", first!);
    const event = page.waitForEvent("download");
    await download.click();
    expect((await event).suggestedFilename()).toBe("translation.png");
    expect(requests).toBe(before);

    // 확대 후보를 보기만 하면 교정문이 남아야 하며, 채택하면 해당 줄의 옛 번역만 폐기한다.
    const source = page.getByRole("textbox", { name: "원본", exact: true }).first();
    const translations = page.getByRole("textbox", { name: "번역 결과", exact: true });
    await page.getByRole("button", { name: "확대해서 다시 읽기", exact: true }).first().click();
    const apply = page.getByRole("button", { name: "원문에 적용", exact: true });
    await expect(apply).toBeVisible();
    await expect(page.getByRole("button", { name: "확대해서 다시 읽기", exact: true }).first()).toBeDisabled();
    await expect(source).toHaveValue("文".repeat(4001));
    await expect(translations.first()).toHaveValue("직접 교정");
    await apply.click();
    await expect(source).toHaveValue("新しい候補");
    await expect(translations.first()).toHaveValue("");
    await expect(translations.nth(1)).toHaveValue("번역 s1");
    expect(reads).toBe(2);
    expect(requests).toBe(before);
});
