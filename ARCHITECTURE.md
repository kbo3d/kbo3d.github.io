# 3D 프로야구 — ARCHITECTURE.md (16차 모듈 분리 기준)

> 기준 커밋: `3d35e17`(v0.15) → 16차 모듈 분리 커밋. **기능 0% 변경 · 순수 구조 분리·정리.**
> 원본 모놀리식 백업: `/workspace/backups/baseball-3d_before_16th_refactor.html` · git 태그 **`v0.15-monolith-backup`** (`git checkout v0.15-monolith-backup -- index.html` 로 즉시 원복 가능).

## 1. 한눈에 보는 구조

빌드 도구 없이 **정적 호스팅(Vercel / GitHub Pages)에서 그대로 동작**한다.
모든 JS는 **일반 `<script src>` + 전역 스코프 공유** 방식(ES module 아님 → `file://`·구형 웹뷰에서도 안전, 로드 순서 = 의존성 순서).
각 파일은 자기 독립적으로 `"use strict";`를 선언한다.

```
baseball-3d/
├── index.html                      27.2 KB  HTML 뼈대 + 오류 가드 + <script> 로드 순서 + boot() 1줄
├── ARCHITECTURE.md                 이 문서
├── assets/
│   └── styles.css                 149.4 KB  전체 CSS (원본 <style> 8블록 → ①~⑧ 섹션 주석으로 구분)
├── vendor/
│   └── three.min.js               589.3 KB  Three.js r128 (window.THREE)
├── data/                           순수 데이터 (의존성 없음 · 가장 먼저 로드)
│   ├── patch-notes.js               6.3 KB  PATCH_NOTES(v0.1~v0.15) + #pn-list 렌더
│   ├── teams-world.js              13.0 KB  TEAMS · 고교 104개교 · KBO 10 · MLB 30 · 팔레트 · 투수 이름 풀
│   ├── kbo-rosters.js              21.1 KB  KBO_KITS + KBO_ROSTERS (10구단 140명 실제 2026 로스터)
│   ├── kbo-full-roster.js          51.7 KB  KBO_FULL_ROSTER (10구단 전체 선수단 1,037명) — 18차
│   └── kbo-stadiums.js             15 KB    KBO_STADIUMS (10개 홈구장 프리셋) · KBO_CLUB_STADIUM · kboStadiumById/OfClub — 19차
│   └── signature-forms.js          18 KB    시그니처 타격폼 6종·투구폼 5종 델타(SIG_*) · KBO 실명 자동 매칭 · sigBatterFormFor/sigPitcherFormFor — 33차
├── engine/                         게임 엔진 (로드 순서 = 아래 표 순서)
│   ├── app-shell.js                12.5 KB  DOM 참조(canvas/$/ui) · WebAudio · 뷰포트/카메라 공유 상태 · 기본 상수/수식
│   ├── gameplay-sim.js             83.1 KB  시뮬 핵심: 상태 S · 투구 · 타격 · 물리 · 판정 · 볼넷
│   ├── fielding-play.js           109.2 KB  볼 인 플레이: 수비 AI · 송구/컷오프 · 포구/태그 · 주루 · 플레이 판정
│   ├── game-loop.js                12.1 KB  이닝/경기 종료 + 메인 tick(dt)
│   ├── core-scene.js               82.0 KB  Three.js 씬 · 절차 텍스처 · 챔피언스 필드 구장 · 파티클
│   ├── rigs.js                     31.7 KB  선수 모델(휴먼 리그) · 유니폼/등번호 · 머티리얼 공유 캐시/인스턴싱 풀
│   ├── poses-anim.js              134.6 KB  타자(마크 3) · 투수 · 포수 · 야수 · 주자 포즈/IK/애니메이션
│   ├── objects-camera.js           28.9 KB  엔진 오브젝트(공/궤적/존/조준선/링) · 방송 카메라 · RIGS 풀
│   ├── scene-sync.js               84.3 KB  매 프레임 씬 동기화 + 2D FX 오버레이(타이밍 링·ABS 판정)
│   ├── quality-boot.js             24.1 KB  그래픽 품질·FPS·자동 하향 · 엔진 부팅(setupScene/initEngine) · 입력 배선 · boot()
│   ├── rtts-defense.js             85.8 KB  RTTS 고정 포지션 직접 수비(이동·다이빙·포구·송구·수비 카메라 드래그)
│   ├── rtts-chance-highlight.js    63.4 KB  RTTS 찬스 전용 흐름(시뮬 스킵·도루 저지·기상) + 커리어 하이라이트 경기
│   ├── career-sim.js               32.0 KB  커리어 팀 오브젝트 · 투수 이름 순환 · 시즌/순위 시뮬 · 연봉/계약 · 커뮤니티
│   └── test-hooks.js               11.4 KB  검증용 window.__BB 훅 (전 모듈 로드 후 실행)
└── ui/                             화면/UI (DOM 조작 · 문자열 템플릿)
    ├── hud-comm.js                 18.6 KB  인게임 HUD · 배너/콜아웃 · KBO 문자 중계 · 추측 패드 · 구종 버튼
    ├── career-core.js              60.6 KB  커리어 상태/저장 · 스탯/성장/시즌 평가 · 오퍼/계약 · 결과 카드
    ├── career-hub.js               42.9 KB  커리어 허브 5탭(홈·훈련·순위/일정·병역·커뮤니티) 렌더 + 병역/훈련 규칙
    ├── title-ui.js                 24.5 KB  타이틀 화면 · 메뉴 · 설정/패치노트 모달 · 선수 설정 · 커리어 현황
    └── rot-button.js                5.0 KB  핸드폰 전용 화면 회전 버튼 · 자동 회전 토스트
```

전체 합계: **약 1,753 KB** (16차 이전 모놀리식 `index.html` 1,782 KB → 분리 후 `index.html` **27.2 KB** + 24개 파일).

## 2. 로드 순서 & 의존성 (index.html 하단 `<script>` 순서 고정)

| # | 파일 | 역할 | 의존(런타임) |
|---|------|------|------|
| 1 | `vendor/three.min.js` | Three.js r128 → `window.THREE` | — |
| 2 | `data/patch-notes.js` | 패치노트 데이터 + `#pn-list` 렌더 | `#pn-list` DOM |
| 3 | `data/teams-world.js` | 팀·클럽·팔레트·투수 풀 | — |
| 4 | `data/kbo-rosters.js` | KBO 키트·140명 로스터 (+ 로드 직후 `lineupObj` 후처리) | — |
| 4b | `data/kbo-full-roster.js` | KBO 10구단 전체 선수단 1,037명 경량 배열 (18차) | — |
| 4c | `data/kbo-stadiums.js` | `KBO_STADIUMS` 10개 홈구장 프리셋 · `KBO_CLUB_STADIUM` 구단→홈구장 · `kboStadiumById/OfClub` (19차) | — |
| 4d | `data/signature-forms.js` | KBO 시그니처 타격폼 6종·투구폼 5종 경량 델타 + 선수 자동 매칭 `SIG_BATTER_FORMS/SIG_PITCHER_FORMS/sigBatterFormFor/sigPitcherFormFor` (33차) | — |
| 5 | `engine/app-shell.js` | `canvas`·`$`·`ui`·사운드·`cam`·`W/H/DPR`·`GRAV`·`clamp/lerp/gauss` | — |
| 6 | `ui/hud-comm.js` | HUD·중계·구종 버튼 | app-shell (`ui`,`$`) |
| 7 | `engine/gameplay-sim.js` | `S`, 투구·타격·물리·판정 | teams-world, app-shell |
| 8 | `engine/fielding-play.js` | 수비 AI·송구·플레이 판정 | gameplay-sim |
| 9 | `engine/game-loop.js` | `finishHalf/finishGame/tick` | gameplay-sim, fielding-play, core-scene(`updateScoreboard3D`), hud-comm |
| 10 | `engine/core-scene.js` | 씬·텍스처·구장·파티클 (`T3`, `renderer/scene/camera3`, `mulberry32`) | three, app-shell |
| 11 | `engine/rigs.js` | `makeRig`, `bakeRigs`, 머티리얼 풀 | core-scene (`T3`, `toTexture`), app-shell |
| 12 | `engine/poses-anim.js` | IK·포즈·애니메이션 | rigs, core-scene (`T3`), app-shell |
| 13 | `engine/objects-camera.js` | `ENG`, 카메라, `RIGS`, `createRigs` | core-scene, rigs, poses-anim |
| 14 | `engine/scene-sync.js` | `syncEngine`, `drawFxOverlay` | objects-camera, poses-anim, gameplay-sim |
| 15 | `engine/quality-boot.js` | `QUALITY_CFG`, `perf`, `initEngine`, `initInput`, `boot`, `render` | 전 엔진 모듈 |
| 16 | `engine/rtts-defense.js` | RTTS 수비 본체 | gameplay-sim, fielding-play, objects-camera, scene-sync |
| 17 | `engine/rtts-chance-highlight.js` | RTTS 찬스 시뮬 + 하이라이트 경기(`hl*`) | rtts-defense, gameplay-sim, fielding-play |
| 18 | `ui/career-core.js` | 커리어 상태·성장·오퍼·결과 카드 | teams-world, gameplay-sim(`S`) |
| 19 | `ui/career-hub.js` | 허브 5탭 + 병역/훈련 규칙 | career-core, career-sim |
| 20 | `engine/career-sim.js` | 팀 오브젝트·시즌/순위·연봉·커뮤니티 | teams-world, kbo-rosters, career-core |
| 21 | `ui/title-ui.js` | 타이틀 메뉴·모달·현황 | career-core, career-hub, career-sim, game-loop, patch-notes |
| 22 | `engine/test-hooks.js` | `window.__BB` (+`.rtts`/`.hl`/`.career`) | 전 모듈 |
| 23 | `ui/rot-button.js` | 회전 버튼·토스트 (+`__BB.rot`) | test-hooks(`window.__BB`) |
| — | `index.html` 마지막 인라인 `<script>` | `try { boot(); } catch …` 1회 호출 | 전 모듈 |

**순서를 지켜야 하는 이유**
- 데이터 파일은 다른 파일의 최상위 초기화식(`let setupClub = CAREER_DEFAULT_CLUB.hs`, `TEAMS_BASE`, `KBO_ROSTERS` 후처리 등)이 로드 시점에 참조하므로 항상 맨 앞.
- `test-hooks.js`는 로드 즉시 모든 함수 참조를 잡으므로 **전 모듈 뒤**, `rot-button.js`는 `window.__BB`가 있어야 하므로 그 다음.
- `boot()`는 모든 `<script>`가 끝난 뒤 index.html 인라인 스크립트에서 호출된다.
- `quality-boot.js`(엔진 부팅/입력) 이후의 RTTS·커리어·타이틀 모듈은 `boot()` 시점에만 호출되므로 뒤에 와도 안전.

## 3. "이 기능은 어느 파일?" — 수정 위치 표

| 하고 싶은 것 | 고칠 파일 | 주요 함수 / 데이터 / 위치 |
|---|---|---|
| 타이틀 화면 문구·메뉴·설정 패널 | `ui/title-ui.js` (+ `index.html`의 `#panel-*` 마크업) | `initTitleUI`, `refreshTitleUI`, `openTitlePanel`, `renderCareerStatus` |
| 패치노트 항목 추가/수정 | `data/patch-notes.js` (맨 앞에 새 항목 + 이전 `latest:false`) (+ `index.html`의 버튼 `v0.15` 텍스트) | `PATCH_NOTES` |
| KBO 선수·등번호·스텟·구종 수정 | `data/kbo-rosters.js` | `KBO_ROSTERS[clubId].lineup / pitchers`, `KBO_KITS` |
| 고교 104개교 / KBO·MLB 구단 / 팀 컬러·팔레트 | `data/teams-world.js` | `CAREER_HS_TEAMS`, `CAREER_KBO_CLUBS`, `CAREER_MLB_CLUBS`, `CAREER_HS_PALETTE`, `TEAMS/TEAMS_BASE`, `PITCHER_POOL_*` |
| 투구 속도·구종 구속·arc(구종 책) | `engine/gameplay-sim.js` | `PITCH_BOOK`, `PITCH_ORDER`, `PITCH_RELEASE_A`, `computePitchVelocities`, `pitchBaseKmh` |
| AI 투수 구종 선택 / AI 타자 성향 | `engine/gameplay-sim.js` | `chooseAiPitchKey`, `releaseAiPitch`, `AI_APPROACHES`, `decideAiBatter` |
| 스윙 판정(타이밍·존·파울·헛스윙) | `engine/gameplay-sim.js` | `judgeUserSwing`, `swingWindows`, `predictCross`, `inZone`, `zoneCell`, `gradeFromPos` |
| 타구 물리(발사각·회전·비거리·홈런) | `engine/gameplay-sim.js` | `makeBattedBall`, `simulateBattedFlight`, `predictHR`, `startBattedBall`, `stepSpinAir` |
| 타자 폼(마크 3)·스윙/회수/배트플립 | `engine/poses-anim.js` | `STANCE`, `SWING_HC_K/BD_K/HL_K/HR_K`, `batterPoseAt`, `poseBatter`, `_finRootPose` |
| 투수 폼·투구 모션 | `engine/poses-anim.js` | `PITCH_ARM_R/L`, `PITCH_HIP_*`, `PITCH_FOOT_*`, `pitcherArm`, `posePitcher` |
| 포수·야수·주자 자세/달리기/다이빙 | `engine/poses-anim.js` | `poseCrouch`, `evalRunPose`, `poseFielder`, `ik2`, `poseArm`, `poseLeg` |
| 선수 몸(리그 메시)·유니폼·등번호 | `engine/rigs.js` | `makeRig`, `initSharedGeo/Mats`, `dressRig`, `bakeRigs`, `RIG_POOL` |
| 구장(챔피언스 필드)·담장·관중석·조명·스코어보드 | `engine/core-scene.js` | `buildField`, `buildStadiumKIA`, `buildStadiumGeneral`, `buildFieldAndStadium`, `setStadium`, `setQuickStadium`, `buildSkyAndLights`, `paintFieldTexture`, `paintScoreboard`, `updateScoreboard3D` |
| KBO 10개 홈구장 프리셋 데이터/규격/색 | `data/kbo-stadiums.js` | `KBO_STADIUMS` (dim·fenceH·colors·seats·boards·render), `KBO_CLUB_STADIUM` |
| 구장별 펜스 높이 물리(몬스터월 포함) | `engine/app-shell.js` | `stadiumFenceH` · `stadiumFenceHeightFn` · `fenceHeightAt(x,z)` · `setStadiumPhysics(preset)` |
| 커리어 홈구장 자동 적용·허브 구장명 배지 | `engine/career-sim.js` (`careerApplyTeamsForMatch`→`applyMatchStadium`) · `ui/career-hub.js` (`careerNextCardHtml` `.hbn-stad`) · `engine/core-scene.js` (`careerStadiumIdFor`) | `careerNextStadiumInfo(c)` |
| 구장 드롭다운(바로 한 판·설정 모달) | `index.html` (`#quick-stadium`, `#set-stadium`, `#ts-kicker-stad`) · `ui/title-ui.js` | `fillStadiumSelects`, `syncStadiumUI`, `onStadiumSelectChange` |
| 파티클·타격 스파크·슬라이딩 먼지 | `engine/core-scene.js` | `spawnParticles`, `spawnHitSparks`, `spawnSlideDust`, `spawnWallDust`, `updateParticles` |
| 카메라 구도·추적·흔들림 | `engine/objects-camera.js` | `computeCameraGoal`, `updateCamera`, `applyCameraNow`, `debugCam`, `snapPlayCamera` |
| 공·궤적 리본·존 오버레이·링·배트플립 오브젝트 | `engine/objects-camera.js` | `buildBallAndFx`, `buildZoneGroup`, `ENG` |
| 매 프레임 캐릭터/공/오버레이 동기화 | `engine/scene-sync.js` | `syncEngine` → `syncFielders/syncPitcher/syncCatcherAndUmp/syncBatter/syncRunners/syncBallAndTrail/syncParticles/syncOverlays/syncSparks` |
| 2D FX 오버레이(타이밍 링·ABS 판정·조준선) | `engine/scene-sync.js` | `drawFxOverlay`, `resetFxCanvas` |
| 그래픽 품질·FPS·60fps 자동 하향·일시정지 | `engine/quality-boot.js` | `QUALITY_CFG`, `applyQuality`, `applyDynDpr`, `initPerfUI`, `setPaused` |
| 화면 크기/리사이즈·엔진 초기화·입력 배선·boot | `engine/quality-boot.js` | `resize`, `setupScene`, `initEngine`, `initInput`, `boot`, `render` |
| 수비 AI(내야/외야 추격)·컷오프·송구 | `engine/fielding-play.js` | `updateFieldersAI`, `computeGroundChaser`, `assignOutfieldCutoff`, `beginThrow`, `releaseThrow`, `resolveThrowArrival`, `onCatch` |
| 주루·슬라이딩·태그업·홈런·파울 처리 | `engine/fielding-play.js` | `updateRunners`, `goOnHit`, `startHomeRunRunners`, `onHomeRun`, `resolveFoulBallInPlay` |
| 플레이 결과 판정(아웃/세이프/실책) | `engine/fielding-play.js` | `updatePlay`, `endPlay`, `hardResolvePlay`, `onRunnerScores` |
| 하프 이닝/경기 종료·승패·스코어 | `engine/game-loop.js` | `simHalfRuns`, `finishHalf`, `afterPlay`, `finishGame`, `tick` |
| 인게임 HUD(점수판·카운트·베이스·배지) | `ui/hud-comm.js` | `updateHUD`, `updateLiveHUD`, `liveBases`, `updateGuessPad`, `buildPitchGrid` |
| 배너·판정 콜아웃 | `ui/hud-comm.js` | `showBanner`, `showCallout`, `gradeColor` |
| KBO 문자 중계 티커/로그 | `ui/hud-comm.js` | `commSay`, `renderCommLog`, `setCommOpen`, `placeCommWrap` |
| RTTS 수비 이동·다이빙·포구·송구 버튼·베이스 커버 | `engine/rtts-defense.js` | `rttsTick`, `rttsBindInput`, `rttsTryField`, `rttsOnAirCatch`, `rttsOnGroundPick`, `rttsHoldBall`, `rttsStartThrow`, `rttsThrowInput`, `rttsPivotReceive` |
| RTTS 수비 카메라·드래그 회전 | `engine/rtts-defense.js` | `rttsComputeCameraGoal`, `rttsCamDragStart/Move/End/Tick` |
| RTTS 찬스 확률·시뮬 스킵·도루 저지·다이빙 기상 | `engine/rtts-chance-highlight.js` | `RTTS_CHANCE_P`, `rttsSimStep`, `rttsTryChance`, `rttsRollChance`, `rttsSteal*`, `rttsBeginGetup` |
| 커리어 하이라이트 경기(내 타석/수비만 직접) | `engine/rtts-chance-highlight.js` (+ `ui/career-hub.js`의 `hl-badge`) | `HL_INNINGS`, `hlNewState`, `hlSimStep`, `hlFinishHalf`, `hlEnterBatting`, `hlAtBatPlan` |
| 커리어 스탯·OVR·성장/시즌 평가·오퍼/계약·결과 카드 | `ui/career-core.js` | `CAREER_*` 상수, `newCareer`, `careerSanitize`, `careerOvr`, `careerScoreSeason`, `careerApplySeasonGrowth`, `careerMakeOffers`, `careerApplyGame`, `showCareerResult` |
| 커리어 허브 5탭 UI | `ui/career-hub.js` | `openCareerHub`, `careerHubSetTab`, `renderCareerHub`, `careerHub*Html`, `careerSetTraining` |
| 병역·집중 훈련 규칙 | `ui/career-hub.js` | `CAREER_MIL`, `CAREER_TRAINING`, `careerMil`, `careerMilAct`, `careerMilSeasonCheck`, `careerTrainingBonus` |
| 커리어 팀 오브젝트(KBO 실제 로스터/고교 컬러/MLB)·선발 로테이션 | `engine/career-sim.js` | `careerTeamObject`, `careerApplyTeamsForMatch`, `careerClubStrength`, `careerClubRankHint` |
| 커리어 리그 시즌·순위 시뮬·연봉/계약 조건·커뮤니티 글 | `engine/career-sim.js` | `careerBuildSeason`, `careerSimLeagueRound`, `careerStandingsView`, `careerTermsFor`, `careerCommAdd`, `careerCommOpinion` |
| 스타일(색·레이아웃·반응형·모달) | `assets/styles.css` | ①base ②hub6 ③hl7 ④hl8 ⑤rot10 ⑥slim11 ⑦patch14 ⑧hud15 섹션 |
| 화면 마크업(버튼·패널·모달 DOM) | `index.html` | `<body>` 안 마크업 (`#title-screen`, `#patch-notes-modal`, `#career-hub`, HUD…) |
| 검증용 훅(테스트에서 쓰는 API) | `engine/test-hooks.js` | `window.__BB`, `__BB.rtts`, `__BB.hl`, `__BB.career`, `__BB.rot` |

## 4. 패치할 때 지킬 규칙

1. **전역 스코프 공유**: 모든 최상위 `const/let/function`은 다른 파일에서 그대로 보인다. **같은 이름을 다시 `const/let`으로 선언하면 SyntaxError**(그래서 파일마다 헤더 주석에 소유 모듈을 명확히 적는다). 새 전역 이름은 기존 870개 이름과 겹치지 않게.
2. **`"use strict";` 유지**: 각 파일 첫 문장. 원본 IIFE의 strict 의미를 그대로 보존한다.
3. **새 파일 추가 시**: `index.html` 하단 `<script src="...">` 목록의 올바른 위치(의존성 순서)에 추가하고 이 문서 표를 갱신.
4. **로드 시점에 실행되는 코드 주의**: 최상위 초기화식(`const X = f()`)은 반드시 **자기보다 먼저 로드된** 파일의 것만 참조할 수 있다(함수 호이스팅은 파일 내부에서만 유효). 실행은 `boot()` 이후 런타임에만 하는 것이 원칙.
5. **DOM/이벤트 리스너 등록 순서**: 파일 로드 순서 = 원본에서 등록하던 순서와 동일하게 유지(`app-shell`의 사운드 unlock → `quality-boot`의 resize → `rot-button`의 resize/orientationchange).
6. **데이터만 바꿀 때는 `data/`만, 모양만 바꿀 때는 `assets/styles.css`(+ `index.html` 마크업)만** 건드리면 된다.
7. **검증 없이 배포 금지**: 아래 5장 절차(문법 체크 → 로컬 Playwright → 라이브 Vercel 200/오류 0)를 통과한 뒤 커밋.

## 5. 16차에서 정리한 데드코드 (0회 참조 확인 후 제거)

JS 15건 (전 파일 grep + AST 참조 분석으로 0회 참조 확인):

| 이름 | 원래 위치 | 비고 |
|---|---|---|
| `snapCam` | app-shell | 미사용 1줄 함수 |
| `dist2D` | app-shell | 미사용 헬퍼 |
| `buildGuessPad` | hud-comm | 미사용(정적 마크업으로 대체된 잔재) |
| `lastActionLabel` | hud-comm | 미사용 변수 |
| `paintCrowd` | core-scene | 미사용(→ `paintCrowdDense` 사용 중) |
| `paintPitcherRubber` | core-scene | `return null` 스텁 |
| `skyMats` | core-scene | 미사용 객체 |
| `makeArcBowl` | core-scene | 미사용 지오메트리 헬퍼 |
| `CATCHER_GEAR_MAT` | rigs | 미사용 상수 |
| `GLOVE_TEX` | rigs | 선언만 되고 미사용(→ 선언 목록에서 제거) |
| `recEase` | poses-anim | 구 타자 회수 곡선(마크 3 이전 잔재) |
| `mixBatterPose` | poses-anim | 구 회수 블렌더(마크 3 이전 잔재) |
| `BAT_RDY_POSE` | poses-anim | 미사용 |
| `REC_HC_K` / `REC_BD_K` / `REC_HL_K` / `REC_HR_K` | poses-anim | 구 회수 키프레임 4종 + 관련 주석 |
| `getNumTex` | objects-camera | 미사용 |
| `camSnapFromEngine` | objects-camera | 미사용 변수(→ `let camCat = ""`) |
| `CAREER_AGE_START` | career-hub | 미사용 상수 |
| `careerNextOpponentId` | career-sim | 미사용 |

CSS 2건 (HTML/JS 어디에도 등장하지 않는 셀렉터): `.dock-top`(1줄) · `.co-txt` 계열 규칙 14줄 (현재 마크업은 `.co-top/.co-name` 사용).
그 외 `/*__PART3_END__*/` 같은 임시 마커 주석 제거.

> 원칙: **1%라도 동작 영향이 의심되면 보존.** 위 목록 외의 코드·주석은 손대지 않았다.

## 6. 검증 방법 (16차 기준)

- **문법**: 각 `.js` 23개 파일을 `esprima.parseScript` 로 전수 파싱 → ALL OK.
- **로컬 스모크/회귀**: `python3 /workspace/tmp/refactor16/verify16.py local` (25개 리소스 200 · 4xx 0 · pageerrors 0 · consoleErrors 0 · 타이틀 · 패치노트 15개 · 바로 한 판 타격 · KBO 140명/양현종 구종 한정 · RTTS 이동/포구/송구/드래그 · 허브 5탭 · 스크린샷 `title_1280.png` / `ingame_bat_844.png`).
- **15차 회귀 91체크**: `/workspace/tmp/task15/verify15.py` (PORT만 바꾼 사본) → 91 OK / 0 FAIL.
- **커리어 UI e2e**: `/workspace/tmp/career-hub/e2e_ui.py` → 9 OK ALL PASS.
- **하이라이트 경기 e2e**: `/workspace/tmp/career-highlight/e2e_highlight.py` → 12 OK / 1 FAIL(원본 모놀리식에서도 동일하게 나오는 기존 테스트 기대치 문제 — 8차 `HL_SIM_DELAY=0.07` 변경 이후 `sims>=20` 기준이 낡음. 분리 회귀 아님).
- **라이브**: `python3 /workspace/tmp/refactor16/verify16.py live` → `https://kbo-baseball-3d.vercel.app/` 기준 동일 체크(25개 파일 HTTP 200 · 404 0 · pageerrors 0).

## 7. 백업 / 원복

- 파일 백업: `/workspace/backups/baseball-3d_before_16th_refactor.html` (1,824,107 B, 18,137줄)
- git 태그: `v0.15-monolith-backup` → `3d35e17`
- 원복: `git -C repos/baseball-3d checkout v0.15-monolith-backup -- index.html` 후 Vercel 재배포(새 폴더 `assets/ data/ engine/ ui/ vendor/` 는 삭제해도 무방).

---

## 8. 18차 — KBO 1,037명·144경기·상위 5팀 가을야구·커리어 허브 대개편 (+ 조작감 긴급 수정)

### 새 파일 / 로드 순서
- **`data/kbo-full-roster.js`** (약 52KB) — `index.html` 에서 `data/kbo-rosters.js` 바로 뒤에 로드.
  - `KBO_FULL_ROSTER[clubId]` = `[name, num(""=미정), pos, group("1"|"Y"|"M"|"A"), bt]` 압축 배열(총 1,037명: 1군 588 · 육성 229 · 군보류 135 · 활성 85).
  - `KBO_FULL_ROSTER_META[clubId] = {total,"1",Y,M,A,core}` · `KBO_FULL_GROUP_LABEL` · `KBO_FULL_GROUP_ORDER` · `KBO_FULL_POS_LABEL` · `KBO_FULL_CORE_ALIAS`(KT 힐리어드·데이비스 대니얼).
  - 생성 스크립트: `/workspace/tmp/task18/gen_full_roster.py` (원본 `/workspace/tmp/kbo-full-rosters-2026.json`).
- **핵심 140명 `KBO_ROSTERS`(9+5 ±10구단)는 손대지 않음** — 상세 스텟·공식 구종·양현종 arsenal 그대로. `careerKboRosterList(clubId)` 가 동명이인(예: KIA 김선빈 #3/#125, SSG 김민준 #40/번호 미정)을 **등번호로** 핵심 140명과 구분한다.

### `engine/career-sim.js` (18차 추가 블록: `KBO_SEASON_GAMES` 이후)
- `KBO_SEASON_GAMES=144` · `KBO_PLAYOFF_TEAMS=5` · `KBO_KEY_TOTAL_CAP=12` · `KBO_RIVALS` · `KBO_PS_STAGES`(wc best2 max2 · junpo best3 · po best3 · ks best4 max7).
- 일정: `careerKboRoundRounds(year)` 결정론적 9라운드×16블록=144라운드(라운드당 5경기, 상대 9팀×16경기). `careerMarkKboKeyGames` → 개막전(0) · 라이벌전 · 연전 주요 경기 · 5강 막판 승부처 = 8~12경기(현재 12).
- 진행: `careerKboSimOtherGames` (같은 라운드 다른 4경기) · `careerKboSimOurRound` · `careerKboSimToNextKey(c)` (다음 핵심 경기까지 자동 시뮬 요약 반환) · `careerKboToNextKey(c)` · `careerKboGameNo(c)` (가을야구 = 144+stageIdx*12+gameNo).
- 로스터: `careerKboRosterList` · `careerKboRosterCounts` · `careerKboFullTotal` · `careerKboCoreNumbers` · `careerKboBullpenExtra` (팀 객체 불펜에 비핵심 1군 투수 최대 4명 추가 — 선발 로테이션·구종 로직 불변).
- 가을야구: `careerStartPostseason` → `careerPostseasonNext`(1위는 WC·준PO·PO 자동 시뮬 후 KS) · `careerPsStagePair/EntryStage/SimSeries` · `careerNextGameInfo(c)` · `careerForm5(c)` · `careerKboPitcherPreview` (상대 선발 = 핵심 SP1~3 + 공식 구종).
- 세이브 마이그레이션: `careerEnsureSeason` 이 `st.v !== 18 || schedule.length !== 144` 면 옛 `games:5` 세이브의 결과를 144 일정으로 재매핑(양현종 등 코어 데이터 불변).

### `ui/career-core.js`
- `CAREER_LEAGUES.kbo.games = 144`. `newCareer` 신규 필드: `skills:{kneelThrowUnlocked}`, `kneelThrowProg`, `kneelTrainSessions`, `popularity`, `chemistry`, `rings[]`, `postHistory[]`, `postStats`, `postseason`, `interviews{}` (전부 `careerSanitize` 로 보정·마이그레이션).
- `careerApplyGame`: KBO 는 `c.games>=144` 에서 `careerKboRegularEnd` → 1~5위 `careerStartPostseason`(out.verdict="postseason") / 6~10위 즉시 `careerCompleteSeasonBlock` 결산. 가을야구 경기는 `careerApplyPostseasonGame` (draw = 재경기 · 시리즈 승/탈락 · KS 우승 `careerPostseasonChampion`: `c.rings.push`, 배지, 인기+8/케미+4, 커뮤니티 3건). 반지 가산 `careerRingBonus = min(2, rings.length)` → KBO OVR 심사(+🏆반지).
- 인터뷰: `careerMakeInterview` (KBO 핵심 경기·가을야구만, 고교/MLB 전 경기) → 3지선다 `팀 퍼스트(+2/+6)` · `패기·자신감(승 +6/+2, 패 +2/+3)` · `유쾌한 한마디(+4/+4)` → `careerInterviewAnswer` 가 popularity/chemistry/커뮤니티 반영.
- 특수 훈련: `careerKneelState/EarnSession/Train` — `kneelThrowProg` 0→100 (1회 +10%, 집중 훈련 `fld` 면 +13%, 직접 경기 +1슬롯 · 가을야구 +2슬롯, 상한 9) → 100% 에서 `kneelThrowUnlocked=true` & `skills.kneelThrowUnlocked=true`.
- 결과 카드: `showCareerResult` 에 `o.postseason → showPostseasonResultCard`, 정규시즌 종료 "가을야구 진출" 분기, `renderCareerInterview` (`#cr-interview` DOM).

### `ui/career-hub.js`
- `careerNextCardHtml` (다음 경기 히어로: 구단 컬러 · 상대 선발/구종 · 순위/전적 · 핵심/가을야구 배지 · 최근 5경기 폼 · 인기/케미 · 선수단 링크 · 뉴스 티커) · `careerSpecialTrainHtml`(앉아서 송구 진행도) · `careerPostseasonCardHtml`(WC→KS 4칸 브래킷) · 순위표 7열(승·무·패·승률·GB)+커트라인 · 144경기 일정 윈도.
- 선수단 모달 `openRosterModal/renderRosterModal/closeRosterModal` (`#roster-modal`: 10구단 · 1군/육성/군보류/활성 필터 · ⭐핵심 배지) — 허브 탭은 5개 그대로.
- `careerHubPlayMain` (핵심 경기 시작/자동 시뮬/가을야구/결산 분기) · `careerAdvanceAfterResultCard` · `careerPostseasonSettle` · `showSimSummaryModal` (`#sim-modal`).

### `ui/title-ui.js`
- `#hub-play-btn` → `careerHubPlayMain`, `#cr-next-btn` → 가을야구 종료 시 `careerPostseasonSettle`, 그 외 `careerAdvanceAfterResultCard`. `#hub-roster-btn`·`#rm-close-btn`·`#sm-ok-btn` 바인딩.
- `updateCareerHUD`: 가을야구 중 `#cb-prog` 시리즈 상황 + `#ps-badge`(인게임 상단 시리즈 배지). `startCareerGame` 가을야구 배너.

### 수비 조작감 긴급 수정 (18차)
- `engine/rtts-defense.js`: `rttsAssistTarget` → **항상 null** (손 떼면 0.000m 정지, 유령 자동 끌어당김 제거; 병살 피벗 보조 `rttsPivotAssist` 만 유지). 일반 포구 반경 **1.05m**(파울 0.95m, 땅볼 1.05m) vs 다이빙 2.35m(공중)/2.2m(땅볼) — ≈×2.2. `rttsBeginKneelThrow` + `rttsStartThrow({kneelThrow})` (무릎 자세 `throw_seated` · 기상 생략 · 윈드업 0.30/0.36s · 송구계수 1.06) — 해금 시 다이빙/기상 중 빠른 송구 버튼으로 즉시 발동, 미해금 시 기존 기상→송구.
- `engine/fielding-play.js`: `onCatch` 에 `play._catchFrom/_catchS` 저장, `holdBallAtFielder/placeHeldBall` 이 `play.kneelThrow` 도 dive-stop 무릎 경로로 처리.
- `engine/scene-sync.js`: 포구 후 0.12초 동안 `_catchFrom → 글러브 포켓` 활주(공이 가까이서 뚝 사라지지 않음).
- `engine/gameplay-sim.js` `moveFielders`: AI 수비수 **공중(air) 추격**은 낙구점 2.4m 안쪽부터 감속(`d=2.4m 100% → 0.35m 30% → <0.25m 정지`, accel 11.5). 유저 조이스틱(`_rttsMove`)은 이 분기를 타지 않음(풀 반응성).
- `engine/rtts-chance-highlight.js`: `rttsKneelThrowSkill` 이 `c.skills.kneelThrowUnlocked` 도 인정 · `rttsDiveRecoverTick` 은 `play.kneelThrow` 중 기상 재시작 금지.

### 데이터 / HTML / CSS
- `data/patch-notes.js`: v0.17(18차) · v0.16(17차) 추가, v0.15 `latest:false`. `index.html`: `kbo-full-roster.js` 스크립트 · `#hub-roster-btn` · `#hub-ring-chip` · `#ps-badge` · `#cr-interview` · `#roster-modal` · `#sim-modal` · 패치노트 버전 v0.17.
- `assets/styles.css` 끝 `⑨ hub18` 섹션(구단 컬러 `--club` · 히어로 카드 `.hb-next/.hbn-*` · 7열 `.hb-tr` · `.hb-post/.ps-*` · 특수 훈련 `.hb-special/.hbs-*` · 인터뷰 `.cr-interview/.ci-*` · 모달 `.roster-modal/.rm-*`/`.sim-modal/.sm-*` · `#hub-pane-stand:has(.hb-post)` 행 템플릿).

### 검증
- `python3 /workspace/tmp/task18/verify18.py` (156 체크: 데이터·144경기·가을야구 전 시드·인터뷰·특수 훈련·조작감 실측·실제 KBO 경기 e2e·허브 3뷰포트 스크린샷 `tmp/task18/shots/`).
- 회귀: `tmp/refactor16/verify16.py local` (패치노트 개수 15→17 항목만 의도적으로 변경), `tmp/task17/verify17.py`, `tmp/task17/verify17_fly.py`.
- 백업: `/workspace/backups/baseball-3d_before_18th/` · git tag `v0.16-before-18th`.

---

## 9. 19차 — KBO 전 홈구장 9곳 실제 사진 기반 전환 (10프리셋)

### 새 파일 / 로드 순서
- **`data/kbo-stadiums.js`** (약 15KB) — `index.html` 에서 `data/kbo-full-roster.js` 바로 뒤(데이터 블록 마지막)에 로드.
  - `KBO_STADIUMS` 10개 프리셋: `gwangju-kia`(기본·기존 구현) + `jamsil-lg` / `jamsil-doosan`(같은 잠실 물리 구장, 팀 스킨 분리) / `daegu-samsung` / `suwon-kt` / `incheon-ssg` / `busan-sajik` / `daejeon-hanwha` / `changwon-nc` / `gocheok-kiwoom`.
  - 각 프리셋 필드: `id, clubId, team, name, shortName, city, cityEn, skinKey, skinOf, capacity, opened, homeDugout, dim{lf,lcf,cf,rcf,rf,fenceH}, fenceH(게임 물리 m), wordmark, wallWord, colors{fence,fencePad,seat,grass,dirt,roof,bannerAccent,scoreboardBg}, shape, turf, landmarks[], scoreboard, seatDetail, seats{infield,outfield:[[hex,weight]...]}, boards[{live,angle,dist,w,ratio|h,yc,text,sub,bg,fg}], render{octagon,monster{a1,a2,h},dome,be,outfield,splitGap,roof,bg,towers,towerColor,poleColor}`.
  - `KBO_STADIUM_BY_ID` · `KBO_CLUB_STADIUM`(KBO 10구단 id → 홈구장 id) · `KBO_STADIUM_DEFAULT="gwangju-kia"` · `kboStadiumById(id)` · `kboStadiumOfClub(clubId)`.
- 생성 근거: `/workspace/tmp/kbo-stadiums-specs.json`(규격·색·랜드마크·사진 크레딧) + `/workspace/tmp/kbo-stadiums-photos/`(Wikimedia Commons 19장 — 제작 시 전부 직접 확인).

### `engine/core-scene.js` (19차 추가/변경)
- **구장 전환 구조**: `stadiumRoot`(현재 구장 전용 `T3.Group`) · `stadiumTexPool`(빌드 중 `toTexture` 생성분 추적) · `currentStadiumId` · `quickStadiumId`(localStorage `baseball3d_v26_stadium`, 기본 `gwangju-kia`).
  - `buildFieldAndStadium(id)`: 기존 `stadiumRoot` 제거 → `stadiumDisposeRoot()`(메시 순회로 geometry/material/texture dispose + 풀 텍스처 dispose + `fenceDeform`/`fenceShake`/scoreboard 캐시 리셋) → `setStadiumPhysics(preset)` → `buildField(preset)` + (`gwangju-kia` 는 `buildStadiumKIA()`, 나머지는 `buildStadiumGeneral(preset)`) → 정적 행렬 고정·`shadowSide=DoubleSide`·`updateScoreboard3D()`.
  - `gwangju-kia` 는 **기존 `buildStadiumKIA()` 원문 그대로**(worldGroup.add 만 stadiumRoot 로 임시 치환) + 기존 페인터(`paintFieldTexture`/`paintCrowdDense`/`paintWallTexture`/`paintRibbonBoard`/`paintBackstopWall`/`paintFoulWall`/`paintScoreboard` KIA 분기) 100% 보존 → 렌더 픽셀 동일(3뷰 완전 일치, 드로우콜 188/237/210).
  - `setStadium(id, opts)` · `setQuickStadium(id)` · `applyMatchStadium()` · `careerStadiumIdFor(c)` · `currentStadiumInfo()`.
- **범용 빌더 `buildStadiumGeneral(preset)`** (helper `stadiumArcStations` / `stadiumStripInto` / `mergeBuilder` 쿼드 병합):
  1. 외야 펜스: 구장 높이·색 `paintWallTexturePreset` (대구는 팔각형 직선 현 7점, 물리 원호 92m 유지). 캡·뒤판·파울폴(대전 오렌지 `#fc4e00`)·대전 몬스터월(우익수 24°~45° 구간 2.4→8.0m 미디어 글라스 `paintMonsterWall`).
  2. 백스톱 패딩 벽 `paintBackstopWallPreset`, 배터스 아이(고척·대구·대전 없음).
  3. 전광판: 실시간 1장(`scoreboardCanvas` 비율별 H, `paintScoreboardGeneral`) + 정적 배너/보조(`paintSideBoard`) / 잠실 LG·두산 스킨 배너·고척 좌우 2면(공유 텍스처) / 프레임·기둥 `mergeBuilder` 1메시.
  4. 외야 스탠드 링(2단 + 지붕, 대전은 중앙 개방 `splitGap`).
  5. 내야 그랜드스탠드(챔피언스 필드와 같은 2단 16°/32° 곡면·동일 스테이션 좌표 — `foulStandsSurf` 좌표 불변) + `paintCrowdSeats(preset, zone)` + `paintRibbonBoardPreset` + 지붕(흰 캐노피/잠실 짙은 지붕/사직 없음/돔 없음).
  6. 파울 구역 패딩 벽·코너·파울폴 기단(좌표 동일, `paintFoulWallPreset`).
  7. 조명타워: 기둥·헤드·램프 병합 1메시씩 + 스프라이트 2/기 + 빔(고척 0기).
  8. 배경: `paintSkyline(kind)` 도시/산 실루엣(고척은 `paintDomeInterior` 돔 셸 `SphereGeometry(129, BackSide, scale.y .55)` 로 대체).
- **필드 팔레트**: `paintFieldTexture(preset)` · `paintDirtTile(preset)` · `paintHomeDirt(preset)` · 내야 잔디색 — KIA 는 기존 하드코딩 값 그대로.
- **물리 연동**: `fenceHeightAt(x,z)` 사용 — `gameplay-sim.js`(`simulateBattedFlight`·`predictHitRead`), `fielding-play.js`(HR/담장 반동 2곳), `rtts-chance-highlight.js`(`rttsShotAir`·`rttsShotNoSpinHr`)의 `FENCE_H` 비교를 교체. `FENCE_DIST=92` 원호와 `clampToStadium`·AI 추격은 그대로.
- **`engine/app-shell.js`**: `stadiumFenceH`(기본 `FENCE_H` 3.2) · `stadiumFenceHeightFn`(대전 몬스터월 각도 함수) · `fenceHeightAt(x,z)` · `setStadiumPhysics(preset)`.
- **`engine/quality-boot.js`**: `setupScene()` 의 `buildField(); buildStadium();` → `buildFieldAndStadium(currentStadiumId);`.
- **`engine/career-sim.js`**: `careerApplyTeamsForMatch()` 끝에 `applyMatchStadium()` (커리어 KBO = 내 구단 홈구장 / 그 외·바로 한 판 = 선택 구장), `careerNextStadiumInfo(c)` 추가.
- **`ui/career-hub.js`**: `careerNextCardHtml` 상단 `.hbn-stad` 구장명 배지(넓은 화면 정식 구장명 / 640px 이하 폰 세로는 인기·케미·선수단 줄에 짧은 구장명 `st-short`).
- **`ui/title-ui.js`**: `stadiumOptionsHtml/fillStadiumSelects/syncStadiumUI/onStadiumSelectChange` — `#quick-stadium`(바로 한 판 패널)·`#set-stadium`(설정 모달) 변경 → `setQuickStadium` 즉시 전환·타이틀 배경/`#ts-kicker-stad` 갱신.
- **`index.html`**: `data/kbo-stadiums.js` 스크립트 · `#quick-stadium`·`#quick-stadium-meta` · `#set-stadium` · `#ts-kicker-stad` · 패치노트 버튼 v0.18.
- **`data/patch-notes.js`**: v0.18 추가(v0.17 latest false). **`assets/styles.css`**: 끝 19차 섹션(`.hbn-stad`·`.stadium-select`·≤640px 규칙).
- **`engine/test-hooks.js`**: `__BB.stadium` (`list/preset/current/set/setQuick/applyMatch/fenceHeightAt/info`) · `__BB.career.nextStadium()`.

### 검증 (19차)
- `python3 /workspace/tmp/task19/verify19.py` → **72 OK / 0 FAIL** (리소스 27 · 데이터 10프리셋 · KIA 픽셀 동일·드로우콜 188/237/210 · 10곳 전환 드로우콜 타자 167~194 / 수비 189~216 · 누수 0 · 펜스 높이 물리 & 1,309타구×10구장 홈런 밸런스 32.7~37.7% · 커리어 자동 적용·허브 배지 3뷰포트 · 패치노트 v0.18 · 스크린샷 `tmp/task19/shots/`).
- 회귀: `tmp/task19/verify18_adapted.py`(패치노트 개수 17→18·v0.17→v0.18 3줄만 19차 적응) → **156 OK / 0 FAIL** · `tmp/task17/verify17_fly.py` → 0 FAIL · `tmp/task17/verify17.py` → 0 FAIL.
- 백업: `/workspace/backups/baseball-3d_before_19th/` · git tag `v0.17-before-19th` (82cd9e3).

---

## 10. 20차 — RTTS 손맛 풀패치 + 자동 시뮬 라이브 티커 (v0.19)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0.

### 1) 자동 시뮬 "다다다닥" 라이브 티커
- **`engine/career-sim.js`**
  - `careerKboSimOne(c)` — 우리 경기 1경기 + 같은 라운드 다른 4경기 시뮬 후 `{no, oppId/oppShort/oppColor, myShort/myColor, result, score, key, keyTag, rank, w, d, l, pct, games, total, season: careerSeasonSummary(c)}` 반환.
  - `careerKboSimFinalize(c, acc)` — 종료 처리(순위·dSeason·정규시즌 종료 `careerKboRegularEnd`·가을야구 진출·결산) 공용 함수. `careerKboSimToNextKey(c)` 는 `careerKboSimOne` 루프 + `careerKboSimFinalize` 로 리팩터(동작 동일).
- **`ui/career-hub.js`** — `LIVE_SIM_STEP_MS=110` · `liveSim` 상태 · `liveSimOpen/liveSimRenderStep/liveSimStepOnce/liveSimPump/liveSimFinish/liveSimSkip/liveSimClose/careerLiveSimRun/liveSimState`.
  - `careerHubPlayMain()`·`careerAdvanceAfterResultCard()` 의 자동 시뮬 분기가 `careerKboSimToNextKey` 즉시 호출 대신 `careerLiveSimRun()`(라이브 티커)으로 진입. `showSimSummaryModal`(기존 모달)은 그대로 유지.
  - 티커 DOM `#live-sim-modal` (`#ls-count`, `#ls-title`, `#ls-score`, `#ls-res`, `#ls-prog-fill`, `#ls-prog-text`, `#ls-log`, `#ls-stand`, `#ls-bat`, `#ls-pit`, `#ls-summary`, `#ls-skip-btn`, `#ls-ok-btn`). `⚡ 즉시 끝내기`=`liveSimSkip()`, `확인`=`liveSimClose()`(허브 갱신).
- **`ui/career-core.js`** — `careerSeasonSummary(c)` (AVG/OPS/HR/RBI/H·AB · ERA/W-L/SO/IP 텍스트 포함).
- **`ui/title-ui.js`** — `#ls-skip-btn`/`#ls-ok-btn` 바인딩. **`engine/test-hooks.js`** — `__BB.hub20` (`liveState/liveRun/liveSkip/liveClose/simOne`).

### 2) 더쇼 스타일 정밀 송구 (슬로우 모션 + 조준 + ON/OFF)
- **`engine/gameplay-sim.js` S** — `timeScale`(평시 1) · `preciseThrow`(기본 true) · `rttsAim`.
- **`engine/game-loop.js` `tick(dt)`** — 맨 앞에서 `rttsAimTick(rawDt)`(실시간) → `S.timeScale` 을 dt 에 곱해 슬로우 모션.
- **`engine/rtts-defense.js`** — `PRECISE_THROW_LS_KEY="baseball3d_v26_precise_throw"` · `preciseThrowLoad/Set/SyncUI` · `rttsAimBegin/rttsAimTick/rttsAimCommit/rttsAimCancel/rttsAimVec/rttsAimAccuracy/rttsAimPointer/rttsAimCenter/rttsAimRmax`.
  - ON: `rttsThrowInput` 가 `hold/caught` 에서 바로 던지지 않고 `rttsAimBegin`(0.27× · 1.05초 실시간) → 조이스틱/방향키/마우스로 조준 → 재탭·타임아웃 시 `rttsAimCommit` → `rttsStartThrow({aimAcc, aimGrade})`. 등급 `perfect(≤0.20)=×1.10 레이저 / good(≤0.55) / ok(≤0.85)=×0.95 / miss(>0.85)=악송구`.
  - `rttsStartThrow` — `play.throwAcc/throwGrade/throwMiss`. 병살 피벗(`pvThrow`)·앉아서 송구(`rttsBeginKneelThrow`)·도루 저지는 기존 즉시 송구 유지.
  - `rttsBindInput` — `#rtts-precise-toggle`(인게임 소형 토글) · 캔버스 `pointermove` 조준.
- **`engine/fielding-play.js` `releaseThrow`** — RTTS 분기에서 `throwGrade` 반영(perfect ×1.10 · ok ×0.95 · miss 는 목표 옆 1.9~3.2m 벗어난 `throwMiss` 로 비행). `resolveThrowArrival` — `play.throwMiss` 면 악송구(주자 세이프 + `S.rttsStats.errors++` + `careerXpEvent("throw_error")`), perfect 아웃이면 "레이저 송구!" + `laser_throw`.
- **`engine/scene-sync.js` `drawFxOverlay`** — 조준 레티클(골드 존·안쪽 링·바깥 링·카운트다운 호·조준점) + 안내 텍스트. 베이스가 화면 밖이면 `rttsAimCenter` 로 클램프.
- **`index.html`** — `#panel-settings` 에 `#set-precise-throw` 행, `.rtts-bar` 에 `#rtts-precise-toggle`. **`ui/title-ui.js`** — 설정 토글 바인딩 + `syncSettingsUI` 에서 `preciseThrowSyncUI()`.

### 3) ABS 이전 투구 지점 원 마커
- **`engine/gameplay-sim.js`** — `S.pitchMarks` · `pushPitchMark(px,py,inZ)` (최대 9개). `updatePitchFlight` 의 통과 지점 4곳(투수/타자 모드 각각 plate 통과·폴백)에서 기록. `beginAtBat`/`startMode` 에서 초기화.
- **`engine/scene-sync.js` `drawFxOverlay`** — 스트라이크존 위 투구 통과 지점에 원 마커: 스트라이크 `#ffd43b` · 볼 `#40c057`, 최근 공은 밝은 링 + 번호. `phase` pre/windup/pitch/aim/gauge/dead 에서 표시.

### 4) 실시간 스텟 XP 성장 (커리어 전용)
- **`ui/career-core.js`** — `CAREER_XP_LABEL` · `CAREER_XP_EVENTS`(29종: 타격·수비·주루·투수) · `careerXpGrant/Event/ShowToast/ToastHtml` · `careerXpLog` · `x` 세이브 `c.xp{}`(0~99 게이지, 100 도달 시 스텟 ±1 · 상한 99/하한 30 · `careerSanitize` 마이그레이션).
- 이벤트 훅(커리어 `S.careerOn && S.career` 일 때만 동작 — '바로 한 판' 0):
  - `gameplay-sim.js` `judgeUserSwing`(chase_ball·swing_miss·foul_cut·perfect/great/good_contact) · `resolveBall`(take_ball / pitch_ball / pitch_walk) · `resolveStrike`(pitch_strike·pitch_k)
  - `rtts-chance-highlight.js` `hlApplyBatEvent`(walk·strikeout·hr·double·triple·single·sac_fly·out_contact)
  - `rtts-defense.js` `rttsStat`(po→catch_out · dp→dp_play · great→dive_great · ofAssist→of_assist · stealsCaught→steal_caught) · `rttsRegisterError`(error_drop)
  - `fielding-play.js` `resolveThrowArrival`(laser_throw·good_throw·throw_error) · `onHomeRun`(pitch_homerun)
- **`index.html`** `#xp-toasts` · **`assets/styles.css`** `.xp-toasts/.xp-toast/.xp-it`. **`test-hooks.js`** `__BB.xp20`.

### 5) 외야 뜬공 숄더뷰 카메라 · SS/2B/3B 뒤 텍사스(블룹) 뜬공
- **`engine/rtts-defense.js` `rttsComputeCameraGoal` `ofFly` 분기** — 추격: 선수 뒤 4.4m·높이 2.9m·어깨 0.30rad(17°)·시선 지면 1.05m → 도달/포구: 뒤 8.2m·높이 5.2m·어깨 0.50rad(29°)·FOV 56° (기존 6.6→10m/4.6→6.5m/0.46). 포구 후(caught·after)도 뒤 8.2m·5.2m·어깨 0.50 유지.
- **`engine/rtts-chance-highlight.js`** — `rttsRollChance`: SS/2B/3B 찬스의 19% `kind:"texas"`(1B 제외). `rttsChanceAccept` texas 블록(낙하 z≤44 · 내야수 뒤 1.0~16.5m · 옆 10.5m 이내 · chaser=me). `rttsChanceBall` texas 타구(SS/2B exit 32~35.5 · 3B 28~32, launch 34~46, spray ang±8, tries 160).

### 6) 패치노트 · CSS · 검증
- `data/patch-notes.js` v0.19 추가(v0.18 latest false) · `index.html` 버튼/부제 v0.19 · `assets/styles.css` 끝 20차 섹션(`.live-sim-modal/.ls-*` · `.xp-*` · `.rtts-precise-chip` · `@media (max-height:500px)`).
- 검증: `python3 /workspace/tmp/task20/verify20.py` **75 OK / 0 FAIL** (티커 연속 ticking·스킵·3뷰포트 겹침 0 · 정밀 송구 perfect/miss/timeout/off · ABS 마커 픽셀 색 · XP 29종/상승/상한/하한/저장/바로 한 판 0 · 텍사스 비율 17.8~19.9%·포구 · 숄더뷰 카메라 · 얼굴 정면 0). 회귀: `tmp/task20/verify19_adapted.py` 72 OK(패치노트 v0.19 적응·첫 구장 재빌드 여유) · `tmp/task20/verify18_adapted20.py` 159 OK(패치노트·티커 흐름 적응) · `tmp/task17/verify17_fly.py` 0 FAIL.

---

## 11. 21차 — ABS 투구 자국 유지 + 더쇼 스타일 정밀 송구 퀄리티 업그레이드 (v0.20)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0.

### 1) ABS 투구 자국 원 유지 (원인 수정 + 잔상·가독성)
- **원인**: 20차의 `beginAtBat()` 끝 `S.pitchMarks = []` 가 **매 투구 뒤 다음 투구 시작(beginAtBat)** 마다 실행돼 직전 투구 자국이 사라졌고, `drawFxOverlay` 의 `marksOn` 단계 제한(`pre/windup/pitch/aim/gauge/dead` 뿐 — `play/break` 숨김)과 판정 라벨(`S.zoneMark`, 청록/초록)이 마커 색 위에 덧그려져 가독성이 떨어졌다.
- **`engine/gameplay-sim.js`**
  - `S.pitchMarks`(현재 타석 자국) + **`S.pitchMarksPrev`**(직전 타석 잔상) 추가. `startMode` 에서 둘 다 초기화.
  - `beginAtBat()` 의 `S.pitchMarks = []` **제거** — 같은 타석의 다음 투구에서도 자국이 그대로 누적된다.
  - `retirePitchMarks()` 신규 — 타석 종료(다음 타자 등장) 때 현재 자국을 `S.pitchMarksPrev` 로 옮긴다. 호출: `game-loop.js` `afterPlay()` 맨 앞(삼진·볼넷·타구 인플레이·이닝 종료 모두 이 경로) + `beginHalf()` 안전 호출(idempotent).
  - `pushPitchMark(px,py,inZ)` — 새 타석의 **첫 투구**가 통과하면 `S.pitchMarksPrev = []`(잔상 제거) 후 현재 자국 1개 시작.
- **`engine/scene-sync.js` `drawFxOverlay`**
  - `marksOn`: `!titleActive && (S.mode==="bat"||S.mode==="pitch") && (cur||prev) && phase ∈ {pre,windup,pitch,aim,gauge,dead,play,break}` → 투구 중·스윙 직후(play)·판정 직후(dead)·다음 투구 대기(pre/windup)·이닝 교대(break)까지 항상 표시(over/rttsSim/타이틀/RTTS 숨김).
  - 현재 타석 마커: 어두운 외곽선 + 채움(0.40/최근 0.66) + 테두리(1구~ = `#ffd43b` 노랑 스트라이크 / `#40c057` 초록 볼, 최근 공 = 밝은 하이라이트 테두리 + 글로우 + 바깥 흰 이중 링) + **번호 1,2,3…**(흰 테두리 + 짙은 남색 글씨, 최근 공은 더 크게). 화면 크기 스케일 `ms = clamp(min(W,H)/720, 0.72, 1.14)`.
  - 직전 타석 잔상: 같은 색 점선 원(alpha 0.50)·옅은 채움(0.20), 번호 없음.
  - `S.zoneMark` ABS 판정 라벨: 마커 **뒤(아래 레이어)**에 그리고 색을 마커와 통일(노랑 STRIKE / 초록 BALL) + 바깥으로 퍼지는 링(14→28px) + 라벨을 마커 위 18px 로 올려 번호·원을 가리지 않는다.
- **`engine/test-hooks.js`** — `__BB.abs21` (`marks/prev/retire/push`).

### 2) 더쇼 스타일 정밀 송구 퀄리티 업그레이드
- **`engine/gameplay-sim.js` S** — `aimCamK`(조준 카메라 FOV 줌 0→1) · `preciseFx`(확정 플래시/링 수축/배지) · `preciseImpact`(베이스 포구·악송구 임팩트) 추가, `startMode` 초기화.
- **`engine/game-loop.js` `tick(dt)`** — `rttsAimTick(dt)` 뒤(실시간 rawDt) `aimCamK` 복귀 감쇠(×4.5/s) · `preciseFx.t`(0.66s) · `preciseImpact.t`(0.80/0.95s) 진행·소멸.
- **`engine/rtts-defense.js`**
  - `rttsAimGradeOf(r)` — perfect ≤0.20 / good ≤0.55 / ok ≤0.85 / miss >0.85 (`rttsAimAccuracy` 가 사용).
  - `rttsAimBegin` — 시작 시 이전 `preciseFx/Impact` 정리, 시작 토스트 생략(작은 화면 레티클 겹침 방지).
  - `rttsAimTick(rawDt)` — `S.aimCamK` 를 실시간 0.22초 램프(1.8° 줌). 조이스틱·방향키/WASD·마우스(pointermove)·타임아웃·재탭 그대로.
  - `rttsAimCommit()` — 조준 중심·R 캡처 후 `S.preciseFx = { t:0, dur:0.66, grade, hit, base, cx, cy, R, clamped, rawX, rawY }` 생성, 확정 사운드(perfect=`nice` / miss=`boo`), 기존 `rttsStartThrow({ aimAcc, aimGrade })`.
  - `rttsAimCenter` — 상단 HUD(`.top-ui/.top-extra/.rtts-bar` 하단, `aimSafeTop()` 0.3s 캐시) + 위·아래 안내 pill(20px) + 바깥 시간 호(1.27R) + 방향 화살표(32px) 여백 예약: `mL/R = 1.27R+32`, `mT = max(1.27R+44, topSafe+1.27R+36)`, `mB = 1.27R+38`.
  - `rttsAimCommit`/`rttsAimCancel`/`rttsThrowInput` — 병살 피벗(`pvThrow`)·앉아서 송구(`rttsBeginKneelThrow`)·도루 저지(`rttsStealThrowInput`)는 기존 즉시 송구 분기 유지(정밀 송구 분기보다 앞).
- **`engine/objects-camera.js` `applyCameraNow`** — `camera3.fov = clamp(cam.fov + fovKick − 1.8·aimCamK, 4, 120)` (조준 중 1.8° 미세 포커스 줌).
- **`engine/scene-sync.js`**
  - `syncBallAndTrail` — RTTS 송구 트레일 등급별 색·굵기: perfect `[1.0,0.88,0.46]` 밝은 골드/화이트(0.118 · a0 ×1.12), good `[0.84,0.96,1.0]`, ok/기본 흰색 0.085, miss `[1.0,0.30,0.24]` 레드 0.102. `play.rttsThrowErr`(악송구) 뒤에는 공을 수신자 글러브에 붙이지 않고(`_afterHeld` 제외) 실제 낙하·굴림 위치에 둔다.
  - `drawFxOverlay` 신규 연출 — ① 시네마틱 다크 비네트(`aimVignetteCanvas()` W×H 캐시 radial gradient, 조준 중 `0.35+0.65·aimCamK` → 확정 후 페이드아웃) ② `preciseImpact` 링 펄스+스파크 8방향+배지(perfect `레이저 포구! 아웃!` / good `정확한 포구! 아웃!` / miss `WILD! 높게 뜸·원바운드`) ③ 레티클: 어두운 스코프 원판 → 회전 점선 링 2겹(1.16R 시계·1.08R 반시계) → 정밀 눈금 24개(4개마다 주눈금) → 바깥/안쪽(GOOD 0.55R)/골드 존(0.20R, 골드-에메랄드 글로우·펄스) → 바깥 시간 호(1.27R, 줄어듦, 촉박 시 레드 펄스, 끝 점) → 베이스 화면 밖이면 가장자리 방향 화살표 → 조준점(야구공 코어·흰 점·십자 조준선·락온 링, PERFECT 시 네 모서리 브래킷) → 위 pill(등급 `PERFECT/GOOD/OK/MISS` + 안내, 동적 색) · 아래 pill(조작 안내, 470px 미만 또는 높이 500px 미만은 축약) ④ `preciseFx`: 확정 0~22% 플래시 → 링 수축(R·1.55→R·0.18) → 배지 `LASER!/GOOD!/OK!/WILD!` 팝·페이드.
  - `aimColAt(r)` 연속 색상 스톱(골드 → 옐로우/화이트 → 앰버 → 레드), `fxPillText`/`fxRoundRect` 헬퍼.
- **`engine/fielding-play.js`**
  - `releaseThrow` miss 분기 — 두 궤적: `kind:"high"`(2.65~3.5m 높이 오버스로우, 베이스 옆 1.9~3.2m) / `kind:"low"`(베이스 50~66% 지점·옆으로 원바운드, 지면 0.12m 겨냥). perfect ×1.10 · ok ×0.95 그대로.
  - `resolveThrowArrival` throwMiss 분기 — low: 공이 튀어 오름(vy 2.6)+먼지 / high: 떨어진 자리에서 낙하; 토스트 `악송구! 높게 떴습니다/원바운드로 벗어났습니다`; `S.preciseImpact` miss(grade/kind) 생성; 실책·주자 세이프·`throw_error` XP 그대로.
  - 정상 도착 시 `S.preciseImpact = { grade: play.throwGrade, out, x:b.x, y:1.30, z:b.z }`(등급 있을 때만).
  - `updatePlay` `stage==="after" && rttsThrowErr && !missSettled` — 악송구 공 바운드·감속·굴러 멈춤(시각 전용, 판정 불변).
- **`engine/test-hooks.js`** — `__BB.precise21` (`fx/impact/aimCamK/aimCenter/gradeOf/colAt/Rmax/throwInfo`).

### 3) 패치노트 · 검증
- `data/patch-notes.js` v0.20 추가(v0.19 latest false) · `index.html` 버튼/부제 v0.20 · `ARCHITECTURE.md` 11장(이 문서).
- 검증: `python3 /workspace/tmp/task21/verify21.py` **78 OK / 0 FAIL** — 실제 투구 시퀀스(6구: 다음 투구 대기·판정 후·타석 종료 잔상·새 타자 첫 투구 제거) · 마커 픽셀 색/번호/이중 링/잔상/단계별 표시/판정 라벨 · 정밀 송구 aim(×0.27·1.05s·FOV Δ1.80°·비네트 alpha 196·시간 호 축소·등급 색 4단계·pill·플래시/링/LASER! 배지) · 결과(PERFECT 40.1 vs OFF 33.3m/s·트레일 G/R 0.88/B/R 0.46 · MISS 6시드 high/low·트레일 0.30/0.24·실책 · GOOD · 타임아웃 63프레임 · OFF · 앉아서/피벗/도루 즉시 송구) · 토글/패치노트 모달 · 3뷰포트 레이아웃(390×844·844×390·1280×720 겹침/잘림 0). 회귀: `tmp/task17/verify17_fly.py` **0 FAIL** · esprima 23파일 ALL OK · pageerrors 0 · consoleErrors 0.
- 백업: `/workspace/backups/baseball-3d_before_21st/` · git tag `v0.19-before-21st`.

---

## 12. 22차 — 투수 플레이 재미·손맛·연출 대폭 업그레이드 + 정밀 송구 카메라 회전 + 라이브 크래시 수정 (v0.21)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0.

### 0) 라이브 크래시 긴급 수정 (`ReferenceError: play is not defined`)
- **`engine/rtts-chance-highlight.js` `rttsDiveRecoverTick`** — 다이빙이 끝나고 기상으로 넘어가는 분기에서 `!(play && play.kneelThrow)` 로 써 스코프에 없는 `play` 를 참조하던 것을 **`!(S.play && S.play.kneelThrow)`** 로 수정. RTTS 다이빙→기상 중 게임이 튕기던 원인.
- 전 `.js` 24파일을 Python esprima AST 스코프 검사(`/workspace/tmp/task22/scope_check.py`)로 전수 확인 → 선언 없는 식별자 0건(수정 전 유일하게 `play` 2건만 검출).

### 1) 포수 사인(미트 리드) 시스템
- **`engine/gameplay-sim.js`** — `PITCH_MOVE_ICON`(구종별 무브먼트 아이콘) · `PITCH_FX_COL`(구종별 연출 색) · `SIGN_CELL_NAMES`/`SIGN_CHASE_NAMES` · **`makeCatcherSign()`**: 투수의 실제 `arsenal` 안에서 카운트·타자 성향에 맞춘 추천 구종 + 목표 코스(ABS 9분할 셀 0~8 또는 존 밖 유인구 5곳). `S.catcherSign = { pitch, x, y, cell, chase, chaseIdx, name }`. `beginAtBat()` 에서 `isPitchCtrl()` 이면 매 투구(타석)마다 새 사인 생성.
- **`releaseUserPitch()`** — 사인 판정 `sign = { pitch(구종 일치), course(17cm 반경 안), dist, both }` 을 `S.pitchInfo.sign` 에 저장. 사인 일치+코스 완벽 → 헛스윙/약한 타구 유도 소폭 보정(`decideAiBatter`: `sign.both` 컨택률 ×0.89·타구질 ×0.84, 하나만 ×0.95) · RTTS 투수 커리어 XP `pitch_sign`(+제구 5)/`pitch_course`(+제구 3).
- **`engine/scene-sync.js` `drawFxOverlay`** — 조준/게이지/윈드업 중 ABS 존 위에 은은한 펄스 **다이아몬드 + 미트 아이콘 타겟 마크**(`포수 사인` 라벨, 일반 코스 `#7cffcb` / 유인구 `#ffb454`, 월드 0.055m ≈ 화면 비례 크기).
- **`ui/hud-comm.js`** — 구종 버튼에 `<em class="pb-rec">사인</em>` 배지(`.pitch-btn.rec`)로 추천 구종 표시(무시 가능, 100% 자유).
- **`ui/career-core.js`** — `CAREER_XP_EVENTS` 에 `pitch_sign`(+5 제구) · `pitch_course`(+3 제구) 추가, `pitch_k` 를 `[["ctl", 8], ["brk", 10]]`(제구▲▲·구위▲▲)로 상향.

### 2) 구종별 궤적(무브먼트) 미리보기
- **`engine/gameplay-sim.js`** — **`pitchPreviewParams(key)`** (실제 구속·브레이크 계수 `0.95×(0.76+0.24·stamina)`·`careerStatMul("brk")` 로 `ax,ay,T`, **`breakX/breakY = 0.125·a·T²`** = 비행 중간 지점 직선 대비 휨) · **`pitchPreviewPoint(pr, aimX, aimY, s)`** (릴리스 `PITCH_PREVIEW {x0:0.30, y0:1.93, z0:MOUND_Z-0.55}` → `S.aim` 곡선).
- **`engine/scene-sync.js`** — `drawFxOverlay` 에서 **점선 + 화살촉 곡선 화살표** (`PITCH_FX_COL`, 시작점 링, 구종명·횡/종 변화량 cm pill) 렌더 · `syncOverlays` 의 3D `aimDots` 도 같은 물리식·구종 색으로 갱신. 유인구 조준은 기존처럼 볼 존 바깥까지 자유롭게 허용(`setAimFromScreen` 클램프 -0.62~0.62 / 0.10~1.70).

### 3) 손맛 릴리스 미터 대폭 업그레이드
- **`index.html` · `assets/styles.css`** — 미터를 3색 강조 바(레드 `EARLY/LATE` 실투 존 · 앰버 GREAT · 옐로우 GOOD · **골드-에메랄드 PERFECT** + 발광 마커 · 중앙 틱 · `◀ EARLY / PERFECT / LATE ▶` 헤더)로 개편. 짧은 가로 화면(`max-height:480px`)에서는 게이지 구간에 구종 버튼을 숨겨(`#dock-pitch.gauge-on`) 존과 미터 공간을 확보.
- **`engine/gameplay-sim.js`** — `finishGauge`: 큰 오차(EARLY/LATE `miss`)는 **`HANGER! 실투 주의`** 콜아웃 + `S.pitchFx { t0,dur,grade,hanger,x,y,key }`. `releaseUserPitch`: **등급 구속 보정** PERFECT +2km/h · GREAT +1 · GOOD 0 · 실투 −2 (기존 1.035 배율 대체) · **실투는 공이 가운데로 몰리는 리스크**(`tx→gauss×0.03`, `ty→0.92+gauss×0.04` 로 42% 수렴) · PERFECT 릴리스 스냅 사운드(`playSound("snap")`, `app-shell.js` 신규) + 4·16ms 바이브.
- **`engine/scene-sync.js`** — `pitchFx` 플래시/링/배지(PERFECT 골드 pill · HANGER 레드 pill) · **구종별 볼 트레일 색**(`PITCH_TRAIL_RGB`: 포심 화이트-골드 · 투심 그린 · 슬라이더 시안 · 커브 블루 · 체인지업 에메랄드 · 포크 앰버), PERFECT 는 더 밝고 굵게(0.094 vs 0.064, 밝기 ×1.16).

### 4) 타석 볼배합 정보 & 삼진·결과 연출
- **`engine/gameplay-sim.js` `updatePitchFlight` 통과 지점** — 투수(user) 투구일 때 코너 판정(`edgeFrac ≤ 0.11`): PERFECT 코너 = **`PAINT!`** · 그 외 코너 = **`보더라인!`**, 존 밖 조준 후 타자 스윙(헛스윙·파울·약타구) = **`유인구 성공!`** 콜아웃 + 결과 태그.
- **`ui/hud-comm.js`** — **`showPitchResult(html, tone, ms)` / `hidePitchResult()`**: `#pitch-result` 배지를 하단 도크 바로 위에 팝업(구속 km/h + 구종 + `PAINT!` · `보더라인!` · `포수 사인 일치!` · `포수 미트 정확!` · `유인구 성공!` · `HANGER!` 태그). `index.html` `#pitch-result` · `app-shell.js` `ui.pitchResult`.
- **`engine/gameplay-sim.js` `resolveStrike` (3스트라이크)** — 투수 플레이(`isPitchCtrl()`)에서 `S.kFx { t0, dur:1.20, whiff, kind:"K"|"ꓘ" }` + `S.shake 16` + `ENG.fovKick −3.6` + 바이브. `drawFxOverlay` 가 **큰 K(헛스윙 골드)/ꓘ(루킹 블루) 팝 배지 + 슬램 링 + 화면 플래시 + `헛스윙 삼진!`/`루킹 삼진!` 태그** 렌더. 커리어 XP `pitch_k` 팝업(제구▲▲·구위▲▲).
- **ABS 자국** — 21차 `S.pitchMarks`/`pitchMarksPrev` 가 투수 모드에서도 그대로 누적(무변경), 3구 연속 투구 후 노랑/초록 자국·번호 픽셀 검증.

### 5) 투수 시점 카메라 · 구종 버튼 UX
- **`engine/objects-camera.js` `pitchCamGoal(pr)`** (공용) — 마운드 뒤 센터에서 ABS 존을 **화면 42% 높이**(짧은 가로 39%)에 크게 담고(뷰포트 비율별 `fov0`: 세로 8.4° / 가로·데스크톱 6.9°), 투구 중 `pr 0→1` 로 부드럽게 푸시인(거리 45.6→39.4/40.6m, fov→7.6/9.4°). 투수 머리가 존 아래(56% 높이)에 오도록 카메라 높이를 fov·거리에서 역산. `computeCameraGoal`(pitch 모드)과 `rttsComputeCameraGoal`(RTTS 투수) 모두 이 함수 사용.
- **`ui/hud-comm.js` `buildPitchGrid/updatePitchGrid`** — 구종명 + 무브먼트 아이콘(`↑↘→⤵↓⇊`, `PITCH_FX_COL` 색) + 예상 구속 + 추천 `사인` 배지. 15차 KBO 실제 투수 `arsenal` 한정 규칙 유지(양현종 #54: four/slider/change/curve 외 버튼 숨김·추천 0·비보유 구종 선택 시 자동 보정).
- **`engine/test-hooks.js`** — `__BB.pitch22` (`sign/makeSign/preview/previewAll/info/result/resultDom/kFx/pitchFx/gradeOf/cam/camGoal/btnInfo/setSituation/hideResult`).

### 6) 정밀 송구 카메라 자동 회전 (사용자 추가 요구)
- **`engine/rtts-defense.js` `rttsAimCamGoal(hx, hz, tx, tz, out)`** — 내 선수 등 뒤 3/4 어깨너머(뒤 5.0~5.4m, 높이 3.05~3.5m, 옆 11~14°)에서 **카메라→타겟 베이스(레티클 기준 y=1.0) 수평 방향을 시선 축**으로 잡아 베이스가 항상 가로 정중앙에 오게 하고, 세로는 상단 HUD·안내 pill 여백(`aimSafeTop` + `rttsAimRmax`)을 피한 화면 46% 높이에 베이스를 둔다.
- **`rttsComputeCameraGoal`** — `S.rttsAim` 이면 선택한 베이스(`basePos(am.base)`)로, `stage windup/throw` 이고 `holder === 내 선수` 면 실제 송구 목적지(`throwDestPos`, 컷오프 포함)로 같은 시선을 유지(비행 중 추적). `rttsCamDragAllowed` 는 조준 중 수동 드래그를 막는다.
- **`engine/objects-camera.js` `updateCamera`** — `S.rttsAim` 중 `followSpd = 18/s`, **`engine/game-loop.js` `tick`** 은 조준 중 카메라에 실시간 `_rawDt` 를 넘겨 슬로우 모션(×0.27)과 무관하게 **실시간 0.08~0.10초 만에 수렴**. 검증에서 SS→1B / CF→Home / 2B→1B 모두 베이스가 화면 (0.5, 0.453), `clamped=false`(왼쪽 구석 화살표 없음), 레티클 Δ0px, yawErr <0.3°.
- **`engine/test-hooks.js`** — `__BB.precise22` (`aimCam/yawErr/goalFor`).

### 7) 패치노트·문서·검증
- `data/patch-notes.js` v0.21 추가(v0.20 `latest:false`) · `index.html` 버튼/부제 v0.21 · `ARCHITECTURE.md` 12장(이 문서).
- 검증: `python3 /workspace/tmp/task22/verify22.py` → **100 OK / 0 FAIL** — 사인 표시·배지·일치/불일치/코스 완벽/보너스 통계/XP · 궤적 6구종 변화 벡터 실측(슬라이더 횡 +13cm, 커브 낙차 −25cm, 포심 +1cm) 및 점선 픽셀 · 미터 PERFECT(+2km/h·PAINT!)·GOOD·GREAT(보더라인!)·MISS(HANGER 몰림) 및 구종별 트레일 색 · 유인구 성공! · 3구 ABS 자국 누적(노랑/초록 픽셀) · K/ꓘ 팝 배지 픽셀 + 커리어 XP(제구▲▲·구위▲▲ / 사인 제구▲) · 양현종 arsenal 4종 한정 · 정밀 송구 카메라 회전 3종+모바일 2뷰포트 · 다이빙→기상 pageerrors 0(정적·동적) · 3뷰포트 겹침/잘림 0.
- 스크린샷 `/workspace/tmp/task22/shots/`: `pitch_aim_1280.png` · `pitch_meter_1280.png` · `pitch_abs_3marks_1280.png` · `pitch_strikeout_1280.png` · `pitch_mobile_land.png` · `pitch_meter_land.png` · `pitch_aim_port.png` · `precise_ss_to_1b_1280.png` · `precise_cf_to_home_1280.png` · `precise_2b_to_1b_1280.png` · `precise_ss_to_1b_land.png` · `precise_cf_to_home_port.png`.
- 회귀: `tmp/task17/verify17_fly.py` **0 FAIL** · esprima 24파일 ALL OK · AST 스코프 unresolved 0 · pageerrors 0 · consoleErrors 0.
- 백업: `/workspace/backups/baseball-3d_before_22nd/` · git tag `v0.20-before-22nd` (7319fce).

---

## 13. 23차 — 투구 조준 화면 드래그(스크린 터치패드) 방식 전환 (v0.22)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0. 사용자 원문: **"손 가는대로 하지 말고 손으로 스크린? 하면 되게 바꿔줘 투구"**

### 1) 상대 드래그(터치패드) 조준 — `engine/objects-camera.js`
- **`AIM_DRAG`** 상태(`pid, active, lastX, lastY, startX, startY, moved, totalPx, lastTickT`) · **`AIM_DRAG_GAIN = 1.0`**(끌어온 화면 픽셀 = 조준점의 화면 이동 픽셀, 1:1 터치패드).
- **`aimScreenScale()`** — 현재 조준점 위치에서 ABS 존 평면(`PLATE_Z`)의 월드 1m당 화면 픽셀(x·y 각각)을 `projectToScreen` 미분(±0.02m)으로 구한다. 카메라·뷰포트가 달라도(세로 390×844·데스크톱 1280×720 ≈ 126~131 px/m · 가로 844×390 ≈ 71 px/m) 손가락을 1:1로 따라오는 동일한 감각.
- **`setAimByDrag(dxPx, dyPx)`** — aim 단계·비일시정지일 때만 이동량(Δx, Δy)만큼 `S.aim.x/y` 를 옮기고 기존 클램프(−0.62~0.62 · 0.10~1.70) 유지 · 70ms 간격 틱 사운드 · `S.aimDragT` 기록. **누른 좌표로 조준점을 옮기는 `setAimFromScreen` 은 더 이상 입력 경로에서 호출하지 않는다**(테스트 훅 호환용으로만 존치).

### 2) 포인터 배선 — `engine/quality-boot.js` `initInput()`
- `aimDragStart/aimDragMove/aimDragEnd`: 캔버스 `pointerdown` → aim 단계면 드래그 시작만(탭 점프 0 · `setPointerCapture` · 두 번째 손가락 무시 · 마우스는 왼쪽 버튼만) → `pointermove` 는 증분 Δ만 `setAimByDrag` 로 전달 → `pointerup/pointercancel/lostpointercapture` 에서 종료(위치 유지).
- aim 단계의 기존 `pointermove → onFieldTap(x,y)`(탭 좌표 점프) 제거. 구종 버튼·`[투구!]`·HUD·일시정지 등 DOM UI 는 캔버스가 아니라 기존 버튼 핸들러로만 동작. 게이지 단계 캔버스 탭(`resolveGaugeTap`)·타격 모드 탭(`judgeUserSwing`)은 기존 `onFieldTap` 그대로.
- **`engine/gameplay-sim.js` `onFieldTap()`** — 투수 aim 단계 분기 제거(캔버스 탭으로 aim 을 바꾸지 않음).

### 3) 실시간 연동·하이라이트·안내 힌트 — `engine/gameplay-sim.js` · `engine/scene-sync.js`
- **`aimSignState()`** — 조준 중 실시간 포수 사인 일치 상태 `{ has, pitchOk(선택 구종==사인 구종), courseNear(17cm 반경 dist<=1.0), both, dist }` (결과 판정 `releaseUserPitch` 와 같은 기준).
- `drawFxOverlay`: 22차 **구종별 궤적 미리보기 곡선·cm 라벨**과 3D **`aimDots`** 는 매 프레임 `S.aim` 을 읽으므로 드래그 즉시 따라온다. 조준점이 사인 코스 안 + 사인 구종이면 **레티클·사인 타겟 마크가 골드 → 에메랄드(#4ade80)** 로 밝아지고 사인 마크에 펄스 링이 퍼지며, 레티클/에메랄드 안내 필이 **`◈ 포수 사인 일치! · [투구]`** 로 바뀐다.
- **안내 힌트 필** — aim 단계에서 레티클 아래(드래그 중엔 α 0.34 로 더 은은) **`화면을 드래그해 코스 조준 · [투구]`**. 미리보기 라벨 사각형(`_pvLbl`)과 겹치면 레티클 위로, 높이 500 미만(가로 폰)은 상단 HUD 아래·존 위 고정 위치(H×0.24)로 배치해 세로·가로 모두 텍스트 겹침 0.
- **`ui/hud-comm.js`** — aim 단계 힌트 문구 `N구째 · 화면을 드래그해 코스 조준 (◈ 포수 사인 추천) → [투구]!` · `index.html` `#pitch-hint` 초기 문구 교체.

### 4) 테스트 훅 · 패치노트 · 검증
- **`engine/test-hooks.js`** — `__BB.pitch23` (`drag/scale/dragBy/live/aimScreen/endDrag`).
- `data/patch-notes.js` v0.22 추가(v0.21 `latest:false`) · `index.html` 버튼/부제 v0.22 · `ARCHITECTURE.md` 13장(이 문서).
- 검증: `python3 /workspace/tmp/task23/verify23.py` → **71 OK / 0 FAIL** — 데스크톱·세로·가로(실제 CDP touch)에서 단순 탭 점프 0 · 빈 공간 드래그 1:1 상대 이동(Δpx = 손가락 이동 px) · 손 뗀 뒤 유지 · 존 중앙→유인구 바깥 한 번의 스와이프(데스크톱 81px · 세로 78px · 가로 44px, 오차 0.000pt) · 미리보기 곡선/3D aimDots/레티클/안내 필 실시간 추적 · 사인 일치 골드↔에메랄드 왕복 · UI 버튼 가드 · 게이지 탭 → 투구 결과 배지 · 타격 탭 스윙 · RTTS 투수 aim 드래그 · pageerrors 0.
- 스크린샷 `/workspace/tmp/task23/shots/`: `pitch_drag_before.png`(변경 전 탭 방식) · `pitch_drag_after.png` · `pitch_drag_mobile_port.png` · `pitch_drag_mobile_land.png` · `pitch_drag_before_{desk,port,land}.png`.
- 백업: `/workspace/backups/baseball-3d_before_23rd/` · git tag `v0.21-before-23rd` (0a376ad).

---

## 14. 24차 — 커리어 리그별 수비 난이도 단계화 (고교 쉬움 → KBO 보통 → MLB 어려움, v0.23)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0.
사용자 원문: **"친구의 평으로는 수비가 어렵다는 평이 있음"** · **"커리어 모드에서 그 리그 올라갈수록 어렵게 하자 고등학교는 좀 쉽게!"**
추가 요구: **"다이빙이 좀 더 효율적이면 좋겠어 더 어렵잖아"** · **"유격수 같은 데서 플라잉 아웃이 너무 쉬운걸 많이 주진 않았으면 좋겠어 좀 가끔 조금 멀리 있어서 거기까지 뛰어 가야지 잡을 수 있는 어려운 플라잉 아웃만 줬으면해"**
정정: **"일어나는 시간은 나쁘지 않은 것 같은데"** → 다이빙 기상 시간은 기존 0.96초(fld 연동 0.85~1.10초) 그대로 유지.

### 1) 단일 헬퍼 `rttsDefenseTuning()` — `engine/rtts-defense.js`
- **`RTTS_DEF_TUNE`** 표 하나가 포구 반경 · 정밀 송구 시간/존 · 조준 속도/시작 반경을 전부 결정한다(매직넘버 분산 0).

| 리그 | 일반 | 파울 | 다이빙 공중 | 다이빙 땅볼 | 조준 시간 | PERFECT / GOOD / OK | 조준 속도 |
|---|---|---|---|---|---|---|---|
| `hs` 고교 · 쉬움 | 1.55m | 1.40m | **2.85m** | **2.70m** | **1.65s** | **0.30 / 0.68 / 0.96** | 1.05 |
| `kbo` KBO · 보통 | 1.20m | 1.10m | **2.60m** | **2.45m** | **1.25s** | **0.24 / 0.60 / 0.88** | 1.28 |
| `mlb` MLB · 어려움 | 1.00m | 0.92m | **2.40m** | **2.25m** | **0.95s** | **0.18 / 0.52 / 0.82** | 1.50 |

- **`rttsDefenseLeagueKey()`** — `S.careerOn && S.career.league` 이면 그 리그, 아니면 **`kbo`(보통) = '바로 한 판' 기본값**. `rttsDefenseTuning(leagueKey)` 는 명시 리그 키도 받는다(허브 UI가 `c.league` 로 호출). `rttsDefenseTierText()` → `"고교 · 쉬움" / "KBO · 보통" / "MLB · 어려움"`.
- **`rttsTryField`** — 공중: `diving ? diveAirR : (파울 ? foulCatchR : catchR)` · 땅볼: `diving ? diveGroundR : catchR` (모두 `× careerStatMul("fld")`). 18차 현실화 반경을 리그별로 단계화.
- **중요 보존** — `rttsAssistTarget()` 은 `return null` 100% 유지(손 떼면 0.000m 정지). 난이도는 오직 **포구 반경 + 정밀 송구 여유**로만 조절한다.

### 2) 정밀 송구 — 리그별 시간·존·감도
- `rttsAimBegin`: `dur = T.aimDur`, 시작 반경 `T.startR0~T.startR1`(0.72~0.94, 골드 존 바깥). `PRECISE_THROW_DUR/SPEED` 상수 제거(튜닝으로 일원화), 슬로우 모션 `PRECISE_THROW_TS = 0.27` 유지.
- `rttsAimGradeOf(r)`: `r ≤ T.perfect ? perfect : r ≤ T.good ? good : r ≤ T.ok ? ok : miss`.
- `rttsAimAccuracy`: `acc = clamp(1 − (r − 0.6·T.perfect)/(1.15 − 0.6·T.perfect), 0.05, 1)`.
- `rttsAimTick`: 조준 이동 `spd = T.aimSpeed` (고교 완화 1.05 → MLB 1.50).

### 3) 레티클 존 렌더링 — `engine/scene-sync.js` `drawFxOverlay`
- **`aimColStops()` / `aimColAt(r)`** — 색 경계가 `T.perfect / T.good / T.ok` 에 비례해 이동(고교 골드 넓고 OK 레드 구간 좁음 · MLB 골드 좁고 OK 바깥 레드 구간 넓음).
- 레티클 링: 골드 존 `zP`(후광 1.5×zP · 내부 링 1.225×zP) · GOOD 링 `zG` · **OK 링 `zO`**(악송구 시작 한계선, 벗어나면 레드 펄스) · 바깥 최대 한계 `1.0`. 픽셀 실측: hs 골드 0.30·GOOD 0.67·OK 0.95 / kbo 0.23·0.60·0.88 / mlb 0.17·0.52·0.82 (R=74.3px, 오차 ≤0.01).

### 4) 다이빙 효율 상향 — `engine/rtts-defense.js`
- **`rttsDiveAutoDir(ent)`** — 무입력·약입력(`u.mag ≤ 0.25`)이면 공중은 **낙구 예측점(`rttsPredictPoint`)**, 땅볼은 예측 요격점 방향으로 자동 돌진(0.45m 이내면 공 실제 방향, 0.25m 이내면 선수 yaw). 강한 조이스틱 입력(>0.25)은 입력 방향 그대로(자동 방향 덮어씀).
- **`RTTS_DIVE_DUR = 0.66` · `RTTS_DIVE_LUNGE_OF = 13.4` · `RTTS_DIVE_LUNGE_IF = 14.0`** (기존 9.2 / 9.6 → ×1.45). 같은 슬라이드 구간에서 다이빙 이동 거리 실측 **약 2.2m → 3.18m**.
- 다이빙 포구 반경을 일반 대비 **+1.17~1.40m** 로 확대(위 표) → 같은 시점 달리기 대비 1.2~1.8m 더 먼 타구까지 도달. 실측: CF 깊은 뜬공에서 달리기만(무입력) 2.5m·4.0m 모두 못 잡음 → 무입력 다이빙은 4.0m 포구 성공(hs·kbo·mlb 모두), 6.0m 는 실패.
- **기상 시간 변경 없음** — `RTTS_GETUP_BASE = 0.96 / MIN 0.85 / MAX 1.10` 그대로. 다이빙 포구 직후 선입력 송구는 `S.rttsPending=1` 로 버퍼 → 기상 종료(`rttsFinishGetup`) 후 `windup` 자동 시작(실측 기상 0.94초 샘플 → 0.95초 후 windup).

### 5) 내야(SS/2B/3B) 쉬운 뜬공 축소 · 원거리/텍사스 뜬공 강화 — `engine/rtts-chance-highlight.js`
- `rttsRollChance()` 내야 분기: `chasePos = pos !== "1B"` 인 SS·2B·3B 는 **텍사스 19% → 42%** (`r < 0.42`) · **팝플라이 17% → 4%** · 병살/피벗 13%(r 0.42~0.55, SS·2B 피벗 7% · DP 6%) · 땅볼 r<0.68 · 하드 r<0.82 · 라이너 r<0.96. 1루수는 기존 분포 그대로(팝 17% · 땅볼 54% · 병살 33%).
- `rttsChanceAccept` texas 분기: **`d0 = hypot(sh.x − me.x, sh.z − me.z)` 가 4.6~11.5m** 일 때만 채택(출발 위치에서 실제로 달리거나 다이빙해야 닿는 거리). 기존 `dz 1.0~16.5` · `|dx| ≤ 10.5` · `ac.d ≤ 12.5` · `ac.d+0.5 ≤ second` 유지.
- `rttsChanceBall` texas: **`c.exit /= leaguePowerMul()`** 보정 — 리그 파워 배율과 무관하게 모든 리그에서 낙하 4.6~11.5m(평균 ~8.5m) 유지. 채움 시도 160→280.
- 실측: SS 뜬공 찬스 20회 표본 hs 0/20 근거리(원거리 20/20) · kbo 1/20(19/20) · mlb 2/20(18/20), null 0. 텍사스 낙하 전부 4.6~11.5m.

### 6) UI 표시 — 커리어 허브 헤더 · 홈 매치업 · RTTS 인게임 칩
- **`index.html`** — `rtts-bar` 안에 `.rtts-chips`(정밀 송구 토글 + `#rtts-def-chip`) · `hub-chips` 맨 앞 `#hub-def-chip` · 타이틀 버튼/패치노트 부제 `v0.23`.
- **`assets/styles.css`** — `.rtts-chips` / `.rtts-def-chip` / `.hub-chip.hub-def-chip` / `.hbn-def-row·.hbn-def` 추가, `.hub-chips` 에 `flex-wrap: wrap; max-width: 100%`(세로 390·360px에서 칩 추가로 허브 밖으로 넘치던 것 방지).
- **`engine/rtts-defense.js` `syncRttsDefChip()`** — `updateRttsHUD` 에서 호출, `"🧤 수비 난이도 " + rttsDefenseTierText()`.
- **`ui/career-hub.js`** — `careerHubTopHtml` 이 `#hub-def-chip` 갱신(`rttsDefenseTierText(c.league)`), `careerNextCardHtml` 이 홈 매치업 카드에 `.hbn-def-row`(`#hbn-def-chip`) 렌더.

### 7) 테스트 훅 · 패치노트 · 문서 · 검증
- **`engine/test-hooks.js`** — `__BB.defense24` (`tuning/tuningFor/leagueKey/tierText/radii/gradeOf/Rmax/colStops/assist/chip/hubChip`).
- `data/patch-notes.js` v0.23 추가(v0.22 `latest:false`, 7개 항목 — 다이빙 효율 상향·내야 쉬운 뜬공 축소 포함) · `index.html` 버튼/부제 v0.23 · `ARCHITECTURE.md` 14장(이 문서).
- 검증: `python3 /workspace/tmp/task24/verify24.py` → **88 OK / 0 FAIL** — hs/kbo/mlb/quick 튜닝·단조(hs>kbo>mlb)·quick==kbo · 실제 포구 반경 경계 실측(5종 × 4모드) · 조준 시간 1.65/1.25/0.95초 실측·자동 확정·등급(r=0.25 hs PERFECT / kbo·mlb GOOD · r=0.90 hs OK / kbo·mlb MISS) · 레티클 링 픽셀 반경 일치 + hs vs mlb 교차 렌더 차이 · 무입력 다이빙 자동 방향·돌진 3.18m·4.0m 포구·6.0m 실패·강입력 방향 유지 · 유령 관성 0.000m · 기상 0.96초 유지·선입력 송구 연결 · 내야 찬스 분포(팝 4.1% · 텍사스 42%)·20회 표본 · 3뷰포트 겹침 0·pageerrors 0.
- 스크린샷 `/workspace/tmp/task24/shots/`: `def_hs_aim_1280.png`(고교 골드 존 넓음·PERFECT) · `def_mlb_aim_1280.png`(MLB 좁음·GOOD) · `def_hs_hub_1280.png`(허브 헤더+홈 매치업 칩) · `def_kbo_rtts_land.png` · `def_hs_rtts_port.png`.
- 회귀: `tmp/task17/verify17_fly.py` **0 FAIL** · `tmp/task23/verify23.py` 67 OK / 3 FAIL(v0.22 버전 문자열 단언만 — v0.23 범프로 인한 예상된 것) · esprima 24파일 ALL OK.
- 백업: `/workspace/backups/baseball-3d_before_24th/` · git tag `v0.22-before-24th` (45204d9).

---

## 15. 25차 — 커리어 허브 집중 훈련 버튼 직접 실행 시스템 (v0.24)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0.
사용자 원문: **"시즌 결산때마다 집중 훈련 되는건 좀 너무 빈도가 작지않아?"**
선택 카드 답변: **"커리어 허브에서 훈련 버튼으로 직접 실행 (횟수/쿨타임 제한)"**

### 1) 훈련 포인트(훈련 기회) 시스템 — `ui/career-core.js`
- **상수** `CAREER_TRAIN_START = 2` · `CAREER_TRAIN_MAX = 5` · `CAREER_TRAIN_XP_MAIN = 60` · `CAREER_TRAIN_XP_SUB = 35` · `CAREER_TRAIN_XP_BAL = 25`.
- **`newCareer`** — 새 커리어에 `trainPts: CAREER_TRAIN_START`(2) 부여 → 처음 허브에 들어오자마자 바로 눌러볼 수 있다.
- **`careerSanitize` 마이그레이션** — `trainPts == null`(25차 이전 세이브)이면 `2`로 자동 채움, 모든 경우 `clamp(0, 5)`.
- **`careerTrainPts(c)` / `careerTrainEarnPt(c, n)`** — 보유량 조회·가산(상한 5 클램프, `{ before, after, gained, capped }` 반환) · **`careerTrainPtsNote(pts)`** 안내 문구(`"핵심 경기 1판마다 +1 충전"` / 0이면 `"다음 핵심 경기를 뛰면 +1 충전돼요"`).
- **경기 종료 +1 충전** — `careerApplyGame()`(고교·KBO 핵심·MLB 직접 경기)과 `careerApplyPostseasonGame()`(가을야구)에서 `careerTrainEarnPt(c, 1)`. 결과 객체에 `out.trainPts` 기록 → 결과 카드 `cr-verdict` 끝에 `· 🏋️ 훈련 포인트 +1 (N/5)` 표시(`showCareerResult` / `showPostseasonResultCard`).
- **자동 시뮬 미충전** — `careerKboSimOne/Finalize/ToNextKey` 는 `careerApplyGame`·`careerTrainEarnPt` 를 호출하지 않는다(자동 시뮬 경기 수만큼은 지급 0).
- 기존 **시즌 결산 집중 훈련 보너스**(`careerApplySeasonGrowth` · `careerTrainingBonus`)는 그대로 유지 — 연말 추가 성장은 변경 0.

### 2) 집중 훈련 직접 실행 — `ui/career-hub.js`
- **`careerTrainXpGain(pos, key)`** — 훈련 옵션(`CAREER_TRAINING`)에서 XP 지급표 계산. **특화**: 주 스텟 +60 · 부 스텟 +35(`Object.keys(bonus)` 첫 항목이 주). 26차에서 균형 성장(`bal`)을 제거해 야수·투수 각 4개(2×2 그리드)로 정리.
  - 야수: 타격 `con+60·pow+35` · 수비/어깨 `fld+60·arm+35` · 주력 `spd+60` · 선구안 `eye+60`
  - 투수: 구속/제구/변화구/체력 각 +60
- **`careerTrainExecute(key)`** — `trainPts ≥ 1` 검사 → 1 소모 → 그 훈련을 `c.training`(이번 시즌 집중 훈련)으로 자동 선택 → `careerXpGrant(c, k, gain)` 로 스텟 XP 즉시 지급(**XP 100 도달 시 스텟 +1 영구 상승** · 상한 99 / 하한 30 · `careerXpGrant` 기존 롤오버 규칙 그대로) → OVR 재계산 → `saveCareer()` 즉시 저장 → 결과 `{ ok, key, name, items[], pts, max, ovrBefore, ovrAfter }` 반환 및 `careerTrainLast`(세션 메모리) 보관. `trainPts === 0` 이면 `{ ok:false, reason:"훈련 기회가 없어요 — 다음 핵심 경기를 뛰면 +1 충전돼요" }` 가드(이중 차감 0).
- **`careerHubTrainHtml(c)` 개편**
  - 상단에 **`🏋️ 남은 훈련 기회: N / 5`** 배지(`#hb-train-pts`) + 5칸 핍(`.htp-pips i.on`) + 안내 문구(`#hb-train-pts-note`).
  - 결과 배너 **`careerTrainResultHtml(careerTrainLast)`** (`#hb-train-result`): `"🏋️ 타격 집중 훈련 완료! 컨택 XP +60 · 파워 XP +35 · 파워 62 → 63! · 훈련 기회 1 / 5"` — 스텟 상승분은 `em.htr-lv` 골드 강조, 등장 팝 애니메이션 `@keyframes htr-pop`.
  - 훈련 카드 4개(26차 2×2)를 `.hb-train-cell` 래퍼로 감싸 각 카드마다 기존 선택 버튼 `.hb-train-opt` + **`🏋️ 훈련 실행 (-1회)`** 버튼 `.hb-train-run[data-run]` 배치. `trainPts === 0` 이면 4개 모두 `disabled` + 비활성 스타일.
  - 이번 시즌 훈련 계획의 스텟 미리보기에 **XP 미니 게이지**(`.htp-xpbar` · `careerXpGauge` 0~99%) 추가 — 실행 직후 즉시 갱신.
  - `renderCareerHub()` 에서 `.hb-train-run` 클릭 바인딩(`careerTrainExecute` → `playSound("nice")` → `renderCareerHub()`), `.hb-train-opt` 선택 바인딩은 그대로.
- **탭 숫자 뱃지** — `index.html` `#hub-tab-train` 안에 `<b class="hub-tab-badge hidden" id="hub-train-badge">` · `careerHubTopHtml` 에서 `trainPts > 0` 이면 숫자 표시(빨간 pill) · 0이면 `hidden`.

### 3) CSS — `assets/styles.css`
- `.hub-tab-badge`(탭 숫자 pill) · `.hb-train-cell` · `.hb-train-run`(골드 버튼 / disabled 회색) · `.hb-train-pts` · `.htp-badge` · `.htp-pips` · `.htp-note(.empty)` · `.hb-train-result` · `.htr-head/.htr-items/.htr-it/.htr-lv/.htr-pts` · `.hb-train-preview .htp-xpbar` + `@keyframes htr-pop`.
- 데스크톱(`min-width:900px`) 확대 사이즈 · 가로 폰(`max-height:480px`) 압축 블록을 파일 끝에 추가(훈련 그리드 gap·버튼·미리보기 3열·긴 설명문 `.htn-direct` 숨김·등급표 숨김) → **가로 폰에서 카드 내부 잘림 0**(기존 `.hb-train-plan` 52px 넘침도 함께 해소).
- `.hb-train-pts` 는 flex-wrap 으로 390px 세로에서도 배지·핍·안내 1줄 안에 들어감.

### 4) 테스트 훅 · 패치노트 · 문서 · 검증
- **`engine/test-hooks.js`** — `__BB.train25` (`pts/max/start/exec/gain/earn/last/resetLast/note/html/badge/row/resultBox/runBtns`) + `__BB.career.trainPts/trainExec/trainGain`.
- `data/patch-notes.js` v0.24 추가(v0.23 `latest:false`, 7개 항목) · `index.html` 타이틀 버튼/부제 `v0.24` · `ARCHITECTURE.md` 15장(이 문서).
- 검증: `python3 /workspace/tmp/task25/verify25.py` → **74 OK / 0 FAIL** — 새 커리어 `trainPts=2`·탭 뱃지 '2'·상단 배지 '2 / 5'·핍 2/5 · 옛 세이브 마이그레이션 2 · 클램프 0~5 · XP 규칙(야수·투수 전 항목) · 실제 DOM 클릭 `trainPts 2→1`·컨택 XP 10→70·파워 90→125 롤오버(파워 62→63)·결과 배너·미니 게이지[70,25,0…]·`training='hit'` 자동 선택·localStorage 즉시 저장·새로고침 후 유지 · `trainPts=0` 버튼 5개 disabled·안내 문구·뱃지 숨김·직접 호출 가드·중복 차감 0 · 고교/KBO/MLB 경기 종료 +1·상한 5 클램프·상한에서 +0·KBO 자동 시뮬 17경기 미충전·결과 카드 `🏋️ 훈련 포인트 +1 (3/5)` · 실제 settle `growth.con.bonus=2`(컨택 60→67)·`trainingGrowth` 비교 · 3뷰포트 겹침/잘림/카드 내부 잘림 0 · pageerrors 0 · consoleErrors 0.
- 스크린샷 `/workspace/tmp/task25/shots/`: `train_tab_1280.png`(배지 2 · 미선택) · `train_done_1280.png`(결과 배너 · 파워 62→63) · `train_empty_390.png`(0회 · 버튼 비활성 · 주력 57→58) · `train_tab_land.png` · `train_done_land.png`.
- 회귀: `tmp/task17/verify17_fly.py` **0 FAIL** · `tmp/task24/verify24.py` 83 OK / 4 FAIL(v0.23 버전 문자열·패치노트 단언만 — v0.24 범프로 인한 예상된 것) · esprima 24파일 ALL OK.
- 백업: `/workspace/backups/baseball-3d_before_25th/` · git tag `v0.23-before-25th` (986a7d8).

---

## 16. 27차 — 2026 실제 소속 원복 + 컨센서스 OVR 140명 + 매 시즌 동적 팀 전력 공식 (v0.25)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0.
근거 데이터: `/workspace/tmp/kbo-2026-consensus-ovr.json` · `.md` (140명 `team2026Id`·`recOvr`·`repDelta`·`finalOvr`·`consensusNotes`·`sources[]` + `teamSummary2026` + `simulation`).

### 1) 2026 시즌 실제 소속 원복 — `data/kbo-rosters.js` · `data/kbo-full-roster.js`
- 2026-27 FA로 옮긴 4명을 **2026 시즌 실제 소속**으로 되돌렸다. 140명 안에서 팀을 옮긴 선수는 이 4명이 전부.

| 선수 | 2026 소속(원복) | 2026 등번호 | 포지션 | finalOvr | (참고) 2027 소속 |
|---|---|---|---:|---:|---|
| 구자욱 | **삼성** | #5 | 좌익수 | 86 (84+2) | SSG |
| 홍창기 | **LG** | **#51** | 좌익수 | 61 (62−1) | KIA (#17) |
| 김호령 | **KIA** | #27 | 중견수 | 73 (72+1) | 키움 |
| 박동원 | **LG** | #27 | 포수 | 61 (62+0) | 두산 |

  - 홍창기의 KIA 2027 등번호는 17번이지만 **2026 LG 시절 번호는 51번**(KIA에서 17번을 고른 이유가 LG 박해민 #17을 따른 것) → LG 박해민(#17)과 겹치지 않게 **#51**로 정리.
  - 포지션 중복 정리: KIA **김호령 중견수 · 박정우 좌익수**(홍창기 이탈) / LG **홍창기 좌익수 · 송찬의 우익수 · 박동원 포수** / 삼성 **구자욱 좌익수 · 박승규 우익수**.
- 구단별 핵심 인원(2026 실제 소속): **KIA 14 · 삼성 15 · 두산 13 · KT 14 · SSG 13 · LG 16 · 한화 14 · NC 14 · 롯데 14 · 키움 13 = 140명**(`KBO_FULL_ROSTER_META.core` 동기화).
- **경기용 9명 선발 보장** — `KBO_ROSTERS[clubId].lineup` 은 항상 **9명 · 9개 수비 포지션(포수·1루수·2루수·3루수·유격수·좌익수·중견수·우익수·지명타자) 각 1명 · 등번호 중복 0**.
  - 13명 구단(SSG·두산·키움)의 빈 자리는 1군 비핵심 야수 1명이 보충(`fill: true`, `finalOvr: null` → 핵심 140명·OVR·⭐ 제외): **SSG 김성욱 #31 좌익수 · 두산 양석환 #53 지명타자 · 키움 이주형 #2 중견수**.
  - 14명 초과 구단의 남는 핵심 야수는 `bench`(핵심 백업): **삼성 김성윤 #39 · LG 이재원 #52 · LG 이주헌 #63** — 핵심 140명·OVR 배지·⭐에는 포함, 경기 선발 9명에서는 제외.
  - `data/kbo-full-roster.js`(전체 1,037명)도 4명을 2026 소속으로 이동(삼성 99·LG 105·두산 101·SSG 116·키움 98, KIA 109 그대로 · 합계 1,037명)하고 `KBO_FULL_ROSTER_META`(total·g1·core) 갱신 → 선수단 모달 목록과 ⭐ 핵심 카운트가 실제로 일치.
- `lineup` 튜플 형식 확장: `[num, name, pos, con, pow, spd, arm, fld, eye, recOvr, repDelta, finalOvr, ovrNote, fill?]`, 투수 객체에 `recOvr·repDelta·finalOvr·ovrNote` 추가. 로드 직후 후처리에서 `lineupObj`(9명 선발) · `benchObj`(핵심 백업) · `fill` · `ovr = finalOvr` 생성.

### 2) 컨센서스 OVR 140명 반영 — `data/kbo-rosters.js` · `engine/career-sim.js` · `ui/career-hub.js`
- `finalOvr = clamp(recOvr + repDelta, 48, 97)` · `repDelta` −1~+2 · 61명 조사(50명 보정) · 전 140명에게 **`recOvr`·`repDelta`·`finalOvr`·짧은 컨센서스 노트(`ovrNote`)** 명시 부여. 예: 김도영 97 · 오스틴 89 · 박성한/구자욱/최원준 86 · 곽빈 85 · 김재윤 84 · 힐리어드/고영표 83 · 허인서/전상현 73 · 안우진 70 · 김택연 64 · 홍창기 61 · 문보경 60.
- **기존 gameplay 스텟 100% 보존** — 타자 `con/pow/spd/arm/fld/eye` · 투수 `era/velo/role/throws/arsenal/pk/sig/tat{vel,ctl,brk,sta}` 는 한 값도 바꾸지 않았다(백업 대비 140명 전수 비교 0 diff). `careerOvrFor(pos, stats)`(유저 OVR)도 그대로.
- **`engine/career-sim.js`**
  - `careerKboCoreEntries(clubId)` — 핵심 140명 맵(선발 non-fill + bench + pitchers). `careerKboCoreNames/Numbers` 가 bench 포함·fill 제외로 갱신.
  - `careerKboPlayerOvr(pos, stats, finalOvr)` — `finalOvr` 우선, 없으면 기존 `careerOvrFor(pos, stats)`.
  - `careerKboRosterList(clubId)` 각 행에 `ovr: { recOvr, repDelta, finalOvr, note }` 반환(핵심만, 비핵심 null).
  - `careerTeamObject` 선발 엔트리에 `ovr`·`fill` 필드 추가(경기 로직은 기존 9명 그대로).
- **`ui/career-hub.js` 선수단 모달**
  - 핵심 선수 이름 옆 **OVR 배지** `.rm-ovr`(상향 `up` 초록 · 하향 `down` 빨강 · 중립 파랑), `title` 툴팁에 `OVR 86 (recOvr 84 +2) · 컨센서스 +2 · …` 요약.
  - 필터에 **`⭐ 핵심 N`** 버튼 `.rm-flt-core[data-grp="core"]` 추가(구단 핵심만 모아 보기 · OVR 배지가 한 화면에 들어옴).
  - 모달 하단(`#rm-foot`)에 **`2026 팀 평균 OVR xx.xx`** 표시.

### 3) 고정 승률 폐지 → 매 시즌 동적 팀 전력 공식 — `engine/career-sim.js` · `data/teams-world.js`
- **`careerClubBaseOvr(clubId)`** — 2026 실제 소속 핵심 선수 `finalOvr` 평균(지연 캐시). 값: KIA **70.79** · 삼성 **70.27** · 두산 **69.15** · KT **69.07** · SSG **65.85** · LG **63.88** · 한화 **63.71** · NC **63.64** · 롯데 **63.57** · 키움 **63.08**.
- **시즌 컨디션(결정론적)** — `careerKboSeasonForm(clubId, year) = gaussian(hash("kbo-form:club:year:a/b")) × 4.5` (Box-Muller, `Math.random` 미사용 · `careerHash` 0~2^31−1 범위 정규화) · `careerKboSeasonScore = base + form`. 같은 해에는 정규시즌 내내 일관, 새 해가 되면 다시 굴러감.
- **단일 경기 승률(Elo/Bradley-Terry형)** — `careerKboWinProb(a, b) = 1 / (1 + 10^(-(scoreA − scoreB) / 16))` (1 OVR ≈ 승률 +3.6%p) · 정규시즌 무승부 **5.5%** 별도(`CAREER_KBO_DRAW_P`).
- **유저 개인 보정** — `careerKboUserBoost(c) = clamp((OVR − 60) × 0.32, −3, +9)` OVR 스케일: 60 → 0 · 65 → +1.6 · 70 → +3.2 · 80 → +6.4 · 90+ → +9 (신인 영향 작음 · 80+ 에이스급이면 팀을 끌어올림).
- **적용 지점** — `careerKboSimOurRound`(우리 팀 자동 시뮬, `my = seasonScore(me) + userBoost`) · `careerKboSimOtherGames`(같은 라운드 다른 4경기) · `careerPsSimSeries`(WC→준PO→PO→KS 시리즈 시뮬, 유저 팀에만 보정). `careerStandingsView` 행에 `baseOvr·seasonForm·seasonScore`(KBO만) 추가.
- **호환** — `data/teams-world.js` `KBO_CLUB_STRENGTH` 를 2026 팀 평균 OVR 값으로 동기화(고정 승률 아님 · 호환용), `KBO_POWER_RANK` 도 2026 OVR 내림차순(KIA·삼성·두산·KT·SSG·LG·한화·NC·롯데·키움)으로 갱신(동률 시드·`careerClubRankHint` 폴백). 고교·MLB 시뮬(`careerSimLeagueRound`)은 기존 0.5/0.5 그대로.

### 4) 커리어 허브 표시 — `ui/career-hub.js` · `assets/styles.css`
- **홈 매치업 카드** — 양 팀 옆 `.hbn-ovr` 배지: `OVR 70.8 ▲+3.0` (팀 평균 OVR + 이번 시즌 컨디션 · 툴팁에 기준 OVR·컨디션·예상 전력). 세로 폰(≤520px)·가로 폰(높이≤480)에서는 `OVR` 접두어(`.ovl`)와 간격을 숨겨 가로 넘침 0.
- **순위/일정 탭 순위표** — 팀 칸 오른쪽 `.hb-tm-ovr` 에 `70.8▲` (▲ 초록/▼ 빨강/– 회색 · 툴팁에 상세). 안내 문구에 `팀 OVR = 2026 컨센서스 평균 · ▲▼ 이번 시즌 컨디션(±4.5)으로 매 시즌 전력이 바뀝니다` 추가.
- CSS: `.rm-ovr(.up/.down)` · `.rm-flt-core` · `.hbn-ovr(.up/.down/.flat)` · `.hb-tm-ovr(.up/.down/.flat)` + 데스크톱(`min-width:900px`)·가로 폰(`max-height:480px`)·세로 폰(`max-width:520px and orientation:portrait`) 조정. 가로 폰 홈 `hb-goal` 카드의 기존 19px 내부 넘침도 압축 규칙으로 해소(카드 내부 잘림 0).

### 5) 테스트 훅 · 패치노트 · 문서 · 검증
- **`engine/test-hooks.js`** — `__BB.career27` (`baseOvr/allBase/seasonForm/seasonScore/winProb/userBoost/sigma/drawP/coreCount/coreNames/coreOvr/coreOvrAll/startingNine/teamObject/psSim`) + `__BB.career.kboRoster(id)` 에 `recOvr/repDelta/finalOvr/ovrNote/fill/bench/baseOvr` 확장.
- `data/patch-notes.js` v0.25 추가(v0.24 `latest:false` · 9개 항목) · `index.html` 타이틀 버튼/부제 `v0.25` · `ARCHITECTURE.md` 16장(이 문서, 15장의 남은 균형 성장/5개 문구도 2×2/4개로 정리).
- 검증: `python3 /workspace/tmp/task27/verify27.py` → **78 OK / 0 FAIL** — 2026 소속 4명(구자욱 삼성·홍창기 LG·김호령 KIA·박동원 LG, 타 구단 중복 0) · 10구단 선발 9명/9포지션/등번호 중복 0 · 핵심 140명·전체 1,037명·⭐카운트 일치 · 변경 6구단 실제 커리어 경기 시작 OK(pageerrors 0) · 140명 finalOvr·recOvr·repDelta JSON 전수 일치 + 주요 15명 · gameplay 스텟 보존 · 팀 평균 OVR 10구단(70.79/70.27/69.15/69.07/65.85/63.88/63.71/63.64/63.57/63.08) · 공식(sigma 4.5·무승부 5.5%·winProb 71v70=0.5359·결정론·컨디션 분포 평균 0.34/표준편차 4.55)·유저 보정(60→0·70→3.2·80→6.4·90+→9) · **20시즌(year 1..20) 시뮬: 우승 6개 팀(KIA×6·SSG×4·삼성×4·두산×3·NC×2·KT×1)·정규 1위 6개 팀·두산 1위 5회/우승 3회** · 선수단 모달 OVR 배지·툴팁·⭐ 핵심 필터·팀 평균 · 매치업/순위표 배지 값/툴팁 · 3뷰포트(1280×720·390×844·844×390) 겹침·잘림 0 · pageerrors 0.
- 데이터 보존: `tmp/task27/data_check27.py` → 백업 대비 140명 gameplay 스텟 0 diff · 이동은 FA 4명뿐 · 등번호 변경은 홍창기 17→51 하나.
- 회귀: `tmp/task17/verify17_fly.py` **0 FAIL** · `tmp/task27/regress26/verify26.py` **37 OK / 0 FAIL**(초록 +1·2×2 그리드) · esprima 24파일 + 인라인 스크립트 ALL OK.
- 스크린샷 `/workspace/tmp/task27/shots/`: `roster_samsung_1280.png`(구자욱 삼성 86·김재윤 84) · `roster_lg_1280.png`(홍창기·박동원 LG·오스틴 89) · `hub_standings_1280.png` · `hub_home_1280.png` · `roster_lg_390.png` · `hub_standings_390.png` · `hub_home_390.png` · `roster_lg_land.png` · `hub_standings_land.png` · `hub_home_land.png`.
- 백업: `/workspace/backups/baseball-3d_before_27th/` · git tag `v0.24-before-27th` (bbd65aa).

---

## 17. 28차 — 내야(SS/2B/3B) 플라잉 아웃 축소 & 땅볼·병살·직선타 강화 (v0.26)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0. 수정 파일: `engine/rtts-chance-highlight.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` (그 외 코드 0줄 변경).

### 1) `rttsRollChance()` 내야 찬스 분포 재편 — `engine/rtts-chance-highlight.js`
사용자 원문: **"그리고 유격수 같은거 수비할때 플라잉 아웃 조금만 나오게 해줘 계속 나오니까 재미없어 이건 28차로 같이 돌려"**
24차에서 텍사스 42% + 팝플라이 4% = **46%**까지 올려 둔 SS·2B·3B 뜬공을 **13%**로 크게 줄이고, 남은 87%를 땅볼·강습·병살/피벗·직선타로 재배분했다. `chasePos = pos !== "1B"` (SS·2B·3B만) 분기만 바꿨고 **1루수는 기존 임계값 그대로**(`tDp 0.34 · tPiv 0.26 · tGround 0.54 · tHard 0.68 · tLiner 0.83` · texas 없음).

| kind | 24차 (SS/2B/3B) | 28차 (SS/2B/3B) | r 구간 (28차) |
|---|---:|---:|---|
| `texas` (달려가 잡는 원거리 뜬공) | 42% | **10%** | `r < 0.10` |
| `pivot` (SS/2B 피벗) · 1루주자 + 0/1사 | 7% | **9%** | `r < 0.19` |
| `dp` (병살 땅볼) · 1루주자 + 0/1사 | 6% | **8%** (3루수는 `pivot` 없이 17%) | `r < 0.27` |
| `ground` (땅볼) — 병살 조건이 아니면 병살 밴드를 흡수 | 13% | **43%** (무주자 60%) | `r < 0.70` |
| `hard` (강습·하드 원바운드) | 14% | **15%** | `r < 0.85` |
| `liner` (직선타) | 14% | **12%** | `r < 0.97` |
| `pop` (제자리 팝플라이) | 4% | **3%** | `r ≥ 0.97` |
| **뜬공 합계 (texas + pop)** | **46%** | **13%** | |
| **비뜬공 합계 (ground · hard · dp · pivot · liner)** | 54% | **87%** | |

- 2사 또는 1루 주자가 없을 땐 `pivot`/`dp` 밴드(10~27%)가 `ground`로 흡수 → 무주자 기준 ground 60% · hard 15% · liner 12% · texas 10% · pop 3%.
- `weak`(느린 내야안타성 약한 땅볼) 확률 `0.06` 그대로 — 24차와 동일하게 ground/dp/hard에만 실린다.
- `rttsChanceAccept()`의 texas 거리 제한(**출발 위치에서 4.6~11.5m**)과 `rttsChanceBall()`의 texas 280회 시도·리그 파워 보정(`c.exit /= _pm`)도 손대지 않았다 — 10%로 줄었어도 나올 때는 여전히 달려가야 닿는 뜬공만.
- `rttsAssistTarget()` 유령 자동 끌어당김 `null` · 다이빙 효율 상향/기상 **0.96초** · `rttsDefenseTuning()` 리그별 난이도(고교/KBO/MLB) · 외야(LF/CF/RF) 찬스 분포 전부 100% 보존 (`engine/rtts-defense.js` diff 0줄).

### 2) 패치노트 · 타이틀 버전
- `data/patch-notes.js` 최상단 **v0.26**(2026.12.29 · latest · 7개 항목): 내야 플라잉 아웃 46%→13% · 텍사스 10%(4.6~11.5m) · 땅볼 43%+강습 15% · 병살/피벗 17%(피벗 9%·병살 8%) · 직선타 12% · 1루수/외야 보존 · 기존 기능 보존. v0.25는 `latest:false`·`newLabel:""`.
- `index.html` 타이틀 패치노트 버튼 `v0.26` · 부제 `전체 개발 히스토리 v0.1 → v0.26`.

### 3) 검증 · 배포
- `python3 /workspace/tmp/task28/verify28.py` → **69 OK / 0 FAIL**:
  - **분포(500회 표본 + 12000회 정밀)**: SS·2B·3B 모두 뜬공(texas+pop) **13.1~13.6%**(무주자·1루주자·2사 전부, 기준 10~17%) · 비뜬공 83~88%. 12000회 정밀 texas 10.0% · pop 3.0~3.2% · 무주자 ground 60.2% · hard 15.4% · liner 11.3% · 1루주자 0사 피벗 8.8~9.1% · 병살 7.9~8.2%(합 17%) · 3루수 병살 17.2% · 2사엔 병살/피벗 0%.
  - **백업(`/workspace/backups/baseball-3d_before_28th`, v0.25) 대비**: SS/2B/3B 뜬공 46.0%(texas 42%+pop 4%) → 13.2% · 1루주자 병살/피벗 13% → 17%. **1B·LF·CF·RF는 같은 seed에서 카운트 100% 동일**(1B: texas 0% · pop 17% · 1루주자 dp 34%; CF: fly 55% · 2루주자 assist 30%).
  - **타구 생성**: 텍사스 3리그×3포지션×20회 전부 채움(null 0) · 낙하 거리 4.70~11.48m(4.6~11.5m 안) · ground 발사각 -15.7~-2.3° · hard -17.9~-8.4° · liner 3.0~14.9° · pop 47.3~60.9° · dp -16.0~-2.0° · texas 34.3~46.0° · 피벗(SS←2B, 2B←SS/3B) 40/40 채움 · 발사각 최대 1.9°(<8° 땅볼).
  - **실제 플레이 스모크**: SS·2B·3B 텍사스 뜬공을 조이스틱으로 뒤로 달려가 포구 완료(낙하 9.3m/7.4m/5.8m · 157/168/158프레임 · 뒤로 8.5/7.2/2.5m).
  - 보존: hs 1.55 / kbo 1.20 / mlb 1.00 · quick=kbo · 기상 0.96초 · `rttsAssistTarget()===null` · 수정 파일 3개(engine/data/index) · pageerrors 0 · consoleErrors 0(benign shader 제외).
- 회귀: `python3 /workspace/tmp/task17/verify17_fly.py` → **FAILS 0** · pageerrors 0.
- `esprima`: 저장소 `.js` 24파일 + `index.html` 인라인 스크립트 2블록(오류 표시·회전) OK.
- 스크린샷 `/workspace/tmp/task28/shots/`: `title_1280.png` · `patchnote_v026_1280.png` · `patchnote_v026_390.png` (v0.26 최신 항목 렌더 확인).
- 백업: `/workspace/backups/baseball-3d_before_28th/` · git tag `v0.25-before-28th` (2ccd7af).

---

## 18. 29차 — 커브 등 구종 꺾임 대폭 강화 + 커리어 투수 구종 한정/해금 (v0.27)

새 파일 없음(기존 모듈 확장). 로드 순서·파일 목록 변화 0. 수정 파일 11개: `engine/gameplay-sim.js` · `engine/scene-sync.js` · `engine/career-sim.js` · `engine/test-hooks.js` · `ui/career-core.js` · `ui/career-hub.js` · `ui/hud-comm.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

사용자 원문: **"그 투수 구종 퀄리티좀 올려줘. 커브가 너무 안꺾여"** · **"커리어 모드에서 투수 구종 한정되게 해줘"**

### 1) 전 구종 무브먼트(가속도) 재설계 — `engine/gameplay-sim.js` `PITCH_BOOK`

| 구종 | km/h | ax (좌−/우+) | ay (하−) | 중간 꺾임(실측) 횡 / 종 |
|---|---:|---:|---:|---|
| 포심 `four` | 151 | 0.0 | +1.0 (라이징) | 0.0 / **+2.0cm** |
| 투심 `two` | 147 | −6.4 | −2.6 | **−13.8 / −5.6cm** |
| 슬라이더 `slider` | 136 | +9.4 | −4.2 | **+23.7 / −10.6cm** |
| 커브 `curve` | 121 | +3.6 | −15.6 | **+11.5 / −49.8cm** |
| 체인지업 `change` | 131 | −5.8 | −6.8 | **−15.8 / −18.5cm** |
| 포크 `fork` | 134 | +0.6 | −14.8 | **+1.6 / −38.5cm** |

- 구종별 꺾임 = `0.125 × a × T²` (T = 릴리스→플레이트 비행 시간). 중간 지점 기준이며 **음수 종 = 떨어짐**. 커브는 −25.0cm(기존) → **−49.8cm**로 2배.
- 계획안의 `ay -15.2 / ax 8.8 / ay -13.6`은 실제 릴리스 거리(18.19m가 아닌 17.43m) 기준으로 계산하면 커브 −48.6·슬라이더 −22.2·포크 −35.4cm로 목표(≥48 / ≥23 / ≥38cm)에 살짝 못 미쳐, **`curve ay -15.6 · slider ax 9.4 · fork ay -14.8`** 로 소폭 보정했다.
- AI 투수(`releaseAiPitch`·`releaseRttsPitch`)와 유저 투수(`releaseUserPitch`) 모두 같은 `PITCH_BOOK` 가속도를 쓰므로 양쪽 타석 모두에 그대로 반영된다. 구속(`kmh`)·`pk` 실제 구속·`arsenal` 한정 로직은 무변경.

### 2) 미리보기 궤적 = 실제 공 궤도 100% 일치 — `pitchPreviewParams()` · `PITCH_PREVIEW`

- `T` 를 `(MOUND_Z - PLATE_Z)/mps`(18.19m) → **`(PITCH_PREVIEW.z0 - PLATE_Z)/mps`** 로 변경. 실제 릴리스 지점(`pitcherReleasePoint()` 실측 **x −0.13 · y 1.99 · z 17.68**, 마운드에서 0.76m 앞)과 시작점을 일치시켰다(`PITCH_PREVIEW = { x0: -0.13, y0: 1.99, z0: 17.68 }`).
- 미리보기 `brk` 도 굿(GOOD) 릴리스와 같은 이중 체력 보정 `0.95 × (0.76+0.24·stam) × (0.75+0.25·stam)` 를 쓰고, 구속은 실제 릴리스처럼 `Math.round()` 로 맞췄다(랜덤·등급 가감 제외).
- 실측(굿 릴리스·체력 100·바로 한 판): 6구종 모두 **미리보기 breakX/Y 와 실제 중간 꺾임 오차 ≤ 0.1~0.3cm**(측정 보간 잔차). 이전에는 커브가 −52.9cm(미리보기) vs −48.5cm(실제)로 4cm 이상 어긋나 있었다.

### 3) ABS 통과점 서브프레임 보정 — `pitchCrossPointAt()` — `engine/gameplay-sim.js`

- 60fps 프레임 스텝은 플레이트를 최대 0.6m 지나친 뒤(`b.z <= PLATE_Z`)에 판정했음 → 낙차가 큰 구종은 통과점이 조준점보다 아래로 밀렸다(커브 최대 −8cm).
- `updatePitchFlight()` 의 두 교차 분기(투수/RTTS 모드 · 타격 모드)에서 `pitchCrossPointAt(b)` 로 **일정 가속도 궤적을 지나친 시간만큼 역산**: `back = (PLATE_Z - b.z)/b.vz`, `x' = x + vx·back + ½·ax·back²` (y 동일). `S.zoneMark`·`S.pitchMarks`·`S.pitchInfo.crossed` 판정이 모두 이 좌표를 쓴다.
- 검증: 6구종 전부 존 중앙 (0, 0.90) · 코너 (0.20, 1.22) 조준 시 **통과점 오차 0.00cm**(≤0.6cm 기준). 초속 보정(`computePitchVelocities`)은 기존 그대로 `vy = (py − y0 − ½·ay·t²)/t` 로 포물선 높이를 맞춘다(커브 정점 y 2.09m).

### 4) 궤적 점선 가독성 — `engine/scene-sync.js` `drawFxOverlay` 미리보기 블록

- 표본 `N 16 → 22`. `bigArc = clamp(max(|breakY|,|breakX|)/0.5, 0, 1)` 로 **점선 두께(2.6→3.6px)·외곽(5.4→6.8px)·글로우(8→14)·화살촉(8→10)·대시 길이([11,6])** 를 키워 커브·포크·슬라이더가 굵은 포물선으로 보이게 했다.
- 라벨 폰트 `10.5~13.5px` 로 확대, 알약 배경 불투명도 상향(`rgba(4,12,22,0.86)`), 위치 보정(±84/±20). 라벨 예: `커브 · 횡 +11cm · 종 -50cm`(바로 한 판) · `슬라이더 · 횡 +34cm · 종 -15cm`(고교 리그는 구속 배율 0.84로 비행시간이 길어 꺾임이 더 큼).

### 5) 커리어 투수 구종 한정·해금 — `ui/career-core.js` · `engine/career-sim.js` · `ui/hud-comm.js` · `ui/career-hub.js` · `assets/styles.css`

- **`ui/career-core.js`**: `CAREER_PITCH_ORDER`(6종) · `CAREER_PITCH_START_ARSENAL = ["four","slider","change"]` · `CAREER_PITCH_UNLOCK_COST = 2` · `CAREER_PITCH_NAME`. `newCareer()` 는 투수일 때 `arsenal: ["four","slider","change"]`. `careerSanitize()` 마이그레이션: 투수인데 arsenal 이 없으면 기본 3구종, 있으면 유효 구종만 `CAREER_PITCH_ORDER` 순서로 정규화(포심 항상 보유) · 야수는 `null`. 헬퍼: `careerPitchArsenal(c)` · `careerPitchOwned(c,k)` · `careerPitchUnlock(c,k)` (훈련 기회 −2 → `c.arsenal.push(k)` → 정렬 → `careerPitchUnlockLast` · `saveCareer()` · `{ok,key,name,pts,cost,arsenal}`).
- **`engine/career-sim.js`** `careerSubUserInTeam()`: 유저 투수 슬롯(`team.pitchers[0]`)에 `arsenal: careerPitchArsenal(c)` 덮어쓰기 — 고교/MLB(기본 6구종 로스터)도 커리어 내에서는 보유 구종만.
- **`ui/hud-comm.js`**: `updatePitchGrid()` 가 `arsenal` 없는 투수에 `["four"]` 안전 기본값, `isPitchCtrl()` 이면 `S.selectedPitch` 가 보유 구종 밖일 때 `arsenal[0]` 으로 자동 보정. 버튼 클릭 가드도 `indexOf` 로 통일. (기존 `makeCatcherSign()` · `beginAtBat()` · `releaseUserPitch()` 도 모두 arsenal 기준 — 릴리스 시 비보유 구종은 `arsenal[0]` 로 강제.)
- **`ui/career-hub.js`**: `careerPitchUnlockHtml(c)` — 집중 훈련 탭 하단 `#hb-arsenal-card` (`🎯 새 구종 습득 — 내 구종 N / 6종`). 보유 구종 칩(구종색·무브먼트 아이콘·구속) + 미보유 3구종 카드(`투심`·`커브`·`포크`, `.hba-btn data-unlock`, 기회<2면 비활성 '훈련 기회 2회 필요'). 습득 직후 초록 배너 `#hb-unlock-result` — **"🎯 커브 습득! 이제 경기에서 던질 수 있어요"** + 남은 기회. 허브를 다시 열 때(`openCareerHub`) 배너 초기화. `careerHubTrainHtml()` 은 투수(`c.pos === "P"`)일 때만 이 카드를 붙인다. 허브 본문은 `.hub-pane.active` 의 `overflow-y: auto` 로 하단 카드까지 스크롤된다(가로 폰은 `#hub-pane-train.active` 만 스크롤 허용).
- **`assets/styles.css`**: `.hb-arsenal` · `.hba-owned/.hba-own` · `.hba-grid` (3열 → ≤520px 2열) · `.hba-card/.hba-head/.hba-ico/.hba-desc/.hba-btn(.off/[disabled])` · `.hba-done` · `.hb-unlock-result` + `min-width:900px` 확대 · `max-height:480px` 가로 폰 압축 + `#hub-pane-train.active { overflow-y:auto; grid-template-rows: minmax(0,1fr) auto auto; }`.

### 6) 테스트 훅 · 패치노트 · 문서 · 검증

- **`engine/test-hooks.js`**: `__BB.pitch29` (`book/previewAll/crossPoint/visiblePitches/homeArsenal/awayArsenal`) · `__BB.career29` (`arsenal/startArsenal/unlockCost/unlock/owned/sanitize/lastUnlock/html/homeArsenal/applyTeams`).
- `data/patch-notes.js` 최상단 **v0.27**(2026.12.29 · latest · 8항목, v0.26 `latest:false`) · `index.html` 타이틀 버튼/부제 `v0.27`.
- **검증 `python3 /workspace/tmp/task29/verify29.py` → 82 OK / 0 FAIL**:
  - PITCH_BOOK 6구종 ax/ay · 미리보기 break: 커브 −49.8cm(≥48) · 슬라이더 +23.8cm(≥23) · 포크 −38.5cm(≥38) · 포심 +2.1cm · 체인지업 −15.8/−18.5cm · 투심 −13.8/−5.6cm · 6구종 무브먼트 벡터 최소 간격 13.0cm.
  - 실제 비행 실측: 6구종 모두 실제 중간 꺾임 = 미리보기(오차 ≤0.3cm) · ABS 통과점 오차 0.00cm(존 중앙·코너) · 커브 정점 2.09m · 프레임당 통과 25~32프레임.
  - 커리어: 새 투수 3구종 · 옛 세이브 마이그레이션 · 허브 카드(미보유 3구종·−2회 버튼) · 신인 경기 버튼 3개(four/slider/change) · 사인 400회 분포 {four 210, slider 99, change 91} · 비보유 선택 자동 보정 · **커브 클릭 → trainPts 2→0 · arsenal `four,slider,curve,change`** · 배너 · localStorage 저장 · 기회 0회 비활성 · **재경기 버튼 4개(curve 포함) · 사인 500회에 curve 72** · 새로고침 유지 · '바로 한 판' 6구종 · AI 양현종 4구종(300구 분포 4구종만).
  - pageerrors 0 · consoleErrors 0(benign shader 제외).
- 회귀: `python3 /workspace/tmp/task17/verify17_fly.py` → **FAILS 0** · pageerrors 0. `esprima` 저장소 .js 24파일 OK · `tmp/task22/scope_check.py` 미해결 참조 0.
- 스크린샷 `/workspace/tmp/task29/shots/`: `pitch_curve_arc_1280.png`(커브 파란 포물선·`커브 · 횡 +11cm · 종 -50cm` 라벨·6버튼) · `pitch_career_3pitches_1280.png`(고교 신인 투수 3버튼 포심·슬라이더·체인지업) · `hub_pitch_unlock_1280.png`(새 구종 습득 카드, 3/6종) · `hub_pitch_unlocked_1280.png`(습득 후 `🎯 커브 습득! 이제 경기에서 던질 수 있어요` 배너 · 4/6종).
- 백업: `/workspace/backups/baseball-3d_before_29th/` · git tag `v0.26-before-29th` (`38c36fd`).

## 19. 30차 — 커리어 허브 홈 대청소 + 야갤/엠팍 찐텐 커뮤니티 + 카톡/메시지 이벤트 + 연승 분위기(모멘텀) + 병역 결산 통합 + 기상 중 정밀 송구 (v0.28)

> 30차는 사용자가 직접 던진 6가지 요구를 한 번에 반영했다: ① 홈 화면이 너무 복잡하니 대청소 ② 병역 탭 삭제 → 시즌 결산에서 병역 선택 ③ 팀 OVR 숫자 숨김 + 분위기 타면 전력 상승 ④ 커뮤니티를 진짜 야갤·엠팍 게시판(본문·댓글창·추천)으로 ⑤ MLB 포스팅 심사 박스 삭제 + 중간중간 카톡/메시지 선택지 이벤트 ⑥ 다이빙/슬라이딩 기상 중 선입력 정밀 송구 = 즉시 슬로우 모션 + PC 완벽 지원.

### 1) 커리어 허브 홈 대청소 — `ui/career-hub.js` · `index.html` · `assets/styles.css`

- **헤더 심플화 (`careerHubTopHtml`, `index.html #hub-top`)**: 팀 점 + 이름 + `포지션 · 나이 · N년차` / 우측 `OVR <b id="hub-ovr">` + 등급 + **`💬 메시지`(안 읽음 빨간 뱃지 `#hub-msg-badge`)** + `↻ 가로`(폰) + **`⭐ 핵심 경기 시작 ▶`** + `타이틀`. 기존 `hub-def-chip · hub-mil-chip · hub-sal · hub-ring · hub-lock · hub-league · hub-roster-btn` 은 DOM·바인딩 모두 제거(JS `set()` 은 null-safe하게 유지).
- **중복 1곳씩**: `수비 난이도` = 홈 매치업 카드의 `#hbn-def-chip` **단 1곳**(헤더 칩 제거), `OVR` = 헤더 `hub-ovr` **단 1곳**(스텟 카드의 `hb-ovr` 블록 제거). 30차 홈 DOM 에서 OVR 텍스트 0개·허브 전체 1개, `수비 난이도` 1개(검증 A).
- **`MLB 포스팅 심사` 5줄 박스(hb-goal) 삭제**: 홈에서 `hb-goal` 카드·`reqs`·lockNote 완전 제거. `careerReqs()` 와 KBO 성적+연차 좋으면 MLB 오퍼가 뜨는 `careerCompleteSeasonBlock` 로직은 100% 보존(타이틀 현황 패널 `renderCareerStatus` 에서만 표시).
- **`👥 선수단` 버튼·`#roster-modal` DOM 삭제**: 버튼 2개(헤더·매치업 링크 `hub-roster-link`)와 모달 DOM 을 제거. **데이터 `data/kbo-rosters.js`(핵심 140명 상세) + `data/kbo-full-roster.js`(전체 1,037명) · `KBO_ROSTERS` · `rosterModal` 함수는 그대로 보존**(검증: `fullTotal()=1037` · 10구단 · KIA 라인업 9명).
- **다음 경기 매치업 2줄 (`careerNextCardHtml`)**: row1 = `팀 VS 팀` + `다음 경기 · N차전 / total`(가을야구면 시리즈 차전) + `⭐ 핵심/연전 키태그`(또는 `⏩ 자동 시뮬 N경기`) + `🏟️ 구장` / row2 = `상대 선발 이름·투타·ERA·구종 칩` + `🧤 수비 난이도`. 인기/팀 케미/최근 5경기/야갤 티커/선수단 링크는 카드에서 제거(인기·케미는 커뮤니티 탭 `hb-moodbars`, 최근 결과는 팀 현황 카드).
- **하단 2열 (`careerHubHomeHtml`)**: 왼쪽 `📊 내 스텟`(6게이지 + 통산 한 줄) / 오른쪽 신규 **`careerTeamStatusHtml` → `#hub-team-card`** `📈 팀 현황 / 이번 시즌`(순위·승무패·승률·GB + `🔥 N연승`/`🥶 N연패`/`😐 보통` 분위기 뱃지 + 최근 경기 결과 3칩 `.hbtr-res`). 데스크톱 ≥900·높이>480 에서는 `#hub-pane-home.active { grid-template-rows: auto minmax(0,1fr) }` + `.hb-bars/.hbt-recent` `align-content: space-evenly` 로 남은 높이를 채워 빈 공간 없이 시원하게.

### 2) `병역` 탭 삭제 → 시즌 결산 병역 선택 — `ui/career-hub.js` · `ui/career-core.js` · `ui/title-ui.js`

- 허브 탭 **5 → 4** (`HUB_TABS = ["home","train","stand","comm"]`): `openCareerHub/careerHubSetTab/renderCareerHub` 모두 4탭, `#hub-tab-mil`·`#hub-pane-mil`·`careerHubMilHtml`·`#hub-pane-mil .hb-mil-btn` 바인딩 제거. `startCareerGame` 의 `openCareerHub("mil")` → `"home"`, 복무 시즌 진행도 `openCareerHub("home")`.
- **`careerMilSettleApplies(c, force)`**: `c.pending.seasonEnd` · `c.league !== "hs"`(고3 졸업 이후 KBO/성인) · `careerAge(c) >= 19` · `military.status === "none"` 일 때만. `force=true` 는 결과 카드가 `seasonEnd` 결과이면 클럽 선택 뒤에도(force) 유지하기 위함.
- **`careerMilSettleHtml(c, ctx, force)`** — 3곳에 동일 블록: 결과 카드(`#cr-mil-wrap` → `#cr-mil`, ctx `cr`), 허브 홈 pending 카드(`#hub-mil-settle`), 타이틀 현황 패널(`#status-mil`).
  - `🪖 상무 입대`(2년·야구 지속 · OVR ≥ `SANGMU_OVR 64` → 전 스텟 +1 → 군필)
  - `⚔️ 현역 입대`(1.5년 · 1시즌 공백 · 전 스텟 −1 → 군필)
  - `🏅 아시안게임 도전` — **개최 해**(2026·2030·2034… 4년 주기 `AG_CYCLE 4`, `careerMilAGYearInfo(c).isHost`)이고 `careerProYear ≥ AG_YEAR(3)` · `OVR ≥ AG_OVR(70)` 이면 활성(우승 확률 표시), 아니면 사유와 함께 비활성.
  - 이미 병역 진행/완료면 `🎖️ 병역: {라벨}` 상태줄(`.hub-mil-done`).
- **`careerMilSettleAct(action, ctx)`**: `ag` 는 `careerMilAct(c,"defer")` 후 `careerMilAct(c,"ag")`, 나머지는 기존 `careerMilAct(c, action)` 그대로(기존 병역 로직·아시안게임 4년 주기·강제 입대 로직 100% 보존). 결과 카드면 `showCareerResult()`, 허브면 `renderCareerHub()`, 현황 패널이면 `renderCareerStatus()` 재렌더.
- `showCareerResult()` 의 `cr-verdict` 끝에 새 메시지 안내(`💬 OOO에게서 새 메시지 — 허브 💬 메시지`) 추가.

### 3) 팀 OVR 숫자 숨김 + 연승/연패 분위기(모멘텀) — `engine/career-sim.js` · `ui/career-hub.js` · `ui/career-core.js`

- **표시 숨김**: `careerHubStandHtml` 에서 `ovrBadge`(`OVR 70.8 ▲+3.0`) 컬럼 제거 — 순위표에는 OVR 숫자·▲보정·`[class*=ovr]` 요소 0개(검증 B). 계산(`careerClubBaseOvr + careerKboSeasonForm`)은 내부 그대로.
- **상태 `c.kboLeague = { year, streaks: { [clubId]: +연승 / -연패 } }`** (`careerKboLeagueState · careerKboStreaksEnsure · careerBuildSeason` KBO 분기에서 새 시즌 초기화 · `careerSanitize` 정규화 ±20 clamp).
- **갱신**: `careerKboStreakApply(c, teamId, res)` — 승 → 연승 +1(연패면 +1로 리셋), 패 → 연패 −1(연승이면 −1로), 무 → 0. `careerRecordSeasonResult`(유저 경기 me/opp), `careerKboApplyResult(st,aId,bId,res,c)`(시그니처에 `c` 추가 — 경기 적용 시마다 streak 갱신), `careerKboSimOtherGames`·`careerKboSimOurRound`·`careerMigrateKboSeason`(기존 세이브 이관) 모두 경유.
- **모멘텀 공식 (`careerKboMomentumOf(streak)`)**: `streak >= 3 → Math.min(4.0, (streak - 2) * 0.8)` (3연승 +0.8 · 5연승 +2.4 · 7연승↑ +4.0) · `streak <= -3 → Math.max(-2.5, (streak + 2) * 0.5)` (3연패 −0.5 · 5연패 −1.5 · 9연패↓ −2.5) · 그 외 0.
- **`careerKboSeasonScore(clubId, year) = careerClubBaseOvr + careerKboSeasonForm + careerKboMomentum`** — `careerStandingsView` 행에 `streak · momentum · seasonScore` 추가. 지금 시즌(c.league==='kbo' && kboLeague.year===year)에만 모멘텀 적용(지난 시즌 표 계산 오염 없음).
- **UI**: 숫자 대신 `🔥 N연승`/`🥶 N연패` 뱃지(`.hb-tm-mood.hot/.cold` — 순위표) + `#hub-team-card .hb-mood` + `hb-team` 분위기 칩. `careerCommOpinion` 최신 여론도 `kboLeague.streaks` 기준.

### 4) 커뮤니티 대개편 — 진짜 야갤·엠팍 게시판 + 본문/댓글 모달 — `engine/career-sim.js` · `ui/career-hub.js` · `ui/career-core.js`

- **데이터 모델 `community[]`**: `{ id, src(야갤/엠팍/에펨코/뉴스), srcCls(yg/mp/fm/news), tag(개념글/속보/분석/잡담), title, body(\n 문단 ≤900자), time, likes, liked, views, comments(4~7개 · ≤200자) }`. 구 태그(병역·계약·임금 등)는 `careerCommNormTag` 로 4태그에 매핑 → `careerSanitize` 마이그레이션.
- **`careerCommAdd`**: `views = careerCommViews(likes, seed)` 자동 생성 · `liked` 기본 false · `careerCommPadComments` 로 **댓글 4~7개 보장**(제네릭 댓글 풀 `CAREER_COMM_GENERIC_CMTS` 15종, 기존 호출부의 2~3개 댓글도 자동 패딩) · 최대 24글.
- **찐텐 생성기 `careerCommAddState`** (시즌 평가 S~F · 연승/연패 · 실책 · 호수비 · 홈런/멀티히트/삼진2+/무안타 · 고타율(ab≥9 avg≥.350)/슬럼프(ab≥12 avg≤.150) · 병역 ask/defer/exempt/done · 드래프트/계약서 루머 · MLB 스카우트) + `careerCommEnsure`(리그별 초기 글 3~4개 · 고교/KBO/MLB) + `careerCommMore`(상태 연동 새 글 풀 10종+, 최근 5글 제목 제외). 사용자 요청 드립 7종 모두 등장: `이새끼는 사람인가?` · `아니 시발 이걸 잡는다고?` · `오늘 타선 개답답하네 ㅅㅂ` · `거품이라 했던 놈들 다 대가리 박아라` · `존나 잘치는데 왜 우리팀임 ㅠㅠ` · `감독 뭐하냐 진짜` · `개쳐맞았네 ㅅㅂ` (혐오·특정집단 비하·성적 표현 없이 야구 플레이 반응만).
- **게시판 리스트 (`careerHubCommHtml`)**: `.comm-row`(button, `data-post-id`) — `[야갤] [개념글] 제목 … 조회 1,234 · 추천 115 · 댓글 [5]`. 넓은 카드 `#hub-comm-board` + `🔥 오늘의 여론` + `🔥 인기/🤝 팀 케미` 바 + `🔄 새 글 불러오기`(`#hub-comm-refresh` → `careerCommMore`) + 게시판 안내.
- **본문/댓글 모달 `#comm-modal`** (`commModalOpen(postId)` · `commModalClose()` · `renderCommModal()` · `commModalLike()`): 헤더(보드·시간·✕) · 제목 · 메타(조회·추천·댓글) · 본문 문단 `<p>` · `👍 추천 N` 버튼(클릭 +1, `liked=true` 1회성 · localStorage 저장 · 리스트 즉시 갱신) · 댓글 4~7개(`.cm-cmt`, 첫 댓글 + 추천 20↑이면 `★` 베스트 `.best`).
- CSS: `.hb-board/.comm-row/.cr-board/.cr-tag/.cr-title/.cr-meta/.comm-empty/.hb-moodbars/.cm-*` + 3뷰포트 반응형.

### 5) 중간중간 오는 카톡/메시지 이벤트 — `engine/career-sim.js` · `ui/career-hub.js` · `ui/career-core.js` · `ui/title-ui.js`

- **`CAREER_MSG_TEMPLATES` 14종** — 감독님(특타) · 주장 선배(회식/수비 시프트) · 구단 홍보팀(은행 광고·팬 사인회·브이로그·SNS) · 기자(인터뷰) · 어머니 · 에이전트(떡밥) · 타격코치(슬럼프 상담) · 동기 친구 · 후배 선수 · 아버지(생신). 각 2~3선택지 `{ label, reply, fx: { pop, chem, trainPts, xp:{k:delta}, comm } }`.
- **함수**: `careerMsgEnsure` · `careerMsgUnread` · `careerMsgSpawn(c, tplKey?)`(최근 5개 key 제외, id `m…`, `{ tpl, from, emoji, time HH:MM, text, choices, chosen, reply, fxOut, read, at }`) · `careerMsgMaybeSpawn(c, out)`(**핵심 경기 `out.keyGame || league!=='kbo' || out.postseason` 일 때만** — 메시지 0~1건이면 확정, 이후 `Math.random() < 0.6`) · `careerMsgApplyFx(c, fx)`(인기/케미 clamp 0~100 · `careerTrainEarnPt` → `trainPts` · `careerXpGrant` → 스텟 XP/레벨업 · `careerCommAdd` → 새 글) · `careerMsgChoose(c, msgId, idx)`(1회 선택, `chosen/reply/fxOut/read` 저장 · `saveCareer()`).
- **호출 지점**: `careerApplyGame`(공통 tail + KBO 정규시즌 종료 `postseasonStart` 조기 반환 경로), `careerApplyPostseasonGame` — `out.newMessage = { id, from, emoji, text }`. 결과 카드 안내문에 `💬 OOO에게서 새 메시지`.
- **저장**: `c.messages[]` (최대 24, `newCareer` 초기화, `careerSanitize` 정규화). 헤더 `💬 메시지` 버튼 뱃지 = `careerMsgUnread(c)`.
- **모달 `#msg-modal`** (`msgModalOpen` → 전부 읽음 처리 & 저장 · `msgModalClose` · `renderMsgModal`): 최신 8건, `.msg-item` 발신자 이모지+이름+시간, 다크 말풍선 `.msg-bubble.them` / 노란 말풍선 `.msg-bubble.me`(답장), 미선택 메시지는 `.msg-choices > .msg-choice` 버튼, 선택 후 `.msg-fx` 보상 요약(`careerMsgFxText`) + `내 선택: …` 라벨.

### 6) 다이빙/슬라이딩 기상 중 선입력 정밀 송구 즉시 슬로우 모션 + PC 완벽 지원 — `engine/rtts-defense.js` · `engine/rtts-chance-highlight.js` · `engine/quality-boot.js`

- **원인**: 기상 중 선입력 송구 시 `rttsThrowInput`/`rttsOnAirCatch`/`rttsOnGroundPick` 이 `rttsKneelThrowSkill()` 아니면 `S.rttsPending` 에 예약하고 `rttsFinishGetup` 에서야 `rttsStartThrow` 를 호출해 **정밀 송구(`rttsAimBegin`)를 건너뛰고** 바로 던졌다.
- **`rttsBeginGetupPreciseAim(base, opts)` (신규)**: `play.holder === my` 이고 `me.diveT>0 || me._rttsGetUp>0` 이며 `S.preciseThrow` 이면 `S.rttsPending=0` 후 `rttsAimBegin(base, stage==='caught', false, { fromGetup:true, kneelThrow:rttsKneelThrowSkill(), getupReady })` — **그 순간** `S.timeScale = PRECISE_THROW_TS(0.27)` + `S.rttsAim` 생성 + 카메라가 타겟 베이스로 회전 + 레티클 표시.
  - `kneelThrow=true`(앉아서 송구 해금) → `me._rttsGetDp0=1.0` · `_rttsGetUp = _rttsGetUpDur`(gu=0 고정 = 무릎 자세 유지) · `diveT=0`.
  - `kneelThrow=false` → 다이빙 중이면 `rttsBeginGetup(me)`(dp0 보존) 로 이어서 기상, `diveT=0`.
  - 토스트 `기상 중 정밀 송구! → 1루` / `앉아서 정밀 송구! → 1루`.
- **진입 경로 3가지**: ① `rttsThrowInput` 기상/다이빙 분기에서 holder===my && `S.preciseThrow` && 병살 피벗 아님 → `rttsBeginGetupPreciseAim` (숫자키 1~4/버튼) ② `rttsOnAirCatch` 의 pending 처리(다이빙 중 미리 누른 경우 — 포구 순간 자동 진입) ③ `rttsOnGroundPick` 의 `rttsHoldBall` 직후 pending 처리. (병살 피벗·도루 저지 즉시 송구는 기존 그대로).
- **`rttsAimTick(rawDt)`**: `am.fromGetup && !am.kneelThrow` 이면 `me.diveT=0` · `_rttsGetUp = max(0, _rttsGetUp - rawDt)` — **기상은 슬로우 모션에 끌리지 않고 실시간(rawDt)으로** 진행(1.25s 조준 타이머 동안 0.96s 기상 완료). `rttsDiveRecoverTick` 에 `if (S.rttsAim && S.rttsAim.fromGetup) return;` 가드 + 재시작 조건에 `!(S.rttsAim && S.rttsAim.fromGetup)` 추가(이중 감소·재시작 방지).
- **`rttsAimCommit`**: `am.fromGetup` 이면 `me._rttsGetUp=0` 후 `rttsStartThrow(my, am.base, { fromAir, ground, prebuffered:false, pivot:false, fromGetup:true, getupReady, kneelThrow, aimAcc, aimGrade })` — `rttsStartThrow` 는 `kneelThrow` 분기를 `fromGetup` 보다 먼저 타므로 앉은 자세(kneelThrow)·일어선 반동(fromGetup, `getupHoldPose: ready`) 그대로 레이저 송구 발사. 타이머(1.25s) 만료 시 자동 확정도 같은 경로.
- **PC 완벽 지원**: `rttsKeydown` 맨 앞에서 `S.rttsAim` 일 때 **Space/Enter → `rttsAimCommit()`**(숫자키 1~4 는 `rttsThrowInput`→aim commit), WASD/화살표는 기존 `S.rttsKeys` 조준 이동, 마우스 이동은 기존 canvas `pointermove` → `rttsAimPointer`, **canvas `pointerdown`(`engine/quality-boot.js`)에서 `S.mode==='rtts' && S.rttsAim` 이면 `rttsAimCommit()` 후 return**(카메라 드래그보다 먼저).
- **정밀 송구 OFF**: `rttsThrowInput` 에서 `S.preciseThrow` 가 아니면 기존 `S.rttsPending` 예약 → 기상 완료(`rttsFinishGetup`) 후 `rttsStartThrow{fromGetup:true}` 그대로(회귀 없음).

### 7) 테스트 훅 · 패치노트 · 문서 · 검증

- **`engine/test-hooks.js`**: `rtts20.aim()` 에 `fromGetup/kneelThrow/getupReady` 추가 · `defense24.hubChip` → `#hbn-def-chip` · 신규 **`__BB.career30`**(`streak/allStreaks/momentum/momentumOf/seasonScore/basePlusForm/applyStreak/milSettleApplies/milSettleHtml/milSettleAct/community/commOpen/commClose/commLike/commModal/msgList/msgUnread/msgSpawn/msgMaybeSpawn/msgChoose/msgOpen/msgClose/msgModal/msgFxText/templates`) · **`__BB.rtts30`**(`getup/aimed/aimFlags/play`).
- `data/patch-notes.js` 최상단 **v0.28**(2026.12.29 · latest · 8항목, v0.27 `latest:false`) · `index.html` 타이틀 버튼/부제 `v0.28`.
- **검증 `python3 /workspace/tmp/task30/verify30.py` → 88 OK / 0 FAIL**:
  - 정적: esprima 저장소 전 .js OK · `scope_check.py` 미해결 참조 0 · 선수단 데이터 파일 보존(kbo-rosters 39,325B · kbo-full-roster 52,080B).
  - A: 탭 4개(병역 탭 0) · 선수단 버튼/모달 0 · `fullTotal 1037` · 10구단 · MLB 포스팅 심사 박스 0 · 홈 OVR 0 / 허브 OVR 1(헤더 70 C) · 수비 난이도 1곳 · 매치업 2줄(상대 선발 ERA·구종 + 구장 + 수비 난이도) · 하단 2열(최근 경기 결과 3개 · 29승 2무 6패 · 승률 .829 · 🔥 2연승).
  - B: 모멘텀 3연승 +0.80 · 5연승 +2.40 · 7연승 +4.00 · 3연패 −0.50 · 5연패 −1.50 · 10연패 −2.50 · KIA 5연승 → seasonScore 70.338 + 2.400 = 72.738(순위표 행 값 일치) · 순위표 OVR 숫자/▲보정/ovr 요소 0 · 뱃지 `🔥 5연승` `🔥 3연승` `🥶 4연패` `🥶 2연패`.
  - C: 게시판 4건(메타 ok) · 글 클릭 모달(본문 75자 · 댓글 5개) · 추천 115→116(재클릭 중복 없음 · localStorage liked=true) · 홈런/호수비/실책/삼진/슬럼프/고타율/연패 연동 글 · 모든 글 댓글 4~7개(위반 0) · 드립 7종 모두 등장 · 새 글 11→12건.
  - D: 템플릿 14종 · 선택지 2~3 · 역할 10종 · 첫·둘째 핵심 경기 확정 도착(`messages=2`) · 결과 카드 `새 메시지` 안내 · 헤더 뱃지 2 · 모달 답장 말풍선 + `🔥 인기 +7 · 🤝 팀 케미 +1 · 💬 커뮤니티 새 글`(pop 50→57 · chem 50→51) · localStorage chosen/reply/fxOut 저장 · 읽음 처리 후 뱃지 숨김 · 비핵심 경기 50회 0건 · 확률 477/800 = 59.6%.
  - E: 22세 미필 비개최 해 = 상무/현역 2종(+블록 높이 138px) · 허브 pending·타이틀 현황 패널에도 2종 · 상무 클릭 → status sangmu/1시즌 저장 · 2034 개최 해 OVR 71·proYear 6 → `🏅 아시안게임 도전`(확률 70%) 클릭 → 우승 면제 · 고교 재학 중 0건 · 클럽 선택 후에도 유지(상무/현역) → 현역 클릭 → active · 실패/연폐 없음.
  - F: 다이빙 포구(getUp 0.96s · diveT 0.66) → 기상 중 `1` → 즉시 aim(fromGetup · base 1) · timeScale 0.27 · 카메라 6프레임 내 yaw <5°(최종 0.1°) · 기상 실시간 진행(0.96→0.69s) · Space 확정 → windup(`getupHoldPose=ready`) · 슬로우 해제 · throw target 1 · 28.7 m/s · WASD/화살표 조준 이동(ax −0.119→0.179→−0.119) · 마우스 이동 레티클 이동 · 마우스 클릭 확정 · 다이빙 중 선입력 → 포구 순간 자동 aim · 앉아서 송구 해금 시 kneelThrow 레티클·무릎 자세 고정(0.96→0.96)·2루 31.0 m/s · 정밀 OFF 시 기상 후 자동 송구(pending 3 → target 3) · 방치 시 1.25s 자동 확정(75프레임).
  - G: 3뷰포트(1280×720 · 390×844 · 844×390) 카드 넘침 0 · 카드/헤더 겹침 0 · 탭 4 · 게시판·글모달·메시지 모달·순위표 넘침 0 · pageerrors 0 · consoleErrors 0(benign shader 제외).
- 회귀: `python3 /workspace/tmp/task17/verify17_fly.py` → **FAILS 0** · pageerrors 0.
- 스크린샷 `/workspace/tmp/task30/shots/`: `hub_clean_1280.png`(대청소된 홈 — 4탭·2줄 매치업·2열 스텟/팀 현황) · `comm_post_1280.png`(야갤 개념글 본문+댓글 7개 모달) · `msg_kakao_1280.png`(에이전트·구단 홍보팀 메시지 모달) · `getup_precise_1280.png`(기상 중 정밀 송구 — `기상 중 정밀 송구! → 1루` 토스트 + 레티클 + 1루 카메라) + 보조 `comm_390.png` · `comm_land.png`.
- 백업: `/workspace/backups/baseball-3d_before_30th/` · git tag `v0.27-before-30th` (`9e92bc8`).

## 20. 31차 — 캐주얼 3D 정밀 송구 + 왕큰 K 제거 + 홈런 카메라 + 타석 등장·퇴장 + TV 중계 REPLAY (v0.29)

### 1) 캐주얼 수동 정밀 송구 + 3D 타깃 존 — `engine/rtts-defense.js` · `engine/objects-camera.js` · `engine/scene-sync.js`

- **슬로우 ×0.27 → ×0.19**: `PRECISE_THROW_TS = 0.19` (더 넉넉한 조준 시간).
- **자동 발사(타이머 자동 확정) 완전 폐지**: `rttsAimTick` 에서 `am.t >= am.dur → rttsAimCommit()` 삭제. 조준 중 플레이가 먼저 끝나면(주자가 베이스 먼저 밟음 등) `rttsAimCancel()` 로 슬로우 해제 + 조준 취소(`endPlay` 에서도 즉시 취소). 슬로우 중에도 게임 `dt = rawDt × 0.19` 로 타자주자가 계속 전진 → 늦게 맞추면 세이프.
- **수동 확정 경로(기존 그대로 호환)**: 캔버스 클릭/탭(`quality-boot.js` pointerdown → `rttsAimCommit`), `Space`/`Enter`(`rttsKeydown`·전역 keydown), 숫자키 1~4/베이스 버튼(`rttsThrowInput` → `rttsAim` 이면 commit), WASD/화살표·마우스 이동(ax/ay).
- **3D 타깃 존(캐주얼·저폴리)**: `objects-camera.js` `buildAimZone3D()` → `ENG.aimZone` (worldGroup 자식 8메시: 반투명 원판·외곽 링·OK 경계 링·골드 스윗스팟 원판+링·앵커 빔(Cylinder)·베이스 바닥 링·3D 조준점 구). 전부 `MeshBasicMaterial(가산 · depthWrite/depthTest false)` — 조준 중에만 visible(평시 드로우콜 0).
  - `rtts-defense.js` **`rttsAimZoneFrame()`**: 타겟 베이스 위 `AIM_ZONE_Y = 1.34m` 중심, 카메라 월드 행렬에서 화면 오른쪽/위 축(rv·uv)을 시뮬 좌표로 얻고 투영 부호로 보정, 법선을 `AIM_ZONE_TILT = 0.24` 만큼 기울여 입체 타원으로 보이게. 세계 반지름 `Rw = clamp(Rpx/pxPerM, 0.40, 1.65)` — 화면 반경 `Rpx = Rw × pxPerM` 로 포인터↔조준 좌표 1:1. 조준점 3D 위치 = `C + rv·ax·Rw + uv·ay·Rw`.
  - `scene-sync.js` **`syncAimZone(now)`** (syncEngine 안): 존 자세(위치+기저 행렬+스케일), 등급별 색(골드/화이트/앰버/레드)·펄스, 빔·바닥 링·조준점 갱신.
- **2D 오버레이 축소**: 24틱 눈금·코너 브래킷·이중 회전 점선 링·시간 호 게이지·대형 레티클 블록 삭제 → 한 줄 안내 필(`→ 1루 · 가운데 맞추고 탭/클릭/Space`) + 시네마틱 비네트만. `LASER!/GOOD!/OK!/WILD!` 확정 배지, 포구/악송구 팝업 문구 삭제(작은 링 펄스만). `rttsAimCommit` 토스트 제거(발사 토스트는 `rttsStartThrow` 의 작은 "송구 → N루" 하나). 필드 결과 콜아웃 "레이저 송구!" → "정확한 송구!".
- `rttsAimCenter` 는 3D 존 중심의 화면 투영 + 텍스트 클램프(훅 호환). `rttsAimPointer` 는 `fr.sx/sy/Rpx` 기준.

### 2) 투수 삼진 왕큰 K/ꓘ 팝업 제거 — `engine/gameplay-sim.js` · `engine/scene-sync.js`

- `resolveStrike` 3구째: `S.kFx` 설정·화면 플래시·흔들림·fovKick 제거. `showBanner` 대신 상단 슬림 콜아웃 `showCallout("삼진!", "헛스윙 삼진"|"루킹 삼진", …)`.
- `drawFxOverlay`: `kFx` 블록·조건 삭제. (`S.kFx = null` 유지, `__BB.pitch22.kFx()` 는 항상 null.)

### 3) 홈런 카메라 수정 — `engine/objects-camera.js` · `engine/fielding-play.js`

- 문제: `cat "hr"` 이 공을 계속 추적해 담장 밖·허공(공은 숨겨져 있고 y 가 지하로 무한 추락)을 응시 → 홈런 뒤 이상한 카메라.
- 수정: `hrTrotNow(p)` — 공이 담장을 넘어간 뒤(`stage === "hr"` 이고 `stageT > 0.55` 또는 공 숨김/낮음)면 `cat "hrtrot"`: 홈플레이트 뒤 하이-홈 앵글(px=rx·0.42, py 7.8, pz −13.4)에서 타자주자를 부드럽게 팬(`S.phase dead` 까지 유지). `updatePlay` hr 스테이지에서 공이 숨겨지면 물리 적분 정지. `smoothLive` 에 `hrflip→hr`, `hr→hrtrot`, `hrflip→hrtrot`, `hrtrot→mode/pitchmode` 추가로 끊김 없는 보간. HR 트롯 속도 17.5/18.5 → 21.5/22.5(시각 전용).

### 4) 타석 등장·퇴장 연출 — `engine/present.js`(신규) · `engine/scene-sync.js` · `engine/game-loop.js` · `engine/gameplay-sim.js`

- **상태 `S.walkup`** `{ kind:"out"|"in", t, dur, info:{num,name,avg,hr}, teamKey, from, to, yaw, headDown, mode, resume, next, runPh }`, `S.phase === "walkup"` 중 `tick` 은 `walkupTick(dt)` 만 진행(`updateCamera`·`updateLiveHUD` 후 return → 게임 시뮬 정지).
- `beginAtBat` 끝 `walkupOnAtBat()`: 투수/타자 모드에서 시작. 투수 모드에서 직전 플레이에 아웃이 있었으면(`afterPlay` 가 `S.prevBatterInfo`·`S.lastPlayOut` 기록) **out(0.62s 고개 숙이고 더그아웃) → in(1.55s 걸어 들어오기)** 2단 연출, 그 외 in 만. `hlSkip.active`·rtts 모드는 생략.
- **하단 중계 바** `#walkup-bar`: `#등번호 이름 · 타율`(투수 모드) / `· 홈런 N`(타자 모드) + `탭/Space ⏭`.
- `syncBatter` 가 `S.walkup` 중 `poseFielder("run", stride, gazePitch: headDown?0.62)`, in 은 `placeBat` 로 배트를 들고, out 은 `hideBat`. 시작점 `WALKUP_DUG = home(2.7,0.9)/away(-2.7,0.9)`.
- **스킵**: 캔버스 pointerdown · 전역 keydown `Space/Enter` → `walkupSkip()` (연출 전체 즉시 종료, `S.phase = resume`).

### 5) TV 중계 REPLAY — `engine/present.js`(신규) · `engine/scene-sync.js` · `engine/objects-camera.js` · `engine/fielding-play.js` · `engine/rtts-defense.js`

- **링 버퍼** `REPLAY.buf` (시간 기준 ≈30Hz · 상한 96프레임 ≈ 3초): `syncEngine` 끝 `replayRecordFrame()` 이 `S.phase==="play"` 인 동안 각 렌더 프레임의 공 좌표 + 리그(root 변환 + `rig._localPose` + glove/bat 스냅샷)를 저장.
- **트리거** `replayKindOf(play)` → `"hr"`(`play.hr`) · `"dive"`(`diveCatch`/`divingStop`/`diveGreat`) · `"close"`(`play.closePlay` — `resolveThrowArrival` 에서 송구 도착 순간 주자가 베이스 2.4m 이내이거나 도착 0.85초 이내면 기록, 초점=그 베이스). `endPlay` 끝에서 `replayTrigger(kind, play)` → `S.replay` 시작(시뮬 정지). 홈런은 `onHomeRun` 의 `replayCaptureHR()` 가 넘어가는 순간까지의 약 1.4초 클립을 보관해 트롯이 끝난 뒤 재생.
- **재생**: `replayTick(dt)` 가 `t/dur` 로 프레임 보간(`REPLAY.frame`), `replayApplyFrame()` 이 스냅샷 로컬 포즈를 `applySnapPose`(poseTorso/poseHeadNeck/poseHipsAndLegs/poseArm + glove/bat)로 리그에 덮어 그림. 공은 `syncBallAndTrail` 안에서 `replayBallNow()` 좌표로 그리고 트레일을 다시 쌓는다(보유/토스/글러브 보정 off).
- **카메라** `computeCameraGoal` 의 `S.replay` 분기 `cat "replay"`: 홈런=하이-홈(py 13.5, pz −11, fov 46)에서 공을 따라 프레이밍(시선 낮춤 공식 `2.2 + y·0.36`), 접전=베이스 3/4 텔레포토(dist 11, h 4.6, fov 24), 다이빙=클로즈업(dist 8.5, h 2.9, fov 27) — 포커스 주위를 천천히 회전, 시작 시 컷.
- **UI·스킵**: 좌상단 `#replay-ui` (`● REPLAY` 펄스 뱃지 + `스킵 ⏭` 버튼). 캔버스 클릭/탭 · `Space/Enter` · 버튼 → `replaySkip()` → `replayStop()` 후 타이머(afterPlay) 재개. `startMode` 에서 `replayReset()`.

### 6) 커뮤니티 순한맛 드립 — `engine/career-sim.js`

- 게시글·댓글 템플릿에서 직접적인 욕설/비속어 제거(`시발/ㅅㅂ/새끼/존나/개쳐/개답답/대가리/미친…` 0건) → `아니 이걸 잡는다고?`, `얘는 진짜 사람인가?`, `오늘 타선 진짜 숨 막히네;;`, `거품이라 했던 분들 다 줄 서세요`, `너무 잘하는데 왜 우리팀임 ㅠㅠ`, `감독님 오늘 작전 좀 아쉽다`, `완전 난타당했네 아이고` 등으로 교체.

### 7) 테스트 훅 · 패치노트 · 문서

- `engine/test-hooks.js`: 신규 **`__BB.present31`** (`walkup/walkupSkip/replay/replaySkip/replayTrigger/buf/barText/barOn/uiOn/badgeText/cam/aimZone/precision/kindOf`).
- `data/patch-notes.js` 최상단 **v0.29**(8항목 · v0.28 `latest:false`) · `index.html` 타이틀 버전/부제 `v0.29` · `index.html` 새 DOM `#walkup-bar`·`#replay-ui` · `assets/styles.css` 31차 스타일 블록 · 새 스크립트 `engine/present.js`.

## 21. 32차 — 상황별 송구 모션·물리 대개편 + 스파크 제거 (v0.30)

> 새 파일 **`engine/throw-styles.js`** (gameplay-sim.js 다음 · fielding-play.js 앞 로드). 새 3D 메시/머티리얼 0 — 순수 리깅 키프레임·파라미터·수치.
> 작업 전 2중 백업: git 태그 **`v0.29-before-throw-rework`**(bfd1dc9) · 폴더 **`/workspace/backups/baseball-3d_before_32nd`**.

### 1) 송구 스타일 8종 — `engine/throw-styles.js`
- `THROW_STYLE_INFO` · `THROW_STYLE_IDS` · `THROW_STYLE_TUNE`(aimAdj·bounceFrac) · `pickThrowStyle(ctx)` → `{ id, name, slot, tag, glove, league, bounce, bounceFrac, aimAdj }`.
  | id | 이름 | 슬롯 | 트리거 |
  |---|---|---|---|
  | `overhand` | 오버핸드 | 1.00 | 외야(4~6)·태그업·컷오프 1차 — 크로우홉 장거리 (기존 외야 테이블 그대로) |
  | `threequarter` | 하이 쓰리쿼터 | 0.72 | 내야 정석·여유 (기존 INF 테이블 그대로) |
  | `shortarm` | 숏암 퀵 | 0.62 | 급한 내야(`urgent`) — 백스윙 축소·귀 옆 작은 원 |
  | `sidearm` | 사이드암 | 0.25 | 병살 피드·횡이동 — 로우 슬롯(어깨~허리 높이) |
  | `running` | 러닝 스로우 | 0.30 | 전진 대시 땅볼(`fromGround && chaseDist≥1.8` 또는 이동) — 사이드암 슬롯+전방 기울기+runPhase 발놀림 |
  | `jump` | 점프 스로우 | 0.85 | 깊은 역동작(`dist≥22 && reverse/backhand`) — 리그 확률 |
  | `toss` | 언더핸드 토스 | 0.00 | 근거리 피드(`dist≤10.5` 피벗·커버·땅볼) — 로우→하이 |
  | `flip` | 글러브 플립 | 0.00 | 초근거리(`dist≤5.4`) — 리그 확률, 글러브째 토스 |
- 리그 성향 `THROW_LEAGUE`: **hs** special 0.08 · bounce 0.52 · speed 0.95 · flip 0.06 / **kbo** 0.18 · 0.30 · 1.00 · 0.18 / **mlb** 0.40 · 0.08 · 1.06 · 0.34. 비커리어('바로 한 판')는 kbo 기본값(×1.00 → 기존 밸런스 유지).
- 호출 지점: `fielding-play.js` `beginThrow`(AI 땅볼·담장 직격) · **플라이 태그업 송구**(외야=`overhand`·내야 정석/숏암, 원바운드 후보) · **컷오프 릴레이**(컷오프맨 → 베이스) · **2루 포스 피벗 → 1루 중계**(피벗 확률) · `rtts-defense.js` `rttsStartThrow`(RTTS — 이동 방향·dHome·피드·역동작·kneel 강제 정석).

### 2) 모션 — `engine/poses-anim.js`
- `throw` 포즈: 기존 INF/외야 테이블 위에 스타일 델타만 적용 — `THROW_SIDE_RELR/EHINTR`(사이드·러닝), `THROW_SHORT_RELR/EHINTR`(숏암), `jump`(0.30~0.55 공중 → prog 1.00 릴리스까지 체공 → 1.04~1.24 착지: hipY +0.30·발 y +0.16/0.24·toe point), torso 코일 축소·러닝 lean +0.11.
- **`throwSpecialPose(id, sp)`**(신규): `toss`(오른손 로우→하이·글러브 왼쪽 뒤로 빼기) · `flip`(왼손 글러브 채어 올림·오른손 몸 옆) 전용 저자세 포즈(절대 로컬 좌표, 배열 복사 반환).
- `ground_throw` 포즈(땅볼 scoop→송구): `reachClamp` 뒤 스타일 변형 — toss/flip 은 gather(`TL.xferB`) 이후 경로를 낮은 토스 궤적으로 덮어쓰기, sidearm/running 은 손 높이를 어깨 쪽으로 압축+바깥으로, shortarm 은 백스윙 z 축소, jump 는 공중 lift(+0.28).
- `scene-sync.js`: `poseFielder` 에 `throwStyle` 전달(필더·투수·RTTS 포수), `running` 은 송구 내내 runPhase 발놀림. `rtts-defense.js` `syncRttsCatcherActive` 도 동일.

### 3) 물리·궤적 — `engine/fielding-play.js`
- `releaseThrow`: `spd *= league.speed`(beginThrow `throwEtaTo` 도 같은 배율 → ETA·판정 일관). 스타일 `aimAdj` 로 도착 높이 보정(사이드·러닝 −0.09 · 점프 −0.12 · 숏암 −0.05 · 토스 +0.22 · 플립 +0.10).
- **원바운드 송구**: `overhand`(42m+)·`jump`(26m+) 리그 확률 → `play.throwBounce={frac:0.72/0.76}`. 총 비행시간 `tt` 는 그대로 두고 `t1=tt*frac` 지점에서 `b.y<=0.14` → 반발 0.62·감속 0.90 (updatePlay throw 스테이지) 후 목표로. 도착 시각·아웃/세이프 불변.
- **글러브 플립**: `placeHeldBall` — `throwStyle.glove` 면 공을 오른손으로 옮기지 않고 `pickupStart → _gloveW` 로 붙여 릴리스(글러브 손에서 실제로 떠남). 땅볼 scoop 경로(`groundScoop.owner`)에서도 flip 이면 attach 이후 줄곧 `_gloveW` 에 고정(오른손 전환 없음). 일반 스타일은 기존처럼 `_handW/_gloveW` 실제 손 위치에서 릴리스.
- `resolveThrowArrival` 시작에서 `play.throwBounce=null`. `beginThrow` 시작에서 `throwBounce/throwStyle` 초기화.

### 4) 스파크/번쩍임 제거 (사용자 "스파크 같은거 없애")
- `gameplay-sim.js` 타격 임팩트: 골드/화이트 `spawnParticles`·`spawnHitSparks`·`ENG.flashState` 제거 (hitStop·S.shake·사운드·진동·공 트레일 유지).
- `core-scene.js`: `spawnHitSparks` no-op · `updateHitSparks` 목록 비움. `scene-sync.js`: `syncSparks` 항상 drawRange 0·visible false, 컴택트 flash 블록 항상 off.
- `fielding-play.js` 담장 직격: 골드 스파크 파티클·플래시 제거(무광 `spawnWallDust` 유지).

### 5) 테스트 훅 · 패치노트 · 문서 · 검증
- `engine/test-hooks.js`: **`__BB.throw32`** (`leagues/styles/tune/leagueKey/leagueSpeed/pick/sample/play/ball/pose/poseGround`).
- `data/patch-notes.js` 최상단 **v0.30**(2026.12.29 · latest · 7항목, v0.29 `latest:false`) · `index.html` 버전/부제 `v0.30` · `index.html` 새 스크립트 `engine/throw-styles.js`.
- 검증: `python3 /workspace/tmp/task32/verify32.py` · 회귀 `verify17_fly.py` · `verify31_adapted32.py` · 스크린샷 `/workspace/tmp/task32/shots/`.

## 22. 33차 — KBO 시그니처 타격폼 6종 · 투구폼 5종 델타 오버레이 (v0.31)

> 새 파일 **`data/signature-forms.js`** (data/kbo-stadiums.js 다음 · engine/ 첫 스크립트 앞 로드, 약 18KB — 순수 숫자 파라미터·해석 함수).
> 새 3D 메쉬/머티리얼/지오메트리 **0** · 기본 폼(마크 3 · 704b38e)은 델타 전부 0 → 좌표 **0.000**.
> 작업 전 2중 백업: git 태그 **`v0.30-before-signature-forms`**(da7bbe2) · 폴더 **`/workspace/backups/baseball-3d_before_33rd`**.
> 근거: `/workspace/tmp/kbo-forms-research.md` — 봄데연구소 2026 실측(투수 23명 팔 각도·릴리스 높이·좌우) + 기사·분석 기반 타격폼 22명 → 아키타입 6/5종.

### 1) 데이터 — `data/signature-forms.js`
- **타격폼 6종** `SIG_BATTER_ORDER = default, slugger, closed, line_drive, crouch, spray`
  | id | 아키타입 (대표) | 델타(기본 마크 3 대비): openDeg·widthM·handM·tiltDeg·liftM·strideM·crouchM·turnDeg·loftDeg |
  |---|---|---|
  | `default` | A. 하이레그킥·폭발 힙턴형 (김도영·허인서) = **기본 마크 3** | 전부 0 |
  | `slugger` | B. 오픈·어퍼컷 거포형 (노시환·강백호·디아즈·힐리어드·카스트로·데이비슨) | +23°·+0.04·+0.25·−16°·−0.0195·−0.02·0·+4°·+8° |
  | `closed` | C. 클로즈드·풀스윙형 (최정) | −11°·−0.02·+0.05·−8°·−0.024·−0.05·0·+4°·+9° |
  | `line_drive` | D. 레벨 라인드라이브 컨택형 (구자욱·오스틴·박성한·최원준·나성범) | +9°·+0.07·−0.04·−6°·−0.033·−0.08·0·+8°·−8° |
  | `crouch` | E. 오픈·크라우치 출루형 (박해민·홍창기·양의지·박동원) | +21°·+0.02·−0.18·−11°·−0.0465·−0.11·−0.06·+12.8°·−12° |
  | `spray` | F. 스위치·배드볼 스프레이형 (레이예스·김주원·박민우·문현빈) | +8°·+0.02·−0.10·−4°·−0.0435·−0.10·0·+11.2°·−6° |
- **투구폼 5종** `SIG_PITCHER_ORDER = default, top, overhand, low3q, submarine`
  | id | 아키타입 (대표·실측) | armAngleDeg | releaseHeightCm | releaseSideCm | leanDeltaRad·hipDeltaM·reachScale·liftDeltaM·strideDeltaM |
  |---|---|---|---|---|---|
  | `default` | ② 정석 하이 쓰리쿼터 = **기본 704b38e** (류현진·양현종·문동주·후라도·아빌라·전상현·이영하·손주영·알칸타라·임찬규) | — (모델 71.6°) | 173 (모델 172.8) | 30 | 델타 0 |
  | `top` | ⑤ 탑 오버핸드 (신민혁 105°/177 · 조병현 92°/193) | 105 | 180 | 15 | −0.30·+0.08·1.02·+0.05·+0.06 |
  | `overhand` | ① 정통 오버핸드 (곽빈 72°/184 · 안우진 72°/176 · 최민석 72°/176) | 72 | 178 | 30 | −0.05·+0.03·1.0·+0.05·+0.05 |
  | `low3q` | ③ 로우 쓰리쿼터/사이드암 (원태인 28°/165 · 김택연 41°/171 · 네일 30°/179 · 올러 26°/179 · 박영현 30°/159 · 구창모 28°/175 · 김재윤 26°/171) | 28 | 164 | 52 | +0.06·+0.06·1.05·−0.03·−0.06 |
  | `submarine` | ④ 언더핸드 잠수함 (고영표 −42°/97/82) | −42 | 97 | 82 | 0·−0.05·1.0·−0.10·−0.12 |
- **자동 매칭**: `SIG_BATTER_BY_PLAYER`(KBO_ROSTERS 실제 이름 22명 + 기사 표기 풀네임 별칭) · `SIG_PITCHER_BY_PLAYER`(23명 실측값, `default` 그룹은 측정값만 기록하고 델타 0). 미등록·고교·MLB 가상 선수 → `default`.
- **해석**: `sigBatterForm(id)` → 정규화 캐시(`active:false` 는 기본). `sigPitcherForm(id, arm, relH, side)` → 정규화 캐시. `sigCareerSelf(name)` = `S.careerOn && S.career.name === name` 이면 **허브에서 고른 내 선택**(`c.batForm`/`c.pitchForm`)이 최우선. `sigBatterFormFor(name)` / `sigPitcherFormFor(name)` / `sigPitcherLine(name)`.

### 2) 포즈 적용 — `engine/poses-anim.js`
- **타자** `batterPoseAt(sw, loadAmt, F)` (F 없으면 기존과 완전 동일):
  - 스탠스 개폐 `openRad` — 셋업~로드(`anchorW(sw,0.16)*(1−0.35*la)`)에서 torsoYaw·hipsYaw·footYawL 을 함께 회전(+오픈 = 투수 쪽으로 연다).
  - 스탠스 폭 `widthHalf`(footL.z +, footR.z −) · 크라우치 `crouch`(hipY, `anchorW(sw,0.30)`) · 레그리프트 정점 `liftDelta`(sw 0.055 가우시안) · 스트라이드 착지 `strideDelta`(sw 0.05→0.20 smooth) · 팔로우스루 회전 `turnBack`(sw 0.55→1.0, torsoYaw·hipsYaw 함께) · 팔로우스루 배트 고도 `followLoftRad`(sw 0.52→0.64, `sigBdElev`) · 손 높이 `handDelta`·배트 틸트 `tiltRad`(셋업~로드 `anchorW(sw,0.20)*(1−0.25*la)`).
  - **컨택(0.42)에서는 모든 델타 창이 0** → 컨택 자세·`aimW` 조준 워프·타격 판정 완전 불변. `poseBatter(rig, opts)` 는 `opts.form`(scene-sync 가 `sigBatterFormFor(bat.name)` 전달)과 `rig._batPose` 스냅샷(검증용). 배트플립 시작 자세는 폼별 `_finPose` 캐시.
- **투수** `posePitcher(rig, a, opts)` (`opts.form` = `sigPitcherFormFor(pitcherOf(fieldingTeam()).name)`):
  - `sigPitchShapeArm(k, sx, sy, sz, farm, w)` — 어깨→손 고도(e0)를 `armAngleDeg−71.6°`만큼 w 동안 Rodrigues 회전(팔꿈치 벡터까지 통째로), `reachScale` 로 팔 신전, `sideShiftM=(releaseSideCm−30)×0.12/100` 로 좌우 이동.
  - 창: `wBody=smooth(.30,.62)*(1−smooth(.90,1.18))` hipDelta·레그리프트·스트라이드 / `wArm=smooth(.46,.72)*(1−smooth(.88,1.06))` 팔 슬롯 / `wRel=smooth(.70,.79)*(1−smooth(.84,1.02))` 상체 기울기·릴리스 높이 보정.
  - **실측 릴리스 높이 보정**: `wRel>0` 이면 수정된 팔 키로 `pitcherArm` 을 미리 풀어 `(hipY + (q·hand)_y)` 를 계산 → `targetReleaseY = releaseHeightCm/100` 에 닿도록 hip 을 올리고 내린다(마운드 위 높이). 그래서 `rig.pitchHand`·`pitcherReleasePoint()`·실제 공 시작점이 폼을 따라간다 — 예: 고영표 0.97m(기본 1.728m, 월드 1.9926m) · 신민혁 1.77m · 조병현 1.93m · 곽빈 1.84m · 원태인 1.65m. `rig._pitchPose` 스냅샷(armSlotDeg · armElevDeg · releaseY)은 검증용.
  - `scene-sync.js`: `syncPitcher`·`pitcherReleasePoint` 가 `sigPitcherFormFor(pe.name)` 전달, `syncBatter` 가 `sigBatterFormFor(bat.name)` 전달.
  - `gameplay-sim.js` `pitchPreviewParams/pitchPreviewPoint`: 내 커리어 투수의 폼이 활성(기본 아님)이면 미리보기 시작점을 그 폼의 `pitcherReleasePoint()` 로(T 도 그 z0 기준). 기본 폼은 기존 상수 그대로.

### 3) 커리어 저장·UI — `ui/career-core.js` · `ui/career-hub.js` · `assets/styles.css` · `index.html`
- `newCareer` → `batForm:"default", pitchForm:"default"` · `careerSanitize` → 알 수 없는 id 는 `default` 로 마이그레이션(옛 세이브 호환). 저장은 기존 `saveCareer()` → `localStorage[CAREER_KEY]`.
- 홈 탭 맨 아래 **`#hub-form-card`**(`.hb-form`, wide): 타격폼 6칩(`data-bat-form`) · 투구폼 5칩(`data-pitch-form`) + 선택 아키타입 요약(`#hub-form-desc`). 칩 클릭 → `careerSetForm('bat'|'pitch', id)` → `saveCareer()` → `renderCareerHub()`.
- 홈 그리드: `@media (min-width:900px) and (min-height:481px)` 에서 `#hub-pane-home.active:has(.hb-form)` = `auto minmax(0,1fr) auto`(매치업 → 내 스텟|팀 현황 → 내 선수 폼). 3뷰포트(1280×720 · 390×844 · 844×390) 가로 넘침 0 · 칩 잘림 0.
- `index.html`: `<script src="data/signature-forms.js">` 추가 · 타이틀/부제 `v0.31`.
- `engine/test-hooks.js`: **`__BB.signature33`** (`version/batterIds/pitcherIds/batterMeta/pitcherMeta/batterOf/pitcherOf/pitcherLine/playerTables/batterParams/pitcherParams/batterPose/poseBatterNow/pitcherPose/releaseOf/setForm/careerForm`).
- `data/patch-notes.js` 최상단 **v0.31**(2026.12.29 · latest · 8항목, v0.30 `latest:false`).
### 4) 33차 긴급 수정 — 점프 스로우 팔 자세 (`jump_throw_fixed_1280.png`)
- 증상: 사용자가 `throw32_jump_throw_1280.png` 를 보고 "팔이 부러진거 같은데". `ground_throw`(땅볼 scoop→송구) 경로와 `throw` 경로 모두에서 jump 변형이 `hipY += 0.28`/`handR[1] += 0.28` 만 더하고 팔 힌트는 그대로 써서, 공중에서 어깨→손 거리가 0.15m(팔꿈치 내각 32°)~0.57m(173° 신전)로 왜곡되고 팔꿈치가 어깨 높이 바깥으로 들려 부러진 팔처럼 보였다.
- 수정(`engine/poses-anim.js`):
  - `throw` 분기 `TSID === "jump"`: 전용 `relR`(어깨 기준 손 오프셋) 키 — 0.42 gather → 0.62 cock(손이 어깨 위·뒤) → 1.00 release(앞·위 신전) → 1.35 팔로스루, `eHintR`(팔꿈치 폴) 키는 코킹에서 아래·뒤 → 릴리스에서 위·앞. 최종 `|relR|` 을 0.34~0.535m 로 클램프 → 팔꿈치 내각 73°~140° 보장.
  - `ground_throw` 분기 `TID === "jump"`: 공중에서 올라간 hip 기준으로 어깨를 다시 계산(`sJx/sJy/sJz`)해 손을 다시 잡고, `wj = smooth(0.42,0.62)*(1-smooth(1.02,1.24))` 블렌드로 0.42~1.40 전 구간에서 `|handR − shoulder|` 를 0.34~0.535m 로 클램프. 손 궤적·팔꿈치 힌트는 `throw` 점프와 같은 오버핸드 코킹→릴리스 계열 키.
  - 결과: `ground_throw` jump 스타일 gp 0.30~1.40 팔꿈치 내각 73.0°~139.6° · `throw` jump(내야/외야) 73.0°~134.4° (전 구간 70°~145° 이내). 기본(비점프) 송구 포즈는 손대지 않음.

- 검증: `python3 /workspace/tmp/task33/verify33.py` (기본 폼 0.000 백업 비교 · 타격 6종/투구 5종 관절·릴리스 높이 실측 · 스타 자동 매칭 · 선택 저장·적용·적용 확인 · 3뷰포트 · pageerrors 0) · 회귀 `verify17_fly.py` 0 FAIL · `verify32` 스모크 · 스크린샷 `/workspace/tmp/task33/shots/`.

## 23. 34차 — 긴급 핫픽스: 매 투구 등장 연출 재실행 · 투수 투구 모션 정지 · 수비 REPLAY 차단 (v0.32)

> 작업 전 백업: git 태그 **`v0.31-before-34th`**(e8acb6e). 수정 범위: `engine/gameplay-sim.js` · `engine/fielding-play.js` · `engine/present.js` · `engine/poses-anim.js` · `engine/scene-sync.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 1) 매 투구마다 타자 등장 연출(walkup) 재실행 — 근본 원인·수정
- 31차 `walkupOnAtBat()` 이 `beginAtBat()` 끝에서 무조건 등장 연출을 시작한다. 그런데 `beginAtBat()` 은 **새 타석**(`afterPlay` — `game-loop.js:85~106` · `beginHalf` — `gameplay-sim.js:493~520` · RTTS 하이라이트 진입 — `rtts-chance-highlight.js:105/107/255/524`) 뿐 아니라 **같은 타석의 다음 투구**(볼 `resolveBall` — `gameplay-sim.js:1713` · 스트라이크 `resolveStrike` — `gameplay-sim.js:1677` · 파울 `resolveFoulBallInPlay` — `fielding-play.js:1558`)에서도 호출돼서, 투구 1개마다 `walkup`(in 1.55s)이 다시 떴다(S.phase="walkup" → 시뮬 정지 → 같은 타자가 다시 더그아웃에서 걸어옴).
- 수정:
  - `beginAtBat(sameAtBat)` — 같은 타석 재개 호출 3곳을 `beginAtBat(true)` 로 변경(볼·스트라이크·파울). `beginAtBat` 끝의 `walkupOnAtBat()` 호출은 `!sameAtBat` 일 때만.
  - `walkupOnAtBat()` 방어 가드: `S.balls !== 0 || S.strikes !== 0` 이면 `return false` (새 타석은 항상 0-0 — `afterPlay`/`endPlay`/`startWalk`/삼진/`beginHalf` 모두 0-0 리셋).
  - 새 타석(아웃·안타·볼넷·삼진·이닝 교대, 투수 모드 아웃 시 퇴장→등장)에서는 기존과 똑같이 등장 연출 1회.

### 2) 투수 투구 모션 정지 — 근본 원인·수정
- 33차 `pitchPreviewParams()` (`engine/gameplay-sim.js:75~93`) 이 홈 투수의 시그니처 투구폼이 활성(기본 아님)이면 `pitcherReleasePoint()` 를 불렀고, `pitcherReleasePoint()` (`engine/scene-sync.js:453~470`) 는 **라이브 `RIGS.pitcher` 에 `posePitcher(rig, PITCH_RELEASE_A)` 를 실행**(자세 덮어쓰기)한 뒤 `rig.pitchHand` 를 읽었다.
- 그런데 `pitchPreviewParams()` 는 렌더 경로에서 매 프레임 불린다 — `syncOverlays` (`scene-sync.js:1110`, `syncEngine` 안에서 `syncPitcher` **뒤** · 모든 모드·단계) 와 `drawFxOverlay` (`scene-sync.js:1614`, `render()` 의 `syncEngine` 뒤 · aim/gauge/windup). 그래서 투수 리그의 마지막 자세는 항상 릴리스(a=0.80)로 덮여 `S.pitchAnim` 이 0→0.8→1.3 으로 흘러도 화면은 릴리스 자세로 고정(와인드업·레그리프트·릴리스·팔로우스루 0).
- 활성 폼을 가진 홈 투수가 있을 때만 발생(커리어 KBO 구단 투수 — 곽빈/안우진/신민혁/조병현/원태인/김택연/네일/올러/박영현/구창모/김재윤/고영표 — 또는 허브에서 폼을 고른 내 커리어 투수). 고교·MLB·'바로 한 판' 가상 투수는 기본 폼(active:false)이라 무영향.
- 수정:
  - `engine/poses-anim.js`: **`pitcherReleaseHand(form)`** 추가 — `posePitcher` 와 같은 키·시그니처 델타·순서(Euler(lean, torsoYaw, roll, "YXZ") × (어깨 0.170,0.462,0 + 팔 벡터))로 릴리스 순간 손의 로컬 좌표만 순수 계산(리그 노드 무변경).
  - `engine/scene-sync.js` `pitcherReleasePoint(form?)`: `pitcherReleaseHand` 로 계산. 인자를 생략하면 현재 마운드 투수(수비팀) 폼. `posePitcher` 호출 제거(부작용 0).
  - `engine/gameplay-sim.js` `pitchPreviewParams`: `pitcherReleasePoint(hf)` 로 홈 투수 폼을 직접 넘김.
  - `engine/scene-sync.js` `syncOverlays`: `pitchPreviewParams` 호출을 `aimOn` 일 때만(사용하지 않을 때 호출 0).
  - 검증: 5종 폼 + 대표 선수(신민혁·곽빈·원태인·고영표·류현진) 릴리스 좌표가 수정 전 `signature33.releaseOf` 와 소수점 4자리까지 동일.

### 3) 수비(RTTS)에서 REPLAY 차단
- `engine/present.js` `replayTrigger`: `S.mode === "rtts"` 이면 `return false` · `replayCaptureHR`: `S.mode === "rtts"` 이면 클립 보관 안 함. → 수비 플레이에서 홈런·다이빙·접전이 나와도 ● REPLAY 0회. 타자 모드(`bat`)·투수 모드(`pitch`)·커리어 내 타석 하이라이트(`hlEnterBatting` 이 `S.mode="bat"` 전환)는 기존 그대로.

- 검증: `python3 /workspace/tmp/task34/verify34.py` (같은 타석 볼·스트라이크·파울 3구 연속 walkup 재발 0 · 새 타석 walkup 1회 · bat/pitch 모드 × default/top/overhand/low3q/submarine 투구 프레임별 anim·관절 변위 · RTTS 수비 replay 0회 · 회귀 verify17_fly 0 FAIL · 3뷰포트 · pageerrors 0) · 스크린샷 `/workspace/tmp/task34/shots/`.

## 24. 35차 — 긴급 핫픽스: 주자가 베이스에 먼저 도착했는데 송구 도착 시 아웃되던 버그 (v0.33)

> 작업 전 백업: git 태그 `v0.32-stable`(6c26f18) 그대로 보존 · 작업 후 `/workspace/backups/baseball-3d_35th_stable`. 수정 범위: `engine/fielding-play.js`(`beginThrow` 타자주자 ETA 판정 2곳) · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 근본 원인 — `engine/fielding-play.js` `beginThrow()`
- 사용자 제보: `"1루 주자가 2루 잘 갔는데 송구 했더니만 아웃 되는 버그있음"` (라이브 v0.32 · `6c26f18`).
- 재현(결정론 시드 · 타자/수비 AI 모드 · RTTS 유격수에서 AI 외야수 처리): 1루 주자 + 깊은 갭 타구(공이 굴러 `depth ≥ 80m` → `goOnHit` 이 1루 주자 `dest=3`(3루 도전) · 타자주자 `dest=2`(2루 도전) 로 세팅) → 외야수가 공을 잡는 순간 `beginThrow` 의 3루 ETA 루프(`fielding-play.js:601~618`)가 1루 주자를 "3루는 무리"로 보고 `dest=2` 로 되돌림(2루로 복귀·안착) → 그런데 바로 아래 타자주자 2루 ETA 판정의 진입 조건
  `brIsLead = br && !S.runners.some((r) => ... r.dest >= br.dest && r.cur < r.dest)` 가 **`>=`** 라서, 같은 2루로 향하는 1루 주자(dest 2 · cur 1) 때문에 `brIsLead=false` → **타자주자의 2루 ETA 판정(1루로 복귀)이 통째로 건너뛰어짐** → 타자주자가 `dest=2` 로 남음 → 외야수가 (복귀한 1루 주자/타자주자 중) 2루로 송구 → `resolveThrowArrival` 의 `list(dest === 2)` 에 1루 주자(hold·cur 2 = safeRunner)와 타자주자(cur 1 < 2 = **outRunner**)가 함께 들어가, **2루에 안착한 1루 주자가 있는데도 타자주자가 '2루 송구 아웃'으로 오판**되고 아웃카운트가 +1 됐다. 같은 상태에서 타자주자가 2루 ETA 승부를 이기면(eta2B ≤ 송구 ETA) 둘 다 2루에 hold 로 남아 **같은 베이스에 두 주자**가 겹치기도 했다(랜덤 160타구 중 4건).
- 확인: `beginThrow` 가 아니라 `resolveThrowArrival` 자체의 `cur < tb` 판정은 정상 — 이미 `cur === tb · state === hold` 로 안착한 주자는 `safeRunner` 로 분류되어 절대 `outRunner` 가 되지 않는다(1루/2루/3루/홈 공통). 문제는 **같은 베이스 목적지 `dest` 를 가진 앞선 주자 때문에 타자주자가 2루로 진루한 채 남는 것**.

### 수정 (최소 2곳 · `beginThrow` 안에서만)
1. `brIsLead` 조건 `r.dest >= br.dest` → **`r.dest > br.dest`** — `brIsLead` 의 의도(앞선 주자가 *더 먼* 베이스인 3루·홈으로 뛸 때만 송구가 그쪽으로 가니 타자주자 2루는 승부 대상이 아니라는 예외)대로 되돌림. 같은 베이스(dest 동일)면 예외를 적용하지 않고 타자주자 2루 ETA 판정이 정상 작동.
2. 같은 목적지 복귀 캡 추가 — `br.state === "run" && br.dest > 1 && br.cur < br.dest` 이고 다른 활성 주자 중 `dest === br.dest` 인 주자가 있으면 타자주자는 그 베이스로 더 진루하지 않는다(`br.dest = Math.max(1, br.cur)` · `cur ≥ 1` 이면 `state = "retreat"`). ①의 ETA 승부에서 타자주자가 이기는 경우에도 같은 베이스 겹침·오판 0.

### 검증 — `python3 /workspace/tmp/task35/verify35.py`
- ① 1루 주자 2루 선착 → 2루 송구 도착 = **세이프(아웃 +0 · 주자 2루 유지)**: AI 수비 · RTTS 수비(SS/2B/3B/OF) · 정밀 송구 늦은 타이밍(×0.19 슬로우 조준 후 확정) · 원바운드 송구(32차 `throwBounce`) · 병살 피벗(`rttsPivot`) 전부.
- ② 반대로 공이 먼저 도착 → 정상 **아웃(+1)** (1루 주자 2루 · 타자주자 1루 · 2루 주자 3루 · 3루 주자 홈).
- ③ 1루/2루/3루/홈 **전 베이스 양방향**(AI 수비 + RTTS 수비).
- ④ 제보 시나리오 회귀: 깊은 갭 타구에서 1루 주자 2루 안착 + AI 2루 송구 → **아웃 0 · "세이프! 2루 세이프"** · 타자주자 1루 복귀(dest 1). 랜덤 40타구(깊은 타구) + 전체 베이스 구성 160타구 스윕 → **오판 0 · 같은 베이스 충돌 0**.
- ⑤ 회귀: `verify17_fly.py` 0 FAIL · `esprima` 0 · `scope_check` 0 · `pageerrors 0` / `consoleErrors 0`. 패치노트 v0.33 · `index.html` v0.33.

## 25. 36차 — 수비 난이도 한 단계 완화: 고교·KBO·MLB 전체 + 정밀 송구 조준 여유 (v0.34)

> 작업 전 백업: git 태그 `v0.33-stable`(056490c) 그대로 보존 · 작업 후 `/workspace/backups/baseball-3d_36th_stable`. 수정 범위: `engine/rtts-defense.js`(`RTTS_DEF_TUNE` 3개 행 · `PRECISE_THROW_TS` · 주석) · `engine/scene-sync.js`(존 폴백 기본값만 KBO 신값으로) · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 사용자 요청
- `"수비 어렵대 수비 조금 더 쉽게 해주셈"` (2026-12-30 13:04 · 라이브 v0.33 `056490c`).
- 18차에서 제거한 유령 자동 끌어당김(`rttsAssistTarget() → null`)은 되살리지 않는다. 난이도는 오직 단일 테이블 `RTTS_DEF_TUNE` + `PRECISE_THROW_TS` 로만 완화한다.

### 변경 전 → 후 (`engine/rtts-defense.js` `RTTS_DEF_TUNE`)
| 항목 | 고교 이전 → 이후 | KBO 이전 → 이후 | MLB 이전 → 이후 |
|---|---|---|---|
| `catchR` 포구 반경(m) | 1.55 → **1.90** | 1.20 → **1.55** | 1.00 → **1.28** |
| `foulCatchR` 파울 반경(m) | 1.40 → **1.75** | 1.10 → **1.42** | 0.92 → **1.18** |
| `diveAirR` 다이빙 공중(m) | 2.85 → **3.25** | 2.60 → **2.95** | 2.40 → **2.70** |
| `diveGroundR` 다이빙 땅볼(m) | 2.70 → **3.10** | 2.45 → **2.80** | 2.25 → **2.55** |
| `aimDur` 조준 시간(s) | 1.65 → **2.00** | 1.25 → **1.55** | 0.95 → **1.20** |
| `perfect` 골드 존 | 0.30 → **0.38** | 0.24 → **0.32** | 0.18 → **0.25** |
| `good` GOOD 존 | 0.68 → **0.76** | 0.60 → **0.68** | 0.52 → **0.60** |
| `ok` OK 존 | 0.96 → **1.02** | 0.88 → **0.95** | 0.82 → **0.88** |
| `aimSpeed` 조준 감도 | 1.05 → **0.95** | 1.28 → **1.12** | 1.50 → **1.32** |
| `startR0`~`startR1` 시작 반경 | 0.72~0.88 → **0.58~0.76** | 0.76~0.90 → **0.64~0.80** | 0.78~0.94 → **0.70~0.86** |
| `PRECISE_THROW_TS` 슬로우 | ×0.19 → **×0.16** (전 리그 공통) | | |

- 고교(쉬움) > KBO(보통 · '바로 한 판' 기본값) > MLB(어려움) 단계 단조 유지. 자동 발사는 폐지 상태 그대로(늦게 맞추면 주자가 계속 달려 세이프).
- 3D 타깃 존(`syncAimZone` → `Z.ok` · `Z.perfect`), 2D 연속 색(`aimColStops` → `T.perfect/good/ok`), 등급 판정(`rttsAimGradeOf` → `T.*`), 레티클 안내는 모두 `rttsDefenseTuning()` 을 그대로 읽는다. `scene-sync.js` 의 폴백 리터럴 2곳(함수 미정의 시에만 쓰임)만 KBO 신값(0.32/0.68/0.95)으로 맞췄다.

### 검증 — `python3 /workspace/tmp/task36/verify36.py`
- ① 정적: esprima 전 .js 0 · scope_check 0 · 패치노트 v0.34 최상단(v0.33 latest 해제) · `index.html` v0.34 · 소스 불변식(`PRECISE_THROW_TS = 0.16`, `RTTS_DEF_TUNE` 3행 수치, `rttsAssistTarget` null, 기상 0.96s).
- ② 튜닝: hs/kbo/mlb/quick 11개 필드 실측 일치 · 단조 · quick == KBO · tier 라벨 · assist null · 다이빙 기상 0.96s.
- ③ 실제 포구 반경 경계 실측(`rttsTryField`): 일반/파울/다이빙 공중/땅볼/다이빙 땅볼 × 4모드 = 경계 ±0.03m.
- ④ 정밀 송구: 조준 시간·시작 반경·조준 감도·존 등급 경계 실측, 조준 중 `timeScale === 0.16`, 자동 발사 없음(시간 경과 후에도 조준 유지), 수동 확정 시 정상 송구.
- ⑤ 3D 존/레티클 픽셀: 골드/GOOD/OK 링 반경이 새 존 경계와 일치(고교 vs MLB 차이 확인).
- ⑥ 회귀: `verify35.py` 0 FAIL(2루 선착 세이프) · `verify17_fly.py` 0 FAIL · pageerrors 0 / consoleErrors 0 · 스크린샷 저장.

## 26. 37차 — 정밀 송구 상하 반전 수정 · 3D 타깃 존 대폭 확대 (v0.35)

> 작업 전 백업: git 태그 `v0.34-stable`(5ac6069) 그대로 보존 · 작업 후 `/workspace/backups/baseball-3d_37th_stable`. 수정 범위: `engine/scene-sync.js`(`syncAimZone`) · `engine/rtts-defense.js`(`rttsAimRmax` · `rttsAimZoneFrame` Rw 캡) · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 사용자 제보
- `"그 정밀송구 왜 상하 대칭에대가 존나 작아서 안보여"` (2026-12-30 13:45 · 라이브 v0.34 `5ac6069`).

### 근본 원인 3건
1. **상하 반전 — `engine/scene-sync.js` `syncAimZone()` 조준점 3D 위치**
   - 조준 입력 `rttsAimVec()` 은 화면 기준 2D 좌표(`ix +오른쪽 · iy +아래쪽` · `W/↑ = iy -1 · S/↓ = iy +1 · D/→ = ix +1 · A/← = ix -1`, 조이스틱 `S.rttsJoy.x/y` 도 화면 오른쪽/아래쪽 +, `rttsAimPointer` 도 `clientY - sy`).
   - 그런데 `rttsAimZoneFrame()` 의 `uv` 는 `projectToScreen(C + uv)` 가 `sy` 보다 작으면(화면 위) 그대로인 **화면 위 벡터**다. `syncAimZone()` 이 조준점을 `C + rv*ax*Rw + uv*ay*Rw` 로 계산해 **위로 밀면(ay -) 조준점이 화면 아래로, 아래로 밀면 위로** 움직였다.
   - 수정: `C + rv*ax*Rw − uv*ay*Rw` (세 성분 모두 `- fr.uv * am.ay * fr.Rw`). 포인터도 같은 식을 쓰므로 함께 정상화(가리키는 곳 = 조준점).
2. **3D 타깃 존이 너무 작음 — `engine/rtts-defense.js` `rttsAimRmax()` · `rttsAimZoneFrame()` 의 `Rw` 상한**
   - `rttsAimRmax() = 64 * clamp(min(W,H)/620, 0.82, 1.35)` → 모바일 390 52.5px · 데스크톱 1280×720 74.3px.
   - 게다가 `Rw = clamp(Rpx/pxPerM, 0.40, 1.65)` 가 원거리 송구에서 세계 반지름을 1.65m 로 자르는 바람에 실제 화면 반경은 SS→1B 에서 모바일 세로 39.4px · 가로 19.3px · 데스크톱 37.0px, (SS→Home 34.5m) 36.0/17.6/33.8px 로 줄어 점처럼 보였다.
   - 수정: `rttsAimRmax() = clamp(min(W,H) * 0.22, 82, 140)` → 모바일 세로·가로 390 **85.8px**(짧은 변의 22%) · 데스크톱 1280×720 **140px**. `Rw` 상한 **1.65 → 26m** (존 메시는 `depthTest:false` 가산 오버레이라 세계 크기가 커도 화면에는 같은 크기로 그려진다).
   - 조준점 `dotR = clamp(Rw*0.085, 0.04, 0.28)` → `Math.max(0.04, Rw*0.085)` (상한 0.28 이 원거리에서 조준점을 3px 로 줄이던 것 제거 — 화면 반경 `0.085×Rpx` ≈ 7~12px 일정).
   - 커진 면적에 맞춰 `disc` 불투명도 0.10/0.14 → **0.08/0.11**(+0.04 pulse) · `goldDisc` 0.30/0.52 → **0.24/0.38**(+0.12 pulse) 로 살짝 낮춰 화면이 하얗게 타지 않게 함(링·테두리 불투명도는 그대로).
3. **3D 존 가로 찌그러짐 — `syncAimZone()` `makeBasis(rv, uv, nv)` 반사 기저**
   - 시뮬 좌표는 `worldGroup.scale.x = -1` 미러 때문에 수치상 왼손계: `rv × uv = -nv` → `makeBasis(rv, uv, nv)` 는 det=-1(반사) 행렬이고 `Quaternion.setFromRotationMatrix()` 가 잘못된 회전을 만들었다. 그래서 3D 존이 **가로로 눌린 타원**으로 보였다(실측: 2루행 rx 47.4 vs ry 77.2px · 1루행 rx 16.3 vs ry 38.3px).
   - 수정: 제3축을 `-nv` 로 뒤집어 `makeBasis(rv, uv, -nv)` (det=+1 정상 회전). 링·원판은 `DoubleSide` 라 법선 부호는 무관하고 평면은 `rv-uv` 그대로.

### 변경 전 → 후 (실측 화면 반경, 3D 메시 투영 rx×ry)
| 송구 | 390×844 세로 | 844×390 가로 | 1280×720 데스크톱 |
|---|---|---|---|
| SS→1B (v0.34) | rx 39.4 (Rpx 39.4) | rx 19.3 | rx 37.0 |
| SS→1B (v0.35) | **rx 86.4 · ry 88.9** | **rx 86.6 · ry 88.8** | **rx 141.1 · ry 144.9** |
| 3B→1B (v0.35) | rx 86.3 · ry 88.8 | rx 86.5 · ry 88.8 | rx 141.0 · ry 144.8 |
| CF→Home (v0.35) | rx 86.1 · ry 88.6 | rx 86.2 · ry 88.5 | rx 140.6 · ry 144.4 |

### 방향 실측 (SS→1B · KBO · 0.2초 입력 후 조준점 `projectToScreen` 이동, 1280×720)
| 입력 (3뷰포트 공통 방향) | 390×844 Δx / Δy | 844×390 Δx / Δy | 1280×720 Δx / Δy | 판정 |
|---|---|---|---|---|
| W / ↑ / 조이스틱 위 | +0.22 / **−19.93** | −0.10 / **−19.88** | +0.18 / **−32.50** | 위 ✓ |
| S / ↓ / 조이스틱 아래 | −0.22 / **+19.89** | +0.10 / **+19.92** | −0.18 / **+32.44** | 아래 ✓ |
| A / ← / 조이스틱 왼쪽 | **−19.44** / 0.00 | **−19.55** / 0.00 | **−31.85** / 0.00 | 왼쪽 ✓ |
| D / → / 조이스틱 오른쪽 | **+19.24** / 0.00 | **+19.14** / 0.00 | **+31.28** / 0.00 | 오른쪽 ✓ |

- 3뷰포트 × 12입력 = 36건 전수 일치 · **상하 반전 0건**. 포인터: 존 중심 +0.5R/+0.35R 지점을 가리키면 조준점도 그 지점(±3px)으로 이동.
- HUD·하단 버튼(3루/2루/1루/홈/다이빙/조이스틱)·안내 pill 겹침 0 · 화면 밖 잘림 0 (9조합 전수) · pageerrors 0 / consoleErrors 0.

### 검증 — `python3 /workspace/tmp/task37/verify37.py`
- ① 정적: esprima 0 · scope_check 0 · 패치노트 v0.35 최상단(v0.34 latest 해제) · `index.html` v0.35 · 소스 불변식(36차 `RTTS_DEF_TUNE` 3행 · `PRECISE_THROW_TS 0.16` · `rttsAssistTarget` null · 시그니처 폼 · 송구 8종 · 스파크 0 · 34/35차 유지).
- ② 방향: 키보드 8입력 + 조이스틱 4입력 × 3뷰포트 36건 + 포인터 2건 — 화면 투영 이동 방향 100% 일치(상하 반전 0).
- ③ 크기: SS→1B · 3B→1B · CF→Home × 3뷰포트 9조합 실측 `Rpx` = `rttsAimRmax()` · 메시 투영 rx/ry 둥근 원 비율 0.94~1.07 · 화면 안 · HUD 겹침 0 · pill 겹침 0.
- ④ 회귀: 36차 튜닝 11개 수치 · 실제 포구 경계(±0.03m) · `rttsAssistTarget() === null` · 자동 발사 없음 · 수동 확정 → `verify36_adapted37.py` PASS 79 · FAIL 0 · `verify17_fly.py` FAILS 0.
- 결과: `verify37.py` **PASS 162 · FAIL 0** · 링 픽셀 밝기(반경 Rpx 원 254/251/252 vs 바깥 1.16R 102/94/97).
- ⑤ 스크린샷: `/workspace/tmp/task37/shots/aim37_mobile_port_390.png` · `aim37_mobile_land_844.png` · `aim37_ss_1b_1280.png` (링 픽셀 밝기로 실제 그려진 반경 확인).

## 27. 38차 — 정밀 송구 3D 타깃 존 구간별 색상 구분 (v0.36)

> 작업 전 백업: git 태그 `v0.35-stable`(3eae3c8) 그대로 보존 · 작업 후 `/workspace/backups/baseball-3d_38th_stable`. 수정 범위: `engine/objects-camera.js`(`buildAimZone3D`) · `engine/scene-sync.js`(`syncAimZone` · `aimZoneShape` · `aimSetHex` · `AIM_GRADE_*` · 안내 pill) · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 사용자 제보
- `"그 구간을 색깔로 구별할 수 있게 해줘"` (2026-12-30 14:13 · 라이브 v0.35 `3eae3c8`).
- 37차 스크린샷(`tmp/task37/shots/aim37_ss_1b_1280.png`)에서는 3D 타깃 존의 모든 링·원판이 `AdditiveBlending` 하얀/연노랑 톤으로 겹쳐 `PERFECT / GOOD / OK / MISS` 경계가 한눈에 구분되지 않았다.

### 변경 내용
1. **구간별 색상 분리 (MLB The Show 스타일)** — `engine/objects-camera.js` `buildAimZone3D()` · `engine/scene-sync.js` `syncAimZone()` / `aimZoneShape()`
   - **PERFECT (0 ~ `T.perfect`)**: 선명한 초록 원판 `#22c55e` + 진한 초록 테두리 링 `#15803d`(0.86~1.0 × `T.perfect`)
   - **GOOD (`T.perfect` ~ `T.good`)**: 노랑 도넛 띠 `#facc15`(`RingGeometry(T.perfect/T.good, 1)`) + 노랑 테두리 링 `#facc15`(0.92~1.0 × `T.good`)
   - **OK (`T.good` ~ `T.ok`)**: 주황 도넛 띠 `#f97316`(`RingGeometry(T.good/T.ok, 1)`) + 주황 테두리 링 `#f97316`(0.94~1.0 × `T.ok`)
   - **MISS (`T.ok` 바깥)**: 조준점 · 맨 바깥 외곽 테두리 링 · 앵커 빔 · 바닥 링이 즉시 빨강 `#ef4444`(외곽 링 opacity 0.72~1.0 펄스)
   - 모든 구간 메시는 단위 반경(1) 지오메트리 + `scale = T.perfect / T.good / T.ok` — 리그별 `rttsDefenseTuning()` 값(고교 0.38/0.76/1.02 · KBO 0.32/0.68/0.95 · MLB 0.25/0.60/0.88)을 그대로 따라가고, 리그가 바뀔 때만 `aimZoneShape()` 가 도넛 띠 지오메트리를 재생성한다(`shapeKey` 캐시).
   - 어두운 반투명 받침(`backing`, `#06121f`, 0.34)을 깔아 잔디는 비치면서도 초록·노랑·주황이 또렷하게 보이게 함. 메시는 받침 1 + 원판 1 + 띠 2 + 링 3 = 6개 추가(전부 저폴리, 조준 중에만 visible → 평시 드로우콜 0).
2. **하얗게 타는 눈부심 제거** — 존 원판·도넛 띠·테두리·조준점을 `AdditiveBlending` → **`NormalBlending`** 반투명(채움 0.64~0.82 · 테두리 0.85~1.0 · 조준점 1.0)으로 변경. 앵커 빔·바닥 링만 가산 유지.
3. **조준점 = 현재 구간 색 + 흰 테두리** — `dot`(`#4ade80` PERFECT · `#fde047` GOOD · `#fb923c` OK · `#ef4444` MISS) + `dotRing` 흰색 0.95(조준점 반지름의 1.05~1.30배로 조여 "테두리"답게).
4. **레거시 sRGB 출력 색 보정** — 이 엔진은 three r128 + `renderer.outputEncoding = sRGBEncoding`(레거시 컬러 관리)이라 `color.setHex()` 를 그대로 넣으면 화면에서 더 밝고 파스텔톤으로 뜬다(이전 빨강 `#ef4444` 가 (240,140,138) 핑크로 보이던 원인). `aimSetHex()` / `mkMat` 에서 `color.convertSRGBToLinear()` 를 적용해 의도한 sRGB 팔레트가 화면에 그대로 나오게 했다.
5. **하단 안내 pill 연동** — `drawFxOverlay()` 의 정밀 송구 안내 pill 이 `PERFECT · → 1루 · 가운데 맞추고 탭/클릭/Space` 처럼 현재 구간 이름을 표시하고 글자·테두리 색이 현재 구간 색(`#22c55e/#facc15/#f97316/#ef4444`)을 따라간다(겹침 0 유지).

### 실측 (38차, KBO · `rttsAimRmax()` 37차 그대로)
| 항목 | 모바일 390×844 | 모바일 844×390 | 데스크톱 1280×720 |
|---|---|---|---|
| Rpx | 85.8 | 85.8 | 140.0 |
| 외곽 링(`T.ok` 0.95) 투영 rx × ry | 82.1 × 84.5 | 82.2 × 84.4 | 134.0 × 137.7 |
| PERFECT 링 rx | 27.6 | 27.6 | 45.1 |
| GOOD 링 rx | 58.7 | 58.8 | 95.9 |
| 안내 pill 폭 / 존 간격 | 224px / 19.1px | 224px / 19.2px | 245px / 22.7px |
| HUD·하단 버튼·pill 겹침 | 0 | 0 | 0 |

### 픽셀 RGB 실측 (`aim38_*` 스크린샷, 96점 원형 중앙값)
| 구간(샘플 반지름) | aim38_perfect_1280.png | aim38_mobile_390.png |
|---|---|---|
| PERFECT 초록 원판 (0.16/0.24 R) | (42, 175, 89) | (40, 173, 88) |
| GOOD 노랑 띠 (0.50 R) | (184, 160, 34) | (190, 156, 36) |
| OK 주황 띠 (0.815 R) | (183, 101, 35) | (184, 100, 35) |
| OK 주황 테두리 링 (0.92 R) | (202, 106, 30) | (226, 110, 26) |
| PERFECT 테두리 링 (0.298 R) | (21, 127, 60) | (21, 127, 60) |
| 색 분리 유클리드 | 초록-노랑 153 · 노랑-주황 59 · 주황-초록 168 | 초록-노랑 160 · 노랑-주황 56 · 주황-초록 170 |
| 바깥 1.16R (잔디) | (64, 72, 73) | (72, 102, 79) |
| aim38_miss_1280.png | — | — |
| MISS 조준점 | (226, 65, 65) | — |
| MISS 외곽 테두리 링 (0.92 R) | (206, 88, 43) | — |
| MISS 중앙 초록 유지 (0.16 R) | (40, 153, 84) | — |
| 조준점 흰 테두리 | (233, 233, 233) | — |

- 구간 채움 최대 채널 ≤ 215(노랑 R 184~190) → 가산 하얗게 타던 눈부심 0. `miss` 에서 외곽 테두리·조준점이 빨강으로 즉시 전환.

### 검증 — `python3 /workspace/tmp/task38/verify38.py`
- ① 정적: esprima 0 · scope_check 0 · 패치노트 v0.36 최상단(v0.35 latest 해제) · `index.html` v0.36 · `ARCHITECTURE.md` 27장 · 소스 불변식(37차 상하 반전 식 `- fr.uv * am.ay` · `makeBasis(rv, uv, -nv)` · `rttsAimRmax()` · `Rw` 상한 26m · `dotR` 상한 제거 · 36차 `RTTS_DEF_TUNE` 3행 · `PRECISE_THROW_TS 0.16` · `rttsAssistTarget` null · 시그니처 폼 · 송구 8종 · 스파크 0 · 34/35차 유지).
- ② 방향 회귀: 키보드 8입력 + 조이스틱 4입력 × 3뷰포트 36건 + 포인터 — 상하 반전 0건.
- ③ 구간 색: 고교/KBO/MLB × PERFECT/GOOD/OK/MISS = 12조합 — 등급 일치 · 메시 스케일 `T.perfect/T.good/T.ok` · 도넛 띠 비율 · 전부 `NormalBlending`(1) · 조준점 색 `#4ade80/#fde047/#fb923c/#ef4444` · 흰 테두리 · MISS 외곽 링/빔/바닥 링 빨강 · 조준 취소 후 숨김 · 리그 전환 시 재빌드.
- ④ 크기: SS→1B · 3B→1B · CF→Home × 3뷰포트 9조합 — `Rpx` 37차 값 유지 · 경계 링 투영 = `T.ok × Rpx` · 둥근 원 비율 0.94~1.07 · 잘림 0 · HUD/하단 버튼/pill 겹침 0.
- ⑤ 픽셀 RGB 실측: `aim38_perfect_1280.png` · `aim38_miss_1280.png` · `aim38_mobile_390.png` — 위 표.
- ⑥ 회귀: 36차 튜닝 11개 수치 · 실제 포구 경계(±0.03m) · `rttsAssistTarget() === null` · 자동 발사 없음 · 수동 확정 → `verify38.py` **PASS 294 · FAIL 0** · pageerrors 0 / consoleErrors 0.
- ⑦ 스크린샷: `/workspace/tmp/task38/shots/aim38_perfect_1280.png` · `aim38_miss_1280.png` · `aim38_mobile_390.png`.

## 28. 39차 — 정밀 송구 타깃 존 투명도 완화 + 조준 중 이동 잠금·슬로우 송구 준비 동작·예약 송구 정밀 진입 버그 수정 (v0.37)

> 작업 전 백업: git 태그 `v0.36-stable`(96e2819) 그대로 보존 · 작업 후 `/workspace/backups/baseball-3d_39th_stable`. 수정 범위: `engine/objects-camera.js`(`buildAimZone3D` 초기 불투명도) · `engine/scene-sync.js`(`syncAimZone` 불투명도 · `syncFielders`/`syncPitcher`/`syncRttsCatcherActive` 조준 송구 준비 자세 · `syncBallAndTrail` 조준 중 공 부착) · `engine/rtts-defense.js`(`rttsAimFielder`/`rttsAimPitcher`/`rttsStepCatcher` 이동 잠금 · `rttsAimBegin`/`rttsAimTick`/`rttsAimCommit`/`rttsStartThrow` aimArm · 예약 송구 정밀 진입) · `engine/fielding-play.js`(`holdBallAtFielder` armProg) · `engine/gameplay-sim.js`(`moveFielders` 기상 슬라이드 잠금) · `engine/rtts-chance-highlight.js`(`rttsFinishGetup` 정밀 진입) · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 사용자 제보 (2026-12-30)
- 14:41 `"좀 더 투명하게 해줘"` (라이브 v0.36 `96e2819`).
- 14:50 `"정밀송구 할때는 안 움직여지게 해주고 천천히 던지고 있게 해줘"`.
- 14:51 `"그리고 예약 송구하면 정밀 송구 안되는 버그 있음"`.

### 변경 내용
1. **타깃 존 투명도 완화 (`objects-camera.js` `buildAimZone3D` · `scene-sync.js` `syncAimZone`)** — 색·NormalBlending·sRGB 보정·안내 pill·조준점은 38차 그대로, 불투명도 숫자만 조절:
   - 받침 `#06121f`: 0.34 → **0.08** (MISS 0.06) · PERFECT 초록 원판 `#22c55e` / GOOD 노랑 띠 `#facc15` / OK 주황 띠 `#f97316`: 0.64~0.82 → **0.13~0.27** (활성 구간 `(0.24 + 0.03pulse)`, 비활성 `(0.13 + 0.03pulse)`).
   - 경계 테두리 링 `#15803d`/`#facc15`/`#f97316`: **0.86~0.92** (`perfect/good ? 0.92 : 0.86`, okRing `0.90`), MISS 외곽 빨강 링 `0.78 + 0.14pulse`(0.78~0.92) — 구간 색 구분 100% 링이 담당.
   - 조준점 `dot` 1.0 · 흰 테두리 `dotRing` 0.95 불변. 초기 material 값도 동일하게 정렬(받침 0.08 · 채움 0.16 · 링 0.88/0.90/0.90).
2. **조준 중 이동 완전 잠금** — `rttsAimFielder`: `if (S.rttsAim) { f.tx=f.x; f.tz=f.z; f.vx=0; f.vz=0; f._rttsMove=false; return; }` · `rttsAimPitcher` 동일 · `rttsStepCatcher` `lock` 에 `|| !!S.rttsAim` 추가 · `moveFielders` 의 기상 슬라이딩 관성 분기에 `!S.rttsAim` (기상 애니메이션은 유지, 위치 이동 0.00m). 입력(WASD/화살표/조이스틱/포인터)은 `rttsAimVec`/`rttsAimPointer` 로 조준점만 움직인다.
3. **×0.16 슬로우 송구 준비 동작** — `S.rttsAim.arm` 추가(0 → `AIM_ARM_CAP = 0.64`). `rttsAimTick` 이 `arm += rawDt * PRECISE_THROW_TS / AIM_ARM_DUR(0.42)` (기상 중 정밀 송구는 일어선 뒤부터 · kneel 은 제외).
   - `scene-sync.js` `syncFielders`/`syncPitcher`/`syncRttsCatcherActive`: 조준 중 내 선수를 `pose = "throw"`(인필드=3/4 · 외야=오버핸드) `arm = am.arm` 으로 그린다 — 0.00 gather → 0.14~0.34 코킹 → 0.44~0.64 스트라이드(던지기 직전). 대상 베이스 방향으로 몸을 돌리고 `throwStyle` 은 null.
   - `syncBallAndTrail`: 조준 중 공은 `gloveW`(arm<0.04) → `0.04~0.18` 글러브→오른손 lerp → `handW`(arm≥0.18) 에 정확히 부착(실측 거리 0.000m).
   - 확정: `rttsAimCommit` → `rttsStartThrow(..., aimArm)`. `opts.aimArm>0` 이면 `S.throwAnim` 을 aimArm 에서 시작, `windup = max(0.12, windup*(1-aimArm))`, `catchHold=false`/`getupHoldPose=null`(포구 홀드 블렌드·재타이밍 끔), `groundScoop` 재생 생략. `holdBallAtFielder` 는 `armProg = aimArm0 + (1-aimArm0)*prog` 로 `S.throwAnim`·공·몸 회전을 이어 간다 → 릴리스 → 팔로우스루(1.0→1.35) 연속.
4. **예약 송구(선입력) → 정밀 송구 버그 수정** — `S.preciseThrow && S.mode==="rtts" && idx===rttsMyIdx() && !(rttsPivot && rttsPivot.received)` 이면 즉시 `rttsStartThrow` 대신 `rttsAimBegin`:
   - `rttsOnAirCatch` 공중볼 예약 → `rttsAimBegin(base, true, false)`.
   - `rttsOnGroundPick` 땅볼 예약 → `rttsHoldBall(idx, true)` 후 `rttsAimBegin(base, false, true)`.
   - `rttsFinishGetup` (rtts-chance-highlight.js) 기상 종료 시 예약 → `rttsAimBegin(base, stage==="caught", false, { getupReady })`.
   - `rttsBeginKneelThrow` 무릎 송구 → 정밀 ON 이면 `rttsBeginGetupPreciseAim(base, { getupReady:false })` 로 진입.
   - 병살 피벗(`rttsPivotReceive`, `pivot:true`)·정밀 OFF 는 기존 즉시 송구 그대로.

### 실측 (39차, KBO · SS→1B · 데스크톱 1280×720 / 모바일 390×844)
| 런타임 불투명도 | 받침 | 초록 원판(PERFECT) | GOOD 띠 | OK 띠 | 테두리 링(perf/good/ok) | 조준점 / 흰 테두리 |
|---|---|---|---|---|---|---|
| PERFECT 조준 | 0.08 | 0.27(활성) | 0.16 | 0.16 | 0.92 / 0.86 / 0.90 | 1.00 / 0.95 |
| MISS | 0.06 | 0.16 | 0.16 | 0.16 | 0.86 / 0.86 / 0.78~0.92(빨강) | 1.00 / 0.95 |

| 동작 실측 (KBO quick · SS→1B) | 값 |
|---|---|
| 조준 중 이동 입력(W+D 키 + 조이스틱 0.7/-0.5, 45틱 = 실시간 0.75초 · SS/3B/CF/P/C 5포지션) | 야수 x/z 이동 **0.0000m / 0.0000m** · 최대 스텝 0.0000m · 최대 속도 0m/s · 조준점만 이동 Δax +0.630 Δay −0.556 |
| am.arm 진행 | 20틱마다 [0.127, 0.254, 0.381, 0.508, 0.635, 0.64, 0.64] — 40틱(0.667s) 0.254 · 2.33초에 cap 0.64 정지 (×0.16 슬로우 = 실시간 약 0.38/초) |
| 조준 중 공-오른손 거리 | **0.0000m** (SS·3B·P 0.37m / CF 0.60m 오른손 이동 · 가슴 gather→코킹, `ENG.ball.position === _handW`) |
| 확정 직후(aimArm 0.3175) | `S.throwAnim` 0.3175 즉시 시작(0 리셋 0) · 인필드 windupDur 0.232초 · 14틱 후 릴리스(stage "throw", throwAnim 0.317→1.000 단조) · 팔로우스루 0.30초 · groundScoop 재생 0 · catchHold 0 · 등급 perfect. CF→홈(오버핸드) windupDur 0.314초 · 19틱 후 릴리스 |
| 예약 송구 → 정밀 진입 | 공중볼 `rttsAim true`(base 1 · fromAir true · stage caught · ts 0.16 · 3D 존 true) · 땅볼 `rttsAim true`(base 2 · ground true · stage hold · holdFrom ground) · 기상 종료 `rttsAim true` · 무릎 송구 해금+기상 중 `kneelThrow true`(arm 0) |
| 예약 송구 + 정밀 OFF / 병살 피벗 | aim null · 즉시 송구(stage "windup", pivot phase "throw") 유지 |

### 픽셀 RGB 실측 (39차 `aim38b_*` 스크린샷, 96점 원형 중앙값)
| 지점 | aim38b_perfect_1280.png | aim38b_mobile_390.png |
|---|---|---|
| PERFECT 초록 채움(0.20/0.26R 평균) | (71, 137, 88) | (68, 129, 82) |
| GOOD 노랑 띠(0.50R) | (95, 108, 67) | (119, 94, 72) |
| OK 주황 띠(0.815R) | (94, 98, 66) | (98, 96, 68) |
| 바깥 잔디(1.16R) | (64, 72, 72) | (72, 102, 79) |
| 초록 테두리 링(0.298R) | (28, 128, 63) | (24, 127, 63) |
| 노랑 테두리 링(0.653R) | (226, 187, 27) | (226, 186, 28) |
| 주황 테두리 링(0.94R) | (225, 109, 27) | (231, 111, 26) |
| aim38b_miss_1280.png | — | — |
| MISS 빨강 외곽 링(0.94R) · 빨강 조준점 · 흰 테두리 | (219, 69, 66) · (226, 65, 65) · (233, 232, 233) | — |
| MISS 중앙 초록 채움(비활성 0.20/0.26R) | (73, 84, 76) — 바깥 잔디와 차이 27.5 (뒤 야수·잔디 그대로 비침) | — |

- 채움 3종 최대 채널 99~137 ≤ 145 (38차 0.64~0.82 대비 대폭 투명) · 링 3색 RGB 유클리드 분리 |초록-노랑| 208~209 · |노랑-주황| 78 · |주황-초록| 201 · 38차와 동일한 색상 팔레트.

### 검증 — `python3 /workspace/tmp/task38b/verify38b.py`
- ① 정적: esprima 0 · scope_check 0 · 패치노트 v0.37 최상단(v0.36 latest 해제·v0.36 항목 보존) · `index.html` v0.37 · `ARCHITECTURE.md` 27장 보존 + 28장 추가 · 소스 불변식(38차 구간 색·sRGB·NormalBlending·안내 pill · 39차 불투명도 상수 · 37차 상하 반전·크기·원형 · 36차 수치 · 이동 잠금/aimArm/예약 송구 정밀 분기).
- ② 방향 회귀: 키보드 8 + 조이스틱 4 × 3뷰포트 36건 + 포인터 — 상하 반전 0건.
- ③ 구간 색·투명도: 고교/KBO/MLB × PERFECT/GOOD/OK/MISS 12조합 — 등급·스케일·띠 비율·NormalBlending·받침 0.05~0.08·채움 0.13~0.27·링 0.86~0.92·조준점/흰 테두리 불변·MISS 빨강·숨김·리그 전환 재빌드.
- ④ 크기: SS→1B · 3B→1B · CF→Home × 3뷰포트 9조합 — `Rpx` 37차 값 유지 · 둥근 원 · 잘림 0 · HUD/하단 버튼/pill 겹침 0.
- ⑤ 픽셀 RGB 실측: `aim38b_perfect_1280.png` · `aim38b_miss_1280.png` · `aim38b_mobile_390.png` — 위 표.
- ⑥ 39차 신규 동작: 조준 중 이동 잠금(WASD+조이스틱 60틱 x/z 0.000m·조준점만 이동) × 3포지션(SS/1B/P? → SS·3B·CF) · am.arm 0→0.64 단조 증가·cap · 조준 중 `pose=throw`·공-오른손 거리 ≤ 0.01m · 확정 시 `S.throwAnim === aimArm` 에서 이어 릴리스(stage "throw")·팔로우스루 · 예약 송구 3경로(공중·땅볼·기상 종료) 정밀 진입(`S.rttsAim !== null`) · 정밀 OFF·병살 피벗은 즉시 송구 유지.
- ⑦ 회귀: 36차 튜닝 11개 수치 · 실제 포구 경계 · `rttsAssistTarget() === null` · `PRECISE_THROW_TS 0.16` · 자동 발사 없음 · 수동 확정 · `verify36_adapted38b.py` · `verify17_fly.py` 0 FAIL.
- ⑧ 스크린샷: `/workspace/tmp/task38b/shots/aim38b_perfect_1280.png` · `aim38b_miss_1280.png` · `aim38b_mobile_390.png` (+ 조준 준비 동작 `arm39_060/100/commit09/release.png`).

## 29. 40차 — 타격 밸런스 개편(치기 쉽게·빗맞으면 땅볼/플라잉 아웃·2루타↑) + 지면 마찰력 25% 완화 + 고교 투구 무브먼트 스텟 완화 (v0.38)

> 작업 전 백업: git 태그 `v0.37-stable`(595a066) 그대로 보존 · 작업 후 `/workspace/backups/baseball-3d_40th_stable`. 수정 범위: `engine/gameplay-sim.js`(`swingWindows`·`judgeUserSwing` outDist/forceFoul·`makeBattedBall`·`releaseAiPitch` leagueMovMul) · `engine/fielding-play.js`(`GROUND_DIRT`/`GROUND_GRASS`) · `engine/rtts-defense.js`(`releaseRttsPitch` leagueMovMul) · `ui/career-core.js`(`CAREER_LEAGUES.hs.mov` · `leagueMovMul()`) · `engine/test-hooks.js`(`leagueMuls.mov`) · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 사용자 요청 (2026-12-30)
- 15:05 `"좀 치기 쉽게 해주는 대신에 좀 타이밍 잘 못맞추면 땅볼아웃 되거나 플라잉 아웃 되게 해주는 대신에 2루타좀 잘 나오게 해줘"`.
- 15:14 `"공 마찰력좀 줄이고 그 고교때는 공 휘는것좀 줄여"`.
- 15:14 (정정) `"그 스텟 자체를 줄여"` — `ax`/`ay` 에 억지 하드코딩 배율을 곱하지 말고 고교 투수들의 실제 변화구 스텟(`brk`/`mov`/구위) 자체를 낮춰 `ax`/`ay` 가 그 스텟을 반영하게.

### 변경 내용
1. **치기 쉽게 — 스윙 창 확대 (`gameplay-sim.js` `swingWindows`·`judgeUserSwing`)** — 존 안 `wContact 0.175→0.215` · 존 밖 보더라인 `0.125→0.155` · `wPerf 0.045→0.048` · `wGreat 0.075→0.082` · `wGood 0.115→0.128` (게스 적중 보너스 `+0.025/+0.012` 그대로). 존 밖 보더라인 허용 거리 `outDist 0.08→0.10` (그보다 먼 볼은 여전히 헛스윙). 약타구 파울 `forceFoul` 확률 `0.42→0.24` (q<0.4 · `_conShift` 보정 그대로).
2. **EARLY/LATE 약타구 → 확실한 땅볼 아웃 / 뜬공 아웃 (`gameplay-sim.js` `makeBattedBall`, non-AI `q<0.52` 비배럴)** — `Math.random()<0.55` 땅볼(`launch -10°~+5°` · `exit raw 21~27 m/s` = 실제 32~42 m/s · 방향 `±3°~±22°`, 내야수 처리권) / `45%` 뜬공(`launch +36°~+58°` · `exit raw 27~31 m/s` = 실제 42~48 m/s · 방향 `±1°~±25°`). 두 갈래 모두 전용 `gapSpray` 로 외야 정면·홈런이 되지 않게 고정.
3. **2루타↑ — GREAT/PERFECT 갭 라인드라이브 (`makeBattedBall` barrel, non-AI)** — 배럴 정타의 `24%` 확률로 `gapSpray = ±(8°~18°)` · `exit raw 32~36 m/s`(= 실제 49.3~55.4 m/s · 표시 약 142~160 km/h) · `launch 11°~17°`. 나머지 76% 는 기존 배럴 분포(높은 발사각·최고 구속 포함) 그대로 → 홈런은 그대로/소폭 이하.
   - 실전 엔진 스윕 실측으로 보정: CF 0° · 코너 외야수 ±26.6° 라서 **진짜 갭은 ±8~±18°** (brief 예시 ±16~30° 는 코너 외야수 정면이 되어 뜬공), 그리고 `raw exit 34.5~40.5` 는 삼각대상 56~62 m/s 구간으로 투수진이 잡거나 홈런이 급증 → **`32~36` 이 2루타 62% · 홈런 0% 구간**(스윕 160타구). `launch 11~17°` 도 실측(62% 2루타).
4. **지면 마찰력 25% 추가 완화 (`fielding-play.js`)** — `GROUND_DIRT {bounce:0.80, roll:0.49} → {0.85, 0.59}` · `GROUND_GRASS {0.76, 0.45} → {0.82, 0.55}`. 구름 감속 계수 `−ln(roll)` 0.713→0.528/s · 0.799→0.598/s(−25%), 바운드 감속 −20%/−24% → −15%/−18%(−25%). `stepGroundBall` 한 곳만 바꿔 실제 `updatePlay` 와 `computeGroundChaser`·`predictGroundThrough`·`rtts-chance-highlight` 예측이 모두 같은 함수를 쓴다. 담장 충돌·파울 정지 판정·송구 바운드(0.90 고정)는 그대로.
5. **고교(`hs`) 투구 무브먼트 스텟 완화 (`ui/career-core.js` · `gameplay-sim.js` `releaseAiPitch` · `rtts-defense.js` `releaseRttsPitch`)** — `CAREER_LEAGUES.hs` 에 **변화구 무브먼트 스텟 `mov: 0.50`** 신설(기존 제구/변화구 배율 `brk: 0.82` 는 `_ctlK` 제구·코스에 그대로 유지) + `leagueMovMul()` (`L.mov != null ? L.mov : L.brk`, 바로 한 판은 1). AI 투구의 `brk` 무브먼트 계수만 `_lb → _lm` 으로 교체 — 별도 하드코딩 배율 없이 스텟이 `ax`/`ay` 에 직접 반영된다.
   - `hs`: `0.50 / 0.82 = 0.6098배` (목표 0.55~0.65배) · `kbo`: `mov` 없음 → `brk 1.00` · `mlb`: `brk 1.14` · `quick`: `1.00` → **KBO·MLB·바로 한 판은 이전과 100% 동일**. 유저 투구(`releaseUserPitch`·`pitchPreviewParams`)는 원래 리그 배율이 아니라 자기 `careerStatMul("brk")` 만 쓰므로 어느 리그든 불변 → 미리보기·ABS 통과점 오차 0.00cm 유지.
6. **AI 타격 불변** — `makeBattedBall` 의 새 분기는 모두 `!_ai` (`type === "ai"` 는 기존 분기·기존 난수 소비 순서 그대로, 시드 대조 완전 일치).

### 실측 — 4800타구 전(v0.37) vs 후(v0.38) 실제 시뮬 소크 (`verify40.py`, 시드 2종 × 2400 · 실제 `judgeUserSwing → makeBattedBall → startBattedBall → tick` 경로)
입력: 타이밍 오차 `|tErr| ~ U(0, 0.25)` 부호 50% · 위치 80% 존 안 / 10% 보더라인(0.005~0.12 밖) / 10% 유인구(0.125~0.26 밖) · 게스 없음 · 출력은 공식 카운터(`S.st`).

| 등급 | n(전→후) | 헛스윙%(MISS) | 추격헛스윙% | 파울% | 땅볼아웃% | 플라이아웃% | 1루타% | **2루타%** | **홈런%** |
|---|---|---|---|---|---|---|---|---|---|
| PERFECT | 837→895 | 0.0→0.0 | 13.1→11.7 | 6.0→7.7 | 0.0→0.0 | 55.4→44.2 | 13.6→10.6 | **1.2→16.4** | 10.6→9.3 |
| GREAT | 571→646 | 0.0→0.0 | 11.7→9.6 | 5.4→7.4 | 0.0→0.0 | 50.8→38.7 | 30.1→24.6 | **1.8→19.7** | 0.2→0.0 |
| GOOD | 772→863 | 0.0→0.0 | 11.9→10.3 | 6.2→8.3 | 8.0→6.1 | 22.4→19.6 | 46.1→42.9 | 5.3→12.7 | 0.0→0.0 |
| EARLY | 475→735 | 0.0→0.0 | 3.2→3.8 | 41.5→25.0 | **16.0→35.4** | **2.9→32.2** | 36.4→3.4 | 0.0→0.1 | 0.0→0.0 |
| LATE | 465→728 | 0.0→0.0 | 2.6→5.4 | 37.2→22.9 | **16.1→38.0** | **3.2→31.5** | 40.9→2.2 | 0.0→0.0 | 0.0→0.0 |
| MISS | 1348→601 | 100→100 | — | — | — | — | — | — | — |
| **전체** | 4800→4800 | **28.1→12.5** | 6.2→6.7 | 10.4→11.2 | 4.4→12.3 | 19.9→26.7 | 20.9→13.9 | **1.3→8.0 (6.2배)** | **1.9→1.7** |

- EARLY/LATE **인플레이 타구 중 아웃(땅볼+플라이) 비중: EARLY 34.2%→95.0% · LATE 32.1%→96.9%**. (1루타 36.4/40.9% → 3.4/2.2%).
- 전체 헛스윙(MISS+추격헛스윙) 34.3%→19.2% — 확실히 치기 쉬워짐.
- 2루타 1.3%→8.0%(6.2배) · 홈런 1.9%→1.7%(소폭↓) · PERFECT/GREAT 홈런 급증 0.
- 청크 시드 고정(결정론 · 시드 400401·777777 × 2400 = 4800타구, 전/후 같은 입력)으로 재실행 시 동일 표 재현.

### 실측 — 지면 마찰력 (`stepGroundBall`, 같은 초기조건 전/후)

| 조건 (v0=20 m/s, y=0.14 · 12초/0.25m·s⁻¹ 미만 정지) | v0.37 굴림 거리 | v0.38 굴림 거리 | 변화 |
|---|---|---|---|
| 내야 흙 · 무스핀 | 26.80m | 35.29m | +31.7% |
| 내야 흙 · 탑스핀(-800) | 28.80m | 38.70m | +34.4% |
| 내야 흙 · 백스핀(+800) | 24.94m | 32.20m | +29.1% |
| 외야 잔디 · 무스핀 | 24.90m | 33.20m | +33.3% |
| 외야 잔디 · 탑스핀(-800) | 26.77m | 36.42m | +36.1% |
| 외야 잔디 · 백스핀(+800) | 23.16m | 30.28m | +30.8% |
| 흙 · v0=12 | 16.57m | 22.33m | +34.7% |
| 잔디 · v0=12 | 14.81m | 19.75m | +33.4% |
| 바운드 1스텝 수평 잔존비 | 흙 0.800 · 잔디 0.760 | 흙 0.850 · 잔디 0.820 | 감속 −25% |

### 실측 — 고교(`hs`) vs KBO/MLB/바로 한 판 AI 투구 무브먼트 (`releaseAiPitch`, 시드 12개 × 4리그)

| 리그 | `leagueBrkMul()`(제구) | `leagueMovMul()`(무브먼트) | ax·ay 전/후 | 시드 12/12 완전 동일? |
|---|---|---|---|---|
| quick(바로 한 판) | 1.00 | 1.00 | 100% 동일 | 12/12 ✓ |
| **hs(고교)** | 0.82 (그대로) | **0.50 (신설)** | **×0.6098** (예: fork ax 0.523→0.319 · ay −12.904→−7.868) | 0/12 (의도된 변화) |
| kbo(KBO) | 1.00 | 1.00 | 100% 동일 | 12/12 ✓ |
| mlb(MLB) | 1.14 | 1.14 | 100% 동일 | 12/12 ✓ |

- 미리보기 vs 실제 릴리스(굿): quick·hs·kbo 모두 `pitchPreviewParams().ax/ay` = 실제 `S.pitchInfo.ax/ay` (차이 0.000000) · ABS 통과점 = 조준점 오차 **0.00cm** (v0.37 과 동일).

### 검증 — `python3 /workspace/tmp/task40/verify40.py`
- ① 정적: esprima 0 · scope_check 0 · 패치노트 v0.38 최상단(v0.37 latest 해제 · v0.37 항목 보존) · `index.html` v0.38 · `ARCHITECTURE.md` 28장 보존 + 29장 추가 · 소스 불변식(39차·38차·37차·36차·폼 마크 3·투수 폼 704b38e·PRECISE_THROW_TS 0.16·rttsAssistTarget null·`makeBattedBall` AI 분기 불변).
- ② 4800타구 전/후 소크 표(위) + EARLY/LATE 인플레이 아웃 비중 · 2루타 배수 · 홈런 비증가 판정.
- ③ AI 타격 불변: 시드 고정 `makeBattedBall({type:"ai"})` 200샘플 × (q 0.3/0.6/0.92, inZone) 전/후 파라미터(exit·launch·spray·barrel·foulContact) 완전 일치.
- ④ 마찰: `stepGroundBall` 굴림 거리 전/후 · 바운드 잔존비(위 표).
- ⑤ 고교 무브먼트: 리그별 `leagueMovMul`·`releaseAiPitch` ax·ay·px·py (위 표) · 미리보기/ABS 오차 0.00cm.
- ⑥ 라이브: 3곳 HTTP 200 · SHA-256 일치.

### 스크린샷·산출물
- `/workspace/tmp/task40/verify40.py` · `verify40.result.json` · `phys40.json` · `before_2400.json`/`before_s2_2400.json` · `after_try3_2400.json`/`after_s2_2400.json`.

## 30. 41차 — KBO 상대 투수·타자 스텟 체감 폭 확대 + 타자 contact 부호 버그 수정 + 시뮬 타석 현실 타율 (v0.39)

### 배경 (사용자 2026-12-30 15:16~16:06)
- `"스텟에 따른 성능 변화 존재하지?"` → `"반영 잘 된다고 생각해?"` → 상대 KBO 투수/타자 스텟 배율이 너무 좁다(`ctl 0.90~1.10`, `brk 0.88~1.12`, `con 0.90~1.06`, `pow −0.03~+0.05`)고 답한 뒤 확대 제안 → `"ㅇㅇ"` 승인.
- 16:06 추가 기준: `"실제 타율 나올 정도는 되야해"` — S급 스타 타자 `.300~.345` · 평균(65) `.255~.280` · 하위(45~52) `.200~.240` (`.400+` 급등·`.150` 미만 사망 금지).

### 변경 1 — 상대 투수 스텟 체감 폭 확대 (`engine/career-sim.js` 224~240행, 커리어 KBO 전용)
| 함수 | 40차(v0.38) | **41차(v0.39)** |
|---|---|---|
| `careerStarPitchKmh(p)` (pk 없는 투수) | `clamp((vel−65)×0.26, −4, +9)` | **`clamp((vel−65)×0.42, −8, +14)` km/h** |
| `careerStarPitchScalars(p).ctl` (제구) | `clamp(1+(ctl−65)×0.0022, 0.90, 1.10)` | **`clamp(1+(ctl−65)×0.0055, 0.78, 1.24)`** |
| `careerStarPitchScalars(p).brk` (구위) | `clamp(1+(brk−65)×0.0025, 0.88, 1.12)` | **`clamp(1+(brk−65)×0.0065, 0.72, 1.28)`** |

- 호출부는 그대로: `releaseAiPitch` / `releaseRttsPitch` 의 `_ctlK = leagueBrkMul × _ps.ctl`(inZoneProb·scatter 1/ctlK) 및 `brk = rand × stam × leagueMovMul × _ps.brk`(ax·ay). `careerStarPitchKmh` 는 기존처럼 **`_hasPk ? 0 : …`** — KBO 구종별 실측 구속(pk)이 있는 로스터 투수(곽빈 151.4 · 양현종 137.3 등)는 pk 구속을 그대로 쓰고 제구·구위 스텟만 적용, pk 없는 불펜 추가 투수만 구속 보정을 받는다. 유저 본인 투구(`releaseUserPitch`)는 `careerStar*` 를 호출하지 않는다(불변).

### 변경 2 — 상대 타자 스텟 체감 폭 확대 + **contact 부호 버그 수정** (`engine/career-sim.js` `careerStarBatScalars`)
- 기존(6차 도입 이후): `contact: clamp(1 − clamp((con−65)×0.0010 + (eye−65)×0.0004, −0.05, 0.10), 0.90, 1.06)`.
  - 호출처 `decideAiBatter`(gameplay-sim.js) `if (_sb) contactProb *= _sb.contact;` — `contactProb` 는 AI 타자의 **컨택 확률**(클수록 컨택↑·헛스윙↓, `Math.random() > contactProb` 이면 `contact:false`=헛스윙). 따라서 `1 − …` 는 con·eye 높은 타자일수록 배율이 1보다 작아지는 **역방향 부호 버그**였음(구자욱 0.969 · 하위 1.017). 같은 함수 `pow`(`q += _sb.pow`)와 `careerStarBatRoll`(낮은 r = 좋은 결과)은 방향 정상.
- **수정(41차)**:
  - `contact: clamp(1 + clamp((con−65)×0.0030 + (eye−65)×0.0012, −0.14, 0.22), 0.86, 1.22)` (부호 `1 +` · 폭 확대)
  - `pow: clamp((pow−65)×0.0032, −0.09, +0.14)` (기존 −0.03~+0.05)
- 호출처는 `decideAiBatter` 1줄뿐(AI 타자) — 유저 본인 스윙(`judgeUserSwing`) 경로 0 · `careerStarBatScalars` 는 `S.careerOn && league==='kbo'` 게이트로만 호출.

### 변경 3 — KBO 시뮬 타석 현실 타율 (`careerStarBatRoll` 재매핑 · `rttsSimOnePA` 하이라이트 스킵/자동 시뮬 PA)
- 기존: `f = clamp(1 − (con−65)×0.0011 − (pow−65)×0.0007 − (eye−65)×0.0004, 0.86, 1.10); return clamp(r×f, …)` → 평균 타율 ~.339, S급 ~.355, 하위 ~.326 (높고 좁음).
- 41차: con·eye·pow 로 목표 확률을 직접 정해 `rttsSimOnePA` 구간 경계 `[볼넷 .085 | 1루타 .285 | 2루타 .345 | 3루타 .355 | 홈런 .395 | 땅볼 .635 | 뜬공 .805 | 삼진 1.0]` 에 누적 경계를 **조각별 선형 대응**:
  - 목표 타율 `clamp(0.267 + (con−65)×0.0020 + (eye−65)×0.0008 + (pow−65)×0.0004, 0.200, 0.345)`
  - 볼넷 `clamp(0.080 + (eye−65)×0.0018, 0.050, 0.130)` · 삼진 `clamp(0.205 − (con−65)×0.0022 − (eye−65)×0.0008, 0.100, 0.300)`
  - 홈런 `clamp(0.026 + (pow−65)×0.0014, 0.008, 0.060)` · 2루타 `clamp(0.050 + (pow−60)×0.0007, 0.025, 0.085)` · 3루타 `0.004` · 1루타 `= 타율×(1−볼넷) − 홈런 − 2루타 − 3루타`
  - 땅볼:뜬공 = 기존 구간 비율 0.24:0.17 유지. 난수 소비 1개 그대로 · `careerIsUserBatter(bat)` 제외 · KBO 커리어만.
- **실측 (10,000 PA/클래스, `verify41.py`)**:

| 클래스 | 타율 (v0.38 → **v0.39**) | 목표 밴드 | 장타율 | 볼넷% | 삼진% | 홈런% |
|---|---|---|---|---|---|---|
| 구자욱 con89·eye83·pow76 | .355 → **.334** | .300~.345 ✓ | .552 | 11.24 | 13.78 | 4.14 |
| 김도영 con78·eye82·pow96 | .355 → **.319** | .300~.345 ✓ | .615 | 11.06 | 16.28 | 6.00 |
| 오스틴 con82·eye80·pow93 | .356 → **.324** | .300~.345 ✓ | .617 | 10.70 | 15.56 | 6.00 |
| 평균 (65·65·65) | .339 → **.267** | .255~.280 ✓ | .419 | 8.00 | 20.50 | 2.60 |
| 하위 (48·48·48) | .326 → **.213** | .200~.240 ✓ | .290 | 5.00 | 25.60 | 0.80 |

- 타율 격차(S급 최고 − 하위) .031 → **.121 (4.0배)** · 방향 단조(S급 > 평균 > 하위) · 삼진·볼넷·홈런 모두 스텟 순서대로.

### 실측 — 상대 투수 (`releaseAiPitch` 400구/클래스, pk 없는 합성 투수 · 시드 고정)

| 클래스 | 포심 km/h (before → after) | 존 안% (before → after) | pxσ / pyσ | 슬라이더 \|ay\| | 낙차 cm (136km/h 환산 · before→after) |
|---|---|---|---|---|---|
| S급 (90·90·90) | 157.57 → **161.57** | 57.8 → **61.3** | 0.2157 / 0.3139 | 4.889 | 48.51 → **53.07** |
| 평균 (65·65·65) | 151.02 → 151.02 | 58.0 → 58.0 | 0.2208 / 0.3240 | 4.224 | 45.85 |
| 하위 (48·48·48) | 146.94 → **143.82** | 57.0 → **54.5** | 0.2210 / 0.3280 | 3.739 | 43.69 → **40.58** |
| 상한 (vel95→**99**·ctl99·brk99) | 163.54 | 67.0 | 0.2021 / 0.3163 | 5.110 | 55.46 |
| 하한 (vel45·ctl30·brk30) | 143.03 | 45.3 | 0.2245 / 0.3498 | 3.235 | 35.11 |

- 구속 차 S급−하위 **10.63 → 17.75 km/h** · 제구 존 안 차 **0.8%p → 6.8%p** · 슬라이더 낙차 차 **−4.82 → +12.49cm**(136km/h 동일 구속 환산 — 실측 낙차는 구속 차로 상쇄되므로 동일 구속 환산으로 비교).
- 실제 KBO 로스터(pk 구속 유지 · 제구·구위만 스텟): 곽빈(ctl78·brk90) 포심 151.4km/h 존안 62.3% · 슬라이더 141.8km/h 낙차 48.88cm(136환산 53.15) vs 양현종(ctl62·brk52) 137.3km/h 58.0% · 130.2km/h 45.13cm(41.35) · 최민석 140.6km/h 57.3% · 134.5km/h 45.66cm(44.67) · 신민혁 135.4 55.3% · 129.5 42.31(38.37).
- 스텟 배율: S(90) kmh +10.50 · ctl 1.1375 · brk 1.1625 / low(48) −7.14 · 0.9065 · 0.8895 / max(99) ctl 1.1870 · brk 1.2210 / min(30) ctl 0.8075 · brk 0.7725.

### 실측 — AI 타석 소크 (PA 2,800/클래스: 실제 타구 비행 600 + 결정 표본 2,200 · `decideAiBatter → makeBattedBall → startBattedBall → tick` · 시드 고정)

라이브 AI 타석 경로의 **절대 안타율은 이 엔진의 타격/수비 밸런스(40차 "치기 쉽게" 이후)가 결정**하므로(~.48~.53), 스텟 반영은 상대 격차로 검증한다(절대 타율 밴드는 위 `careerStarBatRoll` 시뮬 타석이 담당).

| 클래스 | 헛스윙%/스윙 (before → after) | 삼진% (before → after) | 타구 질 q | 출구속도 raw | 배럴% | 장타% | 홈런% |
|---|---|---|---|---|---|---|---|
| 구자욱 | 28.6 → **20.5** | 12.8 → **9.6** | 0.676 | 52.83 | 5.5 | 14.2 | 1.8 |
| 김도영 | 27.7 → **22.7** | 13.1 → **11.0** | 0.744 | 52.95 | 16.0 | 12.8 | 1.8 |
| 오스틴 | 29.3 → **21.7** | 12.5 → **9.7** | 0.734 | 53.20 | 11.8 | 13.3 | 2.7 |
| 평균 65 | 26.1 → 26.1 | 11.4 → 11.4 | 0.639 | 52.45 | 0.8 | 12.7 | 0.8 |
| 하위 48 | 25.2 → **32.0** | 11.6 → **15.4** | 0.597 | 51.81 | 0.0 | 10.7 | 0.2 |

- before 는 역방향 contact 로 S급이 평균보다 헛스윙이 많았음(구자욱 28.6% > 평균 26.1%) → after 정상(구자욱 20.5% · 김도영 22.7% < 평균 26.1% < 하위 32.0%).
- `careerStarBatScalars` 실측: 구자욱 contact 1.0936 · 김도영 1.0594 · 평균 1.0000 · 하위 0.9286 · pow 김도영 +0.0992 · 오스틴 +0.0896 · 하위 −0.0544.

### 불변식
- `quick`/`hs`/`mlb`: `starPitchKmh → 0`, `starPitchScalars → null`, `decideAiBatter` 의 `_sb` 게이트 밖 → **AI 투구 12/12 시드(kmh·ax·ay·px·py) 완전 동일** · MLB AI 타자 400표본 완전 동일.
- 유저 본인 투구(`releaseUserPitch` · 커리어 KBO P): **6/6 시드 kmh·ax·ay·px·py 완전 동일**.
- KBO AI 투구만 의도대로 12/12 시드 변경.
- 40차(타격 밸런스·지면 마찰 0.85/0.59·0.82/0.55·고교 mov 0.50)·39차(존 투명도·조준 잠금·×0.16 슬로우·예약 송구)·38차(색 4종·sRGB·NormalBlending)·37차(상하 반전·크기·원형)·36차(RTTS_DEF_TUNE 11수치·PRECISE_THROW_TS 0.16)·rttsAssistTarget null·타자 폼 마크 3·투수 폼 704b38e·시그니처 폼 6+5종·스파크 0개 전부 보존.

### 검증 · 산출물
- `python3 /workspace/tmp/task41/verify41.py [--live]` → `verify41.result.json` · before 스냅샷 `/workspace/tmp/task41/before`(v0.38 b54bff6).
- 회귀: verify40(적응형) · verify38b(적응형) · verify17_fly 0 FAIL.
- 백업 `/workspace/backups/baseball-3d_41st_stable` · 태그 `v0.39-stable`(v0.38-stable 보존) · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 SHA-256 일치.

## 31. 42차 — 커리어 멀티 슬롯: 동시 최대 5개 저장·전환·생성·삭제·자동 마이그레이션 (v0.40)

사용자 요청(2026-12-30 20:02): `"커리어 동시에 여러게 할 수 있게 해줘"`. 기존 단일 키(`baseball3d_v26_career`) 하나에 덮어쓰던 커리어 세이브를 **슬롯 1~5** 로 분리해, 투수/타자·고교/KBO 커리어를 동시에 키울 수 있게 했다. **게임플레이 로직·수치 0-diff**(`engine/gameplay-sim.js`·`fielding-play.js`·`rtts-defense.js`·`career-sim.js`·`poses-anim.js`·`scene-sync.js` 등 v0.39-stable 대비 변경 0).

### 저장 계층 (`ui/career-core.js`)
- 상수: `CAREER_MAX_SLOTS = 5` · `CAREER_META_KEY = "baseball3d_v26_career_meta"` · `CAREER_SLOT_PREFIX = "baseball3d_v26_career_slot_"` · 레거시 `CAREER_KEY = "baseball3d_v26_career"` 는 그대로 보존.
- 메타: `{ version: 1, activeId, updatedAt, slots: [{ id, updatedAt, summary }] }` (`summary` = 이름·포지션·리그·구단·연차·경기·OVR·등급 등).
- 슬롯 본문: `baseball3d_v26_career_slot_{1..5}` — 기존 career JSON 객체 그대로 + `slotId`, `updatedAt`.
- **레거시 자동 마이그레이션**: 메타 키가 없을 때(`metaRaw == null`) 딱 1회 `CAREER_KEY` → `careerSanitize` → `slot_1` 복사 + 메타 `{ version:1, activeId:1 }` 생성. **원본 레거시 키는 삭제하지 않고 보존**. 메타가 이미 있으면 레거시 키로 되돌아가지 않으므로 삭제한 슬롯이 되살아나지 않는다.
- `loadCareer()`: 메타가 있으면 `activeId` 슬롯을 읽고, 없거나 본문이 사라졌으면 남은 슬롯 중 최신 `updatedAt` 슬롯을 활성화.
- `saveCareer()`: 현재 `careerActiveSlot` 에 저장(+`slotId`·`updatedAt`·메타 갱신). `career` 가 `null` 이면 **해당 슬롯만** 제거.
- `careerListSlots()`: 1~5번 상태(빈 슬롯 포함 · `id, empty, active, updatedAt, name, pos, posName, league, leagueName, leagueShort, club, clubName, clubShort, year, games, seasonLen, ovr, grade, stage`).
- `careerSelectSlot(id)`: 전환 전 현재 슬롯 저장 → 대상 슬롯을 `localStorage` 에서 **새 `JSON.parse` 객체**로 로드해 교체(참조 공유 0) → `careerResetRuntimeForSlot(c)`.
- `careerResetRuntimeForSlot(c)`: 결과 카드/선수단·시뮬·커뮤/메시지 모달/liveSim 종료 · `careerXpLog`·`careerTrainLast`·`careerPitchUnlockLast` 초기화 · `careerResult = pending || null` · `S.career`, `S.careerOn=false` · `RTTS_POS` · `careerApplyTeamsForMatch()`(타이틀 기본 팀·구장) · `refreshTitleUI/renderCareerStatus/updateCareerHUD/syncSettingsUI/renderCareerHub/renderCareerSlotsModal` 재동기화.
- `careerCreateInSlot(id, name, pos, club)`: 새 커리어를 지정 슬롯에 저장·활성화(테스트/내부용).
- `careerNewInSlot(id)`: **빈 슬롯만** 대상(`careerSlotBodyRaw(id)` 가 있으면 `{ ok:false, occupied:true }` — 찬 슬롯 덮어쓰기 금지) → 생성 모달(`setup`)로 이동(`careerNewSlotTarget`). 생성 완료(`#setup-start-btn`) 시 그 슬롯에 저장·활성화 후 허브 입장. 5/5 가득이면 생성 모달을 열지 않고 슬롯 관리 모달 안내(`openCareerSlotsModal("full")`).
- `careerStartNewFlow()`: 빈 슬롯이 있으면 첫 빈 슬롯으로 `careerNewInSlot`, 5/5 면 `{ ok:false, full:true }`.
- `careerDeleteSlot(id)`: 그 슬롯만 삭제. 활성 슬롯이면 남은 슬롯 중 최신 `updatedAt` 자동 활성화, 남은 게 없으면 `career = null`·활성 `null`·빈 상태 복귀(허브 열려 있으면 닫음).
- `careerFirstEmptySlot()` · `careerSlotFilledCount()` · `careerSlotSummary(c)` · `careerSlotBodyRaw(id)`.
- 테스트 훅: `window.__BB.slots = { max, keys, list, active, meta, summary, select, create, newInSlot, startNew, del, firstEmpty, filled, resetRuntime, modalOpen, openModal, closeModal, renderModal }`.

### UI (`index.html`, `ui/title-ui.js`, `ui/career-hub.js`, `assets/styles.css`, `engine/quality-boot.js`)
- **타이틀**: 메인 버튼(`#t-career-btn`)은 그대로 `커리어 이어하기/커리어 시작`. 바로 아래 컴팩트 **`#t-slots-btn` — 💾 슬롯 관리 (N/5)** (N = 찬 슬롯 수 · `#t-slots-count`), 작은 줄에 현재 슬롯 요약(`#t-slots-sub`).
- **슬롯 관리 모달** `#career-slots-modal` (`#app` 직속 · z-index 96 — 타이틀·허브 공용): `#sl-list` 에 5개 슬롯 카드.
  - 찬 슬롯: `슬롯 N` + `활성` 배지 · 구단 컬러칩·구단명 · 리그·연차(`stage`) · 이름 · `SS 유격수` · `OVR n (등급)` · `경기/시즌경기` · 저장 시각 + `[이어하기]`(활성 슬롯은 `[현재 슬롯]`) + `[삭제]`.
  - 삭제는 **2단계 인라인 확인**: 첫 클릭 → `[정말 삭제?]` + `[취소]`, 확정 클릭 시에만 `careerDeleteSlot`.
  - 빈 슬롯: `슬롯 N · 비어 있음` + `[＋ 새 커리어 시작]` → `careerNewInSlot(N)`.
  - 하단 `[＋ 새 커리어]`(`#sl-new-btn`): 빈 슬롯 있으면 그 슬롯 생성 모달로, 5/5 면 비활성 + 경고 문구(`#sl-note.warn`).
- **허브**: 헤더 `.hub-actions` 에 작은 **`#hub-slots-btn` 💾 슬롯** 버튼 1개(4탭·홈 레이아웃 변경 0) → 같은 모달. 허브에서 전환하면 새 슬롯 허브로, 빈 슬롯 새 커리어는 허브 닫고 생성 모달로.
- **생성 모달**: `#setup-slot-note` 에 `💾 슬롯 N에 새 커리어를 만듭니다 — 다른 슬롯은 그대로 유지됩니다.` 표시. 빈 슬롯 새 커리어는 기본값(박선우 · SS)으로 시작.
- **설정 초기화**(`#set-reset-btn` → `#set-reset-confirm` → `#set-reset-yes`): 전체 삭제 대신 **현재 활성 슬롯만** `careerDeleteSlot(careerActiveSlot)` — 확인 문구(`#set-reset-text`)에 `현재 슬롯 N (포지션 이름 · 구단)` 표시.
- ESC: `careerSlotsModalOpen()` 이면 슬롯 모달부터 닫음(`quality-boot.js` 키다운).
- CSS: `.ts-slot-btn` · `.slots-modal/.sl-card/.sl-slot/.sl-btn/.sl-new-btn/.sl-note` · `.hub-slots-btn` · `.tp-slot-note` + `max-width:600px`·`min-width:900px`·`max-height:480px` 반응형.

### 불변식 / 건드리지 않은 것
- 게임플레이 로직·수치 0-diff: 41차(스텟 배율·contact `1 +`·`careerStarBatRoll` 밴드)·40차(타격 밸런스·마찰 0.85/0.59·0.82/0.55·고교 mov 0.50)·39차(존 투명도·조준 잠금·×0.16 슬로우·예약 송구)·36차(`RTTS_DEF_TUNE`·`PRECISE_THROW_TS 0.16`)·rttsAssistTarget null·시그니처 폼 6+5종 그대로.
- `CAREER_KEY` 삭제 호출 0 — 레거시 세이브는 언제나 원본 그대로 남는다.
- 슬롯 간 참조 공유 0 — 전환 시 항상 `JSON.parse` 새 객체, 런타임 상태 전부 리셋.

### 검증 · 산출물 (`tmp/task42/verify42.py`)
- 정적: esprima 0 · `scope_check.py` unresolved 0 · 패치노트 v0.40(latest 1개·v0.39 해제) · index.html `v0.40`·`v0.1 → v0.40` · ARCHITECTURE 31장 · 게임플레이 12파일 v0.39-stable 0-diff.
- ① 레거시 자동 마이그레이션: `CAREER_KEY` 단일 세이브(49개 필드) → `slot_1` 복사 · 레거시 원본 문자열 그대로 · 전 필드 100% 일치 · 마지막 슬롯 삭제 후 새로고침에도 레거시 재마이그레이션 0.
- ② 슬롯 1(SS 박도윤·두산·KBO 12/144경기) · 2(P 강민재·KIA·arsenal 3종·pitchForm submarine) · 3(CF 최준혁·고교 1/3경기) 동시 생성·전환·`page.reload()` 영속성.
- ③ 오염 0: 슬롯 2·3 의 `batForm/pitchForm/trainPts/arsenal/club/games/stats/messages/community/xp/season` 변조 후 슬롯 1 스냅샷·본문(updatedAt 제외) 바이트 불변 · 이전 객체 참조 영향 0 · 변조값 개별 보존.
- ④ 빈 슬롯 4 `[＋ 새 커리어 시작]` → 생성 모달(슬롯 4 안내·기본값 박선우/SS) → `새투수 P` 생성 → 슬롯 4 저장·허브 진입·기존 슬롯 1~3 바이트 불변 · 허브 `[💾 슬롯]` 모달 · `[＋ 새 커리어]` 첫 빈 슬롯 5 이동·취소 시 미생성.
- ⑤ 5/5 가득: `[＋ 새 커리어]` 비활성 + 경고 · `careerStartNewFlow → { ok:false, full:true }` · 찬 슬롯 `occupied` 차단·바이트 불변 · 슬롯 6 키 0.
- ⑥ 삭제: 비활성 슬롯 2 — 1차 클릭 `정말 삭제?`+`취소` → 취소 시 유지 → 확정 시 `slot_2` 제거·활성 1 유지 · 활성 슬롯 4 삭제 → 남은 슬롯 중 최신 `updatedAt` 자동 활성 · 마지막까지 삭제 → `career=null`·빈 상태·새로고침 유지.
- ⑦ 설정 초기화: 확인 문구에 `현재 슬롯 1 (RF 유지선수 · 경기고)` · 취소 유지 · 확정 시 활성 슬롯만 삭제·다른 슬롯 자동 활성·레거시 키 미생성.
- ⑧ 스크린샷 3장: `tmp/task42/shots/slots_title_1280.png` · `slots_modal_1280.png` · `slots_modal_390.png` (390px: 카드 370×629 뷰포트 안 · 가로 넘침 0 · 버튼 최소 34px · 이름 14px).
- ⑨ pageerrors 0 · consoleErrors 0 (전 컨텍스트) · 회귀 verify41(적응형) + verify17_fly 0 FAIL.
- 커밋 `v0.40-stable` 태그 · 백업 `/workspace/backups/baseball-3d_42nd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) SHA-256 일치.

## 32. 43차 — 정밀 송구 연타 방지 · 투수(P) 수비 찬스 축소 · 포수 사인 타격 허용 (v0.41)

사용자 요청(2026-12-30 20:29): `"그냥 연타 두번해서 송구 잘 되는 버그있음"` · `"투수 플레이 할때 투수가 수비 참여하게 계속 시킨대 그러니까 이상한 공 하지 말고 투수가 수비 참여 잘 안나어게 해줘"` · `"포수 사인에 던졌을때도 쳐지게 해줘"`. 세 항목 정밀·최소 변경. 42차 멀티 슬롯 저장 계층·41차 KBO 스텟 배율·40차 타격/마찰·36차 수비 난이도 나머지 값 전부 보존.

### 1) 정밀 송구 연타(더블탭) 차단 + 시작 조준점 바깥 가장자리 (`engine/rtts-defense.js`, `engine/quality-boot.js`, `engine/test-hooks.js`)
- 원인: `rttsThrowInput`(1066행 부근)·`rttsKeydown`(Space/Enter)·`quality-boot.js` canvas pointerdown 이 `S.rttsAim` 진입 직후 쿨타임 없이 `rttsAimCommit()`을 호출 → 0.05초 더블탭에도 바로 발사. 또 `RTTS_DEF_TUNE.startR0~startR1` 이 고교 0.58~0.76 · KBO 0.64~0.80 · MLB 0.70~0.86 이라 조준을 안 해도 GOOD/OK 가 대부분이었다.
- 수정:
  - `const AIM_COMMIT_LOCK = 0.25;` — `rttsAimCommit(force)` 내부 가드 `if (!force && am.t < AIM_COMMIT_LOCK) return false;` (am.t = `rttsAimTick(rawDt)` 실시간 경과). 모든 확정 경로(송구 버튼 1~4 · Space/Enter · 캔버스 클릭/탭 · 직접 호출)가 이 가드를 통과해야 발사된다. 잠금 중에는 조준 UI·timeScale 0.16·이동 잠금이 그대로 유지. 테스트 훅 `__BB.rtts20.aimCommit(force)` 로 force 검증 가능.
  - `RTTS_DEF_TUNE` 시작 반경: **hs 0.92~1.08 · kbo 0.95~1.12 · mlb 0.98~1.14** — 모든 리그에서 `>= good` 경계 밖(고교 0.76 · KBO 0.68 · MLB 0.60), 조준 없이 발사 시 100% OK 끝자리/MISS.
  - 39차 투명도·이동 잠금·슬로우 송구 준비(`AIM_ARM_DUR 0.42 / AIM_ARM_CAP 0.64`)·예약 송구 정밀 진입·`PRECISE_THROW_TS 0.16` 그대로.

### 2) 투수(`P`) 수비 찬스 대폭 축소 (`engine/rtts-defense.js`, `engine/fielding-play.js`)
- 원인: ① `rttsBiasHit` 이 `S.rttsPos === "P"` 일 때 46% 확률로 타구를 투수 정면(약한 땅볼 exit 9~19 / 강습 정면타 exit 22~34)으로 강제 편향 → "이상한 공". ② 뜬공 `if (pd0 <= 8.5 && pd0 <= minD + 2.0) chaser = 7;` — 내야수보다 2m 멀어도 8.5m 안이면 투수가 뺏음. ③ `rttsPitcherGroundReach()` — `g.t > 2.8 || Math.hypot(g.x, g.z - MOUND_Z) > 13` → 내야 땅볼 대부분을 투수가 가로챔.
- 수정:
  - `rttsBiasHit` 맨 앞에 `if (S.mode === "rtts" && S.rttsPos === "P") return { exit, launch, spray };` + P 전용 편향 분기 삭제 → P 모드는 일반 타구 분포 그대로.
  - 뜬공: **`if (pd0 <= 3.8 && pd0 < minD - 0.5) chaser = 7;`** — 마운드 바로 위 팝플라이이면서 내야수보다 0.5m 이상 확실히 가까울 때만.
  - 땅볼 `rttsPitcherGroundReach()`: **`g.t > 1.6` → null · `Math.hypot(g.x, g.z - MOUND_Z) > 4.2` → null · 투수 거리 `>= minF - 0.5` → null** (내야수 0~3 거리 최소값 minF). 마운드 부근으로 오는 강습/약한 정면 굴림만 투수, 나머지는 전부 야수.
- 실측(동일 시드 500타구, RTTS P · quick KBO): in-play 165타구(뜬공 61 · 땅볼 104)

| 구분 | before v0.40 | after v0.41 |
|---|---|---|
| 땅볼 chaser===7 | 61/119 (51.3%) | **0/104 (0%)** |
| 뜬공 chaser===7 (무작위 500표본) | 0/46 (0%) | 0/61 (0%) |
| 투수가 공을 잡은 타구(포구/포획) | 35/165 (21.2%) | **11/165 (6.7%)** |
| 마운드 정면 땅볼(크래프트 ex 24~38 · spray 0~3°) | chaser 7 (넓은 범위) | **chaser 7 + 포구 유지** |
| 마운드 팝업(크래프트 ex 18 · launch 38~44° · spray 0~4°) | chaser 7 | **chaser 7 + 포구 유지** |
| 옆으로 빠지는 땅볼(자연 구속 ex 38~46 · spray 6~10°) | 일부 투수 | **투수 0 (내야수 처리)** |

### 3) 포수 사인 일치 투구도 타자가 치게 완화 (`engine/gameplay-sim.js`)
- 22차 사인 페널티 완화: `contactProb` both **0.89 → 0.97** · pitch||course **0.95 → 0.99** · `q` both **0.84 → 0.96**. 사인 표시(에메랄드 마크·배지·콜아웃)·`swingProb *= 1.04`·XP 보너스 그대로.
- 실측(2,000구/조건 · 동일 시드 · quick KBO · AI 타자 5유형 교대):

| 조건 | 컨택률(swing 대비) before→after | 인플레이율 before→after | 평균 q before→after | 배럴(q≥0.90) before→after | 장타성(launch≥12·exit≥40) before→after |
|---|---|---|---|---|---|
| sign.both | 63.61% → **68.30%** | 40.45% → **44.45%** | 0.577 → **0.649** | 3.21% → **21.48%** | 36.84% → **47.24%** |
| sign.pitch / course | 67.58% → **69.56%** | 42.70% → 43.70% | 0.672 → 0.669 | 26.58% → 26.32% | 50.59% → 49.89% |
| sign 없음(불변) | 70.12% → 70.12% | 44.00% → 44.00% | 0.668 → 0.668 | 26.25% → 26.25% | 49.77% → 49.77% |

### 검증 · 산출물 (`tmp/task43/verify43.py`)
- 정적: esprima 0 · `scope_check.py` unresolved 0 · 패치노트 v0.41(latest 1개·v0.40 해제) · index.html `v0.41`·`v0.1 → v0.41` · ARCHITECTURE 32장 · 변경 파일 8개(v0.40-stable 대비) 확인 · 42차 저장 계층·41차·40차·39차·36차 불변식 보존.
- ① 조준 잠금: 3리그 × 5경로(송구 버튼·Space·Enter·캔버스 탭·직접 호출) × t=0.00/0.05/0.15/0.24초 전부 `S.rttsAim` 유지·stage `hold`·timeScale 0.16, t≥0.25초에서 전부 발사(stage `windup`·timeScale 1·등급 ok/miss). 연속 더블탭(송구→0.03초 재탭→Space→탭) 시나리오도 차단 확인.
- ② 시작 반경: 3리그 500회 샘플 PERFECT 0 · GOOD 0 · 전부 OK/MISS(고교 OK 60%대 · KBO/MLB MISS) · 실측 최소/최대 = startR0/startR1.
- ③ 투수 수비: before(v0.40 스냅샷 `/workspace/tmp/task43/before`) vs after 500타구 표(위) + 크래프트 팝업/정면 땅볼/옆 땅볼.
- ④ 포수 사인: before vs after 2,000구 × 4조건 표(위).
- ⑤ 회귀: verify41_adapted43.py 79/0 · verify17_fly.py 0 FAIL · 멀티 슬롯 훅/리스트 확인 · pageerrors 0 · consoleErrors 0.
- 커밋 + 태그 `v0.41-stable` · 백업 `/workspace/backups/baseball-3d_43rd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 SHA-256 일치.

---

## 33. 44차 — 투수(P) 수비 관여율 2~3%대로 정밀 축소: 컴백 반경 `pComeR`·`pDiveR` (v0.42)

사용자 요청(2026-12-31): `"투수가 수비해야 하는거 거의 한 2~3%정도로 줄여줘"`. 43차(v0.41)는 투수(P)의 뜬공 배정·땅볼 배정 범위를 줄였지만, 마운드에 선 투수가 일반 야수와 같은 포구 반경(KBO 1.55m)을 그대로 써서 마운드 반경 1.5m 안을 지나가는 센터 강습 타구·땅볼을 자동 포구 → 4,000타구 실측 관여율 **고교 19.74% · KBO 11.87% · MLB 6.99%**. 44차는 **투수 전용 컴백 반경**을 신설해 이 비율을 **2.0~3.5%** 로 맞췄다. 다른 포지션(C·1B·2B·3B·SS·LF·CF·RF)의 포구 반경·난이도, 43차 연타 잠금·포수 사인, 42차 멀티 슬롯, 41차 KBO 스텟, 40차 타격/마찰·고교 mov 등 전부 무변경.

### 1) 투수 전용 컴백 반경 (`engine/rtts-defense.js` `RTTS_DEF_TUNE`, `engine/test-hooks.js`)

- `RTTS_DEF_TUNE` 각 리그 행 끝에 두 값 추가(기존 11수치·startR0/startR1 그대로):
  - `pComeR`(비다이빙 컴백 반경): **hs 0.20 · kbo 0.32 · mlb 0.40m** — 마운드에 선 투수가 글러브만 뻗어 닿는 범위.
  - `pDiveR`(다이빙 반경): **hs 2.10 · kbo 1.90 · mlb 1.75m** — 사용자가 직접 다이빙(Space·버튼)했을 때만 기존(3.25/2.95/2.70 · 3.10/2.80/2.55)보다 약간 작게 허용.
- 리그별 값이 다른 이유(실측 캘리브레이션): 이 게임의 AI 타자 파워·컨택이 리그 배율(고교 0.85 · KBO 1.00 · MLB 1.12)로 달라 타구 분포가 다르다 — 고교는 약한 타구·팝업이 많고 MLB는 홈런·뜬공이 많아(표본의 20%가 홈런) 마운드를 낮게 지나는 타구 밀도가 다르다. 각 리그에서 관여율이 ~2.5%에 안착하는 값으로 실측 선택했다(4개 시드 풀드 2.53 / 2.59 / 2.71%).
- 테스트 훅 `__BB.defense24.tuning()`·`radii()` 에 `pComeR·pDiveR`(pCome·pDive) 추가(기존 필드 그대로).

### 2) `rttsTryField()` 투수 반경 분기 (`engine/rtts-defense.js`)

- 공중(air) 분기: `S.rttsPos === "P" && !isFoulBall` 일 때
  - `diving` → `Math.min(rad0, _dt.pDiveR)`
  - `play.launch >= 15`(팝플라이·뜬공) → `rad0` 그대로(마운드 위 팝플라이 정상 포구)
  - `play.launch < 15`(낮게 날아오는 센터 강습 라인·원바운드성 타구) → `Math.min(rad0, _dt.pComeR)` — **초고속 센터 강습 타구도 컴백 반경 밖이면 내야수에게 통과**.
- 지면(ground) 분기: `S.rttsPos === "P"` 일 때 `diving ? Math.min(rad0, _dt.pDiveR) : (play.launch >= 15 ? rad0 : Math.min(rad0, _dt.pComeR))` — 땅볼은 `pComeR`, 팝플라이가 마운드 옆에 떨어진 경우는 43차와 같이 `rad0`.
- 다른 포지션은 `rad0`(= 기존 공식 `(diving ? diveR : catchR/foulCatchR) * careerStatMul("fld")`) 그대로 → **0-diff**.

### 3) 투수 chaser 배정 축소 (`engine/rtts-defense.js` `rttsReachOnGround`, `engine/fielding-play.js`)

- `rttsReachOnGround(ent, baseR)` — 글러브 시작 반경 인자 추가(`reach0 = baseR != null ? baseR : 1.4`). 기본 1.4m 는 포수·기존 호출 그대로. `rttsPitcherGroundReach()` 만 `rttsReachOnGround(S.pitcher, rttsDefenseTuning().pComeR)` 로 호출 → 43차의 고정 1.4m 가 옆으로 지나가는 땅볼까지 투수 chaser(7)로 배정하던 것을 막는다(마운드 정면 컴백·마운드 앞에 죽는 느린 땅볼은 여전히 투수 몫). `g.t > 1.6 · 마운드 4.2m · minF - 0.5` 조건은 43차 그대로.
- `fielding-play.js` 뜬공 배정: `if (play.launch >= 15 && pd0 <= 3.8 && pd0 < minD - 0.5) chaser = 7;` — `launch < 15` 저탄성 라인이 공중 단계에서 잠깐 투수 chaser 로 잡히던 것 제외(뜬공·팝업만 투수).

### 4) 실측 — 동일 시드 4,000타구 · RTTS P (in-play 1,160~1,530타구, `tmp/task44/verify44.py`)

| 리그 | in-play | before v0.41 chaser7 · 포구 · 관여 | after v0.42 chaser7 · 포구 · 관여 |
|---|---|---|---|
| 고교 (hs) | 1,160 | 19(1.64%) · 225(19.40%) · **229 (19.74%)** | 9(0.78%) · 28(2.41%) · **30 (2.59%)** |
| KBO (quick · career kbo 동일) | 1,382 | 0 · 164(11.87%) · **164 (11.87%)** | 2(0.14%) · 39(2.82%) · **39 (2.82%)** |
| MLB | 1,530 | 0 · 107(6.99%) · **107 (6.99%)** | 0 · 34(2.22%) · **34 (2.22%)** |

- 4개 시드(111/222/333/444) × 2,000타구 풀드 평균: hs 2.53% · KBO 2.59% · MLB 2.71% (개별 시드 전부 2.0~3.5%).
- 실제 타격 접촉점(투구 위치 px,py)에서 타구가 시작되는 현실 모드(2,000타구): KBO 2.86% · hs 2.38% · MLB 2.58% — 동일하게 2.0~3.5%.
- 진행: 43차 500타구 6.7% → 같은 프로토콜 2,000타구 11.7% → 4,000타구 11.87% (seed 20261231).

### 5) 크래프트 (KBO quick · `craft44.py` / `verify44.py`)

| 케이스 | before v0.41 | after v0.42 |
|---|---|---|
| 마운드 팝플라이 ex18 · launch 38/44° · spray 0/4° | 4/4 chaser 7 + 포구 | **4/4 chaser 7 + 포구 유지** |
| 정면 컴백 sx 0 · spray 0 · ex 24~46 · launch -8~4° (9종) | 9/9 투수 포구 | **9/9 투수 포구 유지** (모두 0.32m 안) |
| 마운드 옆 1.0~1.5m (sx ±1.0/±1.2/1.5 · spray 0/3.5/4/6/10° · 9종) | **7/9 투수 포구**(spray 6/10° 2종은 이미 내야수) | **0/9 투수 무관여 → 2루수 처리** |
| 경계 sx 0.25m | 투수 포구 | **투수 포구** (pComeR 0.32 안) |
| 경계 sx 0.50m | 투수 포구 | **투수 무관여** (2루수 처리) |

### 6) 불변식 · 검증

- 타 포지션(SS·2B·CF) 0-diff: `defense24.radii()` 전 리그 비교 동일 + 1,000타구 RTTS 시뮬(SS/2B/CF)의 chaser·포구·종료 상태가 before(v0.41)와 완전 동일.
- 회귀: 43차 정밀 송구 연타 잠금(0.25초·3리그×5경로)·시작 조준 반경 500회 샘플·포수 사인 2,000구(v0.41 verify43 실측과 필드 단위 0-diff)·42차 멀티 슬롯 훅 → `verify44.py` **PASS 106 · FAIL 0**. `verify17_fly.py` 0 FAIL · esprima 0 · scope_check 0 · pageerrors 0 · consoleErrors 0.
- 변경 파일(v0.41-stable 대비 6개): `engine/rtts-defense.js` · `engine/fielding-play.js` · `engine/test-hooks.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.
- 커밋 + 태그 `v0.42-stable` · 백업 `/workspace/backups/baseball-3d_44th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 SHA-256 일치.

---

## 34. 45차 — 파울 타구 끝까지 추적 · 타자 입장 배트 자세 · 내야 뜬공 아슬아슬한 플라이 5~7% (v0.43)

사용자 요청(2026-12-31): `"파울 타구 좀 끝까지 안 따라가는 버그가 있네 라인 끝까지는 따라가게 고쳐줘"` · `"그리고 그 타자 들어올때 배트 위치 생각 안한거 같애 되게 부자연 스러우니까 고쳐주고"` · `"그 유격수 같은거 할때 플라잉 아웃 타구 같은건 아주 가끔 좀 받기 어렵게 줘"` → `"한 5~7%로 맞춰줘"`. 세 항목 정밀·최소 변경. 44차 투수 관여율 2~3%대(`pComeR`·`pDiveR`)·43차 연타 잠금/포수 사인·42차 멀티 슬롯·41차 KBO 스텟·40차 타격/마찰·36차 수비 난이도·`타자 폼 마크 3`·투수 폼(`704b38e`)·시그니처 폼 전부 보존.

### 1) 파울 타구 라인·관중석 경계 끝까지 추적 (`engine/fielding-play.js` · `engine/gameplay-sim.js` · `engine/scene-sync.js` · `engine/rtts-defense.js`)

- **원인**: ① `FOUL_CHASE_REACT = 0.50` 으로 반응이 늦다. ② `chasing` 이 `play.stage === "ground" && !play.foul` 이라 파울 땅볼/바운드에 `play.foul = true` 가 찍히는 순간 야수가 제자리에 멈춘다(`foulWatch`, foul 후 이동 0m). ③ `clampToStadium` 옆 경계 `15.8 + t*(FL-17)` 는 외야 쪽 파울 지역에서 실제 윙 스탠드 벽보다 8~10m 안쪽이라, 파울 뜬공·굴러가는 파울 타구가 경계 앞에서 멈춘다.
- **수정**:
  - `const FOUL_CHASE_REACT = 0.36;` (0.50 → 0.36).
  - `foulRollRestPoint(maxT)` 신설 — `stepGroundBall`·`foulStandsSurf` 와 같은 물리로 굴러가는 파울 타구가 멈추는 지점(관중석 벽·경기장 경계)을 예측한다.
  - `foulGroundChase = play.kind === "hit" && play.stage === "ground" && play.foul && !play.ended` — `chasing` 에 포함. 파울 땅볼/바운드도 가장 가까운 야수(직전 `foulChaserIdx` 1.5m 우선)가 예측 정지 지점까지 추격한다. 공이 관중석·경계에 멈추면(`foulStands`) 공 좌표를 경계로 클램프한 지점까지 마저 달려가고, 0.35m 안에 닿으면 `foulWatch`(ready_field 자세로 공을 지켜본다)로 전환한다.
  - `clampToFoulChase(o)` 신설 (`gameplay-sim.js`) — 파울을 쫓는 야수(`f._foulChase`)에 한해 윙 스탠드 안쪽 벽 0.5m 앞까지(`vW = 14.256 - 0.01414·aW`, `aW = u - 7.9`, `u = (|x|+z)/√2`, `foulStandsSurf` 와 같은 기하) · 백스톡 벽(r15.6) 0.4m 앞 `r15.2` 까지 허용. 담장 `FENCE_DIST-1.1` 과 홈 근처(`aW<0`)는 기존 `clampToStadium` 그대로. 다른 야수·페이어 타구 경계는 0-diff.
  - `updateFieldersIdle`(데드 구간): 쫓던 수비수가 공이 굴러가는 동안은 `foulRollRestPoint(1.5)` 로, 공이 멈춘 뒤에는 `{ball.x, ball.z}` 클램프 좌표로 마저 추격(0.35m 안에서 관전). `moveFielders` 최대 속도 `S.phase === "play" || f._foulChase` — 데드 구간에도 파울 추격자는 전력질주.
  - `scene-sync` 땅볼 추격 시선 `(!p.foul || f._foulChase)` — 파울 추격 중에도 고개가 공을 따라간다. `rttsAimFielder` 에서 `_foulChase = false` 리셋. `resetFielders` 에서 `_foulChase/_foulWatch` 리셋.
  - 파울 데드볼 판정(`resolveFoulBallInPlay`)·주자 복귀·투구 카운트·공 물리 **0줄 변경**.
- **실측** (`tmp/task45/verify45.py` · before v0.42 vs after v0.43 · 10 시나리오, `foulT`·`foulStandsT`·`endedT`·`endStage`·`strikes`·`outs`·공 궤적 0-diff):

| 시나리오 | before foul 후 이동 · 최종 공↔야수 | after foul 후 이동 · 최종 공↔야수 |
|---|---|---|
| 파울 뜬공(좌측 라인 → 관중석) | 0.7m · 6.9m | **3.8m · 2.5m** (관중석 벽 앞 경계) |
| 깊은 파울 뜬공(좌측 라인 외야 → 굴러 정지) | 0.7m · 17.1m (총 추격 23.1m) | **20.3m · 0.3m** (총 추격 44.0m) |
| 파울 땅볼(좌측 라인) | fouler 없음 · 0m · 최근접 20.4m | **19.6m 추격 · 4.7m** |
| 파울 땅볼(우측 라인) | fouler 없음 · 0m · 최근접 20.5m | **20.3m 추격 · 2.9m** |
| 약한 파울 굴림(3루 라인) | fouler 없음 · 0m | **17.4m 추격 · 3.9m** |
| 파울 라인드라이브(3루 쪽) | 0.7m · 34.1m | **20.9m · 13.6m** |
| 파울 플라이 포구 4케이스(짧은 라인·백홈·근접 관중석·3루 foul) | caught | caught (동일) |

### 2) 타자 입장(`walkup`) 배트 자세·걷기 자연화 (`engine/scene-sync.js` · `engine/poses-anim.js`)

- **원인**: 입장(`wu.headDown === false`)이 야수 전력질주 `poseFielder "run"`(stride 0.55 · runPh 7.4)을 그대로 쓰고, 오른손이 크게 흔들리는 팔 위에 배트를 고정 벡터 `(0.16, 0.88, -0.34)` 로 얹어 배트가 손·어깨·머리와 따로 놀았다.
- **수정**:
  - 입장: `wu.runPh += dt * 6.3` · `stride: 0.42` · `carryBat: !wu.headDown`. 퇴장(`wu.headDown === true`)은 기존 그대로(`runPh 7.4` · stride 0.36 · `gazePitch 0.62` · `hideBat`).
  - `poseFielder "run"` 에 `opts.carryBat` 분기 신설 — 오른손 `[0.225 + 0.010·sin, 1.035 + 0.014·cos2 + 0.010·sin, 0.135 + 0.045·sin]`(걸음에 맞춘 미세 흔들림만), `eHintR [0.85, -0.40, -0.45]`(팔꿈치 아래로), 왼팔은 스윙 폭 72%로 줄여 자연스러운 걷기 스윙. `opts.carryBat` 없는 야수 달리기는 0-diff.
  - `syncBatter`: 배트를 `rig.handLocalR` 에서 **방향 `(0.14, 0.94, -0.31)`(위·뒤로 비스듬히) × 9cm 아래**에 놓아(`placeBat(hand - u*0.09, u)`) 오른손이 그립 중간을 쥐고 오른 어깨 앞에 세워 든 모양이 된다.
- **실측** (`verify45.py` · 1280×720 · `tmp/task45/shots/walkup_02.png` · `walkup_05.png` · `walkup_085.png` 직접 육안 검수 완료):

| 항목 | before v0.42 | after v0.43 |
|---|---|---|
| 오른손 y 흔들림(0.2/0.5/0.85) | 25cm | **2cm** |
| 오른손 z 흔들림 | 27cm | **8cm** |
| 배트 방향 | 고정 `(0.167, 0.920, -0.355)` · 손에 붙어 팔 따라 휘둘림 | 고정 `(0.140, 0.940, -0.310)` · 오른 어깨 앞 세워 듦 |
| 손↔그립 | knob = hand (0cm) | **knob 이 손에서 9.0cm 아래 — 그립 중간을 쥠** |
| 배트 축↔어깨 / 헬멧 / 목 / 몸통 | 손 주변 0.2~0.5m 휘둘러 몸통 통과 | **0.132~0.135 / 0.352~0.368 / 0.310~0.314 / 0.242~0.265m — 관통 0** |
| 배트 끝 높이 | 1.71~1.87m | 1.744~1.768m |
| 퇴장(headDown) | 배트 숨김 · gazePitch 0.62(headPitch 0.55 클램프) | 그대로 |

### 3) 내야(SS·2B·3B·1B) 뜬공 — 아슬아슬한 플라이 6% (`engine/rtts-defense.js` · `engine/rtts-chance-highlight.js`)

- **① `rttsBiasHit` 내야 분기** — 기존 땅볼 72% / 뜬공 28% 분포에서 `hi = Math.random()` 이 `0.94` 이상인 **6%** 만 "받기 어려운 아슬아슬한 플라이"로 교체. 나머지 94%는 기존 분포 그대로(땅볼 72%[+1B/3B 라인드라이브 28%] · 쉬운 뜬공 22%).
  - 깊은 텍사스: `ex 36.4~38.0` · `la 19~30°` · `sp = baseAng ± 4°` 이내(머리 위·뒤).
  - 옆 갭·라인 경계: `sp = baseAng ±(10.5~15°)` (1B·3B 는 안쪽 갭으로만 — 바깥은 ±45° 클램프) · `ex 30~36` · `la 15~28°`.
  - 분리 기준(검증): 깊은 = `launch ≥ 19 && exit > 36.2` · 갭 = `|spray - baseAng| > 10.1 && launch ≥ 12` — 쉬운 뜬공(exit ≤ 36 · |off| ≤ 10)과 겹치지 않는다.
- **② 실제 찬스 경로 `rttsRollChance`** (SS·2B·3B, `chasePos`) — 뜬공 13.1~13.4% → **5.8~6.2%**: `texas` 10% → **6%**(`r < 0.06`) · `pop` 3% 제거(`tLiner = 1.0` → 직선타 15%) · `pivot` `r<0.15`(9%) · `dp` `r<0.23`(8%) · 땅볼 43% · 강습 15% 그대로. 1루수·외야(CF) 분포 100% 동일.
- **③ `texas` 를 더 받기 어렵게** — `rttsChanceAccept` texas: 출발→낙하 **4.6~11.5m → 5.5~12.8m** · 뒤 `dz ≤ 18.0` · 옆 `|dx| ≤ 12.5` · `ac.d ≤ 13.2` · 2번째 야수와 여유 `0.5 → 0.3`. `rttsChanceBall` texas: `spray ±8° → ±10°` · `launch 34~46 → 33~46` · exit 3B `28~32 → 28~32.6` / SS·2B `32~35.5 → 32~36.2` · tries `280 → 320`.
- **실측** (`verify45.py` · 시드 고정):

| 포지션 | 2,000타구 시드1 hard | 4시드 풀드 8,000타구 hard | before v0.42 | hard 낙하 거리(avg / 최소) vs 쉬운 뜬공 avg |
|---|---|---|---|---|
| SS | 45/887 = **5.07%** | 215/3631 = **5.92%** | 0% | 12.3m / 6.5m vs 6.6m |
| 2B | 49/925 = **5.30%** | 204/3717 = **5.49%** | 0% | 12.9m / 6.8m vs 6.6m |
| 3B | 55/903 = **6.09%** | 252/3669 = **6.87%** | 0% | 19.4m / 6.4m vs 7.8m |
| 1B | 50/934 = **5.35%** | 220/3722 = **5.91%** | 0% | 19.2m / 5.6m vs 8.1m |

| 구분 | before v0.42 | after v0.43 |
|---|---|---|
| rttsRollChance SS·2B·3B 뜬공(무주자 / 1루주자) | 13.1~13.4% (texas 9.8~10.1 · pop 3.3~3.5) | **5.8~6.2%** (texas만 · pop 0) |
| 1B · CF rollChance | — | **100% 동일** (1B 16.9/17.2% · CF 불변) |
| texas 채움(3리그×3포지션×60) | 60/60 | **60/60** |
| texas 낙하 d0 | 5.00~11.45m (avg 8.2~8.6) | **5.56~12.72m** (avg 8.7~9.3) |

### 4) 불변식 · 검증 (`tmp/task45/verify45.py`)

- 44차 투수(P) 관여율: 4,000타구 × 3리그 before(v0.42)=after(v0.43) **0-diff** (in-play 1160/1382/1530 · 관여 30(2.59%)/39(2.82%)/34(2.22%) — verify44 기록과 정확히 동일).
- 43차 `AIM_COMMIT_LOCK` 0.25·포수 사인 0.97/0.99/0.96 · 42차 멀티 슬롯 5 · 41차 KBO 스텟 · 40차 마찰 0.85/0.59·0.82/0.55 · 36차 `RTTS_DEF_TUNE` 13수치 — 전부 그대로.
- `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0.
- 변경 파일(v0.42-stable 대비 9개): `engine/fielding-play.js` · `engine/gameplay-sim.js` · `engine/poses-anim.js` · `engine/rtts-chance-highlight.js` · `engine/rtts-defense.js` · `engine/scene-sync.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.
- 커밋 + 태그 `v0.43-stable` · 백업 `/workspace/backups/baseball-3d_45th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 SHA-256 일치.


## 35. 46차 — 라이브 AI 타석 절대 타율·MLB 홈런 비율 현실화: AI 타구 모델 `aiBattedBall` (v0.44)

자율 개선 루프 46차. 41차(v0.39) 보고에서 열어 둔 한계(자동 시뮬 타석 `careerStarBatRoll` 은 KBO 현실 타율 `.213~.334` 로 들어왔지만, 직접 관전·투수 플레이하는 **라이브 AI 타석**(`decideAiBatter` → `makeBattedBall` type `"ai"` → 실타구 물리·수비)의 절대 안타율은 높음)와, 44차(v0.42) 보고에서 포착한 "엔진에서 MLB 커리어 표준 AI 타구의 약 20%가 홈런" 을 정밀 측정 → 최소 수정 → 전/후 비교로 해결한 회차.

### 1) 원인 — v0.43 실측(라이브 AI 타석 2,000 PA/리그 · 시드 20261231)

경로: `S.mode='rtts'`(야수 시점) → `releaseRttsPitch()`(리그별 구속·제구·무브먼트·KBO 스타 투수 스텟 반영, 투구 등급 perfect 8% / great 32% / good 50% / miss 10%) → `S.aiPlan = decideAiBatter(S.pitchInfo)` → in-play 시 `makeBattedBall({q, type:"ai", inZone:true})` → `startBattedBall` → 60fps `tick` 으로 실타구 비행·수비수 처리까지 완주. KBO 는 실제 10구단 로스터(2026 실스텟 `tat`) 라인업·선발 로테이션을 그대로 쓴다.

| 리그 | BA | OBP | HR/PA | HR/BIP | K% | BB% | 2B/PA | 인플레이 아웃% |
|---|---|---|---|---|---|---|---|---|
| 고교 (v0.43) | .4391 | .5050 | 0.00% | 0.00% | 27.45 | 11.75 | 1.25 | 36.27 |
| KBO (v0.43) | .4728 | .4870 | 1.05% | 1.40% | 22.55 | 2.70 | 8.45 | 38.46 |
| MLB (v0.43) | .5566 | .5590 | 14.90% | 18.13% | 17.25 | 0.55 | 6.40 | 32.66 |

- **① 비배럴 AI exit 공식 `(27 + q^0.9 × 11.2) × 1.54`** — 최소 41.6 m/s 에서 시작해 사실상 모든 타구가 강한 라인드라이브로 매핑 → 인플레이의 60~68% 가 안타(실측 q 구간별 1루타 비중 48~85%). 유저 수동 타격(40차)에는 q<0.52 약타구 분기(땅볼 55% / 뜬공 45%)가 있지만 AI 에는 없어서 이 구간도 라인드라이브로 들어갔다.
- **② MLB `leaguePowerMul 1.12`** 가 이 높은 exit 에 곱해져 **exit 56~62 & launch 20~36° 가 홈런 구간**(스윕 실측)에 대량 진입 → MLB HR/PA 14.90%(HR/BIP 18.13%). 반대로 KBO(스타 파워 스텟 평균 `pow 59.6` → `_sb.pow` 음수)는 HR/BIP 1.40% 로 낮고, 고교(0.85)는 exit 40~48 이 "안타 구간"에 걸려 **배럴(q≥0.90)의 80%가 1루타**가 되는 역전까지 있었다.
- **③ AI 배럴(q≥0.90) 분기**는 launch 평균 19.9°·exit 가 오히려 비배럴보다 낮아(KBO 49.9 vs 55.9) 배럴의 68%가 뜬공 아웃이었다.

### 2) 수정 — `engine/gameplay-sim.js` 만 (AI 타석 전용 경로)

- **`function aiBattedBall(q)` 신설** — `decideAiBatter` 가 만든 q(컨택·파워 스텟, 리그 컨택/파워 `(lc−1)×0.45`, 투구 등급, 존 중앙 보정이 이미 반영된 0~1)를 **9가지 타구 종류**의 가중치로 매핑하고, 각 구간의 exit·launch·spray(최종 물리 단위)를 생성한다.
  - `t = clamp((q − 0.25) / 0.75, 0, 1)`
  - 가중치: 홈런 `hrK·t^2.2` · 2루타 `b2K·t^1.5` · 라인드라이브 `ldK + 0.15·t` · 블룹 `0.085 − 0.03·t` · 내야 관통 `0.035 + 0.02·t` · 뜬공 아웃 `0.18 + 0.30·t` · 팝업 `0.14 − 0.09·t` · 나머지(0.72 땅볼 아웃 / 0.28 약한 땅볼)
  - 리그 계수(`leagueCfg().key`, 바로 한 판은 KBO 와 동일): **hrK 고교 0.066 · KBO 0.170 · MLB 0.160** · **b2K 0.27/0.25/0.21** · **ldK 0.10/0.055/0.012**
  - 구간별 기하(엔진 수비 결과 맵으로 보정): 홈런 exit 58~61·launch 22~34 · 2루타 exit 48~54·launch 11~15·|spray| 32~37°(라인) · 라인드라이브 43~48·10~14 · 블룹 37~40·20~30 · 내야 관통 45~50·−8~0·|spray| 16~30 · 뜬공 아웃 44~53·24~38 · 팝업 30~34·40~55 · 땅볼 아웃 34~38·−6~2(정면 확률 `pcP` 고교 0.235 · KBO 0.175 · MLB 0.13, 나머지는 |spray| 5~25°로 벌림) · 약한 땅볼 34~36·−8~2
  - **보정 근거**: `tmp/task46/sweepmap.json` — `startBattedBall` 에 (exit 32~62 × launch −12~52° × spray 0/12/24/36°) 를 넣어 3리그 실제 수비 처리(1B/2B/HR/FLY/GO)를 전수 실측한 맵(고정 시드·결정론: 같은 입력은 항상 같은 결과).
  - 호출: `makeBattedBall` 안 `if (_ai && inZ) { const _m = aiBattedBall(q); exit = _m.exit / 1.54; launch = _m.launch; _aiSpray = _m.spray; _aiModeled = true; }` → 아래 일반 분기·`exit *= 0.99 * leaguePowerMul()`·일반 spray 공식을 건너뛴다(`else if (type === "ai" && !_aiModeled)`, `if (_aiSpray != null)`). `!inZ`(파울 타구) 경로는 기존 그대로.
  - **`type !== "ai"` (유저 수동 타격·찬스)는 이 함수를 호출하지 않는다 → 0-diff.**
- **`decideAiBatter` (AI 타자 전용) 스윙·컨택 보정**
  - 존 안 스윙률 `0.60 → 0.68`(초구 `lerp(0.34, 0.76)` · 2스트라이크 0.90 · 3볼 0.78 · 2-0 0.80 · 2-1 0.74 · 1-2 0.86)
  - 유인구 추격 `0.13 → 0.25`(2스트라이크 경계 0.36/0.14 → 0.44/0.24) × 리그 존 비율 보정 `_chaseAdj = clamp(0.58 / (0.58 × leagueBrkMul), 0.80, 1.30)`(고교 1.22 · KBO 1.00 · MLB 0.88)
  - `contactProb` 기준 `0.76 → 0.80`
  - 15차 리그 컨택 배율(고교 0.85 · KBO 1.00 · MLB 1.12)을 `contactProb` 에는 **10% 폭**(`0.90 + 0.10 × _lc`)만 반영 — 고교 27.45% · MLB 17.25% 로 역방향으로 벌어져 있던 삼진율을 정상화. q 쪽 `(lc−1)×0.45`·`_sb.pow` 는 그대로 → 리그·선수 격차는 유지.
- **변경 없음**: `releaseRttsPitch`/`releaseAiPitch`(AI 투구 생성) · `rttsBiasHit` · `pComeR`/`pDiveR` · `careerStarBatScalars`/`careerStarBatRoll` · `swingWindows`/`judgeUserSwing`(40차 유저 타격) · 폼·연출.

### 3) 실측 before(v0.43) → after(v0.44) — 라이브 AI 타석 2,000 PA/리그 (시드 20261231)

| 리그 | BA | OBP | HR/PA | HR/BIP | K% | BB% | 2B/PA | 인플레이 아웃% | 배럴% | exit 평균 |
|---|---|---|---|---|---|---|---|---|---|---|
| 고교 before | .4391 | .5050 | 0.00% | 0.00% | 27.45 | 11.75 | 1.25 | 36.27 | 6.00 | 43.1 |
| 고교 **after** | **.2642** | .3120 | **1.00%** | 1.44% | 23.95 | 6.50 | 3.40 | **64.49** | 6.18 | 43.2 |
| KBO before | .4728 | .4870 | 1.05% | 1.40% | 22.55 | 2.70 | 8.45 | 38.46 | 8.76 | 51.1 |
| KBO **after** | **.2704** | .2835 | **2.60%** | 3.35% | 20.65 | 1.80 | 4.75 | **65.76** | 9.03 | 43.3 |
| MLB before | .5566 | .5590 | 14.90% | 18.13% | 17.25 | 0.55 | 6.40 | 32.66 | 12.83 | 58.0 |
| MLB **after** | **.2652** | .2685 | **3.60%** | **4.41%** | 17.95 | 0.45 | 5.25 | **67.65** | 13.42 | 44.0 |

- 목표 밴드 판정: **KBO** 타율 .250~.285 ✓(.2704) · HR/PA 1.8~3.2% ✓(2.60) · **MLB** 타율 .240~.275 ✓(.2652) · HR/PA 2.8~4.2% ✓(3.60) · HR/BIP ≤8% ✓(4.41) · **고교** 타율 .245~.290 ✓(.2642) · HR/PA 0.5~1.5% ✓(1.00). 홈런 순서 **MLB 3.60 > KBO 2.60 > 고교 1.00**.
- 참고: KBO·MLB 볼넷률(1.8%·0.5%)이 낮은 것은 AI 투수 `releaseRttsPitch` 의 3볼 카운트 `inZoneProb = 0.86 × brk`(거의 스트라이크) 구조 때문이며, 이번 범위(`decideAiBatter`·`"ai"` 분기) 밖이라 유지했다(고교는 `brk 0.82` 라 3볼 존 비율 0.705 → 볼넷 11.75% → 추격 보정으로 6.50%).
- KBO 클래스 격차(라이브 1,000 PA/클래스 · 같은 경로 · 시드 20261231): **구자욱 .3035 · 김도영 .3381 > 평균(65·65·65) .2882 > 하위(48) .2492** · 헛스윙% 28.22/29.42 < 32.96 < 38.03(역순) · HR/PA 3.40/4.30 > 3.10 > 1.90 · 배럴% 9.65/16.44 > 8.76 > 5.45 · K% 16.3/16.7 < 19.4 < 24.5. (41차 `careerStarBatRoll` 시뮬 밴드 .213 < .267 < .319~.334 와 같은 방향.)

### 4) 불변식 · 검증 (`tmp/task46/verify46.py`)

- **유저 수동 타격 0-diff**: 40차(v0.38) `judgeUserSwing` 500타석(before v0.43 vs after v0.44 · 시드 고정) — `grade`·`exit`·`launch`·`spray`·`barrel`·`foulContact`·결과 완전 동일. 헛스윙 12.5% · EARLY/LATE 인플레이 아웃 95%+ · 2루타 8.0% · 홈런 1.7% 지표 그대로.
- **44차(v0.42) 투수(P) 수비 관여율 재측정** — verify44 `P_SAMPLE_JS` 그대로 4,000타구 × 3리그: **고교 2.45%(36/1467) · KBO=quick 2.74%(42/1533) · MLB 2.29%(36/1574)** (before 2.59/2.82/2.22% · 허용 1.8~3.8% 안). AI 타구 분포 변경으로 MLB 가 4.32% 까지 올랐던 것을 땅볼 좌우 분산 + `pcP` 로 되돌렸다. `pComeR 0.20/0.32/0.40` · `pDiveR 2.10/1.90/1.75` 무변경.
- **45차(v0.43) 핵심**: `FOUL_CHASE_REACT 0.36` · `clampToFoulChase` · `foulRollRestPoint` · `carryBat` `(0.14, 0.94, -0.31)` · `rttsRollChance` SS/2B/3B `texas 6%`(r<0.06, pop 0) 샘플 분포까지 그대로.
- 43차 `AIM_COMMIT_LOCK 0.25` · 42차 멀티 슬롯 · 41차 `careerStarBatRoll`·`contact` 부호 `1 +` · 40차 `swingWindows 0.048/0.082/0.128/0.215·0.155`·`outDist 0.10`·`forceFoul 0.24`·갭 라인드라이브·EARLY/LATE · 타자 폼 마크 3 · 시그니처 폼 — 전부 무변경.
- `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0.
- 변경 파일(v0.43-stable 대비 4개): `engine/gameplay-sim.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.
- 커밋 + 태그 `v0.44-stable` · 백업 `/workspace/backups/baseball-3d_46th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 SHA-256 일치.

## 36. 47차 — 라이브 AI 타석 볼넷률(BB%) 현실화: AI 투수 카운트 존 비율표 `AI_PITCH_ZONE_TUNE` + 모바일 390px 점검 (v0.45)

자율 개선 루프 47차. 46차(v0.44) 보고에 남긴 한계(라이브 AI 타석 타율·홈런은 현실 밴드, 그러나 **KBO BB% 1.80% · MLB BB% 0.45%** 로 붕괴 — 고교 6.50% 만 정상)를 닫은 회차. 유저 투구(`releaseAiPitch`)·유저 수동 타격(`judgeUserSwing`)은 0-diff.

### 1) 원인 — AI 투수가 3볼에도 존에 꽂았다

`releaseRttsPitch`(AI 투수 · RTTS 경로)의 카운트별 존 비율이 `0.58 × _ctlK`(기본) / `0.50 × _ctlK`(2스트라이크) / **`0.86 × _ctlK`(3볼)** 이었다. `_ctlK = leagueBrkMul × careerStarPitchScalars(p).ctl` 이므로 3볼 실효 존 비율은 고교 0.705 · KBO 0.86 · **MLB 0.98 → clamp 0.96**. `decideAiBatter` 는 3볼에서 스윙률 0.07 로 지켜보는데 공이 거의 다 스트라이크라 볼넷이 발생할 수 없었다(MLB 2,000 PA 중 볼넷 9개).

### 2) 수정 (`engine/rtts-defense.js` · `engine/gameplay-sim.js`)

- **`AI_PITCH_ZONE_TUNE` 신설** — 카운트 3구간(기본 0~2볼 `n` · 2스트라이크 `s2` · 3볼 `b3`) 배율을 리그별 테이블로:
  - `hs { n: 0.58, s2: 0.50, b3: 0.86 }` — **46차 값 그대로(고교 0-diff)**
  - `kbo { n: 0.58, s2: 0.50, b3: 0.42 }`
  - `mlb { n: 0.544, s2: 0.47, b3: 0.29 }`
- `aiPitchZoneTune()` — `rttsDefenseLeagueKey()` 로 커리어 리그를 고른다(‘바로 한 판’은 KBO 기본, 기존 `RTTS_DEF_TUNE` 과 같은 규칙). `releaseRttsPitch` 는 `_pzt.n/_pzt.s2/_pzt.b3 × _ctlK` 로 읽고 `clamp(0.18, 0.96)` 은 그대로. 구속·구종 선택·산포(`scatterBoost`)·유인구 방향 분포·투구 등급·포수 사인·`S.aiPlan` 생성은 무변경.
- **`decideAiBatter` (AI 타자 전용) 컨택 보정** — 볼넷이 늘면 타석 종료가 볼넷으로 빠져 K% 가 함께 내려간다. 46차의 압축 배율 `contactProb *= 0.90 + 0.10 × _lc` 위에 **`if (_lc > 1) contactProb *= 0.94;`** — MLB(`lc 1.12`)만 적용, 고교(0.985)·KBO(1.000)는 그대로.

### 3) 실측 before(v0.44) → after(v0.45) — 라이브 AI 타석 2,000 PA/리그 (시드 20261231)

| 리그 | BA | OBP | HR/PA | HR/BIP | K% | BB% | 2B/PA | 인플레이 아웃% |
|---|---|---|---|---|---|---|---|---|
| 고교 before | .2642 | .3120 | 1.00% | 1.44% | 23.95 | 6.50 | 3.40 | 64.49 |
| 고교 **after** | **.2642** | .3120 | 1.00% | 1.44% | 23.95 | 6.50 | 3.40 | 64.49 |
| KBO before | .2704 | .2835 | 2.60% | 3.35% | 20.65 | 1.80 | 4.75 | 65.76 |
| KBO **after** | **.2709** | **.3270** | **2.55%** | 3.49% | **19.25** | **7.70** | 4.75 | 65.78 |
| MLB before | .2652 | .2685 | 3.60% | 4.41% | 17.95 | 0.45 | 5.25 | 67.65 |
| MLB **after** | **.2529** | **.3130** | **3.20%** | 4.36% | **18.55** | **8.05** | 4.75 | 68.32 |

- 밴드 판정: **KBO** BB 6.0~9.5% ✓(7.70) · 타율 .250~.285 ✓(.2709) · HR/PA 1.8~3.2% ✓(2.55) · K 17~24% ✓(19.25) / **MLB** BB 6.5~10.0% ✓(8.05) · 타율 .240~.275 ✓(.2529) · HR/PA 2.5~4.2% ✓(3.20) · HR/BIP ≤8% ✓(4.36) · K 18~26% ✓(18.55) / **고교** BB 5.5~9.5% ✓(6.50) · 타율 .245~.290 ✓(.2642) · HR/PA 0.5~1.5% ✓(1.00).
- 고교는 존 비율표가 46차 상수와 동일하므로 실측 15개 지표가 **완전 동일(0-diff)** — 표가 다른 리그만 건드렸다는 증거로 검증에 넣었다.
- KBO 클래스 격차(1,000 PA/클래스): **구자욱 .3020 · 김도영 .3376 > 평균 .2849 > 하위 .2468** · 헛스윙 28.50/29.81 < 33.45 < 38.36 · K% 15.4/15.9 < 18.3 < 23.1 · HR/PA 3.40/4.20 > 3.00 > 1.80 · 배럴% 9.96/16.73 > 8.97 > 5.63 · BB% 6.3~7.6.

### 4) 모바일 390×844 점검 (`assets/styles.css` · `ui/hud-comm.js`)

3화면(타이틀/허브 · RTTS 수비 조준 · 타자 입장 `walkup`)을 390×844로 캡처해 육안 검수(`tmp/task47/shots/`). 가로 스크롤 0 · 버튼 겹침 0 은 그대로였고, 실제 결함 2건만 최소 수정:

1. **`#walkup-bar`(타석 등장 바)가 하단 독 안에 겹침** — `bottom: 76px`(`@media (max-width: 520px)`)이 독 높이(배트 125px · 투구 179px)보다 작아, 중계 줄·힌트 글자와 포개졌다. `.walkup-bar` 기본 규칙 **뒤에** 세로 폰 전용 `bottom: calc(env(safe-area-inset-bottom, 0px) + 186px)` 를 추가(등장 바 하단 658px · 독 상단 719/665px → 여유 7px 이상).
2. **`.matchup`(투수·타자 줄) 한 줄 잘림** — 390px에서 내용 263px > 컨테이너 256px 로 끝(`.302`)이 말줄임. 세로 폰에서 `.matchup` 9.4px · `.stam` 30px · `.stam-pct` 10px 로 줄여 247px 로 담고, 379px 이하는 가로 화면과 같은 축약형(`.mu-full` 숨김 · `.mu-short` 표시)으로 전환. 체력 % 글자 크기는 인라인 스타일 → 클래스(`.stam-pct`)로 옮겨 미디어쿼리로 줄일 수 있게 했다(`ui/hud-comm.js`).
- 데스크톱(1280×720) 레이아웃은 무변경. 렌더 경량성: `scene-sync.js`·`rtts-defense.js`·`fielding-play.js` 에 매 프레임 `new THREE.Vector3()`/`Quaternion` **0건**(스크래치 객체 재사용) → 렌더 코드 0줄 변경.

### 5) 불변식 · 검증 (`tmp/task47/verify47.py`)

- 유저 수동 타격 40차 감각 **0-diff**(500타석 before/after · 헛스윙 14.8% · EARLY/LATE 아웃 95.3% · 2루타 9.8% · 홈런 1.8%) · `releaseAiPitch`·`judgeUserSwing`·`swingWindows` 함수 본문 v0.44와 완전 동일.
- 44차 투수(P) 관여율 재측정 **고교 2.45% · KBO 2.74% · MLB 2.25%**(4,000타구 · 허용 1.8~3.8%) · 45차 `FOUL_CHASE_REACT 0.36`·`carryBat`·`rttsRollChance` texas 5.6~6.2% · 46차 `aiBattedBall` 가중치(0.066/0.170/0.160 등) · 43차 `AIM_COMMIT_LOCK 0.25` · 42차 멀티 슬롯 · 41차 `careerStarBatRoll` · 36차 `RTTS_DEF_TUNE` · 폼(마크 3 · `704b38e` · 시그니처 6+5) 전부 무변경.
- `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0 · 모바일 390×844 3화면 가로 넘침/겹침/한 줄 잘림 0.
- 변경 파일(v0.44-stable 대비 7개): `engine/rtts-defense.js` · `engine/gameplay-sim.js` · `ui/hud-comm.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.
- 커밋 + 태그 `v0.45-stable` · 백업 `/workspace/backups/baseball-3d_47th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 SHA-256 일치.

---

## 37. 48차 — 외야 전광판 실시간 동기화(더티 플래그) + 47차 '하단 회색 띠·전광판 1회 말' 원인 규명 (v0.46)

### 1) 배경 — 47차 캡처에서 보인 2건

47차(v0.45) 모바일 스크린샷(`tmp/task47/shots/mobile_aim_390.png` · `mobile_walkup_390.png`)에서 ① 상단 HUD 는 `1회 초 ▲ 수비` 인데 외야 전광판은 `1회 말`, ② 화면 하단에 평평한 회색 띠가 크게 보였다. 두 현상을 추적한 결과 **둘 다 같은 원인**이었다.

- **원인**: `engine/quality-boot.js` 메인 루프는 `if (S.paused) { lastT = now; perf.frameAcc = 0; return; }` 로 **일시정지 중에는 `render(now)` 를 호출하지 않는다**. 47차 캡처 스크립트는 `startMode(...)` 로 상태를 바꾼 뒤 `S.paused = true` 로 두고 `updateHUD()` 만 불렀기 때문에, 화면에는 **직전 프레임(타이틀 화면 카메라)** 이 그대로 남았다.
  - 타이틀 카메라(`computeCameraGoal` 의 `titleActive` 분기)는 홈 뒤 74m·높이 22m 에서 필드를 내려다본다. 이 시점에서 화면 하단 78~100% 는 홈 쪽 그랜드스탠드의 **지붕 상면**(`Bsteel` 지붕 상면 스트립, `MeshLambertMaterial` 색 `0x8a95a2` = `colors.roof`, y 15.65~16.42m, z −32~−42m)이다 — 레이캐스트로 확인. 지면이 끊긴 것이 아니라 **평평한 지붕 윗면**이었다.
  - 전광판 텍스처도 타이틀 시점의 `startMode('bat')` 기본값(1회 말 · 0:0) 그대로였다. `paintScoreboard()` 의 초/말 표기(`S.half === "bottom" ? " 말" : " 초"`) 자체는 정상.
- 실제 게임 카메라(타석 뒤 1.4m · RTTS 3인칭)에서는 지붕 상면이 시야에 들어오지 않는다 → **실프레임 캡처(정지 아님)에서 회색 띠 0**.

### 2) 수정 (`engine/core-scene.js` · `engine/quality-boot.js`)

- **`scoreboardKey()` 신설** — 전광판에 실제로 그려지는 값만 키로: `S.runs.home:away : S.inning : S.half : TEAMS.home.name|TEAMS.away.name|팀색|팀색 : currentStadiumId`. 기존 키(점수·이닝·초/말)에는 팀이 없어 **같은 점수·이닝·초/말로 팀만 바뀌면(커리어 팀 교체 등) 팀 이름이 갱신되지 않던 결함**을 닫았다(`careerUpdateTeamChrome` 의 `lastScoreKey = ""` 는 그대로 둠).
- **더티 플래그** — `let scoreboardPaintCount = 0, scoreboardDirty = false;` · `paintScoreboard()` 첫 줄에서 `scoreboardPaintCount++` · `updateScoreboard3D()` 는 키가 다를 때만 `paintScoreboard()` 후 `scoreboardDirty = true` (변화 없는 프레임 재그리기 0회).
- **일시정지 중 더티 1프레임 렌더** — `render()` 끝에서 `scoreboardDirty = false`(캔버스 → GPU 텍스처 업로드 완료), 루프의 `S.paused` 분기는 `if (scoreboardDirty) render(now);`. 새 메시·텍스처 0 → 추가 드로우콜 0.
- 구장 재건(`stadiumDisposeRoot` · `buildFieldAndStadium` · `setupScene`)에서 `scoreboardDirty = false` 리셋.

### 3) 검증 (`tmp/task48/verify48.py`)

- **텍스트(fillText 기록)**: 1회 초 → **1회 말**(재그리기 1회 · `['1회 말','KBO','NIGHT GAME','LIONS','0','EAGLES','0',':','vs','KBO LEAGUE · NIGHT GAME']`) → **0:0 → 2:1**(LIONS 2 / EAGLES 1) → **2회 초** → **팀 교체 KIA/두산**(같은 점수·이닝·초/말에서도 1회 재그리기) → 복원 1회.
- **더티 플래그**: 재그리기 직후 `true` → 렌더 1회 후 `false`. 변화 없는 프레임 재그리기 0회(정지 상태 2회 연속 + 라이브 30프레임 매 프레임 `updateHUD()`·`render()` 0회).
- **실프레임 캡처 6장**: `after_mobile_390_top1.png`(1회 초 0:0) · `after_mobile_390_bot1_score.png`(1회 말 LIONS 2 : 1 EAGLES) · `after_desktop_1280.png`(2회 초 2:1) · `after_mobile_land_844.png`(RTTS 수비 1회 초 · 844×390) · `after_mobile_390_aim_real.png` · `after_desktop_1280_aim.png`. 하단 회색 띠 픽셀 비율: 47차 정지 스냅샷 0.45 / 0.95 → 48차 실프레임 0.00~0.01.
- **드로우콜**: 고정 카메라·동일 상태 159콜 / 113,540트라이 before = after (추가 0, 허용 ≤2).
- **불변식**: `gameplay-sim`·`rtts-defense`·`fielding-play`·`poses-anim`·`scene-sync`·`objects-camera`·`ui/hud-comm`·`rtts-chance-highlight` 0-diff · `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0.
- 변경 파일 5개: `engine/core-scene.js` · `engine/quality-boot.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.
- 커밋 + 태그 `v0.46-stable` · 백업 `/workspace/backups/baseball-3d_48th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 SHA-256 일치.

---

## 38. 50차 — 수비(fld) 스텟 해금형 특수 송구: 점프 스로우 · 앉아서(무릎) 송구 (v0.47)

> 사용자: **"나중에 수비 스텟 많이 올라가면 사용되게 해줘"** · **"그 앉아서 송구도 동일하게 적용해줘"**
> 변경 파일 9개: `engine/throw-styles.js` · `engine/rtts-chance-highlight.js` · `engine/rtts-defense.js` · `engine/test-hooks.js` · `ui/career-hub.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — 새 3D 메시·텍스처 0.

### 1) 해금 규칙 — `engine/throw-styles.js` §3 (커리어 내 선수 전용)

`SPECIAL_THROW_FLD = { unlock: 75, master: 85, max: 99 }` · `JUMP_FLD` · `KNEEL_FLD` · `specialThrowFldTier(fld)`(0/1/2) · `specialThrowFldBadge(fld)` · `jumpThrowFldChance(fld)` · `jumpThrowFldDist(fld)` · `kneelThrowFldTune(fld)` · `throwerCareerFld(c)`.

| fld | 등급 | 배지 | 점프 스로우 (`reverse \|\| backhand` 깊은 타구) | 앉아서(무릎) 송구 |
|---|---|---|---|---|
| 0~74 | 잠김(0) | `🔒 점프·무릎 송구 (수비 75+)` | **0%** — 기본기 송구(쓰리쿼터/숏암/사이드암) | 잠금 — 기상이 끝난 뒤 **서서** 기본기 송구(fromGetup 0.34초·×0.98) |
| 75~84 | 해금 Lv.1(1) | `✨ 점프·무릎 송구 해금` | **0.22~0.40 선형** (75→0.22 · 80→0.32 · 84→0.40) · 거리 **22m+** | 기존 무릎 송구 그대로 — 내야 0.30초 · 외야 0.36초 · 송구 계수 ×1.06 |
| 85~99 | 마스터 Lv.2(2) | `🔥 점프·무릎 송구 마스터` | **0.45~0.72 선형** (85→0.45 · 92→0.585 · 99→0.72) · 거리 **18m+** | 강한 무릎 릴리스 — 윈드업 ×0.94→0.84 · 송구 계수 ×1.03→1.10 (85: 0.282초·×1.092 / 92: 0.267초·×1.129 / 99: 0.26초·×1.166) |

- **적용 대상 판별 `throwerCareerFld(c)`** — `ctx.fld`(검증용 명시) 우선 · `ctx.isPlayer === false` 면 AI/비커리어 · 아니면 `S.careerOn && S.career.stats && S.mode === "rtts" && c.idx === rttsMyIdx()` 로 자동 판별. 투수 커리어처럼 `fld` 스텟이 없으면 기준값 60(잠김).
- **`pickThrowStyle`**: 점프 스로우 분기를 `dist >= jumpDist && (c.reverse || c.backhand) && r0 < jumpChance` 로 교체. `careerFld == null`(비커리어·AI)이면 `jumpChance = lg.special`(0.08/0.18/0.40) · `jumpDist = 22` 그대로 → **0-diff**. 다른 분기(피벗·급함·쇄도 등)의 `lg.special` 항은 손대지 않음.
- **무릎 송구 해금 `rttsKneelThrowSkill()`** (`engine/rtts-chance-highlight.js`) — 기존 `kneelThrowUnlocked`(훈련 진행도 100%) 대신 `rttsKneelThrowTier() >= 1`(`specialThrowFldTier(S.career.stats.fld)`). 호출부(rttsOnAirCatch · rttsOnGroundPick · rttsBeginKneelThrow · rttsBeginGetupPreciseAim · rttsThrowInput · rttsFinishGetup)는 그대로라 잠김(fld<75)이면 자동으로 기상 후 기본기 송구 경로로 빠진다.
- **무릎 릴리스 배율** (`engine/rtts-defense.js` `rttsStartThrow` kneelThrow 분기) — `kneelThrowFldTune(S.career.stats.fld)` 의 `windupMul`·`factorMul` 을 기존 `windup = inf ? 0.30 : 0.36` · `factor = 1.06` 에 곱한다(전송 최소 0.26초 하한 `RTTS_TRANSFER_MIN` 그대로 → fld 99 인필드 0.26초).

### 2) 커리어 UI — `ui/career-hub.js` · `assets/styles.css`

- **📊 내 스텟 카드**(`#hub-stats-card`, 야수만): 수비 바 아래 한 줄 배지 `#hb-throw-badge` — `🔒 점프·무릎 송구 (수비 75+)` / `✨ 점프·무릎 송구 해금` / `🔥 점프·무릎 송구 마스터` + 오른쪽 `수비 75+ 해금` 또는 `점프 n% · 무릎 Lv.x`. (`careerThrowFldInfo` · `careerThrowBadgeHtml`)
- **⚡ 특수 기술 카드**(`#hb-special-card`, 훈련 탭): 옛 '앉아서 송구' 훈련 진행도·슬롯 버튼(`#hb-kneel-train`)을 제거하고 **수비 해금 안내 카드**로 교체 — 배지 · 현재 수치(`#hb-throw-state` 예: `수비 90 · 마스터 Lv.2`) · 점프 확률/거리 · 무릎 윈드업·송구 계수 표시. 기존 저장 필드(`kneelThrowProg`·`kneelTrainSessions`·`skills`)와 `careerKneelState/Train/EarnSession` 은 옛 세이브 호환용으로만 남김(해금에는 미사용).
- `test-hooks.js`: `__BB.throw32.fld(fld)`(등급·배지·확률·거리·무릎 배율) · `__BB.throw32.kneelTier()` · `__BB.rtts30.getup().kneelTier`.

### 3) 검증 (`tmp/task50/verify50.py`)

- **점프 스로우 결정론 스윕**(fld `throw32.fld` + `pickThrowStyle` 1,000표본): fld 50·70·74 = **0%** · 75/80/84 = **22/32/40%** · 85/92/99 = **45/58.5/72%** · 경계 rnd 0.3199→jump / 0.3200→not jump · 거리 문턱 18m는 Lv.2만(84는 18m 0% · 85는 18m 45%) · `reverse||backhand` 없으면 fld 99도 0% · 외야(`inf:false`)는 overhand.
- **실제 `rttsStartThrow` 경로**(커리어 SS · 1루 목표에서 멀어지는 역동작 이동 · 거리 23.2m · 600회): fld 60 → 점프 **0.0%** · 75 → **20.5%** · 99 → **70.7%** (기대 22%·72% 범위).
- **실제 RTTS 다이빙 포구**(SS · 정밀 송구 OFF/ON · 예약 송구 경로 포함): fld 60·74 → pending 후 기상 완료(≈57프레임) 뒤 **서서** 기본기 송구(kneelThrow false · 0.34초 · ×0.98 · seated false) · 75·84 → **무릎** 0.30초·×1.06 · 85 → 0.282초·×1.0918 · 92 → 0.267초·×1.1289 · 99 → 0.26초·×1.166. 정밀 ON: fld 60은 `fromGetup` 레티클(kneelThrow false·기상 진행 0.96→0.76), 75·99는 `kneelThrow` 레티클(기상 0.96 고정) → 확정 후 같은 무릎 배율.
- **비커리어·AI 0-diff**: 그리드 32,400건(3리그 × inf × 12거리 × reverse/backhand × 3상황 × 50 rnd) before(v0.46)=after 완전 동일 · 비커리어 내 선수·커리어 속 AI 야수 점프율 before=after 0.18 그대로 · 커리어 내 선수만 0.18 → 0.72 · 비커리어 무릎 송구 before=after(잠김) · `fielding-play.js`(AI 다이빙 스톱 앉은 채 송구)·`poses-anim.js`·`scene-sync.js` 0-diff.
- **UI 캡처**(390×844): `shots/career_fld60_locked_390.png`(🔒 배지) · `shots/career_fld90_master_390.png`(🔥 배지 + `점프 55% · 무릎 Lv.2`) · `shots/career_fld90_special_390.png`(특수 기술 카드). 배지 한 줄 유지 · 넘침 0 · 가로 스크롤 0 · 새로고침 후 유지 · 패치노트 모달 v0.47.
- 총 **87 PASS · 0 FAIL** (static 29 · jump_fld 26 · kneel_fld 18 · ui 13 · regress 1).
- **불변식**: 33차 점프 스로우 팔꿈치 교정(0.34~0.535m · 73°~140°) · 48차 전광판 더티 · 47차 `AI_PITCH_ZONE_TUNE` · 46차 `aiBattedBall` · 45차 `FOUL_CHASE_REACT 0.36`·`carryBat` · 44차 `pComeR`/`pDiveR` · 43차 `AIM_COMMIT_LOCK 0.25` · 42차 멀티 슬롯 · `releaseAiPitch` 0-diff — 전부 무변경. `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0.
- 커밋 + 태그 `v0.47-stable` · 백업 `/workspace/backups/baseball-3d_50th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · 변경 파일 SHA-256 일치.

---

## 39. 51차 — 슬로우 모션 팔·다리 속도 동기화 + 정밀(레이저) 송구 MLB 훈련 해금 (v0.48)

> 사용자: **"그 속도 느려질때 팔 다리 움직이는 속도도 느려졌으면 좋겠어"** · **"MLB가면 뭐 그 훈련기회 사용해서 풀 수 있게 바꾸자, 그 전까지는 레이저 송구 그런거 안하고 그냥 송구로만"**
> 변경 파일 12개: `engine/game-loop.js` · `engine/gameplay-sim.js` · `engine/scene-sync.js` · `engine/rtts-defense.js` · `engine/rtts-chance-highlight.js` · `engine/test-hooks.js` · `ui/career-core.js` · `ui/career-hub.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — 새 3D 메시·텍스처 0.

### 1) 슬로우 모션 팔·다리 속도 동기화 — 애니메이션 시계 `S.animNow` / 누적 지연 `S.animLagMs`

- **원인**: `engine/game-loop.js` `tick()` 은 `dt = dt * S.timeScale` 로 물리·시뮬레이션만 ×0.16으로 늘렸지만, `syncEngine(now)` 은 벽시계 rAF `now` 와 `(now − engLastNow)` 로 자세를 만들었다. 그래서 `poses-anim.js` 의 `T = opts.now`(유휴·레디 숨쉬기, `wait_catch` 흔들림, `runPhase == null` 기본 위상)와 `scene-sync.js`/`rtts-defense.js` 의 `runPh += dt*freq`·크로스페이드·방향 보간·`poseCrouch` 숨쉬기가 슬로우 중에도 1.0배속으로 펄떡였다.
- **`engine/game-loop.js` `tick()`**: `_ts !== 1` 이면 `dt *= _ts` 와 함께 `S.animLagMs += (_rawDt − dt) * 1000` (ms). `_ts === 1` 이면 아무 일도 없다(0-diff).
- **`engine/gameplay-sim.js`**: `S.animLagMs: 0` · `S.animNow: 0` 신설. `startMode` 리셋 블록에서 `S.animLagMs = 0; S.animNow = 0;`.
- **`engine/scene-sync.js` `syncEngine(now)`**:
  - `dtA = (_tsA === 1) ? dt : dt * _tsA` · `aNow = (_tsA === 1 && !(S.animLagMs > 0)) ? now : now − S.animLagMs` · `S.animNow = aNow`.
  - `syncFielders(aNow, dtA)` · `syncPitcher(aNow, dtA)` · `syncCatcherAndUmp(aNow, dtA)` · `syncBatter(aNow, dtA)` · `syncRunners(aNow, dtA)` · `syncBallAndTrail(now, dtA)`(공 스핀 시각만) — 캐릭터 자세·달리기 위상·크로스페이드·몸 회전은 전부 `aNow`/`dtA` 로 통일.
  - `syncAimZone(now)` · `syncOverlays(now, dt)` · `drawFxOverlay(now)` · `fovKick`/`camPunch` · `updateCamera(S.rttsAim ? _rawDt : dt)` — HUD·조준 레티클·카메라 등 반응성 영역은 벽시계 그대로.
  - `syncAnimDtFloor` — 기존 `Math.max(0.008, dt)` 최소 클램프가 ×0.16 의 `dtA`(60fps 0.00267)를 덮어 속도 측정(`spdNow`)이 3분의 1로 낮아지던 것 방지: 평시 0.008(기존 그대로) · `_tsA < 1` 일 때만 0.0005.
  - 슬로우 중 이중 감속 0: `rttsAimTick` 의 `am.arm += rawDt * PRECISE_THROW_TS / AIM_ARM_DUR`(0.16/0.42 = 0.381/s)는 기존 그대로 — 조준 중 송구 준비 포즈는 `opts.arm` 만으로 구동되므로 추가 곱셈 없음. 기상 중 정밀 송구(fromGetup)의 기상은 30차 설계대로 실시간(rawDt) 유지.

| 실측 (1프레임 관절 방향각 변화 · 같은 애니메이션 위상 · normal 대비 slow 비율) | 달리는 야수 | 달리는 주자 | 포수 | 투수 | 송구 준비 중인 내야수 |
|---|---|---|---|---|---|
| before v0.47 | 1.55 | 1.00 | 1.00 | 1.00 | 0.160 |
| **after v0.48** | **0.161** | **0.159** | **0.160** | **0.160** | **0.160** |

### 2) 정밀(레이저) 송구 해금 — MLB 훈련 (커리어 전용 게이트)

- **단일 게이트(`engine/rtts-defense.js`)**: `PRECISE_TRAIN_NEED = 3` · `rttsPreciseState()` → `{ locked, league, train, need, unlocked, canTrain, why }` · **`rttsPreciseThrowEnabled()`**.

| 상태 | 정밀 송구 | 근거 |
|---|---|---|
| 비커리어 `!S.careerOn` ('바로 한 판') | `S.preciseThrow` ON/OFF 토글 그대로 (0-diff) | `rttsPreciseState().locked = false` |
| 커리어 고교(`hs`) · KBO(`kbo`) | **잠김** — 일반 송구만 · 레이저 0 · 슬로우 0 · 훈련 불가 | `locked: true, canTrain: false` |
| 커리어 MLB 미해금 (`preciseTrain < 3 && !preciseUnlocked`) | **잠김** — 훈련 탭에서 −1pt × 3회 | `canTrain: true` |
| 커리어 MLB 해금 (`preciseUnlocked \|\| preciseTrain >= 3`) | `S.preciseThrow` 토글대로 동작 | `locked: false` |

- **진입 경로 전수**: `rttsOnAirCatch`(공중 예약·기상 중) · `rttsOnGroundPick`(땅볼 예약·기상 중) · `rttsBeginKneelThrow` · `rttsBeginGetupPreciseAim` · `rttsThrowInput`(즉시 송구) · `rttsFinishGetup`(기상 후 예약, `rtts-chance-highlight.js`) → 모두 `rttsPreciseThrowEnabled()`. 최종 관문으로 `rttsAimBegin` · `rttsBeginGetupPreciseAim` 첫 줄에서도 같은 게이트를 검사.
- **저장값 불변**: `S.preciseThrow`(localStorage `baseball3d_v26_precise_throw`)는 절대 덮어쓰지 않는다 — 커리어 잠김은 게이트로만 막고 MLB 해금 시 저장값 그대로 부활. `preciseThrowSet` 은 `!rttsPreciseThrowEnabled() && S.rttsAim` 이면 진행 중 조준 취소.
- **레이저 연출 0**: 조준을 타지 않으므로 `play.throwGrade`/`throwAcc` 는 null → `fielding-play.js` 의 `throwGrade === "perfect"`(구속 ×1.10 · '정확한 송구!' 콜아웃 · `laser_throw` XP) · `preciseFx`/`preciseImpact` · 악송구 분기 모두 0회.
- **세이브 필드(`ui/career-core.js`)**: `newCareer` 에 `preciseTrain: 0, preciseUnlocked: false` · `careerSanitize` 마이그레이션(옛 세이브 0/false, 3 이상이면 자동 해금) · `CAREER_PRECISE_TRAIN_NEED = 3` · `CAREER_PRECISE_TRAIN_COST = 1` · `careerPreciseState(c)` · `careerPreciseTrain(c)` — MLB만 −1pt, 3회째 `preciseUnlocked: true` + 배지 '정밀 송구 해금'. 슬롯(42차) 은 커리어 JSON 전체를 저장하므로 슬롯별 독립.
- **UI (`ui/career-hub.js` · `assets/styles.css`)**: 훈련 탭 ⚡ 특수 기술 카드 안 `#hb-precise-row` — `🔒 정밀(레이저) 송구 · MLB 승격 후 훈련 가능`(비활성 `🔒 잠김`) / `정밀(레이저) 송구 훈련 n/3` + 진행 핍 + `🎯 훈련하기 (-1pt)`(`#hb-precise-train-btn`, `data-precise-train`) / `🔥 정밀(레이저) 송구 해금 완료`. 투수 커리어는 별도 `#hb-precise-card`. RTTS HUD 칩 `#rtts-precise-toggle` 은 `preciseThrowSyncUI()` 가 잠김 시 `🔒 정밀 송구 (MLB 훈련)` + `.locked` 로 표시하고, 클릭하면 `rttsPreciseState().why` 안내 토스트만(토글 무시). `_ptUiKey` 캐시로 변경 시에만 DOM 기록(매 프레임 호출은 `syncRttsDefChip` 경유).
- **테스트 훅(`engine/test-hooks.js`)**: `__BB.slow51` `{ lag, animNow, animClock, dtFloor, preciseState, preciseEnabled, preciseUiKey }` · `__BB.career.preciseState/preciseTrain`.

### 3) 검증 (`tmp/task51/verify51.py`)

- **slow_sync**: 위 표 5종(달리는 야수·달리는 주자·포수·투수·송구 준비 중 내야수) 각속도 비율 0.14~0.18 · before 대비 개선 · `S.animNow` 진행률 0.160 · `am.arm` 0.381/s(= 0.16/0.42, 이중 감속 0) · 평시(ts=1) 뜬공 110프레임 + 땅볼 90프레임 체크섬 before = after 완전 동일.
- **gate**: 커리어 hs·kbo 잠김(일반 송구 · aim null · timeScale 1 · throwGrade null · preciseFx 없음) · MLB 미해금(0/3·1/3) 잠김 → 훈련 3회(trainPts 3→2→1→0 · preciseTrain 0→1→2→3) → 해금 → aim 진입 · ×0.16 · 팔다리 0.16× · 비커리어 토글 0-diff(before 와 동일).
- **save_ui**: 새로고침 후 해금 유지 · 슬롯별 분리(슬롯 A MLB 해금 / 슬롯 B 고교 잠김) · 허브 카드 텍스트 5상태 · HUD 칩 잠김/해금 · 390×844 캡처 · 패치노트 v0.48.
- **불변식**: 50차 fld 해금형 점프·무릎 송구 · 48차 전광판 더티 · 47차 `AI_PITCH_ZONE_TUNE` · 46차 `aiBattedBall` · 45차 `FOUL_CHASE_REACT 0.36`·`carryBat` · 44차 `pComeR`/`pDiveR` · 43차 `AIM_COMMIT_LOCK 0.25` · 42차 멀티 슬롯 · 33차 점프 팔꿈치(0.34~0.535m · 73°~140°) · `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0.
- 커밋 + 태그 `v0.48-stable` · 백업 `/workspace/backups/baseball-3d_51st_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · 변경 파일 SHA-256 일치.

---

## 40. 52차 — 타구 비거리(m) 표시 첫 착지·아웃 시점 고정 (v0.49)

> 사용자: **"그 공 거리 m 로 해주잖아? 그거 땅에 닿으면 딱 멈추게 해줘"** · **"아웃되거나"**
> 변경 파일 6개: `engine/gameplay-sim.js` · `engine/fielding-play.js` · `engine/scene-sync.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — 새 3D 메시·텍스처 0 · 타구 물리 0-diff.

### 1) 원인

- `engine/scene-sync.js` `syncOverlays()` 비거리 칩(`#met-dist`)이 매 프레임 `Math.hypot(b.x, b.z)` 재계산 → 공이 땅에 닿아 굴러가거나, 야수가 잡아 아웃이 되거나, 송구로 베이스에 날아가는 동안 숫자가 계속 뛰었다.
- `engine/fielding-play.js` `updatePlay()` `ground` 단계에서도 `play.maxDist` 가 계속 갱신됐다.

### 2) 수정

- **`engine/gameplay-sim.js` `startBattedBall()`**: `S.play.landDist: null` 신설 — 첫 착지 순간 거리 고정값.
- **`engine/fielding-play.js` `updatePlay()`**: 공기 중 종료 4경로에서 첫 순간 1회만 `play.landDist = dNow` 기록 — ① 담장 직격(`wallHit`) ② 파울 관중석 착지(`foulStands`) ③ 파울 첫 착지(`b.y <= 0.14` foul) ④ 페어 첫 땅 착지(`bouncePos`). `ground` 단계의 `if (dNow > play.maxDist) play.maxDist = dNow;` 제거(굴러가는 동안 maxDist 불변).
- **`engine/scene-sync.js`**: `metricsState.frozenDist: null` 신설 · `onBattedBallFx()` 에서 새 타구마다 `null` 리셋 · `syncOverlays()` 비거리 칩은 `frozenDist` 가 있으면 그 값을, 없으면(공이 공중에 살아 있을 때만) `Math.hypot(b.x, b.z)` 를 표시. 고정 우선순위: `play.landDist`(첫 땅·파울·관중석·담장) → `play.caught`(`play.catchDist`, 공중 포구 아웃·파울 플라이 아웃) → `play.hr`(`play.hrDist`) → 그 밖의 공중 종료(`play.maxDist` 안전망). 표시 갱신을 숨김 판정보다 먼저 실행해 아웃·종료 프레임에서도 고정값이 반영된다.

### 3) 검증 (`tmp/task52/verify52.py` · `verify52.result.json`)

- ① 땅 착지 안타(43m/s·7°·12°): 착지 순간 `landDist` 30.67 → 칩 31m 고정, 이후 16.37m 더 굴러가고 126프레임 송구까지 칩 변화 0 · `maxDist` 30.673 불변.
- ② 플라이 아웃(40m/s·32°): 포구 순간 `catchDist` 58.76 → 59m 고정, 이후 22.09m 송구 174프레임 변화 0.
- ③ 파울 착지(36m/s·5°·55°): 18m 고정 후 21.58m 굴림에도 변화 0 · 파울 플라이 아웃(30m/s·55°·16°): 30m 고정 후 변화 0.
- ④ 홈런 2건(60m/s·30° / 62m/s·27°): `hrDist` 124m·126m 즉시 고정, 담장 밖 149~176프레임 변화 0.
- ⑤ 다음 타구 시작: `frozenDist` 리셋 → 칩 1→2→3…36m 다시 상승.
- 회귀: `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0.
- 릴리스: 커밋 + 태그 `v0.49-stable` · 백업 `/workspace/backups/baseball-3d_52nd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 41. 53차 — 로딩 화면 인게임 HUD 깜빡임(FOUC) 제거 (v0.50)

> 사용자: **"로딩 화면에 개임 화면 잠깐 뜨는거 맘에 안들어 안뜨게 해줘"**
> 변경 파일 4개: `index.html` · `engine/quality-boot.js` · `data/patch-notes.js` · `ARCHITECTURE.md` — 게임 로직·물리·3D·`assets/styles.css` 0-diff.

### 1) 원인

- `index.html` 의 `<body>` 에 초기 `class="title-mode"` 가 없었다 → 외부 스크립트 15개(Three.js 포함)가 로드·실행되고 `boot()` 의 `enterTitle()` 이 `title-mode` 를 붙이기 전까지 인게임 HUD(`.top-ui` 점수판 `LIONS 0 - 0 EAGLES` · `1회 말` · 타자/투수/수비 탭 · `#dock-bat` · `#perf-tools` 등)가 그대로 그려졌다.
- `assets/styles.css` 가 도착하기 전 첫 페인트에도 인라인 스타일이 없어 HTML 원문이 그대로 노출될 수 있었다.

### 2) 수정

- **`index.html`**
  - `<head>` 에 초경량 **Critical Inline CSS** 추가(외부 CSS보다 먼저):
    - `html, body { margin:0; width:100%; height:100%; background:#061320; overflow:hidden; }`
    - `body:not(.boot-ready) #app { visibility: hidden; }` — 부팅 첫 렌더 전까지 `#app`(HUD·타이틀·캔버스) 전체 비표시.
    - `body.title-mode .top-ui, body.title-mode #perf-tools, #metrics, #callout, #banner, #dock-bat, #dock-pitch, #pause-overlay, #modal, #rtts-*, #career-result, #fx, #hl-badge, .hl-sim-cover { display:none !important; }` — `styles.css` 의 title-mode 숨김 목록과 동일한 부분집합.
  - `<body class="title-mode">` — HTML 파싱 첫 순간부터 인게임 HUD가 title-mode 로 숨겨진다.
  - 타이틀 패치노트 버전 표기 `v0.49` → `v0.50` (버튼 · 모달 부제).
- **`engine/quality-boot.js` `boot()`**
  - 루프 안 첫 `render(now)` 직후 1회 `revealBoot()` → `document.body.classList.add("boot-ready")`. 그 전까지 `#app` 은 `visibility:hidden`, 화면에는 `#061320` 배경만 보인다.
  - `requestAnimationFrame` 이 없는 환경에서는 `else revealBoot()` 로 즉시 공개(영구 숨김 방지). `S.paused` 분기·`scoreboardDirty` 1프레임 렌더(48차)·FPS 자동 하향 로직은 무변경.
  - `enterTitle()`/`leaveTitle()`/`startMode()` 경로는 수정 없음 — `body.title-mode` 가 처음부터 붙어 있어 `boot()` 중 `startMode("bat")` 구간에도 HUD가 한 프레임도 보이지 않는다.

### 3) 검증 (`tmp/task53/verify53.py` · `verify53.result.json` · `verify53.log`)

- **대조군(수정 전 HEAD v0.49, `tmp/task53/before`)**: `three.min.js` 4초 지연 중 `.top-ui·#scorebug·#dock-bat·#perf-tools` 표시 · 스크린샷 3,926색(HUD 그려짐) · CSS 2.5초 지연 첫 페인트도 HUD 노출 · 정상 로드 rAF 68~74ms 에 HUD 노출 2프레임.
- **수정 후(v0.50)**: 같은 지연에서 `#app visibility:hidden` · HUD 표시 0 · 스크린샷 단일색(`#061320`/`#04101b`) · CSS 2.5초 지연 첫 페인트도 단색 배경만 · 정상 로드 rAF+MutationObserver **HUD 노출 0프레임** · `boot-ready` 는 첫 렌더 프레임 뒤(4~239프레임) 1회 · `boot-ready` 전 타이틀 노출 0.
- **전환**: `바로 한 판 → 타격` → `.top-ui·#scorebug·#dock-bat·#perf-tools` 표시 · `title-mode` 해제 · 타이틀 숨김 / `exitToTitle()` → `title-mode` 재진입 · HUD 다시 숨김 / `커리어 시작` → 커리어 허브(타이틀 숨김) → `핵심 경기 시작` → RTTS 인게임 HUD 표시.
- **회귀**: `verify17_fly.py` **FAILS 0** · pageerrors 0 · consoleErrors 0 · esprima 0 · `scope_check.py` unresolved 0. (index.html 인라인 `<script>` 블록 2개 모두 OK — `check_esprima_blocks.py` 의 2번 블록은 HTML 주석 안 `<script>` 문자열을 잡는 기존 정규식 아티팩트.)
- **릴리스**: 커밋 + 태그 `v0.50-stable` · 백업 `/workspace/backups/baseball-3d_53rd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · 변경 파일 SHA-256 일치.

---

## 42. 54차 — 투수 체력 하한 해제·현실적 불펜 교체 + ABS 마커 반투명 단순화 + 파울 ABS 표시 (v0.51)

> 사용자: **"9이닝 완투 못하는데 당연한거니까 하한 풀고 교체 하게 하고"** · **"그 볼이랑 스트라이크 어디 왔는지 ABS에 그려놓는거 있잖아 좋긴 한데 좀 투명하고 단순하게 해줘 그 공 오는게 안보여"** · **"그리고 그 파울 이었던 공도 ABS에 그려줘"**
> 변경 파일 10개: `engine/app-shell.js` · `engine/gameplay-sim.js` · `engine/fielding-play.js` · `engine/rtts-chance-highlight.js` · `engine/rtts-defense.js`(주석) · `engine/scene-sync.js` · `engine/test-hooks.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`.

### 1) 투수 체력 하한 해제 + 현실적 불펜 교체

- **`engine/app-shell.js`**: `ARM_STAM_FLOOR` 40 → **8**(완투 방지용 하한 해제 · 0 아래 음수만 방지) · `PITCHER_HOOK_STAM = 30`(교체 기준) · `PITCHER_SUB_MAX = 3`(경기당 최대 교체) 신설. 기존 소모/회복 공식(`REG_STAM` · `HL_STAM_PER_PITCH` · `HL_STAM_RECOVER`)은 불변.
- **`engine/gameplay-sim.js` 상태**: `S.pitcherSubs {home, away}` · `S.pitcherUsed {home:{}, away:{}}` · `S.bullpenExtra {home:[], away:[]}` · `S.pitcherChangeLog[]` — `startMode()` 에서 전부 리셋.
- **`pitcherOf(teamKey)`** — `teamPitcherCount`/`teamPitcherAt` 로 로스터(`TEAMS[side].pitchers`) + 추가 생성 불펜(`S.bullpenExtra[side]`)을 합쳐 조회(로스터 원본 불변).
- **`maybeSubPitcher(side, opts)` / `subPitcher(side, reason, opts)` / `pickRelieverIdx(side, team, wantSave)` / `addReliefArm(side, team)`**
  - 트리거: 체력 ≤ `PITCHER_HOOK_STAM`(30%) · 8~9회(`MAX_INNINGS - 1`) 1~3점 리드 + 체력 ≤ 82% → `reason: "save"`.
  - 호출: `beginAtBat(sameAtBat)` 맨 앞 `if (!sameAtBat) maybeSubPitcher(fieldingTeam(), {})` + `rttsSimOnePA()` 체력 소모 직후 `maybeSubPitcher(ft, { sim: true })` — 새 타자·새 이닝 진입과 하이라이트 스킵 시뮬을 모두 덮는다.
  - 교체: `S.pitcherIdx[side] = next`(인덱스 단조 증가 · `pitcherUsed` 로 재등판 0) · `S.staminaByTeam[side] = 100` · `S.pitchCount[side] = 0` · `S.pitcherSubs[side]++` · `S.pitcherChangeLog.push({side, inning, half, out, in, stamAt, reason})` · `showCallout("투수 교체", "{팀} · #{num} {new} 등판")` + `commSay("투수 교체! {팀} {old} 내려가고 #{num} {new} 올라옵니다.")` · home 투수 교체 시 `S.selectedPitch` 보정 · `updateHUD()`.
  - 선택 우선순위(`pickRelieverIdx`): 세이브 상황 = CL → SU/RP → 나머지 / 비세이브 = SU·RP·불펜 → (다음이 CL뿐이면 SP) → 나머지. 후보 소진 시 `addReliefArm` 이 이름 풀(`PITCHER_POOL_QUICK`/`HS`/`MLB`, 중복 제외)에서 구원투수 생성(직전 투수 스텟·구종 계승 · `num` 증가).
  - **RTTS 투수(P) 안전장치** — `isUserPlayerPitcher(side)`: `side === "home" && S.mode === "rtts" && S.rttsPos === "P"` 이면 교체하지 않음(유저 본인이 마운드에서 내려가면 플레이가 끝나므로) — 피로 페널티(구속·제구·게이지)만 정상 발동. 그 외(바로 한 판 pitch/bat · 커리어 야수 하이라이트)는 모두 교체 대상이며, '바로 한 판' pitch 에서는 새 구원투수로 유저가 그대로 계속 투구한다.
- **`engine/rtts-chance-highlight.js` `rttsSimOnePA()`**: 시뮬 타석 체력 소모 직후 `maybeSubPitcher(ft, { sim: true })` — 하이라이트 스킵 시뮬 안에서도 불펜 교체 발동(콜아웃 생략).
- **체력 저하 발동**: 35% 이하에서 `ui.pitchBadge` "체력↓" · `batHint` "상대 투수 체력 저하! 구속·변화구↓" · HUD 체력 게이지 색(이미 있던 규칙이 이제 실제로 보인다). AI `stamMul = 0.90+0.10·stam` · `scatterBoost = 1+(1−stam)·1.6` · `brk = (0.85..1.15)·(0.72+0.28·stam)` / 유저 `stamMul = 0.91+0.09·stam` · `gradeScatter +(1−stam)·0.09`, `sc +(1−stam)·0.05`, `gradeBreak ×(0.76+0.24·stam)×(0.75+0.25·stam)` · `gaugeDur = 0.60+0.24·stam` · `gaugeWf = 0.74+0.26·stam`.
- **실측 (`tmp/task54/verify54.py`)**: 같은 시드 500구 대조(체력 100% vs 30%) AI 평균 구속 139.39→129.63 km/h · ax 비율 0.804 · 존 안 비율 0.620→0.592 / 유저 구속 151.0→141.5(×0.937) · 조준점 이탈 ×1.930 · ay ×0.686 · 게이지 0.840→0.672s · 판정 창 1.000→0.818. 자동 지켜보기 9이닝: AI 선발 최저 체력 26.7%(하한 8) · 4회 34.3% '체력↓' 배지 · 5회 27%에서 박서준→정우찬 교체(체력 100 · 투구수 0 · 중계) · 재등판 0. 커리어 SS 하이라이트 9이닝: 9회 리드 마무리(정우찬, reason=save) 투입. 커리어 P 봇 9이닝: 강제 교체 0 · 오류 0.

### 2) ABS 마커 단순·투명화 — `engine/scene-sync.js` `drawFxOverlay()`

- before: 어두운 배경 원(alpha 0.66, r+1.7) + 채움 0.40~0.66 + 테두리 2.0~3.0px + 최근 공 글로우(12) + 흰 이중 링(r+4.4) + 흰 테두리 번호(9~11px) → `S.zoneMark` 는 2.4px 링(14→28px) + "STRIKE"/"BALL" 12px 굵은 글씨(어두운 3.2px 외곽선 + 밝은 색) + alpha 0.92.
- after:
  - 자국: 채움 alpha **0.16(이전 공) / 0.24(최근 공)**, 외곽선 **1.3px(0.46) / 1.6px(0.62)**, 글로우·배경 원·이중 링 제거, 번호 **8.5px(0.62) / 9.5px(0.80)** + 미세한 어두운 그림자(2.4)만.
  - 색: `kind === "foul"` → `#fb923c` · `strike` → `#facc15` · `ball` → `#4ade80` (구 `#ffd43b`·`#40c057` 대체).
  - 직전 타석 잔상(`pitchMarksPrev`): 번호 없는 점(원 4.8px · 1.2px · alpha 0.30 / 채움 0.12).
  - **비행 중 감쇠**: `absFlightK = (S.phase === "pitch" && !(S.pitchInfo && S.pitchInfo.crossed)) ? 0.55 : 1` — 자국·판정 링 전체에 곱한다.
  - `S.zoneMark`: `STRIKE/BALL` 텍스트 삭제 · 링은 `(9 + age·7)·vs` px · 1.3px · alpha `0.42 × al × absFlightK`.
- 실측 before→after (1280×720 · `tmp/task54/shots/abs54_before_1280.png` vs `abs54_marks_1280.png`): 채움 평균 알파 238.1→42.3 · 외곽선 최대 255→102 · zoneMark 링 최대 254→59 · 판정 글자 743px→7px · 비행 중/평시 0.58배 · 번호 최대 255→149 · 3색(스트라이크 [252,201,13] · 볼 [70,225,128] · 파울 [250,145,55]).

### 3) 파울 ABS 표시 — `startBattedBall` · `markFoulPitch` · `pushPitchMark(px, py, inZ, kind)`

- **`engine/gameplay-sim.js` `startBattedBall(params)`**: 타격이 공 상태를 바꾸기 전에 플레이트 평면 통과점을 구한다(`S.pitchInfo.crossX/crossY` 가 있으면 그것, 없으면 `pitchCrossPointAt(b)`) → `S.play.crossX/crossY` · `S.play.foulMarked: false`.
- **`pushPitchMark(px, py, inZ, kind)`**: `kind === "foul"` 이면 `{x, y, strike:false, foul:true, kind:"foul"}` 으로 push(기존 strike/ball 에도 `kind` 추가). 9개 캡 · `pitchMarksPrev` 잔상 규칙 동일.
- **`markFoulPitch(play)`**: `play.foulMarked` 가드로 타석/플레이당 1회만 push. `play.crossX/crossY` 우선, 없으면 `S.pitchInfo.crossX/crossY` → `px/py` 폴백.
- **`engine/fielding-play.js`**: `resolveFoulBallInPlay()` 진입 시 `markFoulPitch(play)`(파울 컨택 · 라인 밖 파울 땅볼 · 관중석 파울 모두 이 경로) + `onCatch(idx)` 에서 `play.foulFlyOut` 이면 `markFoulPitch(play)`(파울 플라이 아웃). 페어 타구는 호출 없음.
- 실측: 파울 컨택(launch 12) → foul 마커 (0.0500, 0.8501) = 통과점 · 스트라이크 1 · 다음 투구까지 유지 · `retirePitchMarks` → prev 이동. 라인 밖 파울(foulContact=false, spray 50°) → foul 마커. 파울 플라이(`onCatch`) → foul 마커 + 1아웃. 페어 타구 → foul 마커 0.

### 4) 테스트 훅·검증·릴리스

- **`engine/test-hooks.js`**: `__BB.abs21.marks()`/`prev()` 에 `foul`·`kind` 추가 · **`__BB.stam54`**(consts/stamina/setStamina/subs/idx/used/log/pitchers/baseLen/pitcher/maybeSub/sub) · **`__BB.abs54`**(palette/flightK/markFoul/info/playCross).
- **`tmp/task54/verify54.py` · `verify54.result.json`** — **69 PASS · 0 FAIL**: 체력 하한·피로 물리 9항목 · 교체 단위 14항목 · 전체 경기 3종(바로 한 판 타격 / 커리어 SS 하이라이트 / 커리어 P) · 파울 9항목 · ABS 픽셀 11항목(before/after · 390 모바일) · 회귀.
- 스크린샷: `tmp/task54/shots/abs54_marks_1280.png`(비행 중 3색 + 판정 링) · `abs54_foul_390.png`(390 모바일 파울 포함) · `abs54_pre_1280.png` · `abs54_before_1280.png`.
- 회귀: `verify17_fly.py` 0 FAIL · esprima 0 · `scope_check.py` unresolved 0 · pageerrors 0 · consoleErrors 0.
- 릴리스: 커밋 + 태그 `v0.51-stable` · 백업 `/workspace/backups/baseball-3d_54th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · 변경 파일 SHA-256 일치.

---

## 43. 55차 — ABS 파울 마커 노란색 통일 + ABS 원 크기 소폭 확대·전체 동일화 (v0.52)

- **`engine/scene-sync.js` `drawFxOverlay()` `marksOn` 블록**: `absCol` → `(m.strike || m.kind === "foul" || m.foul) ? "#facc15" : "#4ade80"` (파울 주황 `#fb923c` 제거 · 스트라이크·파울 노랑 · 볼 초록). 반지름은 단일 `markR = 9.4 * ms` 로 통일 — `prevMarks`(구 4.8) · `curMarks`(구 6.2 / 최신 8.0 → +17.5%) · `last` 모두 같은 크기. 투명도·선 두께·번호·게임 로직 0-diff. 정밀 송구 `AIM_DOT_HEX.ok = 0xfb923c` 는 유지.
- **검증**: esprima 0 (engine·ui·data 27파일) · `scene-sync.js` ABS 색 `#fb923c` 잔여 0. **릴리스**: 커밋 + 태그 `v0.52-stable` · 백업 `/workspace/backups/baseball-3d_55th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 44. 56차 — 고척 스카이돔 좌석 색상·시인성 개선 (딥 슬레이트 블루 3톤 + 연속 티어 스트라이프) (v0.53)

- **`data/kbo-stadiums.js` `gocheok-kiwoom`**: `colors.seat` `#8fc7d9` → `#2d455e` · `seats.infield` `[["#2d455e",76],["#385470",14],["#21354a",10]]` · `seats.outfield` `[["#2d455e",78],["#385470",12],["#21354a",10]]` · `seatDetail` 갱신. 다른 9개 구장 0-diff.
- **`engine/core-scene.js` `paintCrowdSeatsDome(preset, zone)` 신규** — `paintCrowdSeats()` 첫 줄에서 `preset.id === "gocheok-kiwoom" || preset.render.dome` 일 때만 분기. 512px(6.5m) 타일: 8줄 연속 가로 티어 스트라이프(세로 좌석 구분선·도트 0) · 줄별 윗면 밝고 아래로 어두운 그라데이션 + 디딤판 그림자 · 톤은 3톤을 2줄(1.6m) 밴드 단위로 저대비 사용 · 6.5m 경계마다 44px(≈0.56m) 세로 계단 통로 1줄 · 위/아래 끝값이 같은 실내 조명 그라데이션(타일 이음매 0).
- **검증**: esprima 0 · pageerrors 0 · 1280 before/after 캡처(`tmp/task56/gocheok56_before_1280.png` / `gocheok56_after_1280.png`, 타석 시점 `gocheok56_before_home.png` / `gocheok56_after_home.png`, 근접 `gocheok56_after_close_1280.png`) · 타일 단독 `tile56_infield.png`·`tile56_outfield.png` 도트/격자 0 · 다른 5개 구장 before/after 픽셀 대조(전광판 영역 외 0px). **릴리스**: 커밋 + 태그 `v0.53-stable` · 백업 `/workspace/backups/baseball-3d_56th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 45. 57차 — 모바일 가로 집중 훈련 실행 버튼 잘림 수정 + 저장소 전체 실명 표기 삭제 (v0.54)

- **원인**: `assets/styles.css` 가로 폰 규칙(29차) `#hub-pane-train.active { grid-template-rows: minmax(0,1fr) auto auto; }` + `.hub-card { overflow:hidden; min-height:0; }` + `.hb-train-grid { flex:1 1 auto; grid-auto-rows:1fr; }` 가 겹쳐, 높이 480px 이하(844×390 · 740×360 · 667×375)에서 훈련 카드가 108.8~138.8px 로 눌리고(내용 175px) 아래줄 **수비·어깨**(`data-run="fld"`)·**선구안**(`data-run="eye"`) `.hb-train-run` 버튼이 카드 밖으로 잘려 눌리지 않았다. 투수(P)는 카드 4개가 49.7~79.7px 로 더 심했다. 세로·데스크톱은 정상.
- **수정(파일 1개? CSS 블록 1개 추가 — `assets/styles.css` 끝, `@media (max-height:480px)` · `#hub-pane-train` 한정)**:
  - `#hub-pane-train.active { overflow-y:auto; overflow-x:hidden; -webkit-overflow-scrolling:touch; overscroll-behavior:contain; touch-action:pan-y; grid-template-rows:none; grid-auto-rows:max-content; align-content:start; align-items:stretch; }` — 행을 내용 높이로 두고 넘치면 pane 세로 스크롤(`max-content` 행이라야 야수·투수 모두 카드가 눌리지 않음).
  - `#hub-pane-train.active > .hub-card { overflow:visible; min-height:0; padding:4px 7px 5px; }` · `.hub-card-title` 11px/3px · `.hb-train-grid { flex:none; grid-auto-rows:auto; gap:3px; }` · `.hb-train-opt` padding 2px 6px(제목 10.5px · 설명 8px) · `.hb-train-run` 19px/8.5px · `.hb-train-pts` 1px 5px · `.hb-train-cur` 3px 6px · `.hb-train-preview` 8px · `.hb-train-note` 7px/1.26 · `.hbs-desc`·`.hbs-prec-desc` 7.5px · `.hbs-precise` margin-top 4px·padding 3px 6px · `.hbs-precise .hb-special-btn` 20px/8.5px.
  - 결과: 844×390 · 740×360 · 667×375 모두 훈련 버튼 4개가 화면 안(SS: y 154.9~226.1 · 카드 148.1px + 특수 기술 119.8px)에 100% 보이고 `elementFromPoint` 적중. 844×390 · 667×375 는 pane 스크롤 0px, 740×360 은 3px. 투수(P)는 4개 카드(훈련 148.1 + 전 구종 89.5 + 특수 기술 92.3)로 pane 이 342px → 301px 스크롤되지만 훈련 버튼 4개는 스크롤 없이 보인다.
- **실명 표기 삭제**: `data/patch-notes.js` 49 · `ARCHITECTURE.md` 26 · `assets/styles.css` 1 · `engine/*.js` 29 · `ui/career-core.js` 1 등 **107건** → `사용자 "…"` · `사용자 원문` · `사용자 제보/요청` · `사용자가` 로 치환, `engine/test-hooks.js` 기본 이름 → `"테스터"`. `git grep -iE`(실명 패턴) **0건** · 패치노트 렌더 텍스트 0건.
- **검증(`tmp/task57/verify57.py`)**: esprima 0 · pageerrors 0 · consoleErrors 0 · 가로 3종 SS·P 훈련 버튼 4개 표시/`elementFromPoint`/실제 클릭(훈련 기회 5→1 · 결과 배너 `집중 훈련 완료`) · 야수 8포지션 844×390 카드 내부 넘침 0 · 세로 390×844·데스크톱 1280×720 before/after 레이아웃 좌표 완전 동일(픽셀 차이 ≤9px 안티앨리어싱 노이즈). 스크린샷 `tmp/task57/shots/train57_*.png`.
- **릴리스**: 커밋 + 태그 `v0.54-stable` · 백업 `/workspace/backups/baseball-3d_57th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 46. 58차 — 내야(SS·2B·3B·1B) 플라이 아웃 빈도 추가 대폭 축소 (v0.55)

- **요청**: 사용자 "유격수 같은 위치에서 플라잉 아웃 나오는 빈도 더 줄여 겁나 재미없네".
- **`engine/rtts-chance-highlight.js` `rttsRollChance()` 내야 분기**:
  - SS·2B·3B(`chasePos`): `texas` 6% → **2%** (`r < 0.02`). `tPiv` 0.15 → **0.11**(피벗 9% 유지) · `tDp` 0.23 → **0.20**(병살 9%, 3B는 0.02~0.20 = 18%) · `tGround` 0.70 그대로(땅볼 50%, 43%→50%) · `tHard` 0.85 → **0.86**(강습 16%) · `tLiner` 1.0 그대로(직선타 14%, 15%→14%) · 팝플라이 0%. **texas + pop 합계 6% → 2%**.
  - 1B(`!chasePos`): `tDp` 0.34 그대로(병살 34%) · `tGround` 0.54 → **0.62**(땅볼 20%→28%) · `tHard` 0.68 → **0.81**(강습 14%→19%) · `tLiner` 0.83 → **0.96**(직선타 15% 그대로) → **팝플라이 17% → 4%**.
- **`engine/rtts-defense.js` `rttsBiasHit()` 내야 폴백**: `hi >= 0.94`(깊은 텍사스 6% + 쉬운 뜬공 22% = 28%) → `hi >= 0.98`(깊은 텍사스 **2%**) · `0.94 ≤ hi < 0.98`(쉬운 뜬공 **4%**, 기존 12~27° 분포 그대로) · `0.80 ≤ hi < 0.94`(낮은 라이너 14%, launch 2~12° · exit 30~42) · `0.56 ≤ hi < 0.80`(강한 땅볼 24%, launch −16~−6° · exit 40~54) · `hi < 0.56`(땅볼 56%, launch −6~8° · exit 23~35, 1B·3B는 28% 낮은 라인드라이브 launch 3~12° — 기존 4~17°에서 하향). 편향 타구 중 launch ≥ 15° 비율 22.8~26.9% → **5.0~5.5%**, 땅볼성(launch < 4°) 36.5~51.3% → **56.4~67.5%**.
- **검증(`tmp/task58/verify58.py` · `probe58_before/after.json`)**: PASS 68 · FAIL 0. `rttsRollChance` 10,000회 × 6포지션 × 4상태 — SS·2B·3B texas 1.7~2.4% · pop 0% · 피벗 8.4~8.9% · 병살 8.6~9.5%(3B 18%) / 1B pop 3.9~4.3% / CF·C before/after 카운트 완전 동일. `rttsBiasHit` 내야 폴백 10,000회 × 4포지션 — launch ≥ 15° 22.8~26.9% → 5.0~5.5%(전체 호출 대비 10.5~12.3% → 2.3~2.5%) · 땅볼성 36.5~51.3% → 56.4~67.5% · 편향 확률 46% 그대로. `rttsChanceBall` 실제 채움률 kind별 전부 240/240(변경 없음). esprima 0 · `scope_check.py` unresolved 0 · `verify17_fly.py` 0 FAIL · pageerrors 0 · consoleErrors 0 · 실명 0건.
- **불변식**: 외야(LF·CF·RF)·포수(C)·투수(P) 분포 0-diff · 타격 물리·AI 볼넷률·투수 관여율(44차)·정밀 송구(39·43·51차)·모바일 가로 훈련 UI(57차) 무변경.
- **릴리스**: 커밋 + 태그 `v0.55-stable` · 백업 `/workspace/backups/baseball-3d_58th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 47. 59차 — 선수 움직임 자연화 1라운드: 송구 모션 C1(PCHIP) 보간 + 중간 키프레임 보강 (v0.56)

- **요청**: 사용자 "한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게" · 추가 지시 "특히 송구에 집중해서 해봐".
- **범위**: `engine/poses-anim.js` 송구 계열(throw · ground_throw · throwSpecialPose · throw_seated) 보간·키프레임 + `engine/rtts-chance-highlight.js` 포수 도루 저지 송구 팔로우스루 + `engine/scene-sync.js` 포수 전환 크로스페이드. 새 3D 메시·머티리얼·드로우콜 **0**(`new THREE.` 추가 0건).
- **① 보간 엔진 — `kf()`(키마다 기울기 0 인 구간 smoothstep) → `kfS()` PCHIP(C1) + 릴리스 가드**:
  - `kfGw(t, keys, g0, g1)` 신규: `t ≥ 1.0` → `kfS`(릴리스 뒤) · `t ≥ g1` → `kf`(기존과 완전 동일) · `t ≤ g0` → `kfS` · 사이는 `smooth` 가중 블렌드(양끝 도함수 0 → C1). 래퍼 `kfG`(g0 0.50·g1 0.74, throw/ground_throw) · `kfGs`(0.47·0.67, throw_seated sp) · `kfGu`(0.15·0.50, ground toss/flip 의 `u=(gp-0.48)/0.52`).
  - **가드 대상(릴리스 손 위치를 만드는 채널)**: throw = `hipY·hipZ·lean·torsoYaw·relR(THROW_SIDE_RELR·THROW_SHORT_RELR·INF·OF·jump jr)` / ground_throw = `hipY·hipZ·lean·torsoYaw·roll` + 손 테이블(`thR·thL·fhL·fhR·jR`; 0.76~1.0 의 `r` 테이블은 그대로 kf) / throwSpecialPose = `handL`(flip)·`handR`(toss) / throw_seated = `handR`. 나머지 채널(발·무릎힌트·eHint·handL(글러브)·gloveRot·head·roll(throw))은 전 구간 `kfS`.
  - 최악 조건(dt 상한 0.05s, `_armMul` 축소 포함 최단 윈드업 ≈0.202s)에서도 릴리스 직전 프레임 진행도 ≥ 0.753 (> g1 0.74) → 가드 구간 p∈[0.74,1.0) 값이 기존 `kf` 와 비트 단위 동일 → `releaseThrow` 의 dist·tt·발사각 0-diff.
- **② 송구 팔 cock 호 궤적 + 팔꿈치 폴 정렬**:
  - 인필드 3/4 `relR`: `[0.00, 0.10(신규 이지인), 0.16, 0.22 [0.168,-0.232,0.105], 0.28 [0.257,-0.100,-0.041], 0.34 …]` — 0.16~0.34 의 0.53m 직선 스윕을 shoulder 기준 slerp 호(반경 0.332→0.251)로 분산. 아웃필드 오버핸드 0.193·0.247, 숏암 0.30, 사이드암 0.23, 점프 0.29 중간 키. 인필드 `eHintR` = `[0.00 0.8,-0.2,0.1] [0.12 0.8,-0.05,-0.15] [0.20 0.55,-0.30,-0.45] [0.27 0.20,-0.55,-0.60] [0.36 0.30,-0.78,-0.30] [0.48 0.40,-0.62,-0.35] [0.60 0.80,0.05,-0.32] …`(정렬 sin 0.22→0.81), 오버핸드 `eHintR` 재설계(0.30 0.51,0.71,0.42 … 정렬 sin 0.35→0.93).
- **③ ground_throw**: fast `footL` = `0.66·0.73·0.77·0.81·0.86` 키로 착지를 3~4프레임에 분산(기존 0.76→0.80 1프레임 slam) · `footPitchL` 0.78·0.86 키 · `hintL` 무릎 폴 0.72·0.86 키. slow `footL` 0.71·0.77·0.83·0.88·0.93 · `footPitchL` 0.86·0.94. 점프(ground) 스타일은 `footL[1] += 0.18→0.26 * jk`(뜬 구간 다리 살짝 접어 완전신전 경계 0.889m 회피, `footR 0.24→0.26`).
- **④ throwSpecialPose / throw_seated**: 토스 글러브 손 `handL` slerp 호(0.23·0.32·0.41, 기존 0.30 키 대체), 플립 글러브 손 `handL` 0.27 키. seated `footL` 이지인 0.014 키, `handR` 0.12 신규·0.16 [0.23,0.24,0.39]·0.34 [0.06,0.52,0.42] 로 팔 완전신전 클램프 경계 회피(전부 sp<0.47 = 비가드 구간만 수정).
- **⑤ 포수 도루 저지 송구 전환**: `rttsStealCatcherPose` — 릴리스 뒤 `armVal = 1.0 + clamp(flightT/0.34,0,1)*0.35`(기존 `1 - flightT/0.34` 는 릴리스 순간 1.35 → 1.0 역재생 + 1프레임 0.483m 스냅). `scene-sync.js` `syncCatcherAndUmp` — steal 윈드업 첫 0.15초(`smooth(0,0.30,st.anim)`)에 직전 크라우치 자세를 `cat._snapA` 로 떠 `catSnapBlend` 로 gather 와 cross-fade(첫 프레임 0.528→0.133m), `S.rttsSteal` 해제 직후 0.18초 동안 송구 자세 → 크라우치 cross-fade(0.731→0.074m). `cat._wasSteal`/`cat._stealExitT` 상태만 추가 — 판정·타이밍 불변.
- **검증(`tmp/task59/verify59.py` · `probe59.py` · `steal59.py` · `game59.py` · `probe59_before/after.json`)**: 프레임 간 최대 저크(관절각·관절위치 3차 차분 @60fps) — throw_inf_3q 0.44s elbowR 107,745→33,649(−69%) · 포수 steal 81,538→27,979(−66%) · inf 0.34s 64,796→44,435(−31%) · quick 0.26s 89,797→51,333(−43%) · OF 0.42s kneeL 72,624→54,366(−25%) · OF 0.54s 117,972→92,639(−21%) · running 81,019→45,729(−44%) · shortarm 63,709→44,826(−30%) · sidearm 38,395→32,331(−16%) · jump 63,368→56,911(−10%) · toss 117,238→98,534(−16%) · flip 132,174→76,744(−42%) · ground fast 3q 94,905→65,581(−31%) · ground fast 26 131,563→113,476(−14%) · ground slow 70,475→59,132(−16%) · ground running 94,242→81,768(−13%) · ground jump 110,186→80,704(−27%) · ground toss/flip 56,655→50,584(−11%) · ground OF 124,728→65,581(−47%) · seated kneeL 136,454→elbowR 88,604(−35%). ground_fast_sidearm 107,039 = before 동일(가드 구역). 비송구(dive·dive_tagup·slide·tag_slide·run·catcher_crouch_toss) 전 시나리오 **완전 동일**.
- **0-diff 근거**: 가드 구간 p∈[0.74,1.0) 손 좌표 0.001 간격 스윕 before/after 완전 동일(전 스타일) · 전체 경기 3종(bat 15,599틱 · rtts SS 2,823틱 · rtts P 7,862틱, 시드 59001/59002/59003) 최종 스코어·히트·아웃·trace 100% 동일 + releaseThrow 기록 24건(위치·속도 벡터) 비트 동일 · `batterPoseAt(0.42)` · `posePitcher(0.80)` · `pitcherReleaseHand` 동일 · `verify17_fly.py` 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건.
- **60차 후보(다음 라운드)**: ① 릴리스 가드 구역 안의 송구 팔 휩(ground_sidearm elbowR 107k @gp 0.98 — 가드 때문에 기존 곡선 유지) ② dive(283k)·tag_slide(188k) 등 비송구 포즈의 knee/elbow 스파이크 ③ toss/ground-sidearm 등 elbowR 98~107k 구간의 shoulder-hand 상대속도 정합.
- **릴리스**: 커밋 + 태그 `v0.56-stable` · 백업 `/workspace/backups/baseball-3d_59th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 48. 60차 — 선수 움직임 자연화 2라운드: 송구 집중 2차(잔여 스파이크) (v0.57)

- **요청**: 사용자 "한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게" · 추가 지시 "특히 송구에 집중해서 해봐" (59차에 이은 2라운드).
- **범위**: `engine/poses-anim.js` 한 곳. 포즈 키·궤적만 바꾸고 판정·물리·scene-sync·rtts-chance-highlight 는 무변경. `new THREE.` 0줄. 59차의 보간 엔진(`kfS`/`kfGw`, `KF_REL_G0=0.50 · KF_REL_G1=0.74 · kfGs(0.47,0.67) · kfGu(0.15,0.50)`)은 **한 글자도 바꾸지 않았다** — 릴리스 가드 구간 p∈[g1,1) 의 값은 58차 `kf` 와 비트 동일 그대로다.
- **① `throw_seated`(앉아서 송구)**:
  - `handR`(kfGs): [0.34,[0.06,0.52,0.42]] → [0.45,[0.44,0.90,-0.28]] 직선 스윕(어깨 옆을 지나 팔꿈치 32°까지 접힘 → sp 0.36 elbowR 저크 88,604)을 어깨 기준 slerp 호 8키 **0.360 [0.071,0.505,0.407] · 0.380 [0.131,0.435,0.330] · 0.400 [0.254,0.373,0.152] · 0.420 [0.390,0.437,-0.079] · 0.440 [0.460,0.622,-0.239] · 0.460 [0.460,0.798,-0.285] · 0.480 [0.444,0.885,-0.282] · 0.500 [0.440,0.900,-0.280]** 로 교체(반경 0.55→0.38m, smootherstep 각도 → 0.34→0.50 창 0.16). 0.500 키는 [0.45] 키를 대체(가드 0.67 이상 kf 는 키 0.66·0.90 만 사용 → 영향 0).
  - `hipY` 초반 기상 분산: [0.00,0.19] [0.10,0.29] [0.20,0.37] [0.32,0.415] [0.45,0.43] … · `lean`: [0.00,1.38] [0.08,1.05] [0.17,0.74] [0.30,0.44] [0.45,0.24] …
  - `footL` 왼발 스윙: 0.0271~0.3088 매 프레임 키 12개(smootherstep z, 높이 sin 아크 0.16m → 흙 위 0.09~0.27m) → 0.3088 [−0.15,0.085,0.26] 착지.
  - 결과: 시나리오 최악 elbowR 88,604 → **kneeL 56,255 (−36.5%)** (elbowR 은 45,941 · kneeR 46,015 · hintL 42,585).
- **② `ground_throw` 점프 스타일**: 공중 `footL[1]·footR[1]` 추가 접기 **0.26 → 0.31**(무릎 172° 완전신전 경계 회피) · 점프 팔 테이블 `jR` [0.52] [0.160,0.120,−0.160] → **[0.212,0.159,−0.212]**(어깨→손 최소 클램프 0.34m 포화 완화; 0.74 이상 키 무변경). ground_fast_jump 80,704 → **68,321 (−15.3%)**.
- **③ `THROW_SIDE_RELR[0.46]`** [0.480,0.010,−0.170] → **[0.440,0.010,−0.156]** (사이드암·러닝 공용) → throw_sidearm 32,331 → **22,760 (−29.6%)** · throw_running elbowR 35,408 → 25,224.
- **④ `THROW_SHORT_RELR[0.30]·[0.36]`** [0.189,−0.087,0.122] → **[0.216,−0.099,0.139]** · [0.150,0.060,−0.020] → **[0.230,0.094,−0.030]** (팔꿈치 37°까지 접힘 완화) → throw_shortarm 44,826 → **38,847 (−13.3%)**.
- **⑤ `ground_throw` fast `footR` 스텝**: 0.48·0.56 두 키 → **0.46·0.50·0.54·0.58** 4키 아크 → ground_fast_3q_dur26 kneeR 113,476 → **111,117 (−2.1%)**.
- **구조적 한계(61차 안건)**: 가드 구역 p∈[0.74,1) 안의 프레임은 릴리스 손 좌표 0-diff 때문에 기존 kf 곡선을 그대로 써야 한다(그 구간이 실제로 공이 떠나는 p_prev = 1 − r/윈드업 구간). 그래서 **ground_fast_sidearm elbowR 107,039(@gp 0.985) · throw_toss elbowR 98,534(@p 0.980) · throw_flip elbowL 76,744 · ground_fast_3q/of elbowR 65,147 · ground_slow elbowR 58,171** 은 60차에서 바꿀 수 없었다. 시나리오별 가드-구역 저크 하한 표 = `tmp/task60/REPORT-floor.md`. 다음 라운드에서 이 구역을 건드리려면 "릴리스 샘플링 시점"을 바꾸는(예: prog=1.0 포즈로 릴리스) 게임 로직 합의가 먼저 필요하다.
- **검증(`tmp/task60/verify60.py` · `probe60.py` · `frames60.py` · `game60.py`)**: probe60 before→after — throw_seated 88,604→56,255 · throw_sidearm 32,331→22,760 · throw_shortarm 44,826→38,847 · ground_fast_jump 80,704→68,321 · ground_fast_3q_dur26 113,476→111,117 · 나머지 18종 0 · 비송구 6종(dive·dive_tagup·slide·tag_slide·run_stride·catcher_crouch_toss) 완전 0-diff. 가드 스윕 23종 × p 그리드(0.001 간격) 손 좌표 before==after 100% · 타격·투구 27/27 비트 동일 · game60(bat 11,360틱 · rtts SS 2,261틱 · rtts P 9,891틱 · windup 매 틱 render 로 `_handW` 실제 갱신) 최종 기록·trace 100% 동일 + releaseThrow 39건(overhand·threequarter·shortarm·sidearm·running·toss, 직전 arm 0.909~1.0) 위치·속도 벡터 비트 동일 · verify17_fly 0 FAIL.
- **릴리스**: 커밋 + 태그 `v0.57-stable` · 백업 `/workspace/backups/baseball-3d_60th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 49. 61차 — 선수 움직임 자연화 3라운드: 송구 전환 블렌딩(포구·스쿱→송구→대기/이동 1프레임 스냅 제거) (v0.58)

- **요청**: 사용자 "한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게" · 추가 지시 "특히 송구에 집중해서 해봐" (59차 PCHIP 보간 · 60차 포즈 내부 스파이크에 이은 3라운드 — 이번엔 **전환 경계**).
- **범위**: `engine/scene-sync.js`(`syncFielders`) · `engine/rtts-defense.js`(`syncRttsCatcherActive`) 두 곳의 전환부만. `engine/poses-anim.js` · 판정 · 물리 · `rtts-chance-highlight.js` **무변경**. `new THREE.` 0줄.
- **① 야수 자세 전환 cross-fade (`syncFielders`)**:
  - 상태: `f._trSnap`(직전 프레임 `rig._localPose` 스냅샷) · `f._trT` · `f._trDur` · `f._trWind`. `rig._poseName !== pose` 로 자세 문자열이 바뀌는 프레임에만 시작한다.
  - 기간: 포구(`receive_glove`·`wait_catch`·`dive`) **0.10초** · 대기/이동(`ready`·`run`·`ready_field`·`idle`·`hold`·`caught`·`tag_slide`) **0.12초** · 송구 윈드업(`throw`·`ground_throw`·`throw_seated`, `isHolder && throwTarget`) **`min(0.12, windupDur×0.62)`**(seated 는 `×0.45`) — 초반 0.08~0.12초만.
  - **릴리스 가드**: `isHolder` 윈드업 fade 는 `S.throwAnim > 0.70` 이면 시작하지 않고 즉시 종료(유지 중이면 해제). 진행도 상한(62%/45%)이 0.70 보다 먼저라 `fadeW = k²(3−2k)` 가 1 로 자연 종료 → releaseThrow 가 읽는 마지막 윈드업 프레임 `_handW`/`_gloveW` 불변.
  - `fadeLegs`(기존 파라미터) 그대로: `pose === "run" && spdNow > 0.20` 이면 다리(발·무릎힌트)는 스냅샷에 묶지 않고 상체·팔만 블렌드(17차 규칙 유지).
  - 기존 전용 fade(`_ftSnap` 팔로스루 종료 0.30초 · `_wcSnap` 포구 대기 0.18/0.12초)가 `fadeFrom` 을 잡은 프레임에서는 그쪽 우선(새 `_trSnap` 해제). `ground_throw` 의 `scoopEntry`(직전 프레임 재귀 블렌드)와 겹치면 이중 보간으로 떨리지 않게 fade 구간에 `entry=0`(`entryUse`).
  - `!aimPose` (RTTS 정밀 송구 조준 제외) · `ftFollow` 도중 자세가 바뀌는 드문 경우(릴레이 수신 등)도 블렌드.
- **② RTTS 포수 (`syncRttsCatcherActive`)**: 같은 규칙의 `_trSnap` cross-fade + **팔로우스루 종료 → ready/run 복귀 0.20초 cross-fade**(`c._ftSnap`/`c._ftT`, `ftFollow` 중 매 프레임 스냅샷) + `poseFielder` 에 `fadeLegs` 전달.
- **측정 (`tmp/task61/trans61.py` · `cmp61.py`)**: 실제 `updatePlay`/`BB.tick` + `syncEngine` 을 60fps 로 돌리며 31개 시나리오(배트 모드 AI 땅볼·뜬공 포구·컷오프 릴레이·다이빙캐치 태그업 + RTTS 땅볼·뜬공·다이빙→기상→송구·앉아서 송구·병살 피벗·포수)에서 손·글러브·팔꿈치·무릎·몸통·머리·루트 월드 변위와 팔꿈치·무릎 관절각을 기록. 자세가 실제로 바뀌는 전환 경계 712건 비교 — 경계 포함 0.15초 창 최대 변위 평균 **0.512 → 0.203m(−60.4%)**, 유의미 개선(>0.02m) 664건, 소폭 악화 7건(최대 +0.058m — 기존 포즈 내부 스파이크가 fade 로 1프레임 뒤로 밀린 수준).
- **대표 수치(경계 첫 프레임 변위, before→after)**: RTTS 땅볼 hold→ground_throw 0.133→0.005m · RTTS 땅볼 ready_field→ready(hold) 0.503→0.002m · RTTS 다이빙 후 앉아서 송구 진입 0.780→0.028m · AI 다이빙캐치 태그업 송구 진입 0.700→0.041m · 2루수 ready_field→receive_glove 1.044→0.016m · wait_catch→dive 1.482→0.230m · wait_catch→ready_field 1.438→0.011m · 달리기→ready_field 0.78→0.26m · ready_field→run 0.67→0.13m. 창 최대: AI dive→throw 0.700→0.102m · RTTS 다이빙→기상→송구 0.816→0.457m.
- **0-diff**: `poses-anim.js` 무변경(`batterPoseAt`·`posePitcher`·키 포즈 동일) · 가드 구간(`S.throwAnim>0.70`) 손 캐시 259프레임 중 254프레임 비트 동일 · 5프레임(시나리오 1개)만 최대 2.6e-8m(송구 중 관전 야수의 공 응시 `drawYaw` 미세 변화) · 전체 경기 3종(game61, 시드 60001, bat 11,360틱 · rtts SS 2,261틱 · rtts P 9,891틱) 최종 기록·trace 100% 동일 + releaseThrow 39건 위치·속도 벡터 비트 동일 · `verify17_fly.py` 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건.
- **남은 것(62차 후보)**: ① `throw_seated`/`ground_throw` arm 궤적 내부 스파이크(가드 구역 안: ground_fast_sidearm elbowR 107k · throw_toss elbowR 98k 등 — 60차 REPORT-floor) ② 다이빙 기상(dp 1.0→1.35) 중 무릎 IK 플립(aK 94°, 0.4~0.6m/frame) ③ `rttsPivotReceive` 2루 커버 순간 루트 2.4m 1프레임 글라이드(게임 로직 위치 보정이라 시각 전용으로 손대려면 별도 합의 필요).
- **릴리스**: 커밋 + 태그 `v0.58-stable` · 백업 `/workspace/backups/baseball-3d_61st_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 50. 62차 — 선수 움직임 자연화 4라운드: 다이빙/기상 IK 플립 · 슬라이딩 태그 · 투수 회복 · 포수 프레이밍 (v0.59)

- **요청**: 사용자 "한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스럽게" · "특히 송구에 집중해서 해봐" (59차 PCHIP 송구 · 60차 송구 내부 스파이크 · 61차 전환 블렌딩에 이은 4라운드 — 이번엔 **59~61차 내내 0-diff 로 지켜 온 비(非)송구 포즈 3곳 + 투수·포수**).
- **범위**: `engine/poses-anim.js` 한 곳(포즈 키·보간 곡선만). 판정 · 물리 · `scene-sync.js` · `rtts-defense.js` · `rtts-chance-highlight.js` **무변경**. `new THREE.` 0줄.
- **공통 원칙**: ① `kf`(키 구간마다 smoothstep — 키마다 기울기 0 으로 멈칫) → `kfS`(PCHIP, 키를 관통하는 C1) + **0.03 격자 키**(앵커 PCHIP 곡선을 촘촘히 재샘플 → 곡률 점프를 프레임 크기로 분산) ② 손·발 목표를 IK 도달거리 안으로(어깨→손 < 0.5688m · 엉덩이→발 < 0.8882m) — `ik2` 최대신전 클램프에 붙어 관절각이 174°/36° 로 고정됐다 풀리며 튀던 것 제거 ③ 무릎·팔꿈치 힌트가 축과 평행(퇴화)하지 않게.
- **① `dive` (다이빙 → 스키드 → 무릎 기립 → 기상) — `DIVE_*` kfS 테이블(0.03 dp 격자, 20채널)**
  - 원인(측정 전): `dp` 0.435~0.755 에서 엉덩이→발 요구 거리 **0.972m**(한계 0.888) → 무릎 174° 클램프 고정, 클램프 해제 직후 **dp 0.78~0.87(무릎 스윙스루)** 에서 무릎 1프레임 **0.41 / 0.32 / 0.59 m**, 각가속 94.5°/frame. 팔은 `dp` 0~0.19 손 0.78m, 0.83~1.0 손 0.73m 로 같은 클램프(팔꿈치 174° 고정 → 87° 급붕괴). ※ 핸드오프 문구의 "dp 1.0→1.35" 는 elbowL(140k/103k) 구간 — 무릎 플립은 그 앞(0.78~0.87)에서 났다.
  - 처방: 스윕스루를 0.74→0.95 로 분산하며 발을 옆(−0.30x @0.83)으로 도는 호, 힙 0.74→1.0 상승 분산(0.80 0.25 · 0.88 0.35 · 1.0 0.45), 손 목표 당김(handL 0.68→0.40 높이, handR 0.66→0.46 · 0.74 이후 0.40), `hintL` 은 바깥(−x)으로 돌아 올라가는 경로(−0.50 @0.80 → −0.80 @0.86 → −0.20 @0.94), `hintR` 는 앞·아래로.
  - 실측: 요구거리 최대 armL **0.792 → 0.5305m** · armR 0.802 → 0.5125 · legL 0.973 → 0.819 · legR 0.927 → 0.823 (신전도 0.93, 클램프 0.998 미접촉). 저크 **dive_dur62 kneeL 283,603 → 62,085(−78.1%)**, 최악 각속도 **79.0 → 22.0°/frame**(전 82.7 → 23.0 rad/s) · dive_dur62_slow 194,201 → 46,448(−76.1%) · dive_stop_0_074 112,759 → 48,453(−57.0%).
  - **기상 분기 재작성**: `diveReady`(dp>1.00) — 손·글러브·머리도 1.00 고정 상수가 아니라 **현재 dp 값에서** `smooth(1.02, 1.35)` 블렌드(양끝 기울기 0 → C1). `tagUp`(dp>1.10) — `smooth(1.10, 1.20)` 으로 기본 곡선 → **전용 kfS 경로**(`DIVE_TAGUP_HL/HR/GR/HP/HY`, 첫 키 1.10 = 기본 곡선의 1.10 값, 끝 1.55 = throw arm 0 gather). 결과: 기상(0.42s) 140,411 → 19,137(−86.4%) · 기상 ready 47,465 → 20,224 · RTTS 기상(0.96s) 103,498 → 3,882(−96.2%) · ready 88,773 → 3,830 · 태그업 211,962 → 24,331(−88.5%) · 태그업 1.0→1.55 226,938 → 49,262(−78.3%).
  - **인계 좌표 보존**: `dp 1.35` = wait_catch 와 같은 자세(비트 동일, 최대 차 1e-16m) · `dp 1.55` = throw arm 0 gather(비트 동일) · diveReady 끝(1.35) = ready 자세. `dp 0.74`(스키드 끝)는 발 z −0.72 → −0.57 로 달라짐 — dive-stop(0→0.74) → throw_seated sp 0 전환은 61차 cross-fade(0.10초)가 잇는다(`trans62` f52 첫 프레임 0.029m, before 0.028m).
  - **실제 경기(trans62)**: `rtts_ss_dive_kneel` f49~f51 유격수 무릎 1프레임 **0.411 / 0.319 / 0.592 → 0.123 / 0.158 / 0.188m**, 각가속 94.5 → 30.4°/frame · `rtts_cf_dive_air` 최악 76.7 → 40.8°/frame · 31개 시나리오 라벨 시퀀스(전환 타이밍) 100% 동일.
- **② `tag_slide` (슬라이딩 태그) — `TAGSL_*` kfS 테이블(0.03 sp 격자, 17채널)**
  - 원인: 글러브가 0.88m 를 **0.09초**(sp 0.22)에 내리찍으며 손 요구거리 0.66m(팔꿈치 174° 고정) → elbowL 187,629. 오른손은 어깨에서 **0.10m**(팔꿈치 힌트 정렬 0.04 — 퇴화)까지 붙어 있었다.
  - 처방: 강하를 0.00→0.14→0.30→0.46 sp(0.19초)로 분산, 글러브 정점 손 0.56·z 0.71(요구거리 최대 0.544m), 힙 0.90→0.72→0.61→0.57, 오른손은 몸 앞 0.22~0.32m 유지.
  - 실측: **tag_slide_dur42 187,629 → 28,226(−85.0%)** (최악은 kneeL), 요구거리 armL 0.660 → 0.544 · armR 0.231 → 0.319. 시작·끝 자세(`receive_glove`) 동일(최대 차 4e-17).
- **③ 투수 `posePitcher` a>0.85 — `kfP()`**
  - `KF_PITCH_G0 = 0.85, KF_PITCH_G1 = 0.88`: `a ≤ 0.85` → `kf` **그대로**, 0.85~0.88 → `smooth` 가중 블렌드, ≥0.88 → `kfS`. `posePitcher` 안의 `kf(a, PITCH_*)` 21곳을 `kfP` 로 교체(릴리스 손 `pitcherReleaseHand` 는 별도 순수 함수 · `kf` 그대로).
  - 실측: 회복(1.32→2.20) 프레임 저크 합 **91,323 → 45,783(−49.9%)**, 최악 18,661 → 14,664(kneeR @1.467). 팔로우스루(0.80→1.32) 56,526 → 54,967(−2.8%) — 최악 elbowR(a 0.884)은 a 0.80~0.86 키 구간에서 팔꿈치가 146°→79° 로 4프레임에 펴지는 구간(0-diff 보호 대상 a≤0.85)이 지배적이라 그대로.
  - 0-diff: a 0.000~0.850 0.001 격자 **851점** `_pitchPose`(handR·handL·releaseY·torsoYaw·hipY·hipZ·lean·roll·hipsYaw) 비트 동일 · `pitcherReleaseHand(null)` 비트 동일.
- **④ 포수 `poseCrouch` (프레이밍 · 블로킹 · 파울 반응 · 스트라이크아웃 반환 토스)**
  - `relax = smooth(0.64, 0.88, e)`(선형 램프 → smooth) · `hiP = smooth(0.96, 1.56, gy)` / `loP = 1 − smooth(0.30, 0.70, gy)`(clamp 램프 → smooth, 양끝 0/1 동일) · `tossArm = kfS(tk, [...])`(키 값·끝점 그대로).
  - 실측: 코스 스윕 **79,509 → 31,723(−60.1%)** · 포구 프레이밍 5,402 → 2,753(−49.0%) · 낮은 공 2,466 → 1,146(−53.5%) · 뜬공 포구 1,860 → 1,148(−38.3%) · 파울 반응 19,648 → 17,253(−12.2%) · 토스 12,345 동일.
- **0-diff · 회귀 검증**
  - `probe62.py` 21 시나리오: **전부 before 이하(악화 0개)**. `batterPoseAt` 15점(컨택 0.42) 비트 동일.
  - `throw62.py`(= probe60 30 시나리오): **26개 완전 동일**, 달라진 4개는 `dive_dur62` · `dive_tagup_100_155` · `tag_slide_dur42` · `catcher_crouch_toss` 뿐. throw·ground_throw·throw_seated·특수송구 전 시나리오 0-diff.
  - `trans62.py` 31 시나리오: 라벨 시퀀스 100% 동일 · 송구 가드 구간(`S.throwAnim>0.70`) 캐시 259프레임 **최대 차 0.0** · 달라진 시나리오 6개(전부 dive·pivot 관련, 악화 0).
  - `game62.py` 3종(바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱, 시드 60001): 최종 기록 · trace(571/111/639건) · **releaseThrow 39건 위치·속도 벡터 100% 동일**. ※ rtts_p 는 반드시 단독 실행 — 두 인스턴스를 동시에 돌리면(CPU 경합) 하네스 결과가 갈린다(코드 문제 아님: 단독 재실행으로 before==after 확인).
  - `verify17_fly.py` 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0.
- **남은 것(63차 후보)**: ① 투수 팔로우스루 elbowR(a 0.884, 55k) — a 0.80~0.85 가 0-diff 보호 구간이라 손대려면 릴리스 벡터와의 관계를 먼저 합의해야 한다 ② `dive` 의 잔여 kneeL 62k(dp 0.78 스윙스루 · 0.62s 다이빙의 구조적 속도) · `dive_tagup_100_155` 49k(거친 9스텝 스윕) ③ `rttsPivotReceive` 2루 커버 1프레임 루트 글라이드(게임 로직 위치 보정 — 시각 전용 처리 별도 합의) ④ `catch_foul_react` 17k(파울 반응의 급한 젖힘 — 임팩트라 남김).
- **릴리스**: 커밋 + 태그 `v0.59-stable` · 백업 `/workspace/backups/baseball-3d_62nd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

---

## 51. 63차 — 선수 움직임 자연화 5라운드: 주자 달리기 · 슬라이딩 · 타석 입장 · 홈런 배트플립/스웨거 · 회수 안정 (v0.60)

- **요청**: 사용자 "한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게" · "특히 송구에 집중해서 해봐" (59차 PCHIP 송구 · 60차 송구 내부 스파이크 · 61차 전환 블렌딩 · 62차 다이빙/태그슬라이드/투수/포수에 이은 5라운드 — 이번엔 **59~62차 내내 0-diff 로 지켜 온 주자·슬라이딩·타자 주변 동작**).
- **범위**: `engine/poses-anim.js` 한 곳(포즈 키·보간 곡선·헬퍼만). 판정 · 물리 · `scene-sync.js` · `rtts-defense.js` · `rtts-chance-highlight.js` **무변경**. `new THREE.` 0줄.
- **공통 헬퍼 2개 추가**: `smoother(a,b,v)`(5차 smootherstep — 기립 블렌드의 시작·끝 가속도·저크 점프 제거) · `softpos(x,d)`(max(0,x) 의 C2 근사 — |x|<d 에서 기울기가 0↔1 로 매끄럽게 넘어감; 기존 max(0,·) 는 x=0 에서 기울기 점프 → 각가속도 스파이크).
- **① 주자 달리기 `evalRunPose` — 무릎 173° 최대신전 클램프 제거**
  - 원인(측정 전): 발이 몸에서 가장 멀어지는 순간 엉덩이→발 요구거리가 IK 최대신전 0.888m 를 넘었다 — `run_10_4` 0.905 · 전력질주(12.2) 0.928 · 추격(13.5) 0.928. 무릎이 173.4° 로 클램프 고정(2~3프레임)됐다 풀리며 1프레임 25~29° 점프 → knee 저크 **111,809(run_10_4) ~ 132,527(추격 13.5)**. `lift=Math.max(0,cos)`·`back=Math.max(0,-sin)` 의 꺾임도 착지·이탈 프레임 가속도를 튀게 했다.
  - 처방: ① **heel bump** — toe-off(ψ=0) 전후에만 솟는 `exp(3(cos(ψ−0.12)−1))` 종 모양으로 뒤꿈치를 들어올림(발끝 pitch 동반) → 뒤쪽 요구거리 축소. ② **앞 착지 보폭 80%** — `z` 를 `smooth(0.08,0.55,s)` 로 앞쪽만 0.80 배(스프린트의 착지점은 몸 아래 가까이). ③ **split dip** — 다리가 최대 벌어지는 순간(`sin²`) 엉덩이를 `hipSplit − 0.105 − sqrt(0.735 − dz²)` 만큼만(보폭·전력질주에 따라 0~3cm, `softpos` 로) 낮춰 요구거리 0.857m 예산(클램프 0.888 에 3.5% 여유). ④ `lift`·`back` → `softpos(x, 0.22)`.
  - 실측: 최대 요구거리 **0.928 → 0.8566m** · 무릎 최대 신전 **173.4° → 148.2°** · 엉덩이 바운스 0.895~0.924(2.9cm 유지, 기존 4.2cm) · 발끝 들림 0.48 → 0.76rad. 저크 **run_10_4 111,809 → 19,813(−82.3%)** · 전력질주 114,275 → 23,976(−79.0%) · 귀루(9.8) 118,579 → 16,578(−86.0%) · 추격(13.5) 132,527 → 18,644(−85.9%) · 느린 추격(6.0) 44,907 → 4,390(−90.2%) · 투수 주루(9.6) 120,892 → 16,811(−86.1%) · walkup 20,670 → 4,378(−78.8%) · exit 33,840 → 5,201(−84.6%) · `throw63` run_stride100_fps60 **58,217 → 5,882(−89.9%)**.
- **② `slide` — 전 채널 `kf` → `kfS`(PCHIP) + 기립·진입을 어깨 기준 상대벡터로**
  - 실제 2루 슬라이딩은 베이스 3.8m 를 0.31~0.36초에 지나가 한 키 구간이 2~3프레임뿐 → `kf` 의 '키마다 기울기 0' 이 프레임 저크가 됐다(0.5초 **26,533** · 실속도 0.31초 **39,896**).
  - `hipY` 키를 `[0,0.70][0.08,0.575][0.16,0.445][0.24,0.34][0.32,0.29][0.42,0.268][0.55,0.257][0.72,0.25][1.0,0.24]`, `lean` 을 `[0,0.28][0.14,0.10][0.28,−0.30][0.45,−0.56][0.72,−0.71][1.0,−0.78]` 로 고르게(구간별 할선 기울기 비 1.3~2.9 → 1.3~2.4 연속). 무릎 힌트(`hintL/hintR`)는 단위벡터로 정규화해 보간 후 다시 정규화하고 방향 회전을 `0.00→0.18→0.36→0.60→1.0` 로 분산.
  - **기립(rise)**: 기존엔 기립 전 어깨로 계산한 슬라이드 손을 idle 손으로 직선 lerp 해 중간 프레임에서 어깨→손이 **0.5726m**(팔 0.5688m) 로 늘어 팔꿈치가 172.7° 클램프에 걸렸다 풀렸다(저크 24,486) → ① 몸통·다리를 먼저 `smoother` 로 섞고 ② 어깨는 최종 몸통에서 계산 ③ 양손은 **어깨 기준 상대벡터**를 블렌드(슬라이드 0.535m ↔ idle 0.551m 의 볼록 결합 → 최대 0.5536m). idle 어깨 좌표는 poseTorso 유도 그대로의 상수 `[±0.170, 1.40014, 0.04150]`.
  - **진입(run → slide)**: 직선 보간은 두 손 사이 현이 어깨 앞을 지나며 팔꿈치가 51°까지 접혔다 펴지는 '접힘'을 만들었다 → 달리기 스냅샷(별도 `poseTorso`)의 어깨에서 본 손까지 상대벡터를 **방향(lerp+정규화)·길이(lerp)** 로 분리 블렌드. 몸통 블렌드는 `poseTorso` 앞으로 이동.
  - 실측: 슬라이딩 0.5초 **26,533 → 6,042(−77.2%)** · 0.31초 39,896 → 14,251(−64.3%) · 0.358초 23,591 → 9,495(−59.8%) · 기립 **24,486 → 7,616(−68.9%)** · 실전 진입 37,458 → 20,828(−44.4%). 도달거리 실측: 기립 팔 **0.5726 → 0.5536m** · 진입 다리 0.909 → 0.8566m.
- **③ `wait_catch` 잔발(14차)**: `max(0,±cos)` → `softpos(wc, 0.25)` · `|sin|` → `sqrt(ws²+0.0324)−0.18` → **15,022 → 10,476(−30.3%)**.
- **④ 홈런 배트플립·스웨거 (`poseBatter` isFlip · `batterWalk`)**
  - 원인: 배트를 젖히는 정점 `hc` 목표 [0.34,1.94,0.32] 와 가리키는 `pointHand` [0.34,1.88,0.30] 이 어깨→손 **0.70m / 0.66m** 로 팔 길이(0.57m) 밖. 위로 차는 동안 클램프 경계(0.56m)를 넘나들며 팔꿈치 174° 고정·급변, 내리는 순간(elbowR **60,360** @ft 0.77) 0.2초에 각도가 무너졌다.
  - 처방: 방향은 그대로 두고 정점·가리킴 손을 **오른 어깨에서 0.50m** 지점(`rig.shR + norm3(목표−shR)·0.50`)으로. 스웨거 걷기는 `dist = 2.45·u^1.5` → **`2.45·u²(3−2u)`**(양끝 속도 0 — 1.65초 도착·총 2.45m 그대로, 끝에서 3.34m/s→0 한 프레임 정지 제거). 발 들기 `max(0,±cw)`·`max(0,−sw)` → `softpos`.
  - 실측: 배트플립 **60,360 → 19,319(−68.0%)**(elbowR 60,360 → 11,740 · elR 19,319) · armR 최대 요구거리 **0.6737 → 0.5000m** · 스웨거 kneeR 21,871 → 16,625.
- **⑤ 회수 끝 안정(`batter_recover`)**: rec→1 에서 `sw→0⁺`(SWING 키 0 = 로드 스탠스 손)과 `sw=0`(TL_READY 손)이 **손 0.08m · 배트 15°** 달라 rec=1 프레임에 팔·배트가 튀었다(batDir **55,630** · batKnob 19,691) → 마지막 20%(`smooth(0.80,1,rec)`)에서 준비 자세 손·배트(`batterPoseAt(0, loadAmt)`)로 블렌드. **55,630 → 32,718**(최악은 역재생 중간 elbowR — 끝 튐 17,039 이하). `batterPoseAt` 무변경.
- **⑥ 장전 리듬(`batter_load`) 113.8 · `batter_stand` 0**: 원래 매끄러워 변경 없음(시나리오 값 비트 동일).
- **0-diff · 회귀 검증(`tmp/task63/`)**
  - `probe63.py` 19 시나리오: 악화 0개(16개 개선, `batter_load` · `batter_stand` · `batter_swing_from_load` 무변경 동일).
  - `probe63` ref: `batterPoseAt` 15점(컨택 0.42 포함) · 격자 201점(loadAmt 0.5) · loadAmt 0/1 각 9점 · `posePitcher` 851점 · `pitcherReleaseHand` · dive 7키×3(`dive/diveReady/tagUp`) · tag_slide 3키 · throw 8점 · throw_seated 0 · receive_glove · ready · ready_field · idle — **전부 비트 동일**.
  - `throw63.py` 30 시나리오: **28개 완전 동일**, 달라진 것은 `slide_sp_0_1`(26,533→6,042) · `run_stride100_fps60`(58,217→5,882) 둘뿐 · ref 34키 동일.
  - `trans63.py` 31 시나리오: 라벨 시퀀스 100% 동일 · 송구 가드(`S.throwAnim>0.70`) 캐시 259프레임 **터치 0 · 최대 차 0.0** · 무릎 각 프레임 점프 합 31/31 감소 · 최대 점프 악화 0(예: ai_ground_2b 67.4→38.6°/frame · ai_ground_ss 67.7→40.2 · ai_wallhit 65.0→42.3 · rtts_catcher_throw 59.7→35.2 · rtts_ss_fly 36.9→21.0).
  - `game63.py` 3종(바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱, 시드 60001): 최종 기록·frames·trace(571/111/639건) **100% 동일** · **releaseThrow 39건 위치·속도 벡터 비트 동일**.
  - `verify17_fly.py` 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0.
- **남은 것(64차 후보)**: ① `run` 의 남은 최악은 이제 달리기 사이클 자체 속도의 무릎 각(19~24k, 전력질주 ω 12.2rad/s) · `footPitch`(10~16k) — 더 낮추려면 보폭·케이던스 설계 합의 ② `slide_fast_031` 의 `hintR` 14,251 · `lean` 13,996 · `footPitchL` 13,370(실속도 0.31초 자체가 빠름) ③ `slide_entry_real` 20,828(8프레임 블렌드) — `slideEntry` 창(0.42)을 늘리려면 `scene-sync.js` 한 줄 합의 ④ `wait_catch` 잔발 10,476 — 다리 목표 z 진폭을 줄이면 더 내려감 ⑤ `batter_recover` 32,718(elbowR @0.983, 스윙 역재생 중간 — 스윙 자체가 0-diff 보호 구간) ⑥ 62차의 `posePitcher` 팔로우스루 elbowR(a 0.884, 55k) — a 0.80~0.85 보호 구간 합의 필요.
- **릴리스**: 커밋 + 태그 `v0.60-stable` · 백업 `/workspace/backups/baseball-3d_63rd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 52. 64차 — 새벽 움직임 자연화 최종 마감(wait_catch 잔발) + 10구장·성능·회귀 종합 감사 (v0.61)

- **요청**: 사용자 "한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게" · "특히 송구에 집중해서 해봐" — 59~63차(5라운드) 뒤 **최종 마감 + 종합 회귀/성능 감사** 라운드.
- **범위**: `engine/poses-anim.js` **한 줄**(`wait_catch` 분기의 `const wp = opts.runPhase != null ? opts.runPhase * 0.68 : null;`), `data/patch-notes.js`, `index.html`, `ARCHITECTURE.md`. `new THREE.` 0줄 · 판정·물리·`scene-sync.js`·`rtts-defense.js`·`rtts-chance-highlight.js` 무변경.
- **① `wait_catch` 잔발(14차) — 위상 0.68배**
  - 63차에서 `max(0,±cos)` → `softpos` 로 낮춘 뒤 남은 최악 kneeL 저크 **10,476**(7.6rad/s, 초당 2.4걸음). 발 들이·앞뒤 진폭은 도달거리(0.8613m / 다리 0.8882m)와 함께 그대로 두고, **위상만 7.6 → 5.17rad/s(초당 1.65걸음)** 로 늦춰 스텝을 덜 다급하게.
  - 실측(`probe64.py`): **kneeL 10,476 → 2,784(−73.4%)** · kneeR 7,699 → 3,168(−58.9%) · 시나리오 최악 **10,476 → 3,168(−69.8%)** · 58차 15,022 대비 **−78.9%**. IK 최대 도달거리 0.8613m(legL)·0.8399m(legR) 그대로(클램프 0.8882 미접촉).
  - `runPhase == null`(완전 정지)이면 기존과 동일 — 정지 대기 자세 0-diff. 움직임 임계(0.02m/s)에서 위상 속도 4.2 → 2.86rad/s 로 여전히 잔발이 이어진다.
- **② 59~64차 누적 요약(58차 v0.55 → 64차 v0.61)** — `throw64` 30 시나리오: 송구 23종 합 **2,108,182 → 1,425,469(−32.4%)** · 30개 전체 합 2,998,352 → 1,654,892(−44.8%) · 28개 개선 · 2개(ground_fast_sidearm_dur44·catcher_crouch_toss) 동일. `probe64` 19 시나리오: 달리기 −78.8~−90.2% · 슬라이딩 −59.8~−77.2% · 실전 진입 −44.4% · 기립 −68.9% · 배트플립 −68.0% · 회수 −41.2% · 입장/퇴장 −78.8/−84.6% · 잔발 −78.9%. 62차 기록: dive −78.1% · 기상 −96.2% · 태그업 송구 −88.5% · tag_slide −85.0% · 투수 회복 −49.9% · 프레이밍 −49.0% · 코스 스윕 −60.1%. 61차 기록: 송구 전환 경계 평균 최대 변위 0.512 → 0.203m(−60.4%).
- **③ 10개 KBO 구장 부하·누수(`tmp/task64/park64.py`)** — 10개 구장 2회 순환(20회 전환): 구장별 `geometries`(108~118) · `textures`(31~36) · `calls`(168~189) · `triangles`(114,876~117,948) · `nodes`(63~90) · `drawables`(62~89) **1·2회차 완전 동일 → 누수 0건**. 최대: 광주-기아 챔피언스 필드 189콜·117,948트라이앵글, 최소: 고척 스카이돔 168·115,480. 프레임 비용 1.0~4.1ms(헤드리스 1024×640) · 프로그램 45(첫 순환) → 35(2회차 캐시 안정).
- **④ 0-diff·회귀 감사(`tmp/task64/verify64.py`)**
  - `probe64`: 19 시나리오 중 **18개 비트 동일**, 달라진 것은 `wait_catch_shuffle` 뿐 · ref 1,123키(`batterPoseAt` 15+201+18점 · `posePitcher` 851점 · `pitcherReleaseHand` · dive 7키×3 · tag_slide 3키 · throw 8점 · throw_seated · receive_glove · ready · ready_field · idle) 전부 동일.
  - `throw64`: 30 시나리오 **30개 전부 동일**, ref 34키 동일.
  - `trans64`: 31 시나리오 라벨 시퀀스 100% 동일 · 송구 가드(`S.throwAnim>0.70`) 캐시 259프레임 최대 차 0.0 · 무릎 각 프레임 점프 합·최대 동일(변경 2개 시나리오의 차이는 <1°).
  - `game64`: 3종(바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱, 시드 60001) 최종 기록·frames·trace(571/111/639)·**releaseThrow 39건 벡터 비트 동일**.
  - `verify17_fly` 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `git diff v0.55-stable..HEAD` 에 `new THREE.` 추가 0.
- **릴리스**: 커밋 + 태그 `v0.61-stable` · 백업 `/workspace/backups/baseball-3d_64th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 53. 65차 — 비포스 주자 송구 아웃 버그 수정: 2루 주자 3루 송구 '자동 아웃' → 포스/태그 구분 + 태그 거리 3.0m (v0.62)

- **요청**: 사용자 "수비 할때 2루에 있던 아이가 타자가 땅볼로 친거 3루로 던지면 그냥 아웃 되는데 이 버그 없애줘" (RTTS 수비).
- **범위**: `engine/fielding-play.js` (`isForceOutAt`·`TAG_OUT_RADIUS` 신설, `resolveThrowArrival` 판정·콜아웃), `engine/rtts-defense.js` (`rttsHoldBagOut` 포스 해제 가드), `data/patch-notes.js`, `index.html`, `ARCHITECTURE.md`. `new THREE.` 0줄 · 새 메시/머티리얼/드로우콜 0 · 물리·포즈·연출 무변경.
- **원인**: `resolveThrowArrival` 의 주자 목록 `S.runners.filter((r) => r.dest === tb && ...)` 에서 `r.cur < tb` 이기만 하면 무조건 `outRunner = r`. 포스(`forcedAtPlay`)와 태그(비포스)를 구분하지 않아, 1루가 빈 2루 주자의 3루 · 3루 단독 주자의 홈 · 타자주자의 2루 도전도 베이스 태그 거리와 무관하게 아웃이었다(중계도 `_forceOut === false` 인데 "태그 아웃! 3루 송구 아웃!").
- **수정**
  - `isForceOutAt(r, tb, play)`: 타자주자는 `tb === 1` 만 포스. 내야 주자는 `tb === r.orig + 1` 이고 `play.forcedAtPlay[r.orig - 1]` 이며 `!play.batterOut` 일 때만 포스. (`orig < tb` 만 보면 1루 주자가 3루를 노릴 때 `forcedAtPlay[0]=true` 로 3루를 포스로 오판하므로 `orig+1===tb` 를 함께 본다.)
  - `TAG_OUT_RADIUS = 3.0`m — 비포스 주자는 송구 도착 순간 `state === "run"` 이고 `Math.hypot(tp.x - r.x, tp.z - r.z) <= 3.0` 일 때만 태그 아웃. 기존 `beginThrow` 의 3루 도전 ETA 여유 0.30초 × 주자 속도 10.3m/s ≈ 3.1m 와 같은 기준.
  - 비포스 주자가 아웃되지 않으면(`retreatRunner`) `back = r.cur` 로 직전 베이스 귀루(`retreat`) + 세이프. 귀루 베이스가 뒤 주자에게 막혀 있으면(2루 주자 3루 귀루 + 타자주자가 2루 안착/2루로 향하던 중) 뒤 주자를 직전 베이스로 물리고, 아직 1루도 못 밟은 타자주자는 `dest = 1` 로 1루에서 멈춘다.
  - 콜아웃/중계: 귀루 시 "세이프! 3루 포스 없음 · 2루 귀루" · "포스 플레이가 아닙니다! …", 주자가 없는 베이스로 간 RTTS 송구는 "세이프! 3루 포스 없음 · 세이프", 태그 아웃 후 1루 중계는 "태그 아웃! 3루 아웃 · 1루 중계!".
  - `rttsHoldBagOut`: 기존 `r.orig === tb - 1 && forced[tb - 2]` 확인에 `play.batterOut` 이면 포스 해제(타자를 1루에서 먼저 아웃한 뒤 2루를 밟아도 아웃 아님)를 추가.
- **검증 (`tmp/task65/verify65.py` · `probe65.py` 33 시나리오 before/after · `probe65_flow.py` · `probe65_flow2.py`)**
  - 33개 중 **18개 before(v0.61) 완전 동일**: 1·2루→3루 포스 아웃 · 만루→3루/홈 포스 아웃 · 2루 단독→1루 타자주자 포스 아웃 · 2루 2.0/2.9m·3루 2.0m 전 태그 아웃 · RTTS 직접 밟기 5종 · RTTS 실제 1·2루→3루 '포스 아웃 + 1루 중계 → 병살'.
  - 바뀐 것(비포스 먼 주자): 2루 단독 3루 6m 전 → 3루 송구 1아웃 → **0아웃**(2루 귀루) · 3루 단독 홈 9m 전 → 홈 송구 1→**0아웃** · 1·3루 홈 · 1루 주자 3루 도전 · 타자주자 2루 도전(cur 1·0) · 2루 주자 홈 도전 1→**0아웃** · 2루 3.3m 전은 **세이프**(2.9m 는 아웃 유지).
  - RTTS 실제 재현: 2루 단독 + 땅볼이 내야 통과(`dest=3`, 잡은 순간 3루 17.61m · 송구 도착 순간 9.89m 전) → 3루 송구가 before 1아웃 "태그 아웃! 3루 송구 아웃!" → after **0아웃** "세이프! 3루 포스 없음 · 2루 귀루", 주자 2루 hold · 타자주자 1루로 물러나 베이스 겹침 0. 2루 단독 땅볼(주자 `dest=2`) 3루 송구는 before 콜아웃 없음 → after "세이프! 3루 포스 없음 · 세이프".
  - 타자를 1루에서 먼저 밟아 아웃한 뒤 2루 밟기: before 2아웃 → after **1아웃**(포스 해제).
  - 회귀: esprima 0 · `verify17_fly.py` 0 FAIL · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 추가 0 · 전체 경기 스모크(`game65.py` bat · rtts_ss) 오류 0.
- **남은 것/한계**: 비포스 주자가 베이스에서 3.0m 밖일 때 실제 런다운은 시뮬레이션하지 않고 즉시 귀루·세이프로 정리한다(런다운은 기존 시스템에 없음). 홈 포스 아웃 중계 문구는 기존 그대로 "홈 태그 아웃!".
- **릴리스**: 커밋 + 태그 `v0.62-stable` · 백업 `/workspace/backups/baseball-3d_65th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 54. 66차 — 투구·타구 화면 가리는 말풍선·팝업 정리 (v0.63)

- **요청**: 사용자 "그 투수할때 뜨는 여러 말풍선 같은게 화면을 가려서 공도 안보이고 재미없어" + 추가 제보 "뒤로 날라간 공도 그런 말풍선에 가려서 안보임".
- **범위**: `engine/scene-sync.js` (`drawFxOverlay` 투구 캔버스 글자 필 제거), `engine/gameplay-sim.js` (`S.pitchResultPending` 지연 표시 · `startBattedBall` 0ms 숨김), `ui/hud-comm.js` (결과 칩 구석 배치·단일 슬롯·힌트/바디 클래스·metrics 하단 좌표), `engine/rtts-defense.js` (`rttsShowToast` 단일 슬롯), `assets/styles.css` (66차 초슬림 밴드·메트릭스·결과 칩), `index.html` (힌트 문구·버전), `data/patch-notes.js`, `ARCHITECTURE.md`. `new THREE.` 0줄 · 판정·물리·포즈·타격/수비 조작 UI 무변경.
- **① 캔버스 말풍선 제거 (`drawFxOverlay`)**
  - 레티클 옆 `◈ 포수 사인 일치! · [투구]` / `화면을 드래그해 코스 조준 · [투구]` 필, `포수 사인` 라벨, `구종 · 횡 +24cm · 종 −11cm` 궤적 라벨, 릴리스 순간 `PERFECT!` / `HANGER! 실투 주의` 필을 그리지 않는다.
  - 남긴 피드백: 사인 다이아·미트 마크(에메랄드 = 일치, 펄스 링) · 점선 궤적 곡선/화살촉/시작 링 · 레티클 링(골드↔에메랄드) · 릴리스 링 펄스(골드/레드). ABS 원(55차)과 타격 타이밍 링·RTTS 정밀 송구 조준은 그대로.
- **② `#pitch-result`** — `right: 8px`, 도크 상단 + 6px 위(하단 도크 바로 위 오른쪽 구석) · 10.5px · 최대 1.1초 · `showPitchResult` 가 `el.style.right/left/bottom` 설정. 표시 시점은 플레이트 통과 시 `S.pitchResultPending` 에 담아 두었다가 `resolveStrike`/`resolveBall` 에서 `dead` 진입 후 `showPitchResult`. `updateHUD` 가 `isPitchCtrl() && S.phase !== "dead"` 이면 `hidePitchResult()`, `startBattedBall`(컨택)에서도 `hidePitchResult()` + `pitchHint.hidden`.
- **③ `#pitch-hint`** — aim `N구째 · 드래그로 코스 조준 → [투구]`, gauge `PERFECT 구간에서 탭!` 9.5px 1줄. 윈드업·비행·결과·플레이에서는 `.hidden`.
- **④ `#callout`·`#banner`·`#rtts-toast`** — 15차 상단 슬림 밴드 폰트·패딩 축소에 더해, `body.pitch-ctrl`(투구 조작 중)·`body.in-play`(`S.phase === "play"`)에서 `display:flex` 가로 한 줄(높이 ~13~14px), 폰트 12.5~15px·불투명도 0.9·콜아웃 500~720ms·배너 ≤900ms. `showBanner` → 콜아웃·토스트 숨김, `showCallout` → 배너·토스트 숨김, `rttsShowToast` → 콜아웃·배너 숨김(단일 슬롯). 세로 화면에서는 `left: calc(50% - 50px)` 로 비켜 FPS 칩과 겹치지 않게 하고 부제는 말줄임.
- **⑤ `#metrics`** — 도크 바로 위 왼쪽 구석(`--metrics-bottom`, `updateHUD` 가 도크 상단 실측) · 9.5px · 불투명도 0.82. 하늘로 솟는 팝업 타구를 가리던 상단 중앙 3필 제거.
- **검증 (`tmp/task66/verify66.py` · `probe66.py` · `flow66.py` · `game66.py`)**
  - `probe66` 3해상도(390×844 · 844×390 · 1280×720) × 9장면 before/after 스크린샷 `tmp/task66/shots/` + 겹침 면적(px²): aim 5,761→0 / 3,099→0 / 7,157→0 · gauge 2,607→0 / 3,099→0 / 3,962→0 · flight 1,968→0 / 1,366→0 / 1,194→0 · 결과(844×390) 2,118→0 · 인플레이 팝업 1,003.6→0 / 1,765.9→0 / 1,615.2→0. (존+투구 통로+홈플레이트, 인플레이는 공+트레일; ABS 자국 번호는 보호 대상으로 제외.)
  - `flow66`: 실제 tick 4구×2해상도 — 비행/조준 중 결과 칩·힌트 표시 0 · 말풍선 2+ 동시 0 · 컨택 0ms 숨김(before true/true → after false/false) · 단일 슬롯 4단계(banner→callout→toast→banner) 통과.
  - `game66`: 바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱 before==after(final·releaseThrow·trace)·err 0 · `verify17_fly.py` 0 FAIL(0.287/0.280/0.296/0.277/0.317/0.309/0.311/0.297) · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건.
- **릴리스**: 커밋 + 태그 `v0.63-stable` · 백업 `/workspace/backups/baseball-3d_66th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 55. 67차 — 6구종 무브먼트 Statcast 실측 비율 교정 + 고교 신인 구속 135 + 현실 구속 상한 (v0.64)

- **요청**: 사용자 "근데 체인지업이 왜 가로로 휨?" + "실제처럼 했으면 좋겠는데" · 추가 지시 "처음에는 한 135에서 업글 하면 올라가게 하자" · "시박 180이면 사람이 아니잖아".
- **범위**: `engine/gameplay-sim.js` (`PITCH_BOOK` 6구종 ax/ay · `careerPitchKmhCap` · `releaseUserPitch`/`pitchPreviewParams` 구속 상한 clamp · `kmhC`), `ui/career-core.js` (`CAREER_LEAGUES.hs.pitch 0.84→0.91` · `velMax` hs 1.007 / kbo 1.060 / mlb 1.093 · `leagueVeloCapMul`), `data/patch-notes.js`, `index.html`, `ARCHITECTURE.md`. `new THREE.` 0줄 · `engine/scene-sync.js`(66차 투구 시야)·판정·포즈·타격/수비 로직 무변경.
- **① Statcast 실측 비율 교정 (`PITCH_BOOK`)** — 2026 Baseball Savant(MLB Statcast, 714,115구) 평균에서 포심 대비 상대 무브먼트(암사이드 +, 낙차 −) Δ[cm] = 투심 +19/−20 · 체인지업 +16/−46 · 포크 +8/−48 · 슬라이더 −30/−51 · 커브 −43/−97 을 공통 스케일 **k=0.64** 로 일괄 적용.
  - 변경: 포심 `0.0 / +1.0` 유지 · 투심 `−6.4/−2.6 → −5.6/−5.0` · 슬라이더 `9.4/−4.2 → 7.6/−12.1` · 커브 `3.6/−15.6 → 8.6/−18.8` · 체인지업 `−5.8/−6.8 → −3.8/−10.1` · 포크 `0.6/−14.8 → −2.0/−11.0`.
  - 게임 break(0.125·a·T², GOOD brk 0.95 · 만체력 · PITCH_BOOK 기본 구속) before→after: 체인지업 `(−15.8, −18.5) → (−10.4, −27.5)` cm — **횡:종 1:1.17 → 1:2.66**, 포심 대비 Δ횡:Δ종 = 10.35:29.57 = **1:2.86**(Statcast 16:46 = 1:2.875) · 슬라이더 `(+23.8, −10.6) → (+19.2, −30.6)` · 커브 `(+11.5, −49.8) → (+27.5, −60.0)` · 포크 `(+1.6, −38.5) → (−5.2, −28.6)` · 투심 `(−13.9, −5.6) → (−12.1, −10.8)`.
  - 5구종 모두 포심 대비 Δ횡·Δ종의 스케일이 k = 0.64 ± 0.012 로 통일(수정 전 체인지업은 횡 k=0.99 vs 종 k=0.45 — 횡이 2.2배 과대). 6구종 벡터 최소 간격 5.3cm(체인지업↔포크, Statcast 실측 차이 그대로: 암사이드 페이드 10.4 vs 5.2cm) · 다음 16.8cm(two↔change) — 6종 모두 뚜렷이 구분.
  - `ax/ay` 는 궤적 곡률만 바꾼다: `computePitchVelocities` 가 조준점 (px,py) 를 통과하도록 초속을 풀므로 플레이트 도착점 = 조준점(오차 < 0.01cm) → 존 판정·스트라이크/볼·AI 타격 확률(제구·컨택) 불변. 바뀌는 것은 궤적 시각과 타구 시작점(공이 배트에 닿는 실제 위치)뿐.
- **② 고교 신인 구속 (`ui/career-core.js`)** — `CAREER_LEAGUES.hs.pitch` 0.84 → **0.91**. 신인(vel 56 ×0.98): 포심 151×0.91×0.98 = 134.7 → **135km/h**(기존 124) · 슬라이더 112→**121** · 체인지업 108→**117** · 커브 100→108 · 투심 121→131 · 포크 110→120. `careerStatMul("vel")`(+0.5%/pt, 0.85~1.195) 공식은 그대로 — vel 업그레이드로 자연 상승(hs 포심 vel 56 135 → 70 144 → 85 152 → 99 152). KBO(1.00)·MLB(1.12) 배율·공식 무변경.
- **③ 현실 구속 상한 (`careerPitchKmhCap`)** — vel 99(×1.195)에 MLB ×1.12 가 곱해져 **KBO 180 · MLB 202km/h**까지 치솟던 문제를 막기 위해, 성장 공식은 그대로 두고 리그별 최대 구속 배율 `velMax` 로 최종 kmh 를 clamp: **hs 1.007 → 포심 152 · kbo 1.060 → 포심 160 · mlb 1.093 → 포심 165 km/h**. 다른 구종도 같은 비율 상한(만렙 슬라이더 hs 136 · kbo 144 · mlb 148 / 체인지업 hs 131 · kbo 138 · mlb 143). `releaseUserPitch` 는 등급 가산(PERFECT +2) 포함 후 clamp 한 `kmhC` 를 `S.pitchInfo`·배지·비행 `mps` 에 사용, `pitchPreviewParams` 미리보기 구속도 같은 clamp. 대상은 커리어 유저 투수(`S.careerOn && S.career`)만 — 비커리어 '바로 한 판'(포심 151)과 AI 실측 pk 투수는 0-diff.
- **검증 (`tmp/task67/verify67.py` · `probe67.py` · `smoke67.py` · `vel67.py` · `verify17_fly.py`)**
  - `probe67` before/after: 6구종 aim 미리보기 + 비행 캡처 **24장**(`tmp/task67/shots/`), 미리보기 break == 실제 비행 최대 이탈(±0.05cm), 플레이트 도착점 오차 < 0.01cm, aim 캔버스 fillText/strokeText 호출 0(66차 시야 유지).
  - `vel67`: vel 56/70/85/99 × hs/kbo/mlb × 6구종 실제 출력 구속 — after 전부 상한 이하(hs [135,144,152,152] · kbo [148,159,160,160] · mlb [165,165,165,165], PERFECT +2 포함), before 는 kbo 99 180 · mlb 99 202 재현. 미리보기 hs 56/99 = 135/152 · 비커리어 포심 151→151.
  - `smoke67` (1,100구+ 자동 진행): bat_take(존 58.9% · 볼넷 13.8% · 삼진 86.2%) · bat_swing(존 60.5% · 볼넷 4.3% · 삼진 20.3% · 타율 .327 · 75득점) **전 지표 before==after 완전 동일(0-diff)** — bat_take 는 틱 수까지 동일(285,657), bat_swing 은 콘택트 지점의 mm 차이로 틱 수만 Δ3(378,791→378,794). pitch 모드(AI 타자 · 시드 4개 × 1,100구 = 4,400구) 평균 타율 .196→.201 · 삼진 29.1→29.3% · 볼넷 0.49→0.37% · 존 79.6→80.0% — 급변 없음(46~47차 밸런스 보호).
  - `verify17_fly.py` 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄.
- **보호**: 66차 말풍선 제거(`engine/scene-sync.js` 무변경) · 46~47차 AI 제구/타격/볼넷 · 65차 비포스/포스 · 55차 ABS 원 · 54차 체력/불펜 · 고교 mov 0.50 · brk 0.82.
- **릴리스**: 커밋 + 태그 `v0.64-stable` · 백업 `/workspace/backups/baseball-3d_67th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 56. 68차 — 커리어 성장·노화 곡선: KBO 2년차 벌크업(1회) + 30세+ 에이징 커브 (v0.65)

- **요청**: 사용자 "ㅇㅇ 늙으면 내려가게 해줘" · "능력치 전체적으로 냐려가게 해주고 그 고교 졸업하고 KBO한 2년차 지나면 근육 붙을 때 되니까 스텟 좀 그때 많이 올라가는 걸로 하자".
- **범위**: `ui/career-core.js` (상수 `CAREER_BULK_BONUS` · `CAREER_AGE_PHYSICAL` · `careerAgingRule` · `careerGrowthFlat` · `careerAgeCurveApply`, `careerCompleteSeasonBlock` 결산 훅, `newCareer`/`careerSanitize` 마이그레이션, `showCareerResult` 안내문·보너스 문구), `data/patch-notes.js`, `index.html`, `ARCHITECTURE.md`. `new THREE.` 0줄 · `engine/*`·`ui/career-hub.js`·`ui/title-ui.js`·`ui/hud-comm.js`·`assets/styles.css` 무변경.
- **① KBO 2년차 벌크업 (딱 1회)** — `c.league === "kbo" && c.bulkedUp !== true && (careerKboSeasons(c) + 1) === 2` 인 결산에서 발동. 나이 기준으로는 고교 3년(17→19세)을 마치고 KBO 1년차 20세 → **KBO 2년차 21세 결산**. 야수 `{ pow +5, arm +4, spd +3, con +3, fld +3, eye +2 }` · 투수 `{ vel +5, sta +5, brk +3, ctl +2 }`. `c.bulkedUp = true` 저장으로 중복 0. 등급 성장에 **합산**되어 시즌 growth 델타가 됩니다(A등급 파워 50 → 59 = +9).
- **② 에이징 커브 (30세부터 매 시즌)** — 나이는 시즌을 뛴 나이 `careerAge(c)`(연차 증가 전).
  - `careerAgingRule(age)`: 17~29 `null` · 30~32 `{tier:"30-32", phys:1, other:1}` · 33~35 `{tier:"33-35", phys:2, other:1}` · 36+ `{tier:"36+", phys:3, other:2}`.
  - 피지컬(`CAREER_AGE_PHYSICAL`): 투수 `vel·sta` / 야수 `pow·spd·arm`.
  - 하한 `CAREER_STAT_MIN = 30` 클램프(하한에서 델타 0), 같은 연차 중복 결산은 `c.ageCurveYear` 로 차단.
- **③ 30세+ 결산은 등급 성장 정지 + 에이징만** — `careerCompleteSeasonBlock` 이 `out.growthFrozen = !!careerAgingRule(age)` 를 세우고, 참이면 `careerApplySeasonGrowth` 대신 `careerGrowthFlat(c)`(델타 0 골격) 뒤 `careerAgeCurveApply` 로 하락 델타만 넣습니다. 그래서 A·S등급을 받아도 30세부터 스텟이 실제로 내려갑니다(30세 A 50→49, 36세 −3/−2). 29세 이하 결산은 기존 그대로(등급 성장 + 집중 훈련 보너스 ★). 시즌 중 직접 쓴 훈련 포인트(`careerTrainExecute` → `careerXpGrant`)·실시간 XP 성장은 결산 전에 이미 `c.stats` 에 반영되므로 나이와 무관하게 유지됩니다. `cr-eval-sub` 의 "집중 훈련 … 보너스 반영" 문구도 `growthFrozen` 구간에서는 생략.
- **④ 결산 카드 안내문** — `showCareerResult` 의 `tip` 끝에 `💪 KBO 2년차 피지컬 완성! 근육이 붙으며 전 능력치가 크게 올랐습니다.` (`o.bulkUp`) · `⏳ 에이징 커브 (${o.aging.age}세) — 전성기를 지나 전체 능력치가 하락했습니다.` (`o.aging`) 추가. `out.bulkUp`/`out.aging`(델타·after·tier)은 pending JSON 에 저장돼 새로고침 뒤에도 같은 카드가 복원됩니다.
- **⑤ 세이브 호환** — `careerSanitize`: `c.bulkedUp = !!c.bulkedUp` · `c.ageCurveYear = max(0, floor(Number||0))`, `newCareer`: `bulkedUp:false · ageCurveYear:0`. 옛 세이브는 스텟 소급 없음 · 이미 KBO 3시즌 이상 지난 세이브는 벌크업 미발동.
- **검증 (`tmp/task68/verify68.py` · `sim68.py` · `flow68.py` · `verify17_fly.py`)**
  - `sim68.py controlled` — 실제 커리어 경로(고교 1·2·3학년 → KBO 드래프트 입단 → KBO 시즌)로 야수·투수를 17세~40세까지 결산. 벌크업은 야수·투수 모두 **21세 KBO 2년차에서 1회만** 발동(델타 정확 일치), 29세까지 하락 0, 30~32세 전체 −1, 33~35세 피지컬 −2/나머지 −1, 36세+ 피지컬 −3/나머지 −2, 30세+ 는 등급 A여도 상승 0. `floorBatter`/`floorPitcher`(36세부터 F등급, 72세까지)는 모든 스텟이 하한 30에서 멈추고 그 아래로 내려가지 않음. `clampUnit`(36+ 규칙을 30 근처에 적용): con 31→30(−1) · pow 30→30(0) · spd 32→30(−2) · arm 33→30(−3).
  - `sim68.py vel` — 실제 `releaseUserPitch` 출력 포심 구속(등급 good · 체력 100 · Math.random 0.5): KBO 신인(vel 56) KBO 1년차 57 → **149km/h**, KBO 2년차 벌크업 vel 63 → **153km/h**, 29세 vel 71 → **159km/h**(상한 160 이내), 30세부터 158 → 157 → 156 → 154 → 153 → 150 … 44세 132km/h. 고교→KBO 자연 성장 커리어는 67차 상한 **160km/h** 에서 유지되다 42세(vel 69)에 158로 내려갑니다.
  - `flow68.py` — 실제 경로로 고교 3시즌 → KBO 1년차 → KBO 2년차 결산까지 진행: 카드 `#cr-verdict` 에 💪 문구, `#cr-growth` 칸이 `컨택 50→57 +7 · 파워 50→59 +9 · 주력 50→57 +7 · 어깨 50→58 +8 · 수비 50→57 +7 · 선구안 50→56 +6`. `saveCareer()` 후 **새로고침 → `BB.career.load()`**: `bulkedUp true` · 스텟 동일 · pending 의 `bulkUp` 복원 · 카드 문구 그대로. 다음 시즌(22세) 결산은 벌크업 0 · 하락 0 · 등급 A +4. 옛 세이브(플래그 없음) 마이그레이션은 `bulkedUp false`·스텟 보존, KBO 4시즌 지난 옛 세이브는 벌크업 미발동. 29세 결산은 집중 훈련 'hit' 시 con·pow +6(★ 포함)/나머지 +4 로 기존 그대로, 30세는 같은 A등급에 훈련 'hit' 이어도 전체 −1(보너스 0), 30세 실시간 XP 로 파워 50→51 오른 뒤 결산 −1 → 50. 카드 문구 캡처 `tmp/task68/shots/card_kbo2_bulk.png` · `card_age30_aging.png`.
  - `verify17_fly.py` 0 FAIL · esprima 0(27 .js + index 블록) · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄.
- **보호**: 67차 6구종 무브먼트·고교 135km/h·구속 상한(152/160/165) · 66차 말풍선 0px² · 65차 비포스 판정 · 59~64차 움직임 자연화 — `engine/*` 무변경.
- **릴리스**: 커밋 + 태그 `v0.65-stable` · 백업 `/workspace/backups/baseball-3d_68th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 57. 69차 — 투수(P) 옆 통과 땅볼 '놓침' 실책 제거 + 마운드 정면 억지 타구(pcP) 삭제 (v0.66)

- **요청**: 사용자 "투수가 수비 안하는게 당연한건데 옆으로 굴러가는거 놓지면 에러 뜨는거 안되게 해줘" + "그리고 투수할때 굳이 굳이 투수가 수비할 수 있을만한 타구가 일부러 나오는거 같아 그거 찾아서 없애".
- **범위**: `engine/rtts-defense.js` (`rttsPlayWatch` · `rttsEndPlayHook`), `engine/gameplay-sim.js` (`aiBattedBall`), `data/patch-notes.js`, `index.html`, `ARCHITECTURE.md` — `git diff` +10/−9줄. `new THREE.` 0줄. 야수(C·1B·2B·3B·SS·LF·CF·RF) 수비 판정·`pComeR`/`pDiveR` 반경 값 무변경.
- **① 투수 '놓침(rttsNear)' 실책 오판 제거 (`engine/rtts-defense.js`)**
  - `rttsPlayWatch()` 가 내 선수(entity) 3.2m 안을 지나는 타구에 `play.rttsNear = true` 를 찍던 두 줄(`air` b.y 0.1~2.4 · `ground` b.y ≤ 1.1)에 **`S.rttsPos !== "P"` 가드** 추가.
  - `rttsEndPlayHook()` 의 `if (play.rttsNear && !play.rttsTouched ...) rttsRegisterError(play);` 앞에도 **`S.rttsPos !== "P"` 안전 가드**. 이제 투수는 옆 3.2m 안으로 지나가는 땅볼(공중 포함)을 그냥 두고 봐도 "에러 (놓침)" 콜아웃·토스트·`errors++`·`careerXpEvent("error_drop")` 페널티가 찍히지 않는다.
  - 44차에서 투수 컴백 반경을 `pComeR`(고교 0.20 · KBO 0.32 · MLB 0.40m)로 좁혀 "마운드 옆 땅볼은 내야수에게 통과"하게 해 두고도, 3.2m 근접만으로 실책이 찍히던 모순을 없앤 것. `fielding-play.js:609` 의 `beginThrow` 실책 판정도 `play.rttsNear` 전제라 투수에게는 더 이상 걸리지 않는다(코드 무변경).
  - 투수가 직접 공을 잡아(`rttsTouched`) 던진 뒤의 **악송구**(`play.throwMiss` → "악송구!" · `errors++` · `throw_error`)는 `fielding-play.js` 의 별도 경로 그대로 유지.
  - 야수 8포지션은 `S.rttsPos !== "P"` 조건만 참이면 종전과 같은 줄이 실행된다 — `rttsNear`·실책 판정 0-diff.
- **② 마운드 정면 억지 분기 `pcP` 삭제 (`engine/gameplay-sim.js` · `aiBattedBall(q)`)**
  - 46차가 투수 관여율을 맞추려고 땅볼 아웃(`wGbo`)·약한 땅볼(`else`) 두 줄에 넣었던 `(Math.random() < pcP) ? clamp(gauss() * 2.0, -4, 4) : clamp(±(5 + |gauss()| * 14), -25, 25)` 분기와 `pcP` 상수(고교 0.235 · KBO 0.175 · MLB 0.13)를 삭제.
  - 두 줄 모두 **자연 정규분포 `clamp(gauss() * 28, -25, 25)`(wGbo) · `clamp(gauss() * 28, -24, 24)`(약한 땅볼)** 로 교체. `gauss()` 는 균등난수 3개 합(sd 0.5)이라 `*28` 이 같은 함수 기본 분산과 같은 **sd 14°**(`*14` 로 쓰면 sd 7° 로 좁아져 오히려 중앙 스파이크가 새로 생긴다).
  - 투수 쪽으로 타구를 유도하는 코드는 0줄: `rttsBiasHit`(220행)·`rttsTryChance`(112행)의 투수 정면 유도 0%, `fielding-play.js:275/306` 의 "실제로 마운드 근처에 온 공만 투수 배정" 자연 로직 그대로.
- **실측 (`tmp/task69/dist69.py` · `probe46.py`)**
  - `aiBattedBall` 2,000타구 × 3리그: 땅볼 아웃 방향 **|spray| ≤ 4° = 22.19 / 19.29 / 22.22%**(고교/KBO/MLB) · **≤ 2° = 10.70 / 11.29 / 11.88%** · RMS 13.0~13.1°(sd 14° 자연 정규분포 기대 ±4° 24.3% · ±2° 11.4% 와 일치, 중앙 스파이크 0). before 는 ±4° 21.83% 안에 ±2° 20.75% 가 몰린 스파이크(고교) · KBO 16.28/14.91% · MLB 13.17/12.18%.
  - 투수 컴백 반경(마운드 0.32m ≈ |spray| 1.2°) 안 땅볼 비중: **before 16.17 / 12.16 / 10.38% → after 7.57 / 7.06 / 7.66%**(약 절반).
  - AI 타석 2,000 PA × 3리그(같은 시드 20261231): 타율 **.2642→.2749(고교 +1.07%pt) · .2709→.2687(KBO −0.22%pt) · .2529→.2599(MLB +0.70%pt)**. 땅볼 아웃 313→293 / 342→346 / 340→327, 단타 406→426 / 354→350 / 305→318. 홈런 20/51/64 · 삼진 23.95/19.25/18.55% · 볼넷 6.50/7.70/8.05% 는 before=after 동일(변경은 땅볼 방향에만 닿는다). 800 PA 스모크: .2547→.2642 / .2520→.2520 / .2453→.2480.
- **검증 (`tmp/task69/verify69.py` · `probe69.py` · `dist69.py`)**
  - **투수(P)** 마운드 옆 0.5 · 1.5 · 2.5 · 3.1m 를 그대로 통과하는 땅볼 12케이스(3리그): before 전부 `rttsNear=1 · rttsErr=1 · errors=1` + "에러 (놓침)" 콜아웃 1·토스트 1 → **after 전부 `rttsNear=0 · rttsErr=0 · errors=0` · 콜아웃 0 · 토스트 0**.
  - **유격수(SS)** 옆 2.5m 통과 놓침: before/after 완전 동일(`rttsNear=1 · rttsErr=1 · errors=1` · 358틱 · 콜아웃/토스트 각 1). SS 옆 1.5m · 투수 정면 컴백은 직접 포구(`rttsTouched`)로 실책 0.
  - **투수 악송구**: `throwMiss` 해석 경로 before/after 동일 — `errors +1` · `rttsThrowErr=true` · "악송구!" 콜아웃/토스트 · `rttsErr=false` · `rttsRegisterError` 호출 0.
  - `verify17_fly.py` 0 FAIL · esprima 0(27 .js + index 인라인 2블록) · scope_check 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄.
- **보호**: 68차 벌크업·에이징(`ui/career-core.js` 무변경) · 67차 무브먼트·구속 상한 · 66차 말풍선 · 65차 비포스 · 44차 `pComeR`·`pDiveR` 값 그대로.
- **릴리스**: 커밋 + 태그 `v0.66-stable` · 백업 `/workspace/backups/baseball-3d_69th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 58. 70차 — RTTS 수동 카메라 드래그 회전 피벗을 '내 캐릭터(선수)' 기준으로 변경 (v0.67)

- **요청**: 사용자 "그 화면 돌릴때 내 캐릭터 기준으로 돌아가게 해줄래 좀 불편하네".
- **범위**: `engine/rtts-defense.js` 의 `rttsCamArc()` 한 함수 · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄. 드래그 입력(pointerdown/move/end·감도·방향)·`RTTS_CAM_HOLD = 2.1` · `RTTS_CAM_RETURN = 2.8` · `RTTS_CAM_PITCH_MAX = 0.36` · `rttsCamDragAllowed()` 잠금(`S.rttsAim`·투수 aim/gauge·하이라이트 스킵)·`rttsCamDragTick()` 자동 복귀는 전부 무변경. 판정·물리·포즈·시야(`scene-sync`)·커리어 무변경.
- **① 원인 — 피벗이 시선 목표(공·홈·먼 외야)였다**
  - 기존 `rttsCamArc()`: `rx = camGoal.px - camGoal.tx, rz = camGoal.pz - camGoal.tz` 후 카메라만 `(tx, tz)` 둘레로 공전(`nx = rx*cos + rz*sin, nz = -rx*sin + rz*cos`) — 시선 목표는 제자리라 드래그하면 **내 캐릭터가 화면 밖으로 휙휙 돌아 나갔다**(before 실측: yaw ±0.6rad 에서 내 선수 화면 X 가 SS 인플레이 ±916.97px · P 투구 ±3,322.93px · CF 대기 ±693.03px).
- **② 수정 — 카메라와 시선 목표를 '내 선수' 피벗 주위로 같은 각도 강체 회전 (`rttsCamArc()`)**
  - 피벗 `(ax, ay, az)`: `rttsEntity()`(RTTS 현재 내 선수 — 투수 `S.pitcher` · 포수 `S.rttsCat` · 야수 `S.fielders[rttsMyIdx()]`)의 `(me.x, 1.15, me.z)`. 엔티티/좌표가 없으면 기존 `(camGoal.tx, camGoal.ty, camGoal.tz)` 폴백(`hasMe` 가드, 폴백 시 종전과 동일 동작).
  - 좌우 `yaw`: 피벗 기준 오프셋 `rpx = px - ax, rpz = pz - az` · `rtx = tx - ax, rtz = tz - az` 를 둘 다 회전 —
    `px = ax + rpx*cos + rpz*sin`, `pz = az - rpx*sin + rpz*cos`, `tx = ax + rtx*cos + rtz*sin`, `tz = az - rtx*sin + rtz*cos`.
    카메라와 시선 목표가 함께 돌아 **내 선수의 상대 위치·시선 방향이 그대로** → 내 선수 화면 투영이 드래그 전후로 동일(제자리 고정), 카메라가 내 선수 주위를 공전한다.
  - 상하 `pitch`: 피벗→카메라 수평 방향 `h = (rpx, rpz)/R` 와 수직 `y` 가 이루는 평면에서 카메라·시선 목표를 같은 각도 `a = clamp(phi0 - pitch, 0.03, 1.30) - phi0` 만큼 회전(`phi0 = atan2(py - ay, R)`). 카메라↔내 선수 거리(3D) 불변, `camGoal.py = Math.max(0.35, ay + rpy)` 가드. `ty` 는 별도 클램프 없이 강체 회전 그대로(카메라 높이만 따로 자르면 내 선수가 제자리에서 벗어난다). 위로 드래그(`pitch > 0`) → 카메라가 내려앉고 위를 본다(종전 방향 감각과 동일).
  - `yaw === 0` · `pit === 0` 이면 해당 블록을 건너뛰고, `!active && |yaw| < 0.0005 && |pit| < 0.0005` 조기 반환은 종전 그대로 → **오프셋 0(드래그 안 함)은 before 와 100% 0-diff**(7케이스 기준 카메라 목표 전 필드 일치).
- **실측 (`tmp/task70/probe70.py` · 1024×640 · before=v0.66 백업 / after=v0.67)**
  - 케이스: SS 대기 · SS 인플레이(땅볼) · CF 대기 · CF 뜬공 · P 투구 중(pitchCamGoal, 공 z=12) · P 인플레이 · C 대기 = 7케이스 × `yaw` −1.2 · −0.6 · +0.6 · +1.2 rad + `pitch` ±0.30 rad + 조합 2개. 카메라 셰이크·컨택 펀치는 동결 후 0으로 두고 `projectToScreen(me.x, 1.15, me.z)` 로 측정.
  - **내 선수 화면 X 변화량(최대)**: before SS 대기 576.95px · SS 인플레이 916.97px · CF 대기 693.03px · CF 뜬공 526.25px · P 투구 4,232.01px · P 인플레이 535.56px · C 536.60px → **after 7케이스 전부 0.00px**.
  - **카메라↔내 선수 수평거리 `hypot(px - me.x, pz - me.z)` 변화량(최대)**: before +2.99 ~ +18.49m → **after 0.0000m**(전 케이스, 오차 < 0.01m). 3D 거리(`cam3Dist`)도 yaw·pitch 전 표본 변화 **0.0000m**(after), before 는 최대 20.02m.
  - **pitch ±0.30rad**: after `py` 최저 **1.26** (≥ 0.35) · `phi` 0.030 ~ 0.693rad(클램프 0.03~1.30 안) · NaN/Infinity 0건(63표본 전부 유한). before 는 `py` 가 0.35까지 눌리고 `phi` 가 −0.156rad(음수)까지 갔다. C 대기 pitch 의 화면 X 변화 2.81px 는 카메라가 홈플레이트를 비추느라 피벗(포수)이 화면 축에서 3m 앞에 있어 생기는 최대 오차.
  - 스크린샷 `tmp/task70/shots/before_ss_yaw10.png`(yaw=+1.0rad, 내 선수 화면 x=1286.6 — 화면 밖) → `after_ss_yaw10.png`(x=512.0, y=443.4 — 화면 중앙, 뒤에서 공전한 시점).
- **검증 (`tmp/task70/verify70.py` · `probe70.py` · `shots70.py`)**
  - before/after 프로브 수치 자동 판정(화면 X 변화 < 0.5px · 수평거리 변화 < 0.01m · 3D 거리 불변 · py ≥ 0.35 · phi 클램프 · 유한값 · 기준 목표 0-diff) · 실제 마우스 드래그로 yaw·유지·자동 복귀·`rttsAim` 잠금 확인 · `verify17_fly.py` 0 FAIL · esprima 0(27 .js + index 인라인 2블록) · scope_check 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 정확히 4개(`engine/rtts-defense.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`).
- **보호**: 69차 P 놓침 실책 제거·pcP 삭제 · 68차 벌크업·에이징 · 67차 무브먼트·구속 상한 · 66차 말풍선 · 65차 비포스 판정 · 44차 `pComeR`·`pDiveR` — 전부 무변경(`rttsCamArc()` 외 코드 0줄).
- **릴리스**: 커밋 + 태그 `v0.67-stable` · 백업 `/workspace/backups/baseball-3d_70th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 59. 71차 — 투수 시점 카메라 전환 완화 · RTTS 투수 타자 입장/퇴장(walkup) · 투구 구속 칩 가독성·유지 (v0.68)

- **요청**: 사용자 "투수 시점 너무 막 순식간에 돌지 않게 해주고 (그 타자 칠때 빼고는) 그 타자 들어오는거 추가해줘 갑자기 뿅 생기는거 별로" · "공 던지면 속도 몇이었는지 볼 수 있게 해줘".
- **범위**: `engine/objects-camera.js` · `engine/present.js` · `engine/game-loop.js` · `engine/gameplay-sim.js` · `engine/rtts-defense.js` · `ui/hud-comm.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄(새 메시·머티리얼·드로우콜 0 추가). 구속·판정·확률·물리·포즈 코드 무변경.
- **① 투수 시점이 순식간에 홱 돌던 문제 (`engine/objects-camera.js`)**
  - 원인: 투수 모드에서 타구 추적/파울/포구/송구(`track·foul·caught·throw`)가 끝나 `dead` 로 넘어가는 순간 `computeCameraGoal()` 의 `smoothLive` 목록에 복귀 전환이 없어 `camSnapNext = true` → **1프레임에 143.69°~168.52° 스냅(위치 54.7~56.9m)** 으로 마운드 카메라로 홱 돌아갔다. RTTS 투수(`isRttsP()`)는 스냅은 없었지만 3.4/s 감쇠로도 시선이 정반대(≈180°)인 두 시점 사이를 지날 때(위치·시선 목표 직선 보간이 서로 엇갈리며 시선 목표를 통과) 각속도가 순간 폭주(최대 20.11°/f)했다.
  - 수정 1 — `smoothLive` 에 `track → pitchmode` · `foul → pitchmode` · `caught → pitchmode` · `throw → pitchmode` · `hrflip → pitchmode` · `hr → pitchmode` 복귀를 추가해 1프레임 스냅 제거. **타격 순간의 컷**(`startBattedBall` 의 `snapPlayCamera()` · 홈런 시퀀스)과 초기 부팅·모드 변경·리플레이 컷은 그대로.
  - 수정 2 — `updateCamera(dt)`: `pitcherCam = S.mode === "pitch" || isRttsP()`, `pitchSmooth = pitcherCam && phase !== "play" && phase !== "pitch"` 일 때만 감쇠 `PITCH_CAM_SPD = 1.8/s`(기존 5.5/s · rtts 3.4/s). **타자가 친 인플레이/파울 추적(`phase 'play'`)과 실제 투구 비행(`phase 'pitch'`), 수동 카메라 드래그 중(`rttsCamDrag.active`)은 기존 추종 속도 그대로** — 공 시야를 놓치지 않는다.
  - 수정 3 — `pitchSmooth` 구간(스냅 아님)에서는 위치를 같은 감쇠 `k` 로 옮기되 **시선은 목표 시선 방향으로 구면 선형 보간(일정 각속도)** 해 스루-타깃 플립을 없앴다(현재 시선 거리 `d0` → 목표 시선 거리 `d1` 도 같이 `k` 로 보간). 그 외 모든 모드/상태는 종전 위치·목표 lerp 그대로(0-diff).
- **② RTTS 투수 타자 입장·퇴장(walkup) 추가 (`engine/present.js` · `engine/game-loop.js` · `engine/gameplay-sim.js` · `engine/rtts-defense.js`)**
  - 원인: `walkupOnAtBat()` 이 `S.mode !== "pitch" && S.mode !== "bat"` 이면 반환해 RTTS 투수(`isRttsP()`)는 연출이 통째로 빠졌고(타자가 갑자기 등장), `afterPlay()` 의 `prevBatterInfo·lastPlayOut` 기록도 `S.mode === "pitch"` 만 받았다. 게다가 삼진은 `S.play` 가 없어 `lastPlayOut = (S.outs - S.play.outsBefore) > 0` 이 항상 false — 투수 모드·RTTS 투수 모두 삼진 뒤 퇴장이 재생되지 않았다.
  - 수정: `walkupIsPitcher()`(pitch 모드 · RTTS P)를 추가해 ① 새 타석(0-0) 입장(`walkup in 1.55s` · 하단 `#walkup-bar` · 클릭/탭/Space 즉시 스킵) ② 직전 타자 아웃/삼진 뒤 `out 0.62s → in 1.55s` 순차 재생 ③ `afterPlay()` 기록에 `isRttsP()` 포함 ④ `beginAtBat()` 에서 타석 시작 아웃 수 `S.outsBeforeAtBat = S.outs` 를 남기고 `afterPlay()` 의 `lastPlayOut` 이 `S.play` 가 없으면 이 값으로 판정(삼진도 퇴장→입장) ⑤ `walkupFinish()/walkupSkip()` 복귀 페이즈는 `walkupIsPitcher()` 도 `"aim"` ⑥ `pitchDockVisible()` 에 `S.phase === "walkup"` 추가 — RTTS 투수도 walkup 중에는 투수 도크를 보여 주고 수비 패드로 바뀌지 않는다. 같은 타석(볼·스트라이크·파울 뒤 `sameAtBat`) 재실행 0 규칙 그대로.
  - 실측(`tmp/task71/probe71.py` · `interact71.py`): RTTS P 시작 직후 `walkup in`(하단 바 `#3 조시현 타율 .295 탭/Space ⏭`, 투수 도크 표시·수비 패드 숨김) → 94프레임 뒤 `aim`; 삼진 뒤 `walkup out → in` 132프레임(2.17s) → `aim`; 같은 타석 스트라이크 뒤 `walkup` 0회(85프레임 뒤 aim); Space·캔버스 클릭 스킵 모두 즉시 `aim`. before(v0.67) RTTS P 는 시작 대기 0프레임·walkup 0회(갑자기 등장), pitch_k3 는 입장만 94프레임(삼진 퇴장 없음) → after 132프레임(out→in).
- **③ 투구 구속 가독성 + 타격/파울 중에도 유지 (`engine/gameplay-sim.js` · `ui/hud-comm.js` · `assets/styles.css`)**
  - 원인: `#pitch-result` 가 10.5px·1.1초로 잠깐 떴다 사라지고, 타자가 치거나 파울하면 `startBattedBall` 의 `hidePitchResult()` 로 즉시 지워져 구속을 못 봤다.
  - 수정: 글자 13px · 숫자(`b`) 15px 볼드, 배경 `rgba(6,19,32,0.82)` + 얇은 테두리, 표시 2.4초(`showPitchResult` 상한 2400ms · `pitchResultPending` ms 2400) · 타격/파울/인플레이 순간에도 직전 구속 칩을 오른쪽 구석(도크 위)에 유지하고 **다음 투구 비행(`phase 'pitch'`)이 시작될 때만** `updateHUD` 가 즉시 숨김(다음 투구 조준 중에도 남음) · `beginAtBat` 의 칩 숨김 제거 · RTTS 투수처럼 투수 도크가 숨는 단계에서는 `--metrics-bottom` 로 폴백해 화면 밖으로 나가지 않게.
  - 실측(`tmp/task71/ui71.py` · 1024×640 · 844×390): 포구(dead) `"154km/h 포심"` 표시(13px/15px · `rgba(6,19,32,0.82)` · `until−t = 2.4` · 뷰포트 안), 실시간 1.3초 시점 유지 · 2.56초 시점 숨김, 타격·파울 직후에도 `"153km/h 포심"` 유지 → 다음 조준(aim)까지 남고 새 투구 비행 시작 시 `show=false`, **ABS 존·공 궤적·타구 스탯 칩(왼쪽)과 겹침 0 px²**.
- **실측 — 카메라 전환 (`tmp/task71/probe71.py` before v0.67 / after v0.68 · 1024×640 · 같은 시드 8시나리오)**:
  - 투수 모드 파울: 복귀 `dead` 첫 프레임 before **143.69° / 56.95m** → after **4.25° / 1.68m**, 복귀 최대 **143.69° → 4.25°**(1.5° 이내 수렴 0f 스냅 → 152f).
  - 투수 모드 안타: before **168.52° / 54.74m** → after **4.98° / 1.62m**, 최대 **168.52° → 4.98°**(수렴 157f).
  - RTTS 투수 파울: 복귀 최대 **7.67° / 1.63m → 3.18° / 0.87m**(수렴 53f → 142f) · RTTS 투수 안타: **20.11° / 1.80m → 4.55° / 0.97m**(수렴 41f → 154f).
  - 타격 반응 before=after 동일 — 투구 비행 최대 **0.215°~0.229°(pitch) · 0.235°(rttsP)**, 컨택 스냅 **159.123°(파울) · 61.490°(안타)**, RTTS 인플레이 최대 **1.655° · 18.044°**.
  - 0-diff(`nodiff71.py`): 타자 모드 700프레임 · RTTS 유격수 700프레임 카메라·공·상태 전 필드 before=after 일치(차이 0프레임).
- **검증 (`tmp/task71/verify71.py` · `probe71.py` · `ui71.py` · `interact71.py` · `nodiff71.py` · `shots71.py`)**: before/after 프로브 수치 자동 판정 · 상호작용(Space·클릭 스킵, 같은 타석 0회, 2.4초 실시간 타이머) · 타자 모드·RTTS 야수 0-diff · `verify17_fly.py` 0 FAIL · esprima 0(27 .js + index 인라인 2블록) · scope_check 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄. 스크린샷 `tmp/task71/shots/rtts_p_walkup_in.png`(투수 시점에서 새 타자 걸어 들어오는 모습 + 하단 `#walkup-bar`) · `rtts_p_walkup_out.png` · `rtts_p_dead_chip.png` · `rtts_p_hit_chip.png` · `pitch_dead_chip.png` · `pitch_hit_chip.png`.
- **보호**: 67차 6구종 무브먼트·고교 135km/h·구속 상한(152/160/165) · 68차 벌크업·에이징 · 69차 P 놓침 실책 제거·pcP 삭제 · 70차 수동 드래그 피벗(내 캐릭터 기준 · HOLD 2.1/RETURN 2.8/PITCH_MAX 0.36) · 65차 비포스 판정 · 44차 `pComeR`·`pDiveR` 전부 무변경 — 구속·판정·확률·물리 코드 0줄.
- **릴리스**: 커밋 + 태그 `v0.68-stable` · 백업 `/workspace/backups/baseball-3d_71st_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 60. 72차 — 투수 시점 직구 총알 스피드감(원근감 카메라 · FOV 펀치 · 포구 킥 · 18프레임 레이저 잔상) + 커리어 홈/원정 실제 구장 전환 (v0.69)

- **요청**: 사용자 "포심이 150 치고는 무슨 슬라이더 보다 느려보여 투수 시점에서는" → "ㅇㅇ 어떻게든 직구가 겁나 빨라보이게 바꿔줘" · "키움은 맨날 돔구장이야?" → "ㅇㅇ 제발".
- **범위**: `engine/objects-camera.js` · `engine/gameplay-sim.js` · `engine/scene-sync.js` · `engine/career-sim.js` · `engine/core-scene.js` · `ui/career-hub.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄(기존 잔상 리본 재사용 · 드로우콜 증가 0 · 새 메시 0). 구속·판정·확률·물리·타이밍·대진표 코드 0줄.
- **① 원인 — 투수 시점이 초망원 텔레포토(`pitchCamGoal`: z0 45.6m · FOV 6.9°/8.4°)**
  - 정면 직진 포심은 화면상 거의 제자리에서 공 지름만 줄어드는 데 그 텔레포토가 Z축 깊이 속도를 눌러 **0.42초 동안 14.04px → 8.90px(수축 1.58배 · 1.093/s)** — 옆으로 휘는 슬라이더(시안 잔상)가 상대적으로 빨라 보였다. `b.trail` 도 전 구종 **10프레임** 똑같아 150+ 직구만의 파열감이 없었다.
- **② 투수 시점 원근감 업그레이드 (`engine/objects-camera.js` · `pitchCamGoal`)**
  - `z0` **45.6 → 35.0m**(마운드 뒤 10.6m 당김) · `fov0` **6.9° → 9.15°**(세로 8.4° → 10.9°) · `fov1` 7.6 → 10.15(세로 12.0) · `z1` 39.4 → 30.1(세로 30.9). 홈플레이트 평면 세로 범위 `2·z·tan(FOV/2)` = **5.50m → 5.60m** 로 **ABS 존·타자·포수 미트 화면 크기는 그대로** 두고 카메라만 가까워져 앞뒤 원근감이 살아난다(투수는 화면 아래에서 허리 위까지).
  - `cy = clamp(cy, 3.2, 6.4)` → **`clamp(cy, 2.2, 6.4)`**: 가까워진 카메라에서 공식이 주는 3.1~3.8m 를 그대로 쓰도록 하한을 낮췄다(높이 공식·42% 존 위치·`wantB` 역산 그대로).
  - 저속 구종(슬라이더·커브·체인지업·포크)은 기존 추적 비율을 35m 기준으로 **비례 축소**한 같은 선형 프로파일 — 기존 부드러운 푸시인 그대로.
- **③ 고속 직구 FOV 펀치 + 미트 포구 킥 (`engine/objects-camera.js` · `engine/gameplay-sim.js` `mittCatch`)**
  - `PITCH_FAST_KMH = 142` 인 `four`/`two` 는 비행 중 카메라가 뒤로 버티며(`camZ 35.0 → 34.7`) 화각을 `pr^1.5` 로 가속해 **9.15° → 10.6°**(세로 12.5°)로 넓힌다(= FOV 펀치). 화각을 좁히는 줌인은 공을 커 보이게 해 체감 속도를 깎으므로, 줌인 펀치는 포구 순간으로 옮겼다.
  - `mittCatch()`: 투수 모드·RTTS 투수에서 고속 직구(142km/h+)를 받으면 **`ENG.fovKick = -(1.0 + min(0.8, (kmh−142)·0.03))` · `S.shake = 1.8`** — 짧은 화각 펀치 + 미세 킥 "퍽!"(감쇠는 기존 `syncEngine` `exp(-dt·13)` · `S.shake −26/s` 그대로).
- **④ 직구 전용 화이트-골드 레이저 잔상 (`engine/gameplay-sim.js` `updatePitchFlight` · `engine/scene-sync.js` 잔상 리본)**
  - `four`/`two` 가 **140km/h+** 면 `b.trail` 버퍼 **10 → 18프레임**(비행 약 12m). `_pFast` 로 리본 색 `[1.0, 0.86+0.10k, 0.52+0.32k]` · `baseW 0.030+0.012k` · 알파 `fr^2.3·(1.05+0.35k)` · 꼬리 폭 `0.06+0.94·fr^1.15`(얇은 스피드 라인 + 테일 페이드, 구속 비례 k=(kmh−140)/20).
  - 슬라이더·커브·체인지업·포크는 기존 10프레임 곡선 잔상·구종 색 그대로. **같은 리본 지오메트리(TRAIL_MAX 42) 재사용 — 새 `new THREE.` 0 · 드로우콜 0 추가.**
- **⑤ 커리어 홈/원정 실제 구장 전환 (`engine/career-sim.js` · `engine/core-scene.js` · `ui/career-hub.js` · `assets/styles.css`)**
  - 원인: `careerStadiumIdFor(c)` 가 `kboStadiumOfClub(c.club)` 만 돌려줘 **키움이 144경기 내내 고척돔**, 모든 구단이 자기 홈구장에서만 뛰었다(홈/원정 개념 자체가 없었음).
  - `careerKboRoundOppInfo(year, myId, r)` 신설 — **대진표(상대·순서)는 그대로** 두고 상대 구단 고정 슬롯 + 9경기 블록(`floor(r/9)`) 홀짝으로 `home` 결정 → **상대당 홈 8·원정 8 · 시즌 합계 홈 72·원정 72**(`Math.random` 미사용 · `careerKboRoundOppInfo(...).oppId` 로 기존 `careerKboRoundOpp` 위임). `careerBuildSeason` 이 `schedule[i].home` 저장.
  - `careerGameHomeOf(c, g, idx)`(옛 세이브 → `home` 필드 없으면 라운드로 재계산, 고교·MLB → `null`) · `careerMatchHomeAway(c)`(정규시즌 `schedule[c.games]`, 가을야구 시리즈 차전 → `{ home, oppId, venueClub }`) : 가을야구는 **상위 시드 홈** 배분 — WC 전 경기 · 5전3선승 1·2·5차전 · 7전4선승 1·2·6·7차전.
  - `careerStadiumIdFor(c)`(core-scene): 원정이면 `kboStadiumOfClub(venueClub)` = **상대 구단 홈구장**(키움 원정 vs 두산 → `jamsil-doosan` 잠실, vs KIA → `gwangju-kia` 광주, vs 롯데 → `busan-sajik` 사직, vs 삼성 → `daegu-samsung` 대구, vs 한화 → `daejeon-hanwha`, vs NC → `changwon-nc`, vs SSG → `incheon-ssg`, vs kt → `suwon-kt`, vs LG → `jamsil-lg`), 홈이면 내 구단 구장. 고교·MLB·바로 한 판은 기존 기본 구장.
  - `careerNextStadiumInfo(c)` 가 다음 경기 구장 + `home` 반환 → `ui/career-hub.js` 다음 경기 카드 배지 **`🏟️ 홈 · 고척 스카이돔` / `🏟️ 원정 · 잠실`**(`.hbn-stad.away` 앰버 틴트 · 640px 이하 `st-short` = `원정 · 잠실`), 순위/일정 탭 경기 행마다 **`홈`/`원정` 칩**(`.hb-sched-row .opp .ha`).
- **실측 — 직구 스피드감 (`tmp/task72/probe72.py` before v0.68 / after v0.69 · 1024×640 · 같은 시드 10시나리오 · `2·rWorld·pxPerRad/d`)**:
  - **포심 154km/h**: 공 화면 지름 **14.04→8.90px (수축 1.58배 · 1.093/s) → 16.78→8.40px (수축 2.00배 · 1.660/s, ×1.52)** · 트레일 **10 → 18** · 화각 9.15°→10.04°(펀치).
  - **투심 149km/h**: 1.063/s → 1.664/s(×1.56) · 트레일 18. **타격/파울 직구**(152~154): 1.113→1.889/s(×1.70) · 1.134→1.921/s(×1.69). **RTTS 투수 포심**: 1.109→1.655/s(×1.49).
  - **슬라이더 138**: 0.979→1.425/s(×1.46) · 트레일 **10 유지** · 화각 9.16°→9.86°(푸시인 Z 35.0→31.5). **커브 124**: 0.879→1.283/s · **포크 137**: 0.973→1.417/s — 전부 트레일 10.
  - **포구 킥**: 포심 `dead` 첫 프레임 `fovKick −1.36` · `shake 1.8` / 슬라이더 `0` · `0`.
  - **물리 0-diff**: 10시나리오 전 프레임 공 좌표·속도·페이즈·kmh(154/149/138/124/137) before=after 완전 일치.
- **실측 — 커리어 홈/원정 (`tmp/task72/probe_career72.py` 키움 `kbo-kiwoom` 144경기)**:
  - 홈 **72**·원정 **72**, 9개 상대 모두 **8홈·8원정**. 24경기 연속 진입(`applyMatchStadium`)에서 홈 → `gocheok-kiwoom`, 원정 → `daejeon-hanwha`(1차전) · `daegu-samsung`(3차전) · `jamsil-doosan`(4차전) · `suwon-kt`(5차전) · `busan-sajik`(9차전) · `gwangju-kia`(11차전) · `changwon-nc`(12차전) · `incheon-ssg`(13차전) · `jamsil-lg`(14차전) — `stadiumRoot.name = stadium:<id>` · `currentStadiumInfo().id` 매 경기 전환.
  - **WebGL 누수 0**: `renderer.info.memory` 지오메트리 **46** · 텍스처 **14** 로 24회 전환 내내 불변(부팅 직후 118/34 → 전환 후 46/14). 옛 세이브(`home` 제거) 12경기 완전 동일. 가을야구 WC 2경기 홈(4위) · 준PO 상위 1·2·5 홈 · KS 상위 1·2·6·7 홈. 고교·MLB·바로 한 판 → `gwangju-kia`.
  - 허브 UI: `hub_away.png` `🏟️ 원정 · 잠실 야구장 (서울종합운동장 야구장)` · `hub_home.png` `🏟️ 홈 · 고척 스카이돔` · 390×844 `원정 · 잠실`. 일정 행 `2차전 홈 NC` · `4차전 원정 삼성` · `5차전 원정 두산`.
- **검증 (`tmp/task72/verify72.py` · `probe72.py` · `probe_career72.py` · `shots72.py` · `shots_career72.py` · `nodiff71.py`)**: before/after 프로브 수치 자동 판정 · 물리 0-diff · 타자 모드·RTTS 유격수 700프레임 0-diff · `verify17_fly.py` 0 FAIL · esprima 0(27 .js + index 인라인 2블록) · scope_check 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄. 스크린샷 `tmp/task72/shots/before_four_flight.png` · `after_four_flight.png` · `kiwoom_away_jamsil.png` · `kiwoom_home_gocheok.png` · `hub_away.png` · `hub_home.png`.
- **보호**: 67차 6구종 무브먼트·고교 135km/h·구속 상한(152/160/165) · 68차 벌크업·에이징 · 69차 P 놓침 실책 제거·pcP 삭제 · 70차 수동 드래그 피벗(내 캐릭터 기준) · 71차 `PITCH_CAM_SPD = 1.8` 복귀 감쇠·slerp · RTTS P walkup · 구속 칩 13/15px·2.4초 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.69-stable` · 백업 `/workspace/backups/baseball-3d_72nd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 61. 73차 — 투구 공 뒤 하얀색 줄(트레일 리본) 제거 (v0.70)

- **요청**: 사용자 "그 공 뒤에 있는 하얀색 줄 그거 없애줘".
- **범위**: `engine/scene-sync.js` · `engine/gameplay-sim.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄(새 메시·머티리얼·드로우콜 0 추가). 구속·판정·확률·물리·카메라(`pitchCamGoal`) 코드 0줄.
- **① 원인 — 투구 비행 중에도 잔상 리본이 그려졌다 (`engine/scene-sync.js` `syncBallAndTrail`)**
  - 공 트레일 리본(`ENG.trail`, `AdditiveBlending` 화이트-골드)은 `if (b.visible && n >= 2)` 하나로 투구(`S.phase === "pitch"`)·타구(`"play"`)·RTTS 송구·리플레이를 전부 그렸다 — 투구 구간 색 `PITCH_TRAIL_RGB`(포심 `[1.0,0.95,0.78]`)라 공 뒤에 **하얀 줄**로 보였다.
  - 72차의 고속 직구 강조(`_pFast` · 알파 `fr^2.3·(1.05+0.35k)` · 18프레임 버퍼)로 꼬리가 더 길고 밝아져 눈에 띄었다.
- **② 수정 — 투구 중에는 트레일 리본을 그리지 않는다 (`engine/scene-sync.js` `syncBallAndTrail`)**
  - 조건을 `if (b.visible && n >= 2)` → **`if (b.visible && n >= 2 && S.phase !== "pitch")`** 로 바꿨다. 투구 비행 동안 `else` 가지가 **`ENG.trail.visible = false`**(그리고 직전 프레임의 `drawRange` 는 그대로 둬도 메시가 안 그려져 픽셀 0)로 떨어뜨린다.
  - **타구(`"play"`) · RTTS 송구(`isRttsThrow`) · 리플레이(`S.replay`) 트레일은 그대로** — 조건은 `phase === "pitch"`만 배제하므로 타구 잔상·홈런 궤적·송구 레이저는 0-diff.
  - 투구 구간 리본 색·두께·알파 계산(`isPitch`·`_pFast` 등)은 코드 그대로 남아 있지만 `S.phase !== "pitch"` 게이트로 도달하지 않는다(되돌리기 쉽게 최소 diff).
- **③ 72차 직구 18프레임 버퍼 원복 (`engine/gameplay-sim.js` `updatePitchFlight`)**
  - `const _trailMax = (... 140km/h+ ) ? 18 : 10;` 삭제 → **`if (b.trail.length > 10) b.trail.shift();`** 로 원복. 트레일을 그리지 않으니 버퍼만 기존 10프레임으로 되돌렸다(연출 전용 · 물리 0-diff).
- **실측 — `tmp/task73/probe73.py` before(v0.69) → after(v0.70) · 1024×640 · 같은 시드 9시나리오(투수 모드·RTTS 투수 × 포심·투심·슬라이더·커브 · 파울·안타 · RTTS 유격수)**:
  - 투구 `pitch` 프레임 중 리본 표시(`ENG.trail.visible`): **포심 153km/h 25/27 → 0/27** · **투심 149 25/27 → 0/27** · **슬라이더 138 28/30 → 0/30** · **커브 124 31/33 → 0/33** · **RTTS 투수 포심 154 25/27 → 0/27** · **RTTS 유격수 투구 28/30 → 0/30** — 투구 프레임 리본 메시 표시 0(`ENG.trail.visible = false` · 숨김 동안 `drawRange` 옛 값은 남지만 안 그려짐).
  - **타구 `play` 트레일 before=after 동일**: 파울 81/84 · 안타 172/178 · RTTS 유격수 58/144 (표시 프레임 수·`drawRange` 최대 126 그대로).
  - **0-diff**: 9시나리오 전 프레임에서 카메라 `pz·py·ty·fov·cfov` · 공 `x·y·z·vx·vy·vz` · `phase` · `kmh` before=after 완전 일치. 차이는 `b.trail` 길이(포심·투심 18→10 원복)뿐.
- **스크린샷 — `tmp/task73/shots/after_four_no_trail.png`**(포심 154km/h 비행 중 · `pz 34.932` · `fov 9.352` · `bz 9.125`): 공 뒤 하얀 줄 없음. 직전 `before_four_mid.png` 대비 바뀐 픽셀 **342개 = 공 주변 리본 301px + FPS 표시 41px**.
- **검증 (`tmp/task73/verify73.py` · probe73.py · shots73.py)**: esprima 0(27 .js + index 인라인 2블록) · `scope_check` 미정의 참조 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.70 · index v0.70 · ARCHITECTURE 61장.
- **보호**: 72차 `pitchCamGoal` `z0 35.0m` · FOV 9.15°~10.6° 원근감 · 고속 직구 FOV 펀치 · 미트 포구 순간 `ENG.fovKick` + `S.shake 1.8` · 커리어 홈/원정 실제 구장 전환 · 67~71차 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.70-stable` · 백업 `/workspace/backups/baseball-3d_73rd_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 62. 74차 — 투수 시점 타석 출입(walkup) 화면 밖으로 이동 (v0.71)

- **요청**: 사용자 "그 투수 시점에서 타자가 화면 아에 밖에서 튀어나오게 해줘" · "막 포수 옆에서 생성되어서 나갔다가 들어오는게 마음에 안들러".
- **범위**: `engine/present.js` · `engine/scene-sync.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄(새 메시·머티리얼·드로우콜 0 추가). 물리·판정·확률·카메라(`pitchCamGoal`)·포즈(`poseFielder`) 코드 0줄.
- **① 원인 — `WALKUP_DUG` 가 투구 텔레포토 화면 안이었다 (`engine/present.js`)**
  - 31차 좌표 `WALKUP_DUG = { home: { x: 2.7, z: 0.9 }, away: { x: -2.7, z: 0.9 } }` 는 포수 옆 온덱 자리. 72차 투구 카메라(`pitchCamGoal` `z0 35.0m` · FOV 9.15°)가 홈플레이트 평면에서 담는 세계 좌표 폭은 16:9 ≈ ±4.8m · 1024×640 ≈ ±4.4m · 20:9(844×390) ≈ ±5.9m 라서 x=±2.7m 는 **화면 안(NDC 0.42~0.82)** — 직전 타자가 화면 안에서 멈춰 사라지고 다음 타자도 화면 안 같은 자리에서 뿅 생성돼 걸어 들어왔다.
- **② 수정 — 투수 시점만 화면 밖 좌표 `WALKUP_FAR` (`engine/present.js`)**
  - `const WALKUP_FAR = { home: { x: 9.2, z: 0.9 }, away: { x: -9.2, z: 0.9 } };` — `walkupSpec(kind, opts)` 에서 `far = opts.mode === "pitch"`(투수 모드 · RTTS 투수)일 때만 이 좌표를 쓴다. 타자 모드(`bat`)는 기존 `WALKUP_DUG ±2.7m · 1.55s` 그대로(0-diff).
  - `WALKUP_FAR_SPD_IN = 4.4` · `WALKUP_FAR_SPD_OUT = 6.0` (m/s) — `dur = dist / 속도`. 원정 더그아웃 8.484m → **퇴장 1.414s · 입장 1.928s**, 홈 더그아웃 9.961m → **퇴장 1.660s · 입장 2.264s**(기존 0.62s/1.55s).
  - `walkupFarEase(u)` — 처음·끝 15%만 부드럽게 가감속하고 중간은 일정 속도(가속도 연속 · 최고 속도 = 평균의 1.176배 = 4.4 / 6.0 m/s)인 조깅 페이스. 각 walkup 스펙에 `far` · `dist` · `pe`(직전 eased 위치) · `dur` 를 담는다.
  - `WALKUP_FAR_PH_PER_M = 2.5` (rad/m) — 보폭 위상 `runPh` 를 시간이 아니라 **실제 이동 거리(Δe × dist)** 에 비례해 진행(발 미끄러짐 0). 조깅 보폭 `stride 0.62`(입장) · `0.56`(퇴장), 퇴장은 기존처럼 고개 숙임(`gazePitch 0.62`) + 배트 숨김.
- **③ `engine/scene-sync.js` `syncBatter`** — `e = wu.far ? walkupFarEase(u) : u * u * (3 - 2 * u)` · `if (wu.far) { runPh += max(0, e - pe) * wu.dist * WALKUP_FAR_PH_PER_M; pe = e; }` · `stride: wu.far ? (wu.headDown ? 0.56 : 0.62) : (wu.headDown ? 0.36 : 0.42)`. 기존 31·45차 타자 모드 걷기 경로는 무변경.
- **실측 — `tmp/task74/probe74.py` before(v0.70) → after(v0.71) · 같은 시드(780) 삼진 → 퇴장 → 입장 · 타자 메시(배트·그림자 포함) 바운딩박스 8꼭짓점 NDC (`pitch_k3`, 원정 더그아웃)**:

| 해상도 | 입장 시작(t=0.02) before → after | 퇴장 끝(t=1.40) before → after | 입장 중간(t≈0.5dur) after |
|---|---|---|---|
| 1280×720 | 0.46~0.61 → **1.78~1.94** | 0.48~0.70 → **1.81~2.03** | 0.89~1.09 (가장자리 진입) |
| 1024×640 | 0.42~0.82 → **1.98~2.16** | 0.42~0.82 → **2.01~2.26** | 0.99~1.22 (가장자리 진입) |
| 844×390 (20:9) | 0.38~0.50 → **1.46~1.60** | 0.40~0.57 → **1.48~1.67** | 0.73~0.90 (화면 안) |
| 390×844 (세로) | 1.23~2.37 → **5.53~6.69** | 1.23~2.37 → **5.53~6.69** | 2.75~3.78 (아직 밖 · t=1.50s 에 가장자리 진입) |

  - 4개 해상도 모두 입장 시작·퇴장 끝에서 타자 메시 가장 안쪽 모서리까지 **|NDC x| ≥ 1.46** (기준 1.15 이상 · 화면 픽셀 0). RTTS 투수(`rttsP_k3`)도 동일, 안타 뒤 입장(`pitch_hit`)도 시작 1.82~2.42(카메라 이동 중) → 화면 밖 입장.
- **흐름·상호작용 — `tmp/task74/interact74.py` (1024×640)**: 삼진 뒤 `walkup out 1.414s`(타자 root x -0.74 → -9.20m, 85프레임) → 화면 밖 같은 지점에서 `walkup in 1.928s`(-9.20 → -0.74m, 116프레임) → `aim`. 전환 포함 전 프레임 위치 점프 최대 **0.1176 m/f**(=7.06 m/s, 조깅 최고 속도) · 텔레포트/재등장 0프레임. 같은 타석(스트라이크 뒤) walkup 재실행 **0회** · Space·캔버스 클릭 스킵 즉시 `aim`(입장·퇴장 모두) · 하단 `#walkup-bar` 표시/숨김 정상.
- **0-diff**: 비-walkup(`pitch·play·dead`) 프레임은 4시나리오에서 타자·공·판정·구속·카메라 완전 일치. 입장이 길어진 만큼 카메라가 더 수렴해 walkup 직후 `aim` 첫 7프레임만 카메라가 미세하게 다르고(예: `pz 34.989` vs 34.913) 곧 일치. `bat` 모드 walkup 93프레임은 위치·yaw·runPh·카메라·자세 0-diff.
- **스크린샷 — `tmp/task74/shots/`**: `walkup_in_start.png`(입장 t=0.05s · 타자 전혀 없음) · `walkup_in_mid.png`(t=1.20s · 오른쪽 가장자리에서 걸어 들어오는 중) · `walkup_in_edge.png` / `walkup_in_late.png`(t=1.47 / 1.73s · 조깅 보폭) · `walkup_out_mid.png`(퇴장 t=0.47s · 고개 숙이고 오른쪽 밖으로) · `walkup_out_end.png`(t=1.40s · 화면에 타자 없음) + `walkup_844_in_start.png` · `walkup_844_in_mid.png` · `walkup_844_out_end.png` · `walkup_390_out_end.png`.
- **검증 (`tmp/task74/verify74.py` · probe74.py · interact74.py · shots74.py)**: 4개 해상도 × 4시나리오 NDC 기준 자동 판정 · esprima 0(27 .js + index 인라인 2블록) · `scope_check` 미정의 참조 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.71 · index v0.71 · ARCHITECTURE 62장.
- **보호**: 72차 `pitchCamGoal` `z0 35.0m` · FOV 9.15°~10.6° 원근감 · 고속 직구 FOV 펀치 · 미트 포구 순간 `ENG.fovKick` + `S.shake 1.8` · 73차 투구 중 하얀 줄 제거(`S.phase !== "pitch"` · `b.trail.length > 10`) · 커리어 홈/원정 실제 구장 전환 · 67~73차 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.71-stable` · 백업 `/workspace/backups/baseball-3d_74th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · SHA-256 일치.

## 63. 75차 — 커리어 투수 하이라이트(SP 선발 · RP 중간 계투 · CP 마무리) + 투수 보직 선택 (v0.72)

- **요청**: 사용자 "투수 플레이 할때 이닝 끝나도 그냥 계속 다음 회로 계속 가네? 투수 플레이도 하이라이트 처럼 바꿔줘" · "그리고 그 중간 투수랑 마무리 투수도 추가해주고 ㅇ기 핵심 타자에 던지고 뭐 마무리 투수면 나머지 얼마 안되니까 다 던지게 하고" — 선택 카드 **"위기·핵심 타자 4~6명만 던지기 (주자 있거나 1~3·6~7·9회 클러치 상황, 나머지 빠른 시뮬)"** 확정.
- **범위**: `engine/rtts-chance-highlight.js` · `engine/gameplay-sim.js` · `engine/game-loop.js` · `engine/test-hooks.js` · `ui/career-core.js` · `ui/career-hub.js` · `ui/title-ui.js` · `index.html` · `assets/styles.css` · `data/patch-notes.js` · `ARCHITECTURE.md` — `new THREE.` 0줄(새 메시·머티리얼·드로우콜 0 추가). 기존 야수 `S.hl` · '바로 한 판' 투수 모드 0-diff.
- **① 원인**: 7차 하이라이트(`S.hl`)는 야수 8포지션(`S.career.pos !== "P"`)에만 붙었고, 커리어 투수는 9이닝 내내 매 타자를 직접 던지며 이닝→다음 이닝으로 계속 이어졌다. 투수 보직 개념(`pRole`)도 없었다.
- **② `S.hlPitch` 신설 (`engine/rtts-chance-highlight.js`)**: `hlpNewState()` 가 `S.careerOn && S.career.pos === "P"` 인 커리어 경기에서만 생성되고(야수·바로 한 판은 `null` → 기존 흐름 0-diff). 상태 `{ on, role, plan, done, entered, finished, entryInn, endInn, leadAtEntry, forceInn, stats{batters,outs,k,bb,hits,hr,runs,er,pitches,saves,holds,wins}, directLog, simLog }`. `startMode`(gameplay-sim)에서 초기화, `beginAtBat` 맨 앞에서 `hlpAtBatPlan()` 이 직접 투구(return true)와 스킵 시뮬(return false)을 가른다. 직접 투구 타석이 끝나면 `afterPlay` → `hlpRecordDirect()` 가 `S.st.kPitch/bbPitch/hr`, `S.hits.away/runs.away`, `S.outs`, `S.pitchCount.home` 스냅폭 차분으로 기록한다. 하프 종료는 `finishHalf` → `hlpFinishHalf()` 훅.
- **③ 선발 SP**: `HLP_SP_PLAN_MIN 4` ~ `HLP_SP_PLAN_MAX 6` — `hlpIsKeyBatter()` (1회 첫 타자 · 2회 득점권 · 3~6회 득점권/주자/5회 이후 1점차/중심타선+주자 · 7회 득점권 승부처). `hlpShouldDirectNow()` 가 남은 이닝이 부족하면(`(plan-done) >= 남은 이닝`) 이번 이닝 첫 타자부터 목표 인원까지 연속 직접 투구(`forceInn`). 목표를 채우거나 7회가 끝나면 `hlpEndOuting()` → 나머지는 불펜 시뮬로 경기 종료→결산.
- **④ 중간 계투 RP**: `HLP_RP_PLAN_MIN 2` ~ `HLP_RP_PLAN_MAX 4` — 1~5회 스킵, 6~8회 접전(≤3점차) 등판, 끝내 접전이 아니면 8회초 등판 기회(그 이닝은 최대 3명까지 연속 직접). 홀드는 등판 시 1~3점 리드 → 교체 시 리드 유지 + 1아웃 이상이면 `stats.holds=1` + `careerXpEvent("pitch_hold")`.
- **⑤ 마무리 CP**: 1~8회 스킵 중 `hlpCpTuneScore()` 가 점수가 벌어지면 3점차 이내로 줄이고 8회말 종료 시 홈팀이 지고 있으면 동점으로 맞춰 9회초를 항상 동점~3점차 리드로 연다. 9회초 등판(`leadAtEntry`) 후에는 모든 타자를 스킵 없이 직접 투구하며 9회말·연장 10~12회도 계속 마운드에 오른다. `hlpFinalize(result)` 가 등판 시 1~3점 리드 + `lostLead` 없음 + 승리 → `stats.saves=1` + `careerXpEvent("pitch_save")`, 동점 등판 후 승리 → `stats.wins=1` 을 확정한다(경기 결과 반영 전 `finishGame` 에서 호출).
- **⑥ 스킵 오버레이·체력·기록**: 기존 `#hl-sim-cover`/`body.hl-skip-on` 재사용(`hlCoverShow/Update/Hide` 를 투수 분기로 확장 — 진행률 "SP 선발 1/4 · 1K · 0실점", CP "CP 마무리 · N명 · N아웃"). `hlpSimStep()` 이 비하이라이트 타석을 한 하프씩 묶어 시뮬하고 `hlpAdvanceHalf()` 가 0.10초 대기로 하프를 이어 점수·이닝이 프레임마다 갱신된다. 다음 핵심 타자는 `HL_SKIP_MIN_SHOW 0.46s` 오버레이 뒤 진입. 스킵 시뮬은 `rttsSimOnePA` 재사용(`_hlSim = hlOn() || hlPitchOn()` — 투수 하이라이트에서만 `HL_STAM_PER_PITCH 0.93%`·시뮬 투구수), `hlpSimOnePA()` 가 내가 마운드에 있던 타석의 아웃·K·BB·피안타·홈런·실점·투구수를 `stats` 에 합산. 커리어: `zeroCareerStats` 에 `sv`·`hld` 추가(옛 세이브 자동 0), `careerApplyGame`·`careerApplyPostseasonGame` 이 `S.hlPitch` 경기에서 `outs/runs/hits/k/sv/hld/wins` 를 `stats` 로 집계하고 `out.hlPitch` 요약을 남기며, 결과 카드에 세이브 ✔·홀드 ✔ 칸, XP 이벤트 `pitch_save`·`pitch_hold` 신설.
- **⑦ 보직 UI**: `career.pRole` ("SP"|"RP"|"CP", `careerPRole`/`careerSetPRole` — 슬롯별 독립 저장, 옛 투수 세이브는 `careerSanitize` 가 SP 자동 호환, 야수는 null). 새 커리어 셋업(`#setup-prole` · `setupPRole` · `syncSetupPRoleUI`)에서 포지션이 P 면 SP 선발/RP 계투/CP 마무리 칩 표시, `careerCreateInSlot(id,name,pos,club,pRole)` 로 전달. 허브 다음 경기 카드 `#hbn-role-chip` 배지(⚾ SP 선발 등) + '내 스텟' 카드 `careerPRoleRowHtml` 토글 칩(`.hbp-chip[data-prole]`, 즉시 저장·재렌더), 통산 줄에 세이브·홀드 추가. 인게임 `#hl-badge` 는 `hlpRoleLabel` 로 "하이라이트 · CP 마무리 (9회 · 1아웃) 투구 1구 · 1K · 0실점" 처럼 보직 상시 표시(스킵 중 "⏩ 하이라이트 스킵 SP 선발 1/4"). 시작 배너 "⭐ 투수 하이라이트 · SP 선발" 안내. 테스트 훅 `__BB.hlp` · `__BB.career.setPRole/pRole/createP`.
- **실측 — `tmp/task75/probe75.py` (1024×640, 커리어 경기 시작→결산 끝까지)**:
  - **SP(seed 7515)**: plan 4 · 직접 투구 **1·5·6·7회 4/4명** · 7회 종료 · **19아웃 · 9K · 1BB · 4피안타 · 0실점 · 85구**(직접 4구 + 스킵 시뮬 81구) · 오버레이 136프레임 · 커리어 시즌 `outs 19 · k 9 · hits 4 · runs 0 · wins 1` · 팀 13:8 승리.
  - **RP(seed 7509)**: **6회 등판 · 4/4명(직접 4 + 시뮬 3) · 6아웃 · 4K · 피홈런 1 · 1실점 · 14구 · 홀드 1** · 시즌 `outs 6 · k 4 · runs 1 · hits 1 · hld 1` · 3:2 승리 · 오버레이 137프레임. 시드 7502/7505/7508 은 8회 등판 3명, 7507 은 6회 등판 홀드 1(팀 5:6 패) 확인.
  - **CP(seed 7503)**: **9회초 등판 · leadAtEntry 1(7:6) · 3타자 3K 3아웃 · 3구 · 세이브 1** · 시즌 `outs 3 · k 3 · sv 1` · 7:6 승리. 연장(7521/7522/7524): 동점 등판 → 10~12회 전부 직접 투구 후 끝내기 승(6K/12K 4이닝/9K) → `wins 1 · saves 0`.
  - 세 시나리오 모두 pageerrors 0 · consoleErrors 0.
- **0-diff 회귀**: before(v0.71 `886647b`) 대비 — 커리어 유격수 하이라이트(SS seed 7601, 900프레임) 와 '바로 한 판' 투수 모드(pitch seed 7602, 700프레임) 전 프레임 phase·시간·점수·안타·아웃·타순·베이스·공 좌표/속도·카메라·walkup·`S.hl` 진행도·`S.hlPitch === null` **차이 0프레임**.
- **UI 실측 — `tmp/task75/shots75.py` · `ui75.json`**: 1024×640·390×844 에서 허브 보직 토글 SP→RP→CP→SP 클릭 모두 `pRole`·`#hbn-role-chip`·설명 갱신, 칩 `scrollWidth == clientWidth`(잘림 0)·카드 이탈 0; 셋업 UI 포지션 P → 보직 칩 표시 → CP 선택 → 입단 → `career.pRole === "CP"` · 허브 배지 ⚾ CP 마무리. 스크린샷 `shots/career_hub_prole.png` · `pitch_hl_skip_cover.png` · `pitch_hl_cp_9th.png` + `career_hub_prole_390.png` · `setup_prole_390.png` · `setup_prole_1024.png`.
- **검증 (`tmp/task75/verify75.py` · probe75.py · shots75.py)**: esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 미정의 참조 0 · `verify17_fly.py` 0 FAIL · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.72 · index v0.72 · ARCHITECTURE 63장.
- **보호**: 72차 `pitchCamGoal` `z0 35.0m`·FOV 9.15°~10.6°·고속 직구 FOV 펀치·미트 포구 킥 · 73차 투구 중 하얀 줄 제거(`S.phase !== "pitch"` · `b.trail.length > 10`) · 74차 `WALKUP_FAR ±9.2m` 화면 밖 출입 · 커리어 홈/원정 실제 구장 전환 — 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.72-stable` · 백업 `/workspace/backups/baseball-3d_75th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.72` · SHA-256 일치.

## 64. 76차 — 먼 외야 플라이 아웃 뒤 마운드 복귀 카메라 땅바닥 회전 제거 (v0.73)

- **요청**: 사용자 "멀리 간 플라잉 아웃 이후에 화면 이동이 되게 이상해 갑자기 땅바닥 보면서 도는데 어지럽고 땅을 한 3초를 보고있음" — 외야 플라이 아웃 → 마운드 복귀 카메라가 3초간 땅을 내려다보며 도는 현상.
- **범위**: `engine/objects-camera.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` 4파일 — 코드 변경은 `updateCamera(dt)` 의 투수 비타격 전환 분기 1곳뿐. `new THREE.` 0줄 · 물리·판정·공·연출 0-diff.
- **① 원인 (`engine/objects-camera.js` `updateCamera(dt)`)**: 71차의 투수 시점 복귀 감쇠 `pitchSmooth = pitcherCam && S.phase !== "play" && S.phase !== "pitch"`(`PITCH_CAM_SPD = 1.8`/s)가 타구 추적(`track`)·포구(`caught`)·송구(`throw`)·파울(`foul`) → `dead` 복귀에도 적용됐다. 먼 외야 플라이 아웃(75m+) 직후 카메라는 외야 방향을 보며 마운드 카메라(`(0, ~3.6, 35.0)`)와 **거리 43m · 시선 각도 167°** 차이 → 1.8/s slerp 이 위치(외야→마운드)와 시선(전방 +z → −z)을 동시에 보간하며 시선이 아래로 꺾여 **정면 땅(dirY −1.0)을 보며 도는 프레임 85프레임**(1.4초) · 마운드 이탈 203프레임(3.38초)이 이어졌다. RTTS 투수(`isRttsP`)도 3인칭 수비 카메라(거리 21m · 각도 154°) → 마운드 복귀가 151프레임(2.52초) 땅 회전.
- **② 수정 (`engine/objects-camera.js` `updateCamera`)**: `pitchSmooth && !rttsDragHeld && k < 1` 안에서 현재 카메라 ↔ 목표 마운드 카메라의 `posDist = |camGoal − cam|` 와 시선 `cdot = (cam.t − cam.p) · (camGoal.t − camGoal.p) / (|·||·|)` 을 구해 **`posDist > 14 || cdot < 0.3`(약 72°+)이면 `k = 1` 즉시 컷**(`let k`). 외야 아웃 → 마운드 컷(실제 중계·MLB The Show와 같은 전환). 작은 전환(`dead → aim → walkup`, 투구 뒤 복귀: 거리 ≤ 14m · dot ≥ 0.3)은 71차의 `PITCH_CAM_SPD = 1.8` slerp 그대로 0-diff. `rttsCamDrag` 수동 드래그(`rttsDragHeld`)·`camSnapNext` 기존 스냅은 무변경.
- **실측 — `tmp/task76/probe76.py` before(v0.72 `05651ff`) → after(v0.73) · 1024×640 · 시드 7601 · 강제 타구(exit 43 · launch 32 · spray 0/±22) → CF 83.3m · LF/RF 82.2m 플라이 아웃**:

| 시나리오 | before dead 첫 프레임 | before 땅 프레임(dirY<−0.30) · 최저 dirY · 마운드 이탈 | after dead 첫 프레임 | after 땅 프레임 · 이탈 |
|---|---|---|---|---|
| pitch CF 83.3m | posDist 43.08m · dot −0.974 · fov 29.38 · dirY −0.139 | 85프레임 · **−0.9998** · 203프레임(3.38s) | **posDist 0.000 · dot 1.000 · fov 9.15 · dirY −0.0906** | **0 · 0** |
| pitch LF 82.2m | posDist 43.21m · dot −0.932 · fov 29.38 | 54프레임 · −0.50 · 203프레임 | posDist 0.000 · dot 1.000 · fov 9.15 | 0 · 0 |
| pitch RF 82.2m | posDist 43.21m · dot −0.932 · fov 29.38 | 54프레임 · −0.50 · 203프레임 | posDist 0.000 · dot 1.000 · fov 9.15 | 0 · 0 |
| rttsP CF 83.3m | posDist 21.49m · dot −0.897 · fov 47.47 · dirY −0.360 | 76프레임 · **−1.000** · 151프레임(2.52s) | posDist 0.000 · dot 1.000 · fov 9.15 · dirY −0.0906 | 0 · 0 |
| rttsP LF 82.2m | posDist 21.17m · dot −0.813 · fov 47.47 | 70프레임 · −0.70 · 151프레임 | posDist 0.000 · dot 1.000 · fov 9.15 | 0 · 0 |
| rttsP RF 82.2m | posDist 21.17m · dot −0.813 · fov 47.47 | 70프레임 · −0.70 · 151프레임 | posDist 0.000 · dot 1.000 · fov 9.15 | 0 · 0 |

- **0-diff 회귀 — `tmp/task76/probe76.py` before → after**: 작은 전환 6종(`pitch`·`rttsP` × 가운데 스트라이크 · 바깥 볼 · 삼진→walkup out/in→aim) 전 프레임 카메라·위상·점수 **차이 0행**(각 122·122·316 / 122·122·326행) — 투구 푸시인 뒤 `PITCH_CAM_SPD 1.8` 복귀 그대로. 플라이 아웃 6종도 아웃 전 202프레임(타구 추적·포구) 0-diff, 아웃 뒤 `phase`·`play`·`walkup` 진행 0-diff(달라진 것은 마운드 복귀 카메라뿐).
- **스크린샷 — `tmp/task76/shots/`**: `after_flyout_return_f1.png`(83.3m 플라이 아웃 직후 첫 프레임 — 곧바로 마운드 시점 `(0, 3.61, 35.0) · fov 9.15` · 포수·심판·타자 정면 · 땅바닥 0) · `after_flyout_return_f30.png`(0.5초 뒤 같은 마운드 화면 유지).
- **검증 (`tmp/task76/verify76.py` · probe76.py · shots76.py · verify17_fly.py)**: esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 미정의 참조 0 · `verify17_fly.py` 0 FAIL · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.73 · index v0.73 · ARCHITECTURE 64장.
- **보호**: 72차 `pitchCamGoal` `z0 35.0m`·FOV 9.15°~10.6°·고속 직구 FOV 펀치·미트 포구 킥 · 73차 투구 중 하얀 줄 제거(`S.phase !== "pitch"` · `b.trail.length > 10`) · 74차 `WALKUP_FAR ±9.2m` 화면 밖 출입 · 75차 커리어 투수 하이라이트 `S.hlPitch`·보직 SP/RP/CP — 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.73-stable` · 백업 `/workspace/backups/baseball-3d_76th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.73` · SHA-256 일치.

## 65. 77차 — 모자 후두부 머리카락 관통 제거 + 투수 시점 전신 프레이밍 (v0.74)

- **요청**: 사용자 "투수 후두부에 머리카락 모자 뚫고 나온거 고쳐줘" · "그리고 투수 시점에서 투수 몸 전체가 나오게 해야해" — 두 수정을 한 차수(v0.74)로 묶었다.
- **범위**: `engine/rigs.js` · `engine/objects-camera.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` 5파일 — 새 3D 메시·머티리얼·드로우콜 0(`new THREE.` 0줄) · 게임플레이(물리·판정·확률·공·포즈) 0-diff.
- **① 후두부 머리카락 관통 (`engine/rigs.js` `makeRig`)**:
  - 원인: `hair` 구체 `scale(0.090, 0.082, 0.090)` · `pos(0, 0.034, -0.026)` → 뒤쪽 z=-0.116, 모자 `dome` `scale(0.094, 0.076, 0.098)` · `pos(0, 0.050, -0.010)` → 뒤쪽 z=-0.108 → hair 가 dome 뒤통수를 8mm 뚫고 나왔다. 헬멧만 `hair.visible=false` 이고 캡 착용 리그(투수·포수·심판·야수 7·주자 4 = 14리그)는 hair 가 그대로 켜져 있었다.
  - 수정: `hair.scale.set(0.090, 0.082, 0.078)` · `hair.position.set(0, 0.034, -0.024)` — 뒤쪽 z=-0.102 로 dome 안쪽 6mm. x/y 반지름 · `hairBack` · 헬멧 · dome 은 무변경(옆·아래 머리 실루엣과 목선 마감 유지).
  - 실측 `tmp/task77/geom77.py` (hair 정점 221개 vs dome 타원체): before 관통 정점 **8개 · 최대 5.15mm 돌출 · 뒤 간격 −8mm** → after **0개 · 최대 −3.71mm · 뒤 간격 +6mm** — 캡 착용 전 리그 동일.
- **② 투수 시점 전신 프레이밍 (`engine/objects-camera.js` `pitchCamGoal` · `pitchAnchors`)**:
  - 원인: `fov0 9.15°(세로 10.9°)` · `z0 35.0m` · `wantB = 1.95 + 0.12·halfAtPit` 로 투수 머리(y≈1.95m)를 화면 아래 56%에 앉힘 → 허리 아래가 하단 투수 도크(`#dock-pitch`) 아래로. before 발끝 px vs 도크 top: 1024×640 **767.4 vs 485.1** · 1280×720 887.7 vs 543.1 · 844×390 480.9 vs 237.1 · 390×844 949.1 vs 667.1 · RTTS P 1024×640 789.1 vs 516.1.
  - 수정: 상단 앵커 = 타자 배트 끝(`y=1.654m, z=0.26m`) → `--callout-top + 22px`, 하단 앵커 = 투수 발끝(마운드 `y=0.265m`) → `dockTop − max(12px, 3%H)`. 기준 카메라 `PITCH_Z0 42.0m` · `PITCH_Z0_CY 4.4m` 에서 두 앵커 px 에 맞도록 **fov0 역산**(1024×640 11.69° · 1280×720 11.29° · 390×844 10.13° · 844×390 15.29° · RTTS P 11.69°) 후 매 프레임 (배트 끝→발끝) 각도차 = `u·(ndcTop − ndcFeet)` 이 되는 **cy 뉴턴 5회** + **lookY 역산**. 앵커는 뷰포트·모드별 1회 캐시(도크가 실제 보일 때만)하고 잡히는 프레임에 `camSnapNext` 스냅. `PITCH_Z0_PUSH 2.2m`(72차 4.9 → 2.2 — 전신 프레임 유지용 변화구 다가감).
  - 72차 유지: fast 화각 **fov0→fov0+1.45°(세로 +1.6°)** @ `pr^1.5` · camZ `z0→z0−0.3m`; slow **fov0→fov0+1.0°**; 미트 포구 킥(`ENG.fovKick` + `S.shake 1.8`)·`PITCH_FAST_KMH 142` 무변경.
- **실측 — `tmp/task77/probe77.py` after(v0.74) · 투수 발끝~모자 끝 vs 도크 top**:

| 화면 | fov0 | 투수 상단~발끝 px | 도크 top (여유) | 존 px | 모자 끝 ↔ 존 아래 | 타자 배트 끝 |
|---|---|---|---|---|---|---|
| 1024×640 | 11.69° | 235.6~470.8 | 485.1 (**14.3px 위**) | 154.2~213.8 | 21.8px | 124.8 (콜아웃 121.8 아래) |
| 1280×720 | 11.29° | 253.4~527.2 | 543.1 (**15.9px 위**) | 158.5~227.9 | 25.5px | 124.2 |
| 390×844 세로 | 10.13° | 291.0~649.3 | 667.1 (**17.8px 위**) | 166.9~257.7 | 33.3px | 122.1 |
| 844×390 가로 | 15.29° | 118.0~227.3 | 237.1 (**9.8px 위**) | 80.0~107.8 | 10.2px | 66.3 |
| RTTS P 1024×640 | 11.69° | 266.7~501.9 | 516.1 (**14.2px 위**) | 185.2~244.8 | 21.9px | 155.9 (RTTS 바 아래) |

- **비행 중(고속 직구 152km/h, 1024×640)**: pr 0.47 fov 11.86° — 발끝 470.0px 고정 · 모자 끝 279.3 vs 존 아래 212.6(66.7px) → pr 0.93 fov 12.39° — 발끝 468.5px · 간격 73.0px.
- **0-diff 회귀 — `tmp/task77/nodiff77.py` · `verify17_fly.py`**: before(v0.73 `d2c6ce1`) 대비 투수 모드 실제 투구 1구 700프레임 · 강제 플라이 타구 800프레임 · 타격 모드 500프레임 전 필드 **차이 0행**; `verify17_fly.py` 8시나리오 before=after 동일 · **0 FAIL**.
- **스크린샷 — `tmp/task77/shots/`**: `after_pitcher_game.png`(1024×640 — 투수 발끝~모자 끝 전신이 도크 위 · 존·타자·포수 위쪽에 그대로) · `after_pitcher_1280.png` · `after_pitcher_390.png` · `after_pitcher_844.png` · `after_pitcher_rtts.png` · `after_pitcher_flight.png` + 후두부 `after_pitcher_rear_closeup.png` · `after_pitcher_side.png` · `after_pitcher_rear_high.png`.
- **검증 (`tmp/task77/verify77.py` · probe77.py · geom77.py · shots77.py · nodiff77.py)**: esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 미정의 참조 0 · `verify17_fly.py` 0 FAIL · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.74 · index v0.74 · ARCHITECTURE 65장.
- **보호**: 72차 `pitchCamGoal` 펀치 폭·미트 포구 킥 · 73차 투구 중 하얀 줄 제거(`S.phase !== "pitch"` · `b.trail.length > 10`) · 74차 `WALKUP_FAR ±9.2m` 화면 밖 출입 · 75차 커리어 투수 하이라이트 `S.hlPitch`·보직 SP/RP/CP · 76차 외야 플라이 아웃 즉시 마운드 컷(`posDist > 14 || cdot < 0.3` · `PITCH_CAM_SPD 1.8`) — 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.74-stable` · 백업 `/workspace/backups/baseball-3d_77th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.74` · SHA-256 일치.

## 66. 78차 — 묶은 머리(hairBack) 제거 (v0.75)

- **요청**: 사용자 "뒤에 묶은 머리 없애줘 당장 빨리" — 초고속 1줄 패치.
- **범위**: `engine/rigs.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` 4파일 — 새 3D 메시·머티리얼·드로우콜 0(`new THREE.` 0줄) · 게임플레이 0-diff.
- **원인 (`engine/rigs.js` `makeRig`)**: `hairBack` = `sphereLo` `scale(0.064, 0.030, 0.034)` · `pos(0, -0.024, -0.068)` 이 목선 뒤에 별도로 붙어 묶은 머리(당고)처럼 튀어나왔다. 헬멧 분기에서 `hairBack.visible = true` 로 켜졌고 캡에서도 기본 켜짐.
- **수정**: 생성 줄에 `hairBack.visible = false;` + `if (opts.helmet)` · `else`(캡) 양쪽 분기 모두 `hairBack.visible = false;` — 헬멧·모자 전원 숨김. 77차 `hair` 수정(`scale(0.090, 0.082, 0.078)` · `pos(0, 0.034, -0.024)`)·헬멧·dome·목선 마감 무변경.
- **검증 (`tmp/task78/`)**: esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 미정의 참조 0 · pageerrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.75 · index v0.75 · ARCHITECTURE 66장.
- **스크린샷**: `tmp/task78/shots/after_no_bun_rear.png` — 투수 뒤통수 근접, 묶은 머리 덩어리 0.
- **릴리스**: 커밋 + 태그 `v0.75-stable` · 백업 `/workspace/backups/baseball-3d_78th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.75` · SHA-256 일치.

## 67. 79차 — 투수 시점 타격 임팩트 홀드 0.24초 (v0.76)

- **요청**: 사용자 "투수 시점에서 치는거 조금만 더 보여줘 치는게 안보여 아주 조금망" — 맞는 순간·팔로스루를 투수 시점에서 조금 더.
- **범위**: `engine/objects-camera.js` · `engine/rtts-defense.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` 5파일 — 새 3D 메시·머티리얼·드로우콜 0(`new THREE.` 0줄) · 게임플레이(물리·판정·확률·공·포즈·스윙) 0-diff.
- **원인 (`engine/objects-camera.js` `pitchCamGoal` · `computeCameraGoal`, `engine/rtts-defense.js` `rttsComputeCameraGoal`)**:
  - `startBattedBall` 이 배트에 맞는 정확히 `play.t = 0.00` 에 `snapPlayCamera()` 를 걸고, `pitchCamGoal` 의 fast/slow 화각 펀치는 `S.phase === "pitch"` 일 때만 `S.pitchInfo` 를 읽어 **맞는 프레임에 pr 이 0 으로 떨어지며 화각·위치가 튀었다** — 포심 153km/h `fov 12.84°→11.69°(−1.16°) · py 4.93→4.40m(−0.53m)`, 슬라이더 137km/h `pz 40.07→42.00m(+1.93m) · fov −0.88°`.
  - 이어서 추적 카메라는 `p.t >= 0.22` 부터 시작해 **스냅 없이 0.4초간 휘둘러 돌아갔다**(`play.t 0.25` 에서 카메라가 목표와 **42.1m** 떨어진 채 이동 중).
  - RTTS 투수(`isRttsP`)는 인플레이가 되는 즉시 3인칭 수비 카메라로 목표가 바뀌어(예: `0.52, 2.9, 13.37 · fov 48.46°`) **홀드 구간 19프레임 내내 투수 시점이 아니었다**.
- **수정**:
  - `engine/objects-camera.js`: **`const PITCH_CONTACT_HOLD = 0.24;`**(약 14프레임) · **`pitchHoldNow()`** = (`S.mode === "pitch"` 또는 `isRttsP()`) && `S.phase === "play"` && `S.play` && `S.play.stage !== "caught"` && `S.play.t < 0.24`.
  - `computeCameraGoal()` 은 **RTTS 분기보다 먼저** 홀드 상태를 읽어(`const pitchHold = pitchHoldNow(); if (_pitchHoldOn && !pitchHold) camSnapNext = true; _pitchHoldOn = pitchHold;`): ① 홀드 동안 `cat = "pitchmode"` + **`pitchCamGoal(1.0)`**(직전 투구 도달 시점 그대로) 로 마운드 투수 시점 유지, ② 홀드가 막 끝난 첫 프레임(`play.t >= 0.24`)에 **`camSnapNext = true`** 로 인플레이/파울/빠던 카메라에 **한 번에 스냅 컷**.
  - `pitchCamGoal` 의 `info` 조회를 `S.phase === "pitch" || pitchHoldNow()` 로 넓혀 **홀드 중에도 직전 투구의 fast/slow 화각 펀치를 그대로 유지**(맞는 순간 튐 제거 — 포심 Δfov +0.29° · Δpy +0.14m 로 연속). 히트스톱(`hitStop`) 프레임은 `play.t` 가 멈추므로 같은 투수 시점을 유지한다.
  - `engine/rtts-defense.js` `rttsComputeCameraGoal`: `pos === "P"` 분기를 `!inPlay || pitchHoldNow()` 로 넓히고 홀드 중 `pr = 1` 로 `pitchCamGoal(pr)` 유지 — 컷 스냅은 공용 홀드 종료 감지가 처리한다.
- **실측 — `tmp/task79/probe79.py` before(v0.75) → after(v0.76) · 1024×640 · 실제 투구(AI 타자 강제 정타/파울) · 시드 7901~7910 · fov0 11.69°**:

| 케이스 | before 맞는 프레임 목표 변화 | before 컷(play.t 0.25) | after 홀드 목표 | after 맞는 프레임 연속성 | after 홀드 | after 컷(play.t 0.25) |
|---|---|---|---|---|---|---|
| pitch 포심 153 정타 | fov 12.844→11.688 (−1.155°) · py 4.932→4.400 (−0.532) · pz 41.742→42.000 | cur 5.13, 29.12, 15.97° vs goal 42.13m (미스냅) · t 0.2333 에 이미 `track` | **0, 5.076, 41.700, 13.138°** | Δpy +0.143 · Δpz −0.042 · Δfov +0.295° | 19프레임 (히트스톱 4 + 15 = 실시간 0.317초) | `track` · cur==goal (0.000) |
| pitch 슬라이더 137 정타 | pz 40.067→42.000 (+1.933) · fov 12.567→11.688 (−0.879°) | 미스냅 42.14m | **0, 4.174, 39.800, 12.688°** | Δpy −0.032 · Δpz −0.267 · Δfov +0.121° | 19프레임 (히트스톱 4) | `track` · 0.000 |
| pitch 포심 154 배럴 | fov −1.166° · py −0.538 | 미스냅 42.27m | 0, 5.076, 41.700, 13.138° | Δpy +0.138 · Δpz −0.041 · Δfov +0.284° | 21프레임 (히트스톱 6) | `track` · 0.000 |
| pitch 포심 파울 | fov −1.155° · py −0.532 | 미스냅 0.163m | 0, 5.076, 41.700, 13.138° | Δpy +0.143 · Δpz −0.042 · Δfov +0.295° | 16프레임 (히트스톱 1) | `foul` · 0.000 |
| rttsP 포심 153 정타 | 목표가 곧바로 수비 카메라 (0.521, 2.900, 13.367, 48.458°) — 홀드 19프레임 전부 투수 시점 아님 | 미스냅 8.43m | **0, 5.112, 41.700, 12.613°** | Δpy +0.152 · Δpz −0.043 · Δfov +0.297° | 19프레임 (히트스톱 4) | (−4.413, 2.900, 20.562, 50.288°) · 0.000 |
| rttsP 슬라이더 138 정타 | 목표 (−0.659, 2.900, 13.383, 49.251°) — 홀드 17프레임 전부 아님 | 미스냅 10.43m | 0, 4.196, 39.800, 12.163° | Δpy −0.028 · Δpz −0.254 · Δfov +0.115° | 17프레임 (히트스톱 2) | (−0.711, 4.122, 12.983, 50.793°) · 0.000 |
| rttsP 포심 파울 | 목표 (−0.002, 2.900, 23.540, 49.707°) | 미스냅 10.68m | 0, 5.112, 41.700, 12.613° | Δpy +0.152 · Δpz −0.043 · Δfov +0.297° | 16프레임 (히트스톱 1) | (−1.680, 3.212, 23.364, 50.205°) · 0.000 |

- **소크 — `tmp/task79/soak79.py` (실전 타석 21개: 투수 모드 15 + RTTS 투수 6, 6구종 교차)**: after — 모든 타석 홀드 **16~19프레임** · 컷 `play.t 0.25` · cur==goal(격차 0.00000) · 홀드 위반 0 · pageerrors 0. before — 투수 모드 15/15 컷 미스냅(42.0~42.3m) + 홀드 중 1프레임 `track`, RTTS 투수 6/6 홀드 19프레임 전부 투수 시점 아님.
- **0-diff 회귀 — `tmp/task79/nodiff79.py` (before v0.75 = after v0.76)**: 투수 모드 비접촉 투구(루킹) 620프레임(카메라 포함) · 타자 모드 520프레임 · RTTS 유격수 땅볼 800프레임 · RTTS 중견수 뜬공 800프레임 — 상태·카메라 **차이 0행**. probe 10케이스 게임플레이 상태 0행 차이. `verify17_fly.py` 8시나리오 **0 FAIL**.
- **스크린샷 — `tmp/task79/shots/`**: `after_contact_hold_010s.png`(play.t 0.10초 — 투수 시점 그대로에서 타자가 배트를 휘둘러 공을 날리는 순간 · 목표 0, 5.076, 41.700, 13.138°) · `after_contact_cut_030s.png`(play.t 0.30초 — 타구 추적 카메라 컷 직후) + RTTS 투수 `after_rttsP_hold_010s.png` · `after_rttsP_cut_030s.png`; 대조 before 4장 `tmp/task79/before/`.
- **검증 (`tmp/task79/verify79.py` · probe79.py · analyze79.py · soak79.py · nodiff79.py · shots79.py)**: esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 미정의 참조 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.76 · index v0.76 · ARCHITECTURE 67장.
- **보호**: 72차 고속 직구 FOV 펀치·미트 포구 킥 · 73차 투구 중 하얀 줄 제거(`S.phase !== "pitch"` · `b.trail.length > 10`) · 74차 `WALKUP_FAR ±9.2m` · 75차 커리어 투수 하이라이트 `S.hlPitch`·보직 SP/RP/CP · 76차 외야 플라이 아웃 즉시 마운드 컷(`posDist > 14 || cdot < 0.3` · `PITCH_CAM_SPD 1.8`) · 77차 `pitchAnchors`·`PITCH_Z0 42.0`·`PITCH_Z0_CY 4.4`·`PITCH_Z0_PUSH 2.2` · 78차 `hairBack.visible = false` — 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.76-stable` · 백업 `/workspace/backups/baseball-3d_79th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.76` · SHA-256 일치.

## 68. 80차 — 속으로 생각하는 AI 타자: 기억·노림수·터널링·상황 판단 (v0.77)

- **요청**: 사용자 "좀 타자가 확률로 때리는게 아니라 좀 진짜처럼 생각하게 해줘" · 선택 "타자 생각(반응) 한 줄 문구는 빼고 속으로만 생각하게 해줘!" — 화면 문구/힌트 UI 0개, 결과로만 체감.
- **범위**: `engine/gameplay-sim.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` 4파일 — 새 3D 메시·머티리얼·드로우콜 0(`new THREE.` 0줄), UI 문구·토스트·배지 추가 0건.
- **원인 (`engine/gameplay-sim.js` `decideAiBatter`)**: 매 공마다 볼카운트·성향(`aiApproach`)·투구 등급만으로 `swingProb`·`contactProb`·`q` 를 새로 굴리는 기억 0의 주사위 게임 — 같은 슬라이더 3연속도 1구·3구 확률 동일, 노림수·완급 터널링 효과 없음.
- **설계 (`engine/gameplay-sim.js`)**:
  - **상태 `S.aiMind`**: `{ gen, hist: { 구단:등번호:이름 → 최근 12구 }, atBat: { key, n }, last }` (`AI_MIND_HIST_MAX = 12`) — 새 경기 `startMode` 에서 통째로 `null` 리셋, 새 타자 `beginAtBat(!sameAtBat)` 에서 `atBat` 리셋(경기 기억 `hist` 유지). 각 투구는 `{ key, fast, kmh, h(high/mid/low), v(in/mid/out), inZ, foul }` 로 기록.
  - **적용 범위**: `isPitchCtrl()`(투수 모드 `pitch` · 커리어 투수 `rtts` P)의 AI 타자만 — RTTS 야수 모드(SS/CF 등)는 `aiMindBegin` 이 `null` 반환, 기존 코드 경로·RNG 흐름 그대로 **0-diff**.
  - **래퍼 구조**: `decideAiBatter(info)` = `aiMindBegin` → `aiBatterDecideCore(info, mind)` → `aiMindEnd`(기록 + `S.aiMind.last` 에 속으로 생각한 내용 저장: `guess`·`hit.tag`·`memTag`·`tunnel`·`swingProb`·`contactProb`). `S.aiMind.last` 는 내부 상태(화면 표시 0).
  - **① 기억·적응**: 같은 구종 연속(`sameKeyRun`) 또는 같은 코스 연속(`sameZoneRun`) — 2연속 `contactProb ×1.04 · q +0.03`, 3연속+ `contactProb ×1.10 · q +0.07 · 존 안 스윙 ×1.05`. 파울 커트 적응(`prev.foul && prev.key === info.key`) `×1.05 · q +0.04`.
  - **② 노림수 `guess = { kind: fast|off, course: high|low|in|out|any }`**: 3볼 90% 직구 · 2-0·2-1·3-1 유리 카운트 `0.50 + 0.28·aggro + 0.12·장타형` · 2스트라이크 `0.16 + (1−aggro)·0.10` · 초구 `0.30 + 0.42·aggro` · 그 외 `0.42 + 0.18·aggro`, `seenFastRatio` ±0.5 보정. 구종+코스 적중 `×1.08 · q +0.07 · 스윙 ×1.05`, 구종만 적중 `×1.03 · q +0.03`, 구종 역수/코스 반대 `×0.87 · q −0.09`.
  - **③ 완급·터널링**: 직전 공 대비 `|Δkmh| ≥ 14` + 상하 반대 코스(high→low / low→high) → `contactProb ×0.82 · q −0.10`, 존 밖 유인구면 `swingProb ×1.18`. 같은 높이·`|Δkmh| < 6` 다른 구종 반복은 `×1.03`.
  - **④ 상황 판단**: `3-0` + 존 한가운데 아님(`cd ≥ 0.45`) → `swingProb ×0.22` · 2스트라이크 컨택 보호 `contactProb ×1.02` + 존 경계(`edge < 0.06`) 파울 +0.06(그 외 +0.025) · 3루 득점권(`S.bases[2] && S.outs < 2`) `contactProb ×1.04`, 낮은 공 외 `q +0.03`.
- **시나리오 실측 — `tmp/task80/probe80.py` (after v0.77 · 실제 `decideAiBatter` 1,000회 × 시나리오 · 시드 8001 · pageerrors 0 · consoleErrors 0)**:

| 시나리오 | 핵심 실측 |
|---|---|
| 같은 슬라이더 3연속 (1-1) | contactProb **0.702 → 0.730 → 0.806** · 평균 q **0.685 → 0.690 → 0.771** · 강타(q≥0.6) **70.2% → 67.0% → 89.5%** · 배럴 **6.05% → 9.83% → 19.34%** · 인플레이 **46.3% → 45.8% → 54.3%** · 타구속도 **44.9 → 45.5 → 45.9 m/s** · 스윙률 67.2% → 67.6% → 71.2% |
| 터널링 152 하이 포심 → 130 낮은 체인지업 | 유인구 스윙 **23.9% → 29.9%** · 스윙 중 헛스윙 **63.2% → 76.2%** · contactProb **0.337 → 0.273** (−19%) · 대조(152 낮은 포심 → 같은 체인지업) 스윙 23.0% · cp 0.339 |
| 2-0 노림수 (포심) | 적중 both: cp **0.869** · q **0.710** · 강타 **72.5%** · 헛스윙 15.2% ↔ 역수 miss: cp **0.703** · q **0.554** · 강타 **37.0%** · 헛스윙 25.2% |
| 2-0 노림수 (체인지업) | 역수 miss: cp **0.641** · q **0.515** · 강타 **28.5%** · 헛스윙 35.0% ↔ 적중 both: cp **0.797** · q **0.646** · 강타 57.6% |
| 3-0 코너 공 | 코너(cd 0.906) 스윙 **17.2%** · 가운데(cd 0.066) **78.7%** · 1-0 코너 **67.9%** · 3-0 유인구 6.4% |
| 상황 판단 | 3루 무사/1사 cp **0.724 vs 0.696** · q **0.696 vs 0.669** · 강타 **71.9% vs 66.4%** · 배럴 10.3% vs 6.2% · 2K 경계 파울(컨택 중) **12.1% → 14.2%** |

- **시즌 밸런스 회귀 — `tmp/task80/sim80.py` (리그별 1,500 PA × 2시드 = 3,000 PA · 총 9,000 PA · before v0.76 → after v0.77 · 투수 모드 컨텍스트의 실제 `decideAiBatter` + 실타구·수비)**:

| 리그 | 타율 | K% | BB% | HR/PA | 배럴% |
|---|---|---|---|---|---|
| 고교 | .2667 → **.2799** | 24.23 → **24.07** | 7.13 → **7.47** | 0.77 → 0.93 | 4.71 → 4.92 |
| KBO | .2668 → **.2737** | 19.77 → **19.17** | 6.93 → **7.70** | 2.73 → 3.20 | 8.28 → 8.34 |
| MLB | .2571 → **.2445** | 19.40 → **20.97** | 7.30 → **7.43** | 3.37 → 2.83 | 13.96 → 12.76 |

  - 3리그 전부 현실 밴드(타율 .240~.290 · K% 15~27 · BB% 5~12) 안. 통합 타율 **.2635 → .2660** · K% **21.13 → 21.40** · BB% **7.12 → 7.53** — 균형 유지.
- **소크 — `tmp/task80/soak80.py` (실제 투수 모드 10타석 + RTTS 투수 4타석 + RTTS 유격수)**: 같은 타자 슬라이더 3연속 `memTag none → read2 → read3` · `histLen 1 → 2 → 3`, 새 타자 진입 시 `atBat n=1` 리셋, 새 경기 `startMode` 후 `S.aiMind = null`. RTTS 투수에서도 두뇌 동작, RTTS 야수(SS)에서 `aiMind` 생성 0 — 위반 0 · pageerrors 0 · consoleErrors 0.
- **0-diff 회귀 — `tmp/task80/nodiff80.py` (before v0.76 = after v0.77)**: 투수 모드 루킹 620프레임 · 타자 모드 520프레임 · RTTS 유격수 땅볼 800프레임 · RTTS 중견수 뜬공 800프레임 — 상태·카메라 **차이 0행**. `verify17_fly.py` 8시나리오 **0 FAIL**.
- **검증 (`tmp/task80/verify80.py` · probe80.py · sim80.py · soak80.py · nodiff80.py)**: esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 미정의 참조 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · UI 문구/힌트 추가 0건 · 패치노트 v0.77 · index v0.77 · ARCHITECTURE 68장.
- **보호**: 72차 고속 직구 FOV 펀치·미트 포구 킥 · 73차 투구 중 하얀 줄 제거 · 74차 `WALKUP_FAR ±9.2m` · 75차 커리어 투수 하이라이트(SP·RP·CP) · 76차 외야 플라이 아웃 즉시 마운드 컷(`PITCH_CAM_SPD 1.8`) · 77차 투수 전신 프레이밍(`PITCH_Z0 42.0`) · 78차 `hairBack.visible = false` · 79차 `PITCH_CONTACT_HOLD = 0.24` · 46차 AI 타자 스윙률(존 0.68) · 47차 리그 존 비율 — 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.77-stable` · 백업 `/workspace/backups/baseball-3d_80th_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.77` · SHA-256 일치.

## 69. 81차 — AI 타자 구속 변화 심리 + 승부 유인구 추격(레버리지) (v0.78)

- **요청**: 사용자 "타자가 갑자기 느린공 와도 당황하고 계속 빠른공 와도 당황하게 ㅇㅋ?" · "타자가 막 유인구 같은거에 따라오게 막 높은 직구나 빠지는 슬라이더, 포크나" · "특히 뭐 주루 선수가 많거나 역전 기회거나 아니면 불리한 카운트일때 그렇게 되게 해줘"
- **범위**: `engine/gameplay-sim.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` 4파일 — 새 3D 메시·머티리얼·드로우콜 0(`new THREE.` 0줄), UI 문구·토스트·배지 0개, `aiMindBegin` ③·④ 블록 최소 diff.
- **원인 (`engine/gameplay-sim.js` `aiMindBegin` ③)**: 80차 ③은 `dkmh ≥ 14 && upDownOpp`(상하 반대 코스까지 충족)일 때만 `tunnel` 이 걸려 같은 높이/중간 높이의 갑자기 느린 공에는 반응이 없었고, 빠른 공이 계속되면 `samePitchRun` 으로 오히려 유리해졌다. 유인구(존 바깥) 추격도 카운트·주자·점수 상황과 무관하게 일정했다.
- **설계 (`engine/gameplay-sim.js` `aiMindBegin`)**:
  - **상수**: `AI_MIND_KMH_FAST = 140`(실제 빠른 공 최소 구속) · `AI_MIND_KMH_SLOW = 12`(갑자기 느린 공 낙폭) · `AI_MIND_KMH_SLOW_SET = 10`(연속 빠른 공 뒤 느린 공 낙폭) · `AI_MIND_CHASE_BD = 0.22`(존 바로 바깥 한계) · `AI_MIND_SWINGOUT_CAP = 1.55`(유인구 추격 상한).
  - **구속 변화 심리 ③**:
    - `fastRun` = 현재 공 포함 연속 실제 빠른 공(`four`/`two` · `kmh ≥ 140`) 수 · `prevFastRun` = 직전까지의 연속 수.
    - `tunnel`(≥14km/h + 상하 반대) 최우선 그대로 → `sudden_slow_set`(prevFastRun ≥ 2 && prev.kmh − kmh ≥ 10): `contactProb ×0.97 · q −0.01 · 유인구 swingOut ×1.18` → `sudden_slow`(prev.kmh − kmh ≥ 12): `contactProb ×0.985 · q −0.006 · 유인구 swingOut ×1.12` → `same`(±6km/h · 같은 높이 · 다른 구종)은 `fastRun < 3` 일 때만.
    - `fast_rush`(fastRun ≥ 3 · `tTag === "none"` · `!sameSpot3`): `contactProb ×0.985 · q −0.006 · 존 안 스윙 ×1.04` · `fast_rush4`(fastRun ≥ 4): `×0.97 · q −0.01 · 스윙 ×1.06`. `sameSpot3 = run ≥ 2 && prev.key === info.key && prev.h === course.h` → 같은 구종·같은 높이 3연속은 기존 `read3` 간파 유지. 140km/h 미만 직구(고교급)는 `fastRun` 에 세지 않는다.
  - **승부 유인구 추격 ④**: `!inZ && !(balls === 3 && strikes <= 1)`(3-0·3-1 OFF) 에서 `borderDist ≤ 0.22` 일 때 —
    - 높은 직구(`four`/`two`, `py > ZONE.yT`): `swingOut ×1.18`(2스트라이크 `×1.25`) · 바깥 슬라이더(`px < xL || px > xR`): `×1.20`(2K `×1.28`) · 떨어지는 포크·체인지업·커브(`py < ZONE.yB`): `×1.22`(2K `×1.30`).
    - 레버리지: 직전 공과 상하/좌우 반대(터널링) `×1.06` · 0-2 `×1.08` · 1-2 `×1.04`(2-2 는 2K 기본값) · 득점권 또는 주자 2명+ `×1.10`(득점권+2명+ `×1.14`) · 주자 출루 + 공격 팀 기준 동점·1~3점 차 추격(또는 `S.inning ≥ 7 && |diff| ≤ 3`) `×1.12` — 점수는 `S.runs`(home/away) · `battingTeam()` 기준. 최종 `swingOut` 1.55 상한.
    - `S.aiMind.last` 에 `fastRun` · `chase` 태그 추가(내부 상태 전용, UI 0).
  - **계수 조정(밸런스)**: 설계 원안(0.87/−0.08 · 0.82/−0.11 · 0.89/−0.07 · 0.85/−0.10)은 9,000 PA에서 MLB 타율이 ~.226까지 떨어져(밴드 하한 .240) 빈도(MLB sudden_slow 19% · fast_rush 13% · tunnel 14%)에 비해 과했다 — 제거 실험(MLB seed1) sudden_slow 계열 −0.0107 · fast_rush 계열 −0.0070 · 유인구 추격 −0.0003. 단계 조정(D 0.94/0.965 → E 0.955/0.975 → 모두 MLB .23996) 후 최종 F(0.985/−0.006 · 0.97/−0.01)로 확정. 스윙 계열(swingOut 1.12/1.18 · swingIn 1.04/1.06)과 유인구 추격·레버리지는 설계값 그대로.
- **시나리오 실측 — `tmp/task81/probe81.py` (before v0.77 → after v0.78 · 1,000회 × 시나리오 · 시드 8101 · pageerrors 0 · consoleErrors 0)**:

| 시나리오 | before (v0.77) | after (v0.78) |
|---|---|---|
| 갑자기 느린 공 — 포심 152 → 같은 높이 체인지업 131 | cp 0.685 · q 0.621 | `sudden_slow`, cp **0.678** · q **0.617** |
| 연속 빠른 공 2구 뒤 체인지업 | cp 0.687 · q 0.623 | `sudden_slow_set`, cp **0.666** · q **0.607** |
| 존 밖 같은 높이 체인지업 | 스윙 24.8% | `sudden_slow`, 스윙 **30.7%** (swingProb 0.256→0.287) |
| 빠른 공 3연속(코스 섞음) | 스윙 68.1% · cp 0.808 · q 0.759 | `fast_rush`, 스윙 **72.1%** · cp **0.796** · q **0.744** |
| 빠른 공 4연속 | 스윙 67.9% · cp 0.810 · q 0.670 | `fast_rush4`, 스윙 **70.8%** · cp **0.761** · q **0.661** |
| 같은 자리 같은 포심 3연속 | cp 0.880 · q 0.810 (`read3`) | **동일** (`tTag none`, `read3` 유지) |
| 137/135/137 저속 직구 3연속 | cp 0.840 | **동일** (`fast_rush` 미발동) |
| 높은 직구 유인구 (1-1 / 0-2 / 2-2) | 0.256 / 0.246 / 0.246 | **0.302 / 0.332 / 0.307** |
| 바깥 슬라이더 유인구 (1-1 / 0-2 / 2-2) | 0.256 / 0.246 / 0.246 | **0.307 / 0.340 / 0.315** |
| 떨어지는 포크 유인구 (1-1 / 0-2 / 2-2) | 0.256 / 0.246 / 0.246 | **0.313 / 0.345 / 0.320** |
| 3-0 / 3-1 · 너무 먼 공(bd 0.30) | 7.0~8.5% / 24.2% | **동일** (`chase none`) |
| 레버리지 — 평범한 0-0 무주자 vs 0-2 만루·8회 역전 기회 | 14.3% vs 23.8% | **16.0% vs 40.3%** (swingProb 0.141→0.169 vs 0.246→0.381) |

- **80차 회귀 — `probe80.py` 재실행(v0.78)**: 슬라이더 3연속 `0.702 → 0.730 → 0.806` · q 0.771 · 2-0 노림수 적중 0.869 / 역수 0.703 · 3-0 코너 17.2% · 가운데 78.7% · 유인구 6.4% · 3루 득점권 0.724 vs 0.696 — v0.77과 동일. 터널링 cp 0.273 유지, 유인구 스윙 29.9% → 37.3%(터널링 + 유인구 추격).
- **시즌 밸런스 회귀 — `tmp/task81/sim81.py` (1,500 PA × 2시드 = 3,000 PA/리그 · 총 9,000 PA · 하네스는 80차 sim80.py 동일 · before v0.77 → after v0.78)**:

| 리그 | 타율 | K% | BB% | HR/PA | 배럴% |
|---|---|---|---|---|---|
| 고교 | .2799 → **.2708** | 24.07 → **25.70** | 7.47 → **6.70** | 0.93 → 1.00 | 4.92 → 4.98 |
| KBO | .2737 → **.2709** | 19.17 → **20.63** | 7.70 → **6.97** | 3.20 → 3.30 | 8.34 → 8.38 |
| MLB | .2445 → **.2418** | 20.97 → **22.07** | 7.43 → **7.07** | 2.83 → 2.93 | 12.76 → 12.84 |

  - 3리그 전부 현실 밴드(타율 .240~.290 · K% 15~27 · BB% 5~12) 안. 통합 타율 **.2661 → .2611** · K% **21.40 → 22.80** · BB% **7.53 → 6.91**.
- **소크 — `tmp/task81/soak81.py` (실제 투수 모드 10타석 + RTTS 투수 4타석 + RTTS 유격수)**: 슬라이더 3연속 `read2 → read3` · 포심·투심 교차 2연속 뒤 체인지업 `sudden_slow_set` · 포크 뒤 커브 `sudden_slow` · 새 경기 `startMode` 후 `S.aiMind = null` · RTTS 투수 동작 · RTTS 야수(SS) `aiMind` 생성 0 — 위반 0 · pageerrors 0 · consoleErrors 0.
- **0-diff 회귀 — `tmp/task81/nodiff81.py` (before v0.77 = after v0.78)**: 투수 모드 루킹 620프레임 · 타자 모드 520프레임 · RTTS 유격수 땅볼 800프레임 · RTTS 중견수 뜬공 800프레임 — 상태·카메라 차이 0행. `verify17_fly.py` 8시나리오 0 FAIL.
- **검증 (`tmp/task81/verify81.py` · probe81.py · sim81.py · soak81.py · nodiff81.py)**: esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 미정의 참조 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 화면 문구/힌트 UI 추가 0건 · 패치노트 v0.78 · index v0.78 · ARCHITECTURE 69장.
- **보호**: 80차 `S.aiMind`(기억·노림수·터널링·상황 판단) · 79차 `PITCH_CONTACT_HOLD 0.24` · 78차 `hairBack.visible=false` · 77차 `PITCH_Z0 42.0` · 76차 즉시 컷(`PITCH_CAM_SPD 1.8`) · 72차 고속 직구 FOV 펀치 · 46차 AI 타자 스윙률(존 0.68) · 47차 리그 존 비율 — 전부 무변경.
- **릴리스**: 커밋 + 태그 `v0.78-stable` · 백업 `/workspace/backups/baseball-3d_81st_stable` · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.78` · 변경 파일 SHA-256 일치 확인.

## 70. 82차(v0.79) — 이유 있는 포수 사인 · walkup 완전 화면 밖 동적 계산 · 투수 하이라이트 위기 이어가기

> 커밋: 82차(v0.79) · 태그 `v0.79-stable` · 이전 기준선 `v0.78-stable`(857319b) · 백업 `/workspace/backups/baseball-3d_82nd_stable`
> 사용자 요청: "그리고 그 포수 사인도 다 이유있게 해줘"(→ "문구 없이 사인만") · "그 타자가 포수 옆에서 생성되어서 화면 나갔다 들어오는거 다 보여" · "그 투수 플레이에서 주루 없는 상태에서 안타 맞으면 계속 이어가게 해주던가 어느정도 주루 선수 있는 상태에서 하이라이트 하게 해줘"
> 변경 파일 6개: `engine/gameplay-sim.js` · `engine/present.js` · `engine/rtts-chance-highlight.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄 · 포수 사인 이유 문구 UI 0개.

### ① 이유 있는 포수 사인 — `makeCatcherSign()` (`engine/gameplay-sim.js`)
- 기존 랜덤 주사위를 **볼배합 두뇌**로 교체. `pitcherOf("home").arsenal` 안에서만 구종을 고른다.
- `S.aiMind.hist[aiMindBatterKey(currentBatter())]` 에서 `prev`(직전 구종·높이), `sameRun`(같은 구종 연속), `prevFastRun`(빠른 공 연속 — `four/two`)을 읽는다.
- **반복 회피**: `sameRun ≥ 2` 면 다른 구종/높이 강제(보유 구종 1개면 코스/높이 반대).
- **터널링 리드**: 직전 높은 빠른 공 → 낮은 변화구/유인구(`fork/change/curve`, 없으면 `slider`) · 직전 낮은 변화구 → 높은 빠른 공(존 상단·높은 유인구) · `prevFastRun ≥ 2` → 78% 오프스피드/바깥 슬라이더.
- **카운트/상황**: 3볼(`3-0·3-1·3-2`) → 존 안 빠른 공(유인구 0) · 2스트라이크 → 승부 유인구 58%(호전성 `app.chase > 0.55` 면 +16%p) · 득점권(`S.bases[1] || S.bases[2]`) → 낮은 코스·코너 위주로 가운데 한복판 셀 4 회피.
- 내부 판단 이유는 `sg.reason` 에만 기록(`avoid_walk` · `tunnel_high_to_low` · `tunnel_low_to_high` · `fast_run_offspeed` · `chase_k2` · `repeat_break` · `count`) — 화면 문구·배지·토스트 0개(기존 사인 마크만).
- 실측(`tmp/task82/probe82_sign.py`, 1,000회×시나리오, before v0.78 → after v0.79): 슬라이더 2연속 전환 100%(before 88.8%) · 높은 포심 뒤 낮은 변화구 100%·유인구 60.9%(before 18.1%) · 빠른 공 2연속 뒤 오프스피드 87.4%(before 46.1%) · 3-0 유인구 0%·빠른 공 100% · 0-2 유인구 57.9%(before 37.6%) · 득점권 셀 4 0%·낮은 코스 65.7%·코너 94.8% · 자유형 30.5% vs 신중한 유형 15.8%.

### ② walkup 완전 화면 밖 동적 계산 (`engine/present.js`)
- 77차 `PITCH_Z0 42.0` 이후 고정 `±9.2m` 는 844×390 에서 화면 안 66px 노출(NDC x0 0.771)되던 문제.
- `walkupFarDug(teamKey)` 가 `pitchCamGoal(0)`(상태는 원복)과 현재 화면 비율(W/H)로 **배트·메시 경계(반폭 1.0m · 높이 0~2.35m · 깊이 z±0.6m) 전체가 `|ndc.x| ≥ 1.30`** 이 되는 최소 X 를 `|x| 11m→24m` 1m 단위로 탐색(`WALKUP_FAR_MIN 11 · WALKUP_FAR_MAX 24 · WALKUP_FAR_NDC 1.30`).
- 결과 좌표: 1280×720 11m · 1024×640 11m · 844×390 17m · 390×844 11m · RTTS 투수 1024×640 11m · 844×390 16m. `WALKUP_FAR_PH_PER_M` · `walkupFarEase` · `bat` 모드 `WALKUP_DUG` 그대로.
- 실측(`tmp/task82/probe82_walkup.py`): 입장 첫 프레임/퇴장 마지막 프레임 최소 `|ndc.x|` — 1280×720 1.208→1.444 / 1.208→1.469 · 1024×640 1.298→1.503 / 1.298→1.503 · **844×390 0.771(66px)→1.343(0px) / 0.771(66px)→1.343(0px)** · 390×844 5.135→6.015 / 5.132→6.013 · RTTS 투수 1024×640 1.298→1.503 · 844×390 0.820(70px)→1.348(0px). 스크린샷 `tmp/task82/shots/walkup_start_844.png` · `walkup_mid_844.png` · `walkup_end_844.png` · `walkup_in_end_844.png`.

### ③ 투수 하이라이트 위기 이어가기 (`engine/rtts-chance-highlight.js`)
- 상수 `HLP_EXTRA_MAX = 3` · `hlpNewState` 에 `extraBatters: 0`.
- `hlpRecordDirect()` — SP/RP가 `hp.done ≥ hp.plan` 이 된 타석에서 **주자 생존(`S.bases[0..2]`) && `S.outs < 3` && `hp.done − hp.plan < 3` && 마지막 이닝 이내**면 강판하지 않고 계속 직접 투구. 3아웃/주자 0/상한/이닝 초과 시 `hlpEndOuting()`.
- `hlpShouldDirectNow()` — 목표 달성 후에도 주자 위기면 계속 `true`; SP/RP 첫 등판은 무주자 0아웃(`firstOfHalf`)이 아닌 **주자 위기**를 기다리되 남은 이닝이 부족하면 `forceInn` 안전장치(RP 8회 강제 등판 · 마지막 이닝 즉시 진입 유지).
- `hlpIsKeyBatter()` — SP/RP 2~8회 무주자 `diff ≤ 1` 자동 선정 제거, 주자 출루/득점권 우선(SP 1회 첫 타자·RP 등판 첫 타자도 주자가 나간 뒤). CP 마무리는 기존 그대로.
- 실측(`tmp/task82/probe82_hlp.py`): 단위 매트릭스 40상태 · `hlpRecordDirect` 9시나리오 · 실제 커리어 게임 6판 — SP seed 8208 plan 6 → **done 9(+3)** · RP seed 8217 plan 2 → **done 3(+1)** · RP seed 8218 plan 4 → **done 5(+1)** · 위반 0 · CP seed 8227 9회 등판 4타자 직접 투구 그대로. CP 10상태·`hlPitch null` 2상태 before(v0.78)와 완전 동일, `probe75 careerSS` 900프레임 완전 동일, `quickPitch` 는 ② walkup 길이만큼 입장 25프레임 늘고 첫 조준~첫 투구 구간 위상·상태·카메라 0-diff(① 공 릴리스 지터만).

### 검증·회귀
- `tmp/task82/verify82.py` — esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 사유 문구/토스트/배지/innerHTML 0줄 · 변경 파일 6개 · 패치노트 v0.79 · index v0.79 · ARCHITECTURE 70장.
- `probe81.py`·`probe80.py` 재실행(v0.79) before(v0.78)와 완전 동일. `nodiff82.py`: 타자 모드 520 · RTTS 유격수 땅볼 800 · RTTS 중견수 뜬공 800 = 상태·카메라 **0행 차이**; 투수 모드 루킹 620은 카메라 0행 차이(공 궤적만 ① 난수 순서 변화로 릴리스 지터 최대 x 2.3cm). `verify17_fly.py` 8시나리오 **0 FAIL**.
- 보호: 81차 `S.aiMind` 심리·유인구 추격 · 80차 노림수·터널링 · 79차 `PITCH_CONTACT_HOLD 0.24` · 78차 `hairBack.visible=false` · 77차 `PITCH_Z0 42.0` · 76차 즉시 컷 · 75차 SP/RP/CP 하이라이트 · 74차 walkup 연출 · 72차 FOV 펀치 · 46차 스윙률 · 47차 존 비율 전부 무변경.
- 릴리스: 커밋 + 태그 `v0.79-stable` → origin 푸시 · 미러 `/workspace/tmp/kbo3d_deploy` → `kbo3d/kbo3d.github.io` · 라이브 3곳 HTTP 200 · `v0.79` · 변경 파일 SHA-256 일치 확인.

## 71. 83차(v0.80) — 커리어 신입 아키타입 6종(야수 3 · 투수 3) + 기본 패시브

> 커밋: 83차(v0.80) · 태그 `v0.80-stable` · 이전 기준선 `v0.79-stable`(b3b7623) · 백업 `/workspace/backups/baseball-3d_83rd_stable`
> 사용자 요청: "맨 처음에 포지션 고르면 그 능력치 배분 된것 중에 뭐 특출난거 3개중에 하나 고르게 해줘 뭐 장타향, 컨택형, 수비형, 구속형, 변화구형 뭐 그런거 이름들은 좀 다르게 해주고" · 이름 확정 "이 이름으로 83차 진행해줘!"(야수 💥 클린업 히터 · 🎯 테이블 세터 · 🛡️ 아이언 글러브 / 투수 🔥 파이어볼러 · 🌀 브레이킹 마스터 · 🧭 커맨드 에이스) · "그리고 각 포지션마다 패시브 같은거 가지게 해줘"
> 변경 파일 10개: `ui/career-core.js` · `ui/title-ui.js` · `ui/career-hub.js` · `engine/gameplay-sim.js` · `engine/rtts-defense.js` · `engine/test-hooks.js` · `assets/styles.css` · `index.html` · `data/patch-notes.js` · `ARCHITECTURE.md` — `new THREE.` 0줄.

### ① 아키타입 정의 — `CAREER_ARCHETYPES` (`ui/career-core.js`)
- 초기 스텟 = 포지션 기본값(`CAREER_START_STATS`) + 델타. **6종 델타 총합 0** — 스텟 총합·OVR 이 기본 배분과 동일(야수 SS 333 · OVR 55 / 투수 P 217 · OVR 54).
- **야수(DEF)**: `cleanup` 💥 클린업 히터(장타형) `pow +7 · arm +2 · con −3 · spd −4 · fld −2` · `tablesetter` 🎯 테이블 세터(컨택·출루형) `con +6 · eye +4 · spd +2 · pow −7 · fld −2 · arm −3` · `ironglove` 🛡️ 아이언 글러브(수비형) `fld +7 · arm +4 · spd +2 · pow −7 · con −3 · eye −3`.
- **투수(P)**: `fireballer` 🔥 파이어볼러(구속형) `vel +7 · sta +2 · ctl −5 · brk −4` · `breaker` 🌀 브레이킹 마스터(변화구형) `brk +7 · vel +1 · ctl −4 · sta −4` · `command` 🧭 커맨드 에이스(제구형) `ctl +7 · sta +3 · vel −6 · brk −4`.
- `CAREER_ARCH_ORDER`(그룹별 카드 순서) · `CAREER_ARCH_DEFAULT`(야수 `tablesetter` · 투수 `fireballer`) · `careerArchSanitize(pos, arch)` · `careerArchList(pos)` · `careerArchOf(c)` · `careerArchOn(id)`.
- `newCareer(name, pos, club, pRole, arch)` · `careerCreateInSlot(id, name, pos, club, pRole, arch)` 에 `c.archetype` 저장 · `defaultCareerStats(pos, arch)` 가 델타 적용(30~99 클램프).
- **기존 세이브 마이그레이션**: `careerSanitize(c)` 에서 `c.archetype = careerArchSanitize(c.pos, c.archetype)` — 없거나 그룹 불일치면 `pos === "P" ? "fireballer" : "tablesetter"` 기본값만 채우고 **기존 `stats` 는 변경하지 않는다**(`normalizeCareerStats` 결과 그대로, 비트 동일 · 멱등).

### ② 커리어 생성 UI (`ui/title-ui.js` · `index.html` · `assets/styles.css`)
- 포지션 그리드 바로 아래 '신입 아키타입' `#setup-arch-grid` 카드 3장: 아이콘 + 이름 + 역할 + 스텟 ±preview(+ 초록 / − 빨강) + 기본 패시브 「이름」 설명 1줄. 카드 클릭은 컨테이너 위임(`.arch-card[data-arch]`) → `setupArch`.
- `syncSetupPosUI()` 가 `syncSetupArchUI()` 호출 — 포지션을 야수↔투수로 바꾸면 카드 3장 즉시 전환, 현재 `setupArch` 가 새 그룹에 없으면 **첫 번째 아키타입 자동 선택**(야수 `cleanup` · 투수 `fireballer`). `setup-start-btn` → `careerCreateInSlot(..., setupArch)`.
- 반응형: 가로(높이 ≤480px)는 카드 3장 1줄 컴팩트(역할 숨김 · 7.5~10.5px), 세로 좁은 폰(≤380px)은 이름·델타·패시브 소폭 축소.

### ③ 커리어 허브 아키타입+패시브 배지 (`ui/career-hub.js` · `index.html`)
- 헤더 `.hub-chips` 에 `#hub-arch-chip`(예: 💥 클린업 히터) — `careerHubTopHtml` 에서 설정.
- '📊 내 스텟' 카드에 `careerArchBadgeHtml(c)` → `#hb-arch-badge` — `아이콘 이름` + `기본 패시브 「패시브명」 설명` 1줄.

### ④ 기본 패시브 실제 플레이 연동 (커리어 경기 `S.careerOn` 한정 — '바로 한 판' 0-diff)
- 헬퍼: `careerArchReach()` · `careerArchThrowAcc()` · `careerArchBrkMul(key)` · `careerArchHeatMul()` · `careerArchBreakWhiffMul()` · `careerArchGaugeMul()` · `careerArchScatterMul()` — 모두 `careerArchOn(id)` 가드, 비커리어는 1.
- 💥 **cleanup** 「클린업의 위압감」: `judgeUserSwing` 타구 질 `q +0.02` (`_archQ`).
- 🎯 **tablesetter** 「끈질긴 눈」: `judgeUserSwing` 존 경계(0.06m 안쪽) 컨택 `q +0.02` + 보더라인 파울 커트 허용 폭 `_zoneEye × 1.02`.
- 🛡️ **ironglove** 「철벽 반응」: `rttsTryField` 공중·땅볼 `rad0 × careerArchReach()` (×1.04) + `rttsAimGradeOf`·`rttsAimAccuracy` 조준 반경 ×0.97(+3% 정확).
- 🔥 **fireballer** 「묵직한 구위」: `aiBatterDecideCore` 포심·투심 `contactProb × 0.98`.
- 🌀 **breaker** 「날카로운 각도」: `aiBatterDecideCore` 변화구 `contactProb × 0.97` + `releaseUserPitch`·`pitchPreviewParams` 변화구 무브먼트 `× 1.03`(같은 식 유지).
- 🧭 **command** 「칼제구」: `startGauge` `gaugeWf × 1.03`(퍼펙트/코너 판정 허용 폭) + `releaseUserPitch` 릴리스 산포 `× 0.97`.

### 검증·실측 (`tmp/task83/probe83.py` · `probe83_ui.py` · `shots83.py` · `nodiff83.py`)
- 6종 생성: 델타·총합·OVR 기본과 동일(SS 333/OVR 55 · P 217/OVR 54). 기본값·그룹 불일치 보정. 마이그레이션: 옛 야수 → tablesetter · 옛 투수 → fireballer · stats 비트 동일 · 올바른 아키타입 유지 · 멱등.
- UI: SS 카드 cleanup 활성 → P 클릭 시 fireballer·breaker·command 전환 + 첫 번째 자동 선택 → command 선택 → CF 복귀 cleanup 자동 선택 → ironglove 입단 시 archetype·stats 일치, 허브 칩·배지 표시. 1024×640 · 844×390 · 390×844 에서 겹침 0 · 잘림 0 · 텍스트 넘침 0.
- 패시브(같은 커리어에서 archetype 만 토글): cleanup q 0.812→0.832 · tablesetter 경계 0.854→0.874·보더라인 헛스윙→파울 커트 · fireballer 포심 cpMean 0.8041→0.7877(×0.980)·투심 ×0.980 · breaker 슬라이더 0.7340→0.7113(×0.969)·커브 ×0.970·미리보기 ax ×1.030 · command gaugeWf 1.005→1.035·경계 great→perfect·산포 sd 0.05549→0.05383(×0.970) · ironglove 조준 0.3838 good→perfect·acc 0.8310→0.8435·반경 계수 1.04. 바로 한 판(careerOn=false)은 q·AI·미리보기·송구 등급 모두 동일(same true).
- 0-diff 회귀: `nodiff83.py` 4케이스(620/520/800/800프레임) 상태·카메라 완전 동일. `probe81.py` · `probe80.py` · `probe82_sign.py` · `probe82_walkup.py` · `verify17_fly.py`(0 FAIL) · `probe75.py --only reg`(careerSS 900 · quickPitch 700) 결과 before(v0.79)와 동일. 커리어 게임 프로브(`probe82_hlp.py` games · `probe75.py --only career` SP/RP)는 새 커리어 기본 아키타입(투수 fireballer)의 스텟 델타+패시브만큼 달라지며, `probe82_hlp` unit·record 매트릭스는 동일.
- 스크린샷 `tmp/task83/shots/`: `setup_def_arch.png` · `setup_p_arch.png` · `hub_arch_badge.png` (+ 844·390 확인용 5장).
- `tmp/task83/verify83.py` — esprima 0(전 .js 27개 + index 인라인 2블록) · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 10개 · 패치노트 v0.80 · index v0.80 · ARCHITECTURE 71장.

## 72. 84차(v0.81) — PERFECT+ 정중앙 초정밀 릴리스 + 고교야구 AI 타자 현실 밸런스

> 커밋: 84차(v0.81) · 태그 `v0.81-stable` · 이전 기준선 `v0.80-stable`(e559e14) · 백업 `/workspace/backups/baseball-3d_84th_stable`
> 사용자 요청: "완전히 가운데 맞으면 더 좋게 던져지는거 어때?" → "먼저 넣어" · "고교 야구 투수 하는데 타자가 너무 못치는거 같지 않아?" → "ㅇㅇ 현실처럼 해"
> 변경 파일 6개: `engine/gameplay-sim.js` · `engine/scene-sync.js` · `assets/styles.css` · `index.html` · `data/patch-notes.js` · `ARCHITECTURE.md` — `new THREE.` 0줄.

### ① PERFECT+ 정중앙 초정밀 릴리스 (`engine/gameplay-sim.js` · `engine/scene-sync.js` · `index.html` · `assets/styles.css`)
- `gradeFromPos(pos)`: 기존 `PERFECT`(`d <= 0.07 * wf` · 가운데 14%) 안에 상위 등급 **`"perfect+"`** 신설 — **`d <= 0.020 * wf + 1e-9`**(가운데 약 **4% 폭**). perfect · great(0.17) · good(0.30) · miss 경계 그대로.
- `finishGauge(grade, pos)`: `perfect+` 는 황금 `#ffe066` **`"PERFECT+!"`** / **`"초정밀 릴리스 · 레이저 제구!"`** + `playSound("snap")` + `buzz([14, 18, 28])` · 탭 플래시 `pitchFx.dur` 0.70(perfect 0.55 · miss 0.86).
- `releaseUserPitch()`: `gradeVeloAdd` **perfect+ +4km/h** (perfect +2 · great +1 · good 0 · miss −2) · `gradeBreak` **1.24** (perfect 1.15) · `gradeScatter` **0.008** (perfect 0.022) · 체력 `REG_STAM.pitchUserPerfect`(1.15%) 로 perfect 와 동일 · `pitchFx.dur 0.70` + `snap` + `buzz([14, 18, 28])`. **구속 상한 `careerPitchKmhCap` 은 그대로 clamp** — 고교 152 · KBO 160 · MLB 165.
- 호환: `aiBatterDecideCore` — PERFECT+ 도 PERFECT 와 동일하게 `contactProb × 0.80`, 타구 질 `q` 분기도 perfect 와 동일(else 분기) · 코너 `PAINT!` 판정 포함 · `scene-sync.js` — `_pPerfect` 트레일·`pFx` 릴리스 플래시 모두 `perfect+` 포함.
- `startGauge`: `--gw-perfectplus = (4 * S.gaugeWf).toFixed(2) + "%"` · `index.html` `.gauge-zone.perfectplus` + `assets/styles.css` 정중앙 4% 얇은 골드 눈금선(미세하고 깔끔하게).

### ② 고교야구 AI 타자 현실 밸런스 (`engine/gameplay-sim.js`)
- `hsAiBatterOn()` = `S.careerOn && S.career && S.career.league === "hs"` — **오직 고교 리그 한정**. KBO · MLB · 바로 한 판 0-diff.
- `aiBatterDecideCore`: `contactProb *= HS_AI_CT_MUL`(**1.30**, clamp 0.93 그대로) · 2스트라이크 파울 커트 `cut += HS_AI_CUT_ADD`(**+0.04**). **타구 질 `q` · 배럴 · 홈런 확률은 무변경** — 홈런/장타는 여전히 희귀.
- 배수 근거(실측, 시드 20261231 · 1,500 PA): ×1.12 → K 21.93% · ×1.22 → 19.60% · **×1.30 → 17.53%** (목표 밴드 15.5~19.5%).

### 검증·실측 (`tmp/task84/probe84_perf.py` · `sim84.py` · `nodiff84.py` · `probe82_walkup_perf.py` · `shots84.py` · `verify84.py`)
- PERFECT+ 경계: `d = 0 / ±0.015 / ±0.020 × wf` → **perfect+** · `±0.0201 / ±0.025 / ±0.060` → **perfect** (wf 1.03 · 0.80 동일 비율) · great/good/miss 경계 v0.80 과 완전 동일.
- 구속: good 대비 **perfect+ +4 · perfect +2 · great +1 · good 0 · miss −2km/h** · vel 99 + PERFECT+ 도 상한 **고교 152 · KBO 160 · MLB 165** (24회 모두 정확히 상한, 초과 0).
- 궤적·산포·체력·연출: 포심 ay 1.24/1.15/1.06/0.95/0.72 · 슬라이더 ax 9.424(=7.6×1.24) · 산포 sd 0.004163 vs perfect 0.011447(비 0.3637 = 0.008/0.022) · 체력 1.15%(perfect 동일) vs 1.45% · pitchFx 0.70 · snap + buzz [14,18,28] · 콜아웃 PERFECT+! rgb(255,224,102) · 게이지 `--gw-perfectplus` 4.00%(wf 1) · 3.48%(wf 0.87) · 폭 실측 4.0%(21.5/540px · 14.7/370px).
- AI 타자: PERFECT+ == PERFECT (같은 시드 500회 시그니처·contactProb 0.6378 동일) · good 0.7937 보다 어렵다.
- sim84 (1,500 PA × 2시드 = 3,000 PA/리그 · 시드 20261231 · 20261232): 고교 **K% 25.90 → 17.37** · **타율 .2566 → .2825** · **HR/PA 0.87 → 0.93%** · 헛스윙% 39.55 → 26.01 · 배럴% 5.12 → 3.91 · 인플레이 2072 → 2329 · 파울 1161 → 1451. 시드별 s1 K 25.67→17.53 · BA .2627→.2861 · HR/PA 1.00→1.07 / s2 K 26.13→17.20 · BA .2505→.2788 · HR/PA .73→.80. **KBO · MLB 원시 카운트 2시드 모두 100% 동일(0-diff)**.
- 0-diff: `nodiff84.py` — 타자 모드 520 · RTTS 중견수 800 · RTTS 유격수 800 · 투수 모드 비중심 PERFECT(0.53) 탭 620프레임 상태·카메라 완전 동일(중심 탭 `pitch_take` 는 PERFECT+ 로 kmh 152→154 — 설계) · `probe80`·`probe81`·`probe82_sign` 완전 동일 · `probe82_walkup_perf`(0.53 탭) 6런 완전 동일 · `verify17_fly` 8시나리오 0 FAIL · before 동일 · `probe82_hlp` unit·record 동일, 게임 6판 정상 종료·위반 0 · `probe75 --only reg` careerSS 900프레임 동일, `--only career` SP/RP/CP 완주(CP 3K 세이브) · `probe83` fx·def·cases·migrate·slotCreate 동일, `ai` 만 고교 컨택 상향으로 의도 변화(ai.quick same true).
- `tmp/task84/verify84.py` — esprima 0 · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 6개 · 패치노트 v0.81 · index v0.81 · ARCHITECTURE 72장.

## 73. 85차(v0.82) — FC 25 스타일 멀티 마인드맵 스킬 트리 (집중 훈련 전면 교체 · 구종 해금 · 특수기 · 골든 패시브 · 100% SP 초기화)

> 커밋: 85차(v0.82) · 태그 `v0.82-stable` · 이전 기준선 `v0.81-stable`(7fed0bf) · 백업 `/workspace/backups/baseball-3d_85th_stable`
> 사용자 요청: "그 f25같은 축구 게임 하면 스킬 포인트로 그 스킬 마인드맵 같은 곳에서 고르면서 스텟이랑 뭐 약발 이나 그런거 스텟 올리거든? 그렇게 만들어줘" · "그 지금 집중 훈련 그런거 없애주고" · "지금 집중 훈련 자리를 그걸로 비꾸고, 그 안에 또 여러 마인드맵을 넣어서 거기서 구종 얻을 수 있게" · "버튼 누르면 그 선택한거 초기화 할 수 있게도 골라줘 포인드 돌려주고"
> 변경 파일 11개: `ui/career-core.js` · `ui/career-hub.js` · `assets/styles.css` · `engine/gameplay-sim.js` · `engine/rtts-defense.js` · `engine/rtts-chance-highlight.js` · `engine/career-sim.js` · `engine/test-hooks.js` · `index.html` · `data/patch-notes.js` · `ARCHITECTURE.md` — `new THREE.` 0줄.

### ① SP 경제 · 마이그레이션 (`ui/career-core.js`)
- 상수: `CAREER_SP_START = 4` · `CAREER_SP_GAME_GAIN = 1` · `CAREER_SP_PROMOTE_GAIN = 3` · `CAREER_SP_GRADE_GAIN = { S:4, A:3, B:2, C:2, D:1 }`.
- `newCareer`: `trainPts` 삭제 → `sp:4 · spEarned:4 · skillNodes:{} · skillDelta:{} · skillTab`(투수 `p_vel` · 야수 `d_pow`).
- `careerApplyGame` / `careerApplyPostseasonGame`: 경기 종료마다 `careerSpEarn(c, 1, "game")` → 결과 카드에 `🌳 스킬 포인트 +N (보유 M)`. `careerCompleteSeasonBlock`: `out.spGrade = careerSpEarn(c, 등급 보너스, "grade")`. `careerChooseClub`: 승급 시 `careerSpEarn(c, 3, "promote")` + `chosen.promoteSp`. 메시지 이벤트의 옛 훈련 기회 보상(`career-sim.js` fx.trainPts)은 제거.
- `careerSanitize`: `c.training = null` 고정. `c.sp == null` 인 옛 세이브는 `oldTrainPts(기본 2 · 0..5) + 추가 해금 구종/특수기 수 + min(3, floor(games/10))`, **최소 4** 로 SP 지급. 해금 구종(two/curve/fork)은 투수 pitch 노드로, `preciseUnlocked`/`kneelThrowUnlocked` 는 `d_laser`/`d_kneel` 노드로 이관. `delete c.trainPts`. 잘못된 노드 제거 · `skillTab` 보정 · `careerSkillSyncDerived(c)`.
- 호환 별칭: `careerTrainPts(c) → c.sp` · `careerSpEarn` · `careerTrainEarnPt` · `careerTrainPtsNote` · `careerPitchUnlock`(→ pitch 노드 해금) · `careerKneelTrain`/`careerPreciseTrain`(→ `d_kneel`/`d_laser` 해금) · `careerSetTraining` 스텁.

### ② 스킬 트리 데이터 (`CAREER_SKILL_TREES` · 6보드 38노드)
- `CAREER_SKILL_TREES.P = [p_vel, p_brk, p_ctl]` · `.DEF = [d_pow, d_con, d_fld]`. 노드: `{ id, name, fx, cost, col(1..4), row(1..3), req[], reqAny[], links[], stat{키:증가}, pitch?, special?("precise"|"kneel"), gold?, goldName?, goldFx? , desc }`.
- `CAREER_SKILL_NODE[id]` · `CAREER_SKILL_BOARD[id]` 인덱스. 헬퍼: `careerSkillGroup/Trees/BoardById/BoardTab/DefaultPitch/NodePurchased/NodeOwned/ReqMet/NodeState("locked"|"available"|"unlocked"|"default")/ReqText/LockReason`.
- 투수 20노드(34 SP): **구위** `p_vel_1`(1,+vel2) → `p_sta_1`(1,+sta3) → `p_sta_2`(2,+sta4) / `p_vel_2`(2,+vel3) → `p_vel_3`(2,+vel3) → 골든 `p_vel_gold`(3, 「하이 라이저」). **변화구&구종** `p_brk_1`(1,+brk2) → `p_pitch_two`(1, 투심) → `p_pitch_curve`(2, 커브) / `p_pitch_slider`·`p_pitch_change`(기본 보유 0 SP) / `p_brk_2`(2,+brk3) → `p_pitch_fork`(2, 포크) → 골든 `p_brk_gold`(3, `reqAny:[p_brk_2,p_pitch_curve,p_pitch_fork]`). **제구&멘탈** `p_ctl_1`(1,+ctl2) → `p_ctl_2`(2,+ctl3) → `p_ctl_paint`(2, 보더라인) / `p_mnd_1`(2,+sta3+ctl1) → `p_mnd_clutch`(2, 위기 탈출) → 골든 `p_ctl_gold`(3, `reqAny:[p_ctl_paint,p_mnd_clutch]`).
- 야수 18노드(32 SP): **장타** `d_pow_1`(1,+pow2) → `d_pow_2`(2,+pow3) → `d_pow_oppo`(2, 밀어치기 장인) / `d_arm_p1`(1,+arm3) → `d_pow_3`(2,+pow3) → 골든 `d_pow_gold`(3, 클러치 거포). **타격&선구** `d_con_1`(1,+con2) → `d_eye_1`(1,+eye3) → `d_eye_2`(2, 풀카운트 장인) / `d_con_2`(2,+con3) → `d_spd_1`(2,+spd3) → 골든 `d_con_gold`(3, 안타 제조기). **수비&기동** `d_fld_1`(1,+fld2) → `d_arm_1`(1,+arm3) → `d_laser`(2, 정밀 레이저 송구 해금) / `d_spd_d1`(1,+spd3) → `d_kneel`(2, 앉아서 송구 해금) → 골든 `d_fld_gold`(3, 철벽 레이저).
- `careerSkillUnlock(c, id)`: 선행·SP·그룹 검사 → `c.sp -= cost` → `stat` 적용(30..99 clamp, 실제 증분을 `c.skillDelta[id]` 에 기록) → `c.skillNodes[id] = true` → `careerSkillSyncDerived(c)`(투수: `arsenal = CAREER_PITCH_START_ARSENAL + 해금 pitch 노드`(CAREER_PITCH_ORDER 순) · 야수: `preciseUnlocked/preciseTrain`, `kneelThrowUnlocked/kneelThrowProg/skills.kneelThrowUnlocked`) → OVR 재계산 · `saveCareer()`.
- `careerSkillReset(c, scope, boardId)`: `"board"` = 해당 보드 노드만, `"all"` = 3보드 전부 → `c.sp += Σ cost`(100% 환불) · `c.stats[stat] -= skillDelta[id]` 로 정확 원복 · `skillNodes/skillDelta` 정리 · `careerSkillSyncDerived`(기본 3구종 유지) · 저장.
- 패시브 헬퍼(전부 `careerSkillOn(id)` = `S.careerOn && S.career && S.career.skillNodes[id] === true` 가드 → 바로 한 판 중립): `careerSkillHeatMul(key)` 0.98 · `careerSkillAiQAdd(key)` −0.02 · `careerSkillBrkMul(key)` 1.04 · `careerSkillChaseMul()` 1.04 · `careerSkillGaugeMul()` 1.03 · `careerSkillRispScatterMul()` 0.94 · `careerSkillPerfectPlusMul()` 1.15 · `careerSkillOppoOn()` · `careerSkillClutchOn()` · `careerSkillFullCountMul()` 1.04 · `careerSkillContactEdgeMul()` 1.03 · `careerSkillReachMul()` 1.04 · `careerSkillThrowSpeedMul()` 1.04 · `careerSkillThrowAccMul()` 0.96.

### ③ 엔진 연동 (커리어 경기 한정 — '바로 한 판' 0-diff)
- `gameplay-sim.js`: `pitchPreviewParams`·`releaseUserPitch` 변화구 무브먼트 `× careerSkillBrkMul(key)`. `startGauge` `gaugeWf × careerSkillGaugeMul()` · `--gw-perfectplus = 4·gaugeWf·careerSkillPerfectPlusMul()`. `gradeFromPos` perfect+ 경계 `0.020·wf·careerSkillPerfectPlusMul()`. `releaseUserPitch` 산포 `× careerSkillRispScatterMul()`(득점권). `aiBatterDecideCore` 포심·투심 `contactProb × careerSkillHeatMul` · 존 안 q `+ careerSkillAiQAdd` · 존 밖 `swingProb × careerSkillChaseMul()`. `swingWindows` 2스트라이크 시 4창 `× careerSkillFullCountMul()`. `judgeUserSwing` `_zoneEyeA × careerSkillContactEdgeMul()` · `_archQ +0.03`(d_con_gold 존 경계 0.06m 안쪽 · d_pow_gold 득점권 quality≥0.62). `makeBattedBall` 반대 방향(spray≥6°) q+0.02 등가 보정(exit 비율식 · launch +0.35).
- `rtts-defense.js`: `rttsTryField` 공중·땅볼 `rad0 × careerSkillReachMul()` · `_armMul` 송구 속도 `× careerSkillThrowSpeedMul()` · `rttsAimGradeOf`/`rttsAimAccuracy` `× careerSkillThrowAccMul()`. `rttsPreciseState`: `preciseUnlocked` 면 리그 무관 `{locked:false}` 반환(스킬 트리 해금).
- `rtts-chance-highlight.js`: `rttsKneelThrowTier` — `kneelThrowUnlocked`(또는 `skills.kneelThrowUnlocked`)이면 `max(1, fldTier)`.
- `career-sim.js`: 메시지 이벤트 `fx.trainPts` 의 SP 지급 제거(필드 `out.trainPts` 는 0 유지).
- `test-hooks.js`: `window.__BB.skill85` (`sp · spEarned · tab · trees · node · state · nodes · unlock · reset · earn · reqMet · ids · on · html · badge · setTab · select`) 추가 · 옛 train25 훅/`careerPitchUnlockLast`·`careerPitchUnlockHtml` 제거.

### ④ UI (`ui/career-hub.js` · `index.html` · `assets/styles.css`)
- 탭: `HUB_TABS = ["home","tree","stand","comm"]` — `#hub-tab-tree`(🌳 스킬 트리) + `#hub-tree-badge`(미사용 SP). `#hub-pane-tree`(flex column).
- `careerHubTreeHtml(c)`: `.hb-tree-head`(🌳 스킬 트리 · 그룹/보드명 · 해금 수) + `#hb-tree-sp`(보유 SP) → `.hb-tsubs`(보드 3개 `[data-skill-board]`, 해금 가능 수 `<em>`) → `#hb-tree-board`(4열×3행 그리드 `.hb-tboard`, 배경 SVG `.hb-tree-lines` + `.hb-tline(.lit)`) → 노드 `.hb-tnode[data-skill-node]`(`s-locked/s-available/s-unlocked/s-default`, `gold`, `pitch`, `spec`, `sel`, `tn-crown/tn-ico/tn-name/tn-fx/tn-cost`) → 하단 상세 `.hb-tdetail`(`#hb-tree-detail`, `.td-name/.td-state/.td-fx/.td-req`, `[data-skill-unlock] .td-btn(.on)`) → `.hb-tfoot`(`[data-skill-reset="board"]` 이 트리 초기화 · `[data-skill-reset="all"]` 전체 초기화 · 안내 문구).
- 이벤트 위임(`renderCareerHub`): 서브 탭 → `c.skillTab` 저장 · 선택 초기화 · 재렌더 / 노드 → `skillSelNode` · 재렌더 / 해금 버튼 → `careerSkillUnlock` / 초기화 버튼 → `careerSkillReset`.
- CSS: 기존 `#hub-pane-train` 규칙 2곳 제거 → 스킬 트리 블록 추가. 미디어 쿼리: `min-width:900px` · `min-width:900px and max-height:700px` · `max-height:480px`(가로 컴팩트 — 아이콘·효과줄·안내 숨김) · `max-width:380px and min-height:481px`(세로 좁은 폰).

### ⑤ 검증 (`tmp/task85/`)
- `probe85_tree.py` → `probe85.json`: 구조 무결성(38노드·골든 6·사이클 0) · 해금/초기화 환불·원복(투수 34 SP · 야수 32 SP · 상한 clamp 원복) · 구종 3종 해금·초기화 · 정밀/앉아서 해금·초기화 · 마이그레이션 7케이스 · SP 획득(경기 +1 · S등급 +4 · 승급 +3 · 메시지 0) · 패시브 헬퍼 중립/발동 · 엔진 실측(게이지 ×1.03/보더라인·PERFECT+ ×1.15 perfect→perfect+ · AI 포심/투심 ×0.980·q −0.020 · 추격 1925→2001 · 산포 sd ×0.94 · 미리보기 ×1.04 · 타이밍 창 ×1.04 · 경계/RISP q +0.03 · 밀어치기 exit 비율 정확·launch +0.35).
- `shots85.py` → `shots85.json` · PNG 7장: `tree_p_break` · `tree_p_vel` · `tree_d_fld` · `tree_d_pow_844` · `tree_p_break_390` + `tree_d_con_844` · `tree_p_ctl_390`. 3해상도 겹침 0 · 잘림 0 · 스크롤 0 · pageerrors 0 · consoleErrors 0.
- `nodiff85.py`: before(v0.81) = after(v0.82) — `bat_mode` 520 · `rtts_ss_ground` 320 · `rtts_cf_fly` 800 · `pitch_take` 620프레임 상태·카메라 완전 동일(2회 반복 동일). `verify17_fly.py` 0 FAIL · v0.81과 100% 동일. `probe84_perf.py` PERFECT+·게이지·구속·산포·무브먼트 섹션 v0.81과 동일.
- `verify85.py`: esprima 0(27파일 + 인라인 2블록) · `scope_check` 0 · 실명 0 · `new THREE.` 0줄 · 패치노트 v0.82 · index v0.82 · ARCHITECTURE 73장.

## 74. 86차(v0.83) — 존 한가운데 실투 AI 타자 적극 스윙 (`cd` 데드센터 보정 · 매끄러운 램프 · 0-diff)

> 커밋: 86차(v0.83) · 태그 `v0.83-stable` · 이전 기준선 `v0.82-stable`(61377fb) · 백업 `/workspace/backups/baseball-3d_86th_stable`
> 사용자 요청: "투수가 공 던질때 막 너무 정 가운데 같애 그러면 휘두르게 해줘"
> 변경 파일 4개: `engine/gameplay-sim.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄.

### ① 원인과 설계 (`engine/gameplay-sim.js` · `aiBatterDecideCore`)
- 기존에는 존 안(`inZ`)일 때 코너 감산(`insideEdge < 0.045` → `−0.08`)만 있고, **존 한가운데라서 더 휘두르는 보정이 없었다** — `cd`(중심 정규화 거리)는 접촉 후 타구 질 `q` 구간에서만 계산됨.
- `cd = Math.hypot((px − 중심x) / (존 반폭 0.25m), (py − 중심y) / (존 반높이 0.40m))` — 0 = 존 한가운데(`px 0 · py 0.90`), 1 = 존 가장자리. 함수 상단에서 한 번 계산하고 `q` 구간의 중복 계산은 이 값으로 통일(같은 수식 · 같은 값).
- `inZ` 블록 끝(`insideEdge` 감산 뒤)에서 `cd < 0.58` 이고 `3-0` 이 아닐 때만 보정:
  - `_mt = cd <= 0.35 ? 1 : (0.58 − cd) / (0.58 − 0.35)` — 0.35 이하는 고원(1), 0.58 경계에서 0(계단 0).
  - `_peak = first ? lerp(0.85, 0.94, app.aggro) : Math.max(swingProb + 0.24, 0.92)`.
  - `if (_peak > swingProb) swingProb += (_peak − swingProb) * _mt;` → `cd ≤ 0.35` 는 정확히 `_peak`, 0.35~0.58 은 선형 램프다운, 0.58 이상 · 존 밖 · 3-0 은 완전 무변경.
- 상한 `clamp(swingProb, 0.02, 0.95)` 유지 · `mind.takeZone`(3-0 그린라이트 `cd < 0.45` / 코너 지켜보기) 규칙 유지 · 타구 질 `q` · `contactProb` 무변경.

### ② 실측 (`tmp/task86/probe86_meatball.py` · 각 1,000회 · seed 8601 · before v0.82 백업 vs after v0.83)
- 한가운데(`cd 0.0`) 0-0 초구 스윙률: 신중 47.8→**89.0%** · 컨택 56.7→**90.8%** · 장타 62.7→**92.2%** · 적극 66.7→**91.3%** · 초구 공략 72.6→**93.9%**.
- 한가운데 그 외 카운트: 0-1 67.5~71.5→**91.8~93.6%** · 1-0 67.5~70.8→**92.6~94.3%** · 1-1 65.4~69.6→**89.8~91.9%** · 2-0 79.4~80.8→**95.1~95.8%** · 2-1 71.5~75.3→**93.5~95.5%** · 3-1 78.4~81.4→**94.8~96.5%** · 0-2/1-2/2-2/3-2 88.3~92.2→**94.0~96.4%**.
- 램프(1-1 신중 `swingProb` 평균): cd 0~0.35 **0.923** → 0.36 0.914 → 0.40 0.872 → 0.45 0.820 → 0.50 0.767 → 0.55 0.715 → 0.57 0.694 → 0.58 **0.683**(v0.82 동일) → 0.65/0.75/0.90/0.95 동일. 0-0 신중: 0.880 → 0.866 → 0.793 → 0.703 → 0.613 → 0.523 → 0.487 → 0.469(동일).
- 0-diff 65시나리오(코너 18 · 존 밖 25 · 가장자리 18 · 3-0 4): 시그니처 100% 동일 — 3-0 한가운데 78.3% · 코너 16.8% 그대로.

### ③ 시즌 밸런스 (`tmp/task86/sim86.py` · 2시드 20261231·20261232 × 1,500 PA = 3,000 PA/리그)
- 고교 K% 17.33→**16.87** · BB% 5.00→5.00 · 타율 .2821→**.2835** · HR/PA 0.93→**0.93%**(28홈런 동일).
- KBO K% 21.20→**20.87** · BB% 7.30→7.17 · 타율 .2657→**.2689** · HR/PA 2.83→**2.83%**(85홈런 동일).
- MLB K% 22.67→**22.20** · BB% 6.27→6.20 · 타율 .2322→**.2317** · HR/PA 3.07→**3.07%**(92홈런 동일).
- 스윙% +0.29~+0.45pp · 헛스윙% −0.13~−0.18pp · 단일 시드 20270102 · 2,000 PA/리그에서도 고교 K 16.55→16.30 · 타율 .3059→.3065 · HR 20→20 / KBO K 19.75→19.30 · 타율 .2728→.2757 · HR 62→63 / MLB K 21.70→21.50 · 타율 .2478→.2485 · HR 61→61.

### ④ 0-diff 회귀 · 검증 (`tmp/task86/`)
- `nodiff86.py`: before(v0.82) = after(v0.83) — `pitch_take` 620 · `bat_mode` 520 · `rtts_ss_ground` 320 · `rtts_cf_fly` 800프레임 상태·카메라 완전 동일.
- `verify17_fly.py` 8시나리오 0 FAIL · v0.82 결과와 100% 동일.
- `probe85_tree.py` before/after: 구조·해금·초기화·마이그레이션·SP·`fx`·`bat`·`gauge`·`chase`·`breakPreview`·`breakQuick` 동일, `engine.ai` 는 0-0 한가운데 스윙 수만 증가(포심 2,958→3,763)하고 패시브 비율은 통과(포심 ×0.9800 · q −0.0185 · 투심 ×0.9803 · q −0.0212 · 슬라이더/커브 on==off · 추격 1658/1619 동일). `unlockVel`/`pitch`/`def` 차이는 wall-clock `t` 필드뿐. `engine.scatter` 표본 차이는 `releaseUserPitch()` 안의 `decideAiBatter()` 호출이 공용 시드 스트림을 더 소비하기 때문(`diag86_scatter.py` — 첫 4표본 동일 · 5번째 분기 · sd 비 0.945 ≈ ×0.94).
- `verify86.py`: esprima 0(27파일 + 인라인 2블록) · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 패치노트 v0.83 · index v0.83 · ARCHITECTURE 74장.


## 75. 87차(v0.84) — 스킬 트리 전 구간 체감 상향 (일반 노드 2배 · 골든/특수 패시브 3~4배 · `0.02` → `%` 직관 표기)

> 커밋: 87차(v0.84) · 태그 `v0.84-stable` · 이전 기준선 `v0.83-stable`(52a40b2) · 백업 `/workspace/backups/baseball-3d_87th_stable`
> 사용자 요청: "스킬 트리 찍는데 능력치 너무 조금씩만 오르는거 같애 좀 쭉쭉 오르게 해줘" · "아까 보니까 0.02올라가고 있던데" → 제안표 확인 후 "ㅇㅇ 그렇게 해줘"
> 변경 파일 6개: `ui/career-core.js` · `engine/gameplay-sim.js` · `engine/rtts-defense.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄.

### ① 일반 스텟 노드 2배 상향 (`CAREER_SKILL_TREES` · `ui/career-core.js`, 21종)
- **투수(P) 10종**: `p_vel_1` vel 2→**4** · `p_sta_1` sta 3→**5** · `p_sta_2` sta 4→**8** · `p_vel_2` vel 3→**6** · `p_vel_3` vel 3→**6** · `p_brk_1` brk 2→**4** · `p_brk_2` brk 3→**6** · `p_ctl_1` ctl 2→**4** · `p_ctl_2` ctl 3→**6** · `p_mnd_1` sta 3·ctl 1→**sta 6·ctl 4**.
- **야수(DEF) 11종**: `d_pow_1` pow 2→**4** · `d_pow_2` pow 3→**6** · `d_arm_p1` arm 3→**5** · `d_pow_3` pow 3→**6** · `d_con_1` con 2→**4** · `d_eye_1` eye 3→**5** · `d_con_2` con 3→**6** · `d_spd_1` spd 3→**6** · `d_fld_1` fld 2→**4** · `d_arm_1` arm 3→**5** · `d_spd_d1` spd 3→**5**.
- 각 노드의 `fx`·`desc` 문구도 새 수치와 완전히 일치하게 갱신(예: `"구속 +4"`, `"체력 +8"`, `"체력 +6 · 제구 +4"`). 비용·선행(`req`/`reqAny`/`links`)·그리드는 변경 없음.

### ② 골든·특수 패시브 10종 3~4배 + `%` 직관 표기 (`ui/career-core.js` 헬퍼 · `engine/gameplay-sim.js` · `engine/rtts-defense.js`)
- **투수(P) 5종**:
  - `p_vel_gold` 「하이 라이저」: `careerSkillHeatMul` 0.98→**0.94**(헛스윙 +6%) · `careerSkillAiQAdd` −0.02→**−0.08**(타구 질 −8%) | `fx`: `"포심·투심 타구 질 −8% · 헛스윙 +6%"`.
  - `p_brk_gold` 「마구의 각도」: `careerSkillBrkMul` 1.04→**1.10**(변화구 무브먼트 +10%) · `careerSkillChaseMul` 1.04→**1.10**(유인구 추격 +10%) | `fx`: `"변화구 무브먼트 +10% · 유인구 추격 +10%"`.
  - `p_ctl_paint` 「보더라인 마스터」: `careerSkillGaugeMul` 1.03→**1.08**(게이지 판정 폭 +8%) | `fx`: `"제구 게이지 판정 폭 +8%"`.
  - `p_mnd_clutch` 「위기 탈출」: `careerSkillRispScatterMul` 0.94→**0.85**(득점권 산포 −15%) | `fx`: `"득점권 산포 −15%"`.
  - `p_ctl_gold` 「강심장 에이스」: `careerSkillPerfectPlusMul` 1.15→**1.30**(PERFECT+ 구간 폭 +30%) | `fx`: `"PERFECT+ 구간 폭 +30%"`.
- **야수(DEF) 5종**:
  - `d_pow_oppo` 「밀어치기 장인」: `makeBattedBall` 반대 방향(spray≥6°) q +0.02→**+0.08** 등가 보정(exit 비율식 · launch +1.40) | `fx`: `"반대 방향 타구 질 +8%"`.
  - `d_pow_gold` 「클러치 거포」: `judgeUserSwing` 득점권 quality≥0.62 `_archQ` +0.03→**+0.10** | `fx`: `"득점권 장타 질 +10%"`.
  - `d_eye_2` 「풀카운트 장인」: `careerSkillFullCountMul` 1.04→**1.10**(2S·3-2 타이밍 창 4창 ×1.10) | `fx`: `"2S·3-2 타이밍 창 +10%"`.
  - `d_con_gold` 「안타 제조기」: `careerSkillContactEdgeMul` 1.03→**1.10**(보더라인 파울 커트 허용 폭 ×1.10) · 존 경계(0.06m 안쪽) `_archQ` +0.03→**+0.10** | `fx`: `"존 경계 파울 커트·컨택 +10%"`.
  - `d_fld_gold` 「철벽 레이저」: `careerSkillReachMul` 1.04→**1.10**(포구 반경) · `careerSkillThrowSpeedMul` 1.04→**1.10**(송구 속도) · `careerSkillThrowAccMul` 0.96→**0.90**(송구 정확 +10% · 조준 반경 ×0.90) | `fx`: `"포구 반경·송구 속도/정확 +10%"`.
- 모든 `fx`·`desc` 에서 `0.02`·`0.03`·`×1.03`·`×1.04` 같은 소수·배율 표기 제거(0건) — `+8%`·`−15%`·`+10%`·`+30%` 형태만.
- 엔진 하드코딩 3곳만 수치 변경(나머지는 헬퍼 참조 그대로): `gameplay-sim.js` `d_con_gold` `_archQ += 0.03→0.10` · `d_pow_gold` `_archQ += 0.03→0.10` · `makeBattedBall` `q + 0.02→q + 0.08`. 주석의 구 수치도 87차 표기로 갱신.

### ③ 기존 세이브 자동 보정 (`careerSanitize` · `skillScaleVer = 2`)
- 신규 커리어: `newCareer` 반환 객체에 `skillScaleVer: 2` 추가(기본값).
- `careerSanitize` 에서 `c.skillScaleVer !== 2` 인 세이브만 1회 실행:
  - 보유 노드(`c.skillNodes[id] === true`) 중 `stats` 가 있는 노드마다 키별 `prev = skillDelta[id][k] || 0` · `want = node.stats[k]` · `inc = max(0, want − prev)`.
  - `inc > 0` 이면 `c.stats[k] = clamp(stats[k] + inc, 30, 99)` 로 가산하고 실제 가산분 `got = after − before` 를 기록 → `newDelta[k] = prev + got` (0 보다 크면 저장).
  - 모든 노드 처리 후 `c.skillScaleVer = 2` → 두 번째 로드부터는 증분 0(멱등 · 중복 가산 0).
  - 옛 `skillDelta` 가 비어 있으면 새 수치 전액 가산. `[이 트리 초기화]`/`[전체 초기화]` 는 갱신된 누적 델타를 그대로 빼서 스텟 정확 원복 + SP 100% 환불 유지(상한 clamp 로 실제 덜 오른 만큼만 델타에 기록됨).

### ④ 실측 (`tmp/task87/probe87_buff.py` → `probe87.json` · pageerrors 0 · consoleErrors 0)
- **구조**: 6보드 38노드 · 스텟 노드 21종 새 수치 일치 · `fx`/`desc` 소수·배율 표기 0건.
- **구위 보드 전체 해금(11 SP)**: 구속 63→**79**(+16: +4·+6·+6) · 체력 57→**70**(+13: +5·+8) · OVR 54→**62**(+8) → `[이 트리 초기화]` **11 SP 100% 환불** · 스텟·OVR 54 정확 원복 · 상한 clamp(vel 98 +4 → 실제 +1 → 99 → 초기화 → 98, 환불 1 SP). 85차 4노드 8 SP(구속 +8 · OVR +3) 대비 2배 이상.
- **야수 장타 보드(11 SP)**: 파워 58→**74**(+16) · 어깨 60→**65**(+5) · OVR 55→**59** → 초기화 11 SP 환불 · 정확 원복.
- **마이그레이션**: 옛 델타(vel+2 · vel+3 · sta+3) 세이브 vel 65→**70** · sta 63→**65**, `skillDelta` 4/6/5 · 2회 로드 동일(중복 0) · 초기화 60/60 원복 + 4 SP 환불 · clamp(98→99 델타 3 → 초기화 96 / 99 유지 델타 2 → 초기화 97) · 야수 pow 64→66 · arm 63→65 · 델타 없는 세이브 60→64 전액 가산 · `skillScaleVer=2` 재가산 0.
- **패시브 헬퍼**: 보유 시 heat 0.94 · q −0.08 · brk 1.10 · chase 1.10 · gauge 1.08 · scatter 0.85 · pp 1.30 · fullCount 1.10 · edge 1.10 · reach 1.10 · speed 1.10 · acc 0.90 / '바로 한 판'·미보유·다른 포지션 전부 중립.
- **엔진 실측 10종**:
  - 보더라인 마스터: `gaugeWf` 1.03515→**1.11796**(×1.08). 강심장 에이스: `--gw-perfectplus` 4.14%→**5.38%**(×1.30) · `gradeFromPos` 0.020·wf·1.2배 지점 perfect→**perfect+** · 1.32배 지점 perfect.
  - 하이 라이저: 단일 호출 contactProb ×**0.9400** · q **−0.0800** / 4,000회 포심 cpMean 0.79718→**0.75191**(×0.943) · qMean 0.74101→**0.66627**(−0.0747) · 투심 0.79721→**0.74786**(×0.938) · qMean 0.74522→**0.66125**(−0.0840) · 슬라이더·커브 완전 동일.
  - 마구의 각도: 유인구 swingProb 0.26125→**0.287375**(×1.10) · 6,000회 스윙 1619→**1733** · 미리보기 무브먼트 슬라이더·커브 ×1.10 · 포심 ×1.00 · '바로 한 판' ×1.00.
  - 위기 탈출: 득점권 산포 sd 0.054323→**0.046264**(×0.8516 ≈ ×0.85) · 비득점권 동일.
  - 풀카운트 장인: 2스트라이크 창 4창 ×1.10(0.048→0.0528 · 0.082→0.0902 · 0.128→0.1408 · 0.215→0.2365).
  - 안타 제조기: 존 경계 q 0.832→**0.932**(+0.10) · 보더라인 파울 커트 경계 0.0717m→**0.0788m**(×1.099 ≈ ×1.10). 클러치 거포: 득점권 GOOD+ q 0.832→**0.932**(+0.10).
  - 밀어치기 장인: 반대 방향 exit ×**1.024749**(q 0.60→0.68 식 정확 일치) · launch +**1.40** · 당겨치기 동일.
  - 철벽 레이저: KBO 조준 경계 r 0.35 good→**perfect**(정확도 0.8351→0.8716) · r 0.72 ok→**good**(0.4489→0.5240) · r 0.99 miss→**ok**(0.1670→0.2704) · r 0.40 0.7829→0.8246.

### ⑤ UI · 0-diff · 검증 (`tmp/task87/`)
- `shots87.py` → `shots87.json` · `shots/tree_p_vel_v84.png` · `shots/tree_d_pow_v84.png`(1024×640): `%` 문구가 노드 카드(`.tn-fx`)·상세 바(`.td-fx`)에 잘림/겹침 0 · 390×844 추가 2장도 카드 잘림 0(상세 바 클램프는 v0.83과 동일) · pageerrors 0 · consoleErrors 0.
- `nodiff87.py`: before(v0.83) = after(v0.84) — `pitch_take` 620 · `bat_mode` 520 · `rtts_ss_ground` 320 · `rtts_cf_fly` 800프레임 상태·카메라 완전 동일. `verify17_fly.py` 8시나리오 0 FAIL.
- `verify87.py`: esprima 0(27파일 + 인라인 2블록) · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 6개 · 패치노트 v0.84 · index v0.84 · ARCHITECTURE 75장.


## 76. 88차(v0.85) — 커리어 시작 화면 아키타입 선택 제거 · 새 커리어는 포지션 기본 균형 스텟으로 시작

> 커밋: 88차(v0.85) · 태그 `v0.85-stable` · 이전 기준선 `v0.84-stable`(8b0a6a9) · 백업 `/workspace/backups/baseball-3d_88th_stable`
> 사용자 요청: "이제 맨 처음에 능력치 있는거 정하는거 그거 없애" → 선택 카드 답변 "아키타입 선택은 빼고, 능력치만 포지션 균형으로 시작"
> 변경 파일 6개: `index.html` · `ui/title-ui.js` · `ui/career-core.js` · `ui/career-hub.js` · `data/patch-notes.js` · `ARCHITECTURE.md` — `new THREE.` 0줄.

### ① 시작 화면 — `index.html` `#panel-setup` · `ui/title-ui.js`
- 포지션 그리드 아래 '신입 아키타입' 라벨 + `#setup-arch-grid` 삭제 → 패널 DOM 에 `setup-arch-grid` · 아키타입 문구 0건.
- 흐름: **선수 이름 → 포지션 → (투수 P 선택 시 보직 SP 선발 · RP 계투 · CP 마무리) → 소속 고교 → 고교야구 입단 ▶**.
- `syncSetupArchUI()`: `#setup-arch-grid` 가 없으면 그리드 렌더 없이 안전하게 반환(no-op · 에러 0). `openTitlePanel("setup")` 의 `setupArch` 보정 제거 · `setup-start-btn` → `careerCreateInSlot(..., null)`.
- `setupArch` 변수는 null(미사용 · 기존 호환용) — `__BB.career83.setupState().arch === null`.

### ② 새 커리어 생성 — `ui/career-core.js`
- `newCareer(name, pos, club, pRole, arch)`: `arch` 가 명시적 문자열이면 기존처럼 `careerArchSanitize` 적용(기존 호환·테스트), 없거나 null 이면 `c.archetype = null` · `defaultCareerStats(pos, null)` → **포지션 기본값(`CAREER_START_STATS`) 100% 동일(아키타입 ±편차 0)**.
- 기본 스텟/OVR: SS `{con 56, pow 51, spd 57, arm 58, fld 58, eye 53}` OVR 55 · CF `{con 53, pow 52, spd 59, arm 54, fld 56, eye 52}` OVR 54 · 1B `{con 56, pow 58, spd 48, arm 54, fld 54, eye 53}` OVR 54 · P `{vel 56, ctl 54, brk 52, sta 55}` OVR 54.
- 시작 SP 4(`CAREER_SP_START` · 85차) · `skillScaleVer: 2`(87차) 그대로.
- `careerSanitize(c)`: 유효한 `c.archetype` 문자열(그룹 일치)은 **그대로 유지**(무손실 호환) · null/없음/그룹 불일치는 **null 유지**(기본값 `cleanup`/`fireballer` 강제 채움 제거).
- `careerArchOn(id)` 는 `c.archetype === id` 이라 null 세이브에서 6종 전부 false → 아키타입 기본 패시브 오발동 0. `careerArchOf(c)` → null.

### ③ 허브 표시 — `ui/career-hub.js` · `index.html`
- `archetype === null` 새 커리어: 헤더 `#hub-arch-chip` 숨김(`hidden` · `display:none` · 0×0, index.html 기본 칩도 `hidden` + 빈 텍스트) · `careerArchBadgeHtml(c)` 빈 문자열 → `#hb-arch-badge` 미렌더(빈 박스·여백 0).
- 기존 세이브(`archetype` 존재)는 기존대로 아이콘·이름 칩 + '기본 패시브 「이름」 설명' 1줄 표시.

### ④ 검증·실측 (`tmp/task88/probe88_setup.py` → `probe88.json` · pageerrors 0 · consoleErrors 0)
- **시작 화면 DOM**: `panel-setup` 안 `setup-arch-grid` 0건 · "신입 아키타입" 문구 0건 · 카드 0장 · 가시 순서 `tp-head → tp-desc → tp-label → setup-name → tp-label → setup-pos-grid → tp-label → setup-club → setup-start-btn → modal-switch` · SS 선택 시 `#setup-prole` `display:none`.
- **새 커리어 6종(UI 입단 플로우 · SS · CF · 1B · P(SP) · P(RP) · P(CP))**: 모두 `archetype === null` · `careerArchOf === null` · `stats === defaultCareerStats(pos)`(기본과 100% 일치) · `sp 4` · `spEarned 4` · `skillScaleVer 2` · `hubOpen true` · `#hub-arch-chip` hidden·0×0 · `#hb-arch-badge` 없음 · 가시 아키타입 요소 0 · 새로고침 후에도 `archetype null` · 스텟·SP 불변.
- **기존 세이브 호환(UI 로드)**: `fireballer` 옛 투수(vel 63 · ctl 49 · brk 48 · sta 57) → `archetype fireballer` 유지 · 스텟 동일 · 칩 '🔥 파이어볼러'(84×19.1) · 배지 '기본 패시브 「묵직한 구위」'+설명 · 패시브 heat 0.98 / `cleanup` 옛 야수 → '💥 클린업 히터' 칩·배지 · 스텟 동일. `archetype` 없는 옛 세이브 → null 유지 · 그룹 불일치(fireballer@SS) → null · 2회 로드 멱등.
- **패시브 헬퍼**: null 새 커리어(P·DEF) `fx()` 전부 중립(reach 1 · throwAcc 1 · brkMul 1 · heat 1 · breakWhiff 1 · gauge 1 · scatter 1) · `careerArchOn` 6종 false / `fireballer` 옛 세이브 heat 0.98 유지.
- **스킬 트리(85·87차)**: P 구위 보드 4노드 해금(6 SP) — 구속 56→66 · 체력 55→68 · OVR 54→60 → `[이 트리 초기화]` 6 SP 100% 환불 · 56/54/52/55 · OVR 54 정확 원복 / SS 장타 보드 3노드 해금(4 SP) — 파워 51→61 · 어깨 58→63 · OVR 55→58 → 초기화 4 SP 환불 · 55/51/57/58/58/53 · OVR 55 정확 원복.

### ⑤ UI · 0-diff · 검증 (`tmp/task88/`)
- `shots88.py` → `shots88.json` · `shots/setup_ss_v85.png` · `shots/setup_p_v85.png`(1024×640) · `shots/setup_ss_390_v85.png`(390×844) · `shots/hub_home_v85.png`(1024×640): 아키타입 영역 0 · 겹침 0 · 잘림 0 · 가로 넘침 0 · 허브 빈 칩/배지 0 · pageerrors 0 · consoleErrors 0. (setup_p 카드 스크롤 629/598 은 투수 보직 줄만큼의 스크롤로 입단 버튼까지 화면 안.)
- `nodiff88.py`: before(v0.84 백업) = after(v0.85) — `pitch_take` 620 · `bat_mode` 520 · `rtts_ss_ground` 320 · `rtts_cf_fly` 800프레임 상태·카메라 완전 동일. `verify17_fly.py` 8시나리오 0 FAIL.
- `verify88.py`: esprima 0(27파일 + 인라인 2블록) · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 6개 · 패치노트 v0.85 · index v0.85 · ARCHITECTURE 76장.


## 77. 89차(v0.86) — FC 25 풀사이즈 4보드 스킬 트리 76노드 · 신인 투수 포심 단일 시작 · 최종 보스 구종 👑 스위퍼

> 커밋: 89차(v0.86) · 태그 `v0.86-stable` · 이전 기준선 `v0.85-stable`(b1be540) · 백업 `/workspace/backups/baseball-3d_89th_stable`
> 사용자 요청: "그 스킬 트리 구체화 해서 스킬 트리 만으로도 충분히 내가 원하는 선수 만들 수 있게 해줘" · "스위퍼 추가좀 현실적이게" · "스위퍼가 마지막 꺼" · "제일 쎈거" · "슬라이더랑 체인지업도 스킬 포인트 써서 얻는걸로 하자" · "그 전체적으로 크기 키우고 다양화해줘"
> 변경 파일 8개: `engine/gameplay-sim.js` · `engine/rtts-defense.js` · `ui/career-core.js` · `ui/career-hub.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄.

### ① 최종 보스 구종 `스위퍼` (`sweeper`) — `engine/gameplay-sim.js` · `ui/career-core.js`
- `PITCH_BOOK.sweeper = { key: "sweeper", name: "스위퍼", kmh: 132, ax: 15.0, ay: -10.0, col: "#22d3ee" }` — Statcast k=0.64 기준 실제 물리. 슬라이더(`ax +7.6 · ay −12.1`) 대비 **가로 횡변화 약 2배(`ax +15.0`)**, 종낙차는 살짝 덜 떨어지며(`ay −10.0`) 수평으로 휩쓴다.
- `PITCH_ORDER` 에 `"sweeper"` 추가 · `PITCH_MOVE_ICON.sweeper = "⤻"` · `PITCH_FX_COL.sweeper = "#22d3ee"`(시안 일렉트릭) · `CAREER_PITCH_ORDER` 에도 추가 → 투구 버튼(`buildPitchGrid` · `updatePitchGrid`) · 미리보기 궤적(`pitchPreviewParams` · `pitchPreviewPoint`) · 구속 상한(`careerPitchKmhCap` = 132 × hs 1.007 / kbo 1.060 / mlb 1.093) · 테스트 훅(`pitch29.book/previewAll/visiblePitches`) 전수 연동.
- **포수 사인(`makeCatcherSign`)**: `lowOff`(낮게 떨어지는 변화구)에 스위퍼 포함 · 바깥 유인구(`slider`와 같은 좌우 낮은 쪽) · `altLow` 반복 회피 · 높이 `low`. **AI 타자 기억(`aiMindBegin`)**: 존 밖으로 휘어 나가는 스위퍼 추격 `chaseTag = "out_sweeper"`(ch 1.30/1.22 vs 슬라이더 1.28/1.20).
- **`aiBatterDecideCore` 스위퍼 효과 (제일 쎈 결정구)** — `info.key === "sweeper"` 일 때만:
  - 헛스윙: `contactProb *= 0.88` (변화구 0.92 위에 추가 −12%)
  - 유인구 추격: `!inZ && info.key === "sweeper"` → `swingProb *= 1.14`
  - 타구 질 억제: 접촉 시 `q -= 0.06`
  - '바로 한 판'은 스위퍼가 기본 구종에 없으므로 100% 0-diff.
- 실측: 미리보기 `breakX` 0.4025m vs 슬라이더 0.1921m = **×2.095** · `ax` 비 ×1.974 · `ay` 비 ×0.826 · AI 4,000구 접촉률 스위퍼 **0.594** vs 슬라이더 0.680 vs 포심 0.803 · 단일 대조 `contactProb` ×0.880 · `q` −0.060 · 3-0 존 밖 `swingProb` 0.070→0.0798(×1.14 · 존 안 ×1.00).

### ② 신인 투수 '포심' 단일 시작 · 기존 세이브 무손실 마이그레이션 — `ui/career-core.js`
- `CAREER_PITCH_START_ARSENAL = ["four"]` (기존 `["four","slider","change"]`) · `CAREER_PITCH_ORDER = ["four","two","slider","curve","change","fork","sweeper"]`.
- 새 커리어 투수: `arsenal === ["four"]` · `sp === 6` — 🌀 변화구 & 구종 보드에서 `투심(1)·슬라이더(1)·체인지업(1)·커브(2)·포크(2)·👑 스위퍼(4)` 해금. `careerSkillSyncDerived` 는 `START_ARSENAL + 해금한 구종 노드` → `[이 트리 초기화]`·`[전체 초기화]` 후에도 **`four` 는 항상 유지**.
- `careerSanitize` 89차 마이그레이션: 옛 세이브가 이미 보유한 비-포심 구종(`slider`·`change`·`two`·`curve`·`fork`·`sweeper`)은 해당 스킬 노드(`node.pitch`)로 승계(`skillNodes[id] = true` · `skillDelta[id] = {}`) → **arsenal 무손실 · 중복 SP 청구 0 · 멱등**. 해금된 노드는 '해금됨'으로 표시되고 초기화하면 그 노드 비용만큼 환불된다.
- `arsenal` 배열이 비어 있으면 `["four"]` · `arsenal` 필드 자체가 없는 29차 이전 세이브는 옛 기본 3구종(`["four","slider","change"]`) 유지.
- 실측: `[four,slider,change]` → arsenal 유지 · `p_pitch_slider`·`p_pitch_change` 승계 · `sp 3` 그대로 · 2회 로드 동일 · 초기화 2 SP 환불 후 `["four"]` / `[four,two,slider,curve,change,fork]` → 노드 5개 승계 · `sp 5` 그대로 / `[four,sweeper]` → 유지.

### ③ SP 수급 — `ui/career-core.js`
- `CAREER_SP_START = 6` · `CAREER_SP_GAME_GAIN = 1` · `CAREER_SP_GAME5_BONUS = 1` · `CAREER_SP_PROMOTE_GAIN = 4` · `CAREER_SP_GRADE_GAIN = { S: 5, A: 4, B: 3, C: 2, D: 1 }`.
- `careerSpGameEarn(c, reason)`: 경기 종료마다 +1 SP, `c.games % 5 === 0` 이면 보너스 +1 SP(가을야구 직접 경기 포함 · `careerApplyGame` · 가을야구 경기 종료 두 곳).
- 실측: 4경기 7→8 · **5경기 8→10(보너스 1)** · 9경기 10→11 · 10경기 11→13 · 등급 S+5/A+4/B+3/C+2/D+1 · 승급 +4.

### ④ 4보드 스킬 트리 — 76노드 (P 38 · DEF 38 · 5열 × 3행 · 보드별 9~10노드)
- 복수 선행 `reqCount` + `reqCountNeed`(기본 2) 신설: `careerSkillReqCountMet` · `careerSkillReqAnyMet` · `careerSkillReqMet`(reqCount 와 reqAny 가 함께 있으면 '또는' — 둘 중 하나만 통과) · `careerSkillReqText`("커브·슬라이더 각도 강화·포크 중 2개 이상 또는 변화구 극한 필요").
- **투수(P) — 4보드 38노드 73 SP**
  - 🔥 구위 & 직구 `p_vel` (10노드 · 21 SP): 구속 +4/+5/+6/+6 · `p_four_rise` 라이징 포심(포심 q −4%) · `p_vel_heavy` 헤비 볼(포심·투심 헛스윙 +4%) · `p_vel_ride` 구위 압박(포심·투심 유인구 추격 +6%) · `p_vel_two` 강속 투심 시너지(투심 q −6%) · `p_vel_tunnel` 직구 원투 펀치(포심·투심 q −4%) · 👑 `p_vel_gold` 하이 라이저(포심·투심 q −8% · 헛스윙 +6%).
  - 🌀 변화구 & 구종 `p_brk` (10노드 · 18 SP): `p_brk_1`(1 · 변화구 +4) → `p_pitch_two`(1) · `p_pitch_slider`(1) · `p_pitch_change`(1) → `p_pitch_curve`(2) · `p_brk_slider_ang`(2 · 슬라이더 횡 +10%) · `p_brk_change_drop`(2 · 체인지업 종 +10%) → `p_brk_2` 변화구 극한(2 · 변화구 +6) · `p_pitch_fork`(2) → **👑 `p_pitch_sweeper` 스위퍼(4 SP · `boss: true`)**.
  - 🧭 제구 & 커맨드 `p_ctl` (9노드 · 16 SP): 제구 +4/+5/+6/+3 · `p_ctl_first` 초구 스트라이크(0-0 초구 게이지 +8%) · `p_ctl_2s` 2S 결정구 제구(2S 게이지 +8%) · `p_ctl_paint` 보더라인 마스터(게이지 +8%) · `p_ctl_plus` PERFECT+ 확장(+20%) · 👑 `p_ctl_gold` 핀포인트 에이스(산포 −15% · PERFECT+ +30%).
  - 🫀 체력 & 멘탈 `p_sta` (9노드 · 18 SP): 체력 +5/+6/+8 · `p_sta_fat` 피로 감소(체력 소모 −12%) · `p_sta_runner` 주자 억제(주자 시 산포 −10%) · `p_sta_focus` 승부처 집중(득점권 게이지 +10%) · `p_mnd_clutch` 위기 탈출(득점권 산포 −15%) · `p_sta_gear` 승부처 구속(득점권 +2km/h) · 👑 `p_sta_gold` 강심장 에이스(득점권 산포 −10% · 구속 +3km/h).
- **야수(DEF) — 4보드 38노드 74 SP**
  - 💥 파워 & 거포 `d_pow` (10노드 · 20 SP): 파워 +4/+5/+6/+6 · `d_pow_pull` 당겨치기 강타(q +8%) · `d_pow_launch` 발사각 마스터(+3°) · `d_pow_oppo` 밀어치기 장인(q +8%) · `d_pow_first` 초구 킬러(0-0 창 +8%) · `d_pow_exit` 배럴 강타(타구 속도 +3%) · 👑 `d_pow_gold` 클러치 거포(득점권 장타 질 +10%).
  - 🎯 컨택 & 선구 `d_con` (9노드 · 17 SP): 컨택 +4/+5/+6 · 선구안 +5/+6 · `d_con_bad` 배드볼 히터(보더라인 커트 폭 +8%) · `d_con_full` 풀카운트 장인(3-2 창 +10%) · `d_con_k` 삼진 억제(2S 창 +6%) · 👑 `d_con_gold` 안타 제조기(존 경계 파울 커트·컨택 +10%).
  - ⚡ 주루 & 기동 `d_spd` (NEW · 9노드 · 18 SP): 주력 +4/+5/+6/+6/+3 · `d_spd_burst` 폭발적 첫 발(이동 속도 +5%) · `d_spd_infield` 내야 안타 스페셜(땅볼 타구 속도 +4%) · `d_spd_slide` 슬라이딩/귀루 센스(+4%) · `d_spd_react` 첫걸음 반응(주력 +3) · 👑 `d_spd_gold` 번개 주자(베이스러닝·기동 속도 +12%).
  - 🛡️ 수비 & 어깨 `d_fld` (10노드 · 19 SP): 수비 +4/+5/+6 · 어깨 +5/+6 · `d_fld_dive` 다이빙 반경 확장(+10%) · `d_laser` 정밀 레이저 송구 해금 · `d_kneel` 앉아서 송구 해금 · `d_fld_ready` 수비 준비 자세(포구 반경 +6%) · 👑 `d_fld_gold` 철벽 레이저(포구 반경·송구 속도/정확 +10%).
- 무결성: 중복 0 · 누락 선행 0 · 사이클 0 · 그리드 이탈 0 · 골든 8 · 최종 보스 1 · 구종 노드 6 · 특수기 2 · 스텟 노드 32(증분 +3~+8) · 패시브 44 · 소수 표기 0.

### ⑤ 패시브 엔진 훅 — `ui/career-core.js` 함수 + `engine/gameplay-sim.js` · `engine/rtts-defense.js` 호출부 (전부 `careerSkillOn()` 가드)
- 투수: `careerSkillHeatMul`(하이 라이저 ×0.94 · 헤비 볼 ×0.96) · `careerSkillAiQAdd`(하이 라이저 −0.08 · 원투 펀치 −0.04 · 라이징 포심 −0.04 · 투심 시너지 −0.06) · `careerSkillBrkMul`(슬라이더 각도 강화 ×1.10 · 체인지업 낙차 강화 ×1.10) · `careerSkillChaseMul(key)`(구위 압박 — 포심·투심 ×1.06) · `careerSkillGaugeMul`(보더라인 ×1.08) · `careerSkillGaugeCtxMul`(초구 스트라이크 0-0 ×1.08 · 2S 결정구 ×1.08 · 승부처 집중 득점권 ×1.10 · `startGauge`) · `careerSkillRispScatterMul`(위기 탈출 ×0.85) · `careerSkillScatterMul`(핀포인트 ×0.85) · `careerSkillCtxScatterMul`(주자 억제 ×0.90 · 강심장 ×0.90 · `releaseUserPitch sc`) · `careerSkillStamCostMul`(피로 감소 ×0.88 · 체력 소모) · `careerSkillClutchVeloAdd`(승부처 구속 +2 · 강심장 +3 · kmh 가산 후 상한 clamp) · `careerSkillPerfectPlusMul`(PERFECT+ 확장 ×1.20 · 핀포인트 ×1.30 = ×1.56).
- 야수: `careerSkillOppoOn` · `careerSkillPullOn`(당겨친 방향 spray ≤ −6° q +0.08 등가) · `careerSkillClutchOn` · `careerSkillLaunchAdd`(+3°) · `careerSkillExitMul`(×1.03) · `careerSkillGroundExitMul`(땅볼 launch < 10° ×1.04) · `careerSkillFirstPitchWinMul`(0-0 ×1.08 · `swingWindows`) · `careerSkillFullCountMul`(3-2 ×1.10 · 2S ×1.06) · `careerSkillContactEdgeMul` · `careerSkillBadBallMul`(보더라인 허용 폭 ×1.08) · `careerSkillRunSpdMul`(×1.05 · ×1.04 · ×1.12 = ×1.223 · RTTS 이동 `rtts-defense.js` 2곳 + `gameplay-sim.js` `_spdMul`) · `careerSkillDiveMul`(다이빙 반경 ×1.10) · `careerSkillReachMul`(철벽 레이저 ×1.10 · 수비 준비 자세 ×1.06 = ×1.166) · `careerSkillThrowSpeedMul` · `careerSkillThrowAccMul`.
- '바로 한 판'(careerOn=false) · 미보유 노드에서 모든 헬퍼 중립(1/0/false) → 0-diff.

### ⑥ UI — `ui/career-hub.js` · `assets/styles.css`
- 서브 탭 4개: `.hb-tsubs { grid-template-columns: repeat(4, minmax(0,1fr)) }` · 560px 이하에서 아이콘 숨김·9.5px 축소(390px 4탭 잘림 0).
- 5열 × 3행 마인드맵: `.hb-tboard { grid-template-columns: repeat(5, minmax(0,1fr)); min-width: 580px }` + `.hb-tboard-scroll { overflow-x: auto }`(390px 가로 스크롤 580/346 · 1024px 넘침 0) · 행 수는 `careerTreeBoardRows(board)` 로 인라인 `grid-template-rows` · SVG `viewBox 0 0 500 ${rows*100}` · 연결선 5열 좌표 `(col−0.5)×100`.
- `👑 스위퍼` 노드: ``.hb-tnode.boss`` — **시안-골드 더블 글로우**(`#22d3ee` 테두리 + 골드 inset + 시안/골드 글로우) · 아이콘 `⤻` + 👑 왕관 · 상세 바 '👑 최종 보스' 태그 · 노드 상태 라벨('해금 가능 N SP' · '해금됨' · '잠김').
- SP 안내 문구 '경기 종료 +1 · 5경기마다 보너스 +1 · 시즌 결산 S+5/A+4/B+3/C+2/D+1 · 승급 +4' · 초기화 안내 '포심 유지' · `.pitch-grid` 를 flex 1:1 로 변경해 390px에서도 7구종 버튼이 한 줄.

### ⑦ 검증·실측 (`tmp/task89/` · pageerrors 0 · consoleErrors 0)
- `probe89_tree.py` → `probe89.json`: 트리 무결성 · 새 투수 커리어(`arsenal ["four"]` · `sp 6` · 1·1·1·1·2·2·4 SP 순차 해금 · 스위퍼 잠김→available→4 SP 해금 → `arsenal [four,two,slider,curve,change,sweeper]` · 보드 초기화 12 SP 환불 · 포크 경로) · 전체 초기화(P 73 SP / DEF 74 SP 100% 환불 · 스텟·OVR 원복 · `["four"]` 유지) · 옛 세이브 5종 · SP 경제 · 패시브 헬퍼 30종 · 스위퍼 물리/AI · 게이지·산포·체력·구속·무브먼트·타이밍 창·보더라인·타구(밀어치기·당겨치기·발사각·속도·땅볼) · 실제 커리어 경기 7구종 도크 선택.
- `shots89.py` → `shots/shots89.json` · `shots/tree89_p_break_1024.png` · `tree89_p_vel_1024.png` · `tree89_d_spd_1024.png` · `tree89_p_break_390.png` · `dock89.py` → `dock89_p_1024.png` · `dock89_p_390.png`: 겹침 0 · 보드 이탈 0 · 잘림 0 · 서브 탭 잘림 0 · 7버튼 겹침 0.
- `nodiff89.py`: before(v0.85 백업) = after(v0.86) — `pitch_take` 620 · `bat_mode` 520 · `rtts_ss_ground` 320 · `rtts_cf_fly` 800프레임 상태·카메라 완전 동일. `verify17_fly.py` 8시나리오 0 FAIL.
- `verify89.py`: esprima 0(27파일 + 인라인 2블록) · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 8개 · 패치노트 v0.86 · index v0.86 · ARCHITECTURE 77장.

## 78. 90차(v0.87) — 시즌 어워드 & 트로피 진열장 (고교 · KBO · MLB 현실 수상 + 보너스 SP + 허브 홈 진열장 + 커뮤니티 축하 글)

> 커밋: 90차(v0.87) · 태그 `v0.87-stable` · 이전 기준선 `v0.86-stable`(590c07e) · 백업 `/workspace/backups/baseball-3d_90th_stable`
> 사용자 요청: "시즌 끝났을때 잘하면 상 같은거 받게 해줘"
> 변경 파일 6개: `ui/career-core.js` · `ui/career-hub.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md` — `new THREE.` 0줄 · 게임 엔진 0줄 변경.

### ① 시즌 어워드 판정 — `ui/career-core.js`

- `CAREER_AWARDS` **21종** — `{ order, name, short, icon, league, bonusSp, mvp?, title? }`. `CAREER_AWARD_SP_MVP = 3` · `CAREER_AWARD_SP = 2`.
- `evaluateSeasonAwards(c, seasonRec, pos, ctx)` → 그 시즌 수상 목록 `[{ id, name, icon, short, league, bonusSp, statText }]`. `ctx` 없으면 `careerScoreSeason(league, pos, s)` 로 등급·점수를 직접 계산.
- **리그 스케일**: 고교 3경기 · KBO 144경기(시뮬 132 + 직접 12) · MLB 5경기. 투수는 `careerScoreSeason` 채점 상한이 85점(피안타 항목 0점)이라 **A등급 84점 이상도 MVP급**으로 인정(고교 84 · KBO 84 · MLB 84, 야수는 고교 86 · KBO S만 · MLB 90).
- **고교야구**: 🏆 고교 최우수선수상(MVP) `S || (A && 86+(P 84+))` · ⚾ 고교 우수투수상 `outs>=9 && (era<=2.20 || k>=8)` · 🏏 고교 타격상 `ab>=8 && avg>=.380` · 💥 고교 홈런상 `hr>=2` · 🛡️ 고교 수비상 `poA>=5 && fp>=.980 && err<=1`.
- **KBO**: 👑 KBO 정규시즌 MVP `S || (P && A && score>=84)` · ⭐ KBO 신인왕 `kboNo===1 && grade>=B && (P ? outs>=60||gp>=10 : gp>=40||ab>=100)` · 🥇 KBO 골든글러브 `grade>=A || (P: outs>=120&&era<=2.60 또는 outs>=12&&era<=2.00&&sv+hld>=6 | DEF: poA>=350&&fp>=.990&&err<=6)`.
- **KBO 타이틀홀더**: 🏅 다승왕 `SP && wins>=13 && era<=3.50` · 🎯 평균자책점 1위 `SP && outs>=120 && era<=2.60` · ⚡ 탈삼진왕 `SP && k>=130` · 🔒 세이브왕 `CP && sv>=6 && era<=4.00` · 📌 홀드왕 `RP && hld>=6 && era<=4.00` · 🏏 타격왕 `ab>=400 && avg>=.335` · 💥 홈런왕 `hr>=20` · 💯 타점왕 `rbi>=85`.
- **MLB**: 👑 MLB MVP `S || (A && 90+(P 84+))` · ⭐ Rookie of the Year `mlbNo===1 && grade>=B` · 🔥 Cy Young `SP: A+ || outs>=27&&era<=2.50&&k>=14 | RP·CP: outs>=9&&era<=1.00&&(sv>=4||hld>=4)` · 🥇 Gold Glove `A+ || (DEF: poA>=6&&fp>=.990&&err<=1 | P: outs>=27&&era<=2.80 또는 불펜 9아웃+·1.50·3+))` · 💥 Silver Slugger `A+ || (ab>=12&&avg>=.350) || hr>=3`.
- **현실 컷오프 실측 (`probe90.json`)**: 평범한 시즌 0관왕(고교 .182 F · KBO .256 E · KBO 투수 3.48 C · MLB .222 F) / A·S 시즌 2~4관왕 — 고교 S 99 → MVP+타격상+홈런상+수비상 4관왕(+9 SP) · 고교 S 98 → 3관왕(+7) · 고교 투수 S 94 → MVP+우수투수상 2관왕(+5) · KBO S 93 → MVP+골든글러브+타격왕+홈런왕 4관왕(+9) · KBO A 87 → 골든글러브+타격왕+타점왕 3관왕(+6) · KBO 선발(ERA 2.30·13승·132K) → 골든글러브+다승왕+ERA 1위+탈삼진왕 4관왕(+8) · KBO 마무리(1.80·7세이브) → 골든글러브+세이브왕 2관왕 · KBO 계투(1.50·7홀드) → 골든글러브+홀드왕 2관왕 · KBO 신인왕(B 76) → 신인왕+타점왕 / 같은 성적 2년차 → 타점왕만 · MLB 신인 S 97 → MVP+ROY+Gold Glove+Silver Slugger 4관왕(+9) · MLB 신인 선발 A 89 → MVP+ROY+Cy Young+Gold Glove 4관왕(+9) · MLB 선발 S 99 → MVP+Cy Young+Gold Glove 3관왕(+7).

### ② 수상 보상 · 통산 기록 — `ui/career-core.js`

- `careerGrantSeasonAwards(c, seasonRec, pos, ctx)` — `c.awards` 통산 배열 `[{ id, name, icon, league, year, club, bonusSp, statText }]`(최대 120) · **중복 0(같은 `year|league|id`)** · 수상마다 `careerSpEarn(c, bonusSp, "award:<id>")` 즉시 지급.
- `careerCompleteSeasonBlock` 에서 `out.awards` · `out.awardSp` 산출(등급 보너스 SP 다음, 리그 분기 이전 — `c.year`/`c.club`/`kboSeasons` 가 결산 시점 값). `newCareer` 에 `awards: []` 추가.
- `careerSanitize`: `c.awards` 없는 옛 세이브는 `[]` 초기화(다른 필드 무손실) · 유효 id만 유지 · 깨진 항목 필터 · `statText` 90자 제한.
- 실측: sp 10 → 19(+9) · 같은 시즌 재호출 0 · 다른 연차 같은 상 정상 지급 · 저장 후 새로고침 `awards` 유지 · 옛 세이브(awards 필드 없음) → `awards []` 이고 awards 제외 필드 100% 동일.

### ③ 시즌 결산 황금 트로피 배너 — `#cr-awards` (`ui/career-core.js` · `index.html` · `assets/styles.css`)

- `index.html`: `#cr-eval` 안 `#cr-growth` 아래 `<div class="cr-awards hidden" id="cr-awards"></div>`.
- `showCareerResult()`: 시즌 결산에서 `o.awards` 가 있으면 헤드 ‘🏆 시즌 어워드 수상!’ + `+N SP` 골드 배지 + 항목별 `트로피 아이콘 · 상 이름 · 한 줄 기록 · +N SP` 배지(MVP `.mvp` 골든 테두리·글로우). `showPostseasonResultCard` 는 배너 숨김 · 판정 줄에 ‘🏆 시즌 어워드 보너스 스킬 포인트 +N’ 추가.
- CSS: `.cr-awards` 황금 그라데이션·글로우 · `.cr-aw-item`(MVP 강조) · `.cr-aw-total` 골드 캡슐 · `@media (min-width:900px)` 데스크톱 확대 · `max-height:680px` 컴팩트 · `max-height:480px` 초소형.
- 통합 실측: KBO SS S 93점 결산 → 4관왕 · awardSp 9 · sp 10→24(등급 +5 + 어워드 +9) · 고교 S 98 → 3관왕 · awardSp 7 · sp 10→22 · 홈런왕만 있는 C 67 → 1관왕 awardSp 2 · 평범한 E 43 → 0관왕 awardSp 0. 배너 실측 `+9 SP` / `+3 SP`×1 + `+2 SP`×3 · 4항목.

### ④ 허브 홈 🏆 트로피 진열장 — `#hub-trophy-case` (`ui/career-hub.js` · `assets/styles.css`)

- `careerTrophyCaseHtml(c)` — ‘통산 N관왕 · 우승 반지 M개’ · **종류별 배지**(`CAREER_AWARDS.order` 정렬 · 아이콘 + `short` + ×개수 · MVP `.mvp` 골든 강조 · 타이틀 `.title` · 💍 우승 반지 `.ring`) · 최근 수상 한 줄(`최근 수상 👑 6년차 KBO 정규시즌 MVP · S등급 93점 · KBO 3년차 +3 SP`) · 수상 0이면 빈 상태 안내.
- `careerHubHomeHtml` 카드 순서: 다음 경기 → 내 스텟 / 팀 현황 → **트로피 진열장** → 내 선수 폼. `#hub-pane-home` 데스크톱(`min-width:900px · min-height:481px`) `:has(.hb-trophy)` 행 템플릿 `auto minmax(0,1fr) auto auto` 추가 · `max-height:480px` 에서는 스크롤 허용.

### ⑤ 커뮤니티 축하 글 — `careerCommAwardPosts(c, awards)` (`ui/career-core.js`)

- 주요 수상(MVP 2개 · 신인왕 2개 · 골든글러브/Cy Young/Silver Slugger 1개 · 타이틀 1개 · 결산당 최대 2개)을 `careerCommAdd` 로 추가 · `careerCommFlag("aw:…")` 중복 0 · **직접 욕설 0**(야구 반응만).
- 실측: KBO S 결산 새 글 5건 중 어워드 글 2건(‘🏆 [속보] 테스터, KBO 정규시즌 MVP 수상!!’ · ‘🏆 테스터 MVP 확정 — 6년차 S등급 93점 ㄷㄷ’) · 홈런왕만 있는 결산 1건(‘💥 테스터 KBO 홈런왕 확정 — 20홈런 · 70타점’) · 금칙어 스캔 0.

### ⑥ 검증 · 캡처 (`tmp/task90/` · pageerrors 0 · consoleErrors 0)

- `probe90_awards.py` → `probe90.json`: 판정 23케이스 · 보상/중복/저장·새로고침/옛 세이브 마이그레이션 · `careerSettleSeason` 통합 5케이스(KBO S·고교 S·타이틀만·평범 0·MLB) · 배너 DOM · 트로피 진열장(빈 상태 포함).
- `shots90.py` → `shots/shots90.json` · `awards_settle_1024.png` · `awards_hub_1024.png` · `awards_settle_390.png`: 배너 4항목 `+9 SP` · 잘림 0 · 겹침 0 · 가로 넘침 0 · 트로피 진열장 배지 9종(반지 포함) 한 화면.
- `uiflow90.py` → `uiflow90.json`: 시작 화면에서 SS 입단 → 빈 진열장(0관왕) → 3경기째 `careerApplyGame` 결산 S 98점 → MVP+타격상+수비상 3관왕 `+7 SP` 배너 · sp 6→19(경기 +1 · 등급 +5 · 어워드 +7) → 새로고침 후 배지 3개 유지 · 커뮤니티 축하 글 3건.
- `nodiff90.py`: before(v0.86) = after(v0.87) — `pitch_take` 620 · `bat_mode` 520 · `rtts_ss_ground` 320 · `rtts_cf_fly` 800프레임 상태·카메라 완전 동일(SAME×4). `verify17_fly.py` 8시나리오 0 FAIL.
- `verify90.py`: esprima 0(전 .js + 인라인 2블록) · `scope_check` 0 · pageerrors/consoleErrors 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 6개 · 패치노트 v0.87 · index v0.87 · ARCHITECTURE 78장.

## 79. 91차(v0.88) — 🇰🇷 국제대회 4종 (아시안게임 · 프리미어12 · WBC · 올림픽 + 실제 국가대표 전력/스타 로스터 + 메달 병역 특례 + 국제 트로피/SP 보상)

> 사용자 요청: “이제 슬슬 아시안 게임 같은것들 추가해줘” · “올림픽에 야구 있나?” → “ㅇㅇ” · “그 다른 나라들 WBC랑 아시안 게임 나오는 나라들 선수들 뭐 얼마나 센지 누가 센지 다 서칭하고 있어”
> 커리어 허브의 독립 토너먼트 체험 모드 — `engine/` **0줄 변경** · ‘바로 한 판’·엔진 플레이 0-diff · 변경 파일 7개(`data/intl-teams.js` 신규 · `ui/career-core.js` · `ui/career-hub.js` · `assets/styles.css` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`).

### ① 경량 데이터 모듈 — `data/intl-teams.js` (6.5 KB · 조사 114 KB → 핵심만 추출)

- 원천: `tmp/intl-research/intl-rosters.json`(25개국 · 5개 대회 · 출처 42건 조사). 저장소에는 게임이 쓰는 핵심만 담은 `INTL_TEAMS` 17개국만 넣는다(114 KB 통째 복사 없음 · `tmp/task91/gen_intl_teams.py` 로 재생성 가능).
- `INTL_TEAMS[국가코드] = { name, short, flag(국기 이모지), ovr:{ wbc, ag, p12, olympics }, tier:{…}, stars:{ wbc|ag|p12: { p:[대표 투수 최대 2], b:[대표 야수 최대 3] } } }`
- 2028 LA 올림픽은 MLB 참가 성사 가정 전력 → 별도 로스터 대신 `careerIntlStars(code, "olympics")` 가 WBC 2026 스타로 fallback.
- 데이터 예: WBC 일본 91(야마모토·다카하시 / 오타니·무라카미·스즈키) vs 아시안게임 일본 **75**(실업야구 — 히구치 신·곤도 가즈키 / 아이자와 료스케·구마다 도요·사토 유키) · WBC 미국 92(폴 스킨스·타릭 스쿠발 / 에런 저지·보비 위트 주니어·브라이스 하퍼) · 도미니카 90(산디 알칸타라·크리스토퍼 산체스 / 후안 소토·타티스·게레로) · 대만 P12 80(린위민·천관위 / 천제시엔·천천웨이·장전위) · 올림픽 미국 93 · 한국 82.
- 로드 순서: `data/signature-forms.js` 뒤 · `ui/career-core.js` 앞 (`index.html`).

### ② 대회 4종 캘린더 · 발탁 규칙 — `CAREER_INTL_EVENTS` (`ui/career-core.js`)

- 2026년 = 커리어 1년차 기준 4년 주기: **🥇 아시안게임** 2026·2030… (`cutOvr 60` · 한국 78 vs 일본 75 · 대만 74 · 중국 67 · 필리핀 61 · 팔레스타인 57 · 홍콩 55 · 태국 53) · **🏆 WBSC 프리미어12** 2027·2031… (`cutOvr 66` · 일본 87 · 대만 80 · 미국 79 · 베네수엘라 79 · 한국 78 · 멕시코 77 · 도미니카 74 · 호주 74) · **🌍 WBC** 2026·2030… (`cutOvr 70` · 미국 92 · 일본 91 · 도미니카 90 · 베네수엘라 89 · 푸에르토리코 85 · 이탈리아 84 · 캐나다 83 · 한국 81 — 8강 대진은 2026 실제 8강 8개국) · **🏅 올림픽** 2028·2032… (`cutOvr 72` · 6개국 정예: 미국 93 · 일본 92 · 도미니카 91 · 베네수엘라 90 · 한국 82 · 대만 80).
- 발탁 (`careerIntlEligible(c, evId)`): KBO/MLB 소속(고교생 제외) · 복무 중(상무·현역) 제외 · 개최 해에만 · 같은 해 같은 대회 1회(`c.intlDone["연도|대회"]`) · **OVR ≥ cutOvr 또는 직전 시즌 B등급 이상**.
- 기존 30차 시즌 결산의 확률형 ‘🏅 아시안게임 도전’ 버튼은 제거하고 `hbm-intl-note`(“허브 홈 🇰🇷 국가대표 발탁에서 도전”)로 통합(`careerMilAct("ag")` 함수는 호환용으로 유지).
- 타임라인 실측: 2026 WBC·AG / 2027 P12 / 2028 올림픽 / 2030 WBC·AG / 2031 P12 / 2032 올림픽 — 고교 1~3년차(2026~2028)는 전 대회 발탁 제외, KBO 2년차 2030년이 첫 무대.

### ③ 토너먼트 진행 — `careerIntlBuildRun` · `careerIntlPlayRound` · `careerIntlSimMatch`

- **3라운드 토너먼트**: 8강(예선 빅매치) → 준결승(4강) → 결승(또는 4강 패배 시 3위·동메달 결정전). 8개국 대회는 8강 대진을 매 대회 추첨(한국 고정 · 나머지 셔플), 6개국 올림픽은 1·2번 시드 4강 직행(4위 vs 5위 한국 → 1위 vs 승자 → 결승). 한국 밖의 경기는 팀 OVR 승률 모델로 run 생성 시점에 시뮬.
- **승률 모델**: `p = 1 / (1 + 10^(-Δ/16))` · `Δ = (한국 팀 OVR + careerIntlUserBoost(c)) − 상대 팀 OVR` · `careerIntlWinProb(myOvr, oppOvr)`.
  - `careerIntlUserBoost(c)`: 내 선수 OVR·직전 시즌 성적 기여도 — `round((OVR − 60) × 0.35)` (60→0 · 72→4 · 80→7 · 90→11 · 99→14) + 직전 시즌 S +2 / A +1 · 최대 +15.
  - 실측: p(90 vs 75)=0.896 · p(84 vs 75)=0.785 · p(93 vs 90)=0.606 · p(87 vs 92)=0.327. 400회 몬테카를로: OVR 87 S 야수 AG 우승 83% · WBC 우승 25% · 올림픽 우승 19%(메달 54%) · OVR 69 B 야수 WBC 우승 5%.
- **이닝별 문자 중계**: 9회 스코어보드 분배 → “▲N회초 — 🇰🇷 한국 n점 · 점수 · {히터} 적시타/홈런”, “▼N회말 — 상대 …, ★ 내 선수: 4타수 2안타 · 1홈런 2타점(또는 6이닝 1실점 9탈삼진 — 승리 투수), 🏁 최종 — 대한민국 x : y 상대 — 승리!”. `[⚾ 경기 시뮬 진행 ▶]` 버튼은 `#intl-sim-btn` → `careerIntlPlay()`.
- 모달: `#intl-modal` (`ui/career-hub.js` `renderIntlModal`) — 단계 타임라인(✓/✗/▶) · 상대 국가 카드(국기·이름·OVR·티어·대표 스타 투수/야수) · 예상 승률(1~99% 표시) · 지난 경기 결과(이닝별 중계 + 내 선수 활약) · 최종 결과(보상 칩 + 확인).
- 허브 홈 골든 배너: `#hub-intl-card` (`careerIntlCardHtml`) — 진행 중이면 ‘🇰🇷 토너먼트 이어서 ▶’, 대회 시즌이면 ‘🎉 {대회} — 국가대표 발탁!’ + `[🇰🇷 국가대표 출전 ▶]`, 이미 마쳤으면 완료 행, 비시즌이면 ‘다음 국제대회 {대회}까지 D-N년’ + 4개 대회 연도 칩.

### ④ 보상 · 기록 · 병역 특례 · MLB 포스팅 가산점 — `careerIntlFinish` · `careerIntlPostingBonus`

- 보상표 (`CAREER_INTL_EVENTS[id].rewards`):
  - **아시안게임**: 금 🥇 **병역 면제 + 4 SP** · 은 +2 SP · 동 +1 SP · 4위 0 · 8강 탈락 0.
  - **올림픽**: 금 +6 SP · 은 +4 SP · 동 **+3 SP** — **동메달 이상 모두 병역 면제** · 4위 0.
  - **WBC**: 우승 +6 SP · 준우승 +4 SP · 4강(3·4위) +3 SP + **MLB 포스팅 가산점 +10 / +6 / +3**(합계 최대 +10).
  - **프리미어12**: 우승 +4 SP · 준우승 +2 SP · 3위 +1 SP.
- 병역 면제: `military.status === "none"` 이면 `"exempt"` 즉시 전환(‘병역 면제’·‘{대회} {메달}’ 배지 · `careerMilLog` 기록) · 이미 군필·면제면 유지.
- `c.intlMedals = [{ ev, year, place, label, icon, badge, trophy, sp, posting, exempt, exemptNow, myOvr, opp }]`(최대 40) · `c.intlDone["연도|대회"] = place` · `c.intlRun` (진행 중 토너먼트 · 해가 바뀌면 만료).
- MLB 포스팅: `careerCompleteSeasonBlock` KBO 분기에서 `okOvr = (ovrAfter + ringBonus + intlBonus) >= 82` · `out.intlBonus` · `careerReqs` OVR 요구 행에 합산 표시(`실력(OVR) +🏆반지 77+10 ≥ 82`) · 미달 사유에 `+ 🌍국제 N`. 실측: OVR 77 + WBC 우승 +10 → `okOvr true`(가산점 없으면 `OVR 82+ 미달 (OVR 77)`), OVR 77 + 준우승 +6 → 통과, OVR 77 + 4강 +3 → 미달(80 < 82), 우승 3회 합계 상한 10.
- 커뮤니티 속보·팬 반응(`careerCommIntlPosts`): 병역 면제 속보 · 우승/준우승/4강/탈락 1건 + 한일전 승리 야갤 개념글 · `careerCommFlag("intl:…")` 중복 0 · **직접 욕설 0**.
- 트로피 진열장(`careerTrophyCaseHtml`) 통합: 제목 ‘통산 N관왕 · 우승 반지 M개 · **국제대회 메달 K개**’ + `.tcp-badge.intl`(🥇 아시안게임 금 ×1 · 🌍 WBC 우승 ×1 · 🥈 프리미어12 준우승 ×1 · 🥉 올림픽 동 ×1). 90차 시즌 어워드·우승 반지 배지 순서·문구는 국제대회 기록이 없으면 그대로.

### ⑤ 마이그레이션 · 검증 (`tmp/task91/` · pageerrors 0 · consoleErrors 0)

- `newCareer`: `intlMedals: [], intlDone: {}, intlRun: null` · `careerSanitize`: 옛 세이브는 `[] / {} / null` 초기화(다른 필드 무손실 · 멱등) · 깨진 항목 필터 · `intlDone` 키 검증.
- 실측(`probe91_intl.py` → `probe91.json`): AG 금메달 force 3승 → `military.status === "exempt"` · sp 10→14(+4) · `intlMedals` 기록 · 같은 해 재도전 차단 · 올림픽 은/동메달 +4/+3 SP + 면제 · 올림픽 4위 0(면제 없음) · WBC 우승/준우승/4강 +6/+4/+3 SP + 포스팅 10/6/3 · P12 우승/준우승 +4/+2 · 투수 라인(7이닝 1실점 7K 승리 투수) · 고교·복무 중·컷오프 미달 차단 · 옛 세이브 마이그레이션 · 트로피 진열장 통합 · 허브 배너(발탁/완료/대기/고교) · 모달 실제 버튼 클릭 완주.
- `shots91.py` → `shots/shots91.json`: `intl_card_1024.png`(허브 홈 발탁 배너 — 잘림 0 · 겹침 0) · `intl_modal_wbc_1024.png`(WBC 8강 vs 일본 — 오타니·야마모토 등 5명 스타 카드) · `intl_medal_hub_1024.png`(트로피 진열장 국제대회 메달 4개 통합) · `intl_modal_390.png`(모바일 세로 — 예선 승리 결과 + 준결승 상대 카드). 가로 넘침 0 · pageerrors 0.
- `flow91.py` → `flow91.json`: 시작 화면 SS 입단 → KBO 5년차(2030) 저장 → 새로고침 → 허브 배너 `[국가대표 출전 ▶]` 클릭 → 모달 `[경기 시뮬 진행]` 3클릭 → AG 금메달(면제 · sp 12→16) → 닫기 → 새로고침 후 `intlDone["2030|ag"]="champion"` · 메달 🥇 아시안게임 금 · WBC 발탁 배너 유지.
- **0-diff**: `engine/` 0줄 변경 · `nodiff91` = `tmp/task90/nodiff90_after.json`(v0.87) 대비 4시나리오(pitch_take 620 · bat_mode 520 · rtts_ss_ground 320 · rtts_cf_fly 800) 완전 SAME · `verify17_fly.py` 8시나리오 0 FAIL.
- `verify91.py`: esprima 0(전 .js 28개 + index 인라인 2블록) · `scope_check` 0 · 실명 0건 · `new THREE.` 0줄 · 변경 파일 7개 · 패치노트 v0.88 · index v0.88 · ARCHITECTURE 79장.
- 릴리스: 백업 `/workspace/backups/baseball-3d_91st_stable` · 커밋 + 태그 **`v0.88-stable`** · origin 푸시 · 미러 `kbo3d/kbo3d.github.io` 배포 · 라이브 3곳 HTTP 200 · v0.88 · SHA-256 일치. 되돌리기는 `v0.87-stable`(ab6223c) 또는 백업 폴더.

## 80. 92차(v0.89) — 전신 움직임 집중 개편 (투수 엉덩이↔상체 연동 · 골반→상체→어깨 키네틱 체인 · 동작 크로스페이드 · 관성 기울기 · 대기 생동감) + 투수 시점 뜬공 카메라 앙각 상한

> 사용자 요청: “투수 시점에서 던지는거 볼때 엉덩이가 따로 놀아 던지는 폼 수정해줘” · “투수 시점에서 뜬 공에 화면 너무 많이 올라가” · “애들 움직임에 ai 추가하고 싶은데 더 자연스럽게 움직이라고” · “그 몸의 움직임을 자연스럽게 해줘” · “몸의 움직임에 집중해”
> `engine/poses-anim.js` · `engine/scene-sync.js` · `engine/objects-camera.js` 최소 diff · 60fps 초경량 유지(추가 비용 poseFielder +2.4 µs/call = 0.0024ms) · 변경 파일 6개(`engine/poses-anim.js` · `engine/scene-sync.js` · `engine/objects-camera.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`) · 백업 `/workspace/backups/baseball-3d_92nd_stable` · 태그 `v0.89-stable`.

### ① 투수 엉덩이↔상체 연동 — `poseTorso` · `posePitcher` (`engine/poses-anim.js`)

- **원인**: `poseTorso(rig, hipX, hipY, hipZ, torsoYaw, lean, roll, hipsYaw)` 에서 `hipMesh`(골반)·`beltGroup`(벨트)은 `hipsYaw`, `torsoGroup`(가슴)은 `torsoYaw` 로 **따로 회전**했다. 77차 투수 전신 후면(pitch 카메라)에서 골반이 먼저 열리고 가슴이 뒤에 남는 구간(a 0.50~0.76)에 **분리각이 최대 1.2509 rad(71.7°)**까지 벌어져, 딱딱한 골반 블록·벨트가 저지 밖으로 돌아 나와 허리에서 몸이 두 동강 나 보였다.
- **수정 1 — 소프트 상한 `pitchSepSoft(d)`**: `const PITCH_SEP_KNEE = 0.30, PITCH_SEP_MAX = 0.42, PITCH_BELT_BLEND = 0.35;`
  - `|d| ≤ 0.30 rad` 이면 원래 값 그대로(미분 연속 · C1) → 초과분만 `knee + span·(1 − exp(−(x−knee)/span))` 로 지수 포화해 **0.42 rad(24.1°)에 점근**한다.
  - `posePitcher`: `torsoYaw = hipsYaw + pitchSepSoft(torsoYaw − hipsYaw)` — 골반이 먼저 열리고 상체가 따라오는 키네틱 체인(hip leads, chest follows)은 유지하면서 분리각만 해부학적 범위로 묶는다.
  - `pitcherReleaseHand(form)` 도 같은 `pitchSepSoft` 를 적용해 미리보기·실제 자세가 어긋나지 않는다.
- **수정 2 — 벨트 완충**: `poseTorso(..., hipsYaw, beltBlend)` 9번째 인자(기본 0 = 기존 그대로 0-diff). `hipMesh` 는 골반 yaw 그대로, `beltGroup.rotation.y = pelvisYaw + (torsoYaw − pelvisYaw)·beltBlend` — 투수는 `PITCH_BELT_BLEND = 0.35` 로 골반과 가슴 사이를 35%만 따라가 **허리 이음새가 찢어져 보이지 않는다**.
- **실측 (`tmp/task92/probe92_motion.py` → `motion_before.json` / `motion_after.json`)**:
  - `|torsoYaw − hipsYaw|` 최대 **1.2509 rad(71.7°) → 0.4200 rad(24.1°)**(−66%) · a 0.60/0.64/0.68/0.72/0.76 분리각 1.082/1.137/1.174/1.023/0.605 → **0.420/0.420/0.420/0.420/0.411**.
  - 벨트 블렌드 비율 오차 0.00000 · 60fps 프레임 간 벨트 yaw 점프 0.1971 → 0.1968(이음새 불연속 0) · 상체 각속도 피크 18.28 → 16.61 rad/s · 분리각 각속도 피크 16.71 → 15.04 rad/s.
- **보호(0-diff)**: a = 0.80(릴리스)은 분리각 0.015 rad(소프트 knee 안) → torsoYaw −0.485 · hipsYaw −0.500 · **handR [0.13004, 1.7276, 0.75966] · releaseY 1.7276 이 v0.88 과 비트 동일**. `posePitcher` 는 a **0.474~0.777** 구간만 달라지고 0.778~0.85(릴리스·팔로우스루) 완전 동일 · `pitcherReleaseHand(null)` 동일 · `batterPoseAt` 222점 격자 0-diff · `poseFielder` 테스트훅 now:0 10자세 0-diff.

### ② 동작 전환 cross-fade — `engine/scene-sync.js`

- **수비수**: 61차 전환 fade 의 기본 지속시간을 0.12 → **0.16초** 로(`else tdur = 0.16;` · `receive_glove`·`dive` 0.10 · 송구 윈드업 상한 그대로). idle↔run·run↔ready_field·run↔wait_catch 등에서 `lean`·`roll`·`hipY/hipZ`·`torsoYaw/hipsYaw` 스냅이 줄어든다. 달리기 중에는 17차 규칙대로 `fadeLegs=false`(상체·팔만 블렌드 · 다리는 새 사이클).
- **주자 (신규 `syncRunners`)**: `rig._poseName` 이 바뀌면 `rig._localPose` 스냅샷을 떠서 **0.14초 smoothstep** cross-fade(`r._cfSnap/r._cfT/r._cfDur/r._cfTo`, `poseFielder` 의 `fadeFrom/fadeW` 로 전달). 대상은 **달리기 시작(idle→run) · 정지(run→idle/ready) · 기립(slide→idle)** — 슬라이딩 진입은 기존 `slideEntry`/`slideRun` 블렌드를 그대로 쓰므로 제외(이중 보간 0). 달리기 중 다리는 `fadeLegs: pose !== "run"` 로 즉시 사이클. 새 주자가 슬롯에 들어오면(`dressRig`) 스냅샷 초기화. **시각 전용** — 판정·물리 불변.

### ③ 관성 기울기 Momentum Lean — `poseFielder` (`engine/poses-anim.js`)

- `opts.dt` 를 넘기는 렌더 경로에서만 계산(테스트훅 `now` 고정 호출은 0-diff). `rig.root.position`·`rotation.y` 의 프레임 델타로 **로컬 전진 속도 vf · 횡 속도 vr · 요 레이트 yr** 를 구해
  - `af = (vf − vf_prev)/dt`(가속·감속) → 저역통과(0.14초) → `lean += clamp(momAf·0.0075, −0.080, +0.105)`
  - `ar = (vr − vr_prev)/dt + vf·yr`(횡가속 + 구심=턴) → `roll += clamp(−momAr·0.0035, ±0.055)`
  - 스프링 감쇠 `1 − exp(−dt·6.0)` 로 따라가고 힘이 사라지면 0 으로 복귀. 순간이동(프레임 이동속도 25 m/s 초과 — 배치 전환·리셋) 프레임은 관성을 0 으로 리셋한다. 적용 자세는 run·idle·ready·ready_field·wait_catch(정지 후에도 여운이 남아 상체가 살짝 젖혔다 돌아온다).
- 합성 실측(정지→0→9 m/s 가속 18프레임→정속→1.3 rad/s 턴→감속→정지): 가속 시 lean **0.34 → 0.43(+0.092 rad = 5.3°)** 앞으로 · 감속 시 0.086 → 0.043(−0.043 rad 젖힘) · 턴 구간 roll −0.025 → −0.049(안쪽 기울기) · 정지 후 약 0.4초에 걸쳐 원래 자세(0.09)로 복귀.

### ④ 대기 생동감 Idle Life — `poseFielder` idle·ready

- `idle`: 선수별 호흡 주기 `hr = 1.55 + seed·0.055` · 위상 `seed`, 느린 **무게 중심 이동** `ws = sin(T(0.51+seed·0.023) + seed·2.1)` → `hipZ = 0.014·ws` · `roll = 0.020·ws` · 양손 x/y 미세 흔들림 · **시야 훑기** `headYaw = 0.07·sin(T(0.37+seed·0.031)+seed·1.4)` · `headPitch` 미세 변화.
- `ready`: 호흡 주기 `1.85 + seed·0.06` · `lean = 0.30 + 0.005·sin(…)` · `hipZ = 0.02 + 0.010·sin(… 느린 주기)`.
- 실측(수비수 7명 · seed = i·1.7): idle 진폭 roll 0 → 0.012~0.035 rad · hipZ 0 → 0.008~0.024 m · headYaw 0 → 0.025~0.111 rad · 선수 0↔3 상관 hip 0.594 · roll 0.872 · head −0.26 (같은 박자 아님). T=0·seed=0 에서 모든 항 0 → 레퍼런스 0-diff.

### ⑤ 투수 시점 뜬공 카메라 앙각 상한 — `computeCameraGoal` foul·track (`engine/objects-camera.js`)

- **원인**: `foul`·`track` 분기의 auto-frame 이 `b.y` 를 그대로 프레이밍해, 높은 팝플라이(정점 32.6m)에서 `midA` 가 6.8°까지 치솟고 fov 가 53°까지 벌어지며 **화면 대부분이 하늘**이 되고 그라운드·내야수·추격수가 화면 아래로 사라졌다.
- **수정**: `const PITCH_FLY_FRAME_Y = 16.0, PITCH_FLY_MIDA = 0.22, PITCH_FLY_FOV_MAX = 50; const pitcherPov = (S.mode === "pitch") || (typeof isRttsP === "function" && isRttsP()); const frameY = pitcherPov ? Math.min(b.y, 16.0) : b.y;`
  - `camGoal.py` 상승분·`topA` 를 `frameY` 기준으로 → `midA` 는 사실상 수평(`Math.min(midA, 0.22)`).
  - `fov` 는 실제 공 높이 각까지 담되 `midA + 0.46` 을 넘기지 않고 `[30, 50]` 으로 클램프(`pitcherPov` 만 · 그 외 모드는 기존 식 그대로 0-diff).
- **실게임 실측 (`tmp/task92/probe92_flycam.py` — `BB.startMode('pitch')` → `startBattedBall` → tick/syncEngine 60fps, `flycam_before.json` / `flycam_after.json`)**:

| 시나리오(정점) | 카메라 앙각 최대 | 평균 | fov 최대 | 공 화면 안 | 추격수 화면 안 | 지면(15m) 화면 안 |
|---|---|---|---|---|---|---|
| 높은 팝플라이 32.6m@38.4m | 6.81° → **0.38°** | 3.03° → −0.44° | 53.3° → 50° | 229 → 211 / 229 (정점 ±0.15초만 상단 가장자리) | 212/212 | 31 → **169** / 229 |
| 짧은 팝플라이 24.8m@25.2m | 4.90° → **0.63°** | 1.32° → −0.64° | 54.0° → 50° | 194 → 194 / 194 | 177/177 | 148 → **163** / 194 |
| 파울 팝플라이 25.1m@33.2m | 5.57° → **1.15°** | 1.84° → −0.34° | 54.0° → 50° | 198 → 198 / 198 | 191/191 | 70 → **130** / 198 |
| 외야 뜬공 17.7m@37.9m | 0.64° → 0.15° | −1.32° → −1.45° | 41.1° → 41.1° | 167/167 | 150/150 | 27/167 동일 |
| 땅볼(주자 1루) | −4.77° 동일 | 동일 | 30.0° 동일 | 149/149 | 132/132 | 149/149 동일 |
| 타자 모드 bat 2시나리오 | **0-diff** | — | — | — | — | — |

### ⑥ 저크 실측 · 성능 · 캡처 · 검증 (`tmp/task92/`)

- **전환 경계 저크** (`probe92_flycam.py`, 6개 투수 플레이 · 7야수+주자 로컬 포즈 60fps · 자세 이름이 바뀌는 프레임 ±5프레임의 가속도 크기 합): **lean 6,816 → 2,956(−56.6%) · roll 695 → 381(−45.2%) · hipY 1,797 → 933(−48.1%) · torsoYaw 4,063 → 2,522(−37.9%)**. 주자 idle→run 경계 lean 저크 **110,056 → 4,581(−95.8%)** · roll 10,934 → 870 · hipY 17,615 → 933 · run→idle 110,570 → 4,955 · roll 10,934 → 717 · hipY 17,615 → 933.
- **성능** (`probe92_motion.py` 3,000회 평균): `poseFielder('run', dt)` 5.9 → 6.0~8.3 µs/call(**최대 +2.4 µs = 0.0024ms ≪ 0.05ms**) · `poseFielder('idle', dt)` 4.5 → 4.1~5.1 µs · `posePitcher` 5.9 → 5.0~5.9 µs(측정 잡음 내) · `new THREE.`·`new T3.` 추가 **0줄**.
- **캡처** (`shots92.py` → `shots/`): `before92_pitcher_a056/a066/a074/a080.png` · `after92_pitcher_a056/a066/a074/a080.png` · `cmp92_pitcher_rear_mid.png`(BEFORE/AFTER 3단 비교 — BEFORE a=0.66 에서 상체가 골반보다 71.7° 앞서 등번호가 옆으로 돌아가고, AFTER 는 등번호가 골반과 한 몸으로 정면을 향한다) · `before92_pitcher_fly.png`(하늘·담장만) / `after92_pitcher_fly.png`(외야 잔디·내야 흙·수비수·전광판이 한 화면).
- **검증** (`verify92.py`): esprima 0(전 .js + index 인라인 2블록) · `scope_check` 0 · `verify17_fly.py` 8시나리오 **0 FAIL** · pageerrors 0 · consoleErrors 0 · 실명 0건 · 변경 파일 6개 · 패치노트 v0.89 · index v0.89 · ARCHITECTURE 80장(80장 = 이 장).
- **보호(91차 그대로)**: 국제대회 4종·국가대표 스타 로스터·병역 특례·포스팅 가산점·트로피 진열장 · 시즌 어워드 21종 · 스킬 트리 4보드 76노드 · 스위퍼 · 77차 투수 전신 프레이밍 · 79차 투구 임팩트 홀드 · 타격폼 시그니처 · 실명 0건.
- **릴리스**: 기존 `v0.88-stable`(1f570d4) 태그는 그대로 · `/workspace/backups/baseball-3d_92nd_stable` 백업 · 커밋 + 태그 **`v0.89-stable`** · origin 푸시 · 미러 `kbo3d/kbo3d.github.io` 배포 · 라이브 3곳 HTTP 200 · v0.89 · SHA-256 일치. 되돌리기는 `v0.88-stable`(1f570d4) 또는 위 백업 폴더.

## 81. 93차(v0.90) — 3D 선수 캐릭터 퀄리티 & KBO 10구단 · 🇰🇷 국가대표 실제 유니폼 (KBO 10구단 홈/원정 + 국가대표 = 22세트 절차적 고해상도 캔버스 텍스처 · 얼굴/모자/장비 디테일 · 60fps 유지)

> 사용자 요청: “그리고 그 캐릭터 퀄리티 좀 올려주고” · “유니폼 퀄리티도 올려줘” · “유니폼 사진 서칭해서 실제처럼”
> `engine/rigs.js` 중심 + `engine/objects-camera.js` · `engine/scene-sync.js` · `engine/career-sim.js` 최소 diff · 이미지 파일 0장(전부 Canvas 절차 텍스처, 키트당 1회 캐시) · 60fps 유지(빠른 한 판 calls 216 → 207 · KBO 커리어 경기 calls 165 → 158) · `batterPoseAt`·`posePitcher`·`releaseThrow` 0-diff · 변경 파일 7개(`engine/rigs.js` · `engine/objects-camera.js` · `engine/scene-sync.js` · `engine/career-sim.js` · `data/patch-notes.js` · `index.html` · `ARCHITECTURE.md`) · ARCHITECTURE 81장(81장 = 이 장).

### ① 유니폼 레퍼런스 → 키트 스펙 (`engine/rigs.js` · `KIT_UNIFORMS`)

- 조사 산출물 `/workspace/tmp/uniform-ref/kbo-uniforms.json`(KBO 10구단 홈/원정 + 2026 프로스펙스 국가대표, 실제 착용 사진·공식 상품 이미지로 검증한 HEX·패턴·워드마크·모자 배색)을 **게임 파일 밖 참고 데이터로만** 사용했다. 저장소에 복사한 이미지 0장.
- `KIT_UNIFORMS[키]`(`kbo-kia` · `kbo-samsung` · `kbo-lg` · `kbo-doosan` · `kbo-kt` · `kbo-ssg` · `kbo-lotte` · `kbo-hanwha` · `kbo-nc` · `kbo-kiwoom` · `kor`) = `{ home, away }`, 각 키트는 데이터만으로 정의:
  - 바탕 `base` · 패턴 `vblock`(KIA 빨간 V 컬러블록: 옆구리→밑단 그라데이션) · `pin`(LG 홈·한화 원정 핀스트라이프) · `side3`(두산 아디다스 삼선) · `sidePanel`(NC·국대 옆 패널+파이핑) · `shoulderPanel`(국대 홈 어깨 네이비 삼각형+빨간 파이핑+세살문 격자) · `backV`(KIA 등 V라인)
  - 워드마크 `wm { text, style: arch|script|block|gothic, fill, outline, outline2, shear, swoosh, star }` — TIGERS · Lions · TWINS · Bears · kt wiz(+빨간 별) · Landers(+스우시+별) · Giants · Eagles/EAGLES · Dinos · KIWOOM · Korea
  - `crest`(구단 이니셜·SAMSUNG·태극기 `flag`) · `frontNum`(KIA·한화 가슴 좌하단 번호) · `trim { base, lines[] }`(목·소매 끝·허리 파이핑 밴드, 키움 버건디+핑크 2줄 등) · `btn/btn1`(단추·키움 첫 단추 버건디) · `pants { base, pin, side, side3 }` · `back { num, numOut, name, nameOut }` · `sock` · `belt` · `cap { crown, brim, logo, logoColor, logoStar }` · `sleeve`(LG 어깨줄 2개 · 롯데 왼소매 사선 · 국대 어깨 패널/흰 소매)
- 조회: `uniformSpecOf(team)` · `uniformKeyOf(team)` → `"kbo-kia|home"` · `teamDressKey(team)`(비키트 팀은 기존 `team.key` 그대로) · `uniformKitTeam(key, uni)`(검증·미리보기용 팀 오브젝트). 스펙 없는 팀(고교·MLB·심판·기본 LIONS/EAGLES)은 **기존 단색 경로 100% 보존**.
- 색 정합: `kitColor(hex) = new T3.Color(hex).convertSRGBToLinear()` — three r128 은 텍스처를 sRGB 로 디코드하지만 평면 `color` 는 선형 취급이라 같은 HEX 도 모자만 분홍빛으로 떴다. KBO 키트의 평면 머티리얼(모자·챙·양말·양말밴드·벨트·헬멧·소매·catchTrim)에 적용해 텍스처와 일치. 얼굴 텍스처는 반대로 `kitSrgbHex()` 로 기존 평면 피부(목·팔·코)와 같은 밝기가 되게 맞췄다.

### ② 절차적 고해상도 텍스처 (키트당 1회 캐시 · `KIT_TEX[kitKey]`)

| 텍스처 | 크기 | 페인터 | 내용 |
|---|---|---|---|
| 몸판 | 512×256 | `paintKitBody` | 니트 골·원단 노이즈 · 핀스트라이프 · V 블록 그라데이션 · 옆 패널/삼선 · 국대 어깨 패널+세살문 격자+빨간 파이핑 · 등 V라인 · 겨드랑이/밑단 음영 |
| 앞판 | 384×432 (투명) | `paintKitFront` | 플라켓+스티치 · 단추 5개 · 구단 워드마크(아치/필기체/블록/고딕+스우시·별) · 크레스트(태극기) · 전면 번호(KIA·한화) |
| 뒷판 | 256×320 (투명) | `paintKitBack` | 이름(외곽선) · 그라데이션+외곽선 등번호 · 어깨 엠블럼 배지 |
| 바지 | 256×256 | `paintKitPants` | 핀스트라이프 · 옆줄 · 삼선 |
| 트리밍 | 64×32 | `paintKitTrim` | 목·소매 끝·허리 파이핑 1~2줄 밴드 |
| 소매 | 128×128 | `paintKitSleeve` | LG 어깨줄 2줄 · 롯데 왼소매 사선 · 국대 어깨 패널+격자+파이핑 / 흰 소매+네이비 커프링 |
| 모자 엠블럼 | 128×128 (투명) | `paintKitCapLogo` | KIA·SL·LG·D·W(+빨간 별)·SSG·G·E·NC·K |
| 얼굴 | 512×256 × 5톤 | `paintFaceTexture` | 피부 그라데이션·볼 혈색·눈(흰자/홍채/동공/하이라이트/눈꺼풀)·입술 |
| 가죽/바닥창 | 128×128 | `paintLeatherTexture` · `paintSoleTexture` | 글러브 그레인+스티치 2줄 · 클리트 스터드 |

- 텍스처 유틸 `kitToTex(canvas)`(sRGB·anisotropy ≤8) · `kitFlipX(t)`(월드 미러 `worldGroup.scale.x=-1` 보정: 앞/뒤/엠블럼 텍스트) · `kitText`/`kitArcText`/`kitStar`/`kitSwoosh`/`kitFlag`. 페인터는 `hexColorOf`·`hexShade`·`mkCanvas`·`mulberry32`(core-scene) 재사용.
- 생성 비용 실측(`probe93_uni.py`): 키트당 **0.8~4.7ms(평균 1.42ms)** · 22세트 모두 **서로 다른 앞판 22종** · 지오메트리 추가는 `SHG.capPatch = CircleGeometry(0.026, 20)` **1개뿐** · `new THREE.`/`new T3.` 지오메트리 추가 0(`paint*` 는 CanvasTexture 만 생성, `new T3.` 는 머티리얼·텍스처뿐).
- `initSharedMats()` 가 `setupScene()` 마다 `KIT_TEX · KIT_MATS · FACE_TEX` 를 초기화하고 `LEATHER_TEX · SOLE_TEX` 를 만든다. `getFrontTex(team, num)`/`getBackTex(team, name, num)` 는 키트면 `kitKey`(전면 번호 팀은 `kitKey|번호`) 기준으로 캐시한다.

### ③ 홈/원정 키트 적용 — `career-sim.js` · `objects-camera.js` · `scene-sync.js`

- `careerTeamObject` KBO 분기에 `uni: isHome ? "home" : "away"` 를 싣고, `careerApplyTeamsForMatch` 가 **`careerMatchHomeAway(c)`(72차 실제 홈/원정 구장)** 를 읽어 홈 경기면 `TEAMS.home.uni="home"`(내 구단 홈 키트) · `TEAMS.away.uni="away"`, 원정 경기면 반대로 지정한다(점수판·물리는 그대로, 유니폼만 실제 홈/원정).
- `getTeamMatSet(team)` 캐시 키 = `uniformKeyOf(team) || team.key` — 키트 머티리얼 세트: `jerseyBody`(몸판 map) · `jersey`(소매·어깨 plain) · `sleeveL/sleeveR` · `trim` · `pants` · `sock` · `sockBand` · `cap` · `capBrim` · `capLogo` · `helmet` · `belt` · `catchTrim`.
- `dressRig` 은 `teamDressKey(team)` 로 팀·키트를 비교(같은 구단이라도 홈↔원정이 다르면 다시 갈아입음), 키트일 때 `capPatch/helmetLogo`(모자·헬멧 엠블럼) 표시 + `capLogo` 사각 박스 숨김. `scene-sync.js` 6곳의 `rig.teamKey` 비교를 `teamDressKey(...)` 로 교체. `matRoles` 에 `jerseyBody · sleeveL · sleeveR · sockBand · capBrim · belt` 역할 추가, `makeDressedRig` 는 `teamMatKey=""` 로 첫 `dressRig` 에서 키트·패치가 확실히 적용되게 했다.
- 실측(`probe93_flow.py` · KIA 5년차 18경기): **홈 9 · 원정 9 전부 `me.uni/opp.uni` 일치(mismatch 0)** · 실제 경기 시작 후 7야수 전원 `jerseyBody.map` · `capPatch` 표시 · 포수 키트 적용 · pageerrors 0.

### ④ 캐릭터 디테일 — 얼굴 · 모자/헬멧 · 장비 (`engine/rigs.js`)

- **얼굴**: 두상(`skull`)을 피부톤별 얼굴 텍스처 `skinFaceMat` 으로 — 이마 밝음→턱 어두움 그라데이션 · 볼 혈색 · 관자 음영 · 눈(아몬드 흰자·갈색 홍채 그라데이션·동공·하이라이트·윗눈꺼풀 그림자/라인·아랫눈꺼풀) · 입술(윗/아랫입술·입 선·입꼬리·하이라이트). 3D 눈썹 2개(`browL/browR`, `SHG.sphereLo`+`hairMat`, scale 0.021×0.0042×0.009 · ±0.030, 0.0325, 0.0835 · z회전 ∓0.11). 기존 `socketL/R`·`mouth`·`browRidge` 메시 4개 제거.
- **모자 이마 관통 수정**: 기존 돔(scale z 0.098 · center z −0.010) 앞면이 z=0.0871 로 이마(0.0883)보다 1.2mm 안쪽 → **이마 피부가 모자 앞면을 뚫고 나오던 결함**. 돔 `scale(0.094, 0.076, 0.106) · position(0, 0.050, −0.006)` 으로 이마 여유 **+10.8mm**(기존 −1.2mm), 뒤통수 여유 **6 → 10mm**. 머리카락 `hair.scale(0.090,0.082,0.078)·pos(0,0.034,−0.024)` 와 `hairBack.visible=false` 는 그대로.
- **엠블럼 패치**: `SHG.capPatch`(CircleGeometry r 0.026) + 키트 `capLogo` 텍스처 — 모자 `(0,0.070,0.0975) rot.x −0.38`, 헬멧 `(0,0.076,0.1017) rot.x −0.45 scale 0.88`(브림 위로 보이도록 위치 조정). 키트 팀만 표시, 레거시 팀은 기존 사각 트림 박스.
- **장비**: 글러브 `leatherMat/leatherDark` 에 그레인+스티치 map · 클리트 토캡 `toeMat #2b3342` 투톤 · 바닥창 `soleMat` + `SOLE_TEX`(스터드) · 발목 `sockBand`(양말 −30% 명도)로 양말↔클리트 경계 정리 · 벨트 `belt` 역할(키트 색).

### ⑤ 60fps · 성능 실측 (`probe93_uni.py` · `perf93_kbo.py` · `probe93_base_info.py`)

| 시나리오 | calls | triangles | textures | geometries | pools |
|---|---|---|---|---|---|
| 빠른 한 판(v0.89) | 216 | 137,282 | 37 | 158 | – |
| 빠른 한 판(v0.90) | **207 (−9)** | 135,610 (−1,672) | 44 (+7: 얼굴 5·가죽·바닥창 2) | 158 (0) | – |
| KBO 커리어 경기(v0.89) | 165 | 124,092 | 37 | 119 | 108 |
| KBO 커리어 경기(v0.90) | **158 (−7)** | 122,664 (−1,428) | 54 (+17, 2키트) | 120 (+1) | 102 (−6) |

- **22세트 2회 순환**(`probe93_uni.py`): 1회차 textures 44 → 54 → 64 → … → **240**(키트당 1회만 증가, `KIT_TEX 22` · `frontTex 52` · `backTex 202`), 2회차 22세트 전부 **textures 240 · geometries 159 · calls 196~197 · triangles 고정 = 누수 0**. 1회차/2회차 키트별 calls·geometries·triangles 동일(`callsSame true` · `c2TexFlat true` · `c2GeoFlat true` · `c1TexturesMonotonic true`). `kbo-kia|home` 204 calls(전면 번호 텍스처가 플레이어별인 유일 케이스) · 나머지 196~197.
- `dressRig` 동일 키트 재적용 1.4 → 1.6µs/call · KBO 2팀 경기 텍스처 +17장(키트 세트 8 + 앞판 7 + 얼굴 5 + 가죽/바닥창 2 − 기타) · **마주치는 팀만 지연 생성**.

### ⑥ 0-diff · 회귀 · 캡처 (`tmp/task93/`)

- **0-diff (`nodiff93.py` → `nodiff_before.json` / `nodiff_after.json`, `nodiff90_before/after.json`)**: `batterPoseAt` 222점 · `posePitcher` 851점(0~0.85) · `poseFielder` 10자세 · `pitcherReleaseHand` 1점 = **1,084 레퍼런스 전부 0-diff** · 실플레이 4시나리오(pitch_take 620 · bat_mode 520 · rtts_ss_ground 320 · rtts_cf_fly 800프레임 = `releaseThrow` 포함) **완전 SAME**.
- **hair/cap (`geom77.py` → `geom_before/after.json`)**: 전 리그 15기(투수·포수·심판·타자·야수7·주자4) **pokeVerts 0** · maxOut −3.71 → **−3.78mm** · gapBack 6 → **10mm** · below(모자 아래 머리 정점) 102 동일 · hairScale/Pos 동일 · `hairBackVisible false`(전 15기). `verify17_fly.py` 8시나리오 **0 FAIL**(정지자세+이동 0 · wait_catch+이동 0 · 다리정지+이동 0) · pageerrors 0 · consoleErrors 0. `probe93_uni.py` 14기(심판 제외: 투수·포수·타자·야수7·주자4)도 동일(pokeVerts 0 · hairBackVisible false).
- **정적**: esprima 0(전 .js 28개 + index 인라인 2블록) · `scope_check` 0 · 실명 0건 · `new THREE.`/`new T3.` 지오메트리 추가는 `SHG.capPatch` 1개뿐.
- **캡처 (`shots93.py` → `shots/`)**: `uni93_kia_vs_lg.png`(LG 홈 핀스트라이프·검정 모자/빨간 챙 vs KIA 홈 화이트·빨간 V·빨간 헬멧) · `uni93_kiwoom_hanwha.png`(한화 원정 연회색 핀스트라이프·오렌지 별·전면 번호 vs 키움 원정 버건디) · `uni93_pitcher_rear_v90.png`(KIA 홈 투수 후면 a=0.74 — **네일 #40** 외곽선 등번호·등 V라인·빨간 V 블록, 92차 분리각 −0.1105 rad·벨트 −0.5501 유지) · `uni93_pitcher_rear_a080.png` · `uni93_batter_close.png`(얼굴·KIA 헬멧 엠블럼·가슴 TIGERS·전면 27) · `uni93_face_close.png` · `uni93_fielder_face.png`(삼성 홈 Lions·SAMSUNG·SL 모자 엠블럼·눈/눈썹/입술) · `uni93_kor_home_away.png`(국가대표 홈 vs 원정) · `uni93_kt_ssg_away.png` · `uni93_kits_sheet.png` + `uni93_kits_zoom1/2.png`(22세트 카드 시트). 모든 캡처 pageerrors 0.
- **검증 (`verify93.py`)**: 패치노트 v0.90 · index v0.90 · ARCHITECTURE 81장 · 변경 파일 7개 · 실명 0건.

### ⑦ 보호 · 백업 · 릴리스

- **보호(92차 그대로)**: 투수 엉덩이↔상체 소프트 상한(`pitchSepSoft` 0.42 rad · 벨트 35% 블렌드) · 동작 크로스페이드 · 관성 기울기 · 대기 생동감 · 투수 시점 뜬공 카메라 상한 · 77~78차 머리 관통 제거 · 국제대회 4종·국가대표 로스터·병역 특례 · 시즌 어워드 21종 · 스킬 트리 76노드 · 3D 프로야구 밸런스/물리 0-diff · 실명 0건.
- **릴리스**: 기존 `v0.89-stable`(3831ddf) 태그는 그대로 · `/workspace/backups/baseball-3d_92nd_stable` 보존 + **`/workspace/backups/baseball-3d_93rd_stable`** 백업 · 커밋 + 태그 **`v0.90-stable`** · origin 푸시 · 미러 `kbo3d/kbo3d.github.io` 배포 · 라이브 3곳 HTTP 200 · v0.90 · SHA-256 일치. 되돌리기는 `v0.89-stable`(3831ddf) 또는 위 백업 폴더.
