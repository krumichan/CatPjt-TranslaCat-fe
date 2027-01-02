'use strict';

pages['jar-order'] = `
<article data-original lang="ko"><h1>2,355개 항목이 똑같은데 왜 파일 지문은 달랐을까?</h1>
<p>파일 두 개를 비교했더니 지문이 달랐어. 어디가 바뀌었나 열어 봤더니 <strong>2,355개 항목이 전부 일치</strong>했지. 잠깐, 이 두 문장이 동시에 맞을 수 있어?</p>
<h2>1. 책 한 권을 낱장으로 펼쳐 봤어</h2>
<p>TranslaCat의 공식 Core JAR와 같은 JDK로 다시 만든 JAR를 비교한 날이야. JAR는 여러 파일을 한데 담는 ZIP 형식을 써.</p>
<div class="table"><table><thead><tr><th>비교한 것</th><th>결과</th></tr>
</thead><tbody><tr><td>묶음 전체의 지문</td><td>다름</td></tr>
<tr><td>항목 이름과 내용</td><td>2,355개 일치</td></tr>
<tr><td>압축된 데이터와 파일 모드</td><td>일치</td></tr>
<tr><td>들어 있는 의존성 JAR</td><td>209개 일치</td></tr></tbody></table></div>
<p>책으로 치면 낱장에 인쇄된 글씨가 같은 데까지 확인한 셈이야. 이제 제본 순서를 보자.</p>
<h2>2. 두 장으로 만든 작은 예</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">같은 낱장 A, B
  ├─ 묶음 1 → A → B → 목록
  └─ 묶음 2 → B → A → 목록
       ↓
  처음부터 읽으면 순서가 달라</code></pre>
<p>실제 두 묶음에도 항목 순서와 기록 시각 등에 차이가 있었어. 항목 이름으로 찾아서 읽는 것과 첫 바이트부터 쭉 읽는 건 질문이 달라.</p>
<h2>3. 그럼 같은 걸로 봐도 돼?</h2>
<p>나는 두 결과를 그대로 남겼어. <strong>묶음은 달랐고 비교한 내부 항목은 일치했어.</strong> 별도로 기동 조건 검사 8개와 재빌드본의 회귀 검사 8개도 통과했지.</p>
<p>그보다 앞선 빌드 한 건은 세부 기록이 부족해서 여기까지 비교할 수 없었어. 다음에 남길 기록이 하나 더 늘었네.</p></article>
`;
