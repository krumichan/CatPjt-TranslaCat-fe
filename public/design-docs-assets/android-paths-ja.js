'use strict';

pages['android-paths-ja'] = `
<article data-original lang="ja"><h1>Androidアプリをビルドするために、まずパスを短くした</h1>
<p>ボタン一つ変えずにビルドの結果が変わる？ WindowsでTranslaCatを組み立てながら、しばらくフォルダー名とにらめっこしたよ。</p>
<h2>1. 同じ場所に二つの住所</h2>
<p>作業フォルダーに一時的なドライブ名を付けるとパスは短くなる。気になったのはReact Nativeが先に書き出した住所だよ。</p>
<div class="table"><table><thead><tr><th>確認した場所</th><th>気になる点</th></tr>
</thead><tbody><tr><td>開始フォルダー</td><td>短いパスから出発した？</td></tr>
<tr><td>Gradle設定</td><td>子プロジェクトも同じ道？</td></tr>
<tr><td>自動リンク一覧</td><td>長いパスが残ってる？</td></tr></tbody></table></div>
<p>友達に近道を教えても、印刷済みの地図は変わらないよね。生成済みの設定も同じだった。</p>
<h2>2. 道順をそろえる</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">作業先に短い別名を付ける
  ↓ Expoでプロジェクト生成
  ↓ Gradleと自動リンクのパスを統一
  ↓ CMakeに長さの目安を渡す
  ↓ ARM64 APKをビルド</code></pre>
<p>CMakeにはオブジェクトファイルのパス長の基準として<strong>160</strong>を指定したよ。元のパスの後ろにツールがさらに名前を足すからね。</p>
<h2>3. 組み合わせで記録する理由</h2>
<p>これでジェスチャーとアニメーションのモジュールが通り、署名前のAPKまでできた。どれか一つで十分かは切り分けていないよ。</p>
<p>未来の自分には「短くしよう」より<strong>「生成された地図も二枚見てね」</strong>の方が役立ちそう。</p></article>
`;
