'use strict';

pages['jar-order-ja'] = `
<article data-original lang="ja"><h1>2,355項目が一致したのに、ファイルのハッシュが違ったのはなぜ？</h1>
<p>二つのファイルのハッシュが違った。中を調べると<strong>2,355項目が全部一致</strong>。えっ、両方とも本当なの？</p>
<h2>1. 本を一枚ずつ広げてみる</h2>
<p>TranslaCatの公式Core JARと同じJDKで作り直したJARを比べた日。JARは複数のファイルをZIP形式でまとめるんだ。</p>
<div class="table"><table><thead><tr><th>比べたもの</th><th>結果</th></tr>
</thead><tbody><tr><td>全体のハッシュ</td><td>違う</td></tr>
<tr><td>項目名と内容</td><td>2,355件一致</td></tr>
<tr><td>圧縮データとファイルモード</td><td>一致</td></tr>
<tr><td>依存するJAR</td><td>209件一致</td></tr></tbody></table></div>
<p>本なら、一枚ごとに印刷された文字を確認したところ。次はとじた順番を見よう。</p>
<h2>2. 紙二枚で試すと</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">同じ紙 A、B
  ├─ 1冊目 → A → B → 目録
  └─ 2冊目 → B → A → 目録
       ↓
  先頭から読むと順番が違う</code></pre>
<p>実物にも項目の順番や記録時刻などに違いがあった。名前で探して読むときと先頭から順に読むときでは、確かめていることが違うんだ。</p>
<h2>3. 同じと言っていいのかな？</h2>
<p>両方書き残したよ。<strong>全体は異なり、比較した中身は一致</strong>。別に起動条件の検査8件と再ビルド版の回帰検査8件も通った。</p>
<p>さらに前のビルドは詳しい記録が足りず、ここまでは比較できなかった。次に残したい記録が一つ増えたね。</p></article>
`;
