import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

import * as review from "../../src/utils/account-book/receiptReview.ts";
import * as batch from "../../src/utils/account-book/receipt-review/batch.ts";
import * as submission from "../../src/utils/account-book/receipt-review/submission.ts";

// 실제 훅의 콜백을 실행한다. React 상태, 파일 미리보기와 번역만 격리한다.
function loadHook(name, modules) {
  const path = new URL(`../../src/hooks/account-book/detail/receipt/${name}.ts`, import.meta.url);
  const source = readFileSync(path, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });

  // 환경별 검토 모드 차이를 없애고 실제 거래·파일은 전송하지 않는다.
  const exports = {};
  runInNewContext(outputText, {
    exports, AbortController, crypto: globalThis.crypto,
    URL: { createObjectURL: () => "blob:test", revokeObjectURL() {} },
    process: { env: { NEXT_PUBLIC_RECEIPT_REVIEW_ASSISTED: "false" } },
    require: key => {
      assert.ok(key in modules, `Unexpected module: ${key}`);
      return modules[key];
    },
  });
  return exports;
}

/** render를 다시 호출하면 후보·등록 시도·대기열을 보존한 다음 화면 상태를 얻는다. */
export function receiptWorkflow(props) {
  let index = 0;
  const slots = [];
  const react = {
    useState(initial) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot], value => {
        slots[slot] = typeof value === "function" ? value(slots[slot]) : value;
      }];
    },
    useRef(initial) {
      const slot = index++;
      return slots[slot] ??= { current: initial };
    },
    useEffect() {},
    useMemo: calculate => calculate(),
  };

  // 검토 훅과 업로드 훅을 하나의 렌더 순서로 묶어 실제 삭제 및 재분석 경로를 거친다.
  const modules = {
    react, "next-intl": { useTranslations: () => key => key },
    "@/utils/account-book/receiptReview": review,
    "@/utils/account-book/receipt-review/batch": batch,
    "@/utils/account-book/receipt-review/submission": submission,
  };
  modules["./useReceiptReview"] = loadHook("useReceiptReview", modules);
  const { useReceiptWorkflow } = loadHook("useReceiptWorkflow", modules);
  return () => {
    index = 0;
    return useReceiptWorkflow({ accountBookCurrencyCode: "JPY", ...props });
  };
}
