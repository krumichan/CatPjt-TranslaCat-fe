'use strict';

pages['english-switch-ja'] = `
<article data-original lang="ja"><h1>英語ボタンを一つ増やすのに、なぜ四つのリポジトリを開いたの？</h1>
<p>メニューに韓国語と日本語とEnglishを並べたら終わりかな。英語に切り替えて練習問題を開いたのに、解説が韓国語のままだったらどうだろう？</p>
<h2>1. 一度押して四か所を見る</h2>
<p>TranslaCatに英語を追加したとき、変更は四つのリポジトリにまたがった。それぞれに質問してみよう。</p>
<div class="table"><table><thead><tr><th>領域</th><th>確かめたいこと</th></tr>
</thead><tbody><tr><td>Web</td><td>画面には何と出る？</td></tr>
<tr><td>共通サーバー</td><td>選んだ言語を覚えてる？</td></tr>
<tr><td>語学学習</td><td>学ぶ言語と説明の言語を分けてる？</td></tr>
<tr><td>AI</td><td>何語で答えるよう頼む？</td></tr></tbody></table></div>
<p>英語で日本語を学んでいたら「猫」はそのまま、意味は英語で読みたいよね。</p>
<h2>2. 頭の中で授業をしてみた</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">表示言語 → English
  ↓ 学習言語 → 日本語
  ↓ 今日の単語 → 猫
  ├─ 読み → ねこ
  └─ 英語の意味 → cat</code></pre>
<p>説明用に作った例だよ。全部英語にして、肝心の日本語まで消えちゃったら困るよね。</p>
<h2>3. 新しい言語を入れた日に、古いデータも数えた</h2>
<p>韓国語・日本語・英語の基準データを登録するとき、既存の<strong>30件</strong>のハッシュを前後で比べた。すべて一致したよ。英語が自然かどうかは別に読む必要がある。</p>
<p>だからボタンを見ると二つ気になる。開き直しても設定は残るかな？ そして<strong>「猫」はまだそこにいるかな？</strong></p></article>
`;
