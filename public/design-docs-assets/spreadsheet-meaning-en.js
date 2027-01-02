'use strict';

pages['spreadsheet-meaning-en'] = `
<article data-original lang="en"><h1>All 200 Excel formulas survived. Was the translation right?</h1>
<p>The translated workbook opened. Its formulas were intact. But on the second sheet, one cell told someone to <strong>wait</strong> and another told them to <strong>stop</strong>. Neither instruction was in the original.</p>
<h2>1. What can you tell by opening a file?</h2>
<p>The workbook we tested in November 2026 had 612 places to translate. We counted formulas and the values Excel had already calculated and stored separately.</p>
<div class="table"><table><thead><tr><th>Check</th><th>Result</th><th>What it tells us</th></tr></thead><tbody><tr><td>Text locations</td><td>612 preserved</td><td>Where the text goes</td></tr>
<tr><td>Formulas</td><td>200 preserved</td><td>How to calculate</td></tr>
<tr><td>Cached values</td><td>200 preserved</td><td>Previous results</td></tr>
<tr><td>Repeated phrases</td><td>Two added instructions</td><td>How the meaning changed</td></tr></tbody></table></div>
<p>It would have been easy to call it a day after the first three rows.</p>
<h2>2. Finding C52 and C100</h2>
<p>We’d picked 60 cells in advance for review. Both surprises fell outside that sample. I found them by grouping repeated phrases and reading their translations together.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Find matching source text on sheet 2
    ↓ Line up the translations
    ├─ C52  → Added a wait instruction
    └─ C100 → Added a stop instruction
    ↓
Check what the source asked people to do
</code></pre>
<p>Could we just strip out every “wait” and “stop”? Imagine removing the one instruction that actually tells someone when to stop.</p>
<h2>3. Words we deliberately kept</h2>
<p>In a later review, we checked that explicit instructions to wait and stop survived translation too. All 20 cells we checked across two small workbooks passed.</p>
<p>I now finish a review of a work sheet with one question. <strong>Would the person holding the translation do the same thing as the person holding the original?</strong></p></article>
`;
