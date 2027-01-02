'use strict';

pages['codex-chat-roles-en'] = `
<article data-original lang="en"><h1>I build TranslaCat solo. Why do I have a project lead and a release manager?</h1>
<p>“Are all twelve stories done?”</p>
<p>If you’d asked me around 9:19 that evening, you’d have got a long answer. “Yep, I’ve written them in all three languages. I tried the new menu and they all open. Oh, but if you go there right now, you won’t see them yet.”</p>
<p>My next move was to <strong>open the chat next door.</strong> That’s where my release manager lives. By the way, I’m the only person building TranslaCat.</p>
<h2>1. How did my chat list get like this?</h2>
<p>Project lead, releases, drive cleanup. Those are names I use for separate conversations in Codex. Together they look a bit like an org chart. When I split them up, I had a more immediate question in mind. Which chat do I open tomorrow to pick up where I left off today?</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Which conversation do I want to reopen?
  ├─ Two jobs overlap → Project lead
  ├─ A translation sounds odd → That feature’s chat
  ├─ One more story? → Production notes
  ├─ The version I checked is ready → Releases
  └─ What filled my disk? → Drive cleanup</code></pre>
<p>The project lead sits plenty of jobs out. One time I needed that chat was when I was improving webtoon translation and found a record of the server app restarting several times. I kept working on translations in the webtoon chat and took the server question to the project lead and release chats. Later, I could find out which sound effects we’d managed to read without scrolling back through pages of server logs.</p>
<h2>2. Sometimes one conversation is easier</h2>
<p>Say I’m deciding whether to replace “chat” with “conversation” in this paragraph, and I spot a typo along the way. If I switched windows for each edit, I’d lose the rhythm of the sentence I just read.</p>
<div class="table"><table><thead><tr><th>What’s happening</th><th>Keeping one chat</th><th>Splitting by role</th></tr></thead><tbody>
<tr><td>I rewrite one sentence several times</td><td>The previous draft is right above me</td><td>I have to explain which draft I mean</td></tr>
<tr><td>I run low on disk space while writing</td><td>A long folder list lands in the middle of the draft</td><td>The cleanup record gets a home of its own</td></tr>
<tr><td>Several features are ready around the same time</td><td>I piece together the order from each task</td><td>The release chat keeps the order and published versions together</td></tr>
<tr><td>I change yesterday’s decision</td><td>I can correct it right where I made it</td><td>I have to update anyone I handed it off to</td></tr>
</tbody></table></div>
<p>Even with a drive cleanup chat, the chat that ran a test clears its temporary files straight away. That’s when it’s easiest to tell what the test just made from what’s still in use.</p>
<h2>3. The night I took twelve stories next door</h2>
<p>Just before writing this, I opened the Developer workshop section and took the collection from 15 stories to 27. Twelve new stories in three languages made 36 article files. The index held the new menu, bringing the change to 37 files.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Notes      Prepare 36 articles and 1 index
   │       Check the preview
   ↓ Send the file list and test results
Releases   Check the version and scope → Publish
   ↓ Send back the live version and URL
Notes      Open the article on the live site
   └─ Switch languages → Check story → Return to topic</code></pre>
<p>Put the times side by side and you’ll see why I hesitated over that first question. These are the times in Korea that evening.</p>
<div class="table"><table><thead><tr><th>Time</th><th>Chat</th><th>What I could say then</th></tr></thead><tbody>
<tr><td>21:19</td><td>Production notes</td><td>We checked 162 combinations in the preview</td></tr>
<tr><td>21:24</td><td>Releases</td><td>The new version went live</td></tr>
<tr><td>21:29</td><td>Production notes</td><td>All 162 passed at the addresses readers use</td></tr>
</tbody></table></div>
<p>That’s 27 stories including the older ones, in three languages at two screen widths. I wanted the first and last numbers to match. Would readers see the same thing I’d seen in the preview?</p>
<h2>4. The line I always leave in the other chat</h2>
<p>The tricky moment is spotting a typo just after I’ve handed over the draft. I can fix a letter here while the release chat still has the old copy. We could both edit the same file, or run a check that’s already finished.</p>
<p>Here’s a shorter version of the handoff I used that night.</p>
<blockquote>Twelve new stories and the category menu, 37 files in all. I’ve checked the preview. Send back the published version and URL. I’ll check the live pages here.</blockquote>
<p>My favorite part is the last sentence. <strong>“I’ll check the live pages here.”</strong> Even if I don’t come back to this window for a while, I know exactly where to start.</p>
<p>Come to think of it, I’ll be heading next door with this very story. Three article files and one index this time. Better change that 37 to a 4.</p></article>
`;
