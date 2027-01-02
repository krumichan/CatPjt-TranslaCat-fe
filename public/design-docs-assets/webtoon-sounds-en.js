'use strict';

pages['webtoon-sounds-en'] = `
<article data-original lang="en"><h1>How much longer does it take to read sound effects outside speech bubbles?</h1>
<p>Picture a door opening with a tiny “creak” beside it. Keep the drawing and change the word to “BANG.” Quite a different entrance, isn’t it? Both sounds sit outside the speech bubbles. Getting the dialogue right only tells part of the story.</p>
<h2>1. Giving sound its own score</h2>
<p>I picked six pages for sound effects and six more for comparison. Here’s the first run on the same 12 pages, before and after adding an extra recognition pass.</p>
<div class="table"><table><thead><tr><th>Measure</th><th>Original</th><th>Trial</th></tr></thead><tbody><tr><td>Sound effects recognized</td><td>5/23</td><td>23/23</td></tr>
<tr><td>Exact dialogue matches</td><td>16/20</td><td>19/20</td></tr>
<tr><td>Average OCR time</td><td>1.26 s</td><td>3.16 s</td></tr>
<tr><td>Translation request batches</td><td>11</td><td>11</td></tr></tbody></table></div>
<p>I was thrilled to pick up 18 more sounds. Still, <strong>one of the 20 dialogue samples differed from the original.</strong> I might have missed that with a single combined score.</p>
<h2>2. Where did the time go?</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">The same 12 pages
    ├─ Original pass → 1.26 s
    └─ Extra pass    → 3.16 s
             ↓
   11 translation batches either way
</code></pre>
<p>Reading the text from the images took an extra 1.90 seconds on average. We used simulated Korean translation responses, so these times cover recognition only.</p>
<h2>3. Would the sounds disappear if we sped things up?</h2>
<p>Next we ran two versions with the extra pass twice each under matching conditions. The average went from 2.327 to 2.265 seconds. We kept all 23 sounds and the 19 exact dialogue matches.</p>
<p>That was a separate experiment from the table above. What I really wanted to know was whether we’d still hear that little “creak” after shaving off some time. These were isolated tests before a live rollout.</p></article>
`;
