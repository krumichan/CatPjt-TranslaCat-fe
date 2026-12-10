import { expect, type APIRequestContext } from "@playwright/test";

export type ReceiptRuntimeIdentity = {
    runId: string;
    sourceFingerprint: string;
    startedAt: string;
    processId: number;
    workingDirectory: string;
    commandFingerprint: string;
    gitHead: string | null;
    providerCallCount: number;
};

/** 領収書のライブ試験に先立ち、期待した実行 ID とソース指紋のサーバーかを検査し、その実行の識別情報を返す。 */
export async function assertReceiptRuntimePreflight(
    api: APIRequestContext,
    accountBookId: number | string,
    authorization: string,
): Promise<ReceiptRuntimeIdentity> {
    const expectedRunId = process.env.E2E_RECEIPT_EXPECTED_RUN_ID;
    const expectedFingerprint = process.env.E2E_RECEIPT_EXPECTED_SOURCE_FINGERPRINT;
    expect(expectedRunId, "E2E_RECEIPT_EXPECTED_RUN_ID is required for LIVE receipt tests.").toBeTruthy();
    expect(expectedFingerprint, "E2E_RECEIPT_EXPECTED_SOURCE_FINGERPRINT is required for LIVE receipt tests.").toMatch(/^[a-f0-9]{64}$/);

    // 期待値がそろった後だけ事前確認の API を呼び、別のプロセスを同じ試験として扱わない。
    const response = await api.get(
        `account-books/${accountBookId}/transactions/receipt-runtime-preflight`,
        { headers: { Authorization: authorization } },
    );
    expect(response.status(), "BE must reach the expected AI runtime before any receipt upload.").toBe(200);
    const envelope = await response.json() as { body: ReceiptRuntimeIdentity };
    expect(envelope.body.runId).toBe(expectedRunId);
    expect(envelope.body.sourceFingerprint).toBe(expectedFingerprint);
    expect(envelope.body.processId).toBeGreaterThan(0);
    expect(envelope.body.startedAt).toBeTruthy();
    expect(envelope.body.workingDirectory).toBeTruthy();
    return envelope.body;
}

/** 応答に記録された実行 ID、ソース、プロセス ID、起動時刻を事前確認と照合する。欠落や不一致は試験を失敗させる。 */
export function expectSameReceiptRuntime(
    expected: ReceiptRuntimeIdentity,
    actual: ReceiptRuntimeIdentity | null | undefined,
): void {
    expect(actual, "analysis must report its process-start runtime identity").toBeTruthy();
    expect(actual!.runId).toBe(expected.runId);
    expect(actual!.sourceFingerprint).toBe(expected.sourceFingerprint);
    expect(actual!.processId).toBe(expected.processId);
    expect(actual!.startedAt).toBe(expected.startedAt);
}
