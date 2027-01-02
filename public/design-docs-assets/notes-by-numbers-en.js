'use strict';

pages['notes-by-numbers-en'] = `
<article data-original lang="en"><h1>How did twelve stories turn into 46 files and 90 views?</h1>
<p>“Did all twelve go live?” I opened the record and found 37, 46 and 90 staring back at me. Even I needed a minute.</p>
<h2>1. Rewind one release</h2>
<p>We had three notes about a podcast, deployment and architecture. Then we added twelve, from the receipt mystery to the audio conversion experiment.</p>
<div class="table"><table><thead><tr><th>What we counted</th><th>Arithmetic</th><th>Result</th></tr>
</thead><tbody><tr><td>Changed files</td><td>12 stories × 3 languages + index</td><td>37</td></tr>
<tr><td>Published stories and index</td><td>15 stories × 3 languages + index</td><td>46</td></tr>
<tr><td>Browser combinations</td><td>15 stories × 3 languages × 2 widths</td><td>90</td></tr></tbody></table></div>
<p>That extra one matters. An article can sit happily on a server while readers have no link to click.</p>
<h2>2. Follow the receipt</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Korean index → Open receipt story
  ↓ Switch to Japanese
  ↓ Check the same story and 1,188
  ↓ Back → Korean story
  ↓ Return to all notes</code></pre>
<p>That’s one trip through the site. The right file can arrive and a language switch can still send me to the wrong story. I tried it at <strong>1360px and 390px</strong>.</p>
<h2>3. But there are more stories now!</h2>
<p>Exactly. The 46 matching files and 90 passing checks belong to <strong>those first 15 stories</strong>. This one didn’t even exist yet.</p>
<p>I want to come back after the next batch. The numbers will change. I wonder if the arithmetic will still work.</p></article>
`;
