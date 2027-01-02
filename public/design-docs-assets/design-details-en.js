'use strict';

pages['design-details-en'] = `
<article data-original lang="en"><h1>I thought I’d matched the mockup. Then I zoomed in on a button.</h1>
<p>At thumbnail size the backgrounds looked similar and the layouts lined up nicely. Then I zoomed in on the cat button on the login screen. Two different sizes. Time to get the browser to measure them for me.</p>
<h2>1. What counts as a match?</h2>
<p>I matched buttons by name across the mockup, the previous site and the revision. The counts include repeat measurements on desktop and mobile in light and dark themes.</p>
<div class="table"><table><thead><tr><th>Dimensions compared with the mockup</th><th>Interim</th><th>Final</th></tr></thead><tbody><tr><td>Button height and corner radius</td><td>418/426</td><td>426/426</td></tr>
<tr><td>Dialog width and corner radius</td><td>102/102</td><td>102/102</td></tr></tbody></table></div>
<p>At the interim check, adding button width brought the number of matches down to 242. Adding dialog height brought that count down to 34. <strong>Should I really try to erase all those differences?</strong></p>
<h2>2. Think about the friends page and the profile dialog</h2>
<p>The friends page has five tabs, including search and the blocked list. Give every tab a fixed width across pages with different tab counts and you can run out of room. A profile dialog needs room to grow taller as it gains fields.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">A size differs from the mockup
   ├─ Same role, different height
   │     → Check shared button dimensions
   └─ Different tab or field count
         → Does the content fit comfortably?
</code></pre>
<h2>3. Zooming back out</h2>
<p>The final review covered 375 screen conditions across desktop and mobile. Those 426 comparisons count measurements across themes and widths. There aren’t 426 different kinds of buttons hiding in the app.</p>
<p>What started with a cat button turned into a decision about <strong>which way each control should be free to grow</strong>. Next time I’d like to put that in the mockup from the start.</p></article>
`;
