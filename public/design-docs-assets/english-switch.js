'use strict';

pages['english-switch'] = `
<article data-original lang="ko"><h1>영어 버튼 하나 더 넣는데 왜 저장소 네 곳을 열었을까?</h1>
<p>메뉴에 한국어, 日本語, English를 나란히 놓으면 영어 지원이 끝날 것 같았어. 그런데 영어로 바꾸고 들어간 연습 문제에서 설명이 계속 한국어라면 어떨까?</p>
<h2>1. 한 번 누르고 네 곳을 살펴봤어</h2>
<p>TranslaCat에 영어를 추가한 당시 변경은 네 저장소에 걸쳐 있었어. 각자에게 던질 질문으로 풀어 볼게.</p>
<div class="table"><table><thead><tr><th>영역</th><th>살펴볼 질문</th></tr>
</thead><tbody><tr><td>웹</td><td>화면에 어떤 문구가 보이나?</td></tr>
<tr><td>공통 서버</td><td>어떤 언어를 선택했는지 기억하나?</td></tr>
<tr><td>언어 학습</td><td>학습할 언어와 설명 언어를 구분하나?</td></tr>
<tr><td>AI</td><td>어떤 언어로 답해 달라고 하나?</td></tr></tbody></table></div>
<p>가령 영어로 일본어를 배우는 중이라면 ‘猫’는 그대로 두고 그 뜻을 영어로 알려 줬으면 하잖아.</p>
<h2>2. 내가 머릿속으로 해 본 수업</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">화면 언어 → English
  ↓ 학습 언어 → 日本語
  ↓ 오늘의 단어 → 猫
  ├─ 읽기 → ねこ
  └─ 영어 뜻 → cat</code></pre>
<p>설명하려고 만든 예야. 전부 영어로 바꿨더니 정작 공부할 일본어까지 사라지면 곤란하겠지?</p>
<h2>3. 새 언어를 넣던 날, 옛 데이터도 셌어</h2>
<p>한국어·일본어·영어 기준 정보를 등록하면서 기존 데이터 <strong>30건</strong>의 변경 전후 지문을 대조했어. 모두 같았어. 이 비교가 영어 문장의 자연스러움까지 알려 주진 않아.</p>
<p>그래서 버튼을 볼 때마다 떠올리는 질문이 두 개야. 다시 열어도 내 선택이 남아 있을까? 그리고 <strong>‘猫’는 아직 거기 있을까?</strong></p></article>
`;
