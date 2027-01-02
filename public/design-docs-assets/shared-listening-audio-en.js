'use strict';

pages['shared-listening-audio-en'] = `
<article data-original lang="en"><h1>Three listening exercises share one audio file. What if I delete one?</h1>
<p>Imagine hearing 明日は晴れです。 (“It’ll be sunny tomorrow.”) in three exercises. Pick the meaning, write down what you hear, then repeat it aloud. Do we really need to synthesize the same line in the same voice three times?</p>
<h2>1. Three requests, one recording</h2>
<p>In December 2026 we tested personal listening practice in isolation. One account sent three requests with identical text and voice settings. The sentence above is an illustration.</p>
<div class="table"><table><thead><tr><th>What we counted</th><th>If generated every time</th><th>Reuse test</th></tr></thead><tbody><tr><td>Requests</td><td>3</td><td>3</td></tr>
<tr><td>Synthesis runs</td><td>3</td><td>1</td></tr>
<tr><td>WAV files</td><td>3</td><td>1</td></tr></tbody></table></div>
<p>Our first integration test used a shortened version identifier for the voice settings. The voices didn’t match. Once we used the complete profile returned by the service, the exercises could share a file.</p>
<h2>2. What if the first exercise goes away?</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Exercise A ──┐
Exercise B ──┼──▶ One WAV
Exercise C ──┘
    ↓ Remove only A’s link
Exercise B ──┬──▶ Play the same WAV
Exercise C ──┘
</code></pre>
<p>Delete the file just because A asked for it first, and B and C go silent. In the test, <strong>another exercise could still play the same recording after we removed A’s link</strong>.</p>
<h2>3. Closing the account flips the question</h2>
<p>We tried closing that account. Its text, audio and segment information disappeared. Other accounts’ recordings and shared audio stayed in place.</p>
<p>We didn’t measure a real synthesis bill here. One synthesis run felt good. What felt just as good was <strong>hearing the recording when it should still exist and finding it gone when it shouldn’t</strong>.</p></article>
`;
