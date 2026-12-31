'use strict';

// 公開用の本文だけを登録し、参照音声や管理者用の再生先は含めない。
pages.podcast = `
<article data-original lang="ko"><h1>맥미니에서 두 목소리로 일본어 팟캐스트 만들기</h1>
<p>우리가 만든 관리자용 팟캐스트 90편은 <strong>맥미니에서 Qwen을 이용해 직접 음성을 합성한 거야.</strong></p>
<h2>1. 비용은 얼마나 드는가?</h2>
<div class="table"><table><thead><tr><th>항목</th><th>비용</th></tr></thead><tbody><tr><td>Qwen 음성 합성</td><td>무료</td></tr>
<tr><td>Fish 1·2 기존 음색 재사용</td><td>추가 API 비용 없음</td></tr>
<tr><td>대사 재녹음</td><td>무료</td></tr>
<tr><td>음성 품질 검사</td><td>무료</td></tr>
<tr><td>자동 편집</td><td>무료</td></tr>
<tr><td>맥미니 전기료</td><td>발생</td></tr>
<tr><td>서버 저장 및 전송</td><td>인프라에 따라 발생</td></tr></tbody></table></div>
<p><strong>이 방식으로 100편을 만들든 1,000편을 만들든 음성 합성 API 비용은 0원이야.</strong> 대신 맥미니의 연산 시간과 전기료가 들어가.</p>
<h2>2. Qwen에서 목소리를 어떻게 설정하는가?</h2>
<p>현재 사용하는 모델은 <code>Qwen3-TTS 0.6B Base</code>야. INT4 양자화 버전을 사용하고 있어.</p>
<p>기존 소설 서비스에서 사용하던 두 음성 샘플을 활용해. 각각 한 사람이 일본어로 짧게 말한 녹음이야.</p>
<div class="table"><table><thead><tr><th>등장인물</th><th>참조 음성</th></tr></thead><tbody><tr><td>美奈 (미나)</td><td>Fish 1</td></tr>
<tr><td>蓮 (렌)</td><td>Fish 2</td></tr></tbody></table></div>
<p>구조는 이렇게 되어 있어.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Fish 1 음성 샘플 ──→ 미나 음색 벡터
                           │
                           ▼
                       Qwen3-TTS
                           ▲
                           │
Fish 2 음성 샘플 ──→ 렌 음색 벡터
</code></pre>
<p>Qwen이 기존 음성 샘플에서 목소리의 특징을 추출하는 거야. 이걸 <strong>화자 임베딩(Speaker Embedding)</strong>이라고 해.</p>
<p>실제 코드에서는 다음 옵션을 사용하고 있어.</p>
<ul><li><code>--ref-audio</code> — 참고할 음성 파일</li>
<li><code>--xvector-only</code> — 화자의 음색 특징 추출</li>
<li><code>--save-voice</code> — 추출한 특징 저장</li>
<li><code>--load-voice</code> — 저장한 특징을 불러와 음성 합성</li></ul>
<p>목소리마다 모델을 새로 학습할 필요도 없어.</p>
<h3>음성 샘플이 길수록 더 자연스러워질까?</h3>
<p><strong>어느 정도까지는 도움이 돼.</strong> 다만 길이에 비례해서 계속 자연스러워지는 건 아니야.</p>
<p>우리가 맥미니에서 쓰는 <a href="https://github.com/gabriele-mastrapasqua/qwen3-tts/blob/main/docs/voice-cloning.md">Qwen 음성 합성 도구의 가이드</a>를 보면 <strong>30초 정도</strong>를 추천해.</p>
<div class="table"><table><thead><tr><th>샘플 길이</th><th>기대 효과</th></tr></thead><tbody><tr><td>2~3초</td><td>기본적인 음색 재현</td></tr>
<tr><td>5~10초</td><td>목소리 특징을 좀 더 안정적으로 재현</td></tr>
<tr><td>15~20초</td><td>다양한 발음과 음역대 반영</td></tr>
<tr><td><strong>30초</strong></td><td><strong>품질과 처리 시간의 균형이 좋은 권장 길이</strong></td></tr>
<tr><td>45초 이상</td><td>추가 개선 효과가 점차 감소</td></tr></tbody></table></div>
<p>우리의 기존 Fish 1·2 샘플은 이전 확인 기록상 각각 2초대였어. 원본 파일은 이번에 다시 찾지 못해서 정확한 길이를 재측정하지는 못했어.</p>
<p>지금 사용하는 <code>--xvector-only</code> 방식은 주로 음색을 추출하기 때문에 감정이나 말투까지 그대로 재현하지는 않아.</p>
<p><strong>내 추천은 Fish 1·2 각각 30초 정도의 깨끗하고 자연스러운 일본어 샘플을 준비해서 기존 음성과 비교해 보는 거야.</strong> 같은 대사를 두 버전으로 들어보면 차이를 알기 쉬울 거야.</p>
<h2>3. 두 사람이 어떻게 대화하는가?</h2>
<p>예를 들어 이런 대본을 준비했다고 해보자.</p>
<blockquote><p><strong>미나</strong>　ねえ、昨日何してた？</p>
<p><strong>렌</strong>　え？ 昨日？ ずっと寝てたよ。</p>
<p><strong>미나</strong>　えっ、また？</p>
<p><strong>렌</strong>　だって、疲れてたんだもん。</p></blockquote>
<p>실제로는 다음 순서로 제작해.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">① 일본어 대본 작성
        ↓
② 미나 목소리 불러오기
   1번, 3번 대사 녹음
        ↓
③ 렌 목소리 불러오기
   2번, 4번 대사 녹음
        ↓
④ 음성 품질 검사 및 후보 선정
        ↓
⑤ 대본 순서대로 재배치
        ↓
⑥ 대화 간격과 음량 조절
        ↓
⑦ 팟캐스트 및 자막 완성
</code></pre>
<p>한 모델에 목소리를 번갈아 적용하고, 마지막에 편집해서 대화처럼 만드는 구조야.</p>
<h2>4. 자연스러운 대화는 어떻게 만드는가?</h2>
<p>우리가 처음 만들었을 때 각자 대본을 읽는 느낌이 강하다고 했었잖아?</p>
<p>그때 개선했던 부분이 여기에 들어가 있어.</p>
<ul><li>일본어 원문과 발음용 원고로 각각 녹음</li>
<li>Whisper로 녹음을 다시 글자로 바꿔 대본과 대조</li>
<li>UTMOS로 음성 품질 평가</li>
<li>더 좋은 녹음 후보 선택</li>
<li>품질이 부족한 대사는 재녹음</li>
<li>문맥에 따라 대화 간격 조절</li></ul>
<p>실제 편집 코드에 설정된 기본 간격은 이래.</p>
<div class="table"><table><thead><tr><th>상황</th><th>대화 간격</th></tr></thead><tbody><tr><td>빠른 맞장구, 놀라는 반응</td><td>0.03초</td></tr>
<tr><td>질문 후 대답</td><td>0.095초</td></tr>
<tr><td>일반적인 대화</td><td>0.135초</td></tr>
<tr><td>별도로 연출한 침묵</td><td>최대 0.72초</td></tr></tbody></table></div>
<p>이런 작은 차이들이 모여서 자연스럽게 들리는 거야.</p>
<h2>5. 그러면 목소리를 더 늘릴 수도 있나?</h2>
<p><strong>당연히 가능해.</strong></p>
<p>사용 권한이 있는 음성 샘플을 준비하고, 제작 도구에 새 화자를 등록하면 돼.</p>
<ul><li>남녀 2인 팟캐스트</li>
<li>친구 3명이 대화하는 방송</li>
<li>진행자와 매회 다른 게스트</li>
<li>일본어 회사 면접</li>
<li>일본어 드라마</li>
<li>뉴스 앵커와 현장 기자</li>
<li>남녀 성우가 등장하는 오디오북</li></ul>
<p>전부 같은 Qwen 모델로 구현할 수 있어. 화자 수가 늘어도 별도의 음성 API 사용료는 발생하지 않아.</p>
<p>개인적으로는 이 구조를 나중에 <strong>트랜슬라캣 공용 음성 제작 서비스</strong>로 분리하는 것도 좋다고 생각해.</p>
<p>소설, 듣기, 언어 학습에서 각각 음성 합성 기능을 만들 필요 없이 하나의 공용 서비스에서 목소리를 관리하고 제작 요청을 처리할 수 있거든.</p>
<p>이미 우리가 그 기반을 상당 부분 만들어 놓은 셈이야.</p></article>
`;
