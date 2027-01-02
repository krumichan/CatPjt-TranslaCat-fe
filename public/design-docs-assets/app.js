'use strict';
const products = {translacat:'TranslaCat',unity:'Mosslight Isles · Unity',unreal:'Fablewood · Unreal'};
const technologyLabels = {ko:'기술 스택',ja:'技術スタック',en:'Technology stack'};
const categories = {screens:'화면',types:'요청·응답 타입',db:'DB·저장',network:'게임 통신'};
const main = document.querySelector('#main');
const nav = document.querySelector('#nav');
const toc = document.querySelector('#toc');
const search = document.querySelector('#query');
const menu = document.querySelector('#menu');
const languagePicker = document.querySelector('#language');
// 遅延読み込み先は、このスクリプトの配置場所から解決する。
const designAssetRoot = new URL('.', document.currentScript.src);
const fileContent = new Map();
const implementationContent = new Map();
const routeImplementationContent = new Map();
let implementationRoutes = {};
window.registerImplementationRoutes = routes => { implementationRoutes = routes; };
window.registerRouteImplementation = ([id, flows]) => routeImplementationContent.set(id, flows);
window.registerImplementation = ([id, flows]) => implementationContent.set(id, flows);
const catalogs = new Map();
const scriptPromises = new Map();
const technologyPages = new Map();
const originalNavAria = nav.getAttribute('aria-label');
let index, pages, files, fnIndex, functionCatalog, contracts, apiCatalog, systemCatalog;
let currentVersion = 0;
let flowClicks = new AbortController();

window.registerFile = ([id, functions]) => fileContent.set(id, functions);
window.registerCatalog = ([id, catalog]) => catalogs.set(id, catalog);
window.registerIndex = (data) => {
    index = data;
    files = new Map(data.files.map(file => [file.id, file]));
    fnIndex = new Map(data.functions.map(fn => [fn[0], fn]));
    functionCatalog = buildFunctionCatalog(files,data.functions);
};
window.registerPages = (data) => { pages = data; };
window.registerTechnologyPages = ([locale, articles, navigation = {}]) => {
    technologyPages.set(locale, { articles, navigation });
};
window.registerContracts = (data) => {
    contracts=data;
    apiCatalog=buildApiCatalog(data.operations);
    systemCatalog=buildSystemCatalog();
};

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, letter => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[letter]));
}

function loadScript(src) {
    if (!scriptPromises.has(src)) {
        const task = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = new URL(src, designAssetRoot).href;
            script.onload = resolve;
            script.onerror = () => reject(new Error('파일을 읽을 수 없습니다. ' + src));
            document.head.append(script);
        });
        scriptPromises.set(src, task);
    }
    return scriptPromises.get(src);
}

function getRoute() {
    return location.hash.slice(1).split('/').map(part => {
        try { return decodeURIComponent(part); } catch { return part; }
    });
}

// 共有URLのlangを読み取り、省略時は韓国語を使用する。
function requestedLanguage() {
    const code=new URLSearchParams(window.location.search).get('lang');
    return designI18n.localeCodes.has(code)?code:'ko';
}

// 言語選択と検索メニューを現在の辞書に合わせる。
function syncLanguageControls(code) {
    designI18n.setLanguage(code);
    languagePicker.value=code;
    const header=document.querySelector('header');
    header.querySelector('.brand').textContent=designI18n.translate('제품 설계 문서');
    header.querySelector('.search span').textContent=designI18n.translate('함수 검색');
    header.querySelector('.language span').textContent=designI18n.translate('문서 언어');
    search.placeholder=designI18n.translate('함수명, 클래스, 파일');
    menu.setAttribute('aria-label',designI18n.translate('메뉴 열기'));
    nav.setAttribute('aria-label',designI18n.translate(originalNavAria));
    toc.setAttribute('aria-label',designI18n.translate('이 페이지의 목차'));
}

function link(route, label, selected = false) {
    return `<a href="#${route}"${selected ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`;
}

function slug(value) {
    return value.trim().toLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu,'').replace(/\s+/g,'-');
}

function functionRoute(project, repo, feature, section) {
    return [project,'functions',repo?.id,feature?.id,section?.id].filter(Boolean).join('/');
}

function orderedGroups(groups) {
    return [...groups.values()].sort((a,b)=>{
        const rank = group => group.id==='other' ? 2 : group.id==='common' ? 1 : 0;
        return rank(a)-rank(b)||a.label.localeCompare(b.label,'ko');
    });
}

function functionMenu(project, active, location) {
    const open=active==='functions'||Boolean(location);
    const repoLinks=[...functionCatalog.projects.get(project).values()].map(repo=>{
        const selected=location?.repo===repo;
        const features=orderedGroups(repo.features).map(feature=>{
            const current=selected&&location.feature===feature;
            if(!feature.sections.size) return link(functionRoute(project,repo,feature),feature.label,current&&active==='functions');
            return `<details${current?' open':''}><summary>${escapeHtml(feature.label)}</summary>${link(functionRoute(project,repo,feature),'기능 목차',current&&!location.section&&active==='functions')}${orderedGroups(feature.sections).map(section=>link(functionRoute(project,repo,feature,section),section.label,current&&location.section===section&&active==='functions')).join('')}</details>`;
        }).join('');
        return `<details${selected?' open':''}><summary>${escapeHtml(repo.label)}</summary>${link(functionRoute(project,repo),'기능 목차',selected&&!location.feature&&active==='functions')}${features}</details>`;
    }).join('');
    return `<details class="function-menu"${open?' open':''}><summary>함수 설계</summary>${link(functionRoute(project),'저장소 목차',active==='functions'&&!location)}${repoLinks}</details>`;
}


const technologyMenuLabels = {
    ko: { index: '기술 목차', lesson: '강의 본문' },
    ja: { index: '技術目次', lesson: '講義本文' },
    en: { index: 'Technology index', lesson: 'Full lesson' },
};

/** 選択中の講義とフローを含む、製品別の技術メニューを生成する。 */
function technologyMenu(project, label, active, lessonId, flowId) {
    const base = project + '/technology';
    const locale = designI18n.language;
    const groups = technologyPages.get(locale)?.navigation[project] ?? [];
    if (!groups.length) return link(base, label, active && !lessonId);

    const labels = technologyMenuLabels[locale];
    const sections = groups.map(group => {
        const groupActive = active && group.lessons.some(lesson => lesson.id === lessonId);
        const lessons = group.lessons.map(lesson => {
            const route = base + '/' + lesson.id;
            const selected = groupActive && lesson.id === lessonId;
            return `<details${selected ? ' open' : ''}><summary>${escapeHtml(lesson.title)}</summary>`
                + link(route, labels.lesson, selected && !flowId)
                + lesson.flows.map(flow => link(route + '/flow/' + flow.id, flow.title, selected && flow.id === flowId)).join('')
                + '</details>';
        }).join('');
        return `<details${groupActive ? ' open' : ''}><summary>${escapeHtml(group.title)}</summary>${lessons}</details>`;
    }).join('');

    return `<details class="technology-menu"${active ? ' open' : ''}><summary>${escapeHtml(label)}</summary>`
        + link(base, labels.index, active && !lessonId) + sections + '</details>';
}

// 製品ごとのソース索引を持たない記事は、目次とサイドバーで同じ一覧を使う。
const productionNotes = [{
    id: 'podcast',
    tags: ['macmini', 'tts', 'japanese', 'ai'],
    translations: { ja: 'podcast-ja', en: 'podcast-en' },
    title: {
        ko: '두 목소리로 일본어 팟캐스트 만들기',
        ja: '二人の声で日本語のポッドキャストを作る',
        en: 'Making a Japanese podcast with two voices',
    },
    summary: {
        ko: '미나와 렌의 음색을 설정하고, 따로 녹음한 대사를 자연스러운 대화로 편집하기까지',
        ja: '美奈と蓮の声の設定から、別々に収録した台詞を会話に仕上げるまで。',
        en: 'How we set up Mina and Ren’s voices and edited separate recordings into a conversation.',
    },
}, {
    id: 'deployment-strategy',
    tags: ['deployment', 'recovery', 'architecture'],
    translations: { ja: 'deployment-strategy-ja', en: 'deployment-strategy-en' },
    title: {
        ko: 'TranslaCat의 배포 전략을 다시 잡다',
        ja: 'TranslaCatのデプロイ戦略を見直す',
        en: 'Rethinking how we deploy TranslaCat',
    },
    summary: {
        ko: '짧은 중단을 허용하고 빠르게 복구하기 위해 Core, 공용 AI, Content의 배포 방식을 나눈 이유',
        ja: '短い停止を許容し、すばやく復旧できるように、Core・共通AI・Contentでデプロイ方法を分ける理由。',
        en: 'Why we plan to deploy Core, shared AI, and Content differently to keep interruptions brief and recovery fast.',
    },
}, {
    id: 'architecture-guide',
    tags: ['architecture', 'ai', 'learning'],
    translations: { ja: 'architecture-guide-ja', en: 'architecture-guide-en' },
    title: {
        ko: 'TranslaCat 아키텍처 가이드',
        ja: 'TranslaCatアーキテクチャガイド',
        en: 'TranslaCat architecture guide',
    },
    summary: {
        ko: 'Content의 번역 요청과 언어 학습 예시로 살펴보는 서비스 경계, 내부 모듈과 공용 기술',
        ja: 'Contentの翻訳リクエストと語学学習を例に、サービスの境界、内部モジュール、共通技術を解説。',
        en: 'How translation and language learning illustrate service boundaries, internal modules, and shared tools.',
    },
}, {
    id: 'receipt-math',
    tags: ['ocr', 'ai'],
    translations: { ja: 'receipt-math-ja', en: 'receipt-math-en' },
    title: {
        ko: '1,188엔을 썼는데 가계부에는 왜 108엔만 찍혔을까?',
        ja: '1,188円の買い物が、なぜ家計簿では108円に？',
        en: 'How did a ¥1,188 purchase turn into ¥108 in my ledger?',
    },
    summary: {
        ko: '숫자 세 개를 다 읽고도 틀린 영수증을 같은 사진으로 다시 확인했어.',
        ja: '三つの金額を全部読めたのに間違えたレシートを、同じ写真でもう一度調べたよ。',
        en: 'The receipt reader got all three numbers right. I used the same photo to find out what went wrong.',
    },
}, {
    id: 'novel-word-tap',
    tags: ['japanese', 'learning', 'ux'],
    translations: { ja: 'novel-word-tap-ja', en: 'novel-word-tap-en' },
    title: {
        ko: '‘振’ 한 글자를 눌렀는데 ‘振り返る’가 뜨는 이유',
        ja: '「振」を一文字タップしたら「振り返る」が出てくる理由',
        en: 'Why tapping 振 in a novel brings up 振り返る',
    },
    summary: {
        ko: '소설을 읽다가 뜻을 찾고, 낭독을 이어 듣고, 단어장에서 원래 문장으로 돌아오는 과정이야.',
        ja: '小説で言葉を調べ、朗読に戻り、後日単語帳から元の一文を開くまで。',
        en: 'From a single character to a dictionary entry, then back to the sentence where you found it.',
    },
}, {
    id: 'voice-missing-twelve',
    tags: ['audio', 'quality', 'performance'],
    translations: { ja: 'voice-missing-twelve-ja', en: 'voice-missing-twelve-en' },
    title: {
        ko: '첫 번역은 약 4초 빨라졌는데 ‘12명’이 사라졌다',
        ja: '最初の訳は約4秒速くなったのに「12人」が消えた',
        en: 'The first translation came nearly four seconds sooner. Where did the 12 people go?',
    },
    summary: {
        ko: '실시간 번역에서 처음 뜬 자막과 끝까지 남은 정보를 따로 비교한 이유야.',
        ja: 'リアルタイム翻訳で、最初に見えた字幕と最後まで残った情報を別々に比べた話。',
        en: 'Why I timed the first subtitle and checked which details survived to the end.',
    },
}, {
    id: 'menu-ocr',
    tags: ['ocr', 'japanese', 'quality'],
    translations: { ja: 'menu-ocr-ja', en: 'menu-ocr-en' },
    title: {
        ko: '일본 식당 메뉴판에서 글자는 더 읽었는데 풋콩은 사라졌다',
        ja: '日本のメニューで読める字は増えたのに、枝豆が消えた',
        en: 'We read more of the Japanese menu. Where did the edamame go?',
    },
    summary: {
        ko: '글자 198개를 채점하고 메뉴 한 줄을 다시 읽어 봤어.',
        ja: '198文字を採点したあと、料理を一品ずつ見直してみたよ。',
        en: 'After scoring 198 characters, I went back and checked the dishes one by one.',
    },
}, {
    id: 'game-dialogue',
    tags: ['quality', 'japanese'],
    translations: { ja: 'game-dialogue-ja', en: 'game-dialogue-en' },
    title: {
        ko: '‘실력에 자신이 있다면’이 왜 ‘기억이 나면’으로 번역됐을까?',
        ja: '「腕に覚えがある」がなぜ「覚えていたら」になったのか',
        en: 'How did “confident in your skills” turn into “if you remember”?',
    },
    summary: {
        ko: '게임 대사 두 줄로 관용구와 인물의 말투를 따로 점검해 봤어.',
        ja: 'ゲームの台詞を二つ並べて、慣用句の意味と登場人物の口調を別々に確かめたよ。',
        en: 'Two lines of game dialogue helped me check meaning and character voice separately.',
    },
}, {
    id: 'webtoon-sounds',
    tags: ['ocr', 'performance', 'quality'],
    translations: { ja: 'webtoon-sounds-ja', en: 'webtoon-sounds-en' },
    title: {
        ko: '말풍선 밖의 효과음을 읽으려면 몇 초가 더 필요할까?',
        ja: '吹き出しの外の効果音を読むのに、あと何秒かかる？',
        en: 'How much longer does it take to read sound effects outside speech bubbles?',
    },
    summary: {
        ko: '웹툰 12장으로 대사와 효과음을 따로 채점한 이야기야.',
        ja: '漫画12枚で、台詞と効果音を分けて採点してみたよ。',
        en: 'I scored dialogue and sound effects separately across 12 comic pages.',
    },
}, {
    id: 'spreadsheet-meaning',
    tags: ['quality', 'testing'],
    translations: { ja: 'spreadsheet-meaning-ja', en: 'spreadsheet-meaning-en' },
    title: {
        ko: '엑셀 수식 200개가 멀쩡해도 번역 검수는 끝나지 않는다',
        ja: 'Excelの数式が200個無事でも、翻訳チェックは終わらない',
        en: 'All 200 Excel formulas survived. Was the translation right?',
    },
    summary: {
        ko: '같은 문장이 반복되는 시트를 펼쳤더니 원문에 없던 지시가 두 군데 보였어.',
        ja: '繰り返し出てくる文を並べたら、原文にない指示が2か所見つかったよ。',
        en: 'Lining up repeated phrases revealed two instructions the source never gave.',
    },
}, {
    id: 'furigana-review',
    tags: ['japanese', 'learning', 'ux'],
    translations: { ja: 'furigana-review-ja', en: 'furigana-review-en' },
    title: {
        ko: '풀 때는 힌트였던 후리가나가 복습할 땐 왜 자동으로 뜰까?',
        ja: '解くときはヒントだったふりがなが、復習では自動で出る理由',
        en: 'Why furigana costs points during a quiz and appears automatically in review',
    },
    summary: {
        ko: '같은 독해 문제를 제출하기 전과 후에 다르게 보여준 이유야.',
        ja: '同じ読解問題でも、解答の提出前と提出後で見せ方を変えたよ。',
        en: 'The same Japanese passage serves two different purposes on either side of the Submit button.',
    },
}, {
    id: 'clickable-guides',
    tags: ['ux', 'mobile', 'documentation'],
    translations: { ja: 'clickable-guides-ja', en: 'clickable-guides-en' },
    title: {
        ko: '사용 설명서 속 버튼을 직접 누르게 만들었다',
        ja: '使い方ガイドの写真の中に、押せるボタンを作った',
        en: 'What if you could click the buttons in the manual?',
    },
    summary: {
        ko: '일본어 작문 세 문제를 예약하는 예시에서 시작해 사진 따라 하기 99개를 만들었어.',
        ja: '日本語の作文を3問予約する例から、99通りの操作ガイドができるまで。',
        en: 'How an example about scheduling three Japanese writing exercises grew into 99 walkthroughs.',
    },
}, {
    id: 'design-details',
    tags: ['ux', 'mobile', 'testing'],
    translations: { ja: 'design-details-ja', en: 'design-details-en' },
    title: {
        ko: '시안과 똑같이 만들었다고 생각했는데 버튼이 달랐다',
        ja: 'デザイン案どおりのはずが、ボタンの大きさが違った',
        en: 'I thought I’d matched the mockup. Then I zoomed in on a button.',
    },
    summary: {
        ko: '버튼 426건을 비교하면서 끝까지 고정할 치수와 달라져야 할 치수를 골랐어.',
        ja: 'ボタンを426件比べて、そろえる寸法と内容に合わせる寸法を考えたよ。',
        en: 'After 426 button comparisons, I had a better idea of which dimensions should stay flexible.',
    },
}, {
    id: 'shared-listening-audio',
    tags: ['tts', 'audio', 'learning', 'storage'],
    translations: { ja: 'shared-listening-audio-ja', en: 'shared-listening-audio-en' },
    title: {
        ko: '듣기 문제 세 개가 음성 파일 하나를 쓴다면, 하나를 지울 때는?',
        ja: 'リスニング3問で音声ファイルが一つ。1問消したらどうなる？',
        en: 'Three listening exercises share one audio file. What if I delete one?',
    },
    summary: {
        ko: '한 번 합성한 목소리를 다시 쓰는 과정에서 삭제 버튼이 더 어려웠던 이유야.',
        ja: '一度作った音声を使い回す仕組みで、削除のほうが難しかった理由。',
        en: 'Reusing a recording was the easy part. Then I had to decide what deleting an exercise should do.',
    },
}, {
    id: 'ffmpeg-timing',
    tags: ['audio', 'performance', 'macmini'],
    translations: { ja: 'ffmpeg-timing-ja', en: 'ffmpeg-timing-en' },
    title: {
        ko: '음성 변환을 33번 돌리고도 설정을 그대로 둔 이유',
        ja: '音声を33回変換しても、設定を変えなかった理由',
        en: 'Why I kept the original settings after 33 audio conversions',
    },
    summary: {
        ko: '3.76초짜리 시험 신호로 FFmpeg 옵션 네 조합을 비교했어.',
        ja: '3.76秒のテスト信号でFFmpegの設定を4通り比べたよ。',
        en: 'Four FFmpeg configurations, one 3.76-second signal, and a surprisingly useful decision to change nothing.',
    },
}, {
    id: 'queue-reconnect',
    tags: ['macmini', 'testing', 'recovery'],
    translations: { ja: 'queue-reconnect-ja', en: 'queue-reconnect-en' },
    title: {
        ko: '연결이 끊겼는데 왜 ‘다시 실행’을 안 눌렀을까?',
        ja: '接続が切れたのに、どうして「再実行」を押さなかったの？',
        en: 'Why I left the Run Again button alone',
    },
    summary: {
        ko: '제작 노트 화면 90개를 확인하려던 밤, 맥미니가 대답을 멈췄어.',
        ja: '制作ノートの画面を90通り確かめようとした夜、Mac miniから返事が来なくなった。',
        en: 'I had 90 views of the notes to check. Then the Mac mini went quiet.',
    },
}, {
    id: 'drive-space',
    tags: ['storage', 'recovery'],
    translations: { ja: 'drive-space-ja', en: 'drive-space-en' },
    title: {
        ko: '파일을 다시 채웠는데 개발 드라이브에 200GB가 더 남았다',
        ja: 'ファイルを戻したのに、開発用ドライブの空きが200GB増えた',
        en: 'I put the files back and had 200GB more room',
    },
    summary: {
        ko: '작은 파일 하나를 위해 드라이브가 얼마나 큰 자리를 내주는지 계산해 봤어.',
        ja: '小さなファイル一つに、どれだけ場所を用意するのか計算してみたよ。',
        en: 'How much space does a drive set aside for one tiny file?',
    },
}, {
    id: 'android-paths',
    tags: ['build', 'mobile'],
    translations: { ja: 'android-paths-ja', en: 'android-paths-en' },
    title: {
        ko: '안드로이드 앱을 빌드하려고 폴더 주소부터 줄였다',
        ja: 'Androidアプリをビルドするために、まずパスを短くした',
        en: 'My Android build started with a shorter path',
    },
    summary: {
        ko: '짧은 길을 알려 줬는데 빌드 도구 하나가 계속 먼 길로 가고 있었어.',
        ja: '近道を教えたはずなのに、ツールの一つが遠回りしてたんだ。',
        en: 'I gave the tools a shortcut. One of them still took the long way round.',
    },
}, {
    id: 'project-cleanup',
    tags: ['storage', 'documentation', 'codex'],
    translations: { ja: 'project-cleanup-ja', en: 'project-cleanup-en' },
    title: {
        ko: '폴더를 싹 정리했는데 왜 여유 공간은 그대로일까?',
        ja: '片づけたのに空き容量が増えないのはなぜ？',
        en: 'I tidied the project. Where’s the extra space?',
    },
    summary: {
        ko: '문서 57개와 검증 자료 약 2GB가 어디로 갔는지 따라가 봤어.',
        ja: '文書57件と約2GBの検証資料の引っ越し先を追ってみたよ。',
        en: 'Following 57 documents and about 2GB of test material to their new homes.',
    },
}, {
    id: 'open-issues',
    tags: ['testing', 'workflow', 'reviews'],
    translations: { ja: 'open-issues-ja', en: 'open-issues-en' },
    title: {
        ko: '테스트 52개가 통과했는데 왜 이슈는 열어 뒀을까?',
        ja: 'テストが52件通っても、なぜイシューを開けておいたの？',
        en: 'Why leave the issues open after 52 tests passed?',
    },
    summary: {
        ko: '코드가 준비된 날에도 GitHub에서 닫지 않은 일감 세 개가 있었어.',
        ja: 'コードができた日、GitHubにはまだ三つのイシューが残っていた。',
        en: 'Three GitHub issues stayed open the day the code was ready for review.',
    },
}, {
    id: 'readme-diagrams',
    tags: ['documentation', 'architecture'],
    translations: { ja: 'readme-diagrams-ja', en: 'readme-diagrams-en' },
    title: {
        ko: '저장소 13곳에 왜 그림을 두 장씩 넣었을까?',
        ja: '13のリポジトリに、どうして図を2枚ずつ入れたの？',
        en: 'Why I drew two diagrams for each of 13 repositories',
    },
    summary: {
        ko: '“어디에 있어?”와 “그다음엔?”에 답하다 보니 그림이 26장이 됐어.',
        ja: '「どこにある？」と「その次は？」に答えていたら26枚になったよ。',
        en: '“Where is it?” and “What happens next?” took 26 drawings to answer.',
    },
}, {
    id: 'comment-review',
    tags: ['reviews', 'documentation'],
    translations: { ja: 'comment-review-ja', en: 'comment-review-en' },
    title: {
        ko: '주석과 줄바꿈을 고친 파일이 1,295개라면 어떻게 검토할까?',
        ja: 'コメントと改行を直したファイルが1,295件。どうレビューする？',
        en: 'How do you review comments and line breaks across 1,295 files?',
    },
    summary: {
        ko: '예전 메모에 있는 함수가 오늘은 같은 자리에 없을 수도 있잖아.',
        ja: '昔のメモにある関数が今も同じ場所にあるとは限らないよね。',
        en: 'Yesterday’s note may point to a function that has moved on.',
    },
}, {
    id: 'english-switch',
    tags: ['localization', 'learning', 'ai'],
    translations: { ja: 'english-switch-ja', en: 'english-switch-en' },
    title: {
        ko: '영어 버튼 하나 더 넣는데 왜 저장소 네 곳을 열었을까?',
        ja: '英語ボタンを一つ増やすのに、なぜ四つのリポジトリを開いたの？',
        en: 'Why did one English button take four repositories?',
    },
    summary: {
        ko: 'English를 누른 다음 화면을 닫았다가 다시 여는 순간까지 따라가 봤어.',
        ja: 'Englishを選んで画面を閉じ、もう一度開くところまで考えたよ。',
        en: 'I followed the language choice past the moment you close the page.',
    },
}, {
    id: 'jar-order',
    tags: ['build', 'testing'],
    translations: { ja: 'jar-order-ja', en: 'jar-order-en' },
    title: {
        ko: '2,355개 항목이 똑같은데 왜 파일 지문은 달랐을까?',
        ja: '2,355項目が一致したのに、ファイルのハッシュが違ったのはなぜ？',
        en: 'How can 2,355 entries match when the files differ?',
    },
    summary: {
        ko: '같은 도구로 다시 만든 JAR 두 개를 한 겹씩 풀어 봤어.',
        ja: '同じ道具で作り直したJARを、一層ずつ開いてみたよ。',
        en: 'I unpacked a pair of JARs one layer at a time.',
    },
}, {
    id: 'startup-warning',
    tags: ['docker', 'build', 'deployment'],
    translations: { ja: 'startup-warning-ja', en: 'startup-warning-en' },
    title: {
        ko: '빌드 경고를 따라갔다가 데이터베이스에서 답을 찾았다',
        ja: 'ビルドの警告を追ったら、答えはデータベースにあった',
        en: 'I followed a build warning and found the answer in the database',
    },
    summary: {
        ko: '서버가 뜨지 않던 날의 기록을 ‘어디까지 됐지?’부터 다시 읽었어.',
        ja: 'サーバーが起動しなかった日の記録を「どこまで進んだ？」から読み直したよ。',
        en: 'I reread an old startup failure with one question in mind. How far did it get?',
    },
}, {
    id: 'server-cleanup',
    tags: ['storage', 'docker', 'recovery'],
    translations: { ja: 'server-cleanup-ja', en: 'server-cleanup-en' },
    title: {
        ko: '서버를 한 번도 끄지 않고 7.89GB를 비운 날',
        ja: 'サーバーを止めずに7.89GB空けた日',
        en: 'How I freed 7.89GB without stopping a server',
    },
    summary: {
        ko: '정리 목록 맨 위에 쓴 건 꼭 남겨야 할 것들이었어.',
        ja: '片づけリストの先頭には、残すものを書いたよ。',
        en: 'The first things on my cleanup list were the ones I wanted to keep.',
    },
}, {
    id: 'notes-by-numbers',
    tags: ['localization', 'testing', 'deployment'],
    translations: { ja: 'notes-by-numbers-ja', en: 'notes-by-numbers-en' },
    title: {
        ko: '열두 편을 올렸는데 왜 파일은 46개, 화면은 90개였을까?',
        ja: '12本公開したのに、どうして46ファイルで90画面？',
        en: 'How did twelve stories turn into 46 files and 90 views?',
    },
    summary: {
        ko: '이 글 바로 앞 묶음의 제작 노트를 공개하던 날, 숫자 세 개를 맞춰 봤어.',
        ja: '一つ前の制作ノートを公開した日の数字を解いてみよう。',
        en: 'Three numbers from the previous batch of production notes finally add up.',
    },
}, {
    id: 'codex-chat-roles',
    tags: ['codex', 'workflow', 'deployment'],
    translations: { ja: 'codex-chat-roles-ja', en: 'codex-chat-roles-en' },
    title: {
        ko: '혼자 개발하는데 왜 총괄이랑 배포 담당이 따로 있을까?',
        ja: 'ひとりで開発しているのに、どうして「全体管理」と「デプロイ」の担当がいるの？',
        en: 'I build TranslaCat solo. Why do I have a project lead and a release manager?',
    },
    summary: {
        ko: '제작 노트 열두 편을 올리던 날, 두 Codex 채팅 사이를 오간 짧은 메모를 따라가 봤어.',
        ja: '制作ノートを12本公開した日、二つのCodexチャットの間を行き来した短いメモをたどってみたよ。',
        en: 'I followed a short handoff between two Codex chats on the night I published twelve notes.',
    },
}];
// URL には言語に依存しないキーを使い、表示名だけを言語に合わせる。
const noteTagLabels = {
    ko: ['태그로 찾기', '이 태그로 등록된 글이 없어. 다른 태그를 골라 봐.'],
    ja: ['タグで探す', 'このタグの記事はありません。ほかのタグを選んでね。'],
    en: ['Browse tags', 'No notes use this tag. Try another one.'],
};

// 件数は全分類を横断して集計し、同数ならこの定義順を維持する。
const noteTags = [
    { key: 'ai', label: { ko: 'AI', ja: 'AI', en: 'AI' } },
    { key: 'ocr', label: { ko: 'OCR', ja: 'OCR', en: 'OCR' } },
    { key: 'japanese', label: { ko: '일본어', ja: '日本語', en: 'Japanese' } },
    { key: 'localization', label: { ko: '다국어', ja: '多言語', en: 'Localization' } },
    { key: 'audio', label: { ko: '음성', ja: '音声', en: 'Audio' } },
    { key: 'tts', label: { ko: '음성 합성', ja: '音声合成', en: 'Text to speech' } },
    { key: 'quality', label: { ko: '번역 품질', ja: '翻訳品質', en: 'Translation quality' } },
    { key: 'learning', label: { ko: '언어 학습', ja: '語学学習', en: 'Language learning' } },
    { key: 'ux', label: { ko: '사용 경험', ja: '使い心地', en: 'UX' } },
    { key: 'performance', label: { ko: '성능 측정', ja: '性能測定', en: 'Performance' } },
    { key: 'macmini', label: { ko: '맥미니', ja: 'Mac mini', en: 'Mac mini' } },
    { key: 'docker', label: { ko: 'Docker', ja: 'Docker', en: 'Docker' } },
    { key: 'codex', label: { ko: 'Codex', ja: 'Codex', en: 'Codex' } },
    { key: 'architecture', label: { ko: '아키텍처', ja: 'アーキテクチャ', en: 'Architecture' } },
    { key: 'deployment', label: { ko: '배포', ja: 'デプロイ', en: 'Deployment' } },
    { key: 'storage', label: { ko: '저장 공간', ja: 'ストレージ', en: 'Storage' } },
    { key: 'build', label: { ko: '빌드', ja: 'ビルド', en: 'Builds' } },
    { key: 'testing', label: { ko: '테스트', ja: 'テスト', en: 'Testing' } },
    { key: 'documentation', label: { ko: '문서화', ja: 'ドキュメント', en: 'Documentation' } },
    { key: 'recovery', label: { ko: '복구', ja: '復旧', en: 'Recovery' } },
    { key: 'workflow', label: { ko: '작업 방식', ja: '作業の進め方', en: 'Workflow' } },
    { key: 'mobile', label: { ko: '모바일', ja: 'モバイル', en: 'Mobile' } },
    { key: 'reviews', label: { ko: '코드 리뷰', ja: 'コードレビュー', en: 'Code review' } },
].map(tag => ({
    ...tag, items: productionNotes.filter(note => note.tags?.includes(tag.key)),
})).filter(tag => tag.items.length).sort((a, b) => b.items.length - a.items.length);

const notesLabels = {
    ko: ['제작 노트', '전체 글', '만든 과정, 비용, 실험과 시행착오'],
    ja: ['制作ノート', '記事一覧', '制作の過程、費用、実験と試行錯誤'],
    en: ['Production notes', 'All notes', 'How we built it, what it cost, and what we learned'],
};

// 記事の URL と掲載順は productionNotes に残し、分類だけをここで管理する。
const noteGroups = [
    {
        key: 'translation', label: { ko: '번역과 인식', ja: '翻訳と認識', en: 'Translation and recognition' },
        topics: [
            {
                key: 'images', label: { ko: '사진과 이미지', ja: '写真と画像', en: 'Photos and images' },
                ids: ['receipt-math', 'menu-ocr', 'webtoon-sounds'],
            },
            {
                key: 'words', label: { ko: '말과 글', ja: '話し言葉と書き言葉', en: 'Speech and text' },
                ids: ['voice-missing-twelve', 'game-dialogue', 'spreadsheet-meaning'],
            },
        ],
    },
    {
        key: 'learning', label: { ko: '읽기와 듣기', ja: '読む・聞く', en: 'Reading and listening' },
        topics: [
            {
                key: 'reading', label: { ko: '읽기와 단어', ja: '読書と単語', en: 'Reading and vocabulary' },
                ids: ['novel-word-tap', 'furigana-review'],
            },
            {
                key: 'listening', label: { ko: '듣기와 음성 제작', ja: 'リスニングと音声制作', en: 'Listening and audio production' },
                ids: ['podcast', 'shared-listening-audio'],
            },
        ],
    },
    {
        key: 'experience', label: { ko: '화면과 사용 경험', ja: '画面と使い心地', en: 'User experience' },
        topics: [
            {
                key: 'design', label: { ko: '디자인과 안내', ja: 'デザインとガイド', en: 'Design and guides' },
                ids: ['clickable-guides', 'design-details'],
            },
            {
                key: 'languages', label: { ko: '다국어 지원', ja: '多言語対応', en: 'Localization' },
                ids: ['english-switch'],
            },
        ],
    },
    {
        key: 'engineering', label: { ko: '기술과 운영', ja: '技術と運用', en: 'Engineering and operations' },
        topics: [
            {
                key: 'architecture', label: { ko: '설계와 성능', ja: '設計と性能', en: 'Architecture and performance' },
                ids: ['architecture-guide', 'ffmpeg-timing'],
            },
            {
                key: 'releases', label: { ko: '배포와 복구', ja: 'デプロイと復旧', en: 'Deployment and recovery' },
                ids: ['deployment-strategy', 'startup-warning', 'server-cleanup'],
            },
        ],
    },
    {
        key: 'workshop', label: { ko: '개발 작업실', ja: '開発の舞台裏', en: 'Developer workshop' },
        topics: [
            {
                key: 'workspace', label: { ko: '개발 환경', ja: '開発環境', en: 'Development environment' },
                ids: ['drive-space', 'android-paths', 'project-cleanup'],
            },
            {
                key: 'checks', label: { ko: '빌드와 검증', ja: 'ビルドと検証', en: 'Builds and testing' },
                ids: ['queue-reconnect', 'jar-order', 'notes-by-numbers'],
            },
            {
                key: 'teamwork', label: { ko: '협업과 기록', ja: '共同作業と記録', en: 'Collaboration and documentation' },
                ids: ['open-issues', 'readme-diagrams', 'comment-review', 'codex-chat-roles'],
            },
        ],
    },
];

// 空の分類は非表示にする。各一覧では全記事と同じ掲載順を保つ。
const noteSections = noteGroups.map(group => {
    const topics = group.topics.map(topic => ({
        ...topic, items: productionNotes.filter(note => topic.ids.includes(note.id)),
    })).filter(topic => topic.items.length);
    const items = productionNotes.filter(note => topics.some(topic => topic.items.includes(note)));
    return { ...group, topics, items };
}).filter(group => group.items.length);

// 分類ページと記事の直リンクから同じ親子関係を復元する。
function noteLocation(key) {
    const group = noteSections.find(entry => entry.key === key ||
        entry.topics.some(topic => topic.key === key || topic.ids.includes(key)));
    const topic = group?.topics.find(entry => entry.key === key || entry.ids.includes(key));
    return { group, topic };
}

// 目次・絞り込み・サイドバーで同じ件数を表示する。
function noteLabel(section) {
    return section.label[designI18n.language] + ' (' + section.items.length + ')';
}

// 現在の記事を含む二階層だけを展開する。全記事と各分類にも直接移動できる。
function notesMenu(active, section) {
    const lang = designI18n.language;
    const [label, all] = notesLabels[lang];
    const isIndex = active === 'notes';
    const current = noteLocation(isIndex ? section : active);
    const selected = isIndex ? section : null;

    // 見出しは開閉用にし、一覧へのリンクと記事へのリンクを分ける。
    const groups = noteSections.map(group => {
        const topics = group.topics.map(topic => {
            const articles = topic.items.map(note => link(note.id, note.title[lang], note.id === active)).join('');
            return `<details data-topic="${topic.key}"${current.topic === topic ? ' open' : ''}>` +
                `<summary>${escapeHtml(noteLabel(topic))}</summary>` +
                link('notes/' + topic.key, all, selected === topic.key) + articles + '</details>';
        }).join('');
        return `<details data-group="${group.key}"${current.group === group ? ' open' : ''}>` +
            `<summary>${escapeHtml(noteLabel(group))}</summary>` +
            link('notes/' + group.key, all, selected === group.key) + topics + '</details>';
    }).join('');

    return `<details data-notes data-original${isIndex || current.group ? ' open' : ''}>` +
        `<summary>${escapeHtml(label)}</summary>` +
        link('notes', all + ' (' + productionNotes.length + ')', isIndex && !section) +
        link('notes/tag', noteTagLabels[lang][0], selected === 'tag') + groups + '</details>';
}

// 記事から親分類と小分類の双方に戻れるようにする。
function noteTrail(id, lang) {
    const { group, topic } = noteLocation(id);
    const parents = [group, topic].filter(Boolean)
        .map(entry => link('notes/' + entry.key, entry.label[lang]));
    return [link('notes', notesLabels[lang][0]), ...parents].join(' / ');
}

// 記事と一覧で同じタグ URL を使用する。タグ索引だけに記事数を付ける。
function noteTagLink(tag, selected, showCount = false) {
    const name = escapeHtml(tag.label[designI18n.language]);
    const count = showCount ? ` <span>(${tag.items.length})</span>` : '';
    const current = tag === selected ? ' aria-current="page"' : '';
    return `<a class="note-tag" href="#notes/tag/${tag.key}"${current}>#${name}${count}</a>`;
}

// 記事ごとに設定した順番を保ち、未登録のタグへのリンクは作らない。
function noteTagRow(note, selected) {
    const links = (note.tags ?? []).map(key => noteTags.find(tag => tag.key === key))
        .filter(Boolean).map(tag => noteTagLink(tag, selected));
    return links.length ? `<div class="note-tags" data-original>${links.join('')}</div>` : '';
}

// 記事リンクとタグリンクを兄弟要素にして、それぞれをキーボードで操作できるようにする。
function noteCards(items, selected) {
    const lang = designI18n.language;
    const cards = items.map(note =>
        `<div class="note-tile"><a class="card" href="#${note.id}">` +
        `<strong>${escapeHtml(note.title[lang])}</strong><span>${escapeHtml(note.summary[lang])}</span></a>` +
        noteTagRow(note, selected) + '</div>'
    ).join('');
    return `<div class="cards note-cards" data-original>${cards}</div>`;
}

// 言語別の本文を読み込まず、共通タグのある別の記事だけを最大3件選ぶ。
function relatedNotes(current) {
    const source = noteLocation(current.id);
    const tags = noteTags.filter(tag => tag.items.includes(current));
    const candidates = [];

    // 共通タグ数が同じときは、同じ分類や少数の記事にしかないタグを手掛かりにする。
    for (const [order, note] of productionNotes.entries()) {
        if (note.id === current.id) continue;
        const shared = tags.filter(tag => tag.items.includes(note));
        if (!shared.length) continue;

        const section = noteLocation(note.id);
        const proximity = source.topic && section.topic === source.topic ? 2 :
            source.group && section.group === source.group ? 1 : 0;
        const rarity = shared.reduce((sum, tag) => sum + 1 / tag.items.length, 0);
        const keys = current.tags.filter(key => shared.some(tag => tag.key === key));
        candidates.push({ note, keys, proximity, rarity, order });
    }

    // 同点なら先に選んだ記事とは別のタグも紹介する。最後はタグ順・掲載順で固定する。
    const covered = new Set();
    const picks = [];
    const fresh = item => Number(item.keys.some(key => !covered.has(key)));
    while (picks.length < 3 && candidates.length) {
        candidates.sort((a, b) =>
            b.keys.length - a.keys.length || fresh(b) - fresh(a) ||
            b.proximity - a.proximity || b.rarity - a.rarity ||
            current.tags.indexOf(a.keys[0]) - current.tags.indexOf(b.keys[0]) || a.order - b.order
        );
        const { note, keys } = candidates.shift();
        picks.push({ ...note, tags: keys });
        keys.forEach(key => covered.add(key));
    }
    return picks;
}

// 共通するタグだけをカードに添え、該当記事がなければ枠ごと省く。
function relatedNotesSection(current) {
    const items = relatedNotes(current);
    if (!items.length) return '';

    const labels = { ko: '함께 읽으면 좋은 글', ja: 'あわせて読みたい記事', en: 'Related notes' };
    const title = labels[designI18n.language];
    return `<section class="note-related" data-original aria-label="${title}">` +
        `<h2>${title}</h2>${noteCards(items)}</section>`;
}


// タグ索引とタグ別の一覧を表示する。不明なキーは出力せず、索引に戻れるようにする。
function noteTagIndex(key) {
    const lang = designI18n.language;
    const [label, all] = notesLabels[lang];
    const [browse, missing] = noteTagLabels[lang];
    const tag = noteTags.find(entry => entry.key === key);
    const trail = ' / ' + link('notes', label) + (tag ? ' / ' + link('notes/tag', browse) : '');

    // 一つのタグを選択した場合も、元の掲載順と各記事の分類を維持する。
    if (tag) {
        const reset = link('notes', all + ' (' + productionNotes.length + ')');
        return heading('#' + noteLabel(tag), trail) +
            `<div data-original class="note-options">${reset}${link('notes/tag', browse)}</div>` +
            noteCards(tag.items, tag);
    }

    const message = key ? `<p>${escapeHtml(missing)}</p>` : '';
    const links = noteTags.map(entry => noteTagLink(entry, null, true)).join('');
    return heading(browse, trail) + `<div data-original>${message}` +
        `<div class="note-tags note-directory">${links}</div></div>`;
}

// 小さい画面でもサイドバーを開かずに分類を切り替えられるようにする。
function notesIndex(section) {
    const lang = designI18n.language;
    const [label, all] = notesLabels[lang];
    const { group, topic } = noteLocation(section);
    const items = topic?.items ?? group?.items ?? productionNotes;

    // 全体と選択中の親分類に属するリンクを別々の行にまとめる。
    const choices = [link('notes', all + ' (' + productionNotes.length + ')', !group),
        link('notes/tag', noteTagLabels[lang][0]),
        ...noteSections.map(entry => link('notes/' + entry.key, noteLabel(entry), entry === group && !topic))];
    const topics = group?.topics.map(entry => link('notes/' + entry.key, noteLabel(entry), entry === topic));
    const filters = [choices, topics].filter(Boolean).map(row =>
        `<div class="note-options">${row.join('')}</div>`
    ).join('');

    // 本文を先読みせず、選択された記事の見出しと要約だけを表示する。
    const title = topic ?? group;
    return heading(title ? noteLabel(title) : label) +
        `<div data-original data-note-filters>${filters}</div>${noteCards(items)}`;
}

function navigation(activeProduct, active, focus, location, rest) {
    // 設計文書と同じ言語で利用ガイドを開く。
    const guideLanguage = designI18n.language;
    const guideLabels = {ko:'사용 가이드',ja:'利用ガイド',en:'User guides'};
    const guideLink = '<a href="/'+guideLanguage+'/guides" data-user-guide>'+guideLabels[guideLanguage]+'</a>';
    const technologyLabel = technologyLabels[designI18n.language];
    nav.innerHTML = link('home','문서 홈', activeProduct === 'home')
        + link('technology',technologyLabel,activeProduct==='technology') + guideLink + Object.entries(products).map(([id,name]) => {
        const current=activeProduct===id;
        const legacyFunctions=current&&active==='functions'?functionMenu(id,active,location):'';
        const legacyApi=current&&active==='api'&&focus!=='op'?apiMenu(id,true,focus,rest):'';
        const indexes=Object.entries(categories).filter(([kind])=>id!=='translacat'||kind!=='network');
        return `<details${current?' open':''}><summary>${escapeHtml(name)}</summary>${link(id,'기본설계',current&&!active)}${technologyMenu(id,technologyLabel,current&&active==='technology',focus,rest[0]==='flow'?rest[1]:null)}${systemNav(id,current,active,focus,rest)}${legacyFunctions}${legacyApi}<details${current&&categories[active]?' open':''}><summary>설계 색인</summary>${indexes.map(([kind,title])=>link(id+'/'+kind,title,current&&active===kind)).join('')}</details></details>`;
    }).join('') + notesMenu(activeProduct, active)
        + link('standard','작성과 검수 기준',activeProduct==='standard') + link('scope','설계 검토 범위',activeProduct==='scope') + link('verification','실행 검증',activeProduct==='verification');
}

function heading(title, trail = '', boundary = null) {
    const name=boundary===null?escapeHtml(title):escapeHtml(title.slice(0,boundary))+'<wbr>'+escapeHtml(title.slice(boundary));
    return `<div class="trail">${link('home','문서 홈')}${trail}</div><h1>${name}</h1>`;
}

function sourceLink(id, line) {
    const file = files.get(id);
    if (!file) return '';
    const handler=index.functions.find(fn=>fn[0].startsWith(id+'-')&&fn[3]===line);
    const route=handler ? `${file.project}/fn/${handler[0]}` : `${file.project}/file/${id}`;
    return `<a href="#${route}">${escapeHtml(file.path)}:${line}</a>`;
}

function functionLink(id) {
    const fn = fnIndex.get(id);
    if (!fn) return '';
    return link(files.get(id.split('-')[0]).project+'/fn/'+id, fn[2] ? fn[2]+'.'+fn[1] : fn[1]);
}

function linkFunctionReferences() {
    for(const a of main.querySelectorAll('a[data-function]')) {
        const [project,scope,name,...source]=decodeURIComponent(a.dataset.function).split('/');
        const path=source.join('/');
        const matches=index.functions.filter(([id,label,owner])=>{
            if(label!==name||owner!==scope) return false;
            const file=files.get(id.split('-')[0]);
            return file.project===project&&(!path||file.path===path);
        });
        if(matches.length===1) {
            a.href=`#${project}/fn/${matches[0][0]}`;
            if(getRoute()[1]==='detail') a.insertAdjacentHTML('afterend',
                ' <a class="flow-jump" href="'+a.getAttribute('href')+'/implementation">구현 흐름</a>');
        }
        else a.href='#search/'+encodeURIComponent([scope,name].filter(Boolean).join('.'))+'/1';
    }
    for(const a of main.querySelectorAll('a[data-api]')) {
        const [project,repo,method,...path]=decodeURIComponent(a.dataset.api).split('/');
        const endpoint='/'+path.join('/');
        const op=apiCatalog.projects.get(project)?.repos.get(repo)?.operations.find(op=>op.method===method&&op.endpoint===endpoint);
        a.href=op?'#'+operationUrl(project,op):`#${project}/api/${repo}`;
    }
}

function tableHeaders(names,definition=false) {
    return `<div class="table${definition?' definitions':''}"><table><thead><tr>`+names.map(x=>`<th scope="col">${escapeHtml(x)}</th>`).join('')+'</tr></thead><tbody>';
}

function articleHtml(data, project) {
    const [,section,id]=getRoute();
    const system=section==='detail'?systemCatalog.get(project)?.featureHomes.get(id):null;
    const trail=system?systemBreadcrumb(project,system,'detail'):project?' / '+link(project,products[project]):'';
    return `<div class="trail">${link('home','문서 홈')}${trail}</div>${data}`;
}

function home() {
    const [label, , description] = notesLabels[designI18n.language];
    const notesCard = `<a class="card" href="#notes" data-original><strong>${escapeHtml(label)}</strong>` +
        `<span>${escapeHtml(description)}</span></a>`;
    return heading('제품 설계 문서')+'<p>제품을 선택하면 기본설계, 기능 문서, 구현 색인으로 이동합니다. 함수명 검색은 세 프로젝트의 소스를 함께 찾습니다.</p><div class="cards">'+Object.entries(products).map(([id,name])=>{
        const counts=index.summary.projects[id];
        return `<a class="card" href="#${id}"><strong>${escapeHtml(name)}</strong><span>${counts.files.toLocaleString()}개 소스 · ${counts.functions.toLocaleString()}개 함수</span></a>`;
    }).join('')+notesCard+'</div><h2>문서의 확인 범위</h2><p>API 명세는 서비스와 기능별로 열 수 있습니다. 상세 검토한 항목에는 요청 필드, 성공 응답과 오류를 담았습니다. 함수 정의에서 입력과 반환을 확인하고, 구현 상세 흐름의 단계 번호로 호출과 분기를 따라갈 수 있습니다.</p><p>실제 API 호출 결과는 '+link('verification','실행 검증')+'에서 확인할 수 있습니다.</p>';
}

function functionTrail(project, repo, feature, section) {
    const crumbs=[link(project,products[project]),link(functionRoute(project),'함수 설계')];
    if(repo) crumbs.push(link(functionRoute(project,repo),repo.label));
    if(feature) crumbs.push(link(functionRoute(project,repo,feature),feature.label));
    if(section) crumbs.push(link(functionRoute(project,repo,feature,section),section.label));
    return ' / '+crumbs.join(' / ');
}

function functionCards(items, route) {
    return `<div class="cards">${items.map(group=>`<a class="card" href="#${route(group)}"><strong>${escapeHtml(group.label)}</strong><span>함수 ${group.entries.length.toLocaleString()}개</span></a>`).join('')}</div>`;
}

function functionDirectory(project, location) {
    const {repo,feature}=location??{};
    if(!repo) return heading('함수 설계',' / '+link(project,products[project]))+
        '<p>저장소를 선택하면 기능별 함수와 공통 코드를 볼 수 있습니다.</p>'+
        functionCards([...functionCatalog.projects.get(project).values()],group=>functionRoute(project,group));
    if(!feature) return heading(repo.label,functionTrail(project,repo))+
        functionCards(orderedGroups(repo.features),group=>functionRoute(project,repo,group));
    return heading(feature.label,functionTrail(project,repo,feature))+
        functionCards(orderedGroups(feature.sections),group=>functionRoute(project,repo,feature,group))+
        (feature.sections.size?`<p>${link(functionRoute(project,repo,feature)+'/1','이 기능의 함수 전체 보기')}</p>`:'');
}

function functionList(rows, title, trail, route, page, query='', showHeading=true) {
    const limit=50;
    const max=Math.max(1,Math.ceil(rows.length/limit));
    page=Math.min(max,Math.max(1,page));
    return (showHeading?heading(title,trail):'')+
        `<p class="meta">${rows.length.toLocaleString()}개 함수${query?' · '+escapeHtml(query):''}</p><ul class="entries">`+
        rows.slice((page-1)*limit,page*limit).map(([id,,,line])=>{
            const file=files.get(id.split('-')[0]);
            const {repo,feature,section}=functionCatalog.groupsByFile.get(file.id);
            const groupRoute=functionRoute(file.project,repo,feature,section);
            const groupLink=groupRoute===route?'':`<span class="meta">${link(groupRoute,[repo.label,feature.label,section?.label].filter(Boolean).join(' › '))}</span>`;
            return `<li>${functionLink(id)}${groupLink}<span class="meta">${escapeHtml(file.path)}:${line}</span></li>`;
        }).join('')+`</ul><div class="pager">${page>1?link(route+'/'+(page-1),'이전'):''}<span>${page} / ${max}</span>${page<max?link(route+'/'+(page+1),'다음'):''}</div>`;
}

function searchFunctions(query, page) {
    const term=query.toLowerCase().trim();
    const rows=index.functions.filter(([id,name,scope])=>{
        const file=files.get(id.split('-')[0]);
        const {repo,feature,section}=functionCatalog.groupsByFile.get(file.id);
        return `${scope}.${name} ${file.path} ${repo.label} ${feature.label} ${section?.label??''}`.toLowerCase().includes(term);
    });
    return functionList(rows,'함수 검색','','search/'+encodeURIComponent(query),page,query);
}

function selectFunctionGroup(project, parts) {
    const [repoId,featureId,sectionId,last]=parts;
    const isPage=value=>/^\d+$/.test(value??'');
    if(!repoId||isPage(repoId)) return {legacyPage:repoId?Number(repoId):null};
    const repo=functionCatalog.projects.get(project).get(repoId);
    const feature=repo?.features.get(featureId);
    const section=feature?.sections.get(sectionId);
    if(!repo || (featureId&&!feature) || (sectionId&&!section&&!isPage(sectionId)) || (last&&(!section||!isPage(last))) || parts.length>4) {
        throw new Error('함수 설계의 저장소 또는 기능을 찾을 수 없습니다.');
    }
    return {repo,feature,section,page:Number(last??(isPage(sectionId)?sectionId:1)),showAll:isPage(sectionId)};
}

function groupedFunctions(project, selection) {
    const {repo,feature,section,page,showAll,legacyPage}=selection;
    if(legacyPage) return functionDirectory(project)+`<h2>프로젝트 전체 함수</h2>`+
        functionList([...functionCatalog.projects.get(project).values()].flatMap(group=>group.entries),'함수 목록','',functionRoute(project),legacyPage,'',false);
    if(!feature||(feature.sections.size&&!section&&!showAll)) return functionDirectory(project,selection);
    const group=section??feature;
    return functionList(group.entries,group.label,functionTrail(project,repo,feature,section),functionRoute(project,repo,feature,section),page);
}

function operationHandler(op) {
    const route=implementationRoutes[op.key];
    if(route?.[0]==='comment') return null;
    return route?.[0]==='function'?route[1]:op.handlerId;
}

function functionPage(fn) {
    const {file}=fn;
    const operations=apiCatalog.projects.get(file.project)?.operations.filter(operation=>
        operationHandler(operation)===fn.id||operation.handlerId===fn.id)??[];
    const system=systemCatalog.get(file.project)?.functionHomes.get(fn.id);
    const trail=system?systemBreadcrumb(file.project,system,'functions'):' / '+link(file.project,products[file.project]);
    return heading(fn.scope ? fn.scope+'.'+fn.name:fn.name,trail,fn.scope?fn.scope.length+1:null)+
        (operations.length?'<p>'+operations.map(op=>link(operationUrl(file.project,op),operations.length===1?'연결된 API 명세':`${op.method} ${op.endpoint}`)).join(' · ')+'</p>':'')+
        functionSpecification(fn)+
        '<h2>이 함수가 호출하는 함수</h2>'+
        (fn.calls.length?'<ul class="entries">'+fn.calls.map(([raw,,confidence,targets])=>'<li><code>'+escapeHtml(shortCallName(raw)||'호출')+'</code> <span class="badge">'+(confidence==='scope'?'소스에서 연결':confidence==='candidate'?'호출 후보':'미해결 또는 외부')+'</span><div>'+targets.map(functionLink).join(' · ')+'</div></li>').join('')+'</ul>':'<p>확인된 직접 호출이 없습니다.</p>')+
        '<h2>이 함수를 호출하는 함수</h2>'+(fn.callers.length?'<ul>'+fn.callers.map(id=>'<li>'+functionLink(id)+'</li>').join('')+'</ul>':'<p>확인된 내부 호출자가 없습니다.</p>')+
        '<details><summary>소스 근거</summary><p class="source">'+link(file.project+'/file/'+file.id,file.path)+':'+fn.line+'–'+fn.end+'</p><p class="source">SHA-256 <code>'+escapeHtml(file.hash)+'</code></p></details>';
}
function filePage(file, functions) {
    return heading(file.path,' / '+link(file.project,products[file.project]))+`<p class="meta">${escapeHtml(file.service)} · ${escapeHtml(file.language)} · 함수 ${functions.length}개</p>`+
        (file.parseWarning?'<p class="notice">이 파일의 일부 구문에 파서 복구가 적용됐습니다.</p>':'')+
        (functions.length?`<ul class="entries">${functions.map(fn=>`<li>${functionLink(fn.id)} <span class="meta">L${fn.line}–${fn.end}</span></li>`).join('')}</ul>`:'<p>이 파일은 선언 또는 데이터 소스로 분류했습니다.</p>')+`<p class="source">SHA-256 <code>${escapeHtml(file.hash)}</code></p>`;
}

function catalogDetail(detail) {
    if(!detail) return '';
    const formatted=/^\s*[{\[]/.test(detail)?formatJson(detail):null;
    return `<details><summary>상세</summary><pre${formatted!==null?' class="json-block"':''}><code>${escapeHtml(formatted??detail)}</code></pre></details>`;
}

function screenImplementation(fileId) {
    const candidates=index.functions.filter(([id])=>id.startsWith(fileId+'-'));
    if(!candidates.length) return '';
    const entries=candidates.filter(([,name,scope])=>!scope&&/^[A-Z]/.test(name));
    const preferred=(entries.length?entries:candidates).slice(0,4);
    return '<ul>'+preferred.map(([id,name])=>'<li>'+link(files.get(fileId).project+'/fn/'+id+'/implementation',name+' 구현 흐름')+'</li>').join('')+'</ul>';
}

function catalogPage(project,category,rows,page) {
    const limit=45;
    const max=Math.max(1,Math.ceil(rows.length/limit));
    page=Math.min(max,Math.max(1,page));
    const route=project+'/'+category+'/';
    return heading(categories[category],' / '+link(project,products[project]))+
        (category==='types'?typeDefinitionLinks(project):'')+
        `<p class="meta">${rows.length.toLocaleString()}개 소스 선언. ${category==='api'?'서비스 내부 라우트는 상위 마운트를 추가로 확인해야 합니다.':'파일 페이지에서 관련 함수로 이동할 수 있습니다.'}</p>`+
        (rows.length?tableHeaders(['선언','소스','계약과 참고'])+rows.slice((page-1)*limit,page*limit).map(([title,id,line,detail])=>`<tr><td><code>${escapeHtml(title)}</code></td><td>${sourceLink(id,line)}</td><td>${category==='screens'?screenImplementation(id):''}${catalogDetail(detail)}</td></tr>`).join('')+'</tbody></table></div>':'<p>별도 선언 목록은 제품의 기본설계를 확인하세요.</p>')+
        `<div class="pager">${page>1?link(route+(page-1),'이전'):''}<span>${page} / ${max}</span>${page<max?link(route+(page+1),'다음'):''}</div>`;
}

// 最新ルートの本文と選択言語のフロー図を表示する。
async function render() {
    if(!pages||!index||!contracts) return;
    const version=++currentVersion;
    // 遷移前の読み込みが後から完了しても、最新の画面だけを更新する。
    let locale=requestedLanguage();
    if(locale!=='ko') {
        try {
            await loadScript('locale-'+locale+'.js');
        } catch {
            locale='ko';
        }
    }
    if(version!==currentVersion) return;
    syncLanguageControls(locale);
    const [project='home',section,part,...rest]=getRoute();
    const technologyRoute = project==='technology'&&!section ? 'technology' :
        Object.hasOwn(products,project)&&section==='technology' ?
            [project,section,part].filter(Boolean).join('/') : null;
    nav.classList.remove('open');menu.setAttribute('aria-expanded','false');
    let html;
    let location;
    let selectedTechnologyFlow;
    let currentNote;
    try {
        if (technologyRoute || Object.hasOwn(products, project)) {
            // 技術メニューには既存の言語別バンドルが持つ見出しを使う。
            await loadScript(`technology-${locale}.js`).catch(() => {});
        }
        if(project==='search') html=searchFunctions(section??'',Number(part)||1);
        else if(!project||project==='home') html=home();
        else if (project === 'notes' && section === 'tag' && !rest.length) html = noteTagIndex(part);
        else if (project === 'notes' && !part) html = notesIndex(section);
        else if (!section && productionNotes.some(note => note.id === project)) {
            // URL は共通のまま、一覧に登録した翻訳がある場合だけ本文を切り替える。
            const note = productionNotes.find(entry => entry.id === project);
            currentNote = note;
            const articleId = note.translations?.[locale] ?? note.id;
            await loadScript(articleId + '.js');
            const back = noteTrail(project, locale);
            html = `<div class="trail">${link('home','문서 홈')} / ${back}</div>` + pages[articleId];
        }
        else if(technologyRoute) {
            const bundle = technologyPages.get(locale);
            const article = bundle?.articles[technologyRoute];
            const lesson = bundle?.navigation[project]?.flatMap(group => group.lessons)
                .find(entry => entry.id === part);
            if (rest.length === 2 && rest[0] === 'flow') {
                selectedTechnologyFlow = lesson?.flows.find(flow => flow.id === rest[1]);
            }
            if (!article || (rest.length && !selectedTechnologyFlow)) throw new Error('문서를 찾을 수 없습니다.');
            html = articleHtml(article, products[project] ? project : null);
        }
        else if(project==='scope'&&!section) html=coveragePage();
        else if(project==='scope'&&section==='api') html=contractAudit(part);
        else if(products[project]&&!section) {
            const cards=[...systemCatalog.get(project).systems.values()].map(system=>systemCard(project,system)).join('');
            html=articleHtml(pages[project].replace('</h1>',`</h1><div class="cards system-cards">${cards}</div>`),project);
        }
        else if(pages[project]&&!section) html=articleHtml(pages[project],null);
        else if(section==='system'&&products[project]) html=systemPage(project,part,rest);
        else if(pages[[project,section,part,...rest].join('/')]) html=articleHtml(pages[[project,section,part,...rest].join('/')],project);
        else if(pages[project+'/'+section]) html=articleHtml(pages[project+'/'+section],project);
        else if(section==='functions'&&products[project]) {
            location=selectFunctionGroup(project,part?[part,...rest]:[]);
            html=groupedFunctions(project,location);
        }
        else if((section==='fn'||section==='file')&&products[project]&&/^[a-f0-9]{20}(?:-[a-f0-9]{12})?$/.test(part??'')) {
            const id=part.split('-')[0];
            const file=files.get(id);
            if(!file||file.project!==project) throw new Error('소스 항목을 찾을 수 없습니다.');
            location=functionCatalog.groupsByFile.get(id);
            try{await loadScript('files/'+id+'.js');}catch(error){if(section==='fn')throw error;}
            if(section==='fn') {
                try {await loadScript('files/'+id+'-flow.js');} catch { /* Older preview packages omit operation graphs. */ }
            }
            const functions=fileContent.get(id)??[];
            const fn=functions.find(value=>value.id===part);
            if(section==='fn'&&!fn) throw new Error('함수를 찾을 수 없습니다.');
            html=section==='fn'?functionPage(fn):filePage(file,functions);
        } else if(section==='api'&&products[project]) {
            const route=part==='op'&&implementationRoutes[rest[0]];
            if(['inline','exported'].includes(route?.[0])) await loadScript('files/'+route[1]+'-routes.js');
            html=apiReference(project,part,rest);
        } else if(section==='types'&&products[project]&&rest.length===1) {
            html=typeDefinitionPage(project,part,rest[0]);
        } else if(products[project]&&categories[section]) {
            await loadScript(project+'-catalog.js');
            html=catalogPage(project,section,catalogs.get(project)[section],Number(part)||1);
        } else throw new Error('문서를 찾을 수 없습니다.');
    } catch(error) {html=heading('문서를 열 수 없습니다')+`<p>${escapeHtml(error.message)}</p>`;}
    if(version!==currentVersion) return;
    navigation(project||'home',section,part,location?.repo?location:null,rest);
    flowClicks.abort();
    flowClicks = new AbortController();
    main.innerHTML=html;

    // 本文の見出しとタグを維持し、記事の直後にだけ関連リンクを追加する。
    if (currentNote) {
        const article = main.querySelector('article');
        article?.querySelector('h1')?.insertAdjacentHTML('afterend', noteTagRow(currentNote));
        article?.insertAdjacentHTML('afterend', relatedNotesSection(currentNote));
    }

    if(section==='detail'&&!pages[`${project}/detail/${part}`]) {
        const features=Object.entries(contracts.featureDesigns[project]??{});
        for(const heading of main.querySelectorAll('h2')) {
            const children=features.filter(([,feature])=>feature.group===heading.textContent);
            if(children.length) heading.insertAdjacentHTML('afterend',`<ul>${children.map(([id,feature])=>`<li>${link(`${project}/detail/${id}`,feature.title+' 상세설계')}</li>`).join('')}</ul>`);
        }
    }
    linkFunctionReferences();
    // 既存のリンクとアンカーを確定してから表示文言を置き換える。
    const headings=[...main.querySelectorAll('h2,h3')];
    for(const [i,element] of headings.entries()) element.id=slug(element.textContent)||'section-'+i;
    designI18n.localize(nav);
    designI18n.localize(main);
    for(const details of main.querySelectorAll('details[data-deferred-diagrams]')) {
        details.addEventListener('toggle',()=>{
            if(details.open) void renderDiagramImages(details,()=>version===currentVersion);
        });
    }
    main.addEventListener('click',event=>{
        const target=event.target.closest('a[data-flow-target]');
        if(!target) return;
        event.preventDefault();
        const entry=document.getElementById(target.hash.slice(1));
        if(!entry) return;
        entry.closest('details').open=true;
        entry.scrollIntoView({block:'center'});
        entry.classList.add('selected-step');
    },{signal:flowClicks.signal});
    toc.innerHTML=headings.length?'<p>이 페이지</p>':'';
    designI18n.localize(toc);
    for(const [i,element] of headings.entries()) {
        const a=document.createElement('a');a.href='#section-'+i;a.textContent=element.textContent;
        a.addEventListener('click',event=>{event.preventDefault();element.scrollIntoView({behavior:'smooth'});});toc.append(a);
    }
    for (const a of main.querySelectorAll('a[href^="#"]')) {
        const local=headings.find(h=>'#'+h.id===a.getAttribute('href'));
        if(local) a.addEventListener('click',event=>{event.preventDefault();local.scrollIntoView({behavior:'smooth'});});
    }
    window.scrollTo(0,0);
    document.title=(main.querySelector('h1')?.textContent??designI18n.translate('문서'))+' · '+designI18n.translate('제품 설계 문서');
    await renderDiagramImages(main,()=>version===currentVersion);
    if(version!==currentVersion) return;
    document.body.dataset.rendered=String(version);
    if (selectedTechnologyFlow) {
        const flowHeading = headings.find(element => element.textContent === selectedTechnologyFlow.title);
        flowHeading?.scrollIntoView({ block: 'start' });
    }
    if(section==='detail'&&part) document.getElementById(part)?.scrollIntoView();
    if((section==='fn'&&rest[0]==='implementation')||(section==='api'&&rest[1]==='implementation')) document.getElementById('구현-상세-흐름도')?.scrollIntoView();
}

window.addEventListener('hashchange',()=>void render());
window.addEventListener('popstate',()=>{if(requestedLanguage()!==designI18n.language) void render();});
languagePicker.addEventListener('change',()=>{
    const url=new URL(window.location.href);
    if(languagePicker.value==='ko') url.searchParams.delete('lang');
    else url.searchParams.set('lang',languagePicker.value);
    history.pushState(null,'',url);
    void render();
});
menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
search.addEventListener('keydown',event=>{if(event.key==='Enter'&&search.value.trim()){location.hash='search/'+encodeURIComponent(search.value.trim())+'/1';search.blur();}});
document.addEventListener('DOMContentLoaded',()=>{
    window.mermaid?.initialize({
        startOnLoad:false,securityLevel:'strict',theme:'base',htmlLabels:false,maxTextSize:50000,
        fontFamily:'Source Sans 3, Yu Gothic UI, Malgun Gothic, sans-serif',
        flowchart:{
            htmlLabels:false,curve:'linear',wrappingWidth:216,
            nodeSpacing:35,rankSpacing:44,padding:13,diagramPadding:25,
        },
        sequence:{
            actorMargin:52,boxMargin:12,messageMargin:34,noteMargin:14,
            width:136,height:44,mirrorActors:false,wrap:true,wrapPadding:9,
            actorFontSize:16,actorFontWeight:650,messageFontSize:15,noteFontSize:14,
        },
        er:{minEntityWidth:125,minEntityHeight:42,entityPadding:12,fontSize:15},
        themeVariables:{
            background:'#fcfdfd',primaryColor:'#ffffff',primaryTextColor:'#193139',
            primaryBorderColor:'#99b5b3',secondaryColor:'#eaf6f3',tertiaryColor:'#edf4f7',
            lineColor:'#536f77',edgeLabelBackground:'#fcfdfd',fontSize:'17px',
            actorBkg:'#e4f2ef',actorBorder:'#8cb5ac',actorTextColor:'#173d37',
            actorLineColor:'#acc0c4',signalColor:'#425f69',signalTextColor:'#193139',
            labelBoxBkgColor:'#eaf3f5',labelBoxBorderColor:'#adc3c8',labelTextColor:'#234552',
            loopTextColor:'#345864',noteBkgColor:'#f2f6f7',noteBorderColor:'#b5c8cb',
            noteTextColor:'#284955',attributeBackgroundColorEven:'#f2f7f7',
            attributeBackgroundColorOdd:'#ffffff',
        },
    });
    void render();
});
