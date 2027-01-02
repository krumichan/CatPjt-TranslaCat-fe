'use strict';

pages['project-cleanup-ja'] = `
<article data-original lang="ja"><h1>片づけたのに空き容量が増えないのはなぜ？</h1>
<p>ソースの隣に実験結果、その横に次の作業メモ。数日たつと自分でも迷うんだ。<strong>これを消すとアプリが動かなくなる？</strong></p>
<h2>1. 次に開くのは誰だろう</h2>
<p>ファイル名の代わりに、次に読む人を想像して分けてみたよ。</p>
<div class="table"><table><thead><tr><th>資料</th><th>引っ越し先</th><th>使うとき</th></tr>
</thead><tbody><tr><td>文書57件とJSON 9件</td><td>文書リポジトリ</td><td>機能を説明する</td></tr>
<tr><td>作業指針5件</td><td>共通の作業フォルダー</td><td>別の作業を始める</td></tr>
<tr><td>過去の検証資料約2GB</td><td>保管フォルダー</td><td>以前の結果と比べる</td></tr></tbody></table></div>
<p>ポイントは最後の行。同じドライブの中で引き出しを替えただけだから、2GBはそのままだった。</p>
<h2>2. 引っ越した後が大事</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">ファイルを移動
  ↓ 古いパスを使う検査を探す
  ↓ スクリプトのパスを直す
  ├─ Pythonテスト17件
  ├─ PowerShell構文検査
  └─ チャットのビルド</code></pre>
<p>新住所を知ってるのは自分だけ。検査ツールは前の家を訪ねてた。パスを直して三つの検査が通ったところで片づけが終わったよ。</p>
<h2>3. それでも手に入ったもの</h2>
<p>文書を探して昔の実行結果を一つずつ開く手間が減った。次に片づけるときは最初に考えよう。足りないのは<strong>空き容量？ それとも探す時間？</strong></p></article>
`;
