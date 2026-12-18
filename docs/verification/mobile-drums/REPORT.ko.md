# 모바일 드럼 5패드와 기본 곡 완주 검증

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

2026-12-19 03:01–03:04 KST에 PR #1의 기존 head `4d3c35a435bc355b7af8e8feac23c332ff5a3230`에서 빠져 있던 두 크기를 추가 실행했다. 기존 Orca 브라우저 탭과 stdlib 검증기를 재사용했고, 종료되어 있던 동일 작업 공간 Vite 서버만 5173에서 다시 실행했다. 제품 소스·의존성 변경 없이 증거와 보고서만 추가했다. 담당 귀속은 **밴드꽁 항목 122**이며 항목·Plane 갱신은 코디네이터가 연결한다.

| 화면 | 입력·실제 판정 | 실제 결과 | 재도전 |
| --- | --- | --- | --- |
| 844×390 모바일 모의 | 화면 패드 직접 45회, 45개 모두 PERFECT | S, 성공 45/45, 정확도 100%; 점수 4500·현재/최대 콤보 45는 엔진 및 결과 DOM 값으로 확인 | 결과 내부 스크롤 후 실제 버튼 직접 클릭, 초기화 통과 |
| 1280×800 데스크톱 | 화면 패드 직접 45회, 45개 모두 PERFECT | S, 성공 45/45, 정확도 100%, 점수 4500·최대 콤보 45가 실제 결과 창에 표시됨 | 결과·재도전 버튼 모두 화면 안, 직접 클릭 후 초기화 통과 |

**가로 결과 표시 한계:** 844×390에서 S·100%·45/45·대기 모드는 화면에 표시되지만, 점수·최대 콤보 안내 문구는 기존 `src/css/main.css:2266`의 가로 화면 `.drum-pad-help { display: none; }` 규칙에 가려진다. `final.resultFields.review`의 `textContent` 및 엔진에는 4500·45가 있으나, 실제 표시 텍스트인 `final.result`와 결과 스크린샷에는 없다. 따라서 가로 결과 창의 점수·콤보 **시각적 표시 통과로 보고하지 않는다**. 이 표시 문제는 제품 변경 없이 남겼다.

각 크기에서 다음 근거를 별도 JSON과 PNG로 보존했다.

- 곡은 기본 8비트 락, 90 BPM, 대기 모드다. 같은 박자의 음은 기존 대기 기능에서 하나씩 직접 쳤다. 시작 전 관찰 대상 인스턴스를 확인하는 샌드박스 킥 1회와 곡의 45회로 크기별 패드 `pointerdown` 46건이며, 모두 `isTrusted: true`, `pointerType: mouse`다. 첫 샌드박스 입력은 진행 +0, 나머지 45회는 각각 실제 노트 +1이다. 노트 ID·악기·박자·PERFECT 판정·점수·콤보와 입력 순서를 대응시켰다.
- 모든 연주 입력은 `orca click --selector .pad-...`다. 키보드 입력 로그는 빈 배열이다. 기존 관찰 래퍼는 앱이 호출한 원래 `hit`을 그대로 전달해 처리 결과를 기록하며, 검증기가 `hit`/`update`/`finish`를 직접 호출하거나 게임 시간·진행을 바꾸지 않았다. DOM 합성 입력은 사용하지 않았다. 실제 시간의 게임 루프로 결과 창이 열렸다.
- 드럼 선택 전에 권한 API 호출 관찰을 설치했다. 드럼 선택·곡 진입·시작·완주·결과·재도전까지 MIDI와 마이크 호출은 각각 0건이다. 관찰 래퍼는 호출을 차단하거나 허가를 대신하지 않는다. 하드웨어 허가 없이 진행했다.
- 844×390 결과 창은 `clientHeight 364 / scrollHeight 703`이고 초기 재도전 버튼 y=584.5로 화면 밖이다. Orca 브라우저의 `scrollintoview #btn-modal-retry` 후 내부 `scrollTop=338.5`, 버튼 y=246, 높이 42.5로 완전히 보이며 중심점도 실제 해당 버튼 소유임을 관찰한 뒤 직접 눌렀다. 가로 넘침은 `clientWidth=scrollWidth=452`로 없다. 1280×800은 스크롤 없이 버튼 y=635.25, 높이 42.5이며, `clientWidth=scrollWidth=458`이다.
- 시작·재도전 버튼 클릭도 모두 trusted UI 로그로 남겼다. 재도전 직후와 0.8초 뒤에 점수·현재/최대 콤보·진행 0, HUD `0/45·0%·0·0`, 45개 모두 `played:false / rating:null`, 박자 -3·정지, 결과 닫힘, 판정 문구 공백, 현재 타격 '연주 대기', 다음 음 KICK + HIHAT, 시작 버튼 복구를 확인했다. 숨겨진 이전 결과 텍스트는 유지되며 다음 결과 때 갱신된다.

두 크기의 직접 연주 완주와 재도전 초기화는 통과했다. 가로 결과의 점수·콤보 표시 한계와 실제 폰·trusted 멀티터치·음향·지연·MIDI·마이크 미검증은 별개로 남는다. 기존 피아노 검증은 아래 C4 한 음·악보·Space 메트로놈·자동 연주 시작/정지 범위 그대로이며 이번 후속 작업에서 다시 실행하거나 전체 곡 완주로 확장하지 않았다.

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

후속 작업에서 실제 추가 실행한 검사는 `python3 docs/verification/mobile-drums/verify-followup.py`의 두 크기 직접 완주·재도전 검사, JSON 입력/판정 대응 및 PNG 크기 검사, `git diff --check`다. 위 빌드와 엔진 검사 통과는 기존 작업의 기록이며, 후속 변경은 문서·검증 증거뿐이므로 재실행하지 않았다. `followup-checks.txt`에 추가 검사 결과를 보존했다. 재현 코드의 최초 실행에서는 샌드박스 킥 직후 현재 타격을 '연주 대기'로 잘못 기대해 시작 전에 중단됐고, 그 기대값만 KICK으로 수정한 뒤 전체 두 크기 실행이 통과했다. 이는 제품 결함이나 완주 실패가 아니며 재도전의 '연주 대기' 검사는 그대로 유지했다.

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
| [followup-console.json](followup-console.json) | 후속 실행 후 재사용 탭의 누적 console, 드럼 샘플 디코딩 실패·합성음 fallback 경고; 크기별 분리 로그는 아님 |
| [checks.txt](checks.txt) | 실제 빌드·엔진 검사·공백 검사 출력 |

증거의 저장소 상대 경로는 `docs/verification/mobile-drums/`이다. 재현 시 실행 중인 Orca 페이지 ID를 `DRUM_AFTER_PAGE`, `DRUM_BEFORE_PAGE` 환경 변수로 지정하고, 전후 Vite 서버를 각각 준비한다. 최종 수정은 로컬 main 원본을 건드리지 않고 `git archive`로 만든 임시 기준 서버와 비교했다.

## 남은 한계

실제 폰, 실제로 들리는 음향과 출력 지연, 마이크 음역 감지, 전자드럼/피아노 MIDI 장치, trusted 멀티터치 제스처는 미검증이다. 브라우저 이벤트·판정 통과가 음향이나 MIDI 통과를 의미하지 않는다. 모바일 Safari/Android Chrome 실기기 호환성도 별도 확인이 필요하다. 844×390 결과 창의 점수·최대 콤보 안내 숨김은 미수정이며 위에 실제 표시와 DOM/엔진 관찰을 구분했다. 후속 실행 후 누적 console에는 5악기 샘플의 `EncodingError: Unable to decode audio data` 및 합성음 fallback 경고가 있으며, 실제 소리의 정상 여부를 청취 검증하지 않았다. 병합과 공개 배포는 수행하지 않는다.
