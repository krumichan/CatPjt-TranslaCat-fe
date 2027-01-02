'use strict';

pages['clickable-guides-en'] = `
<article data-original lang="en"><h1>What if you could click the buttons in the manual?</h1>
<p>“I want to do three Japanese writing exercises every morning at eight.” Would a description of every button on the settings page get you there?</p>
<p>I could read the whole page and still wonder what to press next. <strong>What if I could press the button right there in the manual?</strong></p>
<h2>1. Same setting, one extra step</h2>
<p>I captured our first example, making a study plan with web AI, on desktop and mobile separately. It took 12 steps on mobile and 11 on desktop. Shrinking the desktop picture would have lost a step.</p>
<div class="table"><table><thead><tr><th>Question</th><th>Numbered diagram</th><th>Walkthrough</th></tr></thead><tbody><tr><td>What does this do?</td><td>Look up the number</td><td>Read the tip for this step</td></tr>
<tr><td>Where next?</td><td>Find the next image</td><td>Tap the red dotted outline</td></tr>
<tr><td>Am I done?</td><td>Compare with the description</td><td>See how to check the result</td></tr></tbody></table></div>
<p>I kept the numbered diagrams. Nobody wants to tap through twelve steps to look up one button.</p>
<h2>2. Practice on a picture</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Choose a learning goal
   ↓
Tap the red outline in the screenshot
   ↓
Check the next screen and progress
   ├─ Missed something? Go back or zoom in
   └─ Finished? See how to confirm it worked
</code></pre>
<p>A wrong tap on a screenshot won’t change your real schedule. You don’t even have to connect an external AI service.</p>
<h2>3. How we ended up with 2,028 screenshots</h2>
<p>We added 99 walkthroughs across 69 pages. Three languages and two screen formats gave us <strong>99 × 3 × 2 = 594 combinations</strong>. Each procedure needed multiple views, bringing the new screenshots to 2,028.</p>
<p>We used sample data and the responsive website for mobile. We checked 339 steps across 54 representative combinations in the browser. Answering that last question turned out to matter as much as taking the pictures. “Where can I see that it worked?”</p></article>
`;
