'use strict';

pages['receipt-math-en'] = `
<article data-original lang="en"><h1>How did a ¥1,188 purchase turn into ¥108 in my ledger?</h1>
<p>I took a picture of a ¥1,188 receipt and the expense came out to ¥108. Had the scanner cropped off a digit? I opened the analysis and there it was, <strong>the full ¥1,188, in plain sight.</strong></p>
<h2>1. Even the arithmetic checked out</h2>
<p>Here are three amounts from the receipt I investigated in October 2026. The last column shows the labels the AI initially gave them.</p>
<div class="table"><table><thead><tr><th>Amount</th><th>Meaning on the receipt</th><th>First reading</th></tr></thead><tbody><tr><td>¥1,080</td><td>Subtotal before tax</td><td>Points redeemed</td></tr>
<tr><td>¥108</td><td>Consumption tax</td><td>Card payment</td></tr>
<tr><td>¥1,188</td><td>Total</td><td>Total</td></tr></tbody></table></div>
<p>Imagine you’d redeemed ¥1,080 in reward points and put the balance on a card. The card charge really would be ¥108. That’s the purchase the ledger thought I’d made.</p>
<h2>2. Two ways to pass the same check</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">1,080 + 108 = 1,188
   ├─ Subtotal + tax → ¥1,188 spent
   └─ Points + card  → ¥108 on the card
</code></pre>
<p>Both rows add up. Every required field has a value. I could have run the same check a hundred times and it would have passed every time.</p>
<p>I revised the extraction instructions to distinguish the subtotal, tax and points redeemed, and tightened the checks on the payment breakdown. <strong>Which label was printed beside the amount?</strong> That was the question the sum couldn’t answer.</p>
<h2>3. Another photo?</h2>
<p>Luckily, the original photo had two receipts side by side. I ran that same image through again. The troublesome receipt came back at <strong>¥1,188</strong>, and the one beside it at <strong>¥524</strong>.</p>
<p>I kept the number of automatic retries the same. The first analysis and validation took 7.57 seconds for both receipts together. That timing excludes currency conversion and saving to the ledger.</p>
<p>Now when an expense looks odd, I start with the words next to the numbers. In this case, a single label, “points,” sent ¥1,080 to the wrong place.</p></article>
`;
