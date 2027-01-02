'use strict';

pages['android-paths'] = `
<article data-original lang="ko"><h1>안드로이드 앱을 빌드하려고 폴더 주소부터 줄였다</h1>
<p>앱 버튼 하나도 안 고쳤는데 빌드가 달라질 수 있을까? Windows에서 TranslaCat 앱을 만들다가 폴더 이름을 한참 들여다봤어.</p>
<h2>1. 같은 곳으로 가는 두 주소</h2>
<p>작업 폴더에 임시 드라이브 문자를 붙이면 주소가 확 짧아져. 문제는 React Native가 미리 써 둔 주소였어.</p>
<div class="table"><table><thead><tr><th>확인한 곳</th><th>들여다본 이유</th></tr>
</thead><tbody><tr><td>작업 시작 폴더</td><td>짧은 주소로 출발하나?</td></tr>
<tr><td>Gradle 설정</td><td>하위 프로젝트도 같은 길로 가나?</td></tr>
<tr><td>자동 연결 목록</td><td>생성된 파일에 긴 주소가 남았나?</td></tr></tbody></table></div>
<p>친구한테 지름길을 알려 줘도 이미 출력한 약도는 바뀌지 않잖아. 생성된 설정도 그랬어.</p>
<h2>2. 경로를 맞춘 순서</h2>
<pre style="white-space:pre;overflow-x:auto"><code class="language-text">작업 폴더에 짧은 별칭 붙이기
  ↓ Expo로 프로젝트 생성
  ↓ Gradle과 자동 연결 경로 통일
  ↓ CMake에 경로 길이 기준 전달
  ↓ ARM64 APK 빌드</code></pre>
<p>CMake에는 오브젝트 파일의 경로 길이 기준을 <strong>160</strong>으로 지정했어. 원래 소스 경로 뒤에 도구가 폴더와 이름을 더 붙이거든.</p>
<h2>3. 성공한 조합을 적어 두는 이유</h2>
<p>이 조합으로 제스처와 애니메이션 모듈을 빌드하고 서명 전 APK까지 만들었어. 어느 한 설정만으로 됐는지는 분리해서 시험하지 않았어.</p>
<p>다음번 나한테는 ‘주소를 줄여’보다 <strong>‘생성된 약도 두 장도 확인해’</strong>가 훨씬 쓸모 있겠지?</p></article>
`;
