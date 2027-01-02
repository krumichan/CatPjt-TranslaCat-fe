'use strict';

pages['game-dialogue-en'] = `
<article data-original lang="en"><h1>How did “confident in your skills” turn into “if you remember”?</h1>
<blockquote><p>腕に覚えがあるなら、手を貸してくれ。</p></blockquote>
<p>Our screen translator first rendered this in Korean as “기억이 나면, 손 좀 빌려줘.” Roughly, “If you remember, give me a hand.” Remember what, exactly?</p>
<h2>1. An arm and a memory</h2>
<p>On its own, 覚え can suggest memory. Read <strong>腕に覚えがある</strong> as a phrase, though, and it means having confidence in your skills. I adjusted how we handled idioms, game terms and tone with the 1.8B model. Here’s the same test again, with English glosses of the Korean output.</p>
<div class="table"><table><thead><tr><th>Japanese</th><th>Before</th><th>After</th></tr></thead><tbody><tr><td>腕に覚えがあるなら、手を貸してくれ。</td><td>If you remember, give me a hand.</td><td>If you’re confident in your skills, help me out.</td></tr>
<tr><td>明日の朝、もう一度ここに来てくれ。</td><td>Please return to this location tomorrow morning.</td><td>Come back here tomorrow morning, will you?</td></tr></tbody></table></div>
<p>The second line already had the right time and place. The snag was hearing a character go from a casual request to a formal invitation. In Korean the ending changed from 오세요 to the more familiar 와 줘.</p>
<h2>2. Reading each line twice</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Put the source beside the translation
    ├─ Meaning → What’s the request?
    └─ Tone → Who’s talking to whom?
              ↓
       Read both lines together
</code></pre>
<p>I like this pair because both requests end in くれ. Try saying the translations back to back and the shift in tone jumps out.</p>
<h2>3. How much longer did we wait?</h2>
<p>We ran 30 Japanese–Korean examples covering both directions through three models before and after the changes. That’s 180 runs. Median translation time for Hy-MT3 1.8B went from 287 ms to 332 ms, an extra 45 ms.</p>
<p>That’s GPU translation time on prepared lines. We’d need a longer play session to measure what players actually see. I’ll still start by listening for the same character in both requests.</p></article>
`;
