import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

// 実際のハンドラーを読み、タップと同じ呼び出しで明細が先に開くことを確認する。
const source = readFileSync("ReceiptReviewCard.tsx","utf8");
const handler = source.match(/const focusPaymentDetails = [\s\S]*?\n    };/)[0];
for (const [paymentIssueField,count,expected] of [
  ["purchaseTotal",1,"purchaseTotal"],["paymentBreakdown",1,"paymentBreakdown"],
  ["cashTendered",1,"cashTendered"],["paymentBreakdown",0,"cashTendered"],
  [undefined,0,"purchaseTotal"],[undefined,2,"paymentBreakdown"]
]) {
  const details = {open:false};
  let focused;
  const document = { getElementById(id) { return {focus() { assert.ok(details.open); focused=id; }}; }};
  runInNewContext(handler+"\nfocusPaymentDetails();", {
    item:{clientId:"receipt",paymentBreakdown:Array(count)}, paymentIssueField,
    paymentDetailsRef:{current:details}, document, receiptFieldId:(_,field)=>field,
  });
  assert.equal(focused, expected);
}
console.log("PASS 6 synchronous focus routes");
