'use strict';

pages['architecture-guide'] = `
<article data-original lang="ko"><h1>TranslaCat 아키텍처 가이드</h1>
<p><strong>업무별로 따로 배포하고, 관련 기능은 서비스 안에서 나누고, 공통 기술은 함께 쓴다.</strong></p>
<blockquote><p>신규 Content부터 적용한다. 번역·메일·영상은 한 서비스에 두고 음성 인식은 언어 학습과 공유한다. 다른 서비스의 내부 구성과 모바일 연결은 확장 예시다.</p></blockquote>
<h2>1. 최종 추천 구조</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                           TranslaCat
                                │
              ┌─────────────────┴─────────────────┐
              │                                   │
           Web FE                              Mobile
              │                                   │
              └─────────────────┬─────────────────┘
                                ▼
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
              01   업무 서비스     MSA / Miniservices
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
                          서비스 간 API
                                ▼
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                 02   공용 기술     SOA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

 ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐
 │   AI    │  │   TTS   │  │   STT   │  │   OCR   │  │ Alerts  │
 └─────────┘  └─────────┘  └─────────┘  └─────────┘  └─────────┘
</code></pre>
<h3>그림에서 볼 것 세 가지</h3>
<ul><li><strong>큰 상자 하나가 독립 배포 단위다.</strong> Content를 배포할 때 언어 학습까지 다시 배포할 필요가 없다.</li>
<li><strong>상자 안의 칸은 모듈이다.</strong> 메일과 영상이 같은 요약 기능을 쓰면 Content 안에서 함수를 호출한다.</li>
<li><strong>아래쪽은 여러 서비스가 함께 쓰는 기능이다.</strong> STT와 TTS를 각각 별도 서버로 만들 필요는 없다. 공용 AI가 음성 인식(STT)과 음성 합성(TTS)을 제공할 수 있다. 문자 인식(OCR)과 알림도 같은 방식으로 공유할 수 있다.</li></ul>
<h2>2. Content 하나를 확대하면</h2>
<blockquote><p>일본어 메일을 읽고 답장을 쓸 때, 번역·요약·초안은 모두 같은 글을 다루는 일이다.</p></blockquote>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                       Web FE
                         │
                         ▼
┌─────────────────────────────────────────────────┐
│              Content  ·  FastAPI                │
│                                                 │
│  ┌───────────────────────────────────────────┐  │
│  │              Request / Usage              │  │────▶ Core
│  └─────────────────────┬─────────────────────┘  │      세션 확인
│                        │                        │
│         ┌──────────────┼──────────────┐         │
│         ▼              ▼              ▼         │
│    ┌─────────┐    ┌─────────┐    ┌─────────┐    │
│    │  Text   │    │  Email  │    │  Video  │    │
│    └────┬────┘    └────┬────┘    └────┬────┘    │
│         └──────────────┼──────────────┘         │
│                        ▼                        │
│  ┌───────────────────────────────────────────┐  │
│  │      Translate  /  Summary  /  Reply      │  │────▶ 공용 AI
│  └───────────────────────────────────────────┘  │      모델 실행
│                                                 │
└─────────────────────────────────────────────────┘
                 하나의 배포 단위
</code></pre>
<ul><li><strong>1차 · 붙여넣기 번역</strong><br>
한국어·일본어·영어 사이의 여섯 방향을 지원한다. 본문 속 링크는 열지 않고 원문 그대로 돌려준다.</li>
<li><strong>2차 · 메일과 표현 활용</strong><br>
사용자가 고른 요약이나 답장 초안을 만든다. 메일 발송은 사용자가 한다.</li>
<li><strong>3차 검토 · 영상</strong><br>
접근이 허용된 자막부터 읽는다. 요점마다 원래 영상의 시각을 연결한다.</li></ul>
<h3>실제 요청은 어디로 갈까?</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">사용자가 번역 실행
  │
  └─▶ Web FE ──▶ Content
                   ├─ 1. Core에 세션 확인
                   ├─ 2. 문단 분할 → 중복 검사 → 비용 예약
                   ├─ 3. 세션 재확인 후 공용 AI에 번역 요청
                   └─ 4. 결과 검증 → 순서·링크 복원 → 정산
                           │
                           ▼
                    원문과 번역을 나란히 표시
                           │
                     사용자가 표현 선택
                           │
                           └─▶ Web FE ──▶ Wordbook
</code></pre>
<p><strong>단어장 저장이 실패하면?</strong> 번역 결과는 그대로 둔다. 선택한 표현의 저장만 다시 시도한다.</p>
<h2>3. 모듈러 모놀리스는 어디에 들어갈까?</h2>
<p>서비스 <strong>한 개의 내부</strong>에 들어간다. 언어 학습을 예로 들면 아래처럼 묶을 수 있다.</p>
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
           하나의 배포 단위
</code></pre>
<ul><li><strong>쓰기 채점 기준을 바꿀 때</strong><br>
채점 모듈을 수정하고 언어 학습 서비스 하나를 배포한다.</li>
<li><strong>학습 계획에서 채점 결과가 필요할 때</strong><br>
채점 모듈이 공개한 함수를 호출한다. 채점 테이블을 직접 읽지 않는다.</li></ul>
<h2>4. 다섯 가지 구조는 각각 무엇을 결정할까?</h2>
<h3>모놀리스 · 한 프로그램으로 배포한다</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────────────────────────────────┐
│    Core     Content     Wordbook        │
└─────────────────────────────────────────┘
              한 번에 배포
</code></pre>
<ul><li>번역을 수정해도 계정과 단어장이 포함된 프로그램 전체를 배포한다.</li></ul>
<h3>모듈러 모놀리스 · 한 프로그램 안에 경계를 둔다</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌─────────────── Content ─────────────────┐
│ [ Email ] ──▶ [ Summary ] ◀── [ Video ] │
└─────────────────────────────────────────┘
              한 번에 배포
</code></pre>
<ul><li>메일과 영상은 같은 요약 모듈을 호출한다. 요약 방식은 그 모듈 안에서 바꾼다.</li></ul>
<h3>MSA · 업무별로 독립 배포한다</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">┌──────────┐     ┌───────────┐     ┌───────────┐
│   Core   │     │  Content  │     │ Wordbook  │
└────┬─────┘     └─────┬─────┘     └─────┬─────┘
     ▼                 ▼                 ▼
  Core DB          Content DB        Wordbook DB
</code></pre>
<ul><li>서비스마다 자기 데이터를 관리한다. Content에서 장애가 나면 Content만 이전 버전으로 되돌릴 수 있다.</li></ul>
<h3>미니서비스 · 관련 기능을 어디까지 묶을지 정한다</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">     번역        요약       답장 초안
       └──────────┼──────────┘
                  ▼
              Content
</code></pre>
<ul><li>같은 원문과 사용량 정책을 공유하는 기능을 한 업무 서비스로 묶는다. 크기를 정하는 고정된 숫자는 없다.</li></ul>
<h3>SOA · 공통 기능을 약속된 방식으로 함께 쓴다</h3>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">Language Learning ──┐
Content ────────────┼──▶ 공용 AI API ──▶ 모델 실행
Novel ──────────────┘
</code></pre>
<ul><li>공용 AI가 모델을 실행한다. 학습 답안의 채점 기준은 언어 학습이, 번역 결과의 채택 기준은 Content가 정한다.</li></ul>
<blockquote><p><strong>함께 적용하는 법</strong><br>
MSA로 업무별 배포 경계를 정하고, 미니서비스 관점으로 기능을 묶는다.<br>
각 서비스 내부는 모듈러 모놀리스로 구성하고, 공용 기술은 SOA 원칙에 따라 API로 공유한다.</p></blockquote>
<h2>5. 영상이 커지면 STT도 따로 만들어야 할까?</h2>
<p><strong>공용 음성 인식(STT)을 먼저 쓴다.</strong> 대화 중인 사람이 긴 영상 처리를 기다리지 않도록 실행 자원을 나눈다.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">영상 링크
  │
  ├─ 이용 가능한 자막이 있다 ─────▶ 자막으로 요약·구간 번역
  │
  └─ 자막이 부족하다
       ├─ 음성 처리 권한 없음 ────▶ 중단 후 자막 입력 안내
       └─ 음성 처리 권한 있음 ────▶ 공용 STT 사용 검토
</code></pre>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">                 공용 AI의 음성 인식
             ┌──────────────────────────┐
음성 대화 ──▶│  Real-time queue + pool  │──▶ 즉시 응답
언어 학습 ──▶│                          │
             ├──────────────────────────┤
영상 분석 ──▶│  Batch queue + pool      │──▶ 구간별 자막
             └──────────────────────────┘
</code></pre>
<ol><li><strong>먼저 분리할 것</strong> — 연결, 실행 슬롯, 연산 자원과 재시도 한도를 실시간용과 영상용으로 나눈다.</li>
<li><strong>확인할 것</strong> — 영상을 함께 처리할 때 대화 응답 시간과 요청 거절률이 얼마나 달라지는지 잰다.</li>
<li><strong>독립 서비스로 나눌 시점</strong> — 영상 작업을 제한하고 자원을 분리해도 대화 품질이 떨어지거나, 별도 배포와 장애 복구가 필요해질 때 검토한다.</li></ol>
<hr>
<h2>6. 지금 적용하는 범위</h2>
<div class="table"><table><thead><tr><th>단계</th><th>책임</th><th>연결된 작업</th></tr></thead><tbody><tr><td>설계 확정</td><td>언어·한도·보존 정책과 API</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/67">Docs #67</a></td></tr>
<tr><td>서버 구현 중</td><td>Content의 번역 처리와 Core 세션 확인</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-be/issues/106">BE #106</a></td></tr>
<tr><td>연동 준비</td><td>공용 AI 실행과 웹 번역 화면</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-ai/issues/35">AI #35</a> · <a href="https://github.com/krumichan/CatPjt-TranslaCat-fe/issues/135">FE #135</a></td></tr>
<tr><td>공개 전 검증</td><td>응답 시간, 비용, 장애 복구, 데이터 삭제</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/68">Docs #68</a></td></tr>
<tr><td>2차 연동</td><td>선택한 표현 저장과 복습</td><td><a href="https://github.com/krumichan/CatPjt-TranslaCat-wordbook/issues/5">Wordbook #5</a></td></tr></tbody></table></div>
<p><strong>1차 번역 기준</strong></p>
<ul><li><strong>한 요청</strong> — 최대 5,000자 · 128구간 · 8묶음 · 서버 처리 기한 30초</li>
<li><strong>한 사용자</strong> — 동시 1건 · 최근 60초 10건 · UTC 하루 100건 또는 5만 자 중 먼저 도달하는 한도</li>
<li><strong>응답 유실</strong> — 자동 재호출 없이 기존 실행 ID로 처리 여부 확인</li>
<li><strong>보존</strong> — 기본 번역 본문은 저장하지 않는다. 2차에서 직접 저장한 이력은 30일, 단어장 항목은 삭제 또는 탈퇴할 때까지 보관한다.</li></ul>
<p><a href="https://github.com/krumichan/CatPjt-TranslaCat-content">Content 저장소</a> · <a href="https://github.com/users/krumichan/projects/21">개발 보드</a> · <a href="https://github.com/krumichan/CatPjt-TranslaCat-docs/issues/66">전체 계획</a></p></article>
`;
