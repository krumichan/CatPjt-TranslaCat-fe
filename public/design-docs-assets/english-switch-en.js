'use strict';

pages['english-switch-en'] = `
<article data-original lang="en"><h1>Why did one English button take four repositories?</h1>
<p>Put Korean, Japanese and English side by side and we’re done, right? Imagine picking English, opening a lesson and still getting an explanation in Korean.</p>
<h2>1. One click, four places to look</h2>
<p>Our English update touched four TranslaCat repositories. Here’s the question I’d ask each one.</p>
<div class="table"><table><thead><tr><th>Area</th><th>Question</th></tr>
</thead><tbody><tr><td>Web</td><td>What words appear on screen?</td></tr>
<tr><td>Core server</td><td>Will it remember my choice?</td></tr>
<tr><td>Language learning</td><td>Can I separate what I study from how it’s explained?</td></tr>
<tr><td>AI</td><td>Which language do we request in the answer?</td></tr></tbody></table></div>
<p>If I’m learning Japanese through English, I’d like to keep 猫 on the page and see its meaning in English.</p>
<h2>2. A lesson in my head</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Interface → English
  ↓ Study language → Japanese
  ↓ Today’s word → 猫
  ├─ Reading → ねこ
  └─ English meaning → cat</code></pre>
<p>I made up this little lesson to show the problem. Translate everything into English and I lose the very word I came to learn.</p>
<h2>3. Counting the old data on launch day</h2>
<p>When we registered reference data for Korean, Japanese and English, we compared fingerprints of <strong>30 existing records</strong> before and after. All matched. We still had to read the English to judge how it sounded.</p>
<p>Two questions stick with me. Will my choice survive reopening the page? And <strong>will the cat still be there?</strong></p></article>
`;
