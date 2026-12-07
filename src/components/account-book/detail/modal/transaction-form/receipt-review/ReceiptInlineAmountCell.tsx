import type { Props } from "./ReceiptInlineAmount";
import { ReceiptInlineAmount } from "./ReceiptInlineAmount";

export { ReceiptInlineAmount } from "./ReceiptInlineAmount";

export default function ReceiptInlineAmountCell(props: Props) {
    return <td className="min-w-44 px-3 py-3 text-right"><ReceiptInlineAmount {...props} /></td>;
}
