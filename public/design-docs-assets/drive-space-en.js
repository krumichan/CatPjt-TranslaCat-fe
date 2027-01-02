'use strict';

pages['drive-space-en'] = `
<article data-original lang="en"><h1>I put the files back and had 200GB more room</h1>
<p>The restore finished and I had 200GB more free space. My first thought was <strong>Did I miss an entire folder?</strong></p>
<h2>1. Same drive, different numbers</h2>
<p>I kept TranslaCat and other projects on this drive. I made a separate backup, changed the file system and put the files back.</p>
<div class="table"><table><thead><tr><th>Measure</th><th>Before</th><th>After restore</th></tr>
</thead><tbody><tr><td>File system</td><td>exFAT</td><td>NTFS</td></tr>
<tr><td>Allocation unit</td><td>256KB</td><td>4KB</td></tr>
<tr><td>Free space</td><td>217.59GB</td><td>417.59GB</td></tr></tbody></table></div>
<p>An allocation unit is the size of one chunk the drive hands out. Think of all the tiny files in a source folder.</p>
<h2>2. Give a 5KB file a home</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Example file of 5KB
  ├─ 256KB units → 1 chunk  → 256KB
  └─   4KB units → 2 chunks →   8KB</code></pre>
<p>Imagine a regular file stored in whole chunks. Look at the waste on the first line. Real file sizes and storage methods vary, so this example can’t account for the entire 200GB.</p>
<h2>3. The number I liked even more</h2>
<p>I checked <strong>865,920 restored entries</strong> against the final backup list. Zero discrepancies in paths, sizes or modification times. That check stops short of reading every byte again.</p>
<p>The extra space gave me a scare. That zero let me breathe.</p></article>
`;
