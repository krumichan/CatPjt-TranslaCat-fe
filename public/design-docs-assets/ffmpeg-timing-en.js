'use strict';

pages['ffmpeg-timing-en'] = `
<article data-original lang="en"><h1>Why I kept the original settings after 33 audio conversions</h1>
<p>If we gave the audio converter a little less work, would you hear the first sound sooner after pressing Play? I tried two options in FFmpeg, the tool we use to convert audio.</p>
<h2>1. Same sound, different settings</h2>
<p>One option limits how much of the input WAV file FFmpeg examines. The other limits how many threads work at once. I tried each on its own, both together and the original settings.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Same 3.76-second test signal
    ↓
33 conversions across four configurations
    ├─ Do the audio packets match?
    └─ How long until conversion finishes?
                ↓
       Compare median times
</code></pre>
<p>The output audio packets were identical across runs. I wanted to check that first. It’s hard to get excited about saving time by skipping part of the sound.</p>
<h2>2. The original had the lowest median</h2>
<p>Here’s what I measured on a Mac mini on December 28, 2026. To avoid falling for one lucky run, I sorted the times and looked at the middle value.</p>
<div class="table"><table><thead><tr><th>Configuration</th><th>Median time</th><th>Difference</th></tr></thead><tbody><tr><td>Original</td><td>96.7 ms</td><td>Baseline</td></tr>
<tr><td>Limit WAV probing</td><td>99.2 ms</td><td>+2.5 ms</td></tr>
<tr><td>Limit threads</td><td>96.9 ms</td><td>+0.2 ms</td></tr>
<tr><td>Apply both</td><td>98.2 ms</td><td>+1.5 ms</td></tr></tbody></table></div>
<p>CPU time went down a little. The listener’s clock keeps ticking even when the CPU takes a break, though. <strong>The actual wait didn’t get shorter.</strong></p>
<h2>3. Keeping the settings was a result too</h2>
<p>A 0.2 ms gap is a thin basis for saying thread limits always slow things down. With this signal on this machine, I couldn’t find a speedup worth switching for. I kept the original settings.</p>
<p>Next I’d like to time the whole trip from pressing Play to hearing sound, separating time spent waiting for conversion to begin from the conversion itself. This table covers just one part of that trip.</p></article>
`;
