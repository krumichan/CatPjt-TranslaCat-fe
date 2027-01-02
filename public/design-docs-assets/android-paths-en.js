'use strict';

pages['android-paths-en'] = `
<article data-original lang="en"><h1>My Android build started with a shorter path</h1>
<p>Could a build change without touching a single button in the app? I spent a surprising part of a Windows build staring at folder names.</p>
<h2>1. Two addresses for one folder</h2>
<p>A temporary drive letter gave my work folder a short name. React Native had already written down some directions of its own.</p>
<div class="table"><table><thead><tr><th>Where I looked</th><th>What I wanted to know</th></tr>
</thead><tbody><tr><td>Starting folder</td><td>Did I start on the short path?</td></tr>
<tr><td>Gradle settings</td><td>Did subprojects follow it?</td></tr>
<tr><td>Autolinking list</td><td>Did a generated path still take the long way?</td></tr></tbody></table></div>
<p>Giving a friend a shortcut won’t change a map they already printed. The generated settings worked much the same way.</p>
<h2>2. Getting the directions straight</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Give the folder a short alias
  ↓ Generate the project with Expo
  ↓ Align Gradle and autolinking paths
  ↓ Set the path threshold in CMake
  ↓ Build the ARM64 APK</code></pre>
<p>I set the object file path threshold in CMake to <strong>160</strong>. The tools add folders and names of their own to the original path.</p>
<h2>3. Why I saved the whole recipe</h2>
<p>Together these steps got the gesture and animation modules through the build and produced an unsigned APK. I didn’t isolate which step might have been enough on its own.</p>
<p>My note to future me now says <strong>check both printed maps</strong>. That’s much more useful than “shorten the path.”</p></article>
`;
