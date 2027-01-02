'use strict';

pages['architecture-guide-ja'] = `
<article data-original lang="ja"><h1>TranslaCatアーキテクチャガイド</h1>
<p><strong>業務ごとに独立してデプロイし、関連する機能はサービス内でモジュールに分け、共通の技術はサービス間で共有する。</strong></p>
<blockquote><p>まず新しいContentから適用する。翻訳・メール・動画は一つのサービスにまとめ、音声認識は語学学習と共有する。他のサービスの内部構成やモバイルとの接続は、今後の拡張例として示している。</p></blockquote>
<h2>1. 推奨する全体構成</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                           TranslaCat
                                │
              ┌─────────────────┴─────────────────┐
              │                                   │
           Web FE                              Mobile
              │                                   │
              └─────────────────┬─────────────────┘
                                ▼
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
              01   業務サービス     MSA / Miniservices
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

┌─────────────────────────────┐   ┌─────────────────────────────┐
│      Language Learning      │   │           Content           │
│                             │   │                             │
│  ┌───────────────────────┐  │   │  ┌───────────────────────┐  │
│  │        Writing        │  │   │  │         Text          │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │        Reading        │  │   │  │         Email         │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │       Speaking        │  │   │  │         Video         │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │       Listening       │  │   │  │        Summary        │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │     Learning Plan     │  │   │  │         Reply         │  │
│  └───────────────────────┘  │   │  └───────────────────────┘  │
│                             │   │                             │
│      Modular Monolith       │   │      Modular Monolith       │
└─────────────────────────────┘   └─────────────────────────────┘

┌─────────────────────────────┐   ┌─────────────────────────────┐
│            Novel            │   │         Accountbook         │
│                             │   │                             │
│  ┌───────────────────────┐  │   │  ┌───────────────────────┐  │
│  │        Search         │  │   │  │      Transaction      │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │        Reader         │  │   │  │        Budget         │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │      Translation      │  │   │  │      Statistics       │  │
│  ├───────────────────────┤  │   │  ├───────────────────────┤  │
│  │       Narration       │  │   │  │      AI Analysis      │  │
│  └───────────────────────┘  │   │  └───────────────────────┘  │
│                             │   │                             │
│      Modular Monolith       │   │      Modular Monolith       │
└─────────────────────────────┘   └─────────────────────────────┘

┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│      Core       │    │      Chat       │    │    Wordbook     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│    Document     │    │     Webtoon     │    │     Capture     │
└─────────────────┘    └─────────────────┘    └─────────────────┘

                                │
                          サービス間API
                                ▼
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                 02   共通技術     SOA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

 ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐
 │   AI    │  │   TTS   │  │   STT   │  │   OCR   │  │ Alerts  │
 └─────────┘  └─────────┘  └─────────┘  └─────────┘  └─────────┘
</code></pre>
<h3>図で押さえておきたい三つのポイント</h3>
<ul><li><strong>大きな枠の一つひとつが、独立してデプロイできる単位だ。</strong> Contentをデプロイするときに、語学学習までデプロイし直す必要はない。</li>
<li><strong>枠の中の各区画はモジュールを表す。</strong> メールと動画で同じ要約機能を使う場合は、どちらもContent内の関数を呼び出す。</li>
<li><strong>下段には複数のサービスで共有する機能が並ぶ。</strong> 音声認識（STT）と音声合成（TTS）は、共通AIから両方を提供できる。それぞれに専用サーバーを用意する必要はない。文字認識（OCR）や通知も同じように共有できる。</li></ul>
<h2>2. Contentの中を詳しく見る</h2>
<blockquote><p>日本語のメールを読んで返信するとき、翻訳も要約も返信の下書きも、扱うのは同じ文章だ。</p></blockquote>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                       Web FE
                         │
                         ▼
┌─────────────────────────────────────────────────┐
│              Content  ·  FastAPI                │
│                                                 │
│  ┌───────────────────────────────────────────┐  │
│  │              Request / Usage              │  │────▶ Core
│  └─────────────────────┬─────────────────────┘  │      セッション確認
│                        │                        │
│         ┌──────────────┼──────────────┐         │
│         ▼              ▼              ▼         │
│    ┌─────────┐    ┌─────────┐    ┌─────────┐    │
│    │  Text   │    │  Email  │    │  Video  │    │
│    └────┬────┘    └────┬────┘    └────┬────┘    │
│         └──────────────┼──────────────┘         │
│                        ▼                        │
│  ┌───────────────────────────────────────────┐  │
│  │      Translate  /  Summary  /  Reply      │  │────▶ 共通AI
│  └───────────────────────────────────────────┘  │      モデル実行
│                                                 │
└─────────────────────────────────────────────────┘
                 一つのデプロイ単位
</code></pre>
<ul><li><strong>第1段階 · 貼り付けた文章の翻訳</strong><br>
韓国語・日本語・英語の間で、全6方向の翻訳に対応する。本文中のリンクは開かず、原文のまま返す。</li>
<li><strong>第2段階 · メールと表現の活用</strong><br>
ユーザーの選択に応じて、要約または返信の下書きを作る。メールはユーザー自身が送信する。</li>
<li><strong>第3段階の検討事項 · 動画</strong><br>
まずアクセスが許可されている字幕を読み込む。要点ごとに元の動画の該当時刻へリンクする。</li></ul>
<h3>実際のリクエストはどこを通る？</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">ユーザーが翻訳を実行
  │
  └─▶ Web FE ──▶ Content
                   ├─ 1. Coreにセッションを確認
                   ├─ 2. 段落に分割 → 重複チェック → 利用料を仮押さえ
                   ├─ 3. セッションを再確認し、共通AIに翻訳を依頼
                   └─ 4. 結果を検証 → 順序とリンクを復元 → 精算
                           │
                           ▼
                    原文と訳文を並べて表示
                           │
                    ユーザーが表現を選択
                           │
                           └─▶ Web FE ──▶ Wordbook
</code></pre>
<p><strong>単語帳への保存に失敗したら？</strong> 翻訳結果はそのまま残す。再試行するのは、選択した表現の保存だけだ。</p>
<h2>3. モジュラーモノリスはどこに入る？</h2>
<p>適用するのは<strong>一つのサービスの内部</strong>だ。語学学習を例にすると、次のように機能をまとめられる。</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────────────────────────────┐
│          Language Learning          │
│                                     │
│   Practice                          │
│   ├── Writing                       │
│   ├── Reading                       │
│   ├── Listening                     │
│   └── Speaking                      │
│                                     │
│   Knowledge                         │
│   ├── Vocabulary                    │
│   └── Grammar                       │
│                                     │
│   Progress                          │
│   ├── Level Test                    │
│   ├── Evaluation                    │
│   ├── Learning Plan                 │
│   ├── History                       │
│   └── Statistics                    │
│                                     │
└─────────────────────────────────────┘
           一つのデプロイ単位
</code></pre>
<ul><li><strong>ライティングの採点基準を変えるとき</strong><br>
採点モジュールを修正し、語学学習サービスだけをデプロイする。</li>
<li><strong>学習計画に採点結果が必要なとき</strong><br>
採点モジュールが公開している関数を呼び出す。採点テーブルを直接読み取らない。</li></ul>
<h2>4. 五つのアーキテクチャで、それぞれ何を決める？</h2>
<h3>モノリス · 一つのプログラムとしてデプロイする</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────────────────────────────────┐
│    Core     Content     Wordbook        │
└─────────────────────────────────────────┘
              まとめてデプロイ
</code></pre>
<ul><li>翻訳だけを修正した場合でも、アカウントや単語帳を含むプログラム全体をデプロイする。</li></ul>
<h3>モジュラーモノリス · 一つのプログラムの中に境界を設ける</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────── Content ─────────────────┐
│ [ Email ] ──▶ [ Summary ] ◀── [ Video ] │
└─────────────────────────────────────────┘
              まとめてデプロイ
</code></pre>
<ul><li>メールと動画は同じ要約モジュールを呼び出す。要約方法の変更は、そのモジュール内で完結する。</li></ul>
<h3>マイクロサービスアーキテクチャ（MSA）· 業務ごとに独立してデプロイする</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌──────────┐     ┌───────────┐     ┌───────────┐
│   Core   │     │  Content  │     │ Wordbook  │
└────┬─────┘     └─────┬─────┘     └─────┬─────┘
     ▼                 ▼                 ▼
  Core DB          Content DB        Wordbook DB
</code></pre>
<ul><li>サービスごとに自分のデータを管理する。Contentで障害が起きたら、Contentだけを前のバージョンに戻せる。</li></ul>
<h3>ミニサービス · 関連する機能をどこまでまとめるか決める</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">     翻訳        要約       返信の下書き
       └──────────┼──────────────┘
                  ▼
               Content
</code></pre>
<ul><li>同じ原文と利用量のルールを共有する機能を、一つの業務サービスにまとめる。規模を決める一律の数値基準はない。</li></ul>
<h3>サービス指向アーキテクチャ（SOA）· 共通機能を取り決めた方法で利用する</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Language Learning ──┐
Content ────────────┼──▶ 共通AI API ──▶ モデル実行
Novel ──────────────┘
</code></pre>
<ul><li>モデルを実行するのは共通AIだ。学習者の解答をどう採点するかは語学学習が、翻訳結果を採用するかどうかはContentが決める。</li></ul>
<blockquote><p><strong>組み合わせ方</strong><br>
MSAで業務ごとにデプロイの境界を決め、ミニサービスの考え方で関連機能をまとめる。<br>
各サービスの内部はモジュラーモノリスで構成し、共通技術はSOAの原則に従ってAPI経由で共有する。</p></blockquote>
<h2>5. 動画の処理量が増えたら、STTも独立させるべきか？</h2>
<p><strong>まずは共通の音声認識（STT）を使う。</strong> 長い動画の処理が終わるまで会話中の人を待たせないように、実行リソースを分ける。</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">動画リンク
  │
  ├─ 利用できる字幕あり ─────▶ 字幕を使って要約・区間翻訳
  │
  └─ 字幕が不十分
       ├─ 音声処理の権限なし ──▶ 中断して字幕の入力を案内
       └─ 音声処理の権限あり ──▶ 共通STTの利用を検討
</code></pre>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                  共通AIの音声認識
             ┌──────────────────────────┐
音声対話 ───▶│  Real-time queue + pool  │──▶ 即時応答
語学学習 ───▶│                          │
             ├──────────────────────────┤
動画分析 ───▶│  Batch queue + pool      │──▶ 区間ごとの字幕
             └──────────────────────────┘
</code></pre>
<ol><li><strong>最初に分けるもの</strong> — 接続、実行スロット、計算リソース、再試行の上限をリアルタイム処理用と動画処理用に分ける。</li>
<li><strong>確認すること</strong> — 動画を同時に処理したときに、会話の応答時間とリクエストの拒否率がどれだけ変わるかを測る。</li>
<li><strong>独立したサービスへの分離を検討する時期</strong> — 動画の処理量を制限し、リソースを分けても会話の品質が落ちる場合や、個別にデプロイや障害復旧を行う必要が出てきた場合に検討する。</li></ol>
<hr>
<h2>6. 現時点での適用範囲</h2>
<div class="table"><table><thead><tr><th>段階</th><th>対象</th><th>関連タスク</th></tr></thead><tbody><tr><td>設計確定</td><td>対応言語、利用上限、保存方針、API</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/67">Docs #67</a></td></tr>
<tr><td>サーバー実装中</td><td>Contentの翻訳処理とCoreでのセッション確認</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-be/issues/106">BE #106</a></td></tr>
<tr><td>連携準備</td><td>共通AIの実行とWebの翻訳画面</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-ai/issues/35">AI #35</a> · <a href="https://github.com/krumichan/CatPjt-TranslaCat-fe/issues/135">FE #135</a></td></tr>
<tr><td>公開前の検証</td><td>応答時間、費用、障害復旧、データ削除</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/68">Docs #68</a></td></tr>
<tr><td>第2段階の連携</td><td>選択した表現の保存と復習</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-wordbook/issues/5">Wordbook #5</a></td></tr></tbody></table></div>
<p><strong>第1段階の翻訳ルール</strong></p>
<ul><li><strong>リクエストごと</strong> — 最大5,000文字、128区間、8バッチ。サーバーの処理期限は30秒。</li>
<li><strong>ユーザーごと</strong> — 同時に1件、直近60秒間に10件まで。UTC基準の1日あたり100件または5万文字のうち、先に達したほうを上限とする。</li>
<li><strong>応答が届かない場合</strong> — 自動で再送せず、既存の実行IDで処理状況を確認する。</li>
<li><strong>保存期間</strong> — 通常の翻訳では本文を保存しない。第2段階でユーザーが自分で保存した履歴は30日間、単語帳の項目は削除または退会まで保存する。</li></ul>
<p><a href="https://github.com/krumichan/CatPjt-TranslaCat-content">Contentリポジトリ</a> · <a href="https://github.com/users/krumichan/projects/21">開発ボード</a> · <a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/66">全体計画</a></p></article>
`;
