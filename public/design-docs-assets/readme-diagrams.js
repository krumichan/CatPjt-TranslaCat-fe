'use strict';

pages['readme-diagrams'] = `
<article data-original lang="ko"><h1>저장소 13곳에 왜 그림을 두 장씩 넣었을까?</h1>
<p>나는 README에서 화살표를 보면 가끔 멈칫해. 둘이 연결돼 있다는 걸까, 왼쪽 일이 끝나야 오른쪽으로 간다는 걸까?</p>
<h2>1. 화살표 하나에 질문 두 개</h2>
<p>웹과 서버의 큰 그림을 먼저 손본 뒤, 나머지 저장소 13곳에는 아예 두 장씩 그렸어. 그렇게 만든 SVG가 <strong>26장</strong>이야.</p>
<div class="table"><table><thead><tr><th>그림</th><th>첫 질문</th><th>그림을 읽는 법</th></tr>
</thead><tbody><tr><td>내부 구성도</td><td>어디를 고치지?</td><td>담당 모듈과 연결을 찾기</td></tr>
<tr><td>처리 순서도</td><td>어디서 멈췄지?</td><td>요청부터 결과까지 따라가기</td></tr></tbody></table></div>
<p>두 그림에 같은 이름이 여러 번 나와도 괜찮아. 첫 장에서 찾은 친구가 두 번째 장에서 언제 등장하는지 보이거든.</p>
<h2>2. 단어 저장 버튼으로 그려 보면</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">구성 예시
  읽기 화면 ─ 단어장 ─ 저장소

순서 예시
  저장 누르기 → 단어 확인
    ├─ 이미 있음 → 기존 항목 표시
    └─ 처음 봄 → 저장 후 표시</code></pre>
<p>설명용으로 줄여 그린 예야. 위 그림만 보면 이미 아는 단어를 눌렀을 때 무슨 일이 생길지 모르겠지? 아래 그림에서는 갈림길이 보여.</p>
<h2>3. 그림 밖에도 길이 있더라</h2>
<p>다음엔 코드를 직접 열어 보고 싶을 거야. 그래서 README의 상대 링크 <strong>218개</strong>도 확인했어. 나한테 좋은 그림은 다 보고 나서 다음에 열 파일을 고를 수 있는 그림이야.</p></article>
`;
