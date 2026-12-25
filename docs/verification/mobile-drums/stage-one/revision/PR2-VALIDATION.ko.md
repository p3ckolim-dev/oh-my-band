# PR #2 검증 근거: 현재 정확도와 결과의 실제 재시작 안내

이전 공개 기준은 **`7477cbefa783d0a6353e3fcad660a7e7b5132ed9`**(제품 `a317e43ffbeabb6ba88349d89bfc8fcad5ae9aca`), 제품은 **`cfd6b9908393c6fc1569ff820e69b0f7ab2776bd`**다. 검토 범위는 보존한 `e84e399ae995375b910e961dce44fd801235d3c0`과 그 위 `cfd6b99` 두 커밋이다. **실제 source·기호/최소 DOM·보관 trusted 버튼 입력/색/화면 자료 범위의 독립 검토를 완료**했고 그 범위에서 새 수정요청 결함은 없었다. 실제 곡·장치·음향/FPS 검증이 아니며 PR OPEN 초안과 ready/마감/병합/배포 보류를 유지한다. 제품 SHA와 문서 SHA는 구분하고 문서 SHA는 PR 본문에 고정한다. 이번 게시 단계의 새 시험/build/browser/CI는 없으며 아래 기존60시험/build/audit/HTTP 자료를 재사용한다.

- `e84e399`: 현재 드럼 정확도는 이미 판정한 목표의 가중평균, 진행은 전체 목표 기준이다. 판정 전은 미판정이고 틀린 패드는 목표를 소비하지 않는다. 두 정확 타격은2/45·100%·200점이며 나머지를 모두 MISS로 마치면 기존 최종4%다. 최종 정확도·등급·점수·콤보·오답 이력은 유지한다. 결과의 적중과 판정 진행을 구분하고 큰 등급의 색과 고정 여백을 정리했다.
- `cfd6b99`: 재시작은 선택 마디가 아닌 현재 곡 전체의 처음이다. 일반 버튼은 ‘처음부터 다시 연습’, 템포에서 오답 이력이 있을 때의 대기 재시작은 ‘대기 모드로 처음부터’다. 대기 결과에서는 중복 버튼을 합치지만 교정 후100%의 복습 마디는 유지한다. 무실수·피아노 결과에는 일반 동작만 남는다. 재준비·초점 핸들러/판정/음악 자료는 바꾸지 않았다.
- 안정된 색의 부족한 부분만 기존 토큰으로 보완했다. 작은 등급 라벨은 dark3.41→6.50:1, light2.56→7.58:1이며, light 드럼 카드의 제목/통계는1.05→16.30:1이다. light 진행·정확도 숫자는4.17→16.30:1이다. 실제 computed 전경/배경을 alpha 합성하고 관찰한 관련 animation이 없는 표본을 사용했다. 보통 글자4.5:1/큰 글자3:1 기준으로 선택한 DOM 핵심색을 검사했으며 모든 Canvas 글자·그라디언트·스크린리더를 포괄한 접근성 인증은 아니다.

실제 source·기호/최소 DOM 시험은 **60/60 = 피아노35 + 기존 엔진5 + 드럼 목표9 + 현재 정확도/결과7 + 재시작4**다. build1회·public allowlist/sample hash/base/privacy audit와 보관16파일 HTTP 해시·범위 guard를 확인했다. 이전 e84의56시험/화면과 이번 새60시험/안정 화면의 대상을 구분한다. 단위 모형의 모든 timer가0이라고 하지 않으며, 대기 교정 사례에는 fake clock을 진행하지 않아 남은 기존150ms 박 표시 정리4개와 엔진 logic/frame 예약0을 구분했다.

390×844·844×390·1280×800, dark/light에서 실제 제품 HTML/CSS·결과 메서드를 사용한 전후 모의 화면을 확인했다. 오디오 생성 경계를 순수 무음 대역으로 대체하고 native 오디오·장치 API에 위임하지 않았다. 별도3회 trusted 버튼 클릭은 실제 App handler→startPractice→실제 엔진 loadSong을 실행해 같은 기호 곡 전체/진행0/미판정/시작 버튼 초점 복귀를 확인했다. 모의 결과에서 Tab/Shift+Tab 순환과 Escape 뒤 보이는 로비 첫 곡 초점도 확인했다. 실제 곡 완주·실제 마이크/MIDI·음향·물리 입력 지연/FPS·실기기 검증은 아니며 새 음악/음원을 생성하거나 재생하지 않았다.

| 같은 크기의 무음 표시 fixture | e84e399 이전 | cfd6b99 이후 |
| --- | --- | --- |
| 390×844 light 연주 HUD | ![이전](result-review/390-light-hud-before.png) | ![이후](result-review/390-light-hud-after.png) |
| 844×390 light 결과 | ![이전](result-review/844-light-result-before.png) | ![이후](result-review/844-light-result-after.png) |
| 1280×800 dark 결과 | ![이전](result-review/1280-dark-result-before.png) | ![이후](result-review/1280-dark-result-after.png) |

**현재 정확도의 수식 변경은 a317→e84, 위 이미지 비교는 e84→cfd의 재시작 문구/색상 변경**이다. 위 이미지는 실제 연주 완주의 새 화면이 아니라 같은 기호/모의 결과를 실제 표시 source에 공급한 비교다. 이전26PNG 중 테마 전환 직후와 안정 표본은 별도로 보존하며 새 안정 표본과 섞지 않는다. 화면 관찰/DOM 갱신은 paint·물리 터치→소리 지연이나 FPS 측정이 아니다.

[제품cfd 빌드 명세](drum-result-build-manifest.json)는 상대 경로16파일이다. 초기 HTML+entry+CSS **145387 B**, 전체 HTML/JS/CSS **679078 B**, CSS **55166 B**로 e84 대비 **+227/+227/+183 B**, 공개 제품a317 대비 **+576/+630/+270 B**다. 원문 정적 크기이며 압축/캐시 포함 전송량·새 readiness/준비 지연 실측이 아니다. 악보 지연 로딩과500kB 청크 경고, 기존1200ms 표시 정체/입력 전달 모형의 한계와 과거 제품별 성능 표본의 귀속은 유지한다.

[공개 제품a317 요약·이전 피아노/드럼 근거](https://github.com/p3ckolim-dev/oh-my-band/blob/7477cbefa783d0a6353e3fcad660a7e7b5132ed9/docs/verification/mobile-drums/stage-one/revision/PR2-VALIDATION.ko.md) · [공개 a317 명세](https://github.com/p3ckolim-dev/oh-my-band/blob/7477cbefa783d0a6353e3fcad660a7e7b5132ed9/docs/verification/mobile-drums/stage-one/revision/drum-target-build-manifest.json)


## 이전 공개7477cbe의 검증 기록

## 동일 드럼 목표의 반복 조회·쓰기 제거 — 제품a317e43

고정 제품은 **`a317e43ffbeabb6ba88349d89bfc8fcad5ae9aca`**, 기준 제품은 **`5dc0c9558fca935e2b743fd2cc7b36213b79d50c`**, 이전 공개 head는 **`361b6819b4722e67135cb00d71b6a69e0a314130`**다. 제품 SHA와 문서 SHA는 구분하며 문서 SHA는 PR 본문에 고정한다. 이 변경은 **실제 source·기호/최소 DOM·보관자료의 독립 검토를 완료**했고 그 범위에서 새 수정요청 결함은 없었다. 실제 브라우저·음향·장치·속도/FPS 검증은 아니다. OPEN 초안·ready/마감/병합/배포 보류를 유지한다.

- drumEngine의 played 상태가 바뀌는 정답·autoMISS·새 load에서만 목표를 다시 계산한다. 깨끗한 목표는 목록 조회 전에 반환하고, 첫 note id와 남은 types로 부분 동시 입력과 같은 패드의 새 목표를 구분한다. main은 연결된 패드 노드를 재사용하고 실제로 달라진 class/문구만 쓴다. target 제거는 hit/pressed의 active를 지우지 않는다.
- 기호2목표·25 ms clock의 warm-up/초기 표시 제외 **1000 ms·40 tick**에서 목표 callback은 **40→0**이다. **엔진 updateTarget 진입은40회 그대로**이며 flag 확인으로 반환한다. 목표용 noteList 방문120→0, 패드 query40→0·목록 방문200→0, target class API 호출200→0·문구 대입80→0이었다. 이는 source 호출 계수이며 실제 DOM paint/속도나 음향 지연 성과가 아니다.
- 다른 목록 탐색은 남는다. 같은 조건의 전체 noteList 방문은 대기200→80, 템포240→120이며 기존 clock·MISS·박 예약 검사를 제거하지 않았다. 실제 목표 callback에서는5개 노드 연결/상태 확인과 필요시 재조회가 남는다. hit 직전 동일 목표 처리도 줄었지만 상태가 바뀌는 모든 hit 비용이0이라는 뜻은 아니다.
- 부분 동시 입력 양순서·오답/autoMISS·연속 동일 패드 새 목표·다른 곡/empty/restart·노드 교체·모의 악기 전환·종료에서 표시와 판정·정확도·점수·콤보·타격/박 요청·결과 상태를 전후 대조했다. 실제 engine와 main의 callback/표시/타격 메서드를 실행한 기호·최소 DOM 모형이고 실제 Canvas·오디오·장치/UI 전환 전체를 통과시킨 것은 아니다.
- 기존 **49/49 = 피아노35 + 기존 엔진5 + 드럼 목표9** source 시험과 build/audit·보관16파일 HTTP/guard를 재사용한다. 독립 검토는 관련 드럼9시험과 전후 기호모형·자료 연결을 확인한 범위다. 이번 게시 단계에서 새 시험/build/browser/CI는 실행하지 않았다. 피아노35의 범위와 이전80 ms 교정·1200 ms 정체 한계를 새 드럼 실측으로 바꾸지 않는다.

[제품a317 드럼 빌드 명세](drum-target-build-manifest.json)는 검토한 원본16파일이며 SHA256은 **`4a67fe43bcfac93b295e5edd1d951cd1a9c7cc15fb25d990f6cc805f25fed8dc`**다. 초기 HTML+entry+CSS **144811 B**, 전체 HTML/JS/CSS **678448 B**, CSS **54896 B**로 제품5dc 대비 **+210/+540/0 B**다. 정적 파일 크기이며 전송량·새 준비시간이나 실제 지연 측정이 아니다. 새 실제 브라우저/기기/음향/FPS 검증은0회이며 악보 지연 로딩과500 kB 청크 경고를 유지한다. 아래 피아노 명세·비교 이미지·과거 드럼 근거는 원래 고정SHA 링크로 보존한다.

## 이전 공개361b681의 피아노 안내 — 제품5dc0c95

고정 제품은 **`5dc0c9558fca935e2b743fd2cc7b36213b79d50c`**, 기준 제품은 **`b3be83bde7f4b489eb7026f538277372069ecbc3`**, 이전 공개 head는 **`b852e36b7ea18b6f402c6b7f9d97ccdfc907e635`**다. 제품 SHA와 공개 문서 SHA는 구분하며 문서 SHA는 PR 본문에 고정한다. 이 변경분의 **source·기호·최소 DOM·보관자료 범위 독립 검토를 완료**했고 그 범위에서 새 수정요청 결함은 없었다. 실제 브라우저·기기·음향·FPS 성과가 아니다. PR은 초안이며 ready 전환·1단계 마감·병합·배포는 보류한다.

- 판정 timer가 진행하고 frame이 늦는 기호 A/A·A/B 모형에서, 기준은 index 1에 도달해도 진행 0/2·이전 다음 음·주황 건반을 유지했다. 후보는 **다음 기한을 먼저 예약한 뒤** 진행·다음 음·주황 건반을 최신 index에 맞춘다. 실제로 누른 현재 음 문자열과 active/correct/wrong 표시는 유지한다. 같은 높이 새 구간은 진행만 바뀌고 목표색을 불필요하게 다시 쓰지 않는다.
- 무거운 SVG 탐색·치수 읽기·강제 reflow·스크롤·커서 배치는 최신 frame에 남겼다. 최소 안내 경로의 geometry/scroll/SVG 조회는 모형에서 **0회**였다. 뒤늦은 frame은 같은 최신 목표의 SVG와 필요한 화면 밖 건반 노출만 처리한다. 옛 timer/frame, 입력·BPM이 먼저 기한을 넘는 경우, 여러 구간 전진·정지·재시작·종료를 대조했다.
- 제품 변경은 `main.js`, `sheetMusic.js`, `pianoRoll.js`의 **43줄 추가·23줄 삭제**다. main의 공유 통계와 제목 caption에는 **값이 같으면 text/class/style을 다시 쓰지 않는 guard**도 포함된다. 피아노 전용 변경이라고 공유 callback의 변경을 숨기지 않는다. 드럼 engine/audio와 드럼별 기능은 이 제품에서 바꾸지 않았다.
- **35/35는 피아노 판정·대기/빠른 입력/mic 보호·최소 안내 관련 source 시험 범위**다. 전체35시험·최종 build 1회·public audit·보관16파일 HTTP/guard는 기존 고정 자료를 재사용하며, 독립 검토는 관련 cue9시험과 전후 기호/DOM 모형·보관자료를 확인한 범위다. 실제 main의 callback 리터럴/안내 메서드와 PianoRoll을 실행했고, 실제 App 전체 초기화·장치 입력·모달 하드웨어 종료를 통과시킨 것은 아니다. 이번 게시 단계에서는 새 시험·build·browser·CI를 실행하지 않았다.
- 같은 가상 표시 비용 80 ms의 오답 교정은 기준/후보 모두 **2/2·100%, 2200 ms 결과 1회·잔여 예약 0**을 유지했다. **1200 ms 정체 모형은 전후 모두 0%**이며, 실제 실행 기회나 입력 전달 자체가 막힌 동안의 응답을 고쳤다고 하지 않는다. 가짜시계/DOM/호출수는 실기기 속도·음향 지연·paint/FPS 성과가 아니다.
- 제품5dc의 새 브라우저 시행은 **0회**다. 이전118/b3의 무음 C4 trusted 입력과 한 번씩의 합성 교정 자료는 그 제품의 내부 근거이며 5dc 새 실측으로 쓰지 않는다. 실기기·실제 터치/pressed 수명·마이크/MIDI·청취·물리 출력 지연·foreground/저사양 FPS·실제 ABC layout/paint는 미검증이다. direct 후 280 ms 안의 같은 높이 독립 mic도 반향과 구분하지 못해 억제될 수 있는 기존 한계를 유지한다.

[제품5dc 빌드 명세](https://github.com/p3ckolim-dev/oh-my-band/blob/361b6819b4722e67135cb00d71b6a69e0a314130/docs/verification/mobile-drums/stage-one/revision/piano-review-build-manifest.json)는 검토한 원본16파일이며 SHA256은 **`5c399f78d8fd0213dad68a694f69fc172d9c0843df282a692dddfce6a2db36ce`**다. 초기 HTML+entry+CSS **144601 B**, 전체 HTML/JS/CSS **677908 B**, CSS **54896 B**로 제품b3 대비 **+358/+774/0 B**다. 정적 파일 크기이며 압축/캐시 포함 전송량이나 새 준비시간 실측이 아니다. 악보/abcjs 지연 로딩과 500 kB 초과 경고는 유지한다. 이전 명세·비교 이미지·드럼 근거는 아래 고정 SHA 링크로 보존하며 새 촬영이나 이 제품의 새 드럼 검증으로 표시하지 않는다.

## 이전 공개 b852e36의 피아노 템포·도움말 기록

고정 제품은 **`b3be83bde7f4b489eb7026f538277372069ecbc3`**이며, 이전 공개 head는 **`c29fb498a80101ccf8fbf99cf06d70bb3df532f8`**(제품 `95ef14d`)다. 이 변경분은 **source·최소 DOM·기호 모형·보관자료 대조 범위의 독립 검토를 완료**했으며, 해당 범위에서 새 수정요청 제품 결함은 없었다. 실제 브라우저 표시 통합·장치·음향·FPS 검증을 뜻하지 않는다. 제품 SHA와 공개 문서 SHA는 구분하며, PR 초안과 ready 전환·1단계 마감·병합·배포 보류를 유지한다.

| 제품/시험 커밋 | 변경 |
| --- | --- |
| `f6ea654` | 건반 첫 접촉 동작과 맞지 않는 터치 좌우 밀기 안내를 제거하고, 화면 밖 목표의 자동 표시를 안내 |
| `118f46c` | BPM 변경 때 구간의 득점 잠금·경과율·시도를 보존하고, 절대 판정 기한과 표시 작업을 분리 |
| `5f290c5` | 같은 구간 채점만으로 목표·커서를 다시 그리지 않고, BPM 변경은 현재 커서 위치에서 남은 이동을 이어감 |
| `b3be83b` | 실행 중 안정된 SVG 음표 목록을 채점·목표 표시에서 재사용하고, 정지·재시작 때 비움 |

- `118f46c`의 기호 2구간(각 600 ms, 시작 1000 ms), 오답 1520 ms → 정답 교정 1580 ms → 다음 정답 1770 ms, frame 16 ms, 목표 표시 가상비용 80 ms 조건을 대조했다. 기준은 같은 목표를 다시 그려 교정 입력이 1616 ms에 전달되며 **50%**, 후보는 동일 비용·입력 순서에서 **2/2·100%, 2200 ms 결과 1회·잔여 예약 0**이었다. 비용을 제거하거나 실제 표시 메서드를 우회한 진단을 제품 근거로 쓰지 않았다.
- 실제 mark·highlight·커서·스크롤·PianoRoll 목표 메서드를 최소 DOM에서 실행했다. 위 80 ms 조건의 목표 호출은 **4→2**, SVG 음표 목록 조회는 **7→1**이며, **종료 대상 조회는 전후 별도 1회**다(전체 SVG query 8→2). 커서 초기 배치·reflow는 4→2, target callback은 최종 null을 포함해 5→3이다. 오답→정답→다음 정답 표식 3회·시도 2회·클릭 요청 2회·결과 1회는 유지했지만, **stats callback은 5→6**으로 서로 다르다.
- 정상 3구간의 목표 호출 순서는 0,0,1,1,2,2→0,1,2가 됐다. 같은 음의 새 구간도 누락하지 않으며, BPM 변경은 현재 보간 위치에서 기존 목적지로 이어간다. 구간 잠금·경과율·분모·정지·재시작·취소된 frame과 렌더 후 SVG 목록 교체 경계도 source·기호·최소 DOM 범위에서 확인했다.
- 기존 최종 source 시험 **26/26**, production build, 공개 allowlist·sample hash·base/privacy audit, 보관 16파일 HTTP 바이트·해시 대조를 재사용한다. 이번 공개 반영은 문서 정적 검사이며 **새 시험·build·CI는 실행하지 않았다.** 실제 mic·MIDI·오디오 객체 생성·재생도 하지 않았다.
- **1200 ms 표시 정체는 전후 모두 0%**다. 세 구간을 집계하고 지난 클릭 1개를 생략했지만, 입력이 2216/2216/3432 ms에 늦게 전달돼 결과는 3432 ms였다. 입력 의도 시각으로 소급 채점하거나 구간을 삭제하지 않는다. CSS left 보간·가상비용 모형은 실제 paint·음향·입력 지연 성과가 아니다.
- **이 문서의 검증 시점은 후속 실제 브라우저 관찰 전**이다. 이 시점의 새 브라우저 입력·성능 측정은 0회이며, 기존 visibility/focus 준비 실패와 겹친 표본을 개선 성과에 포함하지 않는다. 실제 기기·제스처·음향·물리 지연·foreground/저사양 FPS·새 readiness는 미검증이다. direct 후 280 ms 안의 같은 높이 독립 mic도 반향과 구분하지 못해 억제될 수 있다. `9d0143b`의 31.2→74.7 ms와 `323a90e`의 10표본은 해당 과거 SHA에만 귀속된다.

[이전 제품 b3be83b 빌드 명세](https://github.com/p3ckolim-dev/oh-my-band/blob/b852e36b7ea18b6f402c6b7f9d97ccdfc907e635/docs/verification/mobile-drums/stage-one/revision/piano-review-build-manifest.json)는 검토한 16파일 정적 원본이며 SHA256은 **`8ebad7eed40bcc874dc6ee3879033a335ac2f4a449f22c2b8fe08be792bf4f7f`**다. 초기 HTML+entry+CSS **144243 B**, 전체 HTML/JS/CSS **677134 B**, CSS **54896 B**이며, `118f46c` 대비 0/+1104/0 B, `95ef14d` 대비 −2/+3992/0 B다. 압축·캐시를 포함한 전송량이나 새 준비시간 실측이 아니다. 악보 모듈 지연 로딩과 500 kB 초과 경고는 유지된다. 아래 비교 이미지는 `cc43bfb`→`635bab3`이며 최종 제품의 새 촬영이 아니다. PC framing 제외와 기존 드럼 근거의 제품별 범위를 유지한다.

## 이전 공개 제품95ef14d의 변경과 검증 범위

이전 공개 기록은 이전 공개 기준 **`3a7d15d2d609e01d8e95e5eebfc930d735a833dc`**에서 검증 제품 **`95ef14d557aa29a40b1245cc159177b24350e539`**까지의 변경과 근거를 구분한다. 제품 SHA와 이 문서를 담은 문서 전용 커밋 SHA는 별개이며 문서 SHA는 [PR #2 본문](https://github.com/p3ckolim-dev/oh-my-band/pull/2)에 고정한다. PR은 초안이며 ready 전환·1단계 마감·병합·배포는 보류한다.

승인받아 이어 온 변경 범위는 피아노 첫 화면과 관련 입력 결함, 대기 모드의 요청/표시 경계다. 이전 공개 기준 이후 제품 변경과 이유는 다음과 같다. 중간 커밋도 보존하며 제품95ef14d를 기준으로 검토한다.

| 제품/시험 커밋 | 변경과 이유 |
| --- | --- |
| `e33e3c5` → `2a2639b` → `323a90e` | 작은 화면에서 다음 음·읽을 수 있는 악보·건반을 함께 배치하고 중복 로비/설명을 줄임. 중간 ABC 헤더·악보 정렬 문제를 후속 커밋에서 보완 |
| `6da09bf` | 작은 가로 악보의 템포 표식 잘림 보완 |
| `635bab3` | 모바일 메트로놈 단어와 44px 버튼 영역, 이미 보이는 인접 건반의 불필요한 스크롤 보완. 중복 CSS 선언 정리 |
| `e212f4b` | 자동 스크롤 후 다른 입력의 건반을 mouseup이 종료하지 않도록 마우스 입력 객체 소유권 보존 |
| `c4c29df` | 직접/MIDI 입력과 마이크 신호 구분, 빠른 별도 입력 허용, 무시한 마이크 중복의 시도수 부작용 제거. 되먹임 보호는 아래 후속과 함께 검토 |
| `ba9ea23` | 대기 메트로놈의 절대 기준시각·표시 callback·취소 분리. 너무 늦은 박의 근접 요청은 아래 후속으로 보완 |
| `5ed28b4` | 직접 건반 뒤 같은 높이 mic 재검출을 높이별 이력으로 280ms 미만에 무시. 다른 건반 입력·오답·재시작 경계 보완 |
| `95ef14d` | 반 박 이상 늦은 대기 요청을 생략하고 다음 정시 박·강박 순번 보존 |

마지막 두 변경의 기준은 `ba9ea23b3f43bd0b51c21904e2d3144814104332`다. 변경분 시험 **14/14**, 최종 production build, 공개 산출물 allowlist·기존 sample hash·base/privacy 검사와 16파일 바이트/해시 대조의 기존 통과 근거를 재사용한다. 실제 source를 읽는 시험과 기호 목표/가짜 시계/소리 호출 기록 대역을 사용했으며 실제 AudioContext·소리·마이크/MIDI 장치 접근은 하지 않았다. 95ef14d 변경분의 독립 검토는 **source·기호 모형·보관자료 대조 범위**에서 수행됐고 이 범위의 새 수정요청 결함은 없었다. 이를 실제 trusted 입력·마이크·음향·장치·FPS의 새 통과 판정으로 확대하지 않는다. c29fb49 문서 반영 당시에는 새 시험·build·브라우저 실행 없이 정적 내용·경로·해시·diff만 확인했다.

- 직접 A 뒤 같은 높이 mic A의 80/279ms 재검출은 추가 시도·오답·득점0이었다. 280ms 밖, 다른 높이 mic, mic 뒤 direct, 빠른 direct 재타격과 독립 MIDI 입력은 유지했다. 직접 오답이나 이미 득점한 구간에서 다시 생성 요청한 음도 보호한다. 반향과 구별할 수 없어 **280ms 미만의 같은 높이 독립 mic 입력도 억제될 수 있다.**
- 120BPM 모형의 500ms 예약을999ms에 실행한 기준은 요청0/999/1000ms였고 후보는0/1000ms다. 최소 간격은1→500ms이며 다음 정시 박을 중복 실행하지 않았다. 반 박 경계·강박·긴 지연·정지/BPM 취소도 모형으로 확인했다. 80ms 표시비용 모형은 계획6초/grid13개에서 전후13요청·요청오차0이었다. 999ms 사례와 이 모형은 일반적인 실측 성능·실제 음향 예약/출력 지연·FPS 성과가 아니다.
- 1200ms 표시비용 모형은 계획grid13개 중 전후 **요청5개**다. 기준은 지나간 grid 생략5개와 끝 미관찰3개, 수정은 생략6개와 끝 미관찰2개로 나뉜다. 최대/마지막 요청오차는432/364→216/0ms지만 모형 stopAt은6080→6216ms로 다르며, 끝의 미관찰 요청을 오차0이나 성공 실행으로 계산하지 않는다.
- 새 브라우저 비교는 준비 조건 불일치로 **측정0회**였다. 이전에 서로 겹친 브라우저 표본은 성능 결론에서 제외한다. 실제 소리/장치·물리 터치 지연·foreground/저사양 FPS·새 readiness는 미검증이다. 기존 피아노 준비시간 31.2→74.7ms는9d0143b의 과거3표본이고, `323a90e`의 별도10표본도 해당 SHA의 근거로 유지한다.

[검증 제품의 빌드 명세](https://github.com/p3ckolim-dev/oh-my-band/blob/c29fb498a80101ccf8fbf99cf06d70bb3df532f8/docs/verification/mobile-drums/stage-one/revision/piano-review-build-manifest.json)는 정적 파일 크기/해시 원본이다. 초기 HTML+entry+CSS는 **144245B**, 전체 HTML/JS/CSS는 **673142B**, CSS는 **54896B**다. `ba9ea23` 대비 초기0B·전체+162B·CSS0B이며, 아래 원래 공개 후보 대비 각각+4775B·+5985B·+4051B다. 압축/캐시를 포함한 실제 전송량이나 새로운 준비시간 측정으로 해석하지 않는다. 지연 악보 청크의500kB 초과 경고도 남는다.

### 재사용한 비교 화면 후보

아래 이미지는95ef14d에서 새로 촬영한 화면이 아니다. 이전은 `cc43bfb`, 이후는 **`635bab3b47056f83c5d3ba7e6eafe3348e6e2379`**의 첫 준비 캡처다. 이후 CSS/HTML은95ef14d와 같아 첫 화면 배치 비교에 재사용하며, 이번 판정·대기 요청 수정이나 실제 장치/음악 통과를 증명하지 않는다. PC 캡처는 상단 framing 차이로 공개 비교에서 제외했고 해당 이전 SHA의 기록만 유지하며 새 관찰로 바꾸지 않는다.

| 크기 | 이전 cc43bfb | 이후 635bab3 |
| --- | --- | --- |
| 390×844 | ![390 이전 첫 준비](https://github.com/p3ckolim-dev/oh-my-band/blob/c29fb498a80101ccf8fbf99cf06d70bb3df532f8/docs/verification/mobile-drums/stage-one/revision/piano-review/390-before.png) | ![390 이후 첫 준비](https://github.com/p3ckolim-dev/oh-my-band/blob/c29fb498a80101ccf8fbf99cf06d70bb3df532f8/docs/verification/mobile-drums/stage-one/revision/piano-review/390-after.png) |
| 844×390 | ![844 이전 첫 준비](https://github.com/p3ckolim-dev/oh-my-band/blob/c29fb498a80101ccf8fbf99cf06d70bb3df532f8/docs/verification/mobile-drums/stage-one/revision/piano-review/844-before.png) | ![844 이후 첫 준비](https://github.com/p3ckolim-dev/oh-my-band/blob/c29fb498a80101ccf8fbf99cf06d70bb3df532f8/docs/verification/mobile-drums/stage-one/revision/piano-review/844-after.png) |

이번 문서 반영은 이 문서의 추가 요약, 빌드 명세와 위 이미지4개뿐이며 내부 원문은 포함하지 않는다. 도움말/취소·입력 해제·결과 흐름의 이전 검증은 해당 제품/영역의 근거로 재사용하고, 드럼 재실행·전체곡/전체 벤치마크·합주/무대/PWA·다른 모드 시계 변경은 이번 범위가 아니다. 터치 도움말의 좌우 밀기 안내와 실제 건반 제스처의 일치 여부는 직접 검증 근거가 확인되지 않아 다음 검토 범위로 남긴다.

## 이전 공개 후보와 근거

이하 내용은 이전 공개 기준 문서 **`3a7d15d2d609e01d8e95e5eebfc930d735a833dc`**와 당시 제품 **`cc43bfbab9455240d4f4d884a9953ad2e538d9f2`**의 고정 근거다. 이전 제품 커밋 `010644196b412994585a743499ced055616d0036`을 보존하며, 둘 사이 제품 변경은 결과창 action 버튼의 transition-property에서 visibility를 제외한 CSS 한 줄이다. 당시 문서 커밋은 이 요약과 [cc43bfb 빌드 명세](https://github.com/p3ckolim-dev/oh-my-band/blob/c29fb498a80101ccf8fbf99cf06d70bb3df532f8/docs/verification/mobile-drums/stage-one/revision/cc43bfb-build-manifest.json)만 추가했고 제품 diff는0이었다. 아래 실제 입력/측정 범위를95ef14d의 새 실행으로 재표기하지 않는다.

`0106441`은 지연 악보 import 중 홈 취소가 이전 곡 진입보다 우선하도록 요청을 무효화하고, 결과창 Escape를 열린 overlay의 단일 경로에서 처리한다. 표시·배경 inert·동기 초점 이동의 중복 경로도 정리했다. `cc43bfb`는 그 JS를 유지하고 결과창 버튼의 전환 속성만 배경색·글자색·테두리색·그림자·필터·변형으로 한정한다.

## 분담한 실제 입력 검증

같은 후보·844×390 모바일 모의 크기·기본 8비트 곡·대기 모드에서 기존 Orca Chromium의 trusted mouse 입력을 사용했다. 내부 hit/finish 호출, 게임 시계 변경, DOM 합성 연주, 초점 함수 패치·강제 주입은 사용하지 않았다. 실제 손가락 터치나 청취 검증으로 해석하지 않는다.

| 담당과 시행 범위 | 결과 |
| --- | --- |
| 구현 Flow1, 기존 문서의 중단된 0/45 세션을 재시작 없이 이어가기 1회 | 패드 45회 각각 진행·콤보 +1, 점수 +100, PERFECT. 45/45·100%·4500점·최대 콤보 45. 첫 키/추가 클릭 전 retry focusin·visible·connected/enabled·inert=false와 문서 visible/hasFocus를 확인했고, 후속 rAF 관찰과 별도 시간 표본에서도 초점 유지. 첫 키 Escape로 보이는 로비 첫 곡에 초점 복귀, 배경 inert 해제 |
| 독립 Flow2, 별도 결과 준비 및 경계/재도전 흐름 1회 | 별도 trusted 패드 45회로 45/45·100%·4500점. 실제 Tab/Shift+Tab 양방향 경계 순환에서 배경 탈출 없음. Enter 재도전 뒤 보이는 시작 버튼으로 초점 복귀. 이후 실제 Tab으로 다른 패드에 이동한 뒤 약 9.6초의 관찰 범위에서 닫힌 모달의 늦은 초점 침범 없음 |

Flow2는 Flow1의 자동 진입·첫 Escape 검사를 반복하지 않았다. 구현자는 Flow2를 중복 실행하지 않았다. rAF는 렌더 기회의 관찰이고 시간 표본과 구분하며, paint 완료나 FPS 증거로 사용하지 않는다. computed-style 읽기의 style flush 가능성은 남는다. 늦은 초점 침범의 영구 부재나 모든 모달·기기·비동기 조합을 주장하지 않는다.

## A/B와 중단 이력의 구분

보관 CSS와 결과창 마크업·배경 inert·동기 focus 순서를 재사용한 최소 예제에서 A/B를 각 1회 열었다. 스타일시트 로드·computed hidden·배치 상자·전환 설정을 확인한 후 같은 입력 순서를 사용했다. 실제 클릭의 열기 전부터 첫 키 전까지 두 조건 모두 문서 visible/hasFocus였다. A는 transition-property:all에서 버튼 hidden과 자동 진입 실패, B는 visibility를 제외한 유일한 선언 차이에서 즉시 visible·focusin 및 초점 유지를 보였다. 단일 전환 속성 조건의 차이를 지지하지만 이전 실패의 모든 브라우저 원인을 확정하지 않는다.

앞선 rAF 준비 timeout은 A/B 열기 전, 경로 정규화 guard의 404는 제품 로드 전, 목표 일반 문자열의 JSON 파싱 오류는 첫 패드 입력 전에 중단된 검증 도구 이력이다. 이 표본들은 제품 완주 실패나 이후 성공 표본으로 바꾸지 않았다. 파싱 중단 문서는 상태를 먼저 대조한 뒤 Flow1에서 이어갔으며 새 곡으로 재시작하지 않았다. 이전 실패 원문은 보존하고 여기에는 결론만 요약한다.

## 빌드 수치와 이전 성능 측정

후보 `cc43bfb`의 보관 production build 16파일 명세를 재사용한다. 초기 본문은 HTML 35514 + entry JS 53111 + CSS 50845 = **139470 B**, 지연 청크를 포함한 전체 HTML/JS/CSS는 **667157 B**다. 이는 파일 원문 크기이며 HTTP 전송량이나 새로운 준비 지연 실측이 아니다. 후보의 새 초기 전송·악기별 추가 전송·readiness 벤치마크는 미측정이다. 기존 HTTP 사전 대조에서는 16파일의 응답 bytes/hash, 실제 드럼 문서에서는 HTML·CSS·entry·드럼 모듈·5샘플의 10응답 바인딩을 확인했다. 피아노 청크가 그 문서에 로드됐다고 주장하지 않는다.

아래 표는 **이전 제품 `9d0143bd20be076018137e259a990fd55c19076c`** 및 기준 `cafb56c4939c5d586be2f30df0d580c7348b80c7`의 기존 측정이다. 이전 공개 근거 SHA는 `1f8465c99e6b9958bf018a57012ef72eb82aaa70`이며 [당시 기록](https://github.com/p3ckolim-dev/oh-my-band/blob/1f8465c99e6b9958bf018a57012ef72eb82aaa70/docs/verification/mobile-drums/REPORT.ko.md)에 대응한다. 이 수치를 `cc43bfb`의 새 측정으로 재표기하지 않는다.

| 기존 측정: 같은 조건 3회 | cafb56c 기준 | 9d0143b |
| --- | ---: | ---: |
| 초기 HTML+entry JS+CSS 원문 B | 644602 | 138421 |
| 관찰 초기 전송 B | 645502 + 외부 미상 | 139321 |
| 초기 요청 수, navigation 포함 | 4 | 3 |
| 드럼 선택 추가 요청 / 본문 B | 5 / 3266480 | 7 / 3280407 |
| 피아노 첫 곡 추가 요청 / 본문 B | 0 / 0 | 1 / 513691 |
| 드럼 decode 준비 중앙값 | 85.2 ms | 66.1 ms |
| 피아노 악보 준비 중앙값 | 31.2 ms | 74.7 ms |

조건은 no-store·무압축 로컬 HTTP, CPU·네트워크 제한 없음, 390×844 모바일 모의 크기, 새로 로드한 기본곡·대기 모드·90 BPM, 각 3회다. 드럼 readiness는 trusted 악기 선택 pointerdown→5 sample decode 완료, 피아노는 첫 곡 pointerdown→악보 SVG 삽입이다. CLI 대기나 최소 인간 대기·최초 음향 출력 시간이 아니다. 전송은 Navigation/Resource Timing의 transferSize 합계이며 패킷 wire 총량이 아니다. 기준 외부 font CSS의 timing 제약에 따른 0은 실제 다운로드 0을 뜻하지 않고 외부 포함 총량은 미상이다. 페이지 timing 밖 browser chrome/favicon 트래픽은 포함하지 않는다. 피아노 중앙값 **31.2→74.7 ms 증가**도 유지하며 표본 3회로 일반적인 준비시간 개선을 주장하지 않는다.

## 재사용한 검사와 남은 범위

- 후보의 기존 build·엔진 5시험·공개 파일 allowlist/sample hash/privacy 검사는 통과한 실행을 재사용했다. 이번 공개 문서 반영에서는 새 시험·build·브라우저 입력 없이 정적 diff·공개 내용·경로·명세만 점검했다.
- `0106441`의 실제 HTTP 지연 홈 취소/악기 전환/중복 곡/실패 후 재시도·재진입 7사례는 같은 JS 영역의 기존 근거다. 이전 `9d0143b`의 피아노 native Space·음원 재시도 순서 역전·화면 겹침·복습 CTA·도움말·기존 악기 회귀는 해당 제품/검토 범위로 보존한다. 후보 전체 회귀를 새로 반복했다고 표현하지 않는다.
- BODY 초점에서 Escape만 누르는 별도 결과 흐름은 이번 Flow1/2 범위에 포함되지 않아 미검증이다. 실기기·청취·물리 터치→음향 지연·출력 drift/끊김·foreground/저사양 FPS·새 readiness·모든 장치 및 모달 조합도 미검증이다. 기존 단위시험의 시계/렌더 분리 확인을 실제 음향 성능 통과로 올리지 않는다.
- 드럼 WebAudio 시계/Canvas 분리는 기존 범위이고 피아노 시계·렌더의 추가 분리와 전체 상태 렌더 분리는 후속이다. 합주·선택 무대·PWA는 완료하지 않았다. 새 음악/효과음·외부 음원·무거운 라이브러리 추가는 없다.
