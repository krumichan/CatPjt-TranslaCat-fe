'use strict';

pages['drive-space-ja'] = `
<article data-original lang="ja"><h1>ファイルを戻したのに、開発用ドライブの空きが200GB増えた</h1>
<p>バックアップを戻し終えたら、空きが200GBも増えてた。喜ぶより先に、<strong>フォルダーを丸ごと忘れた？</strong>って焦ったよ。</p>
<h2>1. 同じドライブの前と後</h2>
<p>TranslaCat以外の作業データも入ってるドライブだよ。別にバックアップを確保し、ファイルシステムを変更して復元したときの記録がこれ。</p>
<div class="table"><table><thead><tr><th>項目</th><th>変更前</th><th>復元後</th></tr>
</thead><tbody><tr><td>ファイルシステム</td><td>exFAT</td><td>NTFS</td></tr>
<tr><td>割り当て単位</td><td>256KB</td><td>4KB</td></tr>
<tr><td>空き容量</td><td>217.59GB</td><td>417.59GB</td></tr></tbody></table></div>
<p>割り当て単位は、ファイルに場所を渡すときの一区画の大きさ。ソースのフォルダーって、小さなファイルが多いよね。</p>
<h2>2. 5KBのファイルを置いてみよう</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">例として5KB
  ├─ 256KBずつ → 1区画 → 256KB
  └─   4KBずつ → 2区画 →   8KB</code></pre>
<p>普通のファイルに区画ごと場所を割り当てると仮定した例だよ。余り方がずいぶん違う。実際にはサイズも保存方法もまちまちで、これだけで200GB全部の内訳はわからない。</p>
<h2>3. 最後にうれしかった数字</h2>
<p>復元した<strong>865,920項目</strong>を最終バックアップの一覧と照合したよ。パス、サイズ、更新日時の不一致は0件。全ファイルの中身を一バイトずつ読み直す検査まではしていないよ。</p>
<p>空き容量を見てひやっとしたけど、このゼロを見てようやくほっとしたんだ。</p></article>
`;
