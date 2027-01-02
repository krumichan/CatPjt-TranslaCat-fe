'use strict';

pages['architecture-guide-en'] = `
<article data-original lang="en"><h1>TranslaCat architecture guide</h1>
<p><strong>Deploy each business service independently, separate related features into modules within the service, and share common technologies across services.</strong></p>
<blockquote><p>We’ll start with the new Content service. Translation, email, and video will stay together in one service, which will share speech recognition with Language Learning. The internal layouts of other services and the mobile connections illustrate how the design could grow.</p></blockquote>
<h2>1. The recommended architecture</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                           TranslaCat
                                │
              ┌─────────────────┴─────────────────┐
              │                                   │
           Web FE                              Mobile
              │                                   │
              └─────────────────┬─────────────────┘
                                ▼
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
              01   Business services     MSA / Miniservices
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

┌─────────────────────────────┐   ┌─────────────────────────────┐
│      Language Learning      │   │           Content           │
│                             │   │                             │
│  ┌───────────────────────┐  │   │  ┌───────────────────────┐  │
│  │        Writing        │  │   │  │         Text          │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │        Reading        │  │   │  │         Email         │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │       Speaking        │  │   │  │         Video         │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │       Listening       │  │   │  │        Summary        │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │     Learning Plan     │  │   │  │         Reply         │  │
│  └───────────────────────┘  │   │  └───────────────────────┘  │
│                             │   │                             │
│      Modular Monolith       │   │      Modular Monolith       │
└─────────────────────────────┘   └─────────────────────────────┘

┌─────────────────────────────┐   ┌─────────────────────────────┐
│            Novel            │   │         Accountbook         │
│                             │   │                             │
│  ┌───────────────────────┐  │   │  ┌───────────────────────┐  │
│  │        Search         │  │   │  │      Transaction      │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │        Reader         │  │   │  │        Budget         │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │      Translation      │  │   │  │      Statistics       │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │       Narration       │  │   │  │      AI Analysis      │  │
│  └───────────────────────┘  │   │  └───────────────────────┘  │
│                             │   │                             │
│      Modular Monolith       │   │      Modular Monolith       │
└─────────────────────────────┘   └─────────────────────────────┘

┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│      Core       │    │      Chat       │    │    Wordbook     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│    Document     │    │     Webtoon     │    │     Capture     │
└─────────────────┘    └─────────────────┘    └─────────────────┘

                                │
                          Inter-service APIs
                                ▼
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                 02   Shared technology     SOA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

 ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐
 │   AI    │  │   TTS   │  │   STT   │  │   OCR   │  │ Alerts  │
 └─────────┘  └─────────┘  └─────────┘  └─────────┘  └─────────┘
</code></pre>
<h3>Three things to look for in the diagram</h3>
<ul><li><strong>Each large box is an independent deployment unit.</strong> We can deploy Content without redeploying Language Learning.</li>
<li><strong>The compartments inside a box are modules.</strong> When email and video use the same summarizer, both call a function inside Content.</li>
<li><strong>The bottom row shows capabilities that several services share.</strong> Speech recognition (STT) and speech synthesis (TTS) can both run in the shared AI service without a separate server for each. We can share optical character recognition (OCR) and notifications in much the same way.</li></ul>
<h2>2. A closer look at Content</h2>
<blockquote><p>When you read and reply to an email in Japanese, the translation, summary, and draft reply all draw on the same text.</p></blockquote>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                       Web FE
                         │
                         ▼
┌─────────────────────────────────────────────────┐
│              Content  ·  FastAPI                │
│                                                 │
│  ┌───────────────────────────────────────────┐  │
│  │              Request / Usage              │  │────▶ Core
│  └─────────────────────┬─────────────────────┘  │      Session check
│                        │                        │
│         ┌──────────────┼──────────────┐         │
│         ▼              ▼              ▼         │
│    ┌─────────┐    ┌─────────┐    ┌─────────┐    │
│    │  Text   │    │  Email  │    │  Video  │    │
│    └────┬────┘    └────┬────┘    └────┬────┘    │
│         └──────────────┼──────────────┘         │
│                        ▼                        │
│  ┌───────────────────────────────────────────┐  │
│  │      Translate  /  Summary  /  Reply      │  │────▶ Shared AI
│  └───────────────────────────────────────────┘  │      Run the model
│                                                 │
└─────────────────────────────────────────────────┘
                 One deployment unit
</code></pre>
<ul><li><strong>Phase 1 · Translate pasted text</strong><br>
Support all six translation directions between Korean, Japanese, and English. Return links exactly as they appeared in the original text without opening them.</li>
<li><strong>Phase 2 · Work with email and useful phrases</strong><br>
Generate a summary or a draft reply, whichever the user chooses. The user sends the email.</li>
<li><strong>Under consideration for phase 3 · Video</strong><br>
Start with captions we have permission to access. Link each key point to its timestamp in the original video.</li></ul>
<h3>Where does a request go?</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">The user starts a translation
  │
  └─▶ Web FE ──▶ Content
                   ├─ 1. Check the session with Core
                   ├─ 2. Split paragraphs → check for duplicates → reserve the estimated cost
                   ├─ 3. Recheck the session and request translation from shared AI
                   └─ 4. Validate output → restore order and links → settle the charge
                           │
                           ▼
                    Show original and translation side by side
                           │
                    The user selects a phrase
                           │
                           └─▶ Web FE ──▶ Wordbook
</code></pre>
<p><strong>What if saving to Wordbook fails?</strong> Keep the translation on screen. Retry only the operation that saves the selected phrase.</p>
<h2>3. Where does a modular monolith fit?</h2>
<p>It sits <strong>inside a single service</strong>. Here’s one way to group the features in Language Learning.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────────────────────────────┐
│          Language Learning          │
│                                     │
│   Practice                          │
│   ├── Writing                       │
│   ├── Reading                       │
│   ├── Listening                     │
│   └── Speaking                      │
│                                     │
│   Knowledge                         │
│   ├── Vocabulary                    │
│   └── Grammar                       │
│                                     │
│   Progress                          │
│   ├── Level Test                    │
│   ├── Evaluation                    │
│   ├── Learning Plan                 │
│   ├── History                       │
│   └── Statistics                    │
│                                     │
└─────────────────────────────────────┘
           One deployment unit
</code></pre>
<ul><li><strong>When the scoring criteria for writing change</strong><br>
Update the scoring module and deploy only Language Learning.</li>
<li><strong>When a learning plan needs a score</strong><br>
Call the function the scoring module exposes. Don’t read the scoring table directly.</li></ul>
<h2>4. What does each of the five approaches help us decide?</h2>
<h3>Monolith · Deploy everything as one program</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────────────────────────────────┐
│    Core     Content     Wordbook        │
└─────────────────────────────────────────┘
              Deploy together
</code></pre>
<ul><li>Even a small change to translation means deploying the entire program, including accounts and Wordbook.</li></ul>
<h3>Modular monolith · Set boundaries within one program</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────── Content ─────────────────┐
│ [ Email ] ──▶ [ Summary ] ◀── [ Video ] │
└─────────────────────────────────────────┘
              Deploy together
</code></pre>
<ul><li>Email and video call the same summary module. Changes to how we generate summaries stay inside that module.</li></ul>
<h3>Microservices architecture (MSA) · Deploy each business service independently</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌──────────┐     ┌───────────┐     ┌───────────┐
│   Core   │     │  Content  │     │ Wordbook  │
└────┬─────┘     └─────┬─────┘     └─────┬─────┘
     ▼                 ▼                 ▼
  Core DB          Content DB        Wordbook DB
</code></pre>
<ul><li>Each service manages its own data. If Content fails, we can roll back just Content.</li></ul>
<h3>Miniservices · Decide which related features belong together</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text"> Translation    Summary    Draft reply
       └──────────┼─────────────┘
                  ▼
               Content
</code></pre>
<ul><li>Features that share the same source text and usage policies belong in one business service. There’s no fixed number that determines how big a service should be.</li></ul>
<h3>Service-oriented architecture (SOA) · Share capabilities through agreed interfaces</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Language Learning ──┐
Content ────────────┼──▶ Shared AI API ──▶ Run the model
Novel ──────────────┘
</code></pre>
<ul><li>The shared AI service runs the model. Language Learning sets the criteria for grading answers, and Content decides whether to accept a translation.</li></ul>
<blockquote><p><strong>How the approaches fit together</strong><br>
Use MSA to define what we deploy independently and the miniservice approach to group related features.<br>
Organize each service internally as a modular monolith and follow SOA principles to share common technologies through APIs.</p></blockquote>
<h2>5. As video workloads grow, will we need a separate STT service?</h2>
<p><strong>Start with shared speech recognition (STT).</strong> Allocate resources separately so people in a live conversation don’t have to wait for a long video to finish processing.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Video link
  │
  ├─ Usable captions ────────▶ Summarize and translate selected segments
  │
  └─ Insufficient captions
       ├─ No permission to process audio ──▶ Stop and ask the user for captions
       └─ Audio processing permitted ──────▶ Consider using shared STT
</code></pre>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                     Speech recognition in shared AI
                   ┌──────────────────────────┐
Voice chat ───────▶│  Real-time queue + pool  │──▶ Immediate response
Language Learning ▶│                          │
                   ├──────────────────────────┤
Video analysis ───▶│  Batch queue + pool      │──▶ Captions by segment
                   └──────────────────────────┘
</code></pre>
<ol><li><strong>Separate resources first.</strong> Give real-time and video workloads their own connections, execution slots, compute resources, and retry limits.</li>
<li><strong>Measure the impact.</strong> Track changes in conversation response times and request rejection rates while the system is also processing video.</li>
<li><strong>Decide when to split off a service.</strong> Consider it if conversation quality still suffers after limiting video jobs and separating resources, or if video processing needs independent deployments and recovery.</li></ol>
<hr>
<h2>6. Current scope</h2>
<div class="table"><table><thead><tr><th>Stage</th><th>Scope</th><th>Related work</th></tr></thead><tbody><tr><td>Design finalized</td><td>Languages, limits, retention policies, and API</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/67">Docs #67</a></td></tr>
<tr><td>Server implementation in progress</td><td>Translation in Content and session checks with Core</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-be/issues/106">BE #106</a></td></tr>
<tr><td>Preparing for integration</td><td>Running shared AI and connecting the web translation screen</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-ai/issues/35">AI #35</a> · <a href="https://github.com/krumichan/CatPjt-TranslaCat-fe/issues/135">FE #135</a></td></tr>
<tr><td>Pre-launch checks</td><td>Response times, costs, recovery, and data deletion</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/68">Docs #68</a></td></tr>
<tr><td>Phase 2 integration</td><td>Saving and reviewing selected phrases</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-wordbook/issues/5">Wordbook #5</a></td></tr></tbody></table></div>
<p><strong>Phase 1 translation rules</strong></p>
<ul><li><strong>Per request</strong> — Up to 5,000 characters, 128 segments, and 8 batches. The server has 30 seconds to process the request.</li>
<li><strong>Per user</strong> — One request at a time and 10 requests in any 60-second window. The daily limit is 100 requests or 50,000 characters per UTC day, whichever comes first.</li>
<li><strong>Lost response</strong> — Check the status using the existing execution ID. Don’t automatically submit the request again.</li>
<li><strong>Retention</strong> — By default, we don’t store the text of a translation. In phase 2, we’ll keep history entries that users explicitly save for 30 days. Wordbook entries remain until the user deletes them or closes the account.</li></ul>
<p><a href="https://github.com/krumichan/CatPjt-TranslaCat-content">Content repository</a> · <a href="https://github.com/users/krumichan/projects/21">Development board</a> · <a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/66">Overall plan</a></p></article>
`;
