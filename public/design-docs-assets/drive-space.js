'use strict';

pages['drive-space'] = `
<article data-original lang="ko"><h1>파일을 다시 채웠는데 개발 드라이브에 200GB가 더 남았다</h1>
<p>백업을 다 돌려놨는데 빈 공간이 200GB나 늘었어. 기쁘기 전에 좀 무서웠어. <strong>혹시 폴더 하나를 통째로 빼먹었나?</strong></p>
<h2>1. 같은 드라이브의 전후 사진</h2>
<p>TranslaCat과 다른 작업 자료가 섞인 개발용 드라이브였어. 백업을 따로 확보하고 파일 시스템을 바꾼 뒤의 기록이야.</p>
<div class="table"><table><thead><tr><th>항목</th><th>이전</th><th>복원 뒤</th></tr>
</thead><tbody><tr><td>파일 시스템</td><td>exFAT</td><td>NTFS</td></tr>
<tr><td>할당 단위</td><td>256KB</td><td>4KB</td></tr>
<tr><td>여유 공간</td><td>217.59GB</td><td>417.59GB</td></tr></tbody></table></div>
<p>할당 단위가 뭐냐고? 파일을 담을 때 한 번에 내어 주는 자리의 크기야. 소스 폴더를 열어 보면 작은 파일이 참 많잖아.</p>
<h2>2. 5KB짜리 파일을 담아 보자</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">예시 파일 5KB
  ├─ 256KB씩 → 1칸 → 256KB
  └─   4KB씩 → 2칸 →   8KB</code></pre>
<p>일반 파일을 온전한 칸 단위로만 저장한다고 가정한 예야. 같은 내용인데 빈칸 차이가 크지? 실제 파일 크기 분포도 다르고 저장 방식도 달라서 200GB 전부를 이 계산으로 설명할 수는 없어.</p>
<h2>3. 마지막에 더 반가웠던 숫자</h2>
<p>복원한 <strong>865,920개 항목</strong>을 최종 백업 목록과 대조했어. 경로와 크기, 수정 시각이 다른 항목은 0개였어. 모든 파일을 바이트마다 다시 읽은 검사는 아니야.</p>
<p>여유 공간 숫자를 보고 처음엔 덜컥했는데, 그 0을 보고서야 좀 마음이 놓이더라.</p></article>
`;
