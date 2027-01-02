'use strict';

pages['podcast-ja'] = `
<article data-original lang="ja"><h1>Mac miniで二人の声を使って日本語のポッドキャストを作る</h1>
<p>管理者向けに作ったポッドキャストは全部で90本。<strong>声はすべて、手元のMac miniでQwenを使って合成したんだ。</strong></p>
<h2>1. 費用はどれくらいかかる？</h2>
<div class="table"><table><thead><tr><th>項目</th><th>費用</th></tr></thead><tbody><tr><td>Qwenでの音声合成</td><td>無料</td></tr>
<tr><td>既存のFish 1・2の声を再利用</td><td>追加のAPI利用料なし</td></tr>
<tr><td>セリフの録り直し</td><td>無料</td></tr>
<tr><td>音声の品質チェック</td><td>無料</td></tr>
<tr><td>自動編集</td><td>無料</td></tr>
<tr><td>Mac miniの電気代</td><td>かかる</td></tr>
<tr><td>サーバーでの保存と配信</td><td>インフラによっては費用がかかる</td></tr></tbody></table></div>
<p><strong>この方法なら、100本作っても1,000本作っても、音声合成のAPI利用料は0ウォン。</strong> その分、Mac miniでの処理時間と電気代がかかるよ。</p>
<h2>2. Qwenで二人の声をどう設定する？</h2>
<p>今使っているモデルは、<code>Qwen3-TTS 0.6B Base</code>のINT4量子化版だよ。</p>
<p>小説の読み上げに使っていた音声サンプルを二つ用意したんだ。どちらも一人の話者が日本語で短く話している録音だよ。</p>
<div class="table"><table><thead><tr><th>登場人物</th><th>参照音声</th></tr></thead><tbody><tr><td>美奈（ミナ）</td><td>Fish 1</td></tr>
<tr><td>蓮（レン）</td><td>Fish 2</td></tr></tbody></table></div>
<p>仕組みはこんな感じ。</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Fish 1 の音声 ──→ 美奈の声の特徴ベクトル
                          │
                          ▼
                      Qwen3-TTS
                          ▲
                          │
Fish 2 の音声 ──→ 蓮の声の特徴ベクトル
</code></pre>
<p>Qwenがサンプルから声の特徴を取り出して、数値で表すんだ。これを<strong>話者埋め込み（Speaker Embedding）</strong>と呼ぶよ。</p>
<p>実際のコードでは、次のオプションを使っているよ。</p>
<ul><li><code>--ref-audio</code> — 参照する音声ファイルを指定する</li>
<li><code>--xvector-only</code> — 話者の声質の特徴を抽出する</li>
<li><code>--save-voice</code> — 抽出した特徴を保存する</li>
<li><code>--load-voice</code> — 保存した特徴を読み込んで音声を合成する</li></ul>
<p>声ごとにモデルを一から学習させる必要はないんだ。</p>
<h3>音声サンプルは長いほど自然になる？</h3>
<p><strong>ある程度までは効果があるよ。</strong> ただ、長くした分だけ自然になり続けるわけじゃないんだ。</p>
<p>Mac miniで使っている<a href="https://github.com/gabriele-mastrapasqua/qwen3-tts/blob/main/docs/voice-cloning.md">Qwen音声合成ツールのガイド</a>では、<strong>30秒程度</strong>を勧めているよ。</p>
<div class="table"><table><thead><tr><th>サンプルの長さ</th><th>期待できる効果</th></tr></thead><tbody><tr><td>2〜3秒</td><td>基本的な声質を再現できる</td></tr>
<tr><td>5〜10秒</td><td>声の特徴をより安定して再現できる</td></tr>
<tr><td>15〜20秒</td><td>さまざまな発音や声の高さを反映できる</td></tr>
<tr><td><strong>30秒</strong></td><td><strong>品質と処理時間のバランスがよい、おすすめの長さ</strong></td></tr>
<tr><td>45秒以上</td><td>長くしても改善の幅が徐々に小さくなる</td></tr></tbody></table></div>
<p>以前の記録では、Fish 1とFish 2のサンプルはどちらも2秒台だったよ。今回は元のファイルが見つからず、正確な長さを測り直せなかったんだ。</p>
<p>今使っている<code>--xvector-only</code>は主に声質を抽出する方式だから、感情や話し方までそっくり再現するわけじゃないよ。</p>
<p><strong>おすすめは、Fish 1とFish 2それぞれに、雑音の少ない自然な日本語のサンプルを30秒ほど用意して、今の声と比べてみること。</strong> 同じセリフを両方の声で聞き比べると、違いがわかりやすいと思う。</p>
<h2>3. 二人はどうやって会話する？</h2>
<p>たとえば、こんな台本を用意したとしよう。</p>
<blockquote><p><strong>美奈</strong>　ねえ、昨日何してた？</p>
<p><strong>蓮</strong>　え？ 昨日？ ずっと寝てたよ。</p>
<p><strong>美奈</strong>　えっ、また？</p>
<p><strong>蓮</strong>　だって、疲れてたんだもん。</p></blockquote>
<p>実際にはこの順番で作るんだ。</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">① 日本語の台本を書く
        ↓
② 美奈の声を読み込む
   1番目と3番目のセリフを収録
        ↓
③ 蓮の声を読み込む
   2番目と4番目のセリフを収録
        ↓
④ 音質をチェックしてテイクを選ぶ
        ↓
⑤ 台本の順に並べ直す
        ↓
⑥ 会話の間と音量を調整する
        ↓
⑦ ポッドキャストと字幕が完成
</code></pre>
<p>一つのモデルで声を切り替えて収録し、最後に編集でつないで会話に仕上げるんだ。</p>
<h2>4. どうすれば自然な会話に聞こえる？</h2>
<p>最初に作ったときは、二人がそれぞれ台本を読んでいるように聞こえたんだ。</p>
<p>そこで、こんな工夫をしたよ。</p>
<ul><li>日本語の原文と、読み方を指定した台本の両方で収録する</li>
<li>Whisperで音声を文字に起こし、台本と照らし合わせる</li>
<li>UTMOSで音質を評価する</li>
<li>出来のいいテイクを選ぶ</li>
<li>品質がいまひとつのセリフは録り直す</li>
<li>会話の流れに合わせて間を調整する</li></ul>
<p>編集コードで設定している間の長さの初期値はこんな感じ。</p>
<div class="table"><table><thead><tr><th>場面</th><th>セリフの間</th></tr></thead><tbody><tr><td>短い相づちや驚いたときの反応</td><td>0.03秒</td></tr>
<tr><td>質問に答えるとき</td><td>0.095秒</td></tr>
<tr><td>普段の会話</td><td>0.135秒</td></tr>
<tr><td>演出であえて沈黙を入れるとき</td><td>最長0.72秒</td></tr></tbody></table></div>
<p>こういう小さな違いが積み重なって、会話が自然に聞こえるんだ。</p>
<h2>5. じゃあ、声の種類も増やせる？</h2>
<p><strong>もちろん！</strong></p>
<p>使用許可のある音声サンプルを用意して、制作ツールに新しい話者を登録すればいいんだ。</p>
<ul><li>男女二人のポッドキャスト</li>
<li>友達三人のおしゃべり番組</li>
<li>司会者と毎回違うゲストが話す番組</li>
<li>日本語での採用面接</li>
<li>日本語のドラマ</li>
<li>ニュースキャスターと現場の記者のやりとり</li>
<li>男女の声優が朗読するオーディオブック</li></ul>
<p>どれも同じQwenモデルで作れるよ。話者を増やしても、音声APIの追加料金はかからないんだ。</p>
<p>個人的には、いずれこの仕組みを<strong>TranslaCat共通の音声制作サービス</strong>として切り出すのもいいと思っているよ。</p>
<p>小説、リスニング、語学学習でそれぞれ音声合成の機能を開発しなくても、一つのサービスで声を管理して、制作の依頼を受け付けられるからね。</p>
<p>その土台は、もうかなりのところまでできているんだ。</p></article>
`;
