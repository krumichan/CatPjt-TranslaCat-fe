'use strict';

pages['server-cleanup'] = `
<article data-original lang="ko"><h1>서버를 한 번도 끄지 않고 7.89GB를 비운 날</h1>
<p>서버에서 예전 버전을 발견했어. 지금은 쓰지 않으니까 지워도 될까? 새 버전에 문제가 생겨서 10분 뒤에 저걸 다시 찾는 나를 상상해 봤어.</p>
<h2>1. 네 대를 더해 보니</h2>
<p>TranslaCat 서버 네 대를 정리한 날의 수치야. 작은 것부터 차례로 늘어놓으면 꽤 차이가 나.</p>
<div class="table"><table><thead><tr><th>서버 역할</th><th>확보한 공간</th></tr>
</thead><tbody><tr><td>채팅</td><td>94MB</td></tr>
<tr><td>AI</td><td>155MB</td></tr>
<tr><td>언어 학습</td><td>504MB</td></tr>
<tr><td>공통 서버</td><td>7.14GB</td></tr></tbody></table></div>
<p>기록상 합계는 약 <strong>7.89GB</strong>였어. 네 대를 똑같이 들여다볼 때보다 어디서 많이 쌓이는지 먼저 묻고 싶어진 이유야.</p>
<h2>2. 지워도 될지 헷갈리는 이미지 한 장</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">정리 후보
  ├─ 실행 중이거나 복귀에 필요함 → 보존
  ├─ 데이터가 들어 있는 볼륨 → 보존
  ├─ 쓰임이 불분명함 → 보류
  └─ 사용하지 않는 이미지 확인 → 정리</code></pre>
<p>여기에 당시 보관 대상으로 분류한 로그 중 14일이 지난 것도 정리했어. 이 기간은 그날의 기준이야. 예전 장애를 다시 살펴보려면 남겨야 할 기록도 있잖아.</p>
<h2>3. 빈칸이 늘어난 다음에 본 것</h2>
<p>서비스를 다시 시작하지 않고 상태가 유지되는 것까지 확인했어. 그런데 당시 두 곳에는 로그 용량 제한이 없었어. 시간이 지나면 다시 찰 수 있겠더라.</p>
<p>그래서 다음에 볼 메모에는 ‘얼마나 비웠나’ 옆에 <strong>‘무엇이 다시 쌓일까?’</strong>도 적어 뒀어.</p></article>
`;
