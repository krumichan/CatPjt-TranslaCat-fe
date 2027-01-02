'use strict';

pages['project-cleanup-en'] = `
<article data-original lang="en"><h1>I tidied the project. Where’s the extra space?</h1>
<p>A test result beside the source code, a note for tomorrow beside that. Give it a few days and even I start wondering <strong>will the app break if I delete this?</strong></p>
<h2>1. Who opens it next?</h2>
<p>I tried sorting by the next reader instead of the filename.</p>
<div class="table"><table><thead><tr><th>Material</th><th>New home</th><th>Next use</th></tr>
</thead><tbody><tr><td>57 documents and 9 JSON files</td><td>Docs repository</td><td>Explain a feature</td></tr>
<tr><td>5 sets of instructions</td><td>Shared workspace</td><td>Start another task</td></tr>
<tr><td>About 2GB of old test material</td><td>Archive</td><td>Compare past results</td></tr></tbody></table></div>
<p>That last row explains the missing space. Moving 2GB to another drawer on the same drive still leaves you with 2GB.</p>
<h2>2. After the move</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Move files
  ↓ Find checks using the old paths
  ↓ Update the scripts
  ├─ 17 Python tests
  ├─ PowerShell syntax check
  └─ Chat service build</code></pre>
<p>I knew the new address. The tools kept visiting the old house. I fixed the paths and called it a day once all three checks passed.</p>
<h2>3. What I did get back</h2>
<p>I could find a document without opening a string of old test runs. I’ve got a new question for the next cleanup. Am I short on <strong>disk space or time to find things?</strong></p></article>
`;
