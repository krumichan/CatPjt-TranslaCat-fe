'use strict';

pages['readme-diagrams-ja'] = `
<article data-original lang="ja"><h1>13のリポジトリに、どうして図を2枚ずつ入れたの？</h1>
<p>READMEの矢印で時々迷う。二つがつながってるのかな。それとも左が終わるまで右は待つのかな。</p>
<h2>1. 一本の矢印に二つの疑問</h2>
<p>Webとサーバーの全体図を見直した後、残る13のリポジトリに2枚ずつ描いた。合わせて<strong>SVGが26枚</strong>だよ。</p>
<div class="table"><table><thead><tr><th>図</th><th>最初の疑問</th><th>読み方</th></tr>
</thead><tbody><tr><td>内部構成図</td><td>どこを直す？</td><td>担当とつながりを探す</td></tr>
<tr><td>処理フロー図</td><td>どこで止まった？</td><td>依頼から結果まで追う</td></tr></tbody></table></div>
<p>同じ名前が二度出ても大丈夫。1枚目で見つけた相手が2枚目のどこで登場するかわかるからね。</p>
<h2>2. 単語の保存ボタンで描いてみよう</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">構成の例
  読書画面 ─ 単語帳 ─ 保存先

順序の例
  保存を押す → 単語を確認
    ├─ 登録済み → 既存の項目を表示
    └─ 初めて → 保存して表示</code></pre>
<p>説明用に単純化した例だよ。上の図だけでは、知ってる単語を押すとどうなるかわからない。下なら分かれ道が見えるね。</p>
<h2>3. 図の先にも道がある</h2>
<p>次はコードを開きたくなる。そこでREADMEの相対リンクも<strong>218件</strong>確認した。読み終えたときに次に開くファイルを選べる図が好きなんだ。</p></article>
`;
