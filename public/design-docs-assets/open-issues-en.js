'use strict';

pages['open-issues-en'] = `
<article data-original lang="en"><h1>Why leave the issues open after 52 tests passed?</h1>
<p>First 27 passes, then another 25. <strong>52 green lights</strong> and three open issues. Had I forgotten to close them? Let’s pull up that day’s notes.</p>
<h2>1. Three meanings of done</h2>
<p>This was round five of work on text translation. I tracked one feature across the server, the web app and the docs.</p>
<div class="table"><table><thead><tr><th>Area</th><th>Evidence</th><th>Status then</th></tr>
</thead><tbody><tr><td>Server</td><td>27 passes and translation both ways on two models</td><td>In review</td></tr>
<tr><td>Web</td><td>25 passes plus browser permissions and model switching</td><td>In review</td></tr>
<tr><td>Docs</td><td>Implementation and dev checks recorded</td><td>In progress</td></tr></tbody></table></div>
<p>The first two rows add up to 52. The last one tells the next reader how far the evidence goes.</p>
<h2>2. After the lights turned green</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Development checks pass
  ├─ Can I use a real account?
  ├─ How much server capacity does it take?
  └─ Is the translation readable?
       ↓
  Track release and follow-up checks</code></pre>
<p>Switching models and getting a sentence back is one test. Reading it to see whether it sounds natural takes another. That quality review was still ahead of us.</p>
<h2>3. The line I look for</h2>
<p>Right under “52 passed” I like to write <strong>what to check next</strong>. A few days later I can pick up there without counting all 52 again.</p></article>
`;
