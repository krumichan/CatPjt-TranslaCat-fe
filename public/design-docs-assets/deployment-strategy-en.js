'use strict';

pages['deployment-strategy-en'] = `
<article data-original lang="en"><h1>Rethinking how we deploy TranslaCat</h1>
<p>Honestly, <strong>I’ve been going too far trying to eliminate downtime during deployments, given how small TranslaCat is today.</strong></p>
<p>I’d been holding it to almost the same standard as a commercial service with a large audience using it around the clock.</p>
<h2>1. Rethinking the deployment strategy</h2>
<p>Here’s how I plan to change things.</p>
<div class="table"><table><thead><tr><th>Area</th><th>My approach so far</th><th>Where I’m heading</th></tr></thead><tbody><tr><td>Downtime</td><td>Avoid any interruption</td><td>Allow brief interruptions</td></tr>
<tr><td>Failures</td><td>Prevent as many as possible</td><td>Detect them and recover quickly</td></tr>
<tr><td>Deployment</td><td>Use blue-green deployments everywhere</td><td>Choose a method for each service</td></tr>
<tr><td>Production checks</td><td>Test every path</td><td>Check the most important features first</td></tr>
<tr><td>Infrastructure</td><td>Make room to run both versions at once</td><td>Make the most of the servers we have</td></tr>
<tr><td>Recovery</td><td>Prove the recovery process in detail up front</td><td>Keep the last working version ready to roll back to</td></tr>
<tr><td>Extra costs</td><td>Consider them as needed</td><td>Avoid them wherever possible</td></tr></tbody></table></div>
<p>My goal is to <strong>restore service within five minutes of detecting a failure</strong>. I’ll need to measure actual recovery times to see whether that’s realistic.</p>
<h2>2. I can simplify a lot of the work already underway</h2>
<h3>Core</h3>
<p>I plan to keep using the blue-green setup we’ve already prepared.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">              Vercel FE
                  │
               Gateway
                  │
        ┌─────────┴─────────┐
        ▼                   ▼
   Current Core          New Core
       Blue                Green
        │                   │
        └── Switch over ────┘
        ◀── Roll back on error
</code></pre>
<p>The new Core instance is already running, so there’s no reason to throw that work away.</p>
<p>I can skip a few things or put them off until later.</p>
<ul><li>Setting up paid networking on Vercel</li>
<li>Setting up a separate VPN</li>
<li>Building a temporary website for authentication</li>
<li>Routing only specific test accounts to the new server</li>
<li>Transferring every user session without a single interruption</li></ul>
<p>I think our usual approach will be enough. Switch traffic to the new server, check login and the main features, and switch back if anything goes wrong.</p>
<h3>Shared AI</h3>
<p>This is where I can simplify things the most.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">       Current AI service running
                    │
          Prepare the new image
                    │
        Let in-flight jobs finish
                    │
       Stop the current AI service
                    │
         Start the new AI service
                    │
            Check that it works
             ┌──────┴──────┐
          Success        Failure
             │             │
            Done      Restart the previous version
</code></pre>
<p>That would sidestep most of the problems I’d been trying to solve.</p>
<ul><li>Running out of memory with two AI instances running at once</li>
<li>Temporarily moving the AI service to the Tokyo server</li>
<li>Moving production API keys between servers</li>
<li>Splitting live traffic between the two instances</li></ul>
<p>The AI service already has <a href="https://github.com/krumichan/CatPjt-TranslaCat-ai/blob/f9b065ee1916444648e72e3b7398f4e97edc3f5e/scripts/deploy-release.sh">deployment and rollback support</a>. It makes sense to use it.</p>
<p>AI features may be unavailable for a short time during the switch.</p>
<h3>Content</h3>
<p>Content is a new service, so the plan is even simpler.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">    Confirm the Core switchover
                 ↓
    Confirm the shared AI switchover
                 ↓
    Deploy Content privately
                 ↓
    Run a real translation and check the integrations
                 ↓
    Keep the public launch on hold
</code></pre>
<h2>3. Four things I won’t compromise on</h2>
<p>Even with just two users, I want to stick to these four rules.</p>
<ul><li><strong>Protect the data.</strong> Keep existing data safe.</li>
<li><strong>Prevent duplicate work.</strong> Don’t run scheduled jobs twice or pay twice for the same AI request.</li>
<li><strong>Keep recovery possible.</strong> Save the last working version and the settings it needs.</li>
<li><strong>Maintain security.</strong> Protect credentials and personal information.</li></ul>
<p>I can live with translation going offline for a moment. Losing something I saved or getting charged twice for an AI request is a different story.</p>
<h2>4. Where I’m heading</h2>
<p>The architecture can stay as it is. Here’s how I plan to change deployments, one service at a time.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">TranslaCat

  Architecture
    ├─ MSA
    ├─ SOA
    └─ Modular Monolith

  Deployment strategy
    ├─ Core           → Blue-green deployment
    ├─ AI             → Stop the old version, start the new one, roll back on failure
    ├─ Content        → Deploy independently
    └─ Other services → Choose based on scale and resources

  Operating principles
    ├─ Minimize extra costs
    ├─ Allow brief interruptions
    ├─ Recover quickly
    └─ Preserve data integrity
</code></pre>
<p><strong>I want to build a service that can grow and keep operations simple enough for the size we are today.</strong></p>
<p>As more people start using TranslaCat, I can raise the bar for uninterrupted deployments. And when that time comes, I’ll be able to reuse the features we’ve already built.</p></article>
`;
