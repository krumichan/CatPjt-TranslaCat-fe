'use strict';

pages['server-cleanup-en'] = `
<article data-original lang="en"><h1>How I freed 7.89GB without stopping a server</h1>
<p>I found an old release sitting on a server. Safe to remove? I pictured myself ten minutes later, scrambling to bring that version back after a bad update.</p>
<h2>1. Add up four machines</h2>
<p>Here’s the space I recovered across four TranslaCat servers that day. Sorting the numbers makes the difference jump out.</p>
<div class="table"><table><thead><tr><th>Role</th><th>Space recovered</th></tr>
</thead><tbody><tr><td>Chat</td><td>94MB</td></tr>
<tr><td>AI</td><td>155MB</td></tr>
<tr><td>Language learning</td><td>504MB</td></tr>
<tr><td>Core</td><td>7.14GB</td></tr></tbody></table></div>
<p>The recorded total was about <strong>7.89GB</strong>. Next time I’d start by asking where things tend to pile up.</p>
<h2>2. That image I nearly threw away</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Cleanup candidates
  ├─ Running or needed for rollback → Keep
  ├─ Volume holding data → Keep
  ├─ Purpose unclear → Set aside
  └─ Confirmed unused image → Remove</code></pre>
<p>I also cleared archived logs older than 14 days. That was the cut for this particular job. Sometimes I need older records to piece together a failure.</p>
<h2>3. What I checked after the space came back</h2>
<p>The services stayed in the same state without a restart. Two places had no log size limit at the time, though. I could see that free space filling up again.</p>
<p>Next to “How much did we clear?” I added one question for next time. <strong>What’s going to grow back?</strong></p></article>
`;
