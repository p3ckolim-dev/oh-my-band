# 기존 gh-pages 배포 인계 — 현재 실행 금지

항목 125, 2026-12-19에 읽기 전용으로 확인했다. **배포 준비만 완료했으며 병합 커밋은 아직 받지 않았다.** 아래 배포/복구 명령은 맥꽁이의 병합 확인과 코디네이터의 별도 배포 지시 이후에만 실행한다.

## 확인한 기존 구성

- 저장소: `https://github.com/p3ckolim-dev/oh-my-band.git`, remote `origin`.
- Pages API: legacy branch build, source `gh-pages`, path `/`, status built.
- 게시 주소: `https://p3ckolim-dev.github.io/oh-my-band/`.
- 확인 시 배포 브랜치/최근 Pages build commit: `e5c5ad0a00054c518b99a0a085afd76378b93cab`.
- 확인 시 main: `c430b93188ba9a700f4f3cf3c3ac00d01614db37`.
- `vite.config.js`: base `/oh-my-band/`, outDir `dist`.
- package scripts: `build = vite build`, `predeploy = npm run build`, `deploy = gh-pages -d dist`.
- 설치된 기존 gh-pages 기본값은 remote origin, branch gh-pages, dest `.`, add false, push true, history true다. 별도 repo/branch 옵션 없이 dist 내용을 기존 gh-pages 루트로 게시한다. dist의 docs나 원본 저장소 전체를 게시하는 방식이 아니다. publish는 기존 게시 파일을 교체하므로 사전 SHA·내용 보존이 필요하다.
- 기존 원격 gh-pages tree는 index/assets/favicon/icons와 .gitignore이며 CNAME이나 별도 Pages custom domain 파일은 없다. 현재 개인 Git 설정·비밀값은 조회하거나 수정하지 않았다.

## 별도 지시를 받은 뒤의 검증/배포 순서

1. 맥꽁이가 전달한 **실제 병합 SHA**와 배포 승인을 먼저 확보한다. 추측한 SHA나 PR head를 대신 쓰지 않는다. 현재 작업 공간과 같은 저장소를 재사용하고 사용자 변경을 보존한다. `git fetch origin main gh-pages` 후 병합 SHA가 origin/main에 포함되는지 확인한다.
2. 병합본의 `src/`, `index.html`, `public/`, package/lockfile, Vite 설정을 검증한 PR 제품 트리와 비교한다. 병합본에서 변경됐으면 관련 검증을 다시 한다. 기존 브랜치/작업 트리 상태를 보존하면서 병합본을 준비하는 구체적인 Git 동작은 그때의 변경 여부에 맞춘다. 새 브랜치·환경은 만들지 않는다.
3. 배포 직전 `git ls-remote origin refs/heads/gh-pages`와 Pages build API를 다시 읽어 **그때의 이전 배포 SHA**를 기록한다. 현재 위 SHA는 과거 스냅샷일 뿐이다. `git archive`로 그 이전 gh-pages 트리를 로컬 복구용 아카이브에 보존하고 해시를 기록한다. 복구 아카이브는 public/dist에 두지 않는다.
4. 병합본의 기존 의존성을 사용해 `npm run build`, 기존 엔진 검사와 공개 allowlist/경로/라이선스/개인정보 검사를 수행한다. 배포원본은 오직 이 병합본에서 새로 만든 dist다. 예전 남은 dist를 그대로 쓰지 않는다. lockfile 변화나 설치 누락이 있을 때만 기존 `npm ci`로 맞춘다.
5. 기존 `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`로 production `/oh-my-band/`를 열어 5종 응답 바이트/해시·decode·화면 패드별 실제 샘플/출력을 검사한다. 정상 격리 console 경고 0, 필요 회귀와 저작자 링크도 확인한다. 병합본 SHA·dist 파일 해시·실행 범위를 새로 기록한다.
6. 위 검사가 끝나고 별도 배포 지시의 범위가 유효하면 기존 **`npm run deploy`**를 실행한다. 이 명령은 predeploy에서 build를 다시 수행하므로 최종 생성 dist가 검증본과 같은지 비교한다. 기존 gh-pages 대상과 `/oh-my-band/` base, package scripts, Pages 설정은 변경하지 않는다. main이나 PR 브랜치를 gh-pages로 직접 push하지 않는다.
7. 새 gh-pages SHA와 Pages build 상태·대상 commit을 확인하고, 실제 공개 주소의 캐시 갱신을 기다려 index 번들과 5 WAV의 실제 바이트/해시·MIME·decode 및 화면 패드 출력·정상 console을 재검사한다. HTTP 200 또는 Pages built만으로 성공으로 보고하지 않는다. 실제 청취/실기기를 하지 않았으면 계속 미검증으로 남긴다.
8. 최종 배포 SHA, 병합 SHA, 게시 파일 해시, 실제 공개 검사 결과와 한계를 코디네이터/맥꽁이에게 전달한다.

## 복구 순서

공개 검증에 실패하면 새 기능의 성공을 선언하지 않고 이전 배포 SHA·배포 직전 보존 아카이브를 기준으로 복구한다. gh-pages history를 강제로 되감거나 Pages 설정을 바꾸지 않는다.

별도 복구 승인 범위를 확인한 뒤 보존한 **이전 gh-pages 트리의 전체 게시 내용**을 public/dist 밖에서 복원해 그 폴더를 대상으로 기존 설치된 `./node_modules/.bin/gh-pages -d <복원한 게시 폴더>`를 사용하면, 기존 브랜치에 이전 내용을 되돌리는 새 게시 커밋을 만들 수 있다. 이 복구 명령에는 predeploy가 없어 새 소스를 다시 빌드하지 않는다. 아카이브에는 원래의 dotfile도 보존하되 기존 gh-pages 기본 dotfiles false의 동작과 당시 root 파일을 비교해 필요한 원래 메타데이터가 유지되는지 확인한다. 임의 파일이나 검증 로그를 포함하지 않는다.

복구 후에도 Pages build commit 및 실제 공개 index/assets/파일 해시를 이전 배포와 비교하고 알려진 기존 동작이 돌아왔는지 확인한다. 이전 배포 자체에는 이번에 고친 음원 오류가 있을 수 있으므로, 복구가 새 음원 기능의 통과를 뜻하지 않는다. 이 문서 작성 중 복구/배포 명령은 실행하지 않았다.
