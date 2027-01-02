'use strict';

pages['comment-review-en'] = `
<article data-original lang="en"><h1>How do you review comments and line breaks across 1,295 files?</h1>
<p>“I’ll explain why we save first.” Sounds easy. Now imagine opening the file again and finding two functions where one used to be. Which one gets the comment?</p>
<h2>1. What I read first</h2>
<p>Here’s a small example of a decision that kept coming up as I worked across TranslaCat repositories.</p>
<div class="table"><table><thead><tr><th>Code today</th><th>If I paste the note</th><th>First question</th></tr>
</thead><tbody><tr><td>Same function</td><td>Useful context</td><td>Do we still save first?</td></tr>
<tr><td>Function split</td><td>Possibly misplaced</td><td>Which half saves?</td></tr>
<tr><td>Already explained</td><td>Repeated advice</td><td>Is the existing note enough?</td></tr></tbody></table></div>
<p>A true statement yesterday can mislead the next reader if the order changed today.</p>
<h2>2. Reading words and behavior separately</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Old record → Compare with current code
  ├─ Clear match → Review the edit
  │     ↓ Check executable parts and tests
  └─ Unclear match → Keep for follow-up</code></pre>
<p>When whitespace turns a whole diff red, comparing the executable parts helps. To check the word “first” I still have to read the call order.</p>
<h2>3. What made the count</h2>
<p>We merged verified comment and line break edits across <strong>1,295 files</strong>. I left <strong>361 paths</strong> from older records out of that count pending review. Some might already have the explanation.</p>
<p>Turns out the most expensive word in my opening line was “first.”</p></article>
`;
