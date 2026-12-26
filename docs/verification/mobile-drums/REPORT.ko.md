# 모바일 드럼 5패드와 기본 곡 완주 검증


## PR #2 보완·첫 성능 묶음 — 최신 기준

최종 제품 SHA: `9d0143bd20be076018137e259a990fd55c19076c`. 기존 `80d106e`와 원문은 보존한다. 아래의 과거 655437/655489는 이전 제품 수치이며 현재 최종 값이 아니다. 현재 수치는 [동일 불변 production build의 전체 파일·크기·SHA-256](stage-one/revision/build-manifest.json), [자동 집계 summary](stage-one/revision/summary.json)가 원본이다. `stage-one/summary.json`의 authoritativeRevision도 같은 데이터를 가리킨다. 이 제품 뒤의 문서/근거 커밋은 제품 코드 변경과 구분한다.

변경 묶음은 `349865d`의 화면/복습/P2, `03dd674`의 선택 시 모듈 로딩과 드럼 시계/렌더 분리, `742b408`·`201e16e`의 헤더 도움말/모바일 피아노 폭 보완, `9d0143b`의 오류/복구 상태를 로비 앞에 배치한 HTML 변경이다. PR은 초안이며 독립 최종 delta 검토 전이다. 1단계 마감/병합/배포를 승인받았다고 보고하지 않는다.

- 844×390 로비의 제목/악기 선택을 압축하고 첫 곡 시작을 fold 안에 배치했다. 결과창은 순서를 일반 재도전 우선으로 바꾸고 크기·간격·등급 장식을 줄였다.
- 1280×800의 제어/현재 타격과 패드 패널을 서로 다른 grid 행으로 분리했다. 작은 세로는 정상 준비를 세 단어로 줄이고 장문/괄호 안내를 도움말로 옮겼으며 로비 진입은 헤더 하나로 줄였다. 현재 곡·다음 타격·짧은 시작/정지·실패/복구는 노출한다.
- 도움말은 모바일 탭 안내, PC 단축키 안내다. 열릴 때 같은 헤더 영역의 배경 로고/곡 문구는 visibility로 감춰 시각 중첩을 제거하고 닫으면 복구한다. 음원 오류 행은 별도로 남는다. 로컬 SVG 악기 그림, system font, 같은 밝은 파랑 동작 버튼을 사용하며 패드 식별색은 유지한다. 판정 문구는 악보 아래쪽에 두었다. 모바일 피아노는 한 열로 표시해 viewport 확장을 막는다.
- 무실수 복습 CTA는 정확도 대신 원래 stats.mistakeMeasures 배열이 비었는지로 결정한다. 오타 후 45/45·100%도 mistakeMeasures가 있으면 복습을 유지한다. 성공 분모·정확도·판정은 바꾸지 않았다.
- 독립 P2 피아노 Space 탈취는 공통 단축키에서 native button/role=button/input/summary의 Enter·Space를 보존해 수정했다. 실제 Escape→Space와 Escape→Enter, 피아노 건반 Enter/Space, 배경 Space 메트로놈, 드럼 native 패드를 분리한 원문은 `revision/native-input.json`이다.
- 독립 P2 재시도는 세대 번호가 최신인 요청만 버퍼 저장/삭제·loaded·상태 이벤트를 갱신한다. `revision/retry-ordering.json`은 실제 HTTP kick 응답 #2를 지연하고 #3을 먼저 완료한 두 순서를 담는다. 오래된 실패 뒤 최신 성공, 오래된 성공 뒤 최신 실패가 각각 최신 상태를 보존했고 네 번째 정상 요청으로 복구 후 킥 sample start를 확인했다. 경고를 숨기는 방식이 아니다. 첫 손상·정상 나머지 4종·버튼 복구를 함께 검사했다.

### 초기 다운로드와 준비 대기 — 같은 환경의 별도 지표

기준 cafb56c와 제품 9d0143b를 같은 Python HTTP/no-store/무압축 localhost, 무제한 CPU·네트워크, 새로고침한 390×844 모바일 모의 viewport, 기본 8비트 락/대기/90 BPM 조건에서 각각 3회 측정했다. 내부 브라우저 이벤트 시각으로 계산하므로 CLI 캡처·대기 시간을 readiness로 더하지 않았다. 각 초기 snapshot은 document.fonts.ready 뒤의 관찰이다. 실제 물리 터치/출력 장치, foreground/저사양 환경은 없다.

| 구분 | cafb56c | 최종 제품 |
| --- | ---: | ---: |
| 초기 HTML+entry JS+CSS 원문 bytes | 644602 | 138421 |
| 관찰 초기 전송 bytes (3회 모두 같음) | 645502 + 외부 미상 | 139321 |
| 초기 요청 수 (navigation 포함) | 4 (외부 font CSS 1 포함) | 3 (모두 local) |
| 드럼 선택 추가 요청 / 본문 bytes | 5 / 3266480 | 7 / 3280407 |
| 피아노 첫 곡 추가 요청 / 본문 bytes | 0 / 0 | 1 / 513691 |
| 드럼 decode 준비 ms 3회 / 중앙값 | 88.8, 78.2, 85.2 / 85.2 | 62.3, 66.1, 87.2 / 66.1 |
| 피아노 악보 준비 ms 3회 / 중앙값 | 31.2, 42.9, 28.6 / 31.2 | 89.5, 74.7, 67.3 / 74.7 |

초기 원문은 HTML 35514 + CSS 50666 + entry JS 52241이다. 지연 모듈까지 모두 합친 HTML/JS/CSS는 666039이며 초기 다운로드와 구분한다. offline gzip 초기 budget 33306 bytes는 예측 비교용이고 실제 서버 전송은 무압축이다. 초기 전송은 Navigation/Resource Timing의 transferSize 합계이며 통상적 300-byte 브라우저 overhead가 포함된다. 기준 외부 font CSS의 transferSize=0은 Timing-Allow-Origin/캐시 제약으로 미상이지 실제 0 다운로드가 아니다. 따라서 기준의 완전한 외부 포함 총 전송량을 단정하지 않는다. 최종의 관찰된 초기 페이지 요청은 모두 local이다. 이 합계는 브라우저 Navigation/Resource Timing 기준이며 패킷 wire bytes나 페이지 timing 밖 browser chrome/favicon 트래픽까지 포함한 전체 네트워크 총량은 아니다. 캐시를 쓴 실제 운영 서비스의 다운로드·압축 조건은 이번 측정이 아니다.

드럼 시작은 악기 버튼의 trusted pointerdown, 종료는 기존 5 sample decodeAudioData Promise의 전부 완료다. 로딩 중인 드럼 모듈 2개도 이 구간에 포함된다. 피아노 시작은 첫 곡 trusted pointerdown, 종료는 sheet SVG 삽입 MutationObserver다. 둘 다 내부 readiness이며 최초 음향 출력·최소 인간 대기·물리 지연이 아니다. 원문 `baseline-readiness.json`·`final-readiness.json`에 각 endpoint·요청·bytes·시각·AudioContext state가 있다. 초기 다운로드는 크게 줄지만 피아노 첫 선택은 지연 import/parse 비용을 받는 trade-off다. 3회 표본으로 준비시간의 유의한 개선을 주장하지 않는다.

### 시계/렌더 분리와 최종 회귀 범위

드럼은 AudioContext.currentTime을 기준으로 25ms 논리 루프에서 진행하고 입력 직전에도 같은 시계로 동기화한다. 이는 Canvas와 판정/진행 시계의 1차 분리이며 상태 콜백의 DOM 갱신까지 별도 렌더 계층으로 옮긴 것은 아니다. rAF는 draw만 수행한다. 기존 메트로놈 톤/엔벨로프를 그대로 옮겨 100ms lookahead로 예약하며 정지·BPM/음소거 때 대기 노드를 취소하고 늦은 timer에서는 몰아치지 않는다. 새 음악·효과음 합성은 추가하지 않았다. rAF를 실행하지 않은 fake audio-clock 단위 시험은 시계 진행과 예약 시각을 확인한다. 브라우저 원문의 ticks는 예약 시각 관찰이지 실제 출력 파형/드리프트 측정이 아니다. timer 자체의 background throttle과 시각 표시 지연 한계가 남으며 일반 60fps/저사양 30fps·물리 30/50ms 목표는 미검증이다. 피아노의 기존 tempo/demo timer는 이번 드럼 시계 분리와 별개로 남는다.

최종 화면/직접 입력 근거는 `revision/final/clean-ui.json`, `wrong-ui.json`, `miss-ui.json`과 같은 디렉터리의 로비/연주/도움말/결과/재도전/피아노 PNG다. 각각 실제 입력이거나 자연 MISS 종료이며 hit/finish/게임 시간 조작으로 결과를 만들지 않았다. 별도 playing-layout.json/playing-*.png는 실제 부분 연주 중 일시정지 버튼/판정 문구의 배치와 정지 후 박자 유지를 확인하며 45음 완주 횟수에 추가하지 않는다. finish wrapper는 엔진이 자연히 호출할 때 원래 함수를 그대로 실행하며 원본 mistakeMeasures·45개 판정만 관찰한다. 무실수·오타 후 100%·MISS의 CTA와 원본 상태를 대조한다. `revision/help-raw.json`, `final-controls.json`, `native-input.json`, `retry-ordering.json`은 최종 서버에서 별도로 실행했다. touch burst/chord는 합성 이벤트로 명시하며 trusted mouse/keyboard와 실물 터치를 구분한다. 실제 스크린리더 청취·마이크/MIDI 하드웨어·모든 장치 오류 경로는 미검증이다.

모달 관찰 순서: 결과 표시(class hidden 제거) → 동기 focus 요청 → MutationObserver의 배경 inert 설정 → 다음 task의 focus 요청이다. 재도전/닫기는 hidden 추가 → observer의 inert 해제 → async startPractice의 준비/화면 전환 → 다음 task의 보이는 조작 focus 요청 순서다. 요소를 DOM에서 제거하지 않으며 visibility/opacity 전환으로 감춘다. 자동 진입 코드는 다시 변경하지 않았고, 독립 보고서가 따로 지적한 종료 후 복귀 요청만 추가했다. **자동 진입과 종료 후 복귀 모두 미확인**으로 유지한다. Tab 자체 접근과 순환 성공을 자동 초점 성공으로 확대하지 않는다. 최종 modal-keys.json에는 BODY에서 Escape만 누르면 닫히지 않고, Tab으로 모달에 들어간 뒤 Escape는 닫힌 관찰도 남겼다. 이를 모달 Escape 전체 통과로 보고하지 않으며 자동 진입 원인과 함께 독립 대조/총괄 판단에 인계한다. 총괄 프로토콜의 native dialog 대조는 구현자가 수행하지 않았으며 최종 독립 검토에서만 1회 허용된다.

초기 수집 실패는 통과에서 제외했다. display:contents 컨테이너를 visible selector로 기다린 수집기 오류는 실제 pad selector로 보정했다. viewport 전환 때 남은 visual zoom으로 입력이 HTML로 가는 경우는 fresh task-owned tab/scale=1 확인으로 분리했다. 현재 버튼 touch-action은 manipulation이고 pad는 기존 none이다. 이전 중간 JSON 측정은 revision/interim-* 아래와 각 제품 SHA에 남기며 최신 판정에 섞지 않는다. 중간 PNG 원본은 작업자 로컬 archive에 보존하고 공개 PR에는 최종 PNG를 중심으로 남긴다. 공개 내용은 전체 파일 allowlist·기존 sample hash·개인 경로/일반 secret 패턴으로 검사하고 로그의 줄끝 공백만 정규화한다.

후속은 최종 독립 delta 검토와 허용된 모달 대조, 피아노 시계/예약의 추가 분리와 실제 foreground/저사양·음향 계측이다. 합주·선택무대·PWA는 수행하지 않았다. PR 초안·마감/병합/배포 보류를 유지한다.



2026-12-19 KST, Orca 내장 Chromium 브라우저, 이 Mac에서 실행했다. 시작 기준은 원격 `main`의 `c430b93188ba9a700f4f3cf3c3ac00d01614db37`이다. 전용 브랜치 `fix/mobile-drum-pads`에서 작업했고 기존 사용자 변경은 없었다. `DESIGN.md`를 읽었으며 저장소와 상위 경로에 별도 `AGENTS.md`는 없었다.

## 증상과 개선

모바일에서 2열 화면을 유지한 채 절대 위치 드럼 패드가 겹쳐, 보이는 스네어를 눌러도 킥이 입력됐다. 독립된 그리드 칸에 실제 버튼을 배치하고 Pointer Events로 타격한다. 버튼의 터치 기본 스크롤과 중복 클릭을 막고, 서로 다른 포인터를 전역 잠금 없이 처리한다. 좁은 세로·가로 화면에 맞춰 조작부와 레인 높이를 조정했다. 드럼 안내 문구, 동시에 칠 패드 표시, 진행·점수·콤보 HUD도 드럼에 맞췄다.

초기 진입과 드럼 선택·시작·재도전에서 하드웨어 허가를 요청하지 않는다. MIDI는 명시적인 선택 연결 버튼으로 요청한다. 기존 피아노 마이크/MIDI 선택 UI는 유지한다. 결과에 정확한 총 노트 수와 실제 성공 노트 수를 전달하고, 틀리거나 놓친 마디 및 대기 모드 재도전을 제공한다. 대기 재도전은 같은 곡 전체를 처음부터 연습하며 특정 마디만 잘라 재생하는 기능은 추가하지 않았다.

## 실제 브라우저 결과

동일한 기본 8비트 락을 수정 전 main 복사본(5174)과 수정본(5173)에서 열었다. 모두 `orca viewport`, `orca mouse click`, `orca click`, `orca keypress` 등 Orca 명령을 사용했다.

| 조건 | 수정 전 중앙 좌표 직접 클릭 | 수정 후 직접 클릭 및 표시 |
| --- | --- | --- |
| 390×844 모바일 모의 | 하이햇→탐, 스네어→킥 재현 | 5패드 각각 자기 악기로 한 번씩 입력, 조작부 가로 넘침 없음, 패드 모두 화면 안 |
| 844×390 모바일 모의 | 크래시→탐, 하이햇/탐/스네어→킥 재현 | 5패드 각각 자기 악기로 입력, 패드와 주요 조작부 모두 화면 안 |
| 1280×800 데스크톱 | 5패드 중앙 정상 | 5패드 중앙 정상 유지, 하단 패드 잘림 없음 |

각 직접 입력의 `isTrusted: true`, 실제 도착한 패드와 엔진이 처리한 악기를 기록했다. 브라우저가 만든 직접 입력의 `pointerType`은 **mouse**다. 모바일 모의 크기와 coarse pointer 설정을 사용했지만 실제 손가락 입력이라고 부르지 않는다. 보조적으로 각 패드 타원 내부를 2 CSS px 간격으로 `elementFromPoint` 표본 검사했으며, 이것만으로 입력 통과를 판단하지 않았다. 정확한 표본 수와 소유 결과는 `after-browser-evidence.json`에 있다.

### 한 곡 직접 연주와 재도전

- 390×844, 기본 8비트 락, 90 BPM, 대기 모드에서 화면 시작 버튼을 누르고 매 노트를 **Orca 직접 클릭**으로 입력했다. 같은 박자 두 음은 대기 모드의 기존 기능대로 순서대로 쳤다.
- 시작 전 샌드박스 킥 1회, 첫 박자의 의도적 오타 스네어 1회, 실제 곡 45회로 패드 `pointerdown` 47건을 기록했다. 모두 trusted이며 완주용 DOM 합성 입력은 없다.
- 오타는 다른 악기의 노트를 소비하지 않았고 진행 0·점수 0을 유지했다. 이후 45개 노트가 모두 PERFECT로 처리됐다.
- 엔진의 실제 시간 흐름으로 종료됐다. 결과 S, 정확도 100%, 성공 45/45, 점수 4500, 최대 콤보 45를 확인했다. 첫 마디 오타가 복습 안내에 남았다.
- 결과의 재도전 버튼을 직접 클릭한 후 점수·콤보·진행 0, 모든 노트 미판정, 박자 -3, 정지 상태, 판정 문구 공백, 현재 타격 '연주 대기', 다음 음 KICK + HIHAT를 확인했다. 숨겨진 이전 결과 텍스트는 다음 결과 때 갱신된다.
- 최종 결과 창의 가로 `scrollWidth`와 `clientWidth`가 같음을 확인했다. 세로 공간이 짧은 결과 창은 내부 스크롤로 재도전 버튼까지 접근한다.

### 후속 검증: 가로·데스크톱 화면 패드 직접 완주

2026-12-19 03:01–03:04 KST에 PR #1의 기존 head `4d3c35a435bc355b7af8e8feac23c332ff5a3230`에서 빠져 있던 두 크기를 추가 실행했다. 기존 Orca 브라우저 탭과 stdlib 검증기를 재사용했고, 종료되어 있던 동일 작업 공간 Vite 서버만 5173에서 다시 실행했다. 이 단계는 제품 소스·의존성 변경 없이 증거와 보고서만 추가해 `b596694`로 보존했다. 담당 귀속은 **밴드꽁 항목 122**이며 항목·Plane 갱신은 코디네이터가 연결한다. 이후 명시적 추가 승인으로 아래 결과 안내 CSS 한 줄을 수정했다.

| 화면 | 입력·실제 판정 | 실제 결과 | 재도전 |
| --- | --- | --- | --- |
| 844×390 모바일 모의 | 화면 패드 직접 45회, 45개 모두 PERFECT | S, 성공 45/45, 정확도 100%; 점수 4500·현재/최대 콤보 45는 엔진 및 결과 DOM 값으로 확인 | 결과 내부 스크롤 후 실제 버튼 직접 클릭, 초기화 통과 |
| 1280×800 데스크톱 | 화면 패드 직접 45회, 45개 모두 PERFECT | S, 성공 45/45, 정확도 100%, 점수 4500·최대 콤보 45가 실제 결과 창에 표시됨 | 결과·재도전 버튼 모두 화면 안, 직접 클릭 후 초기화 통과 |

**수정 전 발견한 가로 결과 표시 문제:** 844×390에서 S·100%·45/45·대기 모드는 화면에 표시되지만, 점수·최대 콤보 안내 문구는 당시 `src/css/main.css:2266`의 가로 화면 `.drum-pad-help { display: none; }` 규칙에 가려졌다. `final.resultFields.review`의 `textContent` 및 엔진에는 4500·45가 있으나, 실제 표시 텍스트인 `final.result`와 결과 스크린샷에는 없다. 이 기존 증거를 가로 점수·콤보 시각적 표시 통과로 바꾸어 해석하지 않는다. 이후 CSS 수정 및 새로운 표시 증거는 아래에 분리했다.

각 크기에서 다음 근거를 별도 JSON과 PNG로 보존했다.

- 곡은 기본 8비트 락, 90 BPM, 대기 모드다. 같은 박자의 음은 기존 대기 기능에서 하나씩 직접 쳤다. 시작 전 관찰 대상 인스턴스를 확인하는 샌드박스 킥 1회와 곡의 45회로 크기별 패드 `pointerdown` 46건이며, 모두 `isTrusted: true`, `pointerType: mouse`다. 첫 샌드박스 입력은 진행 +0, 나머지 45회는 각각 실제 노트 +1이다. 노트 ID·악기·박자·PERFECT 판정·점수·콤보와 입력 순서를 대응시켰다.
- 모든 연주 입력은 `orca click --selector .pad-...`다. 키보드 입력 로그는 빈 배열이다. 기존 관찰 래퍼는 앱이 호출한 원래 `hit`을 그대로 전달해 처리 결과를 기록하며, 검증기가 `hit`/`update`/`finish`를 직접 호출하거나 게임 시간·진행을 바꾸지 않았다. DOM 합성 입력은 사용하지 않았다. 실제 시간의 게임 루프로 결과 창이 열렸다.
- 드럼 선택 전에 권한 API 호출 관찰을 설치했다. 드럼 선택·곡 진입·시작·완주·결과·재도전까지 MIDI와 마이크 호출은 각각 0건이다. 관찰 래퍼는 호출을 차단하거나 허가를 대신하지 않는다. 하드웨어 허가 없이 진행했다.
- 844×390 결과 창은 `clientHeight 364 / scrollHeight 703`이고 초기 재도전 버튼 y=584.5로 화면 밖이다. Orca 브라우저의 `scrollintoview #btn-modal-retry` 후 내부 `scrollTop=338.5`, 버튼 y=246, 높이 42.5로 완전히 보이며 중심점도 실제 해당 버튼 소유임을 관찰한 뒤 직접 눌렀다. 가로 넘침은 `clientWidth=scrollWidth=452`로 없다. 1280×800은 스크롤 없이 버튼 y=635.25, 높이 42.5이며, `clientWidth=scrollWidth=458`이다.
- 시작·재도전 버튼 클릭도 모두 trusted UI 로그로 남겼다. 재도전 직후와 0.8초 뒤에 점수·현재/최대 콤보·진행 0, HUD `0/45·0%·0·0`, 45개 모두 `played:false / rating:null`, 박자 -3·정지, 결과 닫힘, 판정 문구 공백, 현재 타격 '연주 대기', 다음 음 KICK + HIHAT, 시작 버튼 복구를 확인했다. 숨겨진 이전 결과 텍스트는 유지되며 다음 결과 때 갱신된다.

두 크기의 직접 연주 완주와 재도전 초기화는 통과했다. 실제 폰·trusted 멀티터치·음향·지연·MIDI·마이크 미검증은 별개로 남는다. 기존 피아노 검증은 아래 C4 한 음·악보·Space 메트로놈·자동 연주 시작/정지 범위 그대로이며 이번 후속 작업에서 다시 실행하거나 전체 곡 완주로 확장하지 않았다.

### 추가 승인에 따른 결과 안내 표시 수정

가로 결과 안내 표시만 수정하도록 승인받아 `dd50447ce0047ea847588146bd2223a7345db508`에서 CSS 한 줄을 고쳤다. 높이 500px 이하·너비 900px 이하 조건에서 숨기는 `.drum-pad-help` 범위를 `.drum-kit-card .drum-pad-help`로 좁혀, 패드 위 도움말의 기존 배치를 유지하면서 결과의 점수·최대 콤보·틀린 마디 문구가 표시되게 했다. 게임 로직·음향 코드·환경·의존성은 바꾸지 않았다.

기존 두 크기의 직접 완주·재도전 증거는 파일과 커밋 `b596694`에 그대로 보존했다. `4d3c35a` 이후 제품 변경이 이 CSS 한 줄뿐이고, 엔진·입력·곡·결과 생성 코드가 동일하기 때문에 기존 390×844·1280×800 직접 완주 및 초기화 근거를 재사용한다. 표시 수정 뒤에는 **844×390을 새로 45개 모두 trusted 화면 패드로 완주**했고, 그 실제 결과 창을 크기만 바꿔 세 화면 표시 회귀를 검사했다. 세로·데스크톱에서 새 곡을 연주한 것으로 보고하지 않는다.

2026-12-19 03:10–03:12 KST에 `verify-result-display.py` 전체 실행이 통과했다. 새 가로 직접 완주는 45개 PERFECT, S·100%·45/45·4500점·현재/최대 콤보 45이며 MIDI/마이크 호출과 키보드 입력은 0건이다. 별도 템포 무입력 검사는 자연 시간으로 45 MISS, D·0%·성공 0/45·0점·최대 콤보 0을 만든 **MISS 완료 검사**다.

| 결과 표시 화면 | 직접 완주 결과의 실제 안내 | 실제 MISS 결과의 안내 | 접근 |
| --- | --- | --- | --- |
| 844×390 모바일 모의 | 점수 4500 · 최대 콤보 45 · 모든 노트를 연주했어요! | 점수 0 · 최대 콤보 0 · 다시 볼 마디: 1, 2, 3, 4 및 대기 연습 안내 | trusted 휠로 각각 `scrollTop 368.5 / 344.5`, 안내 전체와 두 재도전 버튼이 화면 안 |
| 390×844 모바일 모의 | 같은 성공 안내가 실제 보임 | 같은 틀린 마디 안내가 두 줄로 실제 보임 | 두 결과 모두 내부 스크롤 0, 안내와 버튼이 화면 안 |
| 1280×800 데스크톱 | 같은 성공 안내가 실제 보임 | 같은 틀린 마디 안내가 두 줄로 실제 보임 | 두 결과 모두 내부 스크롤 0, 안내와 버튼이 화면 안 |

각 결과의 상단·안내 스크린샷을 직접 열어 실제 글자와 버튼을 확인했다. 보조 관찰에서는 안내의 `display:block / visibility:visible`, 양수 크기, 모달·화면 안의 전체 사각형, 중심점 소유를 확인했다. DOM 값만으로 표시 통과를 판단하지 않았다. 스크롤은 `orca mouse move`로 모달 위에 포인터를 놓고 `orca mouse wheel --dy ±1000`을 실행했다. 성공/MISS 결과마다 trusted wheel 7건과 scroll 11건을 보존했고, 가로 내부 스크롤의 전후 위치와 안내·버튼 좌표를 기록했다. 모바일 모의의 실제 손가락 스와이프 근거는 아니다.

성공 결과에서 `다시 연습`, MISS 결과에서 `틀린 마디 확인 · 대기 모드로 재도전` 버튼을 844×390에서 직접 눌렀다. 두 클릭 모두 trusted이며 점수·현재/최대 콤보·진행 0, HUD `0/45·0%·0·0`, 모든 노트 미판정, 박자 -3·정지, 판정 문구 공백·'연주 대기' 복구를 확인했다. MISS 재도전은 대기 모드로 바뀌었다. 결과를 내부 호출로 다시 열거나 게임 시간·진행을 조작하지 않았다.

표시 검증기 최초 실행은 성공 완주·세 화면 표시·재도전까지 진행한 뒤, 문서 scroll 이벤트에 없는 `scrollTop`을 수집기가 읽어 `KeyError`로 중단됐다. 수집기의 누락 값 처리만 고친 뒤 성공/MISS 전체 검사를 다시 통과했다. `display-fix/first-run.txt`는 이 초기 출력이며 traceback 경로만 저장소 상대 경로로 치환했다. 최종 통과 근거는 `display-fix/run.txt`와 `result-display-evidence.json`이다. 이 수집기 오류를 제품 실패로 보고하지 않는다.

### 동시 타격, 템포, 키보드, 피아노

- 세 해상도에서 서로 다른 touch 포인터 ID의 `pointerdown`을 같은 JavaScript 작업 안에서 DOM에 dispatch했다. 스네어·하이햇이 각 한 번씩 독립 처리됐다. 이 검사는 **합성 이벤트**이며 `isTrusted: false`로 기록된다.
- 첫 박자 KICK + HIHAT의 합성 동시 입력으로 진행이 각각 +1, 총 +2 및 콤보 2가 되는 실제 브라우저 판정도 확인했다. 실제 기기나 trusted 멀티터치 제스처 검증은 아니다.
- 템포 모드를 실제 시간으로 끝까지 진행하면서 의도적으로 연주하지 않았다. MISS 45개, D, 0%, 성공 0/45, 복습 마디 1·2·3·4를 확인하고 결과에서 대기 모드 재도전 버튼을 직접 눌러 초기화를 확인했다. 이것은 **MISS 완료 검사**이며 연주 완주 성적으로 보고하지 않는다.
- 데스크톱 직접 키 입력 S/D/J/K/Space가 각각 하이햇/스네어/탐/크래시/킥을 한 번씩 처리했다. Enter 시작·정지 및 정지 후 박자 유지, 패드에 포커스가 있을 때 S 단축키도 확인했다.
- 피아노 '반짝반짝 작은 별' 악보 SVG가 표시됐고 화면 C4 직접 클릭으로 진행 0/42→1/42 및 C4 피드백을 확인했다. Space 메트로놈 시작·정지, 자동 연주 시작·정지도 직접 조작했다. 피아노 전체 곡 완주를 검증한 것은 아니다.
- 드럼 선택·시작·결과·대기 재도전·피아노 전환 동안 계측한 MIDI/마이크 요청 호출 수는 0이었다. 하드웨어 허가를 승인하거나 요구하지 않았다.

## 실행한 검사

```text
npm ci
npm run build
node --test src/js/drumEngine.test.js
git diff --check
python3 docs/verification/mobile-drums/verify-browser.py baseline
python3 docs/verification/mobile-drums/verify-browser.py
python3 docs/verification/mobile-drums/verify-browser.py play
python3 docs/verification/mobile-drums/verify-browser.py regression
```

빌드 성공, 엔진 동작 검사 3개 통과, 공백 오류 없음. 엔진 검사는 오타가 다른 노트를 소비하지 않는 동시 박자 처리, 재시작 상태 및 오래된 animation frame 취소, 템포 MISS의 정확한 분모·복습 마디를 다룬다. 단위 검사의 내부 `update`/`hit` 호출은 브라우저 직접 연주 근거와 분리했다. 브라우저 계측은 현재 로드된 엔진 모듈의 `hit`을 감싸 입력 후 상태를 **관찰**하며, 게임 시간을 바꾸거나 `hit`/`finish`를 직접 호출하지 않는다.

기존 Vite의 500 kB 청크 안내가 남는다. 패키지 및 lockfile은 수정하지 않았으며 새 브라우저 도구나 의존성을 설치하지 않았다.

첫 후속 단계에서 추가 실행한 검사는 `python3 docs/verification/mobile-drums/verify-followup.py`의 두 크기 직접 완주·재도전 검사, JSON 입력/판정 대응 및 PNG 크기 검사, `git diff --check`다. 문서·검증 증거만 추가한 당시에는 빌드와 엔진 검사를 재실행하지 않았으며 `followup-checks.txt`는 그 단계의 기록이다. 재현 코드의 최초 실행에서는 샌드박스 킥 직후 현재 타격을 '연주 대기'로 잘못 기대해 시작 전에 중단됐고, 그 기대값만 KICK으로 수정한 뒤 전체 두 크기 실행이 통과했다. 이는 제품 결함이나 완주 실패가 아니며 재도전의 '연주 대기' 검사는 그대로 유지했다.

이후 CSS 표시 수정에는 `python3 docs/verification/mobile-drums/verify-result-display.py`, `npm run build`, `node --test src/js/drumEngine.test.js`, `git diff --check`를 **새로 실행**했다. 두 결과 종류×세 화면 표시·trusted wheel·재도전 검증, 빌드, 기존 엔진 검사 3개, 공백 검사가 통과했다. `display-fix/build.txt`, `engine-tests.txt`, `checks.txt`에 실제 결과를 보존했다. 기존 Vite 500 kB 청크 안내는 남는다.

## 증거

| 파일 | 내용 |
| --- | --- |
| [before-390x844.png](before-390x844.png), [after-390x844.png](after-390x844.png) | 동일 곡 모바일 세로 전후 |
| [before-844x390.png](before-844x390.png), [after-844x390.png](after-844x390.png) | 동일 곡 모바일 가로 전후 |
| [before-1280x800.png](before-1280x800.png), [after-1280x800.png](after-1280x800.png) | 동일 곡 데스크톱 전후 |
| [playing-390x844.png](playing-390x844.png), [result-390x844.png](result-390x844.png), [retry-390x844.png](retry-390x844.png) | 직접 연주 판정·결과·초기화 |
| [result-tempo-844x390.png](result-tempo-844x390.png) | 템포 MISS 결과, 내부 스크롤 가능한 가로 화면 |
| [piano-regression-1280x800.png](piano-regression-1280x800.png) | 기존 피아노 회귀 |
| [before-browser-evidence.json](before-browser-evidence.json), [after-browser-evidence.json](after-browser-evidence.json) | 해상도별 실제 입력과 레이아웃, 합성 입력 구분 |
| [song-evidence.json](song-evidence.json) | 모든 직접 타격·판정 및 결과·재도전 상태 |
| [song-evidence-844x390.json](song-evidence-844x390.json), [song-evidence-1280x800.json](song-evidence-1280x800.json) | 후속 두 크기의 45개 직접 타격·실제 판정, trusted UI/패드 로그, 결과, 접근 좌표와 초기화 즉시/지연 관찰 |
| [playing-844x390.png](playing-844x390.png), [result-top-844x390.png](result-top-844x390.png), [result-844x390.png](result-844x390.png), [retry-844x390.png](retry-844x390.png) | 가로 직접 연주·결과 상단·재도전 버튼 접근·초기화; 점수·콤보 문구 숨김도 보존 |
| [playing-1280x800.png](playing-1280x800.png), [result-top-1280x800.png](result-top-1280x800.png), [result-1280x800.png](result-1280x800.png), [retry-1280x800.png](retry-1280x800.png) | 데스크톱 직접 연주·실제 결과의 전체 지표·초기화 |
| [regression-evidence.json](regression-evidence.json) | 키보드, 합성 동시 판정, 템포 MISS, 권한 요청 계측, 피아노 |
| [verify-browser.py](verify-browser.py) | stdlib만 사용하는 Orca 브라우저 검사 재현 코드 |
| [verify-followup.py](verify-followup.py), [followup-checks.txt](followup-checks.txt) | 기존 검증기를 재사용하는 후속 직접 연주 재현 코드 및 추가 검사 결과 |
| [verify-result-display.py](verify-result-display.py), [display-fix/result-display-evidence.json](display-fix/result-display-evidence.json), [run.txt](display-fix/run.txt), [checks.txt](display-fix/checks.txt) | CSS 수정 head, 새 직접 완주, 두 결과×세 화면의 표시·trusted wheel·스크롤 위치·직접 재도전 근거와 검사 |
| [가로 성공 안내](display-fix/wait-result-review-844x390.png), [세로 성공 안내](display-fix/wait-result-review-390x844.png), [데스크톱 성공 안내](display-fix/wait-result-review-1280x800.png) | 점수 4500·최대 콤보 45가 실제 표시된 세 화면; 같은 폴더에 `wait-result-top-크기.png` 상단 증거 |
| [가로 틀린 마디](display-fix/miss-result-review-844x390.png), [세로 틀린 마디](display-fix/miss-result-review-390x844.png), [데스크톱 틀린 마디](display-fix/miss-result-review-1280x800.png) | 점수·콤보 0 및 마디 1·2·3·4의 실제 표시; 같은 폴더에 `miss-result-top-크기.png` 상단 증거 |
| [수정 후 가로 연주](display-fix/wait-playing-844x390.png), [성공 재도전](display-fix/wait-retry-844x390.png), [MISS 대기 재도전](display-fix/miss-wait-retry-844x390.png) | 새 직접 연주와 두 재도전의 실제 화면 |
| [followup-console.json](followup-console.json) | 후속 실행 후 재사용 탭의 누적 console, 드럼 샘플 디코딩 실패·합성음 fallback 경고; 크기별 분리 로그는 아님 |
| [checks.txt](checks.txt) | 실제 빌드·엔진 검사·공백 검사 출력 |

증거의 저장소 상대 경로는 `docs/verification/mobile-drums/`이다. 재현 시 실행 중인 Orca 페이지 ID를 `DRUM_AFTER_PAGE`, `DRUM_BEFORE_PAGE` 환경 변수로 지정하고, 전후 Vite 서버를 각각 준비한다. 최종 수정은 로컬 main 원본을 건드리지 않고 `git archive`로 만든 임시 기준 서버와 비교했다.

## 남은 한계

실제 폰, 실제로 들리는 음향과 출력 지연, 마이크 음역 감지, 전자드럼/피아노 MIDI 장치, trusted 멀티터치 제스처는 미검증이다. 브라우저 이벤트·판정 통과가 음향이나 MIDI 통과를 의미하지 않는다. 모바일 Safari/Android Chrome 실기기 호환성도 별도 확인이 필요하다. 844×390 결과 안내 숨김은 위 CSS 수정 뒤의 새 실제 화면 증거로 해소를 확인했다. 후속 실행 후 누적 console에는 5악기 샘플의 `EncodingError: Unable to decode audio data` 및 합성음 fallback 경고가 있으며, 실제 소리의 정상 여부를 청취 검증하지 않았다. 병합과 공개 배포는 수행하지 않는다.


## 초기 ASTRYX 1단계 기록 — 80d106e 역사 근거 (최신 수치는 위 보완 기록 참조)

기준은 원격 main `cafb56c4939c5d586be2f30df0d580c7348b80c7`이다. 시작 작업 트리는 깨끗했고 별도 `astryx-stage-one` 작업공간/브랜치를 만들었다. 제품 수정 전에 production 기준 빌드를 별도 로컬 서버에 보존하고 세 크기 직접 완주, 키보드/피아노, 합성 연타/동시입력 및 손상 음원 관찰을 끝냈다. 과거 작업공간·개인 설정·공개 서비스·의존성 잠금 파일·음악 자료는 변경하지 않았다.

첫 화면 비교: [이전 390×844](stage-one/before-lobby-390x844.png) → [이후 390×844](stage-one/after-lobby-390x844.png). 같은 디렉터리의 `before/after-lobby-{844x390,1280x800}.png`와 `ready/playing/result/retry` 캡처를 함께 볼 수 있다. 긴 카드 설명을 짧은 악기 버튼으로 줄이고 곡 전체를 이름 있는 시작 버튼으로 만들었다. 설정과 커스텀 악보는 native details로 접었다. 드럼 5패드, 기존 피아노/악보/자동연주/메트로놈과 음원 권리 링크를 보존했다. 음원 준비 실패가 콘솔에만 남던 문제에는 항상 보이는 상태와 다시 준비 버튼을 추가했다. PC 로비 버튼은 기존처럼 로고 홈으로도 접근한다.

### 실제 참고 관찰과 적용

[Astryx 홈](https://astryx.atmeta.com/)과 [InfoTip](https://astryx.atmeta.com/components/InfoTip)을 Orca 실제 브라우저로 열었다. `astryx-home.png`, `astryx-infotip.png`, `astryx-observations.json`에 출처·실제 동작·계산 스타일을 보존했다. 중립 배경과 파란 강조, 큰 제목/작은 보조문구, 넉넉한 그룹 간격, 둥근 컨트롤, 이름 있는 정보 버튼을 관찰했다. InfoTip은 hover/focus 미리보기 중 expanded=false, Enter 고정 후 true, Escape 후 false 및 초점 유지, 모바일 viewport의 바깥 클릭 후 false였다. DOM tooltip 노드가 닫힌 뒤 남는 것은 표시 중이라는 의미가 아니다. 계산 스타일은 노드별 값이며 Astryx 전체 토큰의 정확한 복제라고 주장하지 않는다.

적용은 system font, 중립 표면, 12/16/24px 중심 간격, 선택 테두리와 명시적 focus-visible, 44px 정보 버튼, hover/focus 및 탭 고정/닫기이다. 짧은 도움말은 헤더 내부 높이 56px에 제한해 패드와 겹치지 않는다. 긴 도움말/선택적 장치 설정은 접으며 필수 다음 음·진행·음원 오류/복구는 연주 영역에 남긴다. React/StyleX와 새 런타임은 설치하지 않았다.

### 조건·방법·첫 측정

Orca Chromium desktop, 로컬 production `/oh-my-band/`, 390×844·844×390 모바일 viewport emulation과 1280×800 PC, CPU/네트워크 무제한(localhost), 크기별 기본 8비트 락 90 BPM 대기 모드 1회씩 전후 비교다. 모든 직접 완주는 trusted mouse pointer이며 실제 폰 손가락 입력은 아니다. reload 캐시는 warm/304일 수 있다. 최초 탭 로딩과 내부 캡처 대기/다른 탭 작업이 포함되며, 백그라운드 탭 scheduling 상태까지 강제로 같게 통제하지 못했다. 따라서 프레임/실제 준비시간의 유효한 성능 개선 판정은 하지 않는다.

`before-raw.json`, `after-raw.json`에는 전체 입력 시각, AudioBufferSourceNode.start 관찰 시각/WebAudio clock, rAF 간격, long task, 리소스, 결과·재도전 값을 보존했다. 패드 입력은 준비 중 5종 + 완주 45회 = 50회이고 sample start도 각각 50회였다. 계측 wrapper는 원래 start를 그대로 실행한다. hit/finish 호출, 게임 시간 변경 또는 합성 이벤트로 완주를 대신하지 않았다. `after-final-raw.json`은 최종 JS의 390×844 추가 직접 완주와 결과 초점/배경 inert 관찰이다. 나머지 두 크기 완주 뒤의 변경은 비선택 배지 visibility, 도움말 종료 시 피아노 target 보존, 곡 시작 scroll reset 및 기록 모달 입력 가드다. 이 경계는 별도 controls/help와 추가 세로 완주로 검사했고, 두 크기의 정상 완주 엔진·곡·판정 로직은 변경하지 않아 직접 완주 근거를 재사용한다.

| 내부 브라우저 지표 | 이전 | 이후 | 해석 |
| --- | --- | --- | --- |
| 390×844 입력→sample 예약 중앙값 / p95 | 0.1 / 0.3 ms | 0.1 / 0.2 ms | 음향 출력 지연 아님 |
| 844×390 입력→sample 예약 중앙값 / p95 | 0.1 / 0.5 ms | 0.1 / 0.2 ms | 50회 입력, 표본 작음 |
| 1280×800 입력→sample 예약 중앙값 / p95 | 0.1 / 0.2 ms | 0.1 / 0.2 ms | 실물 터치 통과 주장 없음 |
| rAF p95 (세 크기) | 약 1017 ms | 약 1017 ms | 백그라운드 제한 포함, FPS 판정 불가 |
| 최초 scripted pad→예약 시점(nav 기준, 세 크기) | 4002–5126 ms | 4215–5518 ms | 캡처·CLI 대기 포함, 최소 연주 준비시간 아님 |

`summary.json`은 마지막 전후 원문의 집계다. 첫 연주 가능 시점은 최소 readiness를 직접 검출하지 못했으며 위 최초 실제 sample 예약을 관찰 상한으로 남긴다. 별도 `before/after-budget.json` navigation 1회에서는 DOMContentLoaded 48.8 / 78.9 ms, 버튼 존재 관찰 약 700 / 689 ms로 초기화 근거를 보존한다. DOMContentLoaded는 샘플 decode나 물리 출력 준비를 보장하지 않는다. 실제 출력 드리프트/끊김, 물리 터치→음향 중앙값/p95는 **미측정(null)** 이며 0으로 기록하지 않았다. 오디오 clock은 예약 시각 관찰용이고 이상적인 박자와 실제 출력 파형 비교 자료가 없다. 일반 60fps/저사양 30fps 및 물리 30/50ms 목표는 미검증이다.

| 본문 byte budget (별도 cache:reload fetch, 압축 없는 로컬 서버) | 이전 | 이후 |
| --- | ---: | ---: |
| HTML+JS+CSS | 644602 | 655489 |
| JS | 569662 | 575316 |
| CSS | 39940 | 44987 |
| 기본 피아노 악기 sample 요청 | 0 | 0 |
| 드럼 선택 추가 sample 요청 / 본문 합계 | 5 / 3266480 | 5 / 3266480 |

본문은 약 10.8 kB 증가했다. Google font CSS 요청은 1→0으로 줄고 system font를 사용한다. 이것을 총 전송량 개선으로 보고하지 않는다. warm 리소스 transferSize=0/300은 캐시/304 또는 외부 Timing-Allow-Origin 제한일 수 있어 다운로드 0으로 해석하지 않는다. 강제 fetch budget은 UI 흐름의 warm 전송과 별도 시행이다. sample별 bytes와 duration은 budget 원문에 있다. 아직 500 kB 초과 JS 경고가 남는다.

### 회귀와 한계

- 세 크기 모두 45음 trusted 화면 패드 직접 완주, 100%, 45/45 결과 및 재도전 0/45 초기화를 확인했다. 준비 상태의 기존 5패드 각각 직접 입력도 포함한다.
- 전후 S/D/J/K/Space trusted 키보드와 피아노 C4 진행·악보 SVG·메트로놈/자동연주 시작정지를 확인했다. `before/after-controls.json` 참조. 합성 touch pointer 20회 연타+2패드 same-task 입력은 각 22회 예약이었다. 실제 동시 멀티터치, 사람 연타 속도, 소리 중복 인지 검증은 아니다. 권한 가드 관찰에서 마이크/MIDI 요청은 0회다.
- `help-raw.json`의 세 크기 도움말 열림/aria-controls·describedby·이름, 바깥 패드 탭 닫기 시 예약 0회, 초점 복귀, 다음 새 패드 1회, Escape, Enter/Space가 모두 통과했다. `hover-focus.json`은 PC hover/focus 미리보기다. 패드 최소 폭은 80/60/100px, 도움말 버튼 최소 44px이고 도움말 rect와 패드 rect는 겹치지 않는다. ARIA/DOM·키보드 검증이며 실제 스크린리더 음성 청취는 미검증이다.
- 닫기/전환/blur/숨김/결과·기록 모달에서 입력을 정리하며 피아노 건반 keyboard activation과 touchcancel을 지원한다. 결과 모달은 이름·aria-modal·초점 이동·Tab 순환과 배경 inert를 구현했지만 추가 직접 완주의 modalFocus는 backgroundInert=true / focus=빈 문자열이었다. 두 차례 보완 후에도 같은 관찰이 남아 앱 초점 동작과 Orca 입력 후 초점 보호의 영향을 아직 분리하지 못했다. 결과 모달 초점 이동·Tab 순환은 통과로 보고하지 않으며 독립 검토/코디네이터 판단을 기다린다. 물리 MIDI/마이크 및 장시간 모든 중단 조합은 미검증이다.
- 격리된 local server의 kick.wav만 손상시켰다. 기준은 EncodingError 콘솔 경고에도 준비 완료를 표시했다. 수정판은 실패+다시 준비가 보였고 원본 복원 뒤 직접 버튼으로 준비 완료를 확인했다. `before/after-failure.json`, `sample-failure.png` 참조. 기존 대체음 코드만 유지하며 새 음원/효과음은 만들지 않았다.
- production base path에서 위 검사를 실행했고 build, 기존 node 3개 시험, 기존 production allowlist/sample hash/privacy audit, diff check가 통과했다. 최종 원문은 `stage-one/checks.txt`이다. 새 증거에 개인 경로/비밀값이 없는지 추가 검사했다. 기존 audit 결과도 현재 dist로 갱신했다.

초기 자체 검증에서 잘못 변환한 instrument-cards 컨테이너 때문에 드럼 선택이 연결되지 않는 오류를 발견해 수정했다. 재검증 중 고정 헤더에 가려진 reload 스크롤은 상단 정렬로, PC에서 기존에 숨겨지는 로비 버튼은 로고 홈 입력으로 수집기를 보정했다. 새 sample 상태가 작은 가로에서 헤더 뒤에 들어가던 것은 곡 시작 시 scroll reset으로 수정했다. 실패 시행을 통과 수에 넣지 않았다. 독립/블라인드 검토가 아닌 구현자의 자체 검증이며 별도 독립 검토는 코디네이터 담당이다.

다음 단계에서 합의할 것은 (1) foreground 측정 환경 확보와 실물 터치/음향 계측 가능 장치, (2) abcjs가 포함된 초기 JS의 지연 로딩 경계, (3) WebAudio 시계·렌더 분리 및 메트로놈 예약 기준이다. 후속 전체 범위인 필요 sample 재생 전 준비·무대/악기 지연 로딩·기기별 품질·GemJam의 오디오 지침 검토·장구 1인 합주·선택적 경량 3D·PWA/오프라인/캐시 갱신은 이번 단계 완료가 아니다. 외부 샘플 수집, 설치·추가 과금, 병합·배포·운영 변경은 하지 않았다.
