import type { FixedCostFormModalProps } from "@/components/account-book/detail/modal/FixedCostFormModal.types";
import { FixedCostFormModalContent } from "@/components/account-book/detail/modal/FixedCostFormModalContent";
import { createPortal } from "react-dom";

/** 열린 고정비 폼을 브라우저 본문에 렌더링한다. 생성과 각 편집 대상을 별도 폼 인스턴스로 유지한다. */
export default function FixedCostFormModal(props: FixedCostFormModalProps) {
    const { isOpen, fixedCost } = props;

    if (!isOpen || typeof document === "undefined") {
        return null;
    }

    // 편집 대상이 바뀌면 이전 입력값을 유지하지 않도록 장부 항목 ID로 키를 만든다.
    const formKey = fixedCost ? `edit-${fixedCost.id}` : "create";

    return createPortal(
        <FixedCostFormModalContent key={formKey} {...props} />,
        document.body
    );
}
