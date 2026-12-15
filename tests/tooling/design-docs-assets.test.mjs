import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Script } from "node:vm";

const assetRoot = new URL("../../public/design-docs-assets/", import.meta.url);

test("the design guide loads the verified Mermaid distribution before the diagram renderer", () => {
  // 저장소의 LF와 Windows 체크아웃의 CRLF를 같은 배포본으로 판정한다.
  const html = readFileSync(new URL("index.html", assetRoot), "utf8");
  const source = readFileSync(new URL("mermaid.min.js", assetRoot), "utf8").replaceAll("\r\n", "\n");

  // 배포본을 갱신할 때는 실제 문서 렌더링을 확인한 파일의 해시로 교체한다.
  const digest = createHash("sha256").update(source).digest("hex");
  assert.equal(digest, "d0830a6c05546e9edb8fe20a8f545f3e0dc7c4c3134d584bad9c13a99d7a71e0");
  assert.doesNotThrow(() => new Script(source, { filename: "mermaid.min.js" }));

  // 일반 스크립트는 HTML에 선언한 순서대로 실행되어야 한다.
  const scripts = Array.from(html.matchAll(/<script defer src="\/design-docs-assets\/([^"]+)"/g), match => match[1]);
  assert.ok(scripts.includes("mermaid.min.js"));
  assert.ok(scripts.indexOf("mermaid.min.js") < scripts.indexOf("diagram-images.js"));
});
