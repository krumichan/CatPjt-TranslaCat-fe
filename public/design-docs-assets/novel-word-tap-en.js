'use strict';

pages['novel-word-tap-en'] = `
<article data-original lang="en"><h1>Why tapping 振 in a novel brings up 振り返る</h1>
<p>Have you ever tried to select an unfamiliar word in a Japanese novel? The hardest part for me was <strong>knowing where to stop selecting</strong>. If I knew where the word ended, I’d already be halfway there.</p>
<h2>1. One character is enough to start</h2>
<blockquote><p>思わず私は<strong>振り返った</strong>。</p></blockquote>
<p>That’s a sentence we used in testing. Tap 振 and Sudachi, a Japanese morphological analyzer, helps us find the word around that character in the sentence.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Tap         振
    ↓ Analyze the surrounding text
In the book 振り返った  turned around
    ↓ Look up the base form
Dictionary  振り返る    to turn around
</code></pre>
<p>You can keep reading the past tense as it appears in the book and take the dictionary form with you.</p>
<h2>2. What about 息をのんだ?</h2>
<p>If you want to know why someone “held their breath,” looking up just “breath” leaves you hanging. So I kept both automatic selection and manual selection. During narration, a tap already had another job.</p>
<div class="table"><table><thead><tr><th>Mode</th><th>Gesture</th><th>What happens</th></tr></thead><tbody><tr><td>Reading</td><td>Tap</td><td>Find the word automatically</td></tr>
<tr><td>Reading</td><td>Drag</td><td>Explain the whole selection</td></tr>
<tr><td>Listening</td><td>Tap briefly</td><td>Jump to that sentence</td></tr>
<tr><td>Listening</td><td>Press and hold</td><td>Pause and show the meaning</td></tr></tbody></table></div>
<p>When you close the explanation, narration resumes. Looking up one word shouldn’t cost you your place in the story.</p>
<h2>3. Where did I see that word?</h2>
<p>On the live site, I saved <strong>早速（さっそく）</strong>, meaning “right away,” to Wordbook. It survived a refresh. Tapping the source, labeled with the work and episode, took me straight back to the sentence.</p>
<p>I started out trying to find the boundaries of a word. Somewhere along the way, I’d built a little bookmark too.</p></article>
`;
