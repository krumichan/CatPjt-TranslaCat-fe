import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const locales = ["ko", "ja", "en"];
const root = "src/components/docs/tours/";
const data = locales.map((locale) => JSON.parse(readFileSync(root + locale + ".json", "utf8")));

// 언어마다 같은 문서를 다루되 각 기기의 조작 수는 달라질 수 있다.
test("guide walkthroughs preserve task coverage across locales", () => {
    const expected = Object.keys(data[0]).sort();
    assert.ok(expected.length >= 69);
    assert.ok(Object.values(data[0]).flat().length >= 95);

    for (const [i, pages] of data.entries()) {
        assert.deepEqual(Object.keys(pages).sort(), expected);
        for (const [path, tours] of Object.entries(pages)) {
            const doc = "content/docs/" + path;
            assert.ok(existsSync(doc + "." + locales[i] + ".mdx") || existsSync(doc + "/index." + locales[i] + ".mdx"), doc);
            assert.equal(tours.length, data[0][path].length, path);
            assert.equal(new Set(tours.map((tour) => tour.title)).size, tours.length);

            // 어느 언어에서도 PC 전용 또는 모바일 전용 단계가 임의로 누락되지 않아야 한다.
            for (const [n, tour] of tours.entries()) {
                for (const device of ["pc", "mobile"]) {
                    const ids = (item) => item.steps.filter((step) => step[device]).map((step) => step.id);
                    assert.deepEqual(ids(tour), ids(data[0][path][n]), [locales[i], path, device, n].join(" "));
                }
            }
        }
    }
});

// 스스로 진행할 수 있는 절차와 원본 사진 안에 있는 버튼 영역만 허용한다.
test("every walkthrough has usable desktop and mobile frames", () => {
    for (const [i, pages] of data.entries()) {
        for (const [path, tours] of Object.entries(pages)) {
            for (const { title, steps, result } of tours) {
                const context = [locales[i], path, title].join(" ");
                assert.ok(title && result, context);
                assert.equal(new Set(steps.map((step) => step.id)).size, steps.length, context);

                for (const device of ["pc", "mobile"]) {
                    const sequence = steps.filter((step) => step[device]);
                    assert.ok(sequence.length >= 2, context + " " + device);
                    for (const step of sequence) {
                        const { src, width, height, box: [x, y, w, h] } = step[device];
                        assert.ok(step.action && !step.action.includes("undefined"), context);
                        assert.ok(src.startsWith("/images/guides/tours/" + locales[i] + "-" + device + "-") && !src.includes("..") && existsSync("public" + src), src);
                        assert.ok(x >= 0 && y >= 0 && w > 3 && h > 3 && x + w <= width + 1 && y + h <= height + 1, src);
                    }
                }
            }
        }
    }
});
