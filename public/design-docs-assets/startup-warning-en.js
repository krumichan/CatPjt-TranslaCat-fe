'use strict';

pages['startup-warning-en'] = `
<article data-original lang="en"><h1>I followed a build warning and found the answer in the database</h1>
<p>A warning jumped out of a long Docker build log. Farther down the page the service failed its readiness check. Read those lines together and it feels like a solved case.</p>
<h2>1. Cut the screen into three pieces</h2>
<p>Luckily we’d saved the failure log. This time I wrote down the question each stage could answer.</p>
<div class="table"><table><thead><tr><th>Stage</th><th>Question</th><th>Clue</th></tr>
</thead><tbody><tr><td>Build</td><td>Did we produce something runnable?</td><td>Startup began after the warning</td></tr>
<tr><td>Startup</td><td>Do the app and database agree?</td><td>JPA type validation stopped</td></tr>
<tr><td>Readiness</td><td>Can we serve requests?</td><td>Still waiting</td></tr></tbody></table></div>
<p>The last line told me we weren’t ready. The second finally told me where to look.</p>
<h2>2. The app expected a larger field</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Field for reading information
  ├─ App expects → long text
  └─ Database then → short text
       ↓
  JPA reports a mismatch → startup stops</code></pre>
<p>That explains how we stopped before writing a single character. The app checked the shape of the field as it started.</p>
<h2>3. We already had the change on file</h2>
<p>The change script was in the code at the time. It hadn’t reached the database when startup failed. I’d updated the recipe before anyone cooked from it.</p>
<p>By the time I investigated, the server was already returning <strong>HTTP 200</strong> with validation enabled. I could close the history book and leave the working server alone.</p></article>
`;
