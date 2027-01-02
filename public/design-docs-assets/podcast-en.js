'use strict';

pages['podcast-en'] = `
<article data-original lang="en"><h1>Making a Japanese podcast with two voices on a Mac mini</h1>
<p>We made 90 podcast episodes for admins. <strong>We generated every voice locally with Qwen on a Mac mini.</strong></p>
<h2>1. How much does it cost?</h2>
<div class="table"><table><thead><tr><th>Item</th><th>Cost</th></tr></thead><tbody><tr><td>Speech synthesis with Qwen</td><td>Free</td></tr>
<tr><td>Reusing the Fish 1 and Fish 2 voices</td><td>No extra API fees</td></tr>
<tr><td>Rerecording lines</td><td>Free</td></tr>
<tr><td>Checking audio quality</td><td>Free</td></tr>
<tr><td>Automated editing</td><td>Free</td></tr>
<tr><td>Electricity for the Mac mini</td><td>Part of the electricity bill</td></tr>
<tr><td>Server storage and delivery</td><td>Depends on the infrastructure</td></tr></tbody></table></div>
<p><strong>Whether we produce 100 episodes or 1,000, our speech synthesis API bill comes to zero.</strong> We still need processing time on the Mac mini and electricity to run it.</p>
<h2>2. How do we set up the voices in Qwen?</h2>
<p>We use the INT4-quantized version of <code>Qwen3-TTS 0.6B Base</code>.</p>
<p>We started with two voice samples from our novel narration service. Each is a short recording of one person speaking Japanese.</p>
<div class="table"><table><thead><tr><th>Character</th><th>Reference voice</th></tr></thead><tbody><tr><td>Mina (美奈)</td><td>Fish 1</td></tr>
<tr><td>Ren (蓮)</td><td>Fish 2</td></tr></tbody></table></div>
<p>Here’s how the two voices feed into the model.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Fish 1 sample ──→ Mina’s voice vector
                           │
                           ▼
                       Qwen3-TTS
                           ▲
                           │
Fish 2 sample ──→ Ren’s voice vector
</code></pre>
<p>Qwen extracts the features that give each voice its distinctive sound. The resulting set of numbers is called a <strong>speaker embedding</strong>.</p>
<p>We use four options in our code.</p>
<ul><li><code>--ref-audio</code> — Specify the reference recording.</li>
<li><code>--xvector-only</code> — Extract the speaker’s vocal characteristics.</li>
<li><code>--save-voice</code> — Save those features.</li>
<li><code>--load-voice</code> — Load the saved features to synthesize speech.</li></ul>
<p>We don’t have to train a new model for each voice.</p>
<h3>Does a longer sample make the voice sound more natural?</h3>
<p><strong>Up to a point.</strong> Doubling the sample length won’t necessarily double the improvement.</p>
<p>The <a href="https://github.com/gabriele-mastrapasqua/qwen3-tts/blob/main/docs/voice-cloning.md">guide for the Qwen speech synthesis tool</a> we use on the Mac mini recommends <strong>about 30 seconds</strong>.</p>
<div class="table"><table><thead><tr><th>Sample length</th><th>What to expect</th></tr></thead><tbody><tr><td>2–3 seconds</td><td>Captures the basic sound of the voice</td></tr>
<tr><td>5–10 seconds</td><td>Reproduces voice characteristics more consistently</td></tr>
<tr><td>15–20 seconds</td><td>Captures a wider range of pronunciations and pitches</td></tr>
<tr><td><strong>30 seconds</strong></td><td><strong>Recommended for a good balance of quality and processing time</strong></td></tr>
<tr><td>45 seconds or more</td><td>Smaller gains as the sample gets longer</td></tr></tbody></table></div>
<p>Our earlier notes say the original Fish 1 and Fish 2 samples were each just over two seconds long. I couldn’t find the original files this time, so I couldn’t measure their exact lengths again.</p>
<p>The <code>--xvector-only</code> option we use focuses on timbre. It doesn’t reproduce the speaker’s emotions or delivery exactly.</p>
<p><strong>I’d try about 30 seconds of clean, natural Japanese speech for each of the two voices and compare the results with what we have now.</strong> The easiest way to hear the difference is to listen to the same line in both versions.</p>
<h2>3. How do we get the two speakers talking to each other?</h2>
<p>Let’s say we start with this script.</p>
<blockquote><p><strong>Mina</strong>　ねえ、昨日何してた？</p>
<p><strong>Ren</strong>　え？ 昨日？ ずっと寝てたよ。</p>
<p><strong>Mina</strong>　えっ、また？</p>
<p><strong>Ren</strong>　だって、疲れてたんだもん。</p></blockquote>
<p>Here’s the order we actually work in.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">① Write the script in Japanese
        ↓
② Load Mina’s voice
   Record lines 1 and 3
        ↓
③ Load Ren’s voice
   Record lines 2 and 4
        ↓
④ Check audio quality and pick the best takes
        ↓
⑤ Put the lines back in script order
        ↓
⑥ Adjust pauses and volume
        ↓
⑦ Finish the episode and subtitles
</code></pre>
<p>We switch voices on the same model, then edit the separate recordings together into a conversation.</p>
<h2>4. How do we make the conversation sound natural?</h2>
<p>In our first attempt, Mina and Ren each sounded like they were reading from a script.</p>
<p>Here’s what we changed.</p>
<ul><li>Record takes from both the original Japanese and a version written to guide pronunciation.</li>
<li>Use Whisper to transcribe the recordings and compare them with the script.</li>
<li>Score the audio quality with UTMOS.</li>
<li>Pick the better take.</li>
<li>Rerecord any lines that still fall short.</li>
<li>Adjust the pauses to fit the exchange.</li></ul>
<p>These are the default pauses in our editing code.</p>
<div class="table"><table><thead><tr><th>Situation</th><th>Gap between lines</th></tr></thead><tbody><tr><td>A quick acknowledgment or a surprised reaction</td><td>0.03 seconds</td></tr>
<tr><td>An answer to a question</td><td>0.095 seconds</td></tr>
<tr><td>Everyday conversation</td><td>0.135 seconds</td></tr>
<tr><td>A deliberate silence</td><td>Up to 0.72 seconds</td></tr></tbody></table></div>
<p>Those tiny differences add up. They’re part of what makes the conversation sound natural.</p>
<h2>5. Can we add more voices?</h2>
<p><strong>Absolutely.</strong></p>
<p>We just need a voice sample we have permission to use. Then we can register the new speaker in our production tool.</p>
<ul><li>A podcast hosted by a woman and a man</li>
<li>A show where three friends chat</li>
<li>A host with a different guest each episode</li>
<li>A job interview in Japanese</li>
<li>A Japanese-language drama</li>
<li>A news anchor talking to a reporter in the field</li>
<li>An audiobook with male and female narrators</li></ul>
<p>The same Qwen model can handle all of these. Adding speakers costs us nothing extra in voice API fees.</p>
<p>I’d like to see this become a <strong>shared audio production service for TranslaCat</strong> someday.</p>
<p>One service could manage the voices and handle production requests for novels, listening practice, and language learning. That would save us from building speech synthesis separately for each one.</p>
<p>We’ve already done much of the groundwork.</p></article>
`;
