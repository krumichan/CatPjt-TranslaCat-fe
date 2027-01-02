'use strict';

pages['deployment-strategy'] = `
<article data-original lang="ko"><h1>TranslaCat의 배포 전략을 다시 잡다</h1>
<p>솔직히 말하면, <strong>지금까지 내가 TranslaCat의 운영 규모에 비해 지나치게 높은 수준의 무중단 배포를 추구했어.</strong></p>
<p>수많은 사용자가 24시간 이용하는 상용 서비스에 가까운 기준을 적용하고 있었거든.</p>
<h2>1. 배포 전략을 다시 잡자</h2>
<p>앞으로는 아래 기준으로 배포 전략을 바꿔 가려고 해.</p>
<div class="table"><table><thead><tr><th>항목</th><th>기존 접근</th><th>변경할 방향</th></tr></thead><tbody><tr><td>서비스 중단</td><td>중단 자체를 방지</td><td>짧은 중단 허용</td></tr>
<tr><td>장애 발생</td><td>최대한 사전에 방지</td><td>빠르게 발견하고 복구</td></tr>
<tr><td>배포 방식</td><td>전체 Blue-Green</td><td>서비스별 적합한 방식</td></tr>
<tr><td>운영 검증</td><td>모든 경로 검증</td><td>핵심 기능 우선 검증</td></tr>
<tr><td>인프라</td><td>동시 기동 환경 확보</td><td>기존 서버 최대한 활용</td></tr>
<tr><td>복구</td><td>철저한 사전 증명</td><td>직전 정상 버전 보존 및 원복</td></tr>
<tr><td>추가 비용</td><td>필요시 검토</td><td>가급적 발생시키지 않음</td></tr></tbody></table></div>
<p>목표는 <strong>장애를 발견한 뒤 5분 이내에 복구하는 것</strong>이야. 실제 달성 가능 여부는 측정해 봐야 해.</p>
<h2>2. 지금 진행 중인 작업도 상당히 줄일 수 있어</h2>
<h3>Core</h3>
<p>지금까지 준비한 Blue-Green 환경은 그대로 활용할 생각이야.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">           Vercel FE
               │
            Gateway
               │
       ┌───────┴───────┐
       ▼               ▼
   기존 Core        신규 Core
     Blue             Green
       │               │
       └──── 전환 ──────┘
       ◀──── 오류 시 복귀
</code></pre>
<p>이미 신규 Core도 기동해 두었으니까 이걸 버릴 필요는 없어.</p>
<p>대신 다음 작업들은 생략하거나 후순위로 돌릴 수 있어.</p>
<ul><li>Vercel 유료 네트워크 구축</li>
<li>별도 VPN 구축</li>
<li>임시 인증 웹 구축</li>
<li>특정 시험 계정만 신규 서버로 분기하는 기능</li>
<li>모든 사용자 세션의 완벽한 무중단 인계</li></ul>
<p>평소처럼 신규 서버로 전환한 뒤 로그인과 주요 기능을 확인하고, 문제가 발생하면 기존 서버로 복귀하는 방식이면 충분해 보여.</p>
<h3>공용 AI</h3>
<p>여기가 가장 크게 단순화할 수 있는 부분이야.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">       기존 AI 운영
            │
       신규 이미지 준비
            │
       진행 중 작업 완료
            │
       기존 AI 정지
            │
       신규 AI 기동
            │
         정상 확인
         ┌──┴──┐
       성공    실패
        │       │
      완료    기존 AI 재기동
</code></pre>
<p>이렇게 하면 다음 문제들을 대부분 피할 수 있어.</p>
<ul><li>두 AI를 동시에 실행하기 위한 메모리 부족</li>
<li>도쿄 서버로 임시 AI 이전</li>
<li>운영 API Key의 서버 간 이동</li>
<li>두 AI 사이의 실시간 트래픽 분배</li></ul>
<p>기존 AI에도 이런 <a href="https://github.com/krumichan/CatPjt-TranslaCat-ai/blob/f9b065ee1916444648e72e3b7398f4e97edc3f5e/scripts/deploy-release.sh">배포 및 장애 복귀 기능</a>이 이미 구현되어 있어. 이걸 활용하는 게 더 합리적이야.</p>
<p>다만 교체하는 동안 AI 기능이 잠시 중단될 수 있어.</p>
<h3>Content</h3>
<p>Content는 신규 서비스니까 더 간단해.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">   Core 전환 확인
         ↓
   공용 AI 전환 확인
         ↓
   Content 비공개 배포
         ↓
   실제 번역 및 연동 검증
         ↓
   사용자 공개 보류
</code></pre>
<h2>3. 그래도 반드시 지킬 것</h2>
<p>사용자가 두 명이어도 다음 네 가지는 꼭 지키려고 해.</p>
<ul><li><strong>데이터 보호</strong> — 기존 데이터 유실 방지</li>
<li><strong>중복 실행 방지</strong> — 예약 작업과 AI 중복 과금 방지</li>
<li><strong>복구 가능성</strong> — 직전 정상 버전과 필요한 설정 보존</li>
<li><strong>보안</strong> — 인증정보 및 개인정보 보호</li></ul>
<p>잠깐 번역이 안 되는 건 괜찮지만, 저장한 데이터가 사라지거나 AI 비용이 중복 청구되는 건 다른 문제니까.</p>
<h2>4. 앞으로 내가 가져갈 방향</h2>
<p>아키텍처 자체를 바꿀 필요는 없어. 앞으로 서비스별로 이렇게 전환할 계획이야.</p>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">TranslaCat

  아키텍처
    ├─ MSA
    ├─ SOA
    └─ Modular Monolith

  배포 전략
    ├─ Core       → Blue-Green 활용
    ├─ AI         → 순차 교체 + 장애 시 복귀
    ├─ Content    → 독립 배포
    └─ 기타 서비스 → 규모와 자원에 따라 선택

  운영 원칙
    ├─ 추가 비용 최소화
    ├─ 짧은 장애 허용
    ├─ 신속한 복구
    └─ 데이터 무결성 유지
</code></pre>
<p><strong>구조적으로 확장 가능한 서비스를 만들되, 운영은 현재 규모에 맞게 단순하게 가져가는 거야.</strong></p>
<p>나중에 실제 사용자가 늘어나면 그때 무중단 배포 수준을 높여도 돼. 지금까지 개발한 관련 기능도 그때 재활용할 수 있고.</p></article>
`;
