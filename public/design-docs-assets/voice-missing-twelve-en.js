'use strict';

pages['voice-missing-twelve-en'] = `
<article data-original lang="en"><h1>The first translation came nearly four seconds sooner. Where did the 12 people go?</h1>
<p>On the microphone test, the first translation took 9.29 seconds. The trial version took 5.48. <strong>We’d saved 3.81 seconds.</strong> Tempting to ship it right away, right?</p>
<p>Then I put the transcripts side by side. The old version had picked up the attendance figure. In the trial version, “12 people” had vanished.</p>
<h2>1. When can I start reading?</h2>
<p>On December 31, 2026, I compared microphone input and a Japanese street interview separately. “Subtitle” means the first source text to appear. “Translation” means the first text in the target language.</p>
<div class="table"><table><thead><tr><th>Milestone</th><th>Original</th><th>Trial</th></tr></thead><tbody><tr><td>Mic, first subtitle</td><td>3.92 s</td><td>2.99 s</td></tr>
<tr><td>Mic, first translation</td><td>9.29 s</td><td>5.48 s</td></tr>
<tr><td>Video, first subtitle</td><td>2.60 s</td><td>2.00 s</td></tr>
<tr><td>Video, first translation</td><td>4.44 s</td><td>5.31 s</td></tr>
<tr><td>Video, first finalized translation</td><td>13.00 s</td><td>12.04 s</td></tr></tbody></table></div>
<p>Look at the video. The first translation arrived later, yet the first translation that stopped changing arrived sooner.</p>
<h2>2. What survived the end of the sentence?</h2>
<p>Here’s a short example I wrote to illustrate the problem.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">“The number of people attending…”
       ↓ A partial translation appears
“The number of people attending is 12.”
       ↓ Check after the speaker finishes
12 people ✓  or  number missing ✗
</code></pre>
<p>Both versions also struggled with Thursday and 3 p.m. on the mic test. They did convey the final report and the instruction to hold off on sending it. Pretty important to know when to show up for the meeting, though.</p>
<h2>3. Why I held back the release</h2>
<p>We worked on picking up quantities at the end of a sentence and separating questions from answers. The follow-up build passed 991 automated checks. The timings above came from the earlier recording comparison.</p>
<p>Next time I time the subtitles, I’m saving a column for one more question. <strong>Can I tell how many people are coming just by reading this?</strong></p></article>
`;
