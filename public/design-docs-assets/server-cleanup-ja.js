'use strict';

pages['server-cleanup-ja'] = `
<article data-original lang="ja"><h1>サーバーを止めずに7.89GB空けた日</h1>
<p>古いバージョンを発見。今使ってないから消していいかな？ 新版に問題が起きて、10分後にそれを探し回る自分を想像してみた。</p>
<h2>1. 4台分を足すと</h2>
<p>TranslaCatのサーバーを整理した日の数字だよ。小さい順に並べると意外に差がある。</p>
<div class="table"><table><thead><tr><th>役割</th><th>空いた容量</th></tr>
</thead><tbody><tr><td>チャット</td><td>94MB</td></tr>
<tr><td>AI</td><td>155MB</td></tr>
<tr><td>語学学習</td><td>504MB</td></tr>
<tr><td>共通サーバー</td><td>7.14GB</td></tr></tbody></table></div>
<p>記録上の合計は約<strong>7.89GB</strong>。次はどこにたまりやすいか、最初に見たくなったよ。</p>
<h2>2. 消すか迷ったイメージ</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">整理の候補
  ├─ 稼働中や切り戻し用 → 残す
  ├─ データの入ったボリューム → 残す
  ├─ 用途が不明 → 保留
  └─ 未使用と確認したイメージ → 整理</code></pre>
<p>この日は保管ログのうち14日を過ぎたものも整理した。期間はそのときの判断だよ。昔の障害を調べるために残したい記録もあるよね。</p>
<h2>3. 空きが増えた次に見たもの</h2>
<p>サービスを再起動せず、状態が変わっていないことも確かめた。当時は2か所でログ容量に上限がなくて、また埋まりそうだったんだ。</p>
<p>次回のメモには「どれだけ空いた？」の隣に<strong>「また何がたまる？」</strong>と書き足したよ。</p></article>
`;
