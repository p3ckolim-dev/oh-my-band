# 드럼 5종 샘플 디코딩 수정 및 병합 전 배포 준비

2026-12-19, 밴드꽁 **항목 125**. 같은 작업 공간·`fix/mobile-drum-pads`·PR #1에서 실행했다. 시작 시 로컬/원격 PR head는 모두 `cd37bcc7bb99ccd895d0d3bde5a428aad5a56eeb`였고 작업 트리는 깨끗했다. `DESIGN.md`, 기존 검증 보고서와 재현기를 읽었으며 저장소와 상위 디렉터리에 별도 AGENTS.md는 없었다. 기존 완주·화면 증거는 수정하지 않았다. 항목 122와 OMB-1은 과거 근거이며 이번 담당 연결이 아니다.

제품 수정 커밋은 **`ec9e03ed57228e717e83d54a3bb3223375b20dc0`**이다. 아래 브라우저 검사는 이 커밋과 동일한 제품 파일로 실행했다. 증거·재현기·보고서 추가 커밋에서는 제품 파일을 바꾸지 않는다. 최종 전달 SHA와 원격 PR head는 완료 인계 및 PR 본문에 기록한다.

## 원인 재현

기존 Vite 개발 서버 `http://127.0.0.1:5173/oh-my-band/`와 **수정 전 실제 production build**의 Vite preview `http://127.0.0.1:4173/oh-my-band/`에서 각각 재현했다. 과거 누적 console을 원인 증거로 대신 사용하지 않았다.

기존 `src/js/drumAudio.js`는 `https://raw.githubusercontent.com/ArunMichaelDsouza/javascript-30-drum-kit/master/sounds/` 아래 `kick.wav`, `snare.wav`, `hihat.wav`, `tom.wav`, `ride.wav`를 요청했다. 크래시에는 실제로 ride URL을 대응시켰다. 다섯 요청 모두 다음과 같았다.

- HTTP **404**, `Content-Type: text/plain; charset=utf-8`, 본문 **14바이트** `404: Not Found`.
- 전체 서명(hex) `3430343a204e6f7420466f756e64`. WAV의 RIFF/WAVE 서명이 아니다.
- SHA-256 `d5558cd419c8d46bdc958064cb97f963d1ea793866414c025906ec15033512ed`.
- HTTP 상태를 검사하지 않고 위 텍스트를 `decodeAudioData`로 보냈다. 양쪽 실행에서 `EncodingError: Unable to decode audio data` 5건과 기존 fallback 경고 5건이 발생했다.

각 **실제 요청 URL·최종 응답 URL·상태·MIME·길이·서명·해시·decode 오류**는 [before-dev.json](before-dev.json), [before-prod.json](before-prod.json)에 있다. 파일 확장자가 `.wav`일 뿐 응답은 오디오가 아니었다. 하위경로나 브라우저 WAV 지원 문제가 아니라 사용하던 외부 URL의 비오디오 404 응답이 직접 원인이다. 저장소 삭제/비공개 여부까지 추측하지 않는다.

## 수정과 음원 권리

외부 raw URL 의존을 없애고 `public/audio/drums/`에 5종을 포함했다. `import.meta.env.BASE_URL`을 적용해 개발과 production 모두 `/oh-my-band/audio/drums/{악기}.wav`를 요청한다. HTTP 실패는 상태·경로를 포함한 오류로 처리하며, 해당 악기의 버퍼만 제거하고 **기존 경고와 해당 악기 합성 fallback**을 유지한다. 정상 샘플은 기존 `AudioBufferSourceNode` 경로를 그대로 사용한다. 정상 연주를 합성음으로 대체하거나 경고를 숨기지 않았다. 크래시에는 실제 crash 녹음을 대응했다.

Salamander Drumkit, **Alexander Holm (Rytmenpinne)**의 녹음을 사용했다. 온라인 원문으로 [저작자 프로젝트](https://rytmenpinne.wordpress.com/sounds-and-such/salamander-drumkit/), [출처 미러 README](https://github.com/studiorack/salamander-drumkit/tree/8b6faa8847b4c02f4b5dd42c1836c28ffbe89d33), 미러의 LICENSE 및 SFZ 저작자 표시, [CC BY-SA 3.0 법률문](https://creativecommons.org/licenses/by-sa/3.0/legalcode)을 확인했다. 미러가 명시한 **Creative Commons Attribution-ShareAlike 3.0 Unported** 조건으로 재배포하고 법률문·저작자·출처·변환 표시를 함께 제공한다. 저작자 페이지의 2022-03-04 public domain 공지도 기록했으나 이번 배포는 명시적인 CC BY-SA 3.0 표시를 보존한다.

- 고정 원본 revision: `8b6faa8847b4c02f4b5dd42c1836c28ffbe89d33`.
- `crash1_OH_FF_1.flac` → crash, `hihatClosed_OH_F_1.flac` → hihat, `hiTom_OH_F_1.flac` → tom, `snare_OH_F_1.flac` → snare, `kick_OH_F_1.flac` → kick.
- 기존 macOS `afconvert -f WAVE -d LEI16 INPUT.flac OUTPUT.wav`로 **전체 길이**의 16-bit PCM WAV로 변환했다. stereo와 원본 sample rate(킥 44100 Hz, 나머지 48000 Hz)를 유지했다. 자르기·정규화·믹싱·효과·합성·손실압축은 없다.
- 원본 URL, 원본/결과 전체 SHA-256, 길이, 파일 대응, 변환 명령은 [manifest.json](../../../../public/audio/drums/manifest.json)에 있다. [ATTRIBUTION.md](../../../../public/audio/drums/ATTRIBUTION.md)와 LICENSE.txt도 공개 빌드에 포함한다. 드럼 로비 도움말에는 출처·저작자·라이선스 링크 한 줄을 추가했다. 다른 화면 배치나 게임 로직은 변경하지 않았다.

## 정상 응답·decode·실제 출력

기존 Orca 내장 Chromium과 기존 stdlib 검증기를 재사용했다. 새 도구·패키지·환경은 설치하지 않았다. **정상 dev, 정상 prod, 손상 주입, 복구 각각 새 브라우저 탭**에서 실행하여 console 이력을 격리했다. 문서별 관찰은 악기 선택 전에 시작하며 원래 fetch/decode/console/Web Audio 동작을 전달한다. 원래 console 경고를 삭제하거나 삼키지 않는다.

아래는 정상 개발 실행의 decode 결과다. production도 같은 응답 해시와 동일한 decode PCM 통계를 확인했다. AudioContext는 48000 Hz라 킥은 브라우저가 44100→48000 Hz로 리샘플한다. 모든 결과는 2채널이다.

| 악기 | WAV 응답 바이트 | decode frames | 길이(초) | 0이 아닌 PCM 값 수 | 직접 타격 출력 peak (dev / prod) |
| --- | ---: | ---: | ---: | ---: | ---: |
| crash | 2,212,480 | 552096 | 11.502 | 1040457 | 0.415052 / 0.415052 |
| hihat | 112,572 | 27119 | 0.564979 | 51087 | 0.366436 / 0.505631 |
| tom | 530,616 | 131630 | 2.742292 | 255177 | 0.638428 / 0.649724 |
| snare | 323,468 | 79843 | 1.663396 | 151611 | 0.574450 / 0.792511 |
| kick | 87,344 | 22652 | 0.471917 | 44855 | 0.594753 / 0.948326 |

전부 HTTP 200, `audio/wav`, RIFF/WAVE 서명이며 저장소 WAV와 길이·전체 SHA-256이 일치한다. 200만으로 통과시키지 않았다. 각 채널의 PCM을 실제 검사해 nonzero·peak·RMS를 기록했다. decode 완료 후 각 화면 패드를 Orca trusted 입력으로 한 번씩 직접 눌렀다.

실제 앱의 `decodeAudioData`가 반환한 **동일 버퍼 객체**를 WeakMap으로 추적했다. 해당 버퍼가 실제 `AudioBufferSourceNode.buffer`에 들어가고, 원래 `source.connect(context.destination)` 연결과 `source.start()`를 거쳤으며 context가 running인 것을 확인했다. 그 노드에 병렬 `AnalyserNode` 측정 가지를 붙여 실제 시간 영역 신호의 양수 peak와 nonzero frame을 측정했다. 원래 source→destination 연결을 바꾸지 않았다. 단순 DOM 이벤트·내부 play 호출 수·별도 OfflineAudioContext 출력만으로 통과한 것이 아니다. 브라우저 그래프 신호 측정이며, **사람이 실제 귀로 들었거나 물리 스피커 출력을 측정한 것은 아니다**. peak는 프레임별 측정 시점에 따라 달라지며 음량 교정값이 아니다.

근거: [after-dev.json](after-dev.json), [after-prod.json](after-prod.json). 각 파일에 실제 URL·바이트·해시·버퍼 통계·trusted 입력·노드별 연결·출력·격리된 native console을 포함한다. 정상 실행 각각 decode 성공 5, 샘플 버퍼 사용 5, decode/fallback 경고 **0**, error **0**, MIDI/마이크 호출 **0**이다. 모바일 모의 390×844의 입력은 `pointerType: mouse`, `isTrusted: true`다.

## 장애 주입과 정상 복구

[fault-snare-dev.json](fault-snare-dev.json)은 **검증기에서만** 스네어 응답을 HTTP 200, `audio/wav`인 `injected invalid audio` 22바이트로 바꾼 실행이다. 이 바이트의 해시·서명도 저장했다. 실제 decode가 실패해 기존 스네어 경고 **1건**이 native console에 남았다. 스네어만 sampleType 없는 기존 noise-buffer 합성 경로로 실행되어 nonzero 출력이 나왔으며, 나머지 4종은 각 정상 샘플 버퍼와 destination 연결·nonzero 출력을 유지했다. 즉 가짜 오디오 200 응답도 정상으로 판단하지 않는다.

파일이나 서버를 손상시키지 않았고 주입 코드도 제품에 없다. 별도 새 문서/탭에서 주입 없이 다시 실행한 [restored-dev.json](restored-dev.json)은 5종 샘플·decode 모두 정상, 경고/error 0으로 복구됐다. 정상·장애 console을 과거 누적 로그와 섞지 않았다.

## 실제 브라우저 회귀와 재사용 범위

- 새 390×844 모바일 모의 실행에서 기본 8비트 락, 90 BPM, 대기 모드를 화면 패드만으로 직접 완주했다. 샌드박스 킥 1회·의도적인 틀린 스네어 1회·곡 45회, 총 47건의 trusted 입력이며 내부 hit/finish 호출·게임 시간 조작·완주용 DOM 합성 입력·키보드 입력은 없다. 곡 45개 모두 PERFECT, S·100%·45/45·4500점·최대 콤보 45다. 의도적인 오타의 복습 마디 1이 결과에 남는 것도 정상이다.
- [song-evidence.json](song-evidence.json), [song-audio.json](song-audio.json)에 입력/판정·결과·재도전 및 47건 모두 실제 샘플 버퍼/destination/nonzero 출력 근거가 있다. 직접 재도전 후 진행·점수·콤보 0, 박자 -3·정지, 판정 공백·연주 대기·다음 KICK + HIHAT 복구를 확인했다. 결과/재도전 PNG를 직접 열어 확인했다.
- 새 데스크톱 실행의 S/D/J/K/Space가 각각 하이햇/스네어/탐/크래시/킥을 1회 처리했다. Enter 시작·정지와 정지 후 박자 유지도 통과했다. 별도 템포 무입력 45 MISS·0/45·마디 1/2/3/4·대기 재도전도 실제 시간으로 검사했다. MISS 검사는 연주 완주와 구분한다.
- 새 피아노 실행에서 기본곡 C4 직접 입력 0/42→1/42, 악보 SVG, Space 메트로놈 시작/정지, 자동연주 시작/정지를 확인했다. 추가 [piano-autoplay.json](piano-autoplay.json)은 자연 타이머로 4/42까지 진행하고 실제 피아노 음 60/60/67/67/69가 호출되며, 직접 정지 후 1.1초 동안 추가 진행/음 호출이 없는 것을 기록한다. 피아노 전체 곡 완주나 피아노 출력 그래프 측정/청취를 주장하지 않는다.
- [regression-evidence.json](regression-evidence.json)의 MIDI/마이크 호출은 0이다. 기존 합성 동시 touch 포인터 검사는 별도 `isTrusted:false` 근거로 남겼으며 실제 멀티터치 증거로 올리지 않는다.
- 이전 `cd37bcc`의 세 화면 레이아웃·가로/데스크톱 직접 완주·성공/MISS 결과 표시 근거는 상위 `REPORT.ko.md`와 `display-fix/` 등에 그대로 보존했다. 이번 제품 변경은 sampler·음원·로비 출처 링크이며 CSS·엔진·곡·피아노·화면 패드 배치·결과 생성 코드는 동일하므로 이 배치/표시 근거를 재사용한다. 가로/데스크톱 **새 완주나 새 레이아웃 행렬은 실행하지 않았다**. 이번 새 완주는 세로 모바일 모의다.

재현기 최초 회귀 준비에서 불필요한 모드 선택이 로비를 스크롤시켜 곡 클릭 지점을 sticky header가 가렸다. 그 준비 단계에서 중단됐으며 새 완주로 계산하지 않았다. 기본 wait 모드를 그대로 쓰도록 검증기 준비 동작을 바로잡은 뒤 위 전체 회귀가 통과했다. 제품 입력을 우회하는 클릭이나 내부 상태 조작은 추가하지 않았다.

## 빌드와 공개 내용 검사

`npm run build`, `node --test src/js/drumEngine.test.js` 기존 3개, `git diff --check`가 통과했다. [build.txt](build.txt), [engine-tests.txt](engine-tests.txt)에 출력이 있다. 기존 Vite 500 kB 청크 안내는 남는다. package.json·lockfile·Vite 설정·의존성은 변경하지 않았다.

[public-build-audit.json](public-build-audit.json)은 **실제 dist 전체 파일**의 경로·길이·해시 allowlist 검사다. index, JS/CSS 각 1개, 기존 favicon/icons, 5 WAV, 음원 ATTRIBUTION/LICENSE/manifest 총 13개만 포함했다. WAV 5개는 public 원본과 해시가 일치한다. docs·검증기·스크린샷·로그·테스트·소스맵·원본 FLAC·node_modules는 공개 산출물에 없다. 빌드 전체(오디오 바이트 포함)와 새 텍스트 증거에서 개인 홈 경로 및 일반적인 개인키/토큰 패턴을 검사해 발견하지 않았다. 비밀값을 조회하거나 개인 설정을 변경하지 않았다. 로비 출처 링크와 번들 샘플 경로도 모두 `/oh-my-band/`로 확인했다.

재현 코드는 상위 폴더의 `verify-audio.py`, `fetch-drum-samples.py`, `audit-public-build.py`다. 기존 `verify-browser.py`를 import하여 trusted 화면 입력·완주·회귀를 재사용한다. 현재 페이지 ID는 `DRUM_AUDIO_DEV_PAGE`/`DRUM_AUDIO_PROD_PAGE`로 지정할 수 있다. `baseline`은 수정 전 제품 소스에서 실행하는 모드이며, `playback`은 수정본의 새 탭 4개에서 정상·장애·복구를 실행한다. 원본 다운로드 재현은 기존 macOS afconvert가 필요하다.

## 리뷰와 배포 인계

PR의 외부 리뷰·리뷰 요청·댓글·자동 검사 등록은 확인 시 모두 없었다. 새 수정 요청이 없으며 리뷰 승인으로 보고하지 않는다. 자체 변경 검토와 위 로컬 검사는 완료했다. 별도 유료 리뷰나 새 작업자를 만들지 않았다.

[DEPLOYMENT.ko.md](DEPLOYMENT.ko.md)에 기존 Pages 설정·gh-pages 동작·병합본 검증·기존 배포·복구 순서를 기록했다. **병합, gh-pages push, npm run deploy, Pages 설정 변경, 공개 배포는 실행하지 않았다.** 맥꽁이의 최종 승인·병합 커밋 전달 및 코디네이터의 별도 배포 지시를 기다린다. 병합 전 PR head를 배포하지 않는다. 항목 125의 INTERNAL 기록은 이 보고서와 근거 경로를 코디네이터에게 전달한다.

실제 청취·물리 스피커·실기기·출력 지연·모바일 Safari/Android Chrome·trusted 멀티터치·실제 MIDI/마이크 장치는 미검증이다.
