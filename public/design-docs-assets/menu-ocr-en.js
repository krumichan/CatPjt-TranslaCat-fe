'use strict';

pages['menu-ocr-en'] = `
<article data-original lang="en"><h1>We read more of the Japanese menu. Where did the edamame go?</h1>
<p>I opened the same vertical Japanese menu in both versions. The new one read so much more of it. Then I noticed an edamame dish the old version had picked up was gone. <strong>The score can go up while the one dish you wanted disappears.</strong></p>
<h2>1. A character versus a whole line</h2>
<p>I picked 29 phrases totaling 198 characters from four photos and one browser screenshot. I used the same images to compare just the optical character recognition (OCR) step.</p>
<div class="table"><table><thead><tr><th>Measure</th><th>Original</th><th>Revised</th></tr></thead><tbody><tr><td>Character accuracy overall</td><td>53.5%</td><td>81.8%</td></tr>
<tr><td>Exact phrase matches</td><td>13/29</td><td>14/29</td></tr>
<tr><td>Character accuracy on the vertical menu</td><td>27.6%</td><td>75.0%</td></tr>
<tr><td>Average recognition time</td><td>1.548 s</td><td>1.057 s</td></tr></tbody></table></div>
<p>Character accuracy gained 28.3 percentage points. The net gain in perfect phrases was one. A single wrong character costs a whole line its exact match.</p>
<h2>2. Could I place an order?</h2>
<p>Try this invented menu line. The price is just for illustration.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">枝豆  380円
   ├─ 枝豆  38円 → Right dish, wrong price
   └─ Missing row → No dish to choose
</code></pre>
<p>Keeping the direction and reading order of vertical text helped. But would you order confidently if your dish had the price from the next column?</p>
<h2>3. Two lists for next time</h2>
<p>I want one list of lines we gained and another of <strong>lines we used to get right and lost</strong>. I could stare at the first list all day and never find the edamame.</p>
<p>These scores cover reading the original text in five images. To judge the Korean translation, we still have to read the translation itself.</p></article>
`;
