'use strict';

pages['readme-diagrams-en'] = `
<article data-original lang="en"><h1>Why I drew two diagrams for each of 13 repositories</h1>
<p>I sometimes pause at an arrow in a README. Are these two things connected? Or must the one on the left finish before the other starts?</p>
<h2>1. One arrow, two questions</h2>
<p>After revisiting the web and server overviews I drew two pictures apiece for the remaining 13 repositories. That came to <strong>26 SVGs</strong>.</p>
<div class="table"><table><thead><tr><th>Picture</th><th>First question</th><th>How I read it</th></tr>
</thead><tbody><tr><td>Component map</td><td>Where do I make a change?</td><td>Find owners and connections</td></tr>
<tr><td>Flowchart</td><td>Where did it stop?</td><td>Follow the request to the result</td></tr></tbody></table></div>
<p>The same name can appear twice. Once I find a component on the map, I can spot its entrance in the story.</p>
<h2>2. Try it with a Save word button</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Example map
  Reader ─ Wordbook ─ Storage

Example sequence
  Tap Save → Check word
    ├─ Already there → Show entry
    └─ New → Save and show</code></pre>
<p>I sketched a simplified example here. From the first picture, can you tell what happens when I tap a familiar word? The fork in the second one gives it away.</p>
<h2>3. A path off the page</h2>
<p>Next I’ll want the code. That’s why I checked <strong>218 relative links</strong> in the READMEs too. My favorite diagrams leave me knowing which file to open next.</p></article>
`;
