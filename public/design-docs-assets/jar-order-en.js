'use strict';

pages['jar-order-en'] = `
<article data-original lang="en"><h1>How can 2,355 entries match when the files differ?</h1>
<p>Two files gave me different fingerprints. I opened them up and <strong>all 2,355 entries matched</strong>. Wait, can both statements be true?</p>
<h2>1. Take the book apart</h2>
<p>I compared the official TranslaCat Core JAR with a rebuild using the same JDK. A JAR packs files together using the ZIP format.</p>
<div class="table"><table><thead><tr><th>Comparison</th><th>Result</th></tr>
</thead><tbody><tr><td>Whole archive fingerprint</td><td>Different</td></tr>
<tr><td>Entry names and contents</td><td>2,355 matched</td></tr>
<tr><td>Compressed data and file modes</td><td>Matched</td></tr>
<tr><td>Dependency JARs</td><td>209 matched</td></tr></tbody></table></div>
<p>Imagine checking the ink on each loose page. Now look at the binding.</p>
<h2>2. Try it with two pages</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Same pages A and B
  ├─ Book 1 → A → B → directory
  └─ Book 2 → B → A → directory
       ↓
  Read from the start and the order differs</code></pre>
<p>The real archives differed in entry order and recorded times, among other details. Looking up each entry by name answers a different question from reading straight through.</p>
<h2>3. So are they the same?</h2>
<p>I kept both results. <strong>Different archives, matching entries on the checks we ran.</strong> Eight startup checks and eight focused regression checks on the rebuild also passed.</p>
<p>An earlier build lacked the detail for this comparison. That gave me one more thing to save next time.</p></article>
`;
