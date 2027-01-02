'use strict';

pages['project-cleanup'] = `
<article data-original lang="ko"><h1>폴더를 싹 정리했는데 왜 여유 공간은 그대로일까?</h1>
<p>소스 옆에 실험 결과가 있고, 그 옆에 다음 작업을 위한 메모가 있어. 며칠만 지나면 나도 헷갈려. <strong>이 파일을 지우면 앱이 안 뜨나?</strong></p>
<h2>1. 누가 다시 열어 볼까?</h2>
<p>한번은 파일 이름 대신 다음에 열어 볼 사람을 기준으로 나눠 봤어.</p>
<div class="table"><table><thead><tr><th>자료</th><th>옮긴 곳</th><th>다음에 필요한 순간</th></tr>
</thead><tbody><tr><td>문서 57개와 JSON 9개</td><td>문서 저장소</td><td>기능을 설명할 때</td></tr>
<tr><td>작업 지침 5개</td><td>공통 작업 폴더</td><td>다른 작업을 시작할 때</td></tr>
<tr><td>과거 검증 자료 약 2GB</td><td>보관 폴더</td><td>예전 결과와 비교할 때</td></tr></tbody></table></div>
<p>마지막 줄이 핵심이야. 같은 드라이브 안에서 서랍만 바꿨으니 2GB는 그대로였어.</p>
<h2>2. 이사하고 나서 생긴 일</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">파일 이동
  ↓ 옛 경로를 쓰는 검사 찾기
  ↓ 검사 스크립트 경로 수정
  ├─ Python 테스트 17개
  ├─ PowerShell 구문 검사
  └─ 채팅 서비스 빌드</code></pre>
<p>나는 새 주소를 아는데 검사 도구는 옛집으로 찾아가더라. 경로를 고치고 세 가지 검사를 통과한 뒤에야 정리를 끝냈어.</p>
<h2>3. 그래도 얻은 게 있어</h2>
<p>이제 문서를 찾으려고 예전 실행 결과를 하나씩 열어 볼 필요가 없어. 다음에 폴더 정리를 시작할 때는 먼저 묻기로 했어. 오늘 부족한 게 <strong>저장 공간일까, 찾을 시간일까?</strong></p></article>
`;
