/**
 * data/patch-notes.js — 패치노트 히스토리 데이터 (v0.1 ~ v0.67) + 타이틀 패치노트 모달(#pn-list) 렌더
 *   · PATCH_NOTES: 최신순 배열. 각 항목 { v, date, latest, newLabel, items[] } — items는 <li> 안에 들어가는 HTML.
 *   · 새 차수 추가: PATCH_NOTES 맨 앞에 항목을 넣고 이전 항목의 latest를 지운다.
 *   · index.html의 #patch-notes-modal > #pn-list 에 로드 직후 innerHTML로 그려진다.
 * · 의존성: 없음 (#pn-list DOM만 필요). 로드 순서: 데이터 3번째.
 */
"use strict";
const PATCH_NOTES = [
  {
    v: "v0.67", date: "2027.01.01", latest: true, newLabel: "최신",
    items: [
      "<b>🎥 70차(v0.67) — RTTS 수동 카메라 드래그 회전 피벗을 '내 캐릭터(선수)' 로 변경: 화면을 돌려도 내 선수가 화면 제자리에 붙어 있고 카메라가 내 선수 주위를 공전한다</b> — 사용자 원문 \"그 화면 돌릴때 내 캐릭터 기준으로 돌아가게 해줄래 좀 불편하네\". 변경 파일은 <code>engine/rtts-defense.js</code>(<code>rttsCamArc()</code> 한 함수만) · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code> — 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄), 드래그 입력·유지 시간·자동 복귀·잠금·판정·물리·포즈 무변경.",
      "<b>① 원인 — 드래그 회전의 피벗이 '내 선수'가 아니라 시선 목표(공·홈플레이트·먼 외야)였다 (<code>rttsCamArc()</code>)</b>: 기존에는 <code>rx = camGoal.px - camGoal.tx, rz = camGoal.pz - camGoal.tz</code> 로 <b>카메라만 시선 목표 둘레로 좌우 공전</b>시켜서, 드래그하면 내 캐릭터가 화면 밖으로 크게 휙휙 돌아 나갔다(실측: yaw ±0.6rad 에서 내 선수 화면 X 가 ±500~917px, P 대기에서는 ±3,323px 밀려남).",
      "<b>② 수정 — 카메라(<code>px·py·pz</code>)와 시선 목표(<code>tx·ty·tz</code>)를 <u>내 선수(캐릭터)</u> 주위로 같은 각도로 강체 회전</b>: 피벗은 RTTS 현재 내 선수 좌표 <code>rttsEntity()</code>(투수 <code>S.pitcher</code> · 포수 <code>S.rttsCat</code> · 야수 <code>S.fielders[myIdx]</code>)의 <code>(ax, az)</code> + 가슴/허리 높이 <code>ay = 1.15</code> — 없으면 기존 <code>(camGoal.tx, camGoal.tz)</code> 폴백. 좌우 <code>yaw</code>: <code>rpx = px - ax, rpz = pz - az</code> 와 <code>rtx, rtz</code> 를 둘 다 <code>px = ax + rpx*cos + rpz*sin · pz = az - rpx*sin + rpz*cos</code> 로 회전(시선 방향까지 같이 돌아 내 선수의 상대 위치·화면 투영이 그대로). 상하 <code>pitch</code>: 피벗→카메라 수평 방향 <code>h</code> 와 수직 <code>y</code> 평면에서 고도각 <code>phi</code> 를 <code>clamp(phi - pitch, 0.03, 1.30)</code> 로 돌리고 시선 목표도 같은 각도로 회전 — 카메라↔내 선수 거리(D)는 불변, <code>camGoal.py ≥ 0.35</code> 가드. <code>ty</code> 는 별도 클램프 없이 강체 회전을 그대로 따른다(카메라 높이를 따로 자르면 내 선수가 제자리에서 벗어나므로).",
      "<b>③ 오프셋 0 은 종전과 100% 0-diff · 드래그 감각·잠금 그대로</b> — <code>!active &amp;&amp; |yaw| &lt; 0.0005 &amp;&amp; |pitch| &lt; 0.0005</code> 조기 반환과 <code>yaw === 0</code> · <code>pit === 0</code> 분기 스킵으로 <b>드래그 전 기준 카메라 목표는 before=after 완전 동일</b>(7케이스 전 필드 일치). <code>RTTS_CAM_HOLD = 2.1</code>초 유지 · <code>RTTS_CAM_RETURN = 2.8</code>/s 자동 복귀 · <code>RTTS_CAM_PITCH_MAX = 0.36</code>rad · 드래그 방향/감도(화면 폭 1회 ≈ 105~126°) · 정밀 송구 조준 중 잠금(<code>S.rttsAim</code>) · 투수 조준/게이지 잠금(<code>isRttsP() &amp;&amp; phase aim/gauge</code>) · 하이라이트 스킵 잠금 모두 무변경.",
      "<b>📊 ④ 실측 — <code>tmp/task70/probe70.py</code> before(v0.66) → after(v0.67), 해상도 1024×640, 내 선수(y=1.15) <code>projectToScreen</code></b>: 유격수(<b>SS</b>) 대기·인플레이 · 중견수(<b>CF</b>) 대기·뜬공 · 투수(<b>P</b>) 투구 중·인플레이 · 포수(<b>C</b>) 대기 7케이스 × <code>yaw</code> −1.2·−0.6·+0.6·+1.2rad + <code>pitch</code> ±0.30rad. <b>내 선수 화면 X 변화량(최대)</b> — before <b>SS 대기 576.95px · SS 인플레이 916.97px · CF 대기 693.03px · CF 뜬공 526.25px · P 투구 4,232.01px · P 인플레이 535.56px · C 536.60px</b> → after <b>전 케이스 0.00px</b>(내 선수가 화면 제자리 고정). <b>카메라↔내 선수 수평거리 변화량</b> — before +2.99~+18.49m → after <b>0.0000m</b>(<code>hypot(px-me.x, pz-me.z)</code> 오차 0.01m 미만). <b>상하 pitch ±0.30rad</b> — 카메라–선수 3D 거리 변화 after <b>0.0000m</b>(강체 회전 불변) · before 는 최대 20.02m, <code>py</code> 가 0.35까지 눌림 · after <code>py</code> 최저 <b>1.26</b>(≥0.35) · 고도각 <code>phi</code> 0.030~0.693rad(클램프 0.03~1.30 안) · NaN/Infinity <b>0건</b>(63표본 전부 유한). C 대기 pitch 의 화면 X 변화는 2.81px(포수는 카메라가 홈플레이트를 비추느라 피벗이 화면 축에서 3m 앞이라서 생기는 최대 오차 — before 수백px 대비 무시할 수준).",
      "<b>🔬 ⑤ 검증(<code>tmp/task70/verify70.py</code> · <code>probe70.py</code> · <code>shots70.py</code>)</b> — before/after 프로브로 위 실측 수치 전부 자동 판정 · 스크린샷 <code>tmp/task70/shots/before_ss_yaw10.png</code>(내 선수가 화면 밖 x=1286.6) → <code>after_ss_yaw10.png</code>(내 선수 화면 중앙 x=512, y=443.4). <code>verify17_fly.py</code> 0 FAIL · esprima 0 · scope_check 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · <code>new THREE.</code> 0줄.",
      "<b>절대 보호 확인</b> — 69차 투수(P) 놓침 실책 제거·마운드 정면 억지 타구(pcP) 삭제(무변경) · 68차 KBO 2년차 벌크업·30세+ 에이징(무변경) · 67차 6구종 무브먼트·고교 135km/h·구속 상한(152/160/165)(무변경) · 66차 말풍선 0px² · 65차 비포스 판정 · 44차 <code>pComeR</code>·<code>pDiveR</code> 반경 값 그대로. 바뀐 코드는 <code>rttsCamArc()</code> 한 함수뿐.",
      "<b>백업·릴리스</b> — 기존 <b>v0.66-stable</b>(9a5197b) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_70th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.67-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.66", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🛡️ 69차(v0.66) — 투수(P) '놓침' 실책 오판 제거 + 마운드 정면 억지 타구(pcP) 삭제: 투수가 옆으로 굴러가는 땅볼을 그냥 보고 있어도 '에러 (놓침)'이 찍히지 않는다</b> — 사용자 원문 \"투수가 수비 안하는게 당연한건데 옆으로 굴러가는거 놓지면 에러 뜨는거 안되게 해줘\" · \"그리고 투수할때 굳이 굳이 투수가 수비할 수 있을만한 타구가 일부러 나오는거 같아 그거 찾아서 없애\". 변경 파일은 <code>engine/rtts-defense.js</code> · <code>engine/gameplay-sim.js</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code> — 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄), 야수(C·1B·2B·3B·SS·LF·CF·RF) 수비 판정 무변경, <code>pComeR</code>·<code>pDiveR</code> 반경 값(44차) 그대로.",
      "<b>① 투수(P) '놓침(rttsNear)' 실책 제거 (<code>engine/rtts-defense.js</code>)</b> — <code>rttsPlayWatch()</code> 가 내 선수(entity) 기준 <b>3.2m 이내를 지나는 타구</b>에 <code>play.rttsNear = true</code> 를 찍던 두 줄(공중 <code>air</code> · 땅볼 <code>ground</code>)에 <b><code>S.rttsPos !== \"P\"</code> 가드</b>를 달았습니다. 44차에서 투수 컴백 반경을 <code>pComeR</code>(고교 0.20 · KBO 0.32 · MLB 0.40m)로 좁혀 \"마운드 옆으로 빠지는 땅볼은 내야수에게 통과\"하게 해 놓고도, 옆 3.2m 안으로 지나가기만 하면 <code>rttsNear</code> 가 찍혀 경기 종료 시 <code>rttsEndPlayHook()</code> 이 <code>rttsRegisterError()</code> → <b>\"에러 (놓침)\" 콜아웃·토스트·<code>errors++</code>·XP 페널티(<code>error_drop</code>)</b>를 투수에게까지 찍던 모순을 없앴습니다. <code>rttsEndPlayHook()</code> 에도 <code>S.rttsPos !== \"P\"</code> 안전 가드를 더했습니다. 야수 8포지션의 <code>rttsNear</code>·실책 판정은 <b>종전과 100% 동일(0-diff · 코드 경로 자체가 그대로)</b>.",
      "<b>② 투수가 수비할 만한 타구를 일부러 만들던 '마운드 정면(pcP) 억지 분기' 삭제 (<code>engine/gameplay-sim.js</code> · <code>aiBattedBall</code>)</b> — AI 타석 땅볼 아웃(<code>wGbo</code>)과 약한 땅볼(<code>else</code>) 두 줄에 있던 <code>(Math.random() &lt; pcP) ? ±4° : 좌우 5~25°</code> 분기와 <code>pcP</code> 상수(고교 0.235 · KBO 0.175 · MLB 0.13)를 완전히 지웠습니다. 두 갈래 모두 <b>자연스러운 전방 정규분포 <code>clamp(gauss() * 28, -25, 25)</code>(sd 14° · ±24°)</b> 로 교체 — 같은 함수의 기본 좌우 분산(\"기본 좌우 분산(sd 14°)\")과 같은 폭입니다. (<code>gauss()</code> 는 균등난수 3개 합이라 sd 0.5 → <code>*28</code> 이 sd 14°; <code>*14</code> 로 쓰면 sd 7° 로 좁아져 오히려 중앙 스파이크가 생깁니다.) 이제 땅볼 방향은 어느 쪽으로도 몰리지 않고 자연 분포 그대로이며, <b>투수 쪽으로 타구를 유도하는 코드는 0줄</b>입니다(<code>rttsBiasHit</code>·<code>rttsTryChance</code> 도 투수 정면 유도 0%, <code>fielding-play.js</code> 의 \"실제로 마운드 근처에 온 공만 투수로 배정\" 자연 로직은 유지).",
      "<b>📊 ③ 실측 — <code>aiBattedBall(q)</code> 2,000타구 × 3리그(<code>tmp/task69/dist69.py</code>)</b>: 땅볼 아웃 방향의 <b>|spray| ≤ 4° 비중 = 고교 22.19% · KBO 19.29% · MLB 22.22%</b>, <b>≤ 2° 10.70% · 11.29% · 11.88%</b>, RMS 13.0~13.1°(= sd 14° 자연 정규분포, 기대값 ±4° 24.3% · ±2° 11.4% 와 일치)로 <b>중앙 스파이크 없음</b>. 수정 전에는 <b>±4° 21.83% 안에 ±2° 가 20.75%</b> 가 몰린 스파이크(고교) · KBO ±4° 16.28%/±2° 14.91% · MLB 13.17%/12.18% 였습니다. 투수 컴백 반경(마운드에서 0.32m ≈ |spray| 1.2°) 안으로 오는 땅볼 비중은 <b>16.17% · 12.16% · 10.38% → 7.57% · 7.06% · 7.66%</b>(약 절반) — 투수가 잡을 수 있는 타구 자체가 줄었습니다.",
      "<b>📊 ④ 밸런스 스모크 — AI 타석 2,000 PA × 3리그(46차 <code>probe46.py</code> · 같은 시드 20261231 before/after)</b>: 타율 <b>고교 .2642 → .2749 (+1.07%pt) · KBO .2709 → .2687 (−0.22%pt) · MLB .2529 → .2599 (+0.70%pt)</b>(3리그 평균 +0.52%pt). 땅볼 아웃 <b>313→293 / 342→346 / 340→327</b>, 단타 406→426 / 354→350 / 305→318, 아웃 897→877 / 961→965 / 1003→990. <b>홈런 20 / 51 / 64 · 삼진 23.95 / 19.25 / 18.55% · 볼넷 6.50 / 7.70 / 8.05% 는 before=after 완전 동일</b>(변경은 땅볼 방향에만 닿습니다). 800 PA 스모크에서도 고교 .2547→.2642 · KBO .2520→.2520 · MLB .2453→.2480 로 같은 경향(급변 없음).",
      "<b>🔬 ⑤ 검증(<code>tmp/task69/verify69.py</code> · <code>probe69.py</code> · <code>dist69.py</code>)</b> — <b>투수(P)</b>: 마운드 옆 <b>0.5 · 1.5 · 2.5 · 3.1m</b> 를 그대로 통과하는 땅볼 12케이스(3리그)에서 before 는 전부 <code>rttsNear=1 · rttsErr=1 · errors=1</code> + \"에러 (놓침)\" 콜아웃 1·토스트 1 → <b>after 는 전부 <code>rttsNear=0 · rttsErr=0 · errors=0</code> · 콜아웃 0 · 토스트 0</b>. <b>유격수(SS)</b> 옆 2.5m 통과 놓침은 before/after 완전 동일(<code>rttsNear=1 · rttsErr=1 · errors=1</code> · 358틱), SS 1.5m·투수 정면 컴백은 직접 포구(<code>rttsTouched</code>)로 실책 0. <b>투수 악송구</b>(정밀 송구 실패 <code>throwMiss</code>)는 before/after 동일하게 <code>errors +1</code> · <code>rttsThrowErr=true</code> · \"악송구!\" 콜아웃/토스트 · <code>rttsErr=false</code>(놓침 아님) — 투수가 공을 잡아 던진 뒤의 송구 실책은 그대로입니다. <code>verify17_fly.py</code> 0 FAIL · esprima 0(27 .js + index 인라인 2블록) · scope_check 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · <code>new THREE.</code> 0줄.",
      "<b>절대 보호 확인</b> — 68차 KBO 2년차 벌크업·30세+ 에이징(무변경) · 67차 6구종 무브먼트·고교 135km/h·구속 상한(152/160/165)(무변경) · 66차 말풍선 0px² · 65차 비포스 판정 · 44차 <code>pComeR</code> 0.20/0.32/0.40 · <code>pDiveR</code> 2.10/1.90/1.75 반경 값 그대로(바뀐 것은 위 ②의 AI 타구 방향 분포뿐).",
      "<b>백업·릴리스</b> — 기존 <b>v0.65-stable</b>(12f1a8d) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_69th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.66-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.65", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>📈 68차(v0.65) — 커리어 성장·노화 곡선: 고교 졸업 후 KBO 2년차 피지컬 완성(벌크업 · 딱 1회) + 30세+ 에이징 커브(늙으면 전체 스텟 하락)</b> — 사용자 원문 \"ㅇㅇ 늙으면 내려가게 해줘\" · \"능력치 전체적으로 냐려가게 해주고 그 고교 졸업하고 KBO한 2년차 지나면 근육 붙을 때 되니까 스텟 좀 그때 많이 올라가는 걸로 하자\". 변경 파일은 <code>ui/career-core.js</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code> — 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄), 경기·판정·포즈·모션·AI·구장·HUD·허브(<code>ui/career-hub.js</code>) 무변경.",
      "<b>① KBO 2년차 벌크업 — 고교 졸업 후 KBO에서 <u>두 번째 시즌을 마치는 결산</u>에서 딱 1회(<code>c.bulkedUp = true</code> 저장 → 중복 0)</b>: 야수 <b>파워 +5 · 어깨 +4 · 주력 +3 · 컨택 +3 · 수비 +3 · 선구안 +2</b> / 투수 <b>구속 +5 · 체력 +5 · 변화구 +3 · 제구 +2</b>(<code>CAREER_BULK_BONUS</code>). 그 시즌 등급 성장(예: A +4)에 <b>합산</b>되어 결산 카드 스텟 칸에 총 델타가 표시됩니다(예: 파워 50→59 <b>+9</b>). 20세 KBO 1년차에서는 발동하지 않고, KBO 3년차 이후·MLB에서도 재발동 없음. 구속은 67차 상한(152/160/165km/h)을 그대로 존중합니다.",
      "<b>② 에이징 커브 — 30세부터 매 시즌 결산마다 전체 스텟 하락</b>(<code>careerAgingRule</code> · 나이 = 시즌을 뛴 나이 <code>careerAge(c)</code>): <b>17~29세 하락 없음</b> · <b>30~32세 전체 −1</b> · <b>33~35세 피지컬 −2 · 나머지 −1</b> · <b>36세+ 피지컬 −3 · 나머지 −2</b>. 피지컬 스텟은 투수 <b>구속·체력</b>, 야수 <b>파워·주력·어깨</b>. 하한은 기존 <code>CAREER_STAT_MIN = 30</code> 클램프(30에서 더 내려가지 않고 델타 0). 같은 연차 중복 결산은 <code>c.ageCurveYear</code> 로 차단.",
      "<b>③ 30세+ 결산은 등급 자동 성장·집중 훈련 보너스를 멈추고 에이징 하락 델타만 적용</b>(사용자 의도 확정: \"늙으면 내려가게\") — 그래서 <b>A·S등급을 받아도 30세부터는 스텟이 실제로 내려갑니다</b>(30세 A등급 50→49 −1, 36세에도 −3/−2). 결산 카드의 <code>집중 훈련 보너스 반영</code> 문구도 이 구간에서는 표시하지 않습니다(<code>out.growthFrozen</code>). 29세 이하 결산은 기존 그대로(등급 성장 + 집중 훈련 보너스 ★), 시즌 중 직접 쓴 훈련 포인트·실시간 XP로 오른 스텟은 나이와 무관하게 그대로 유지됩니다(30세 XP로 파워 50→51 오른 뒤 결산 −1 → 50).",
      "<b>④ 시즌 결산 카드 안내문</b> — <code>💪 KBO 2년차 피지컬 완성! 근육이 붙으며 전 능력치가 크게 올랐습니다.</code> / <code>⏳ 에이징 커브 (30세) — 전성기를 지나 전체 능력치가 하락했습니다.</code> 가 결산 카드 안내문 끝에 붙고, 스텟 그리드에 <code>50→59 +9</code> · <code>50→49 -1</code> 처럼 델타가 그대로 보입니다(스크린샷 <code>tmp/task68/shots/card_kbo2_bulk.png</code> · <code>card_age30_aging.png</code>). 결과(pending)에 <code>bulkUp</code>·<code>aging</code> 이 저장돼 새로고침 뒤에도 같은 문구가 복원됩니다.",
      "<b>⑤ 세이브 호환</b> — 옛 세이브는 <code>bulkedUp = false</code> · <code>ageCurveYear = 0</code> 으로 안전 마이그레이션하고 <b>기존 스텟은 그대로 보존</b>(옛 세이브에 스텟 소급 없음). 이미 KBO 3시즌 이상 지난 옛 세이브는 벌크업 시점을 지났으므로 재발동하지 않습니다.",
      "<b>🔬 검증(<code>tmp/task68/verify68.py</code> · <code>sim68.py</code> · <code>flow68.py</code> · <code>verify17_fly.py</code>)</b> — <code>sim68</code> controlled: 야수·투수 고교→KBO 1년차→<b>KBO 2년차(벌크업 1회)</b>→29세(하락 0)→30세(−1)→33세(피지컬 −2/나머지 −1)→36세(−3/−2)→하한 30 클램프까지 전 시즌 델타 일치. 구속 실측: KBO 신인(vel 56) KBO 1년차 <b>57 → 포심 149km/h</b> · KBO 2년차 벌크업 <b>63 → 153km/h(+4)</b> · 29세 <b>159</b>(상한 160 이내) · 30세부터 158→157→156…→44세 132km/h 로 하락, 상한형(고교→KBO 성장)은 67차 상한 <b>160km/h</b> 에서 유지되다 42세에 내려감. <code>flow68</code>: 실제 경로(고교 진급·드래프트→KBO 1·2년차) 결산 카드 문구·델타 DOM 확인 · 새로고침 뒤 <code>bulkedUp</code> 유지 및 다음 시즌 재발동 0 · 옛 세이브 마이그레이션 · 30세 XP 성장 보존 확인. <code>verify17_fly.py</code> 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · <code>new THREE.</code> 0줄.",
      "<b>절대 보호 확인</b> — 67차 Statcast 6구종 무브먼트·고교 135km/h·구속 상한(152/160/165), 66차 말풍선 0px², 65차 비포스 판정, 59~64차 움직임 자연화 전부 무변경(<code>engine/*</code> 무변경).",
      "<b>백업·릴리스</b> — 기존 <b>v0.64-stable</b>(e84b481) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_68th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.65-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.64", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>⚾ 67차(v0.64) — 전 6구종 무브먼트(ax/ay)를 2026 Baseball Savant(MLB Statcast · 714,115구) 실측 비율로 교정 + 고교 신인 구속 135km/h + 현실 구속 상한</b> — 사용자 원문 \"근데 체인지업이 왜 가로로 휨?\" + \"실제처럼 했으면 좋겠는데\" · 추가 지시 \"처음에는 한 135에서 업글 하면 올라가게 하자\" · \"시박 180이면 사람이 아니잖아\". 변경 파일은 <code>engine/gameplay-sim.js</code> · <code>ui/career-core.js</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code> — 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄), 66차 시야(<code>engine/scene-sync.js</code>)·판정·포즈·타격/수비 로직 무변경.",
      "<b>① 6구종 무브먼트(PITCH_BOOK ax/ay) — Statcast 포심 대비 상대 무브먼트(암사이드 +, 낙차 −)를 공통 스케일 k=0.64 로 일괄 적용</b>: Statcast 실측 Δ(cm) = 투심 +19/−20 · 체인지업 +16/−46 · 포크 +8/−48 · 슬라이더 −30/−51 · 커브 −43/−97. 변경: <b>포심</b> ax 0.0·ay +1.0 유지(기준·살짝 라이징) · <b>투심</b> −6.4/−2.6 → <b>−5.6/−5.0</b> · <b>슬라이더</b> 9.4/−4.2 → <b>7.6/−12.1</b> · <b>커브</b> 3.6/−15.6 → <b>8.6/−18.8</b> · <b>체인지업</b> −5.8/−6.8 → <b>−3.8/−10.1</b> · <b>포크</b> 0.6/−14.8 → <b>−2.0/−11.0</b>. 게임 break(cm, GOOD·만체력·기본 구속) before→after: 체인지업 횡 −15.8·종 −18.5 → <b>횡 −10.4·종 −27.5</b>(횡:종 1:1.17 → <b>1:2.66</b> · 포심 대비 Δ횡:Δ종 1:2.86 ≈ Statcast 16:46 = 1:2.875), 슬라이더 +23.8·−10.6 → <b>+19.2·−30.6</b>, 커브 +11.5·−49.8 → <b>+27.5·−60.0</b>, 포크 +1.6·−38.5 → <b>−5.2·−28.6</b>, 투심 −13.9·−5.6 → <b>−12.1·−10.8</b>. 5구종 모두 Δ횡·Δ종의 k = 0.64±0.012 로 통일(수정 전 체인지업은 횡 k=0.99 vs 종 k=0.45 — 횡이 2.2배 과대여서 \"옆으로 휘어\" 보였습니다). 6구종 벡터 최소 간격 5.3cm(체인지업↔포크, Statcast 실측 차이 그대로 — 체인지업 암사이드 10.4 vs 포크 5.2cm 로 횡 2배 차)·다음 16.8cm, 6종 모두 뚜렷이 구분.",
      "<b>② 고교 신인 투수 구속 상향 — <code>CAREER_LEAGUES.hs.pitch</code> 0.84 → 0.91</b>: 신인(<code>vel 56</code> ×0.98) 기준 <b>포심 151×0.91×0.98 = 134.7 → 135km/h</b>(기존 124) · 슬라이더 112 → <b>121</b> · 체인지업 108 → <b>117</b> · 커브 100 → 108 · 투심 121 → 131 · 포크 110 → 120. <code>careerStatMul(\"vel\")</code> 공식(+0.5%/pt)은 그대로여서 <b>vel 업그레이드 시 자연스럽게 구속이 상승</b>합니다(hs 포심 vel 56 135 → 70 144 → 85 152 → 99 152). KBO(1.00)·MLB(1.12) 배율과 <code>careerStatMul(\"vel\")</code> 공식은 무변경.",
      "<b>③ 현실 구속 상한 — 유저 투수 최종 구속 clamp (<code>careerPitchKmhCap</code> · <code>velMax</code>)</b>: vel 99(×1.195)에 MLB ×1.12 가 곱해지면 KBO 180 · MLB 202km/h 까지 치솟던 문제(\"시박 180이면 사람이 아니잖아\")를 막기 위해, 성장 배율은 그대로 두고 <b>리그별 최대 구속 배율로 최종 kmh 를 clamp</b> — <b>hs <code>velMax 1.007</code> → 포심 152km/h</b> · <b>kbo 1.060 → 160km/h</b> · <b>mlb 1.093 → 165km/h</b>. 다른 구종도 같은 비율(만렙 슬라이더 hs 136 · kbo 144 · mlb 148 / 체인지업 hs 131 · kbo 138 · mlb 143). <code>releaseUserPitch</code>(등급 PERFECT +2 포함 후 clamp · <code>kmhC</code> 로 배지·투구 정보 일치) · <code>pitchPreviewParams</code>(미리보기 구속도 같은 상한)에 적용. 커리어 유저 투수(<code>S.careerOn &amp;&amp; S.career</code>)만 — <b>비커리어 '바로 한 판'(포심 151)과 AI 실측 pk 투수는 0-diff</b>.",
      "<b>🔬 검증(<code>tmp/task67/verify67.py</code> · <code>probe67.py</code> · <code>smoke67.py</code> · <code>vel67.py</code> · <code>verify17_fly.py</code>)</b> — <code>probe67</code>: 6구종 aim 미리보기 + 비행 캡처 before/after <b>24장</b>(<code>tmp/task67/shots/</code>) · 미리보기 break == 실제 비행 최대 이탈(±0.05cm) · 플레이트 도착점 = 조준점(오차 &lt;0.01cm) → ABS 존 판정 불변 · aim 캔버스 글자 0(66차 시야 유지). <code>vel67</code>: vel 56/70/85/99 × hs/kbo/mlb × 6구종 실제 출력 구속 — after 전부 상한 ≤152/160/165(PERFECT +2 포함), before 는 kbo 99 180 · mlb 99 202 재현. <code>smoke67</code>: 1,100구+ 자동 진행 — bat_take(AI 투구 존 58.9%·볼넷 13.8%) · bat_swing(존 60.5%·볼넷 4.3%·삼진 20.3%·타율 .327) <b>전 지표 before==after 완전 동일(0-diff)</b>, pitch 모드(AI 타자 · 시드 4개 × 1,100구 = <b>4,400구</b>) 평균 타율 .196→.201 · 삼진 29.1→29.3% · 볼넷 0.49→0.37% · 존 79.6→80.0% 로 급변 없음. <code>verify17_fly.py</code> 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건.",
      "<b>절대 보호 확인</b> — 66차 투구 시야(<code>engine/scene-sync.js</code> 무변경 · aim 캔버스 글자 0) · 46~47차 AI 제구/타격/볼넷 밸런스 · 판정·타격/수비/포즈 모듈 무변경 · 65차 비포스/포스 판정 · 55차 ABS 원 · 54차 체력/불펜 · 고교 mov 0.50 · brk 0.82 유지.",
      "<b>백업·릴리스</b> — 기존 <b>v0.63-stable</b>(3628920) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_67th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.64-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.63", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🧹 66차(v0.63) — 투구·타구 화면을 가리는 말풍선/팝업 정리: 공·ABS 존·날아가는 타구 시야 우선</b> — 사용자 원문 \"그 투수할때 뜨는 여러 말풍선 같은게 화면을 가려서 공도 안보이고 재미없어\" + \"뒤로 날라간 공도 그런 말풍선에 가려서 안보임\". 변경 파일은 <code>engine/scene-sync.js</code> · <code>engine/gameplay-sim.js</code> · <code>ui/hud-comm.js</code> · <code>engine/rtts-defense.js</code> · <code>assets/styles.css</code> · <code>index.html</code> (연출·HUD 레이어만) — 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄), 판정·물리·포즈·타격/수비 조작 UI 무변경.",
      "<b>① 투구 중 존·공을 가리던 캔버스 글자 말풍선 3종 제거 (<code>drawFxOverlay</code>)</b> — 레티클 옆 <b>\"◈ 포수 사인 일치! · [투구]\"</b> / <b>\"화면을 드래그해 코스 조준 · [투구]\"</b> 필(ABS 존과 390×844 1,584px² · 1280×720 1,632px² 겹침), 코스 위 <b>\"포수 사인\"</b> 라벨(342px²), 릴리스 지점 위 <b>\"슬라이더 · 횡 +24cm · 종 −11cm\"</b> 궤적 라벨(비행 통로 1,942px²)을 모두 없앴습니다. 남긴 것은 <b>사인 다이아·미트 마크(에메랄드 = 사인 일치) · 점선 궤적 곡선 · 레티클 링(골드→에메랄드)</b> 뿐 — 조준·게이지 중 존·공·홈플레이트를 가리는 글자 0개. 릴리스 순간 <b>\"PERFECT!\" / \"HANGER! 실투 주의\"</b> 필(존 1,118 · 통로 850 · 비행 중 공 998px² 겹침)도 제거하고 골드/레드 <b>링 펄스</b>만 남겼습니다(판정 문구는 상단 슬림 콜아웃과 결과 칩이 전달).",
      "<b>② <code>#pitch-result</code> — 중앙 팝업 → 도크 바로 위 오른쪽 구석 슬림 1줄 칩</b>(10.5px · 최대 1.1초, 구속·구종·PAINT!/보더라인!/포수 사인 일치!/유인구 성공!/HANGER! 내용은 그대로). 가로 폰(844×390)에서는 기존 y≈205 중앙이라 투구 통로 1,932px²·홈플레이트 185px²를 가렸는데 이제 오른쪽 구석(x 607~836)이라 <b>겹침 0</b>. 표시 시점도 <b>공이 플레이트를 통과한 뒤 포수가 공을 잡아 'dead'(결과)가 되는 순간</b>으로 미뤄 비행 중 표시는 0(<code>S.pitchResultPending</code> → <code>resolveStrike</code>/<code>resolveBall</code> 에서 표시). <b>다음 투구 조준·게이지·윈드업·비행·플레이가 시작되면 즉시(0ms) 숨김</b> — <code>updateHUD</code> 의 <code>isPitchCtrl() &amp;&amp; S.phase !== \"dead\"</code> → <code>hidePitchResult()</code>, <code>startBattedBall</code>(배트에 맞는 순간)에서도 같은 호출 안에서 즉시 숨김.",
      "<b>③ <code>#pitch-hint</code> — 슬림 1줄, 조준/게이지 중에만</b> — aim <b>\"3구째 · 드래그로 코스 조준 → [투구]\"</b> · gauge <b>\"PERFECT 구간에서 탭!\"</b>(체력 저하 시 \"체력 저하! 빠른 미터 · PERFECT 구간에서 탭!\"). 윈드업·비행·포구 결과·플레이 중에는 <code>.hidden</code>(기존 \"피치 클락: 구종·코스·타이밍이…\" 상시 문구 제거), <b>배트에 맞으면 0ms 숨김</b>.",
      "<b>④ <code>#callout</code>·<code>#banner</code>·<code>#rtts-toast</code> — 초슬림 1줄 + 단일 슬롯</b> — 상단 HUD 바로 밑에서 제목과 부제를 <b>가로 한 줄</b>로 붙여 높이 33px → <b>13~14px</b>(<code>body.pitch-ctrl</code> 투구 조작 중 · <code>body.in-play</code> 타구 비행/추적 중: 폰트 12.5~15px · 불투명도 0.9 · 콜아웃 500~720ms · 배너 최대 900ms). <code>showBanner</code>·<code>showCallout</code>·<code>rttsShowToast</code> 중 하나가 뜨면 나머지 둘을 즉시 내려 <b>2개 이상 동시에 겹쳐 뜨지 않습니다</b>. 세로 폰에서는 오른쪽 FPS 칩과 겹치지 않게 50px 왼쪽으로 비켜 놓고 긴 부제는 말줄임.",
      "<b>⑤ 타구 스탯 칩(<code>#metrics</code>: km/h · 발사각 · 비거리) — 하늘·뒤로 날아가는 공을 가리던 상단 중앙 3필 → 도크 바로 위 왼쪽 구석 슬림 1줄</b>(<code>--metrics-bottom</code> 을 도크 상단에서 실측 · 9.5px · 불투명도 0.82). 팝업 캡처에서 공을 가리던 면적: 390×844 <b>1,003.6 → 0px²</b> · 844×390 <b>1,765.9 → 0</b> · 1280×720 <b>1,615.2 → 0</b>.",
      "<b>🔬 검증(<code>tmp/task66/verify66.py</code> · <code>probe66.py</code> · <code>flow66.py</code> · <code>game66.py</code>)</b> — <code>probe66</code> 3해상도×9장면(aim 사인일치/중앙 · gauge · flight · result · 투수 시점 인플레이 깊은 뜬공 / 파울 팝업 / 파울 비행 / 파울 배너) before→after 겹침 면적(ABS 존+투구 통로+홈플레이트, 인플레이는 비행 중 공+트레일): aim 5,761→0 · 3,099→0 · 7,157→0 · gauge 2,607→0 · 3,099→0 · 3,962→0 · flight 1,968→0 · 1,366→0 · 1,194→0 px² · 결과(844×390) 2,118→0 · 인플레이 390 팝업 1,003.6→0 · 844 1,765.9→0 · 1280 1,615.2→0 px². <code>flow66</code>: 실제 tick 4구×2해상도 — 비행/조준 중 결과 칩·힌트 표시 0 · 말풍선 2+ 동시 0 · contact 0ms 숨김(before true/true → after false/false) · 단일 슬롯 4단계 통과. <code>game66</code>: 바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱 <b>before==after(최종 기록·releaseThrow·trace)</b> · <code>verify17_fly.py</code> 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · <code>new THREE.</code> 0줄.",
      "<b>절대 보호 확인</b> — 타격 타이밍 링·게임 스윙/수비 UI · 65차 비포스/포스 판정(<code>isForceOutAt</code> · <code>TAG_OUT_RADIUS = 3.0</code>) · 59~64차 움직임(poses-anim 무변경) · 55차 ABS 원(노랑/초록 · <code>9.4 * ms</code> 동일 반지름 · 번호 표시) · 54차 체력/불펜 교체 모두 무변경.",
      "<b>백업·릴리스</b> — 기존 <b>v0.62-stable</b>(87687a3) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_66th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.63-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.62", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>⚾ 65차(v0.62) — 비포스 주자 송구 아웃 버그 수정: 2루 주자가 3루 근처에도 안 왔는데 3루 송구하면 '자동 아웃'</b> — 사용자 원문 \"수비 할때 2루에 있던 아이가 타자가 땅볼로 친거 3루로 던지면 그냥 아웃 되는데 이 버그 없애줘\". 변경 파일은 <code>engine/fielding-play.js</code>·<code>engine/rtts-defense.js</code> 두 곳(판정·콜아웃만), 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄).",
      "<b>① 원인 — 송구 도착 판정이 포스와 태그를 구분하지 않았다</b> — <code>resolveThrowArrival</code> 의 주자 목록(<code>r.dest === tb</code>)에서 <b><code>r.cur &lt; tb</code> 이기만 하면 무조건 <code>outRunner</code></b> 로 찍었습니다. 그래서 1루가 비어 있는 2루 주자(비포스·태그 플레이)가 3루로 뛰기만 하면, 아직 2루에 서 있거나 <code>retreat</code> 중이거나 3루에서 10~25m 떨어져 있어도 아웃이었고, 중계도 <code>_forceOut === false</code> 인데 <b>\"태그 아웃! 3루 송구 아웃!\"</b> 로 나갔습니다. 1·2루(포스)면 정상 포스 아웃이었지만, 포스 여부와 상관없이 아웃이 났습니다.",
      "<b>② 수정 — 포스 아웃은 '강제 진루 주자가 바로 그 다음 베이스로 향할 때'만(<code>isForceOutAt</code>)</b> — 타자주자는 1루에서만 포스(<code>r.isBatter &amp;&amp; tb === 1</code>), 내야 주자는 <b>타구 시점 강제 진루(<code>forcedAtPlay[r.orig-1]</code>) 이고 향하는 베이스가 바로 그 다음 베이스(<code>tb === r.orig + 1</code>)일 때만</b> 포스입니다(1루 주자가 3루를 노려도 <code>forcedAtPlay[0]</code> 이 true 라 3루는 태그 플레이 — <code>orig &lt; tb</code> 만 보면 오판). 타자주자가 1루에서 이미 아웃(<code>play.batterOut</code>)되면 뒤 주자들의 포스도 풀립니다. 1루가 빈 2루 주자의 3루 · 3루 단독 주자의 홈 · 타자주자의 2루 도전은 모두 태그 플레이입니다.",
      "<b>③ 비포스 주자 — 태그 거리 3.0m 안에서 실제로 뛰고 있을 때만 아웃, 아니면 세이프·귀루</b> — <code>TAG_OUT_RADIUS = 3.0</code>m(기존 <code>beginThrow</code> 의 ETA 여유 0.30초 × 10.3m/s ≈ 3.1m 와 같은 물리적 기준). 송구 도착 순간 주자가 <b><code>state === \"run\"</code> 이고 베이스(글러브)에서 3.0m 이내</b>일 때만 태그 아웃, 그 밖(아직 2루에 서 있음 · <code>lead</code>/<code>hold</code>/<code>retreat</code> · 멀리 있음)은 <b>아웃 없이 세이프 후 직전 베이스로 귀루</b>(<code>retreat</code>, 야수선택으로 타자주자는 살아남음). 귀루할 베이스가 뒤 주자에게 막혀 있으면(2루 주자의 3루 귀루 + 타자주자가 이미 2루에 안착·2루로 향하던 중) 뒤 주자를 직전 베이스로 물려 두 주자가 같은 베이스에 겹치지 않게 했고, 아직 1루도 못 밟은 타자주자는 1루에서 멈춥니다.",
      "<b>④ RTTS 콜아웃·중계도 상황에 맞게</b> — 비포스 귀루: 콜아웃 <b>\"세이프! 3루 포스 없음 · 2루 귀루\"</b> · 중계 <b>\"포스 플레이가 아닙니다! 3루에는 태그가 없어 세이프 — 주자가 2루로 돌아갑니다.\"</b> · 주자가 애초에 향하지 않는 베이스(2루 주자만 있는 땅볼에서 3루 등)로 던지면 <b>\"세이프! 3루 포스 없음 · 세이프\"</b>(기존엔 콜아웃 없음). 태그 아웃 후 1루 중계는 <b>\"태그 아웃! 3루 아웃 · 1루 중계!\"</b>, 포스 아웃 중계는 기존 <b>\"포스 아웃! 3루 아웃 · 1루 중계!\"</b>. 직접 베이스를 밟는 포스(<code>rttsHoldBagOut</code>)는 이미 '다음 베이스 + 강제 진루'만 보았고, <b>타자주자가 1루에서 먼저 아웃됐으면(<code>batterOut</code>) 이후 베이스를 밟아도 포스 아웃되지 않게</b> 보강했습니다.",
      "<b>🔬 검증(<code>tmp/task65/verify65.py</code> · <code>probe65.py</code> 33 시나리오 before/after · <code>probe65_flow.py</code>·<code>probe65_flow2.py</code> RTTS 실제 흐름)</b> — 33개 중 <b>18개는 before(v0.61)와 완전 동일</b>합니다: 1·2루→3루 포스 아웃 · 만루→3루/홈 포스 아웃 · 2루 단독→1루 타자주자 포스 아웃 · 3루 2.0m 전 홈 태그 아웃 · 2루 2.0/2.9m 전 3루 태그 아웃 · RTTS 직접 밟기(2루 단독 3루 0아웃 · 1·2루 3루 1아웃 · 1루 단독 2루 1아웃) · RTTS 실제 1·2루→3루 '포스 아웃 + 1루 중계 → 병살'(before==after). 바뀐 것은 비포스 먼 주자 뿐: 2루 단독 3루 6m 전 → 3루 송구 <b>1아웃 → 0아웃</b>, 3루 단독 홈 9m 전 → 홈 송구 <b>1→0아웃</b>, 1·3루 홈 · 1루 주자가 3루 노리는 태그 · 타자주자 2루 도전(1루·0루) · 2루 주자 홈 도전 모두 <b>1→0아웃</b>, 2루 3.3m 전은 세이프로 바뀌고 2.9m 전은 태그 아웃 유지. <b>RTTS 실제 재현</b>: 2루 단독 + 땅볼이 내야를 통과(<code>dest=3</code>, 잡은 순간 3루 17.61m·송구 도착 순간 9.89m 전) → 3루 송구가 before <b>1아웃 \"태그 아웃! 3루 송구 아웃!\"</b> → after <b>0아웃 \"세이프! 3루 포스 없음 · 2루 귀루\"</b>, 주자 2루 귀루(hold) · 타자주자는 1루로 물러나 베이스 겹침 0. RTTS 수비에서 1루에서 타자를 먼저 아웃한 뒤 2루를 밟기: 2아웃 → <b>1아웃</b>(포스 해제).",
      "<b>회귀</b> — esprima 0 · <code>verify17_fly.py</code> 0 FAIL · pageerrors 0 · consoleErrors 0 · 실명 0건 · <code>git diff v0.61-stable..HEAD</code> 에 <code>new THREE.</code> 추가 0 · 전체 경기 스모크(<code>tmp/task65/game65.py</code> 바로 한 판 · 커리어 SS) 오류 0.",
      "<b>백업·릴리스</b> — 기존 <b>v0.61-stable</b>(770abdf) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_65th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.62-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.61", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🎞️ 64차(v0.61) — 새벽 움직임 자연화 최종 마감 & 종합 회귀·성능 검증</b> — 사용자 원문 \"한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게\" + \"특히 송구에 집중해서 해봐\". 59~63차 5라운드에 이어 마지막 마감 1건만 손봤습니다. 변경 파일은 <code>engine/poses-anim.js</code> <b>한 줄</b>(<code>wait_catch</code> 잔발 위상), 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄), 판정·물리·전환 무변경.",
      "<b>① <code>wait_catch</code> 잔발 — 발놀림 박자만 0.68배로 차분하게 (모양·진폭 그대로)</b> — 뜬공을 기다리며 제자리 잔발(<code>wait_catch</code>)은 7.6rad/s 위상으로 초당 2.4걸음을 밟아 무릎 각가속이 찼습니다(63차의 <code>softpos</code> 개선 뒤에도 kneeL 저크 <b>10,476</b>). 위상을 <b>0.68배(7.6 → 5.17rad/s, 초당 1.65걸음)</b>로만 늦춰 스텝을 덜 다급하게 — 발 들이 0.11m·앞뒤 0.17m·엉덩이 흔들림은 그대로입니다. 결과: <b>kneeL 10,476 → 2,784 (−73.4%)</b> · kneeR <b>7,699 → 3,168 (−58.9%)</b> · 시나리오 최악 <b>10,476 → 3,168 (−69.8%)</b>, 58차(15,022) 대비 누적 <b>−78.9%</b>. IK 최대 도달거리도 0.8613m(다리 0.8882m, 클램프 미접촉) 그대로입니다.",
      "<b>② 59~64차 누적 총정리(58차 v0.55 → 64차 v0.61, 60fps 실측)</b> — <b>송구</b> 23종 저크 합 <b>2,108,182 → 1,425,469 (−32.4%)</b> · 30개 시나리오 전체 합 2,998,352 → 1,654,892(−44.8%) · 송구 전환 경계 평균 최대 변위 0.512 → 0.203m(−60.4%) · 포수 도루 저지 릴리스 0.483 → 0.000m. <b>다이빙·태그</b> dive 283,603 → 62,085(−78.1%) · 기상 103,498 → 3,882(−96.2%) · 태그업 송구 211,962 → 24,331(−88.5%) · tag_slide 187,629 → 28,226(−85.0%). <b>달리기·슬라이딩·타자</b> 1루 주루 111,809 → 19,813(−82.3%) · 전력질주 114,275 → 23,976(−79.0%) · 추격(13.5rad/s) 132,527 → 18,644(−85.9%) · 슬라이딩 26,533 → 6,042(−77.2%) · 타석 입장 20,670 → 4,378(−78.8%) · 배트플립 60,360 → 19,319(−68.0%) · 회수 55,630 → 32,718(−41.2%) · 잔발 15,022 → 3,168(−78.9%). <b>투수·포수</b> 회복 합계 −49.9% · 프레이밍 −49.0% · 코스 스윕 −60.1%.",
      "<b>③ 10개 KBO 구장 부하·누수 감사 (<code>tmp/task64/park64.py</code>)</b> — 10개 구장(광주·잠실 LG·잠실 두산·대구·수원·인천·사직·대전·창원·고척)을 <b>2회 순환(20회 전환)</b>하며 <code>renderer.info</code> 실측: <b>geometries·textures·calls·triangles·nodes·drawables 20회 내내 구장별 완전 동일(누수 0건)</b>. 최대 부하는 광주-기아 챔피언스 필드 <b>calls 189 · triangles 117,948</b>, 최소는 고척 스카이돔 <b>168 · 115,480</b>. 프레임 비용 1.0~4.1ms(헤드리스·1024×640) · 셰이더 프로그램은 첫 순환 45개에서 캐시된 2회차 <b>35개</b>로 안정(재컴파일·재생성 0).",
      "<b>④ 0-diff·회귀 최종 감사</b> — <code>probe64</code> 19 시나리오 중 <b>18개 비트 동일</b>(달라진 것은 <code>wait_catch_shuffle</code> 뿐) · ref 1,123키(<code>batterPoseAt</code> 15+201+18점 · <code>posePitcher</code> 0.000~0.850 851점 · <code>pitcherReleaseHand</code> · dive/tag_slide/throw/수신/대기 키) <b>전부 비트 동일</b> · <code>throw64</code> 30 시나리오 <b>30개 전부 동일</b> · <code>trans64</code> 31 시나리오 라벨 시퀀스 <b>100% 동일</b> · 송구 가드(<code>S.throwAnim&gt;0.70</code>) 캐시 259프레임 <b>최대 차 0.0</b> · 전체 경기 3종(바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱) 최종 기록·trace·<b>releaseThrow 39건 위치·속도 100% 동일</b> · <code>verify17_fly</code> 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · <code>new THREE.</code> 0.",
      "<b>⑤ 백업·릴리스</b> — 기존 <b>v0.60-stable</b>(7149e2f) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_64th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.61-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.60", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🎞️ 63차(v0.60) — 선수 움직임 자연화 5라운드: 주자 달리기 · 슬라이딩 · 타석 입장 · 홈런 배트플립/스웨거 · 회수 안정</b> — 사용자 원문 \"한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게\" + \"특히 송구에 집중해서 해봐\" (59~62차에 이어 5라운드 — 이번엔 59~62차 내내 0-diff 로 지켜 온 <b>주자·슬라이딩·타자 주변 동작</b>). 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄) · 변경 파일은 <code>engine/poses-anim.js</code> 한 곳(포즈 키·보간 곡선만), 판정·물리·<code>scene-sync.js</code>·<code>rtts-defense.js</code>·<code>rtts-chance-highlight.js</code> <b>무변경</b>.",
      "<b>① 주자 달리기(<code>run</code> · <code>evalRunPose</code>) — 무릎이 173° 로 고정됐다 풀리던 것 제거</b> — 달리다 보면 발이 몸에서 가장 멀어지는 순간 엉덩이→발 요구 거리가 IK 최대신전(0.888m)을 넘었습니다(<b>0.905~0.928m</b>). 그래서 무릎이 173° 로 클램프 고정됐다가 풀리며 <b>1프레임에 25~29°씩</b> 꺾였고(저크 <b>111,809 ~ 132,527</b>), 발을 들어올리는 <code>max(0,·)</code> 꺾임도 착지·이탈 순간 각가속도를 튀게 했습니다. ① 뒤로 차는 발은 <b>toe-off 전후에 뒤꿈치를 들어올리는 heel bump</b>(뒤꿈치 들기·발끝 내리기), ② 앞으로 내딛는 발은 보폭의 <b>80%</b>만 앞에 착지(스프린트의 착지점은 몸 아래 가까이), ③ 다리가 최대한 벌어지는 순간 엉덩이를 <b>필요한 만큼만(0~3cm)</b> 낮춰 요구거리를 <b>0.857m</b> 안으로, ④ <code>lift·back</code> 의 <code>max(0,·)</code> → <code>softpos</code>(C2). 결과: 1루 주루 <b>111,809 → 19,813 (−82.3%)</b> · 2루 전력질주 <b>114,275 → 23,976 (−79.0%)</b> · 귀루 <b>118,579 → 16,578 (−86.0%)</b> · 외야 추격(13.5rad/s) <b>132,527 → 18,644 (−85.9%)</b> · 느린 추격 44,907 → 4,390(−90.2%) · 투수 주루 120,892 → 16,811(−86.1%). 최대 요구거리 <b>0.928 → 0.857m</b> · 무릎 최대 신전 <b>173.4° → 148.2°</b> · 엉덩이 상하 바운스는 2.9cm 로 유지, 발끝 들림(pitch)은 0.48 → 0.76rad.",
      "<b>② 슬라이딩(<code>slide</code>) — <code>kf</code> → <code>kfS</code> + 기립·진입을 어깨 기준 상대벡터로</b> — 실제 2루 슬라이딩은 베이스 3.8m 를 <b>0.31~0.36초</b>에 지나가 한 키 구간이 2~3프레임뿐이라, 키마다 기울기가 0 으로 멈칫하는 <code>kf</code> 가 그대로 프레임 저크가 됐습니다(0.5초 26,533 · 실속도 0.31초 <b>39,896</b>). 전 채널을 <code>kfS</code>(PCHIP)로 바꾸고 <code>hipY·lean</code> 키를 고르게 재배치, 무릎 힌트는 단위벡터로 정규화해 방향 회전을 0.00→0.18→0.36→0.72 로 분산. <b>기립(rise)</b>은 기존에 기립 전 어깨로 계산한 손을 idle 손으로 직선 보간해 중간 프레임에서 팔이 0.5726m(팔 길이 0.5688m)까지 늘어나 팔꿈치가 172.7° 로 고정됐다 풀리던 것을(저크 24,486), 몸통을 먼저 섞고 어깨는 최종 몸통에서 계산하며 손은 <b>어깨 기준 상대벡터</b>로 블렌드(도달거리 0.535↔0.551m 사이, <b>최대 0.5536m</b>). <b>진입(run→slide)</b>도 직선 보간이 손을 어깨 앞으로 지나가게 해 팔꿈치가 51°까지 접혔다 펴지던 것을 <b>방향·길이 분리 블렌드</b>로 바꿨습니다. 결과: 슬라이딩(0.5초) <b>26,533 → 6,042 (−77.2%)</b> · 실속도 0.31초 <b>39,896 → 14,251 (−64.3%)</b> · 0.358초 23,591 → 9,495(−59.8%) · 기립 <b>24,486 → 7,616 (−68.9%)</b> · 실전 진입 37,458 → 20,828(−44.4%).",
      "<b>③ 타석 입장·퇴장(<code>run</code> <code>carryBat</code>) · <code>wait_catch</code> 잔발</b> — 같은 달리기 개선이 그대로 적용돼 배트 들고 걸어 들어오는 타석 입장 <b>20,670 → 4,378 (−78.8%)</b>, 고개 숙이고 걸어 나가는 퇴장 33,840 → 5,201(−84.6%). 뜬공을 기다리며 제자리 잔발(<code>wait_catch</code>)도 발 들기 <code>max(0,±cos)</code> 와 <code>|sin|</code> 엉덩이 흔들림을 <code>softpos</code>/매끄러운 절댓값으로 → <b>15,022 → 10,476 (−30.3%)</b>.",
      "<b>④ 홈런 배트플립·스웨거(<code>poseBatter</code> isFlip · <code>batterWalk</code>) — 팔이 닿지 않는 곳을 가리키고 있었다</b> — 배트를 하늘로 젖히는 정점 손 위치 [0.34, 1.94, 0.32] 와 가리키는 손 [0.34, 1.88, 0.30] 이 어깨→손 <b>0.70m / 0.66m</b> 로 팔 길이(0.57m) 밖이라, 위로 차는 동안 클램프 경계를 넘나들며 팔꿈치가 174° 고정·급변하고 내리는 순간(elbowR <b>60,360</b>) 0.2초에 각도가 무너졌습니다. 방향은 그대로 두고 두 손을 <b>오른 어깨에서 0.50m</b> 지점으로(최대 요구거리 <b>0.6737 → 0.5000m</b>). 스웨거 걷기는 끝(u→1, 1.65초)에서 속도 3.34m/s 가 한 프레임에 0 으로 끊겨 뚝 멈추던 것을 <code>2.45·u²(3−2u)</code>(양끝 속도 0, 총 이동 2.45m·도착 시각 그대로)로, 발 들기는 <code>softpos</code> 로. 결과 <b>배트플립 60,360 → 19,319 (−68.0%)</b> (elbowR 60,360 → 11,740), 스웨거 중 발·무릎 저크 21,871 → 16,625.",
      "<b>⑤ 회수 끝 안정(<code>batter_recover</code>) — 마지막 프레임의 팔·배트 튐 제거</b> — 회수가 끝나는 순간(rec→1) <code>sw→0⁺</code> 의 손·배트(로드 스탠스)와 <code>sw=0</code> 의 준비 자세가 <b>손 0.08m · 배트 방향 15°</b> 달라, rec 이 1 이 되는 프레임에 팔과 배트가 한 번에 튀었습니다(<b>batDir 저크 55,630</b> · batKnob 19,691). 마지막 20% 구간에서 준비 자세 손·배트로 블렌드해 이음새 제거 → 시나리오 최악 <b>55,630 → 32,718</b>(이제 최악은 역재생 중간의 elbowR, 끝 튐은 17,039 이하). 타자 장전 리듬(<code>batter_load</code> 113.8)과 서 있는 자세(0)는 원래 매끄러워 <b>변경 없음</b>.",
      "<b>🔬 검증(<code>tmp/task63/verify63.py</code> · <code>probe63.py</code> 19 시나리오 · <code>reach63.py</code> · <code>throw63.py</code> 30 · <code>trans63.py</code> 31 · <code>game63.py</code> 3종)</b> — 19개 시나리오 중 16개 최악 저크가 before 이하(악화 0개; <code>batter_load</code>·<code>batter_stand</code>·<code>batter_swing_from_load</code> 는 무변경 동일). IK 도달거리 실측: 달리기 다리 0.928 → 0.857m · 슬라이딩 기립 팔 0.5726 → 0.5536m · 슬라이딩 진입 다리 0.909 → 0.857m · 배트플립 팔 0.6737 → 0.5000m (클램프 0.998 미접촉).",
      "<b>🔒 0-diff 검증</b> — <code>batterPoseAt</code> 15점(컨택 0.42 포함)·격자 201점·loadAmt 0/1 각 9점 <b>비트 동일</b> · <code>posePitcher</code> a 0.000~0.850 0.001 격자 851점 · <code>pitcherReleaseHand</code> 비트 동일 · dive·diveReady·tagUp·tag_slide·throw 8점·throw_seated·receive_glove·ready·ready_field·idle 키 <b>전부 비트 동일</b> · <code>throw63</code> 30 시나리오 중 <b>28개 완전 동일</b>(달라진 것은 <code>slide_sp_0_1</code> 26,533→6,042 · <code>run_stride100_fps60</code> 58,217→5,882 둘 뿐 — 송구·땅볼송구·앉아서송구·특수송구·다이빙·태그 슬라이드·포수 토스 0-diff) · <code>trans63</code> 31개 시나리오 자세·상태 라벨 시퀀스 <b>100% 동일</b> · 송구 가드 구간(<code>S.throwAnim&gt;0.70</code>) 캐시 259프레임 <b>최대 차 0.0</b> · 무릎 각 프레임 점프 합계 31/31 시나리오 감소(최대 점프 67.7→40.2°/frame) · 전체 경기 3종(바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱, 시드 60001) 최종 기록·trace·<b>releaseThrow 기록 39건 위치·속도 벡터 100% 동일</b> · <code>verify17_fly</code> 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건.",
      "<b>백업 완료</b> — 기존 <b>v0.59-stable</b>(ed9f001) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_63rd_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.60-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.59", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🎞️ 62차(v0.59) — 선수 움직임 자연화 4라운드: 다이빙·기상 무릎 IK 플립 제거 · 슬라이딩 태그 · 투수 회복 · 포수 프레이밍</b> — 사용자 원문 \"한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게\" + \"특히 송구에 집중해서 해봐\". 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄) · 변경 파일은 <code>engine/poses-anim.js</code> 한 곳(포즈 키·보간 곡선만), 판정·물리·<code>scene-sync.js</code>·<code>rtts-defense.js</code>·<code>rtts-chance-highlight.js</code> <b>무변경</b>.",
      "<b>① 다이빙(<code>dive</code>) — 무릎 IK 플립 제거</b> — 59~61차 내내 0-diff 로 남겨 둔 가장 큰 스파이크 <b>kneeL 저크 283,603</b>. 원인은 <code>dp</code> 0.435~0.755 구간에서 엉덩이→발 요구 거리가 <b>0.972m</b>(IK 한계 0.888m)까지 벗어나 무릎이 174° 로 클램프 고정되고, 클램프가 풀리는 <b>dp 0.78~0.87(무릎 스윙스루)</b>에서 무릎이 한 프레임에 0.4~0.6m(94°/frame) 튀던 것. 전 채널 <code>kf</code>(키마다 기울기 0 으로 멈칫) → <code>kfS</code>(PCHIP·키를 관통하는 C1) + <b>0.03 dp 격자 키</b>로 바꾸고, 손·발 목표를 도달거리 안(어깨→손 ≤0.53m · 엉덩이→발 ≤0.82m — 실측 최대 신전도 0.93, 클램프 0.998 미접촉)으로 다시 썼습니다. 좌무릎 힌트는 축을 관통하지 않고 바깥(−x)으로 돌아 올라가는 경로(0.74→0.95)로. 결과 <b>dive 최악 저크 283,603 → 62,085 (−78.1%)</b>, 최악 각속도 <b>79.0 → 22.0°/frame</b> · 느린 다이빙 194,201 → 46,448(−76.1%) · 다이빙 스톱(0→0.74) 112,759 → 48,453(−57.0%). 실제 경기 <code>trans62</code>: RTTS 유격수 다이빙 기상 f49~f51 무릎 1프레임 이동 <b>0.411 / 0.319 / 0.592 m → 0.123 / 0.158 / 0.188 m</b>, 무릎 각가속 94.5 → 30.4°/frame.",
      "<b>② 다이빙 기상 분기(<code>diveReady</code>·<code>tagUp</code>) — 하드코딩 lerp → 현재 dp 에서 이어받는 C1 블렌드</b> — 예전에는 1.00(또는 1.10) 키 값을 상수로 박아 두고 <code>lerp</code> 했는데, 새 <code>kfS</code> 곡선에서는 그 상수와 실제 곡선이 어긋나 기상 시작(1.02·1.10)과 끝(1.35·1.55)에서 기울기가 끊겼습니다. 손·글러브·머리를 <b>현재 dp 값에서</b> 가중 <code>smooth</code>(양끝 기울기 0 → C1)로 블렌드하고, 태그업 송구는 1.10→1.20 기본 곡선 → 전용 <code>kfS</code> 경로(끝 1.55 = throw arm 0 gather)로 잇습니다. <b>기상(0.42s 선형) 140,411 → 19,137(−86.4%) · 기상 ready 47,465 → 20,224 · RTTS 기상(0.96s ease) 103,498 → 3,882(−96.2%) · ready 88,773 → 3,830 · 태그업 송구 211,962 → 24,331(−88.5%) · 태그업 1.0→1.55 스윕 226,938 → 49,262(−78.3%)</b>.",
      "<b>③ 슬라이딩 태그(<code>tag_slide</code>) — 글러브 강하를 두 배로 나누고 오른팔이 어깨에 겹치던 자세 교정</b> — 글러브가 0.88m 를 <b>0.09초</b>에 내리찍으며(0.22 sp) 손 요구 거리 0.66m 로 팔꿈치가 174° 고정 → <b>elbowL 저크 187,629</b>. 스윙을 0.00→0.14→0.30→0.46 sp(0.19초)로 나누고 손 목표를 도달거리 안(최대 0.544m)으로 당겼습니다. 오른손은 어깨에서 0.10m(팔꿈치 힌트 정렬 0.04 — 사실상 퇴화)까지 붙어 있던 것을 몸 앞 0.22~0.32m 로 유지. <b>tag_slide 최악 저크 187,629 → 28,226 (−85.0%)</b> (이제 최악은 kneeL). 시작·끝 자세(<code>receive_glove</code>)는 그대로.",
      "<b>④ 투수 팔로우스루·회복(<code>posePitcher</code> a&gt;0.85) — <code>kfP()</code></b> — <code>a ≤ 0.85</code>(셋업·와인드업·<b>릴리스 0.80</b>)는 기존 <code>kf</code> 그대로(비트 동일), 0.85~0.88 은 <code>smooth</code> 가중 블렌드, 그 위는 <code>kfS</code>. 회복 1.32→2.20 구간 저크 합 <b>91,323 → 45,783 (−49.9%)</b>, 최악 <b>18,661 → 14,664</b>(kneeR @1.467). 팔로우스루(0.80→1.32)는 56,526 → 54,967(−2.8%) — 최악 elbowR(a 0.884)은 <b>팔꿈치가 146°→79° 로 4프레임에 펴지는 a 0.80~0.86 키 구간</b>이 0-diff 보호 대상(a≤0.85)이라 그대로 둡니다.",
      "<b>⑤ 포수 프레이밍·블로킹(<code>poseCrouch</code>)</b> — 프레이밍 후 <code>relax</code> 를 선형 <code>clamp((e−0.64)/0.24)</code> → <code>smooth(0.64, 0.88)</code>, 코스 높이에 따른 상체 <code>hiP · loP</code> 를 <code>clamp</code> 램프 → <code>smooth</code> 램프(양끝 0/1 동일), 스트라이크아웃 반환 토스 팔 <code>tossArm</code> <code>kf</code> → <code>kfS</code>. 미트 목표가 경계(gy 0.96·0.70)를 지날 때 몸통·어깨가 툭 튀던 것 제거: <b>코스 스윕 79,509 → 31,723(−60.1%)</b> · 포구 프레이밍 5,402 → 2,753(−49.0%) · 낮은 공 2,466 → 1,146(−53.5%) · 뜬공 포구 1,860 → 1,148 · 파울 반응 19,648 → 17,253(−12.2%) · 토스 12,345 동일.",
      "<b>🔬 검증(<code>tmp/task62/verify62.py</code> · <code>probe62.py</code> 21 시나리오 · <code>throw62.py</code> 30 · <code>trans62.py</code> 31 · <code>game62.py</code> 3종 · <code>reach62.py</code>)</b> — 21개 시나리오 전부 최악 저크가 before 이하(악화 0개). 0-diff: <code>batterPoseAt</code> 15점(컨택 0.42) · <code>posePitcher</code> <b>a 0.000~0.850 0.001 격자 851점</b> · <code>pitcherReleaseHand</code> 비트 동일 · 다이빙 인계 키(1.35 wait_catch · 1.55 throw arm 0) 최대 차 1.1e-16m(부동소수 잔차) · <b>송구 시나리오 30개 중 26개 완전 동일</b>(달라진 4개는 dive·dive 태그업·tag_slide·포수 토스 뿐) · <code>trans62</code> 31개 시나리오 자세·상태 라벨 시퀀스 100% 동일 · 송구 가드 구간(<code>S.throwAnim&gt;0.70</code>) 캐시 259프레임 <b>최대 차 0.0</b> · 전체 경기 3종(바로 한 판 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱, 시드 60001) 최종 기록·trace·<b>releaseThrow 기록 39건 위치·속도 벡터 100% 동일</b> · <code>verify17_fly</code> 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건.",
      "<b>백업 완료</b> — 기존 <b>v0.58-stable</b>(fff9dbc) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_62nd_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.59-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.58", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🎞️ 61차(v0.58) — 선수 움직임 자연화 3라운드: 송구 전환 블렌딩(포구·스쿱→송구→대기/이동 1프레임 스냅 제거)</b> — 사용자 원문 \"한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게\" + \"특히 송구에 집중해서 해봐\". 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄) · 변경 파일은 <code>engine/scene-sync.js</code>·<code>engine/rtts-defense.js</code> 두 곳(자세 전환 시각 전용), <code>engine/poses-anim.js</code>·판정·물리·<code>rtts-chance-highlight.js</code> <b>무변경</b>.",
      "<b>① 자세 전환 cross-fade (야수 7명 · <code>syncFielders</code>)</b> — 직전 프레임의 로컬 포즈 스냅샷(<code>rig._localPose</code>)에서 새 자세로 짧게 이어 줍니다(시각 전용 — 로컬 포즈 값만 보간, 루트 이동·회전 <code>drawYaw</code>·판정·물리 불변). 포구(<code>receive_glove</code>·<code>wait_catch</code>·<code>dive</code>) 0.10초 · 대기/이동(<code>ready</code>·<code>run</code>·<code>ready_field</code>·<code>idle</code>·<code>hold</code>·<code>caught</code>) 0.12초 · <b>송구 윈드업 진입</b>(<code>throw</code>·<code>ground_throw</code>·<code>throw_seated</code>)은 <b>초반 0.08~0.12초만</b>(윈드업 시간의 62% · seated 45% 상한) · <b>달리기 중(run, 실제 속도>0.20m/s)엔 상체·팔만</b> 잇고 다리는 새 달리기 사이클(17차 '다리 얼어붙은 이동 0' 규칙 유지). 기존 전용 fade(<code>_ftSnap</code> 팔로스루 종료 0.30초 · <code>_wcSnap</code> 포구 대기)가 켜진 프레임에선 그쪽이 우선하며, <code>ground_throw</code> 진입의 <code>scoopEntry</code>(직전 프레임 재귀 블렌드)와 겹칠 땐 이중 보간을 피하려고 fade 구간에 <code>entry=0</code>.",
      "<b>② 릴리스 가드(0-diff 안전장치)</b> — 윈드업 끝 <b><code>S.throwAnim &gt; 0.70</code></b> 구간에서는 전환 fade를 시작하지도 유지하지도 않습니다(진행도 62%·45% 상한이라 가드에 닿기 전에 <code>fadeW=1</code> 로 자연 종료). 그래서 <code>releaseThrow</code> 가 읽는 마지막 윈드업 프레임의 <code>_handW</code>/<code>_gloveW</code> 가 그대로이며, <code>poses-anim.js</code> 의 59차 보간 엔진(<code>kfS</code>/<code>kfGw</code>, p∈[0.74,1) 가드)도 손대지 않았습니다.",
      "<b>③ RTTS 포수(<code>syncRttsCatcherActive</code>)</b> — 같은 규칙의 윈드업 진입·포구·대기·이동 cross-fade에 더해, <b>팔로우스루 종료 → ready/run 복귀 0.20초 cross-fade</b>(<code>_ftSnap</code>)를 새로 넣었습니다(기존엔 팔로우 종료 순간 한 프레임에 튀었음). 포수 달리기에도 <code>fadeLegs</code> 규칙을 적용.",
      "<b>🔬 검증 수치(<code>tmp/task61/trans61.py</code> — 실제 <code>syncFielders</code>+<code>syncRttsCatcherActive</code> 31개 시나리오, 60fps 프레임 격자, 자세 전환 경계 712건 × 손·글러브·팔꿈치·무릎·몸통·머리·루트 + 팔꿈치·무릎 관절각)</b> — 경계 포함 0.15초 창 최대 프레임 변위 평균 <b>0.512m → 0.203m (−60.4%)</b>, 0.02m 이상 유의미 개선 <b>664건</b>. 대표값(경계 첫 프레임 변위 → 9프레임 창 최대): RTTS 땅볼 hold→ground_throw <b>0.133→0.005m</b>(창 0.528→0.373) · RTTS 땅볼 ready_field 포구 0.672→0.007 · RTTS 땅볼 ready_field→ready(hold) <b>0.503→0.002</b> · RTTS 다이빙 후 앉아서 송구 진입 <b>0.780→0.028m</b> · AI 다이빙 캐치 태그업 송구 진입 <b>0.700→0.041m</b>(창 0.700→0.102) · 2루수 정렬 대기→<code>receive_glove</code> <b>1.044→0.016m</b> · 뜬공 대기 <code>wait_catch</code>→다이빙 <b>1.482→0.230m</b> · <code>wait_catch</code>→<code>ready_field</code> 1.438→0.011 · 달리기→<code>ready_field</code> 0.78→0.26m · <code>ready_field</code>→<code>run</code> 0.67→0.13m. 창 최대값이 조금이라도 늘어난 경계는 7/712건으로 최대 +0.058m(기존 포즈 내부 스파이크가 fade로 1프레임 뒤로 밀린 수준 — 외야 땅볼 <code>ground_throw</code> 팔꿈치 스파이크 0.484→0.543 · 0.465→0.503 등, 진입 첫 프레임 자체는 0.19→0.19 · 0.32→0.32 로 이미 부드러워 변화 없음).",
      "<b>🔒 0-diff 검증</b> — <code>poses-anim.js</code> 무변경(<code>batterPoseAt(0.42)</code>·<code>posePitcher(0.80)</code>·키 포즈 자동 동일) · <b>가드 구간(<code>S.throwAnim&gt;0.70</code>) 손 캐시 259프레임 비교: 254프레임 비트 동일 · 5프레임(시나리오 1개)만 최대 2.6e-8m</b>(=0.000000026m, 송구 중 관전 야수가 그려진 공을 바라보는 <code>drawYaw</code> 미세 변화) · 전체 경기 3종(game61 — 바로 한 판 타격 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱, 시드 60001, windup 매 틱 render 로 <code>_handW</code> 실제 갱신) <b>최종 스코어·히트·아웃·trace 100% 동일 · releaseThrow 기록 39건(overhand·threequarter·shortarm·sidearm·running·toss) 위치·속도 벡터 비트 동일</b> · <code>verify17_fly</code> 0 FAIL(다리 정지 0프레임, legD 최대 스파이크도 1.296→0.908로 감소) · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건.",
      "<b>백업 완료</b> — 기존 <b>v0.57-stable</b>(bfdc112) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_61st_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.58-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · 변경 파일 SHA-256 일치."
    ]
  },
  {
    v: "v0.57", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🎞️ 60차(v0.57) — 선수 움직임 자연화 2라운드: 송구 집중 2차(앉아서 송구 코크 궤적 · 점프송구 · 사이드암/러닝/숏암 팔 경로 · 땅볼 피벗 스텝)</b> — 사용자 원문 \"한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게\" · 추가 지시 \"특히 송구에 집중해서 해봐\". 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(<code>new THREE.</code> 0줄) · 변경 파일은 <code>engine/poses-anim.js</code> 한 곳(포즈 키·궤적만), 판정·물리·scene-sync·rtts-chance-highlight <b>무변경</b>.",
      "<b>① throw_seated(앉아서 송구) — 가슴 앞→어깨 뒤 코크가 어깨 옆을 직선으로 지르던 궤적을 호(arc)로</b> — <code>handR</code> 키 [0.34]→[0.45] 사이 0.9m 직선 스윕이 어깨 바로 옆을 지나며 팔꿈치가 <b>32°까지 접혔다가</b> 다시 펴지던 것(sp 0.36 elbowR 저크 <b>88,604</b>). 어깨를 축으로 반경 0.55→0.38m slerp 호 키 <b>0.360·0.380·0.400·0.420·0.440·0.460·0.480·0.500</b>(smootherstep 각도, 0.34→0.50 으로 창을 0.16 늘림)로 교체 → 몸 오른쪽 옆을 돌아 올라가 팔꿈치가 0.38~0.52m 반경을 유지. 함께 <code>hipY</code>·<code>lean</code> 초반 기상 키를 분산([0.10,0.29]·[0.20,0.37]·[0.32,0.415] / [0.08,1.05]·[0.17,0.74]·[0.30,0.44])하고 왼발 스윙 <code>footL</code> 을 높이 0.16m 아크 12키로(흙 위 0.09~0.27m). 결과: 시나리오 최악 <b>88,604 → 56,255 (−36.5%)</b> (elbowR 은 45,941).",
      "<b>② ground_throw 점프(땅볼) — 공중 접기 보강 + 점프 팔 경로 최소 클램프 포화 완화</b> — 공중에서 <code>footL/footR</code> 추가 접기 <code>0.26 → 0.31</code>(왼무릎이 172° 완전 신전 경계를 넘나들며 8만 저크 → 경계 아래로) · 점프 팔 키 <code>jR[0.52]</code> [0.160,0.120,−0.160] → <b>[0.212,0.159,−0.212]</b>(어깨→손 0.34m 최소 클램프에 3프레임간 포화되며 팔꿈치가 멈칫하던 것 완화). ground_fast_jump 최악 <b>80,704 → 68,321 (−15.3%)</b>.",
      "<b>③ 사이드암·러닝 <code>THROW_SIDE_RELR[0.46]</code></b> — [0.480,0.010,−0.170] → <b>[0.440,0.010,−0.156]</b>(최대 도달 0.521→0.48m, 팔 신전 경계 0.552m 안쪽으로) → throw_sidearm <b>32,331 → 22,760 (−29.6%)</b> · throw_running elbowR 35,408 → 25,224(시나리오 최악은 kneeL 45,729 그대로).",
      "<b>④ 숏암 <code>THROW_SHORT_RELR[0.30]·[0.36]</code></b> — [0.189,−0.087,0.122] → <b>[0.216,−0.099,0.139]</b>(|rel| 0.24→0.28m) · [0.150,0.060,−0.020] → <b>[0.230,0.094,−0.030]</b>(0.16→0.25m, 팔꿈치 37°까지 접힘 완화) → throw_shortarm <b>44,826 → 38,847 (−13.3%)</b> (이제 최악은 elR).",
      "<b>⑤ ground_throw 오른발 스텝</b> — <code>footR</code> 0.48·0.56 두 키를 0.46·0.50·0.54·0.58 4키 아크로 → 빠른 피벗(윈드업 0.26s) kneeR <b>113,476 → 111,117 (−2.1%)</b> (나머지는 0.26s 타임라인 자체의 속도).",
      "<b>🔬 검증(<code>tmp/task60/verify60.py</code> · <code>probe60.py</code>)</b> — 송구 23종(probe 고유 이름) 프레임 간 최대 저크(관절각·관절위치 3차 차분 @60fps) before→after: throw_seated <b>88,604 → 56,255</b> · throw_sidearm 32,331 → 22,760 · throw_shortarm 44,826 → 38,847 · ground_fast_jump 80,704 → 68,321 · ground_fast_3q_dur26 113,476 → 111,117 · 나머지 18종 <b>변화 0</b>(가드 구역 안). 비송구 6종(dive·slide·tag_slide·run·catcher_crouch_toss) <b>완전 0-diff</b>.",
      "<b>📌 남은 구조적 한계(61차 안건)</b> — 59차가 넣은 <b>릴리스 가드</b>(p∈[0.74,1.0) 손 좌표를 58차 kf 와 비트 동일 고정) 안의 프레임은 그 곡선을 그대로 써야 해서 <b>ground_fast_sidearm elbowR 107,039(@gp 0.985)</b> · <b>throw_toss elbowR 98,534(@p 0.980)</b> · throw_flip elbowL 76,744 · ground_fast_3q/of elbowR 65,147 · ground_slow elbowR 58,171 은 60차에서 <b>바꿀 수 없었습니다</b>(그 프레임이 실제 릴리스에 쓰이는 p_prev=1−r/윈드업 구간이라 조금만 바꿔도 <code>releaseThrow</code> 물리 벡터가 달라짐 — 전체 경기·가드 스윕 100% 동일로 확인). 시나리오별 '가드 구역 저크 하한'은 <code>tmp/task60/REPORT-floor.md</code>.",
      "<b>🔒 0-diff 검증</b> — 가드 구간 p∈[0.74,1.0)(seated sp≥0.67) 손 좌표 0.001 간격 스윕 before/after <b>전 시나리오(23종) 비트 동일</b> · 타격 <code>batterPoseAt</code>(15점, 컨택 0.42 포함)·투구 <code>posePitcher</code>(10점, 릴리스 0.80 포함)·<code>pitcherReleaseHand</code>·키 포즈 27/27 비트 동일 · 전체 경기 3종(game60 — windup 단계 매 틱 <code>render</code> 로 rig <code>_handW</code> 를 실제 갱신해 송구 포즈에서 나온 공 위치로 비교: 바로 한 판 타격 11,360틱 · 커리어 SS 2,261틱 · 커리어 P 9,891틱, 시드 60001) <b>최종 스코어·히트·아웃·trace 100% 동일 · releaseThrow 기록 39건(overhand·threequarter·shortarm·sidearm·running·toss, 직전 arm 0.909~1.0) 위치·속도 벡터 비트 동일</b> · <code>verify17_fly</code> 0 FAIL · 부팅 pageerrors 0 · consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.56-stable</b>(c7dd60a) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_60th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.57-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · SHA-256 일치."
    ]
  },
  {
    v: "v0.56", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>🎞️ 59차(v0.56) — 선수 움직임 자연화 1라운드: 송구 모션 C1(PCHIP) 보간 + 중간 키프레임 보강(야수·포수·주자)</b> — 사용자 원문 \"한번 밤새 애들 움직임에 프레임 추가해볼래? 다 자연스러워지게\" · 추가 지시 \"특히 송구에 집중해서 해봐\". 새 3D 메시·머티리얼·드로우콜 <b>0 추가</b>(순수 보간 곡선·키프레임만).",
      "<b>① 보간 엔진 — 키마다 멈칫하던 kf() → PCHIP(kfS) C1 연속 + 릴리스 가드</b> — <code>engine/poses-anim.js</code>. 기존 <code>kf()</code> 는 키 구간마다 smoothstep(양끝 기울기 0)이라 빠른 동작에서 키마다 <b>감속→재가속('멈칫')</b> 이 생겼습니다. 송구 계열(<code>throw</code>·<code>ground_throw</code>·<code>throwSpecialPose</code>·<code>throw_seated</code>)의 비-가드 채널을 <code>kfS()</code>(단조 3차 에르미트, 키를 관통)로 교체하고, 판정·물리에 쓰이는 <b>릴리스 프레임 손 위치</b>를 만드는 채널만 전용 가드 <code>kfG/kfGs/kfGu</code> 로 보간했습니다 — <code>p ≤ 0.50</code> kfS → <code>0.50~0.74</code> smooth 블렌드 → <b><code>0.74 ≤ p &lt; 1.00</code> 기존 kf 와 비트 단위 동일</b> → <code>p ≥ 1.00</code>(릴리스 뒤) kfS. 최악 조건(dt 상한 0.05s × 최단 윈드업 ≈0.20s)에서도 릴리스 직전 프레임 진행도 ≥ 0.753 → <b>releaseThrow 의 dist·tt·발사각 0-diff</b>.",
      "<b>② 송구 팔 궤적 — cock 가슴→어깨 뒤 스윙을 '호(arc)'로 분산 + 팔꿈치 폴(eHintR) 특이점 제거</b> — 인필드 3/4: 0.16~0.34 사이 0.53m 직선 스윕을 반경이 거의 일정한 slerp 호 키(0.22·0.28)로 나누고 시작을 0.10 부터 이지인. 아웃필드 오버핸드 0.14~0.30(0.193·0.247 키), 숏암 0.24~0.36(0.30 키), 사이드암 0.16~0.30(0.23 키), 점프 스로우 0.22~0.36(0.29 키)도 같은 방식. 인필드/오버핸드 <code>eHintR</code> 은 팔 방향과 거의 평행(정렬 sin 0.22~0.27)하던 구간을 팔을 따라 도는 폴 키(0.12·0.20·0.27·0.36·0.48·0.60)로 재설계 → 정렬 sin <b>0.81~0.93</b>.",
      "<b>③ ground_throw(땅볼 줍기→스텝→송구)</b> — 왼발 착지가 0.76→0.80(약 1프레임)에 내려꽂히던 것을 <b>0.73→0.77→0.81→0.86</b> 3~4프레임 체중 이동으로 분산(오른발 스텝·<code>footPitchL</code>·<code>hintL</code> 무릎 폴 회전도 분산). 점프 스로우(땅볼)는 뜬 구간에 다리를 살짝 더 접어(<code>footL +0.18→+0.26</code>) 무릎이 완전 신전 경계(0.889m)를 넘나들며 튀던 것 제거. toss/flip 은 <code>kfGu(u)</code> 가드.",
      "<b>④ throwSpecialPose(언더핸드 토스·글러브 플립) · throw_seated(앉아서 송구)</b> — 토스 왼손(글러브)이 가슴 앞→등 뒤로 0.14~0.50 에 꺾여 가던 것을 slerp 호 키(0.23·0.32·0.41)로, 플립 글러브 손도 0.18~0.36 에 중간 키(0.27). 앉아서 송구는 sp=0(다이빙 스키드 끝)에서 시작 기울기를 낮추는 이지인 키(0.014) + 몸을 일으키며 공을 모으는 0.08~0.16 구간 손을 몸쪽으로 당겨 팔이 완전 신전 클램프 경계를 넘지 않게 조정(0.12 키 추가, 0.16·0.34 키 조정). 포수 도루 저지 송구는 같은 인필드 3/4 송구를 씁니다.",
      "<b>⑤ 포수 도루 저지 송구 전환부 1프레임 스냅 제거</b> — <code>engine/rtts-chance-highlight.js</code> <code>rttsStealCatcherPose</code>: 릴리스 순간 <code>armVal</code> 이 곧바로 1.35(팔로우스루 끝)로 튀었다가 0.34초 동안 1.0 으로 되감기던 것을 <b>1.0 → 1.35 정방향 팔로우스루</b>로 수정(첫 프레임 0.483m 스냅 → 0.000). <code>engine/scene-sync.js</code>: 도루 윈드업 첫 0.15초 동안 직전 크라우치 자세에서 가슴 gather 로 <b>cross-fade</b>(진입 첫 프레임 0.528m → 0.133m), 송구 종료 뒤 크라우치 복귀도 0.18초 cross-fade(0.731m → 0.074m). 시각 전용 — 판정·타이밍 불변.",
      "<b>🔬 검증 수치 — 프레임 간 최대 저크(관절각·관절위치 3차 차분, 60fps · <code>tmp/task59/probe59.py</code> before→after)</b> — 인필드 3/4(0.44s) elbowR <b>107,745 → 33,649 (−69%)</b> · 포수 도루 저지 elbowR 81,538 → handR 27,979 (−66%) · 인필드 퀵(0.26s) 89,797 → 51,333 (−43%) · 아웃필드 오버핸드 kneeL 117,972 → 92,639(−21%) · 러닝 kneeL 81,019 → 45,729(−44%) · 숏암 elbowR 63,709 → 44,826(−30%) · 사이드암 38,395 → 32,331(−16%) · 점프 63,368 → 56,911(−10%) · 플립 elbowL 132,174 → 76,744(−42%) · 토스 117,238 → 98,534(−16%) · 땅볼 fast 3/4 kneeL 94,905 → 65,581(−31%) · 땅볼 slow 70,475 → 59,132(−16%) · 땅볼 외야 124,728 → 65,581(−47%) · 땅볼 점프 110,186 → 80,704(−27%) · 앉아서 송구 kneeL 136,454 → elbowR 88,604(−35%). 땅볼 사이드암은 릴리스 가드 구역 값 그대로(107,039 = before 동일, 0-diff). <b>비송구 포즈(dive·tag_slide·slide·run·포수 toss)는 모든 채널 완전 동일</b>.",
      "<b>🔒 0-diff 검증</b> — 가드 구간 <code>p∈[0.74,1.0)</code> 손 좌표 0.001 간격 스윕 before/after 완전 동일 · 전체 경기 3종(바로 한 판 타격 15,599틱 · 커리어 SS 2,823틱 · 커리어 P 7,862틱, 시드 고정) <b>최종 스코어·아웃·이닝·플레이 상태 전이 trace 100% 동일</b> + <code>releaseThrow</code> 기록 24건(오버핸드·숏암·3/4·사이드암·토스)의 <b>릴리스 위치·속도 벡터 비트 단위 동일</b> · 타격 <code>batterPoseAt(0.42)</code>·투구 <code>posePitcher(0.80)</code>·<code>pitcherReleaseHand</code> 동일 · <code>verify17_fly.py</code> 0 FAIL · esprima 0 · pageerrors 0 · consoleErrors 0 · 실명 0건 · <code>new THREE.</code> 추가 0.",
      "<b>백업 완료</b> — 기존 <b>v0.55-stable</b>(f5ac6c7) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_59th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.56-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · SHA-256 일치 확인."
    ]
  },
  {
    v: "v0.55", date: "2027.01.01", latest: false, newLabel: "",
    items: [
      "<b>⚾ 58차(v0.55) — 내야(SS·2B·3B·1B) 플라이 아웃 빈도 추가 대폭 축소</b> — 사용자 \"유격수 같은 위치에서 플라잉 아웃 나오는 빈도 더 줄여 겁나 재미없네\".",
      "<b>① <code>rttsRollChance</code> SS·2B·3B — texas 6% → 2%</b> — <code>engine/rtts-chance-highlight.js</code>. 아슬아슬한 내야 플라이(texas)를 <b>6% → 2%</b>(<code>r &lt; 0.02</code>)로 다시 절반 이하로 줄이고, 빠진 4%는 땅볼·강습·병살/피벗으로 흡수했습니다. 새 분포: texas <b>2%</b> · 피벗 9%(<code>r &lt; 0.11</code>) · 병살 9%(<code>r &lt; 0.20</code>, 1루 주자 + 0/1사일 때만 — 조건이 아니면 땅볼) · 땅볼 <b>50%</b>(<code>r &lt; 0.70</code>, 43%→50%) · 강습/하드 원바운드 16%(<code>r &lt; 0.86</code>) · 직선타 14%(<code>r &lt; 1.00</code>) · 팝플라이 0%. <b>texas + 팝플라이 합계 6% → 2%</b>.",
      "<b>② 1루수(1B) — 팝플라이 17% → 4%</b> — 과도하던 팝플라이를 <code>r 0.96~1.00</code>의 <b>4%</b>로 줄이고, 빠진 13%를 땅볼(20%→28% · <code>r &lt; 0.62</code>)·강습(14%→19% · <code>r &lt; 0.81</code>)이 흡수했습니다. 직선타 15%(<code>r &lt; 0.96</code>) · 병살 34%는 그대로.",
      "<b>③ <code>rttsBiasHit</code> 내야 폴백 — 뜬공 28% → 6%</b> — <code>engine/rtts-defense.js</code>. 찬스 타구가 안 만들어질 때 쓰는 내야 폴백의 뜬공(깊은 텍사스 6% + 쉬운 뜬공 22% = <b>28%</b>)을 <b>총 6%</b>(깊은 텍사스 <b>2%</b>[<code>hi ≥ 0.98</code>] + 쉬운 뜬공 <b>4%</b>[<code>0.94 ≤ hi &lt; 0.98</code>])로 대폭 줄이고, 나머지 <b>94%</b>는 땅볼 56%(<code>hi &lt; 0.56</code>) · 강한 땅볼 24%(<code>0.56 ≤ hi &lt; 0.80</code>) · 낮은 라이너 14%(<code>0.80 ≤ hi &lt; 0.94</code>)로 채웠습니다. 1B·3B의 낮은 라인드라이브도 launch 4~17° → 3~12°로 낮춰 뜬공(≥15°)이 되지 않게 했습니다.",
      "<b>🔬 검증(<code>tmp/task58/verify58.py</code> · <code>probe58_before/after.json</code>)</b> — <code>rttsRollChance</code> 10,000회 × 포지션·상태별: SS·2B·3B texas <b>1.7~2.4%</b> · 팝플라이 0% · 피벗 8.4~8.9% · 병살 8.6~9.5%(3B 18%) / 1B 팝플라이 <b>3.9~4.3%</b> / CF·C는 before/after <b>완전 동일</b>. <code>rttsBiasHit</code> 내야 폴백 10,000회: launch ≥ 15° 비율 <b>22.8~26.9% → 5.0~5.5%</b>(전체 호출 대비 10.5~12.3% → 2.3~2.5%) · 땅볼성(launch &lt; 4°) 36.5~51.3% → 56.4~67.5%. esprima 0 · <code>verify17_fly.py</code> 0 FAIL · pageerrors 0 · consoleErrors 0.",
      "<b>🔒 불변식</b> — 외야(LF·CF·RF)·포수(C)·투수(P) 분포 0-diff(<code>rttsRollChance</code> CF·C 4개 상태 × 10,000회 before/after 카운트 완전 동일) · 타격 물리·AI 볼넷률·투수 관여율(44차)·정밀 송구(39·43·51차)·모바일 가로 훈련 UI(57차) 무변경 · 실명 표기 0건 유지.",
      "<b>백업 완료</b> — 기존 <b>v0.54-stable</b>(d4b2c53) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_58th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.55-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · SHA-256 일치 확인."
    ]
  },
  {
    v: "v0.54", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>📱 57차(v0.54) — 모바일 가로 집중 훈련 탭 실행 버튼 잘림 수정 + 저장소 전체 실명 표기 삭제</b> — 사용자 \"핸드폰 가로 화면일때 집중 훈련에 수비 어깨, 선구안의 훈련 버튼이 가려져서 못눌랴\" · \"패치노트에 실명 적어놓은거 다 지워\".",
      "<b>① 원인 — 가로 폰(높이 480px 이하)에서 훈련 카드가 남은 높이에 욱여넣어져 아래줄 실행 버튼이 잘림</b> — <code>assets/styles.css</code> 의 29차 가로 규칙 <code>#hub-pane-train.active { grid-template-rows: minmax(0,1fr) auto auto; }</code> 과 <code>.hub-card { overflow:hidden; min-height:0; }</code> 가 겹쳐, 844×390 에서 훈련 카드가 138.8px(내용 175px)로 눌리고 <b>수비·어깨</b>·<b>선구안</b> 실행 버튼이 카드 밖으로 잘려 <code>elementFromPoint</code> 가 버튼을 잡지 못했습니다(740×360 108.8px · 667×375 111.2px · 투수 P 는 4개 카드가 49.7~79.7px).",
      "<b>② 수정 — 가로 전용 57차 CSS 블록 추가(<code>assets/styles.css</code> 끝, <code>@media (max-height:480px)</code>)</b> — <code>#hub-pane-train.active</code> 에 <code>grid-template-rows:none · grid-auto-rows:max-content · align-content:start · overflow-y:auto · overflow-x:hidden · -webkit-overflow-scrolling:touch · overscroll-behavior:contain</code> 를 주어 행을 내용 높이로 두고 넘치면 pane 이 세로 스크롤됩니다. 카드는 <code>overflow:visible</code> · 내부 그리드 <code>flex:none; grid-auto-rows:auto</code>.",
      "<b>③ 가로 컴팩트(같은 블록 · <code>#hub-pane-train</code> 한정)</b> — 카드 패딩 8/11/9 → <b>4/7/5px</b> · 제목 13 → 11px · 훈련 옵션 패딩 3 → 2px(제목 11.5 → 10.5px · 설명 8.5 → 8px) · 실행 버튼 19px(8.5px) · 기회 배지·계획 카드·특수 기술 카드 글자/여백 소폭 축소. 데스크톱·세로 폰 규칙은 그대로(변경 0).",
      "<b>④ 저장소 전체 실명 표기 0건</b> — <code>data/patch-notes.js</code> · <code>ARCHITECTURE.md</code> · <code>assets/styles.css</code> · <code>engine/*.js</code> · <code>ui/career-core.js</code> · <code>engine/test-hooks.js</code>(테스트 기본 이름 → <code>테스터</code>)에 남아 있던 표기 <b>107건</b>을 문맥에 맞게 정리(<code>사용자 \"…\"</code> · <code>사용자 원문</code> · <code>사용자 제보/요청</code>). 전체 실명 패턴 <code>git grep</code> → <b>0건</b> · 패치노트 렌더 텍스트 0건.",
      "<b>🔬 검증(<code>tmp/task57/verify57.py</code>)</b> — esprima 구문 오류 0 · pageerrors 0 · consoleErrors 0 · 가로 3종(844×390 · 740×360 · 667×375)에서 야수(SS 등 8포지션)·투수 모두 훈련 실행 버튼 4개(수비·어깨 · 선구안 포함)가 화면 안에 100% 보이고 <code>elementFromPoint</code> 적중 · 클릭마다 훈련 기회 -1 과 결과 배너 출력. 844×390 은 스크롤 0px 로 전체 표시 · 740×360 은 3px 스크롤. 세로 390×844 · 데스크톱 1280×720 은 before/after 레이아웃 좌표(카드·버튼 y/h·pane 행) 완전 동일(픽셀 차이는 안티앨리어싱 노이즈 9px 이하). 스크린샷 <code>tmp/task57/shots/train57_land_844.png</code> · <code>train57_land_740.png</code> · <code>train57_land_667.png</code> · <code>train57_land_844_p.png</code> · <code>train57_port_390.png</code> · <code>train57_desk_1280.png</code>.",
      "<b>백업 완료</b> — 기존 <b>v0.53-stable</b>(05b6dd1) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_57th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.54-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · SHA-256 일치 확인."
    ]
  },
  {
    v: "v0.53", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>🪑 56차(v0.53) — 고척 스카이돔 좌석 색상·시인성 개선 (차분한 딥 슬레이트 블루 3톤 + 오밀조밀한 좌석 도트 격자 제거 → 연속 티어 스트라이프)</b> — 사용자 \"그 돔 구장 의자좀 바꿔줘 좀 보기 힘드네\" · \"의자가 너무 막 오밀조밀 하니깐 환공포증 올듯 막 의자를 띄어놓지는 말고 좀 잘 해줘\".",
      "<b>① 좌석 색: 밝은 하늘색 → 딥 슬레이트 블루/다크 네이비 3톤</b> — <code>data/kbo-stadiums.js</code> 의 <code>gocheok-kiwoom</code> 만 변경. <code>colors.seat</code> <code>#8fc7d9</code> → <code>#2d455e</code> · <code>seats.infield</code> <code>[[\"#2d455e\",76],[\"#385470\",14],[\"#21354a\",10]]</code> · <code>seats.outfield</code> <code>[[\"#2d455e\",78],[\"#385470\",12],[\"#21354a\",10]]</code> · <code>seatDetail</code> 메모 갱신. 흰 돔 천장과 겹쳐 눈부시던 파스텔 하늘색을 없애 공·타구가 훨씬 잘 보입니다. 다른 9개 구장 데이터는 <b>0-diff</b>.",
      "<b>② 고척돔 전용 좌석 페인터 <code>paintCrowdSeatsDome()</code> 신규</b> — <code>engine/core-scene.js</code>. <code>paintCrowdSeats()</code> 첫 줄에서 <code>preset.id === \"gocheok-kiwoom\" || preset.render.dome</code> 일 때만 이 페인터로 분기합니다(나머지 9개 구장은 기존 페인터 그대로). 512px(6.5m) 타일 = <b>8줄 연속 가로 티어(벤치/계단식 줄)</b> 스트라이프 — 세로 좌석 구분선·작은 네모/점 반복 <b>0개</b>. 줄마다 윗면 밝고 아래로 갈수록 살짝 어두워지는 부드러운 그라데이션 + 디딤판 그림자, 색은 3톤을 <b>2줄 묶음(1.6m) 밴드 단위</b>로만 저대비 사용. 세로 계단 통로는 타일 경계(6.5m 간격)에만 <b>44px(≈0.56m) 넓은 통로 1줄</b>.",
      "<b>③ 범위·불변식</b> — 변경 파일 5개: <code>engine/core-scene.js</code>(<code>paintCrowdSeatsDome</code> 추가 + <code>paintCrowdSeats</code> 분기 1줄) · <code>data/kbo-stadiums.js</code>(<code>gocheok-kiwoom</code> 좌석 색만) · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>. 구장 구조·물리·게임 로직 <b>0-diff</b> · 다른 9개 구장은 before/after 픽셀 대조(광주·잠실·수원·사직·창원, 파노라마·중견수 뷰)에서 전광판 시계 영역 밖 차이 <b>0px</b>.",
      "<b>🔬 검증</b> — esprima 구문 오류 <b>0</b> · pageerrors <b>0</b> · consoleErrors <b>0</b> · 1280×720 캡처: <code>tmp/task56/gocheok56_before_1280.png</code> vs <code>gocheok56_after_1280.png</code>(전체 좌석 파노라마) · <code>gocheok56_after_close_1280.png</code>(외야 좌석 근접) · <code>gocheok56_before_home.png</code> / <code>gocheok56_after_home.png</code>(타석 시점) · 좌석 타일 단독 <code>tile56_infield.png</code>·<code>tile56_outfield.png</code>에서 점/격자 <b>0</b> 확인.",
      "<b>백업 완료</b> — 기존 <b>v0.52-stable</b>(8232556) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_56th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.53-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · SHA-256 일치 확인."
    ]
  },
  {
    v: "v0.52", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚡ 55차(v0.52) — ABS 파울 마커도 노란색 통일 + ABS 원 크기 소폭 확대·모든 원 크기 동일화</b> — 사용자 \"파울도 노란색\" · \"그 원이 아주 조금 더 크게 해주고\" · \"크기 다 동일하게 해줘\".",
      "<b>① 파울 ABS 마커 → 스트라이크와 같은 노란색 #facc15</b> — <code>engine/scene-sync.js</code> <code>drawFxOverlay()</code> 의 <code>absCol</code>: 파울(<code>m.kind === \"foul\" || m.foul</code>)은 기존 주황 <code>#fb923c</code> 에서 스트라이크와 같은 노랑 <code>#facc15</code> 로 바뀌었고, 볼은 초록 <code>#4ade80</code> 그대로입니다. 이제 ABS 자국 색은 <b>스트라이크·파울 = 노랑</b> · <b>볼 = 초록</b> 두 가지뿐입니다.",
      "<b>② ABS 원 크기 소폭 확대(+17.5%) + 모든 원 크기 동일화</b> — <code>marksOn</code> 블록의 모든 ABS 자국 원(직전 타석 잔상 <code>prevMarks</code> · 이번 타석 자국 <code>curMarks</code> · 최근 공 <code>last</code>)이 단일 반지름 <code>markR = 9.4 × ms</code> 하나로 통일됐습니다. 기존 최신 공 원 <code>8.0</code> 대비 <b>+17.5%</b> 로, 지난 자국(구 6.2)과 잔상(구 4.8)도 최신 공과 같은 크기가 됐습니다. <b>투명도(잔상 0.30/0.12 · 자국 0.46~0.62) · 선 두께(1.2~1.6px) · 번호 크기 · 색 규칙은 그대로</b>입니다.",
      "<b>🔬 검증</b> — esprima 구문 오류 <b>0</b>(engine·ui·data 27개 .js 전체) · <code>scene-sync.js</code> ABS 색상에 <code>#fb923c</code> 잔여 <b>0건</b>(정밀 송구 <code>AIM_DOT_HEX.ok = 0xfb923c</code> 는 그대로 유지) · 변경 파일: <code>engine/scene-sync.js</code>(<code>drawFxOverlay</code> ABS 자국 블록만) + <code>data/patch-notes.js</code> + <code>index.html</code> + <code>ARCHITECTURE.md</code>.",
      "<b>🔒 불변식</b> — 54차 투수 체력 하한 해제·불펜 교체 · ABS 마커 반투명/비행 중 ×0.55 · 파울 ABS 표시 · 53차 FOUC 제거 · 52차 타구 거리 고정 · 게임 로직·물리·3D 0-diff.",
      "<b>백업 완료</b> — 기존 <b>v0.51-stable</b>(1c59cbd) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_55th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.52-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · SHA-256 일치 확인."
    ]
  },
  {
    v: "v0.51", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚡ 54차(v0.51) — 투수 체력 하한 해제·현실적 불펜 교체 + ABS 마커 반투명·단순화 + 파울 ABS 표시</b> — 사용자 \"9이닝 완투 못하는데 당연한거니까 하한 풀고 교체 하게 하고\" · \"그 볼이랑 스트라이크 어디 왔는지 ABS에 그려놓는거 있잖아 좋긴 한데 좀 투명하고 단순하게 해줘 그 공 오는게 안보여\" · \"그리고 그 파울 이었던 공도 ABS에 그려줘\". 세 가지를 한 번에 고쳤습니다.",
      "<b>① 투수 체력 하한 40% → 8% (완투 하한 해제)</b> — <code>engine/app-shell.js</code> <code>ARM_STAM_FLOOR = 8</code>. 8차에 \"막 선수 바뀌고 그런거 없애줘\"로 넣었던 완투 하한 40%가 피로 경고선(35%) 아래로 내려가는 것 자체를 막고 있어, 이제는 실제로 지칩니다. 체력이 35% 이하로 떨어지면 상단 배지 <b>체력↓</b>·힌트 <b>상대 투수 체력 저하! 구속·변화구↓</b>가 뜨고, 구속·변화구 꺾임·제구 산탄·게이지 속도/판정 창 저하가 모두 발동합니다. <b>실측</b>(같은 시드 500구 대조 · 체력 100% vs 30%) — AI 평균 구속 <b>139.39 → 129.63 km/h(−9.76)</b> · 변화구 꺾임(ax) <b>×0.804</b>(이론값 0.72+0.28×0.30) · 존 안 비율 62.0% → 59.2% · 유저 구속 151.0 → 141.5 km/h(×0.937) · 조준점 산탄 <b>×1.93</b> · 게이지 0.840s → 0.672s · 판정 창 1.000 → 0.818. 자동 지켜보기 9이닝 실전에서 AI 선발 체력이 <b>26.7%</b>까지 하락(하한 8%에서 정지), 4회 34.3%에서 '체력↓' 경고가 실제로 떴습니다.",
      "<b>② 현실적 불펜 교체 — 체력 30% 이하면 다음 타자/이닝 전환 때 교체</b> — <code>engine/gameplay-sim.js</code> <code>maybeSubPitcher</code>·<code>subPitcher</code>·<code>pickRelieverIdx</code>. 새 타자·새 이닝 진입(<code>beginAtBat</code>)과 하이라이트 스킵 시뮬(<code>rttsSimOnePA</code>)에서 체력 <b>≤ 30%</b>면 불펜 교체 · 새 투수 체력 100 · 투구수 1구째부터 · 중계 \"투수 교체! 이글스 박서준 내려가고 #44 정우찬 올라옵니다.\" + 콜아웃. <b>8~9회 1~3점 리드</b>면 마무리(CL — KIA 성영탁) 우선 등판 · 비세이브는 셋업/중간계투(SU·RP — 전상현) 우선이라 마무리는 아낍니다 · 한 번 내려간 투수는 인덱스 단조 증가 + <code>pitcherUsed</code>로 재등판 0 · 경기당 최대 <b>3회</b>(<code>PITCHER_SUB_MAX</code>). 불펜이 2명뿐인 '바로 한 판'·고교·MLB 로스터는 이름 풀에서 구원투수를 추가 생성(<code>S.bullpenExtra</code> — <code>TEAMS_BASE</code> 원본 불변·새 경기마다 리셋). 실전: 바로 한 판 타격 9이닝에서 5회 체력 27%의 박서준 → 정우찬 교체(체력 100 · 투구수 0) 확인 · 커리어 야수(SS) 하이라이트에서는 9회 리드 상황에서 마무리(정우찬) 투입(reason=save) 확인.",
      "<b>③ 유저 투수·커리어 투수 안전</b> — '바로 한 판' 투수 모드에서 내 투수가 지치면 <b>새 구원투수로 그대로 이어서 투구</b>합니다(구종 버튼·포수 사인·체력 100 자동 갱신, 실측 153km/h 릴리스). <b>커리어 투수(P)</b>는 유저 본인이 마운드에서 내려가면 플레이가 끝나므로 강제 교체하지 않고 피로 페널티만 발동합니다(체력 25%에서도 게이지 0.66s·구속 저하 정상·게임 정상 종료). 커리어 야수(SS/CF 등)·바로 한 판 타격에서는 우리 팀·상대 팀 투수 모두 정상 교체됩니다.",
      "<b>④ ABS 마커 반투명·단순화 — 공 시야 확보</b> — <code>engine/scene-sync.js</code> <code>drawFxOverlay</code>. 어두운 배경 원·글로우·이중 링·굵은 테두리를 없애고 <b>아주 연한 채움(alpha 0.16~0.24) + 얇은 원(1.3~1.6px · alpha 0.46~0.62) + 작고 은은한 번호</b>만 남겼고, 직전 타석 잔상은 번호 없는 흐린 점으로 바꿨습니다. 색은 스트라이크 <code>#facc15</code> · 볼 <code>#4ade80</code> · 파울 <code>#fb923c</code>. <b>공이 날아오는 동안(pitch · 미통과)에는 자국 전체 α를 ×0.55로 한 번 더 옅게</b> 그립니다. <code>S.zoneMark</code> 판정 링도 14→28px 굵은 링·글로우·<b>STRIKE/BALL 글자</b>를 빼고 얇은 원(1.3px · alpha 0.42)만 남겼습니다. <b>before/after 픽셀 실측</b> — 채움 평균 알파 238.1 → 42.3 · 외곽선 최대 255 → 102 · zoneMark 링 최대 254 → 59 · 판정 글자 743px → 7px · 비행 중/평시 0.58배 · 번호 최대 255 → 149.",
      "<b>⑤ 파울로 끝난 공도 ABS에 주황색으로 표시</b> — 타구 순간 <code>startBattedBall</code>에서 플레이트 통과점(<code>play.crossX/crossY</code>)을 저장하고, 파울 확정 시 <code>resolveFoulBallInPlay</code>·<code>onCatch</code>(파울 플라이 아웃)에서 <code>pushPitchMark(x, y, false, \"foul\")</code>. 파울 컨택(헛맞은 파울·파울 팁) · 인플레이처럼 날아가다 라인 밖으로 벗어난 파울 · 파울 플라이 아웃 모두 기록되고 페어 타구는 기록하지 않습니다. 같은 타석 다음 투구까지 유지 · 타석 종료 시 직전 타석 잔상(<code>pitchMarksPrev</code>)으로 이동 · 최대 9개 캡 유지. 좌표 일치(0.0500, 0.8501 — 통과점과 동일) 실측.",
      "<b>🔬 검증</b> — <code>tmp/task54/verify54.py</code> · <code>verify54.result.json</code>: <b>69 PASS · 0 FAIL</b> (before/after 픽셀 대조 · 9이닝 자동 경기 3종[바로 한 판 타격 / 커리어 SS 하이라이트 / 커리어 P] · 교체 캡·중복 0·로스터 누수 0 · 파울 3경로). 스크린샷 <code>tmp/task54/shots/abs54_marks_1280.png</code>(비행 중 3색+판정 링) · <code>abs54_foul_390.png</code>(390 모바일 파울 포함) · <code>abs54_pre_1280.png</code> · <code>abs54_before_1280.png</code>. 회귀: <code>verify17_fly.py</code> 0 FAIL · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0.",
      "<b>🔒 불변식</b> — 기존 체력 소모/회복 공식(1구 1.3% · 이닝 +8 · 하이라이트 0.93%/+11) 그대로 · 파울 스트라이크 카운트 규칙 그대로 · 53차 FOUC 제거 · 52차 타구 거리 고정 · 51차 슬로우 모션 · 50차 특수 송구 · 48차 전광판 · 47차 AI 볼넷률 · 46차 AI 타구 모델 · 45차 파울 추적. 변경 파일 10개: <code>engine/app-shell.js</code> · <code>engine/gameplay-sim.js</code> · <code>engine/fielding-play.js</code> · <code>engine/rtts-chance-highlight.js</code> · <code>engine/rtts-defense.js</code>(주석) · <code>engine/scene-sync.js</code> · <code>engine/test-hooks.js</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>.",
      "<b>백업 완료</b> — 기존 <b>v0.50-stable</b>(67e24ba) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_54th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.51-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) HTTP 200 · SHA-256 일치 확인.",
    ]
  },
  {
    v: "v0.50", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚡ 로딩 화면에서 인게임 HUD가 잠깐 보이던 깜빡임(FOUC) 완전 제거 (53차 · v0.50)</b> — 사용자 \"로딩 화면에 개임 화면 잠깐 뜨는거 맘에 안들어 안뜨게 해줘\". 이제 첫 프레임까지는 <b>#061320 어두운 배경만</b> 보이고, 타이틀 화면이 실제로 그려진 뒤에 한 번에 나타납니다.",
      "<b>🔍 원인</b> — <code>index.html</code>의 <code>&lt;body&gt;</code>에 초기 <code>class=\"title-mode\"</code> 가 없어서, 외부 스크립트 15개(Three.js 포함)가 로드·실행되고 <code>boot()</code> 의 <code>enterTitle()</code> 이 <code>title-mode</code> 를 붙이기 전까지 <b>인게임 HUD(점수판 LIONS 0 - 0 EAGLES · 1회 말 · 타자/투수/수비 탭 · 스윙 버튼 · FPS/그래픽 품질 칩)가 그대로 그려졌습니다</b>. 느린 네트워크(three.min.js 지연)에서 이 구간이 길게 보였습니다.",
      "<b>⚙ 수정 — <code>index.html</code></b>: <code>&lt;body class=\"title-mode\"&gt;</code> 로 파싱 첫 순간부터 인게임 HUD를 숨김. <code>&lt;head&gt;</code> 에 초경량 <b>Critical Inline CSS</b> 추가 — <code>html,body</code> 배경 <code>#061320</code>·<code>overflow:hidden</code>, <code>body:not(.boot-ready) #app { visibility: hidden }</code>, <code>body.title-mode</code> 인게임 HUD·FX <code>display:none !important</code>. 외부 <code>assets/styles.css</code> 가 아직 도착하지 않아도 인게임 HUD·원문 텍스트가 1프레임도 보이지 않습니다.",
      "<b>⚙ 수정 — <code>engine/quality-boot.js</code></b>: <code>boot()</code> 루프에 <code>revealBoot()</code> 추가 — 첫 <code>render(now)</code> 가 끝난 직후 <b>딱 1회</b> <code>document.body.classList.add(\"boot-ready\")</code> 로 <code>#app</code>(타이틀 화면 + 3D)을 공개합니다. rAF가 없는 환경에서는 <code>else revealBoot()</code> 로 영원히 숨는 일이 없게 안전장치. 타이틀 카메라·메뉴·전환(<code>enterTitle/leaveTitle</code>)·게임 플레이·디자인은 <b>0-diff</b>.",
      "<b>🔬 검증 (<code>tmp/task53/verify53.py</code> · <code>verify53.result.json</code>) 33 PASS · 0 FAIL</b> — ① <b>수정 전(HEAD v0.49)</b>: three.min.js 4초 지연 중 <code>.top-ui·#scorebug·#dock-bat·#perf-tools</code> 노출·스크린샷 3,926색(HUD가 그려짐), 정상 로드에서도 HUD 노출 2프레임(rAF 68~74ms) 재현 ② <b>수정 후</b>: 같은 지연 중 <code>#app visibility:hidden</code>·HUD 표시 0·스크린샷 <b>단일색(#061320/#04101b)</b>, CSS 2.5초 지연 첫 페인트도 단색 배경만, 정상 로드 rAF+MutationObserver <b>HUD 노출 0프레임</b>·<code>boot-ready</code> 는 첫 렌더 뒤(4~239프레임) ③ 타이틀에서 <b>바로 한 판 → 타격</b>: HUD·스코어버그·스윙 버튼·품질 칩 정상 표시·타이틀 숨김, 홈 복귀 시 다시 숨김 ④ <b>커리어 시작</b>: 커리어 허브 → 핵심 경기 시작 → RTTS 인게임 HUD 정상 표시 ⑤ <code>verify17_fly.py</code> 0 FAIL · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0.",
      "<b>🔒 불변식</b> — 52차 타구 거리 고정 · 51차 슬로우 모션 팔·다리·정밀 송구 MLB 해금 · 50차 점프·무릎 송구 · 48차 전광판 더티 · 47차 AI 볼넷률 · 46차 AI 타구 모델 · 45차 파울 추적 · 44차 투수 관여율 · 43차 연타 방지 · 42차 멀티 슬롯. 게임 로직·물리·3D <b>0-diff</b> · 추가 메시·텍스처 0건. 변경 파일 4개: <code>index.html</code> · <code>engine/quality-boot.js</code> · <code>data/patch-notes.js</code> · <code>ARCHITECTURE.md</code> (<code>assets/styles.css</code> 무변경).",
      "<b>백업 완료</b> — 기존 <b>v0.49-stable</b>(cbef211) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_53rd_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.50-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) SHA-256 일치 확인."
    ]
  },
  {
    v: "v0.49", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>📏 타구 비거리(m) 표시 — 첫 착지·아웃(포구)·홈런 순간에 딱 고정 (52차 · v0.49)</b> — 사용자 <b>\\\"그 공 거리 m 로 해주잖아? 그거 땅에 닿으면 딱 멈추게 해줘\\\"</b> · <b>\\\"아웃되거나\\\"</b>.",
      "<b>🔍 원인</b> — 타격 직후 표시되는 비거리 칩(<code>#met-dist</code>, <code>engine/scene-sync.js</code>)이 매 프레임 <code>Math.hypot(b.x, b.z)</code> 를 다시 계산해, 공이 땅에 떨어져 굴러가거나 야수가 잡아 아웃이 되거나 송구로 베이스에 날아가는 동안에도 숫자가 계속 뛰었습니다. 굴러가는 단계(<code>ground</code>)에서도 <code>play.maxDist</code> 가 계속 갱신됐습니다.",
      "<b>🔒 고정 규칙</b> — 새 타구가 시작(<code>onBattedBallFx</code> → <code>startBattedBall</code>)될 때 <code>metricsState.frozenDist = null</code> 로 리셋하고, 가장 먼저 일어난 시점 1회만 고정합니다. ① 첫 땅 착지(<code>play.landDist</code>) ② 파울 착지·파울 관중석 착지(<code>landDist</code>) ③ 담장 직격(<code>landDist</code>) ④ 공중 포구 아웃(<code>play.catchDist</code>) ⑤ 홈런(<code>play.hrDist</code>) — 이후 굴러가거나 송구돼도 <code>#met-dist</code> 는 정확히 1m도 변하지 않습니다. <code>ground</code> 단계에서 <code>play.maxDist</code> 증가도 제거(첫 착지 거리 보존).",
      "<b>🔬 검증 (<code>tmp/task52/verify52.py</code>)</b> — ① 땅 착지 안타: 착지 순간 31m 고정 → 이후 16.37m 더 굴러가고 126프레임 송구까지 <b>변화 0</b> · <code>maxDist</code> 불변 ② 플라이 아웃: 포구 순간 <code>catchDist</code> 59m 고정 · 이후 22.09m 송구 174프레임 <b>변화 0</b> ③ 파울 착지 18m 고정(이후 21.58m 굴림) · 파울 플라이 아웃 30m 고정 ④ 홈런: <code>hrDist</code> 124m·126m 즉시 고정(담장 밖 149~176프레임 <b>변화 0</b>) ⑤ 다음 타구 시작: 1m→2→3…36m 다시 상승. <code>verify17_fly.py</code> 0 FAIL · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0.",
      "<b>🔒 불변식</b> — 51차 슬로우 모션 팔·다리 · 정밀 송구 MLB 해금 · 50차 점프·무릎 송구 · 48차 전광판 더티 · 47차 AI 볼넷률 · 46차 AI 타구 모델 · 45차 파울 추적 · 44차 투수 관여율 · 43차 연타 방지 · 42차 멀티 슬롯. 타구 물리(<code>b.vx/vy/vz</code>) 0-diff · 추가 3D 메시·텍스처 <b>0건</b>. 변경 파일 6개: <code>engine/gameplay-sim.js</code> · <code>engine/fielding-play.js</code> · <code>engine/scene-sync.js</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>.",
      "<b>백업 완료</b> — 기존 <b>v0.48-stable</b>(75f751d) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_52nd_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.49-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) SHA-256 일치 확인."
    ]
  },
  {
    v: "v0.48", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚾ 슬로우 모션 팔·다리 속도 동기화 + 정밀(레이저) 송구 MLB 훈련 해금 (51차 · v0.48)</b> — 사용자 <b>\"그 속도 느려질때 팔 다리 움직이는 속도도 느려졌으면 좋겠어\"</b> · <b>\"MLB가면 뭐 그 훈련기회 사용해서 풀 수 있게 바꾸자, 그 전까지는 레이저 송구 그런거 안하고 그냥 송구로만\"</b>. 두 가지를 한 번에 고쳤습니다.",
      "<b>⏱ ① 슬로우 모션(정밀 송구 조준 ×0.16) — 팔·다리도 정확히 0.16배속으로</b> — 원인: <code>engine/game-loop.js</code> tick 이 <code>dt</code>(물리·시뮬레이션)만 <code>S.timeScale</code> 만큼 늘렸는데, 장면 동기화(<code>scene-sync.js</code> · <code>rtts-defense.js</code>)는 <b>원본 벽시계 <code>now</code>/<code>dt</code></b> 로 자세(숨쉬기·달리기 위상 <code>runPh</code>·크로스페이드·몸 회전)를 돌려 슬로우 중에도 1.0배속으로 펄떡였습니다.",
      "<b>⚙ 애니메이션 시계 <code>S.animNow</code> · 누적 지연 <code>S.animLagMs</code> 신설</b> — tick 이 느려진 만큼 <code>S.animLagMs += (rawDt − dt)×1000</code> 을 쌓고, <code>syncEngine</code> 이 <b>애니메이션 시각 <code>aNow = now − animLagMs</code></b> 와 <b>애니메이션 dt <code>dtA = dt × timeScale</code></b> 를 만들어 모든 캐릭터 포즈 함수(야수·주자·투수·포수·타자·심판)에 전달합니다. <code>timeScale === 1</code> 이면 <code>aNow === now</code> · <code>dtA === dt</code> 로 <b>기존과 완전 동일(0-diff)</b>. 카메라·HUD·조준 레티클·2D FX(<code>syncAimZone</code>·<code>drawFxOverlay</code>·<code>fovKick</code>)는 벽시계 그대로라 조작 반응성은 그대로입니다. <code>syncFielders</code>/<code>syncCatcherAndUmp</code> 의 dt 최소 클램프는 평시 0.008 그대로, 슬로우(<code>timeScale&lt;1</code>)에서만 0.0005로 낮춰 측정 속도(<code>spdNow</code>)가 보폭·주기를 정확히 유지합니다.",
      "<b>📊 실측(1프레임 각도 변화, 같은 애니메이션 위상끼리 비교 · 정상 1.0 대비)</b> — 달리는 야수 <b>0.161</b> · 달리는 주자 <b>0.159</b> · 포수 <b>0.160</b> · 투수 <b>0.160</b> · 송구 준비 중인 내야수 <b>0.160</b> (모두 목표 0.14~0.18 안 · before v0.47 은 1.00~1.55). 조준 중 <code>am.arm</code> 증가율 <b>0.381/s = 0.16/0.42 정확히 1회 곱</b>(이중 감속 0.0256 아님) · <code>S.animNow</code> 진행률 <b>0.160</b>. 평상시(<code>timeScale = 1</code>) 뜬공 110프레임 + 땅볼 90프레임 전 리그 팔다리 방향·위치 체크섬 before = after <b>완전 동일</b>.",
      "<b>🔒 ② 정밀(레이저) 송구 — 커리어 고교·KBO는 잠김, MLB에서 훈련 기회로 해금</b> — 단일 게이트 <code>rttsPreciseThrowEnabled()</code>(<code>engine/rtts-defense.js</code>): <b>고교·KBO = 무조건 잠김</b>(일반 송구만 · 레이저 판정 0 · 슬로우 0 · 훈련 불가) · <b>MLB 미해금 = 잠김</b> → 훈련 탭 <b>정밀(레이저) 송구 훈련</b> <b>−1pt × 3회</b>(<code>preciseTrain 0→1→2→3</code>, 3회째 <code>preciseUnlocked: true</code>) · <b>MLB 해금 = 기존 ON/OFF 토글대로 동작</b> · <b>비커리어('바로 한 판') = 기존 토글 그대로 0-diff</b>. 저장값 <code>S.preciseThrow</code> 는 절대 지우지 않아 MLB 해금 시 그대로 살아납니다. 예약 송구·공중볼·땅볼·무릎 송구·기상 송구 등 모든 진입 경로(<code>rtts-defense.js</code> · <code>rtts-chance-highlight.js</code>)와 <code>rttsAimBegin</code>/<code>rttsBeginGetupPreciseAim</code> 최종 관문이 같은 게이트를 탑니다.",
      "<b>🚫 레이저 연출 차단</b> — 정밀 조준을 타지 않으므로 <code>play.throwGrade</code>·<code>throwAcc</code> 가 null → <code>perfect</code> 레이저 구속 ×1.10 · '정확한 송구!' 콜아웃 · <code>preciseFx</code>/<code>preciseImpact</code> · <code>laser_throw</code> XP 는 <b>0회</b>. 커리어 훈련: <code>careerPreciseState/Train</code>(<code>ui/career-core.js</code>) · <code>preciseTrain</code>/<code>preciseUnlocked</code> 신규 세이브 필드(옛 세이브 0/false 자동 마이그레이션 · 슬롯별 독립 저장).",
      "<b>🎨 커리어 UI</b> — 훈련 탭 <b>⚡ 특수 기술</b> 카드에 <b>🎯 정밀(레이저) 송구</b> 항목: 고교/KBO <code>🔒 정밀(레이저) 송구 · MLB 승격 후 훈련 가능</code>(버튼 비활성) · MLB 미해금 <code>정밀(레이저) 송구 훈련 0/3 ~ 2/3</code> + <b>🎯 훈련하기 (-1pt)</b> + 진행 핍 · MLB 해금 <code>🔥 정밀(레이저) 송구 해금 완료</code> 배지(투수 커리어는 별도 카드). RTTS HUD 토글 칩은 미해금 시 <b>🔒 정밀 송구 (MLB 훈련)</b> + 탭하면 안내 토스트(<code>MLB 승격 후 훈련으로 정밀 송구가 해금됩니다</code> / <code>MLB 훈련 탭에서 정밀 송구를 해금하세요 (n/3)</code>)만 뜨고 토글은 무시됩니다.",
      "<b>📊 검증 (<code>tmp/task51/verify51.py</code>)</b> — 슬로우 모션 5종 관절 각속도 실측 + 이중 감속 0 + 평상시 0-diff + 커리어 hs/kbo 잠김(일반 송구 · throwGrade null · timeScale 1 · aim 0) + MLB 미해금 잠김 → 훈련 3회(trainPts 3→0 · 0→1→2→3) → 해금 → 정밀 송구 발동(aim · ×0.16 · 팔다리 0.16×) + 새로고침 후 유지 + 슬롯별 분리 + 비커리어 0-diff + 390px 캡처 검수.",
      "<b>🔒 불변식</b> — 50차 점프·무릎 송구 · 48차 전광판 더티 · 47차 <code>AI_PITCH_ZONE_TUNE</code> · 46차 <code>aiBattedBall</code> · 45차 파울 추적/내야 뜬공 · 44차 <code>pComeR</code>/<code>pDiveR</code> · 43차 <code>AIM_COMMIT_LOCK 0.25</code>/포수 사인 · 42차 멀티 슬롯 · 33차 점프 스로우 팔꿈치(0.34~0.535m · 73°~140°) · 타자 폼 마크 3 · 투수 폼 <code>704b38e</code>. 추가 3D 메시·텍스처 <b>0건</b>. <code>verify17_fly.py</code> 0 FAIL · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0. 변경 파일 12개: <code>engine/game-loop.js</code> · <code>engine/gameplay-sim.js</code> · <code>engine/scene-sync.js</code> · <code>engine/rtts-defense.js</code> · <code>engine/rtts-chance-highlight.js</code> · <code>engine/test-hooks.js</code> · <code>ui/career-core.js</code> · <code>ui/career-hub.js</code> · <code>assets/styles.css</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>.",
      "<b>백업 완료</b> — 기존 <b>v0.47-stable</b>(20b84df) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_51st_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.48-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) SHA-256 일치 확인.",
      "기존 기능 100% 보존(50차 수비 해금형 점프·무릎 송구 · 48차 전광판 · 47차 AI 볼넷률 · 46차 AI 타구 모델 · 45차 파울 추적 · 44차 투수 관여율 · 43차 연타 방지 · 42차 멀티 슬롯 · 33차 시그니처 폼 · 타자 폼 마크 3 · 투수 폼 704b38e · 60fps 최적화)."
    ]
  },
  {
    v: "v0.47", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚾ 수비(fld) 스텟 해금형 특수 송구 — 점프 스로우 · 앉아서(무릎) 송구 (50차 · v0.47)</b> — 사용자 \"나중에 수비 스텟 많이 올라가면 사용되게 해줘\" · \"그 앉아서 송구도 동일하게 적용해줘\". 이제 커리어 내 선수의 <b>점프 스로우</b>와 <b>앉아서(무릎) 송구</b>는 둘 다 <b>수비(fld) 스텟</b>으로만 열립니다.",
      "<b>📊 해금 3단계 (점프·무릎 공용)</b> — <b>fld &lt; 75 잠김</b>: 점프 스로우 0% · 무릎 송구 잠금(다이빙·기상 뒤 <b>일어서서 기본기 송구</b>) · <b>75~84 해금 Lv.1</b> · <b>85~99 마스터 Lv.2</b>. 비커리어(<code>!S.careerOn</code>)·다른 AI 야수는 기존 리그 성향(고교 0.08 · KBO 0.18 · MLB 0.40)과 AI 앉은 채 송구 100% 그대로(0-diff).",
      "<b>🦘 점프 스로우 (<code>engine/throw-styles.js</code> <code>pickThrowStyle</code>)</b> — 역동작·백핸드 깊은 타구에서 공중 릴리스. <b>Lv.1</b> fld 75 → 22% · 80 → 32% · 84 → 40% (선형, <b>22m+</b>). <b>Lv.2 마스터</b> fld 85 → 45% · 92 → 58.5% · 99 → 72% (선형, <b>18m+</b>까지 완화). <code>reverse || backhand</code> 조건과 외야 오버핸드·원바운드 확률은 그대로이고, 33차 팔꿈치 교정(73°~140°) 포즈는 무변경입니다.",
      "<b>🧎 앉아서(무릎) 송구 (<code>engine/rtts-defense.js</code> · <code>engine/rtts-chance-highlight.js</code>)</b> — 기존에는 훈련 진행도 100% 해금이었던 것을 수비(fld) 스텟으로 통일했습니다. <b>Lv.1(75~84)</b> 은 기존 무릎 송구 그대로(내야 0.30초 · 외야 0.36초 · 송구 계수 ×1.06). <b>Lv.2 마스터(85~99)</b> 는 더 빠르고 강한 릴리스 — 윈드업 ×0.94→0.84 · 송구 계수 ×1.03→1.10 (fld 85: 0.282초·×1.092 / 92: 0.267초·×1.129 / 99: 0.26초·×1.166). 다이빙·기상 중 빠른 송구 버튼(예약·선입력)은 그대로 트리거이고, 정밀 송구 ON이면 무릎 정밀 조준으로 이어집니다. <b>fld &lt; 75</b> 는 버튼을 눌러도 잠기고 기상이 끝난 뒤 기본기 송구가 나갑니다.",
      "<b>🏅 커리어 UI 배지 (<code>ui/career-hub.js</code> · <code>assets/styles.css</code>)</b> — <b>📊 내 스텟</b> 카드의 수비 바 바로 아래 한 줄 배지: <b>🔒 점프·무릎 송구 (수비 75+)</b> / <b>✨ 점프·무릎 송구 해금</b> / <b>🔥 점프·무릎 송구 마스터</b> (오른쪽에 현재 점프 확률 · 무릎 Lv 표시). 훈련 탭의 ⚡ 특수 기술 카드도 해금 상태·확률·무릎 릴리스 배율 안내로 교체했습니다.",
      "<b>📊 검증 (<code>tmp/task50/verify50.py</code>)</b> — <code>pickThrowStyle</code> 결정론 스윕: fld 50·70·74 점프 0%, 75·80·84 = 22·32·40%, 85·92·99 = 45·58.5·72% (경계 rnd 0.3199/0.3200 일치) · 거리 문턱 18m는 Lv.2만(84는 18m에서 0%, 85는 45%) · <code>reverse||backhand</code> 필수 유지. 실제 RTTS 다이빙 포구: fld 60·74 → 기상 후 서서 던지기(0.34초·×0.98) · 75·84 → 무릎 0.30초·×1.06 · 85 → 0.282초·×1.0918 · 92 → 0.267초·×1.1289 · 99 → 0.26초·×1.166 (정밀 송구 ON 경로 포함). 실제 <code>rttsStartThrow</code> 경로(SS 23.2m 역동작 600회): fld 60 0% · 75 20.5% · 99 70.7%. 비커리어·AI 0-diff(그리드 32,400건 before=after · AI 0.18 그대로). 인게임 390×844·1280×720 배지 캡처 검수. 총 87 PASS · 0 FAIL.",
      "<b>🔒 불변식</b> — 33차 점프 스로우 팔꿈치 교정(0.34~0.535m · 73°~140°) · 48차 전광판 더티 · 47차 <code>AI_PITCH_ZONE_TUNE</code> · 46차 <code>aiBattedBall</code> · 45차 파울 추적·<code>carryBat</code>·내야 뜬공 5~7% · 44차 <code>pComeR</code>/<code>pDiveR</code> · 43차 <code>AIM_COMMIT_LOCK 0.25</code>·포수 사인 · 42차 멀티 슬롯 · AI 다이빙 스톱 앉은 채 송구(<code>fielding-play.js</code> 0-diff) 그대로. 추가 3D 메시·텍스처 <b>0건</b>. <code>verify17_fly.py</code> 0 FAIL · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0. 변경 파일 9개: <code>engine/throw-styles.js</code> · <code>engine/rtts-chance-highlight.js</code> · <code>engine/rtts-defense.js</code> · <code>engine/test-hooks.js</code> · <code>ui/career-hub.js</code> · <code>assets/styles.css</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>.",
      "<b>백업 완료</b> — 기존 <b>v0.46-stable</b>(9ec8f7a) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_50th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.47-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) SHA-256 일치 확인.",
      "기존 기능 100% 보존(49차 10구장 누수 점검 · 48차 전광판 · 47차 AI 볼넷률 · 46차 AI 타구 모델 · 45차 파울 추적 · 44차 투수 관여율 · 43차 연타 방지 · 42차 멀티 슬롯 · 33차 시그니처 폼 · 타자 폼 마크 3 · 투수 폼 704b38e · 60fps 최적화)."
    ]
  },
  {
    v: "v0.46", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚾ 외야 대형 전광판 실시간 동기화(더티 플래그) + 47차 스크린샷의 '하단 회색 띠 · 전광판 1회 말' 원인 규명 (48차 · v0.46)</b> — 자율 개선 루프 48차. 47차(v0.45) 모바일 스크린샷 육안 검수에서 나온 2건을 추적해 <b>둘 다 같은 원인(일시정지 중 렌더 정지)</b>임을 확인했고, 전광판은 실제 코드 결함까지 함께 고쳤습니다.",
      "<b>🔎 ① '하단 회색 띠'의 정체 — 지면이 끊긴 게 아니라, 타이틀 화면 카메라가 내려다보는 홈 쪽 그랜드스탠드 <code>지붕 상면</code></b> — 화면을 레이캐스트해 확인했습니다: 하단 78~100% 지점은 <code>stadiumRoot</code> 의 지붕 상면(<code>MeshLambertMaterial</code> 색 <code>0x8a95a2</code> = colors.roof · 높이 y 15.65~16.42m · 홈 뒤 z −32~−42m)에만 맞습니다. 원인은 <code>engine/quality-boot.js</code> 루프가 <code>S.paused</code> 일 때 <code>render()</code> 전에 return 하는 구조라, 47차 캡처가 <code>S.paused = true</code> 로 상태만 바꾸고 다시 렌더하지 않아 <b>타이틀 카메라(y 22m · 홈 뒤 74m)로 그린 마지막 프레임이 화면에 그대로 남아 있던 것</b>입니다. 실제 게임 카메라(타석 뒤 1.4m · RTTS 3인칭)에서는 지붕 상면이 시야에 전혀 들어오지 않습니다 — 실프레임 캡처 6장 모두 회색 띠 0.",
      "<b>🔎 ② '전광판 1회 말'도 같은 이유</b> — <code>paintScoreboard()</code> 는 <code>S.half</code> 를 그대로 그립니다(초/말 표기 자체는 정상). 멈춘 프레임에 타이틀 시점(<code>startMode('bat')</code> 기본 = 1회 말 0:0)의 텍스처가 남아 있었던 것입니다. 다만 전광판 더티 키가 점수·이닝·초/말 뿐이어서 <b>같은 점수·이닝·초/말로 팀만 바뀌면(커리어 팀 교체 등) 팀 이름이 갱신되지 않는 실제 결함</b>이 있어 함께 고쳤습니다.",
      "<b>⚙ ① 전광판 더티 키 확장 <code>scoreboardKey()</code></b> (<code>engine/core-scene.js</code>) — 점수(홈/원정) · 이닝 · 초/말 + <b>양 팀 이름·팀 색(sb/main) + 구장 id</b>까지 키에 넣어, 이 값 중 하나라도 바뀔 때만 <code>updateScoreboard3D()</code> 가 <code>paintScoreboard()</code> 로 캔버스를 다시 그리고 <code>scoreboardDirty = true</code>. 재그리기 횟수는 <code>scoreboardPaintCount</code> 로 셉니다(검증용 · 새 메시·텍스처 0).",
      "<b>⚙ ② 일시정지 중에도 전광판이 바뀌면 1프레임만 렌더</b> (<code>engine/quality-boot.js</code>) — <code>render()</code> 끝에서 <code>scoreboardDirty = false</code>(캔버스→GPU 텍스처 업로드 완료), 루프의 <code>S.paused</code> 분기는 <code>scoreboardDirty</code> 일 때만 <code>render(now)</code> 1회 호출. 변화 없는 프레임은 렌더·재그리기 <b>0회</b>. 추가 드로우콜 0 · 삼각형 0 (고정 카메라·동일 상태 159콜/113,540트라이 before = after).",
      "<b>📊 검증 (<code>tmp/task48/verify48.py</code>)</b> — 전광판 캔버스 <code>fillText</code> 기록으로 실제 그려진 글자를 확인했습니다: <b>1회 초 → 1회 말</b>(재그리기 1회 · ['1회 말','KBO','NIGHT GAME','LIONS','0','EAGLES','0',':','vs','KBO LEAGUE · NIGHT GAME']) → <b>득점 0:0 → 2:1</b>(1회 · LIONS 2 / EAGLES 1) → <b>2회 초</b>(1회) → <b>팀 교체 KIA/두산</b>(같은 점수·이닝·초/말에서도 1회 재그리기) → 복원 1회. 변화 없는 프레임 재그리기 <b>0회</b>(정지 상태 2회 연속 + 라이브 30프레임 매 프레임 updateHUD·render 0회). 더티 플래그는 재그리기 직후 true → 렌더 1회 후 false.",
      "<b>📱 실프레임 캡처 6장</b>(390×844 · 844×390 · 1280×720 · 정지 아님, 실제 루프가 카메라를 게임 시점으로 옮긴 뒤) — <code>after_mobile_390_top1.png</code>(HUD·전광판 모두 1회 초 0:0) · <code>after_mobile_390_bot1_score.png</code>(1회 말 · LIONS 2 : 1 EAGLES) · <code>after_desktop_1280.png</code>(2회 초 · 2:1) · <code>after_mobile_land_844.png</code>(RTTS 수비 1회 초) · <code>after_mobile_390_aim_real.png</code> · <code>after_desktop_1280_aim.png</code> 직접 육안 검수 완료. 하단 회색 띠 픽셀 검사: 47차 정지 스냅샷 0.45(모바일)·0.95(데스크톱) → 48차 실프레임 0.00~0.01.",
      "<b>🔒 불변식</b> — 게임플레이 파일 0-diff(<code>gameplay-sim</code>·<code>rtts-defense</code>·<code>fielding-play</code>·<code>poses-anim</code>·<code>scene-sync</code>·<code>objects-camera</code>·<code>ui/hud-comm</code>·<code>rtts-chance-highlight</code> v0.45와 동일) · 47차 <code>AI_PITCH_ZONE_TUNE</code> · 46차 <code>aiBattedBall</code> · 45차 <code>FOUL_CHASE_REACT 0.36</code>·<code>carryBat</code> · 44차 <code>pComeR</code>/<code>pDiveR</code> · 43차 <code>AIM_COMMIT_LOCK 0.25</code> · 타자 폼 마크 3 · 투수 폼 <code>704b38e</code> · 시그니처 폼 그대로. <code>verify17_fly.py</code> <b>0 FAIL</b> · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0. 변경 파일 5개: <code>engine/core-scene.js</code> · <code>engine/quality-boot.js</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>.",
      "<b>백업 완료</b> — 기존 <b>v0.45-stable</b>(d6f3302) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_48th_stable</b> 에 통째로 백업했습니다. 커밋 + 태그 <b>v0.46-stable</b> · 미러 <code>/workspace/tmp/kbo3d_deploy</code> → <code>kbo3d/kbo3d.github.io</code> · 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d) SHA-256 일치 확인.",
      "기존 기능 100% 보존(47차 AI 볼넷률 · 46차 AI 타구 모델 · 45차 파울 추적·carryBat·내야 뜬공 6% · 44차 투수 관여율 2~3% · 43차 연타 방지·포수 사인 · 42차 멀티 슬롯 · 타자 폼 마크 3 · 투수 폼 704b38e · 33차 시그니처 폼 · 60fps 저사양/태블릿 최적화)."
    ]
  },
  {
    v: "v0.45", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚾ 라이브 AI 타석 볼넷률(BB%) 현실화 — AI 투수 카운트 존 비율표 <code>AI_PITCH_ZONE_TUNE</code> + 모바일 390px 점검 (47차 · v0.45)</b> — 자율 개선 루프 47차. 46차(v0.44) 보고에서 열어 둔 한계를 닫았습니다: 라이브 AI 타석의 타율·홈런은 현실 밴드에 들어왔지만 <b>KBO 볼넷률 1.80% · MLB 0.45%</b> 로 너무 낮았습니다(고교 6.50% 는 정상).",
      "<b>🔎 원인</b> — AI 투수 <code>releaseRttsPitch</code> 가 <b>3볼 카운트에도 존에 86%(×제구 배율)</b>를 꽂고 있었습니다(<code>if (S.balls === 3) inZoneProb = 0.86 × brk × 제구</code> — MLB 는 0.98 이 0.96 으로 클램프). AI 타자는 3볼에서 스윙률이 0.07 이라 지켜보는데, 공이 거의 다 스트라이크라 볼넷이 날 수가 없었습니다.",
      "<b>⚙ ① AI 투수 카운트 존 비율표 <code>AI_PITCH_ZONE_TUNE</code></b> (<code>engine/rtts-defense.js</code>) — 기본(0~2볼) / 2스트라이크 / 3볼 세 값만 리그별로 분리했습니다. <b>고교 0.58 · 0.50 · 0.86</b>(46차 값 그대로 — 실측 <b>0-diff</b>) · <b>KBO 0.58 · 0.50 · 0.42</b> · <b>MLB 0.544 · 0.47 · 0.29</b>. 값은 예전과 같이 제구 배율 <code>_ctlK</code>(리그 변화구/제구 × KBO 스타 투수 제구)에 곱하고, 커리어 리그 키로 고릅니다(<code>aiPitchZoneTune()</code> · '바로 한 판'은 KBO 기본). 구속·구종·산포·유인구 분산·포수 사인 등 나머지 투구 로직은 그대로입니다.",
      "<b>🏏 ② 볼넷이 늘며 내려간 삼진율 보정</b> (<code>engine/gameplay-sim.js</code> · <code>decideAiBatter</code> 전용) — 타석 종료가 볼넷으로 빠지면 K% 가 함께 내려가 MLB 가 18% 아래로 벗어납니다. 46차의 압축된 컨택 배율 <code>0.90 + 0.10 × lc</code> 위에 <b>MLB(<code>lc 1.12</code>)만 0.94</b> 를 한 번 더 곱했습니다(고교 0.985 · KBO 1.000 은 그대로).",
      "<b>📊 실측 (before v0.44 → after v0.45 · 라이브 AI 타석 2,000 PA/리그 · 시드 20261231 · <code>releaseRttsPitch → decideAiBatter → makeBattedBall(\"ai\") → startBattedBall → tick</code>)</b>",
      "<b>표 핵심</b> — <b>KBO</b>: 타율 .2704 → <b>.2709</b> · OBP .2835 → <b>.3270</b> · HR/PA 2.60 → 2.55% · K 20.65 → 19.25% · <b>BB 1.80 → 7.70%</b>. <b>MLB</b>: 타율 .2652 → <b>.2529</b> · OBP .2685 → <b>.3130</b> · HR/PA 3.60 → 3.20%(HR/BIP 4.41 → 4.36%) · K 17.95 → <b>18.55%</b> · <b>BB 0.45 → 8.05%</b>. <b>고교</b>: .2642 / OBP .3120 / HR/PA 1.00% / K 23.95% / BB 6.50% — <b>46차와 완전히 동일(0-diff)</b>. 목표 밴드(KBO BB 6.0~9.5% · MLB BB 6.5~10.0% · 고교 BB 5.5~9.5% / 타율·HR/PA·K 밴드) <b>세 리그 모두 안</b>, 홈런 순서 MLB 3.20 &gt; KBO 2.55 &gt; 고교 1.00 유지.",
      "<b>🎯 ③ KBO S급/평균/하위 상대 격차 보존(라이브 1,000 PA/클래스)</b> — 타율 구자욱 <b>.3020</b> · 김도영 <b>.3376</b> &gt; 평균(65) <b>.2849</b> &gt; 하위(48) <b>.2468</b> · 헛스윙% 28.50/29.81 &lt; 33.45 &lt; 38.36(역순) · K% 15.4/15.9 &lt; 18.3 &lt; 23.1 · HR/PA 김도영 4.20 &gt; 구자욱 3.40 &gt; 평균 3.00 &gt; 하위 1.80 · 배럴% 9.96/16.73 &gt; 8.97 &gt; 5.63 · 클래스별 볼넷률 6.3~7.6%.",
      "<b>🔒 불변식</b> — 유저 수동 타격 40차(v0.38) 감각 <b>0-diff</b>(<code>judgeUserSwing</code> 500타석 before/after exit·launch·spray·barrel·foulContact·결과 완전 동일 · 헛스윙 14.8% · EARLY/LATE 아웃 95.3% · 2루타 9.8% · 홈런 1.8%). 유저 투구 <code>releaseAiPitch</code>·<code>judgeUserSwing</code>·<code>swingWindows</code> 함수 본문 <b>v0.44와 완전 동일</b>. 44차 투수(P) 수비 관여율 재측정 <b>고교 2.45% · KBO 2.74% · MLB 2.25%</b>(2~3%대 유지) · 45차 파울 추적·<code>carryBat</code>·<code>rttsRollChance</code> texas 6% · 46차 <code>aiBattedBall</code> 가중치 · 43차 <code>AIM_COMMIT_LOCK 0.25</code> · 42차 멀티 슬롯 · 41차 시뮬 타석 · 36차 수비 난이도 · 타자 폼 마크 3 · 투수 폼 <code>704b38e</code> · 시그니처 폼 — 모두 무변경. <code>verify17_fly.py</code> <b>0 FAIL</b> · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0.",
      "<b>📱 ④ 모바일 390×844 점검</b> — 타이틀/허브 · RTTS 수비 조준 · 타자 입장(<code>walkup</code>) 3화면을 390×844로 캡처해 직접 눈으로 확인했습니다(<code>tmp/task47/shots/mobile_title_390.png</code> · <code>mobile_aim_390.png</code> · <code>mobile_walkup_390.png</code>). 가로 스크롤 0 · 버튼 겹침 0 은 그대로였고, 실제로 겹친 곳 2군데만 최소 CSS로 고쳤습니다: ① <b>타석 등장 바(<code>#walkup-bar</code>)가 하단 독(문자 중계·스윙 버튼) 안에 들어가 글자가 포개짐</b> → 세로 폰에서 독 위로 올림(<code>bottom</code> 76px → <code>calc(safe-area + 186px)</code>, 등장 바 하단 658px · 독 상단 719/665px) ② <b>투수·타자 줄(<code>.matchup</code>)이 넘쳐 끝(.302)이 잘림</b> → 세로 폰에서 폰트 9.4px · 체력 바 30px · % 글자 10px 로 줄여 한 줄에 담고, 379px 이하는 가로 화면과 같은 축약형(<code>mu-short</code>)으로 전환. 체력 % 글자 크기는 인라인 스타일에서 클래스(<code>.stam-pct</code>)로 옮겼습니다. 데스크톱(1280×720) 레이아웃은 <b>0-diff</b>.",
      "<b>⚡ ⑤ 렌더 경량성 점검(무변경)</b> — <code>engine/scene-sync.js</code> · <code>engine/rtts-defense.js</code> · <code>engine/fielding-play.js</code> 에 <b>매 프레임 <code>new THREE.Vector3()</code>/<code>new THREE.Quaternion()</code> 0건</b>(투영·궤적은 모듈 스코프 스크래치 객체 <code>_scrP</code>/<code>_pvP</code> 재사용). 프레임마다 생기는 건 스윙 궤적(≤72점)·투구 미리보기(22점)·수비 목표점 <code>{x,z}</code> 정도의 작은 임시 객체뿐이라, 손대면 리스크만 커지는 구간이라 <b>건드리지 않았습니다</b>(렌더 코드 0줄 변경).",
      "<b>🔎 검증</b> — <code>tmp/task47/verify47.py</code>: ① before/after 3리그 × 2,000 PA 실측 표 + 밴드 판정 ② 고교 0-diff ③ 유저 수동 타격 0-diff 500타석 ④ KBO 클래스 격차 ⑤ 44차 투수 관여율 4,000타구 ⑥ 45차 rollChance ⑦ verify17_fly ⑧ 모바일 390×844 3화면 캡처·레이아웃 실측(가로 넘침·겹침·한 줄 잘림) ⑨ esprima·scope_check·pageerrors.",
      "<b>백업 완료</b> — 기존 <b>v0.44-stable</b>(dcdf6f9) 태그는 그대로 두었고, 작업 후 <b>/workspace/backups/baseball-3d_47th_stable</b> 에 통째로 백업했습니다. 변경 파일 6개: <code>engine/rtts-defense.js</code> · <code>engine/gameplay-sim.js</code> · <code>ui/hud-comm.js</code> · <code>assets/styles.css</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>.",
      "기존 기능 100% 보존(46차 AI 타구 모델·타율/홈런 밴드 · 45차 파울 추적·carryBat·내야 뜬공 6% · 44차 pComeR/pDiveR · 43차 AIM_COMMIT_LOCK 0.25·포수 사인 · 42차 멀티 슬롯 · 41차 KBO 스텟·시뮬 타율 · 40차 유저 타격 감각 · 36차 RTTS_DEF_TUNE · 타자 폼 마크 3 · 33차 시그니처 폼 · 60fps 저사양/태블릿 최적화)."
    ]
  },
  {
    v: "v0.44", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚾ 라이브 AI 타석 절대 타율·MLB 홈런 비율 현실화 — AI 타구 모델 <code>aiBattedBall</code> (46차 · v0.44)</b> — 자율 개선 루프 46차. 45차(v0.43)까지는 41차의 자동 시뮬 타석(<code>careerStarBatRoll</code>)만 현실 타율이었고, 직접 관전·투수 플레이하는 <b>라이브 AI 타석(<code>decideAiBatter</code> → <code>makeBattedBall</code> type <code>\"ai\"</code> → 실타구 물리·수비)</b>은 절대 타율 자체가 높았습니다(실측 KBO .473 · MLB .557 · 고교 .439 · MLB 홈런 HR/PA 14.90% = 인플레이의 18.1%). AI 타석 전용 경로만 최소 수정했습니다.",
      "<b>🔎 원인</b> — AI(type <code>\"ai\"</code>) 비배럴 타구의 출구속도 공식 <code>(27 + q^0.9 × 11.2) × 1.54</code> 가 <b>최소 41.6</b> 에서 시작해 사실상 모든 타구가 강한 라인드라이브(인플레이 65~70%가 안타)로 매핑됐고, MLB 는 <code>leaguePowerMul 1.12</code> 가 여기에 곱해져 <b>exit 56~62 & launch 20~36°가 홈런 구간</b>에 들어가 홈런이 5배 과도했습니다. AI 배럴(q≥0.90)은 launch 평균 19.9° 로 뜬공 아웃이 많고(M) 고교는 exit 가 낮아 배럴이 1루타가 되는 역전도 있었습니다.",
      "<b>🏏 ① AI 타석 전용 타구 모델 <code>aiBattedBall(q)</code> 신설</b> (<code>engine/gameplay-sim.js</code>) — <code>decideAiBatter</code> 가 만든 q(컨택·파워 스텟, 리그 컨택/파워, 투구 등급 반영)를 9가지 타구 종류(<b>약한 땅볼 · 땅볼 아웃 · 내야 관통 · 블룹 · 라인드라이브 · 2루타 · 뜬공 아웃 · 팝업 · 홈런</b>) 가중치로 매핑하고, 각 구간의 exit·launch·spray 를 엔진 수비 결과 맵(<b><code>tmp/task46/sweepmap.json</code></b> — exit 32~62 × launch ±12~52° × spray 4방향 × 3리그 실측)으로 보정했습니다. 리그 계수: 홈런 가중 <b>고교 0.066 · KBO 0.170 · MLB 0.160</b> · 2루타 가중 0.27/0.25/0.21 · 라인드라이브 기저 0.10/0.055/0.012(고교 &lt; KBO &lt; MLB 제값 유지). <code>type === \"ai\"</code> && inZone 일 때만 실행되고, 유저 수동 타격(type <code>\"normal\"</code>·<code>\"power\"</code>·<code>\"contact\"</code>)은 이 블록을 타지 않습니다.",
      "<b>⚙ ② AI 타자 스윙·컨택 보정 (<code>decideAiBatter</code> 전용)</b> — ① 존 안 스윙률 <b>0.60 → 0.68</b>(삼킨 삼진 감소) ② 유인구 추격 <b>0.13 → 0.25</b>(2스트라이크 경계 0.36/0.14 → 0.44/0.24) + 리그 존 비율 보정 <code>_chaseAdj = 0.58 / (0.58×leagueBrkMul)</code> — 고교 11.75%로 높던 볼넷률을 6.50%로 낮췄습니다 ③ <code>contactProb</code> 기준 <b>0.76 → 0.80</b> ④ 15차의 리그 컨택 배율(고교 0.85 · KBO 1.00 · MLB 1.12)을 contactProb 에는 <b>10% 폭(<code>0.90 + 0.10 × lc</code>)</b> 만 반영 — 고교 27.45% · MLB 17.25% 로 역방향으로 벌어져 있던 삼진율을 23.95% · 17.95% 로 정상화(리그 격차는 q 쪽 <code>(lc−1)×0.45</code> 와 <code>_sb.pow</code> 로 유지).",
      "<b>📊 실측 (before v0.43 → after v0.44 · 라이브 AI 타석 2,000 PA/리그 · 시드 20261231 · <code>releaseRttsPitch → decideAiBatter → makeBattedBall(\"ai\") → startBattedBall → tick</code>)</b>",
      "<b>표 핵심</b> — 고교: 타율 <b>.439 → .264</b> · HR/PA <b>0.00% → 1.00%</b> · 인플레이 아웃 <b>36.3% → 64.5%</b> · K 27.5→24.0% · BB 11.8→6.5% · 2B 1.25→3.40%. KBO: 타율 <b>.473 → .270</b> · HR/PA <b>1.05% → 2.60%</b> · HR/BIP 1.40→3.35% · 인플레이 아웃 38.5→65.8% · K 22.6→20.7% · BB 2.7→1.8% · 2B 8.45→4.75%. MLB: 타율 <b>.557 → .265</b> · HR/PA <b>14.90% → 3.60%</b>(HR/BIP <b>18.13% → 4.41%</b>) · 인플레이 아웃 32.7→67.7% · K 17.3→18.0% · 2B 6.40→5.25%. 목표 밴드: KBO 타율 .250~.285·HR/PA 1.8~3.2% · MLB 타율 .240~.275·HR/PA 2.8~4.2%(HR/BIP ≤8%) · 고교 타율 .245~.290·HR/PA 0.5~1.5% — <b>세 리그 모두 밴드 안</b>, 홈런 순서 MLB 3.60 &gt; KBO 2.60 &gt; 고교 1.00.",
      "<b>🎯 ③ KBO S급/평균/하위 상대 격차 보존(라이브 1,000 PA/클래스)</b> — 타율 구자욱 <b>.3035</b> · 김도영 <b>.3381</b> &gt; 평균(65) <b>.2882</b> &gt; 하위(48) <b>.2492</b> · 헛스윙% 구자욱 28.2 · 김도영 29.4 &lt; 평균 33.0 &lt; 하위 38.0(역순 유지) · HR/PA 김도영 4.30 &gt; 구자욱 3.40 &gt; 평균 3.10 &gt; 하위 1.90 · 배럴% 16.4/9.7 &gt; 8.8 &gt; 5.5.",
      "<b>🧤 ④ 44차 투수(P) 수비 관여율 재측정</b> — AI 타구 분포가 바뀌어 4,000타구 × 3리그(verify44 <code>P_SAMPLE_JS</code> 그대로)로 다시 쟀습니다: <b>고교 2.45% · KBO(바로 한 판) 2.74% · MLB 2.29%</b> (before 2.59 / 2.82 / 2.22% · 허용 1.8~3.8% 안). 느린 땅볼이 마운드 정면(|spray|&lt;5°)으로 가면 RTTS 투수 모드 <code>pComeR</code> 반경에 걸려 MLB 가 4.32%까지 올랐던 것을, 땅볼 좌우 분산 + 마운드 정면 확률 <code>pcP</code>(고교 0.235 · KBO 0.175 · MLB 0.13)로 되돌렸습니다. <code>pComeR</code>·<code>pDiveR</code> 값 자체는 그대로.",
      "<b>🔒 불변식</b> — 유저 수동 타격 40차(v0.38) 감각 <b>0-diff</b>: <code>judgeUserSwing</code> 500타석 before/after 비교 exit·launch·spray·barrel·foulContact·결과 완전 동일(헛스윙 12.5% · EARLY/LATE 아웃 95%+ · 2루타 8.0% · 홈런 1.7% 그대로). 45차 파울 끝까지 추적(<code>FOUL_CHASE_REACT 0.36</code>·<code>clampToFoulChase</code>) · 타자 입장 <code>carryBat</code> · 내야 뜬공 <code>rttsRollChance</code> texas 6% · 43차 <code>AIM_COMMIT_LOCK 0.25</code> · 42차 멀티 슬롯 · 41차 <code>careerStarBatRoll</code>·contact 부호 — 모두 무변경. <code>verify17_fly.py</code> <b>0 FAIL</b> · esprima 0 · <code>scope_check.py</code> unresolved 0 · pageerrors 0 · consoleErrors 0.",
      "<b>🔎 검증</b> — <code>tmp/task46/verify46.py</code>: ① before/after 3리그 × 2,000 PA 실측 표 ② KBO S급·평균·하위 격차 ③ 유저 수동 타격 0-diff ④ 44차 투수 관여율 4,000타구 재측정 ⑤ 45차 파울·내야 뜬공 핵심·<code>verify17_fly</code>·esprima·pageerrors. 참고: KBO·MLB 볼넷률(1.8%·0.5%)이 낮은 것은 AI 투수(<code>releaseRttsPitch</code>)의 3볼 카운트 86% 존 투구 구조 때문이고, 이번 범위(decideAiBatter·<code>\"ai\"</code> 분기) 밖이라 건드리지 않았습니다.",
      "<b>백업 완료</b> — 기존 <b>v0.43-stable</b>(6ef47f3) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_46th_stable</b> 에 통째로 백업했습니다. 변경 파일 4개: <code>engine/gameplay-sim.js</code> · <code>data/patch-notes.js</code> · <code>index.html</code> · <code>ARCHITECTURE.md</code>.",
      "기존 기능 100% 보존(45차 파울 추적·carryBat·내야 뜬공 6% · 44차 pComeR/pDiveR · 43차 AIM_COMMIT_LOCK 0.25 · 42차 멀티 슬롯 · 41차 KBO 스텟·시뮬 타율 · 40차 유저 타격 감각 · 36차 RTTS_DEF_TUNE · 타자 폼 마크 3 · 33차 시그니처 폼)."
    ]
  },
  {
    v: "v0.43", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>⚾ 파울 타구 끝까지 추적 · 타자 입장 배트 자세 · 내야 뜬공 5~7% 아슬아슬한 플라이 (45차 · v0.43)</b> — 사용자 \"파울 타구 좀 끝까지 안 따라가는 버그가 있네 라인 끝까지는 따라가게 고쳐줘\" · \"그 타자 들어올때 배트 위치 생각 안한거 같애 되게 부자연 스러우니까 고쳐주고\" · \"그 유격수 같은거 할때 플라잉 아웃 타구 같은건 아주 가끔 좀 받기 어렵게 줘\" → \"한 5~7%로 맞춰줘\": 세 가지를 한 번에 고쳤습니다.",
      "<b>🧤 ① 파울 타구 — 파울 라인·관중석 벽 끝까지 끝까지 쫓는다</b> — ① 반응 시각 <code>FOUL_CHASE_REACT</code> <b>0.50 → 0.36초</b>. ② 파울 땅볼·바운드에 <code>play.foul = true</code>가 찍히는 순간 야수가 제자리에 멈춰 서던 <code>foulWatch</code>를, <b>공이 아직 굴러가는 동안은 계속 추격</b>으로 바꿨습니다 — <code>foulRollRestPoint()</code>가 실제 공 물리(<code>stepGroundBall</code>·<code>foulStandsSurf</code>)로 공이 멈출 지점을 예측해 그곳까지 달려가고, 공이 관중석·경계에 멈추면 그 공 앞 경계까지 마저 달려가 0.35m 안에서 지켜봅니다(파울 데드볼 판정·주자 복귀·투구 카운트는 그대로). ③ 새 경계 <code>clampToFoulChase()</code>: 윙 스탠드 벽 0.5m 앞(파울 라인 바깥 vW=14.256-0.01414·aW)·백스톡 벽 앞 r15.2까지 — 기존 <code>clampToStadium</code> 옆 경계가 외야 쪽 파울 지역에서 실제 스탠드 벽보다 8~10m 안쪽이라 중간에 멈추던 것을 <b>파울을 쫓는 야수에 한해</b> 넓혔습니다(다른 야수·페어 타구 경계는 0-diff).",
      "<b>📊 실측 (before v0.42 → after v0.43 · 공 물리·판정 0-diff)</b> — 파울 뜬공(좌측 라인·관중석): foul 후 이동 <b>0.7m → 3.8m</b> · 최종 공↔야수 <b>6.9m → 2.5m</b> · 깊은 파울 뜬공(외야 라인): <b>17.1m → 0.3m</b>(추격 23.1m → 44.0m, 공이 멈춘 자리까지) · 파울 땅볼(좌·우측 라인): before fouler 없음·foul 후 0m → after <b>19.6m / 20.3m 추격</b> · 최종 거리 <b>20.4m→4.7m · 20.5m→2.9m</b> · 파울 라인드라이브: foul 후 이동 <b>0.7m → 20.9m</b> · 최종 <b>34.1m → 13.6m</b> · 약한 굴림: foul 후 0m → <b>17.4m</b>. 파울 플라이 포구(3케이스)는 before·after 모두 그대로 포구.",
      "<b>🏏 ② 타자 입장(walkup) — 배트를 오른손에 쥐고 오른 어깨 앞에 세워 들고 걷는다</b> — 야수 전력질주 모션(<code>poseFielder \"run\"</code>) 위에 배트를 고정 각도로 얹고 팔을 그대로 흔들던 것을, 입장 시 <b>걷기 리듬</b>(stride 0.55→<b>0.42</b> · runPh 7.4→<b>6.3</b>) + <b><code>carryBat</code></b> 자세로 바꿨습니다: 오른손이 배트 그립 중간(손에서 <b>9cm 위</b>)을 쥐고 배트는 <b>(0.14, 0.94, -0.31)</b> 방향(위·뒤로 비스듬히)으로 오른 어깨 앞에 안정적으로 서고, <b>오른팔은 아주 작게만</b> 흔들리며 왼팔만 자연스럽게 스윙합니다. 오른손 흔들림 y <b>25cm → 2cm</b> · z <b>27cm → 8cm</b>. 손↔그립 <b>9cm 밀착</b> · 배트 축↔어깨/헬멧/목/몸통 관통 <b>0</b>. 퇴장(고개 숙임)은 기존 그대로(배트 숨김 · gazePitch 0.62). 캡처 3장 <code>tmp/task45/shots/walkup_02.png</code> · <code>walkup_05.png</code> · <code>walkup_085.png</code> 직접 육안 검수 완료.",
      "<b>🥎 ③ 내야(SS·2B·3B·1B) 뜬공 — 6%는 '받기 어려운 아슬아슬한 플라이'</b> — ① <code>rttsBiasHit</code> 내야 분기: 기존 땅볼 72% / 뜬공 28% 분포에서 전체의 <b>6%</b>만 <b>깊은 텍사스(exit 36.4~38.0 · launch 19~30° · 머리 위·뒤)</b> 또는 <b>옆 갭·라인 경계(spray ±10.5~15° · exit 30~36 · launch 15~28°)</b>로 뽑습니다 — 나머지 94%(땅볼 72%·쉬운 뜬공 22%)는 그대로. 실측 2,000타구(시드1): SS <b>5.07%</b> · 2B <b>5.30%</b> · 3B <b>6.09%</b> · 1B <b>5.35%</b> (4시드 풀드 8,000타구 5.49~6.87%) · before 0%. hard 플라이 낙하 거리 평균 12.3~19.4m로 쉬운 뜬공(6.6~8.1m)보다 훨씬 멀어 전력질주·다이빙이 필요합니다. ② 실제 RTTS 찬스 경로 <code>rttsRollChance</code>에서도 SS·2B·3B 뜬공을 <b>13.1~13.4% → 5.8~6.2%</b>로 줄이고(texas 10%→6% · 팝플라이 3% 제거 → 직선타 15%로 흡수 · 피벗 9%/r<0.15 · 병살 8%/r<0.23), <code>rttsChanceAccept</code>·<code>rttsChanceBall</code>의 texas 조건을 넓혔습니다: 출발→낙하 <b>4.6~11.5m → 5.5~12.8m</b> · 뒤 18m · 옆 12.5m · <code>ac.d ≤ 13.2</code> · 2번째 야수와 여유 0.5→0.3 · launch 33~46 · 옆 ±10°. 실측 d0 <b>5.00~11.45m → 5.56~12.72m</b>(avg 8.2~8.6 → 8.7~9.3) · 채움 60/60. 1루수·외야(CF) 분포는 100% 그대로.",
      "<b>🔎 검증</b> — <code>verify45.py</code>: ① 파울 10 시나리오 before/after 표 + 공 물리·판정 0-diff ② walkup 3프레임 캡처·그립 9cm·방향·관통 클리어런스·퇴장 보존 ③ 내야 뜬공 4포지션 × 2,000타구(시드 4개 풀드 8,000) + rttsRollChance + texas 낙하 거리 ④ 회귀: 44차 투수(P) 관여율 4,000타구 × 3리그 0-diff(2~3%대) · 43~40차 불변식 · verify17_fly 0 FAIL · esprima 0 · scope_check 0 · pageerrors 0 · consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.42-stable</b>(ad84867) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_45th_stable</b> 저장본도 남겼습니다. 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d)에 동일 v0.43 반영.",
      "기존 기능 100% 보존(44차 pComeR·pDiveR 투수 관여율 2~3% · 43차 AIM_COMMIT_LOCK 0.25·포수 사인 0.97/0.99/0.96 · 42차 멀티 슬롯 5 · 41차 KBO 스텟 배율·contact 1+·careerStarBatRoll 현실 타율 · 40차 타격 밸런스·지면 마찰 0.85/0.59·0.82/0.55·고교 mov 0.50 · 39차 타깃 존 투명도·조준 잠금·×0.16 슬로우 · 36차 포구/다이빙 반경·PRECISE_THROW_TS 0.16 · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify45.py + verify17_fly 0 FAIL · 패치노트 v0.43 · 타이틀 버전 동기화"
    ]
  },
  {
    v: "v0.42", date: "2026.12.31", latest: false, newLabel: "",
    items: [
      "<b>🧤 투수(P) 수비 관여율 2~3%대로 축소 (44차 · v0.42)</b> — 사용자 \"투수가 수비해야 하는거 거의 한 2~3%정도로 줄여줘\": 투수 모드에서 마운드에 선 투수가 잡아내던 타구를 <b>글러브·발밑 컴백 반경</b>으로 대폭 줄여, 전체 인플레이 타구 중 투수가 배정(<code>chaser===7</code>)되거나 포구하는 비율을 <b>고교 19.74% → 2.59% · KBO 11.87% → 2.82% · MLB 6.99% → 2.22%</b> 로 맞췄습니다(동일 시드 4,000타구 · in-play 1,160~1,530타구 실측).",
      "<b>📏 무엇이 바뀌나</b> — ① <code>RTTS_DEF_TUNE</code> 에 투수 전용 <b>컴백 반경 <code>pComeR</code></b>(고교 <b>0.20</b> · KBO <b>0.32</b> · MLB <b>0.40</b>m)과 <b>다이빙 반경 <code>pDiveR</code></b>(<b>2.10 / 1.90 / 1.75</b>m)을 신설했습니다 — 다른 포지션의 포구 반경(<code>catchR</code>·<code>foulCatchR</code>·<code>diveAirR</code>·<code>diveGroundR</code>)과 정밀 송구 수치는 100% 그대로입니다. ② <code>rttsTryField()</code>: 투수(비다이빙)의 <b>낮게 날아오는 센터 강습 타구·땅볼(<code>launch &lt; 15</code>)</b> 은 공중·지면 모두 <code>pComeR</code> 안에 들어와야만 잡습니다 — <b>마운드 옆 1.0~1.5m 로 빠지는 땅볼은 이제 내야수(2루수·유격수)가 처리</b>합니다. <b>마운드 위 팝플라이(<code>launch ≥ 15</code>)와 파울 팝업</b>은 기존 반경 그대로 정상 포구, 다이빙은 <code>pDiveR</code> 로만 제한(사용자가 직접 Space·버튼으로 다이빙했을 때).",
      "<b>🏃 땅볼 chaser 배정·뜬공 배정도 함께 축소</b> — <code>rttsReachOnGround(ent, baseR)</code> 에 글러브 시작 반경 인자를 추가해 투수는 <code>pComeR</code> 을 씁니다(43차의 고정 1.4m 가 옆으로 지나가는 땅볼까지 투수 chaser 로 배정하던 원인 · 포수 등 다른 포지션은 기본 1.4m 그대로). 또 투수 뜬공 배정(<code>fielding-play.js</code>)에 <b><code>play.launch ≥ 15</code></b> 조건을 더해 저탄성 라인·원바운드성 타구는 투수 몫에서 뺐습니다(뜬공·팝업만 투수).",
      "<b>🔎 검증</b> — <code>verify44.py</code>: ① 동일 시드 4,000타구 전(v0.41)·후(v0.42) 리그별 표 — <b>고교</b> in-play 1,160: 관여 <b>229(19.74%) → 30(2.59%)</b> · <b>KBO</b> 1,382: <b>164(11.87%) → 39(2.82%)</b> · <b>MLB</b> 1,530: <b>107(6.99%) → 34(2.22%)</b> (모두 2.0~3.5% 안착 · 실제 타격 접촉점(투구 위치)에서 시작하는 현실 모드에서도 2.38~2.86%) ② 크래프트: 마운드 팝플라이(ex 18 · launch 38/44° · spray 0/4°) <b>4/4 chaser 7 + 포구 유지</b> · 정면 컴백(spray 0°) <b>9/9 투수 포구 유지</b> · 마운드 옆 1.0~1.5m 땅볼 9종 <b>v0.41 7/9 투수 포구 → v0.42 0/9 (2루수 처리)</b> · 경계 0.25m 투수 포구 / 0.50m 무관여 ③ 타 포지션(SS·2B·CF) 반경 훅·1,000타구 시뮬 <b>0-diff</b> ④ 43차 연타 잠금(0.25초)·시작 반경·포수 사인·42차 멀티 슬롯 회귀 유지 · verify17_fly 0 FAIL · esprima 0 · scope_check 0 · pageerrors 0 · consoleErrors 0 (verify44.py PASS 106 · FAIL 0).",
      "<b>백업 완료</b> — 기존 <b>v0.41-stable</b>(3d5a6f5) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_44th_stable</b> 저장본도 남겼습니다. 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d)에 동일 v0.42 반영.",
      "기존 기능 100% 보존(43차 AIM_COMMIT_LOCK 0.25·시작 조준 반경 0.92~1.08 / 0.95~1.12 / 0.98~1.14·포수 사인 0.97/0.99/0.96 · 42차 멀티 슬롯 CAREER_MAX_SLOTS 5·레거시 자동 마이그레이션 · 41차 KBO 스텟 배율·contact 1+·careerStarBatRoll 현실 타율 밴드 · 40차 타격 밸런스·지면 마찰 0.85/0.59·0.82/0.55·고교 mov 0.50 · 39차 타깃 존 투명도·조준 잠금·×0.16 슬로우 송구 준비·예약 송구 정밀 진입 · 36차 포구/다이빙 반경·조준 시간·존 경계·감도·PRECISE_THROW_TS 0.16 · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify44.py + verify17_fly 0 FAIL · 패치노트 v0.42 · 타이틀 버전 동기화"
    ]
  },
  {
    v: "v0.41", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>🎯 정밀 송구 연타 버그 수정 + 투수 수비 축소 + 포수 사인 타격 허용 (43차 · v0.41)</b> — 사용자 \"그냥 연타 두번해서 송구 잘 되는 버그있음\" · \"투수 플레이 할때 투수가 수비 참여하게 계속 시킨대 그러니까 이상한 공 하지 말고 투수가 수비 참여 잘 안나어게 해줘\" · \"포수 사인에 던졌을때도 쳐지게 해줘\": 세 가지를 한 번에 고쳤습니다.",
      "<b>⏱ 정밀 송구 더블탭/연타 차단</b> — 조준에 들어간 직후 <b>실시간 0.25초(<code>AIM_COMMIT_LOCK = 0.25</code>)</b> 동안은 <b>모든 확정 경로</b>(송구 버튼 1·2·3·홈 · 키보드 Space/Enter · 화면 클릭/터치 탭)를 무시합니다. <code>rttsAimCommit()</code> 안에 가드를 둔 것이라 두 번 연타해도 발사되지 않고 조준이 그대로 유지됩니다. 또 시작 조준점을 바깥 가장자리로 옮겼습니다 — <b>고교 0.92~1.08 · KBO 0.95~1.12 · MLB 0.98~1.14</b>(기존 0.58~0.76 · 0.64~0.80 · 0.70~0.86). 이제 <b>조준 없이 바로 발사하면 100% OK 끝자리/MISS</b>이고 가운데로 맞춰야 GOOD/PERFECT가 나옵니다(500회 샘플 PERFECT 0% · GOOD 0%). 39차의 존 투명도·조준 중 이동 잠금·슬로우 송구 준비·예약 송구 정밀 진입은 그대로입니다.",
      "<b>🧤 투수(P) 수비 찬스 대폭 축소 — '이상한 공' 제거</b> — ① <b>투수 모드 타구 편향 제거</b>: <code>rttsBiasHit</code> 이 투수(P)일 때 46% 확률로 타구를 투수 정면(약한 땅볼·강습 정면타)으로 강제로 몰던 분기를 삭제하고 일반 타구 분포를 그대로 쓰게 했습니다. ② <b>뜬공</b>: <code>pd0 ≤ 8.5 &amp;&amp; pd0 ≤ minD + 2.0</code> → <b><code>pd0 ≤ 3.8 &amp;&amp; pd0 &lt; minD − 0.5</code></b> — 마운드 바로 위 팝플라이이면서 내야수보다 0.5m 이상 확실히 가까울 때만 투수. ③ <b>땅볼</b> <code>rttsPitcherGroundReach</code>: <code>2.8초 · 마운드 반경 13m</code> → <b><code>1.6초 · 마운드 중심 4.2m 이내 · 내야수보다 0.5m 이상 가까울 때만</code></b>. 500타구 실측: <b>땅볼 투수 chaser 배정 61/119(51.3%) → 0/104(0%)</b>, 투수가 공을 잡은 타구 <b>35/165(21.2%) → 11/165(6.7%)</b>. 마운드 정면 땅볼·팝업은 여전히 투수가 잡고, 옆으로 빠지는 땅볼은 전부 내야수가 처리합니다.",
      "<b>🥎 포수 사인 일치 투구도 타자가 친다</b> — 사인 일치 시 헛스윙/약한 타구 유도 보정을 완화했습니다: <code>contactProb</code> 사인+코스 <b>0.89 → 0.97</b> · 사인 또는 코스 <b>0.95 → 0.99</b> · 타구 질 <code>q</code> <b>0.84 → 0.96</b>. 2,000구 실측 <b>사인+코스 모두 일치</b>: 컨택률 <b>63.61% → 68.30%</b> · 인플레이율 <b>40.45% → 44.45%</b> · 평균 타구질 <b>0.577 → 0.649</b> · 배럴(강타) <b>3.2% → 21.5%</b> · 장타성 타구 <b>36.8% → 47.2%</b>. 사인 불일치(70.12% / 44.00%)와는 자연스러운 소폭 차이만 남습니다. 사인 표시(에메랄드 마크·배지·콜아웃)와 XP 보너스는 그대로.",
      "<b>🔎 검증</b> — <code>verify43.py</code>: ① 조준 진입 t=0.00/0.05/0.15/0.24초에서 송구 버튼·Space·Enter·캔버스 탭·직접 호출 전부 <b>발사 0(조준 유지 · timeScale 0.16)</b>, t≥0.25초에서 5개 경로 모두 정상 발사(등급 ok/miss) ② 시작 반경 500회 샘플 고교·KBO·MLB 모두 <b>PERFECT 0 · GOOD 0</b> ③ 투수 수비 전/후 500타구 비교표(뜬공·땅볼 분리) + 마운드 팝업/정면 땅볼 여전히 투수 포구 실측 ④ 포수 사인 2,000구 전/후 컨택·인플레이·배럴 비교표 ⑤ 회귀 verify41(적응형) 79/0 · verify17_fly 0 FAIL · 멀티 슬롯 확인 · esprima 0 · scope_check 0 · pageerrors 0 · consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.40-stable</b>(d49544b) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_43rd_stable</b> 저장본도 남겼습니다. 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d)에 동일 v0.41 반영.",
      "기존 기능 100% 보존(42차 멀티 슬롯 CAREER_MAX_SLOTS 5 · 레거시 자동 마이그레이션 · 41차 KBO 스텟 배율·contact 1+·careerStarBatRoll 현실 타율 밴드 · 40차 타격 밸런스·지면 마찰 0.85/0.59·0.82/0.55·고교 mov 0.50 · 39차 타깃 존 투명도·조준 잠금·×0.16 슬로우 송구 준비·예약 송구 정밀 진입 · 36차 포구/다이빙 반경·조준 시간·존 경계·감도·PRECISE_THROW_TS 0.16 · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify43.py + verify41(적응형) + verify17_fly 0 FAIL · 패치노트 v0.41 · 타이틀 버전 동기화"
    ]
  },
  {
    v: "v0.40", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>💾 커리어 멀티 슬롯 — 커리어를 동시에 최대 5개까지 저장·전환·생성·삭제 (42차 · v0.40)</b> — 사용자 \"커리어 동시에 여러게 할 수 있게 해줘\": 이제 하나의 기기에 투수 커리어·타자 커리어·고교/ KBO 커리어를 <b>슬롯 1~5</b>에 따로따로 만들어 동시에 키울 수 있습니다. 기존에 하던 커리어는 <b>슬롯 1</b>로 자동 이어집니다(데이터 100% 그대로).",
      "<b>🔑 저장 구조</b> — <code>CAREER_MAX_SLOTS = 5</code> · 메타 <code>baseball3d_v26_career_meta</code> <code>{ version:1, activeId, slots:[{ id, updatedAt, summary }] }</code> · 슬롯 본문은 <code>baseball3d_v26_career_slot_1</code> ~ <code>baseball3d_v26_career_slot_5</code> 로 분리 저장(키 오염·용량 안전). <b>레거시 단일 키 <code>baseball3d_v26_career</code> 자동 마이그레이션</b>: 메타가 없을 때 딱 1회 <code>slot_1</code>로 복사하고 <b>원본 레거시 키는 삭제하지 않고 보존</b>합니다. 메타가 이미 있으면 삭제한 슬롯이 레거시에서 되살아나지 않습니다.",
      "<b>🔄 슬롯 전환·생성·삭제</b> — <code>careerListSlots</code>(1~5번 빈 슬롯 포함 이름·포지션·리그·구단·연차/경기·OVR·등급·최근 저장 시각) · <code>careerSelectSlot</code>(전환 전 현재 슬롯 저장 → 대상 슬롯을 localStorage 에서 새 JSON 객체로 로드 · <code>careerResult</code>·XP 로그·훈련 결과·구종 배너·라이브 시뮬·카드/오버레이·<code>RTTS_POS</code>·팀/구장 전부 리셋 = <b>슬롯 간 데이터 누수 0</b>) · <code>careerCreateInSlot</code>/<code>careerNewInSlot</code>(빈 슬롯만 · 찬 슬롯 덮어쓰기 금지) · <code>careerDeleteSlot</code>(그 슬롯만 삭제 · 활성 슬롯을 지우면 남은 슬롯 중 <b>가장 최근 저장본 자동 활성</b>, 없으면 빈 상태).",
      "<b>🖥 타이틀 · 슬롯 관리 모달 · 허브</b> — 타이틀 메인 버튼은 그대로 <b>커리어 이어하기</b>, 바로 아래 컴팩트한 <b>💾 슬롯 관리 (N/5)</b> 버튼 추가. 슬롯 관리 모달에서 찬 슬롯은 <b>활성 배지 · 구단 · 리그 · 포지션 · 이름 · OVR(등급) · 연차/경기 · 저장 시각</b> + [이어하기]/[현재 슬롯] · [삭제(정말 삭제? <b>2단계 인라인 확인</b> + 취소)], 빈 슬롯은 <b>슬롯 N · 비어 있음</b> + [＋ 새 커리어 시작]. 모달의 <b>[＋ 새 커리어]</b> 버튼은 <b>빈 슬롯에만</b> 생성 모달을 열어 기존 슬롯을 덮어쓰지 않으며, <b>5/5 꽉 차면</b> 경고 문구와 함께 차단하고 삭제/전환을 안내합니다. 커리어 허브 헤더에도 작은 <b>💾 슬롯</b> 전환 버튼 1개 추가(기존 4탭·홈 레이아웃 유지).",
      "<b>🧹 설정 초기화 안전화</b> — <code>#set-reset-btn</code> 은 전체 삭제가 아니라 <b>현재 활성 슬롯만</b> 초기화·삭제합니다(확인 문구에 현재 슬롯 번호·선수명 표시 · 다른 슬롯은 그대로 유지 · 남은 슬롯이 있으면 가장 최근 슬롯 자동 활성).",
      "<b>🔎 검증</b> — <code>verify42.py</code>: ① 레거시 단일 키만 있는 상태 → <code>slot_1</code> 자동 마이그레이션 + 레거시 키 원본 보존 + 전 필드 100% 일치 + 마지막 슬롯 삭제 후 새로고침에도 레거시 재마이그레이션 0 ② 슬롯 1(SS 두산)·슬롯 2(P KIA)·슬롯 3(CF 고교) 동시 생성·개별 저장·전환·새로고침 영속성 ③ 슬롯 2·3 변조 후 슬롯 1 바이트 불변(오염 0)·이전 객체 참조 영향 0 ④ 빈 슬롯 4 [＋ 새 커리어 시작] → 생성 모달 → 슬롯 4 저장(기존 1~3 바이트 불변) · 허브 [슬롯] 버튼 ⑤ 5/5 에서 6번째 생성 차단(안내 모달·경고·찬 슬롯 덮어쓰기 0) ⑥ 비활성 삭제 2단계 확인/취소 · 활성 삭제 → 최근 슬롯 자동 활성 · 마지막 삭제 후 빈 상태 + 새로고침 ⑦ 설정 초기화 = 활성 슬롯만 삭제 ⑧ 390px 모바일 레이아웃 실측 + 스크린샷 3장 ⑨ esprima·scope_check 0 · pageerrors 0 / consoleErrors 0 · 게임플레이 로직 파일 0-diff.",
      "<b>백업 완료</b> — 기존 <b>v0.39-stable</b>(877ab03) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_42nd_stable</b> 저장본도 남겼습니다. 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d)에 동일 v0.40 반영.",
      "기존 기능 100% 보존(41차 KBO 스텟 체감 배율·contact 1+ 부호 수정·careerStarBatRoll 현실 타율 밴드 · 40차 타격 밸런스·지면 마찰 0.85/0.59·0.82/0.55·고교 mov 0.50 · 39차 타깃 존 투명도·조준 잠금·×0.16 슬로우 송구 준비·예약 송구 정밀 진입 · 38차 구간 색 4종·sRGB 보정·NormalBlending · 37차 상하 반전 수정·크기·원형 · 36차 RTTS_DEF_TUNE 11수치·PRECISE_THROW_TS 0.16 · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · 35차 2루 선착 세이프 · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify42.py + verify41(적응형) + verify17_fly 0 FAIL · 패치노트 v0.40 · 타이틀 버전 동기화"
    ]
  },
  {
    v: "v0.39", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>⚡ KBO 상대 투수·타자 스텟 체감 폭 대폭 확대 (41차 · v0.39)</b> — 사용자 \"스텟에 따른 성능 변화 존재하지?\" → \"반영 잘 된다고 생각해?\": KBO 실제 선수 스텟(tat)이 커리어 KBO 경기에서만 반영되는데 그 배율이 너무 좁아 체감이 거의 안 되던 것을 확 넓혔습니다. <b>바로 한 판 · 고교 · MLB · 유저 본인 투구/타격은 100% 그대로(변화 0)</b>.",
      "<b>🔥 상대 투수 (제구·구위·구속)</b> — <code>careerStarPitchKmh</code>: <code>clamp((vel−65)×0.26, −4, +9)</code> → <b><code>clamp((vel−65)×0.42, −8, +14)</code> km/h</b>(pk 없는 투수) · <code>careerStarPitchScalars</code>: <b>제구 <code>ctl</code> 0.0022/0.90~1.10 → <code>0.0055 · 0.78~1.24</code></b>(±22~24%) · <b>변화구 <code>brk</code> 0.0025/0.88~1.12 → <code>0.0065 · 0.72~1.28</code></b>(±28%). 에이스는 보더라인 칼제구 + 묵직하게 꺾이는 변화구, 약한 투수는 볼·실투가 확 늘고 변화구가 밋밋해집니다. KBO 구종별 실측 구속(pk)이 있는 로스터 투수는 실제 구속 그대로 두고 제구·구위 스텟이 크게 작용합니다.",
      "<b>🛠 타자 (컨택·장타) + 기존 부호 버그 수정</b> — <code>careerStarBatScalars</code>: <b>contact 배율이 6차 이후 <code>1 − clamp(con·eye …)</code> 로 역방향</b>(con·eye 높은 타자가 오히려 헛스윙↑)이던 것을 <b><code>1 + clamp((con−65)×0.0030 + (eye−65)×0.0012, −0.14, 0.22)</code>, 0.86~1.22</b> 로 바로잡고 폭을 넓혔습니다(기존 0.0010/0.0004 · 0.90~1.06). 이제 구자욱(1.094)·김도영(1.059) 같은 컨택 타자는 컨택↑·헛스윙↓, 하위 타자(0.929)는 헛스윙↑. <b>장타 <code>pow</code>: (−0.03~+0.05) → <code>clamp((pow−65)×0.0032, −0.09, +0.14)</code></b> — 김도영(+0.099)·오스틴(+0.090)급 거포는 타구 질(q)이 확 올라가 장타·홈런이 늘고 하위 타선(−0.054)은 약타구가 됩니다.",
      "<b>📊 현실 타율 — KBO 시뮬 타석(<code>careerStarBatRoll</code>) 재매핑</b> — 사용자 \"실제 타율 나올 정도는 되야해\"(16:06): 하이라이트 스킵·자동 시뮬 타석(<code>rttsSimOnePA</code>)의 결과확률을 con·eye·pow 로 직접 정하고 누적 경계를 조각별 선형으로 대응시켰습니다. 목표 타율 <code>clamp(0.267 + (con−65)×0.0020 + (eye−65)×0.0008 + (pow−65)×0.0004, 0.200, 0.345)</code> · 볼넷 <code>0.080+(eye−65)×0.0018</code>(0.050~0.130) · 삼진 <code>0.205−(con−65)×0.0022−(eye−65)×0.0008</code>(0.100~0.300) · 홈런 <code>0.026+(pow−65)×0.0014</code>(0.008~0.060) · 2루타 <code>0.050+(pow−60)×0.0007</code>(0.025~0.085). <b>실측 타율: 구자욱 .334 · 김도영 .319 · 오스틴 .324 (목표 .300~.345) / 평균 .267 (.255~.280) / 하위 .213 (.200~.240)</b> — before v0.38 은 .326~.356 로 높고 좁았습니다. 삼진% 13.8/16.3/15.6 &lt; 20.5 &lt; 25.6 · 볼넷% 11.2 &gt; 8.0 &gt; 5.0 · 홈런% 김도영 6.0 vs 평균 2.6 vs 하위 0.8 · 장타율 .615/.552 vs .419 vs .290. 난수 소비 1개 그대로 · 유저 본인 타자 제외 · KBO 커리어만(quick/hs/mlb 0변화).",
      "<b>🔎 검증</b> — <code>verify41.py</code>: ① 투수 실제 <code>releaseAiPitch</code> 400구/클래스 — S급(90·90·90) vs 하위(48·48·48) <b>구속 161.6 vs 143.8 km/h(차 17.75 · before 10.63)</b> · <b>존 안 비율 61.3% vs 54.5%</b>(차 6.8%p · before 0.8%p) · <b>슬라이더 낙차 53.07 vs 40.58cm</b>(136km/h 동일 구속 환산 · 차 12.49cm) ② 실제 로스터: 곽빈(ctl78·brk90) vs 양현종(ctl62·brk52) — 존안 62.3% vs 58.0% · 슬라이더 낙차 53.15 vs 41.35cm (pk 구속 151.4 vs 137.3) ③ AI 타석 소크(PA 2,800/클래스 · 비행 600 + 결정 2,200) — 헛스윙률 구자욱 20.5% · 김도영 22.7% < 평균 26.1% < 하위 32.0%(before 구자욱 28.6% > 평균 26.1% 역방향) · 삼진 9.6/11.0 < 11.4 < 15.4% · 배럴 16.0% vs 0.0% · 장타 13.3% vs 10.7% ④ 시뮬 타석 타율 밴드(위) ⑤ quick/hs/mlb AI 투구 12/12 시드 · 유저 투구 6/6 시드 · MLB AI 타자 400표본 완전 동일 ⑥ esprima·scope_check 0 · pageerrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.38-stable</b>(b54bff6) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_41st_stable</b> 저장본도 남겼습니다. 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d)에 동일 v0.39 반영.",
      "기존 기능 100% 보존(40차 타격 밸런스·지면 마찰력 0.85/0.59·0.82/0.55·고교 mov 0.50 · 39차 타깃 존 투명도·조준 중 이동 잠금·×0.16 슬로우 송구 준비·예약 송구 정밀 진입 · 38차 구간 색 4종·sRGB 보정·NormalBlending · 37차 상하 반전 수정·크기·원형 · 36차 RTTS_DEF_TUNE 11수치·PRECISE_THROW_TS 0.16 · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · 35차 2루 선착 세이프 · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify41.py + verify40(적응형) + verify38b(적응형) + verify17_fly 0 FAIL · 패치노트 v0.39 · 타이틀 버전 동기화"
    ]
  },
  {
    v: "v0.38", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>⚾ 타격 밸런스 개편 (40차 · v0.38) — 치기 쉽게 + 타이밍 어긋나면 땅볼/플라잉 아웃 + 2루타↑</b> — 사용자 \"좀 치기 쉽게 해주는 대신에 좀 타이밍 잘 못맞추면 땅볼아웃 되거나 플라잉 아웃 되게 해주는 대신에 2루타좀 잘 나오게 해줘\": <b>스윙 컨택 창 확대</b> — 존 안 <code>wContact 0.175→0.215</code> · 보더라인 <code>0.125→0.155</code> · <code>wPerf 0.045→0.048 · wGreat 0.075→0.082 · wGood 0.115→0.128</code> · 존 밖 보더라인 허용 <code>outDist 0.08→0.10</code> (먼 볼은 여전히 헛스윙). <b>교체 타구 파울 0.42→0.24</b>.",
      "<b>🪨 EARLY/LATE 약타구는 확실한 인플레이 아웃</b> — 약타구(<code>q&lt;0.52</code> 비배럴)를 두 갈래로 분리: <b>55% 땅볼 아웃</b>(발사각 <code>-10°~+5°</code> · 출구속도 raw <code>21~27 m/s</code> = 실측 32~42 m/s · 내야 처리권 <code>±3~±22°</code>) · <b>45% 뜬공·팝업 아웃</b>(발사각 <code>+36°~+58°</code> · raw <code>27~31 m/s</code> = 실측 42~48 m/s). 파울 도배가 줄고 실제 땅볼아웃·플라이아웃이 쏟아집니다.",
      "<b>💥 2루타↑ — GREAT/PERFECT 갭 라인드라이브</b> — 배럴 정타의 <b>24%</b>를 좌중간·우중간 갭 라인드라이브로: 발사각 <code>11°~17°</code> · 출구속도 raw <code>32~36 m/s</code>(실측 49~55 m/s · 약 142~160km/h) · 방향 <code>±8°~±18°</code>(CF 0° · 코너 외야수 ±26.6° 의 실측 갭). <b>홈런은 늘리지 않고 2루타만 크게 증가</b>(4800타구 소크: 2루타 1.3%→8.0% · 6.2배 / 홈런 1.9%→1.7%). 나머지 배럴 확률은 기존 분포 그대로.",
      "<b>🌱 공 지면 마찰력 25% 추가 완화</b> — 사용자 \"공 마찰력좀 줄이고\": <code>GROUND_DIRT</code> 바운드 <code>0.80→0.85</code>·굴림 <code>0.49→0.59</code> · <code>GROUND_GRASS</code> <code>0.76→0.82</code>·<code>0.45→0.55</code> (구름 감속 계수 −25% · 바운드 감속 −25%). 실측 굴림 거리 <b>+29~36%</b>(흙 26.8→35.3m · 잔디 24.9→33.2m). 갭 타구·빠른 땅볼이 잔디를 쭉 뻗어 2루타가 더 자연스럽게 납니다. 담장 충돌·파울 정지 판정은 그대로.",
      "<b>🎓 고교 리그 투구 무브먼트 스텟 완화</b> — 사용자 \"그 고교때는 공 휘는것좀 줄여\" · \"그 스텟 자체를 줄여\": <code>CAREER_LEAGUES.hs</code> 에 <b>변화구 무브먼트 스텟 <code>mov: 0.50</code></b> 신설(기존 제구 배율 <code>brk 0.82</code> 는 그대로 — <code>_ctlK</code> 제구/코스는 불변) → AI 투구의 <code>ax·ay</code> 가 <code>leagueMovMul()</code> 를 그대로 반영해 <b>0.50/0.82 = 0.6098배</b>(목표 0.55~0.65배)로 완화. <b>KBO 1.00 · MLB 1.14 · 바로 한 판 1.00 은 기존과 100% 동일</b>(12/12 시드 실측 ax·ay·px·py 완전 일치) · 투구 미리보기/ABS 통과점 오차 <b>0.00cm</b> 유지.",
      "<b>🔎 검증</b> — <code>verify40.py</code>: ① 4800타구 전(v0.37) vs 후(v0.38) 실제 시뮬 소크 — 등급별 헛스윙·파울·땅볼아웃·플라이아웃·1루타·2루타·홈런% (헛스윙 28.1%→12.5% · EARLY/LATE 인플레이 아웃 비중 34.2%/32.1%→95.0%/96.9% · PERFECT 2루타 1.2%→16.4% · GREAT 1.8%→19.7% · 전체 2루타 1.3%→8.0% · 홈런 1.9%→1.7%) ② AI 타격(<code>type===\"ai\"</code>) 파라미터 전/후 완전 동일 ③ 마찰 전/후 굴림 거리 비교 ④ 고교 vs KBO 무브먼트·ABS 오차 0 ⑤ esprima·scope_check 0 · pageerrors 0 / consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.37-stable</b>(595a066) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_40th_stable</b> 저장본도 남겼습니다. 라이브 3곳(kbo3d.github.io · kbo-baseball-3d.vercel.app · ierem123.github.io/baseball-3d)에 동일 v0.38 반영.",
      "기존 기능 100% 보존(39차 타깃 존 투명도·조준 중 이동 잠금·×0.16 슬로우 송구 준비 동작·예약 송구 정밀 진입 · 38차 구간 색·sRGB 보정·NormalBlending · 37차 상하 반전 수정·크기·원형 · 36차 RTTS_DEF_TUNE·PRECISE_THROW_TS 0.16 · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · 35차 2루 선착 세이프 · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify40.py + verify38b(적응형) + verify17_fly 0 FAIL · 패치노트 v0.38 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.37", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>🪟 정밀 송구 3D 타깃 존 투명도 대폭 완화 (39차 · v0.37 핫픽스)</b> — 사용자 \"좀 더 투명하게 해줘\": 존 채움(어두운 받침·초록 원판·노랑 띠·주황 띠)의 불투명도를 확 낮췄습니다. <b>받침 <code>#06121f</code> 0.34 → 0.08(존 밖 0.06) · PERFECT 초록 원판 <code>#22c55e</code> 0.68~0.82 → 0.13~0.27 · GOOD 노랑 띠 <code>#facc15</code> / OK 주황 띠 <code>#f97316</code> 0.64~0.78 → 0.13~0.27</b> (기본 0.13~0.16 · 현재 조준 중인 구간만 +0.03 펄스로 살짝 밝게). 이제 존 뒤쪽의 <b>받는 야수·베이스·잔디가 그대로 선명하게 비칩니다</b>.",
      "<b>🎯 구간 경계는 그대로 또렷</b> — 구간 경계 테두리 링(진한 초록 <code>#15803d</code> · 노랑 <code>#facc15</code> · 주황 <code>#f97316</code> · MISS 빨강 <code>#ef4444</code>)은 불투명도 <b>0.86~0.92</b>(MISS 외곽 링 0.78~0.92) 로 유지해 초록/노랑/주황/빨강 구간 구분은 100% 명확하고, 조준점 + 흰 테두리(0.95)도 그대로 선명합니다.",
      "<b>🧊 정밀 송구 조준 중 내 야수 위치 완전 잠금</b> — 사용자 \"정밀송구 할때는 안 움직여지게 해주고\": 조준 중에는 조이스틱·WASD·화살표 입력이 <b>조준점(<code>am.ax</code>·<code>am.ay</code>)만</b> 움직이고, 내 야수의 <b>x·z 이동(vx·vz·스텝)은 0.00m 로 고정</b>됩니다. 다이빙 직후 기상 중 선입력 정밀 송구도 기상 애니메이션만 그대로 이어가고 위치(슬라이딩 관성 포함)는 잠급니다.",
      "<b>🐢 천천히 공을 빼서 던지기 직전까지 — ×0.16 슬로우 모션 송구 준비 동작</b> — 사용자 \"천천히 던지고 있게 해줘\": 조준 중 야수가 그냥 서 있지 않고 <b>가슴 gather → 공 빼기(글러브→오른손) → 백스윙·코킹 → 스트라이드(am.arm 0 → 0.64)</b> 까지 천천히 재생합니다(실제 윈드업 0.42초를 ×0.16 슬로우 모션으로). 공은 글러브→오른손 전환(0.04~0.18) 뒤 오른손에 붙어 움직이고, <b>확정(클릭/탭/Space/Enter)하면 그 지점에서 이어</b> 윈드업 남은 구간 → 릴리스 → 팔로우스루로 끊김 없이 넘어갑니다.",
      "<b>🐛 예약 송구(선입력) 때 정밀 송구가 안 되던 버그 수정</b> — 사용자 \"예약 송구하면 정밀 송구 안되는 버그 있음\": 공중볼 포구(<code>rttsOnAirCatch</code>) · 땅볼 포구(<code>rttsOnGroundPick</code>) · 기상 종료(<code>rttsFinishGetup</code>) · 무릎 송구(<code>rttsBeginKneelThrow</code>)의 예약 송구가 <code>S.preciseThrow</code> 를 건너뛰고 바로 <code>rttsStartThrow</code> 로 가던 것을, 정밀 송구 ON 이면 <b><code>rttsAimBegin</code>(슬로우 모션 + 3D 타깃 존)</b> 으로 진입하게 고쳤습니다. 병살 피벗 송구는 기존처럼 즉시 피벗 유지.",
      "<b>🔎 검증</b> — <code>verify38b.py</code>: ① 채움 불투명도 실측(받침 0.06~0.08 · 원판/띠 0.13~0.27) · 테두리 링 0.86~0.92 · 조준점/흰 테두리 불변 ② 38차 구간 색 4종·메시 스케일 <code>T.perfect/T.good/T.ok</code>·도넛 띠 비율·<code>NormalBlending</code>·sRGB 보정·안내 pill 그대로 ③ 상하좌우 4방향 회귀 0건 · <code>Rpx</code>(모바일 85.8px · 데스크톱 140px) 유지 ④ 픽셀 RGB 실측(뒤 잔디·야수 비침 + 구간 색 분리) ⑤ <b>조준 중 WASD·조이스틱 입력에도 야수 x/z 이동 0.00m · 조준점만 이동 · am.arm 0→0.64 · 공-오른손 일치(거리 0.000) · 확정 후 aimArm 지점에서 이어 릴리스</b> ⑥ <b>공중볼·땅볼·기상 종료 예약 송구 → 정밀 송구 3D 존 정상 진입</b>(병살 피벗·정밀 OFF 는 기존 즉시 송구 유지) ⑦ esprima·scope_check 0 · pageerrors 0 / consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.36-stable</b>(96e2819) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_39th_stable</b> 저장본도 남겼습니다. 새 깔끔한 미러 <b>kbo3d.github.io</b> 에도 동일 v0.37 을 반영했습니다.",
      "기존 기능 100% 보존(38차 구간 색·sRGB 보정·<code>NormalBlending</code>·안내 pill · 37차 상하 반전 수정 <code>- fr.uv * am.ay</code> · <code>makeBasis(rv, uv, -nv)</code> · <code>rttsAimRmax()</code> 크기 · 36차 <code>RTTS_DEF_TUNE</code> · <code>PRECISE_THROW_TS 0.16</code> · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · 35차 2루 선착 세이프 · 다이빙 기상 0.96s · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify38b.py + verify36(적응형) + verify17_fly 0 FAIL · 패치노트 v0.37 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.36", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>🎨 정밀 송구 3D 타깃 존 구간별 색상 구분 (더쇼 스타일)</b> — 사용자 \"그 구간을 색깔로 구별할 수 있게 해줘\": 3D 타깃 존을 <b>PERFECT 초록(<code>#22c55e</code>) 원판 · GOOD 노랑(<code>#facc15</code>) 도넛 띠 · OK 주황(<code>#f97316</code>) 도넛 띠</b> 로 나누고, 각 경계에 진한 초록·노랑·주황 테두리 링을 둘렀습니다. 경계 반지름은 리그별 <code>rttsDefenseTuning()</code> 의 <code>T.perfect / T.good / T.ok</code> 를 그대로 따라갑니다(고교 0.38/0.76/1.02 · KBO 0.32/0.68/0.95 · MLB 0.25/0.60/0.88).",
      "<b>🔴 MISS 즉시 반응</b> — 조준점이 OK 존 바깥(<code>T.ok</code> 초과)으로 나가면 <b>맨 바깥 외곽 테두리 링 · 앵커 빔 · 바닥 링 · 조준점</b> 이 한꺼번에 선명한 빨강(<code>#ef4444</code>)으로 바뀝니다.",
      "<b>🎯 조준점 = 현재 구간 색 + 흰 테두리</b> — 조준점은 현재 위치한 구간 색(<code>PERFECT #4ade80 · GOOD #fde047 · OK #fb923c · MISS #ef4444</code>)으로 칠하고 흰 테두리 링을 둘러 어느 구간에 있는지 즉시 보이게 했습니다. 하단 안내 pill 도 구간 이름(<code>PERFECT/GOOD/OK/MISS</code>)과 테두리·글자 색이 현재 구간 색을 따라갑니다.",
      "<b>💡 하얗게 타던 눈부심 제거 + 색 보정</b> — 존 원판·도넛 띠를 <code>AdditiveBlending</code> 에서 <b><code>NormalBlending</code> 반투명(불투명도 0.64~0.82)</b> 으로 바꿔 뒤 잔디·야수가 비치면서도 구간 경계가 선명하게 보입니다. 또 이 엔진은 r128 + <code>outputEncoding=sRGBEncoding</code>(레거시 컬러 관리)이라 hex 색이 화면에서 더 밝고 파스텔톤으로 뜨던 것을 <code>convertSRGBToLinear()</code> 로 보정해 의도한 초록·노랑·주황·빨강이 그대로 나오게 했습니다(실측 픽셀: 초록 (38,174,88) · 노랑 (185,158,35) · 주황 (183,101,35) · 빨강 (232,67,67)).",
      "<b>🔎 검증</b> — <code>verify38.py</code>: ① 고교·KBO·MLB × PERFECT/GOOD/OK/MISS 4구간 메시 스케일(<code>T.perfect/T.good/T.ok</code>) · 도넛 띠 비율 · 조준점 색 전환 · MISS 외곽 테두리 빨강 ② 스크린샷 픽셀 RGB 실측으로 초록·노랑·주황 3구간이 서로 확실히 다른 색임을 증명 ③ 상하좌우 4방향 회귀(반전 0건) · 37차 크기 <code>Rpx</code>(모바일 85.8px · 데스크톱 140px) 유지 ④ esprima·scope_check 0 · pageerrors 0 / consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.35-stable</b>(3eae3c8) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_38th_stable</b> 저장본도 남겼습니다.",
      "기존 기능 100% 보존(37차 상하 반전 수정 <code>- fr.uv * am.ay</code> · <code>makeBasis(rv, uv, -nv)</code> · <code>rttsAimRmax()</code> 크기 · 36차 <code>RTTS_DEF_TUNE</code> · <code>PRECISE_THROW_TS 0.16</code> · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · 35차 2루 선착 세이프 · 다이빙 기상 0.96s · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify38.py + verify36(적응형) + verify17_fly 0 FAIL · 패치노트 v0.36 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.35", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>🎯 정밀 송구 상하 반전 수정 — 위로 밀면 조준점이 아래로, 아래로 밀면 위로 가던 버그</b> — 사용자 \"그 정밀송구 왜 상하 대칭에대가 존나 작아서 안보여\": 조준 입력은 화면 기준(<code>W/↑ = 위 · S/↓ = 아래 · D/→ = 오른쪽 · A/← = 왼쪽</code>, 조이스틱·마우스/터치 포인터도 화면 기준)인데, <code>scene-sync.js</code> <code>syncAimZone()</code> 이 조준점 3D 위치에 <code>am.ay</code> 를 화면 위 벡터 <code>fr.uv</code> 쪽으로 그대로 더해 부호가 반대였습니다. 이제 <code>- fr.uv * am.ay * fr.Rw</code> 로 적용해 <b>입력 방향 == 조준점 화면 이동 방향</b>이 4방향·조이스틱·포인터 모두 일치합니다.",
      "<b>📏 3D 타깃 존 크기 대폭 확대 (모바일·원거리 대응)</b> — 화면 반경 <code>rttsAimRmax()</code> 를 <code>64*clamp(min/620, 0.82, 1.35)</code>(모바일 52.5px · 데스크톱 74.3px)에서 <b><code>clamp(min(W,H)*0.22, 82, 140)</code></b> 로: 모바일 세로·가로 390 → <b>85.8px</b>(짧은 변의 22%) · 데스크톱 1280×720 → <b>140px</b>. 또 원거리 송구에서 세계 반지름을 1.65m 로 강제 제한하던 상한(<code>Rw</code> 캡)을 <b>26m</b> 로 풀어 <b>SS→1B · 3B→1B · CF→Home</b> 어디서 던져도 화면 반경이 <code>Rpx</code> 그대로 유지됩니다(이전엔 SS→1B 가 모바일 가로 19px · 세로 39px · 데스크톱 37px 까지 줄어 점처럼 보였습니다). 조준점 <code>dotR</code> 도 0.28m 고정 상한을 없애고 <code>0.085×Rw</code>(화면 7~12px)로 일정하게, 커진 면적에 맞춰 골드 디스크·원판 불투명도만 살짝 낮춰 화면이 하얗게 타지 않게 했습니다.",
      "<b>🪞 3D 존이 가로로 찌그러지던 문제(반사 기저) 수정</b> — <code>makeBasis(rv, uv, nv)</code> 는 <code>worldGroup.scale.x = -1</code> 미러 때문에 수치상 왼손계(det=-1)라 <code>setFromRotationMatrix</code> 가 잘못된 회전을 만들었고, 그래서 3D 존이 가로로 눌린 타원(2루행 74→47px · 1루행 37→16px)으로 보였습니다. 제3축을 <code>-nv</code> 로 뒤집어 정상 회전으로 만들어 이제 <b>화면 비율 그대로 둥근 원판</b>으로 보입니다.",
      "<b>🔎 검증</b> — <code>verify37.py</code>: ① W/↑·S/↓·A/←·D/→ + 조이스틱 상/하/좌/우 <b>8입력 전부</b> 조준점 <code>projectToScreen</code> 이동 방향 100% 일치(상하 반전 0건) ② SS→1B · 3B→1B · CF→Home × 모바일 세로 390×844 · 가로 844×390 · 데스크톱 1280×720 <b>9조합 실측 Rpx</b> ③ 3D 메시 투영 원이 가로·세로 같은 둥근 원(찌그러짐 0) ④ 상단 HUD·하단 버튼·안내 pill 과 겹침 0 · 화면 밖 잘림 0 ⑤ 회귀 verify36(튜닝 11개 수치 · 실제 포구 반경 · <code>rttsAssistTarget() === null</code> · 자동 발사 없음) · verify17_fly 0 FAIL · esprima·scope_check 0 · pageerrors 0 / consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.34-stable</b>(5ac6069) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_37th_stable</b> 저장본도 남겼습니다.",
      "기존 기능 100% 보존(36차 수비 난이도 <code>RTTS_DEF_TUNE</code> · <code>PRECISE_THROW_TS 0.16</code> · rttsAssistTarget null · 타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · 35차 2루 선착 세이프 판정 · 다이빙 기상 0.96s · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify37.py + verify36(적응형) + verify17_fly 0 FAIL · 패치노트 v0.35 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.34", date: "2026.12.30", latest: false, newLabel: "",
    items: [
      "<b>🧤 수비 난이도 한 단계 완화 (고교·KBO·MLB 전체)</b> — 사용자 \"수비 어렵대 수비 조금 더 쉽게 해주셈\": RTTS 직접 수비의 난이도를 단일 테이블 <code>RTTS_DEF_TUNE</code> 에서 전체 한 단계씩 내렸습니다. <b>포구 반경</b>: 고교 1.55→<b>1.90m</b> · KBO 1.20→<b>1.55m</b> · MLB 1.00→<b>1.28m</b> (파울 1.75/1.42/1.18). <b>다이빙 반경</b>: 공중 2.85/2.60/2.40→<b>3.25/2.95/2.70m</b> · 땅볼 2.70/2.45/2.25→<b>3.10/2.80/2.55m</b> — 한 번 더 멀리 날아가 잡습니다.",
      "<b>🎯 정밀 송구 조준 여유 확대</b> — 조준 시간이 고교 1.65→<b>2.00초</b> · KBO 1.25→<b>1.55초</b> · MLB 0.95→<b>1.20초</b> 로 길어지고, 골드(PERFECT)/GOOD/OK 존도 고교 0.38/0.76/1.02 · KBO 0.32/0.68/0.95 · MLB 0.25/0.60/0.88 로 넓어졌습니다. 조준 감도는 고교 0.95 · KBO 1.12 · MLB 1.32 로 둔해지고 시작 위치도 골드 존에 더 가깝게(0.58~0.76 / 0.64~0.80 / 0.70~0.86) 시작합니다. 슬로우 모션 타임스케일은 <b>×0.19 → ×0.16</b> 으로 조금 더 느려졌습니다. <b>자동 발사는 여전히 폐지</b> — 가운데를 맞추고 직접 눌러야 발사되며, 늦게 맞추면 주자가 계속 달려 세이프되는 규칙 그대로입니다.",
      "<b>고교 → KBO → MLB 단계감 유지</b> — 고교(쉬움) &gt; KBO(보통 · '바로 한 판' 기본값) &gt; MLB(어려움) 순서의 난이도 차이는 그대로 남아 있습니다. 유령 자동 끌어당김(<code>rttsAssistTarget() === null</code>)은 되살리지 않았고, 수비 난이도는 오직 <code>RTTS_DEF_TUNE</code> 과 <code>PRECISE_THROW_TS</code> 로만 조절했습니다. 3D 타깃 존·레티클도 모두 <code>rttsDefenseTuning()</code> 값을 그대로 읽습니다.",
      "<b>🔎 검증</b> — <code>verify36.py</code>: ① 고교/KBO/MLB·'바로 한 판' <code>rttsDefenseTuning()</code> 11개 수치 전부 일치 · 단계 단조(hs &gt; kbo &gt; mlb) ② 실제 포구 반경 실측(일반·파울·다이빙 공중·다이빙 땅볼) ③ 정밀 송구 조준 시간 실측(2.00/1.55/1.20초) · 존 경계 등급 · <code>PRECISE_THROW_TS === 0.16</code> ④ <code>rttsAssistTarget() === null</code> · 다이빙 기상 0.96s 불변 ⑤ 회귀 verify35(선착 세이프) · verify17_fly 0 FAIL · esprima·scope_check 0 · pageerrors 0 / consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.33-stable</b>(056490c) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_36th_stable</b> 저장본도 남겼습니다.",
      "기존 기능 100% 보존(타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · 35차 2루 선착 세이프 판정 · 다이빙 기상 0.96s · rttsAssistTarget null · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify36.py + verify35.py + verify17_fly 0 FAIL · 패치노트 v0.34 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.33", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>⚡ (긴급 수정) 1루 주자가 2루에 먼저 도착했는데 송구가 오면 아웃되던 버그</b> — 사용자 \"1루 주자가 2루 잘 갔는데 송구 했더니만 아웃 되는 버그있음\": 깊은 외야 타구에서 1루 주자가 2루를 돌아 3루를 노렸다가 송구 ETA에 밀려 <b>2루로 되돌아와 안착(hold)</b>하면, <code>beginThrow</code>의 타자주자 2루 ETA 판정이 <code>brIsLead</code>(앞선 주자 조건 <code>dest &gt;= br.dest</code>)에 걸려 통째로 건너뛰어졌습니다. 그래서 타자주자가 <code>dest=2</code> 로 남은 채 외야수가 2루로 송구 → <b>이미 2루에 안착한 1루 주자 옆에서 뒤늦은 2루 송구가 '아웃(2루 송구 아웃)'으로 오판</b>되고, 같은 베이스에 두 주자가 겹치기도 했습니다(타자·수비 AI 수비 · RTTS 유격수 등 내야수일 때 AI 외야수 처리 포함). 이제 앞선 주자가 <b>같은 베이스</b>로 향하거나 머물면 타자주자는 2루 진루를 포기하고 1루로 복귀합니다(<code>dest &gt; br.dest</code> 일 때만 '앞선 주자가 더 먼 베이스로 뛰는' 기존 예외 유지 + 같은 목적지면 직전 베이스 복귀 캡). 1루 주자가 2루에 먼저 도착하면 어떤 송구가 늦게 와도 <b>세이프(아웃카운트 0, 주자 2루 유지)</b>입니다.",
      "<b>🔎 검증</b> — <code>verify35.py</code>: ① 1루 주자 2루 선착 → 2루 송구 도착 <b>세이프</b>(AI 수비 · RTTS 수비 · 정밀 송구 늦은 타이밍(×0.19) · 원바운드 송구 · 병살 피벗 모두) ② 반대로 공이 먼저 도착 → 정상 <b>아웃(+1)</b> ③ 1루·2루·3루·홈 <b>전 베이스 양방향</b> ④ 깊은 갭 타구(랜덤 40타구 + 전체 베이스 구성 160타구) <b>오판 0 · 같은 베이스 충돌 0</b> ⑤ 회귀 verify17_fly 0 FAIL · esprima·scope_check 0 · pageerrors 0 / consoleErrors 0.",
      "<b>백업 완료</b> — 기존 <b>v0.32-stable</b>(6c26f18) 태그는 그대로 두었고(건드리지 않음), 작업 후 <b>/workspace/backups/baseball-3d_35th_stable</b> 저장본도 남겼습니다.",
      "기존 기능 100% 보존(타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 31차 정밀 송구 ×0.19 · 34차 투구 모션·매투구 등장 방지·수비 REPLAY 차단 · rttsAssistTarget null · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify35.py + verify17_fly 0 FAIL · 패치노트 v0.33 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.32", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>⚡ (긴급 수정) 매 투구마다 타자가 다시 들어오던 버그</b> — 사용자 \"공 한번 던질때마다 다시 들어오는 버그\": 같은 타석의 <b>볼·스트라이크·파울</b> 뒤 다음 투구를 준비할 때마다 <code>beginAtBat()</code> 이 타석 등장 연출(<code>walkupOnAtBat</code>)을 다시 켜서, 공을 한 번 던질 때마다 타자가 더그아웃에서 다시 걸어 들어왔습니다. 이제 같은 타석의 다음 투구(볼·스트라이크·파울 뒤)는 <code>beginAtBat(true)</code> 로 이어 가며 등장·퇴장 연출을 재실행하지 않고, <b>실제로 새 타자가 들어오는 타석(아웃·안타·볼넷·삼진·이닝 교대)에서만</b> 딱 한 번 등장 연출이 나옵니다(투수 모드 아웃 시 퇴장→등장 1세트 유지 · 타자 모드 내 타석 입장 유지).",
      "<b>⚡ (긴급 수정) 투수가 공 던지는 모션이 멈춰 보이던 버그</b> — 사용자 \"투수가 공 던지는 모션을 안하는 버그\": 33차에서 공 릴리스 지점(<code>pitcherReleasePoint</code>)을 구할 때 실제 마운드 투수(<code>RIGS.pitcher</code>)를 릴리스 자세로 덮어썼는데, 렌더 중 투구 미리보기 계산(<code>syncOverlays</code>·<code>drawFxOverlay</code> → <code>pitchPreviewParams</code>)이 그 경로를 매 프레임 다시 불러, 시그니처 투구폼(탑·오버핸드·로우3Q·잠수함)이 켜진 투수가 <b>와인드업→레그리프트→릴리스→팔로우스루 모션 없이 릴리스 자세로 굳어</b> 있었습니다. 이제 릴리스 손 좌표를 포즈 수식만으로 계산하는 순수 함수 <code>pitcherReleaseHand(form)</code> 로 구해 실제 리그를 건드리지 않습니다. <b>기본 폼 0.000 · 5종 폼 릴리스 좌표 기존과 소수점까지 동일</b>(고영표 잠수함 97cm · 신민혁 탑 177cm · 곽빈 184cm · 원태인 165cm), 타자(AI 투수)·투수(내 투수) 모드 모두에서 투구 모션이 정상 재생됩니다.",
      "<b>🧤 수비(RTTS) 플레이에서는 TV 중계 REPLAY 안 뜸</b> — 사용자 \"그리고 수비 할때는 리플레이 하지마\": 수비 플레이(<code>S.mode === \"rtts\"</code>)에서는 홈런·다이빙 호수비·접전 아웃/세이프가 나와도 <b>● REPLAY가 절대 발동하지 않습니다</b>. 타자·투수 모드의 홈런·다이빙·접전 리플레이는 그대로 유지됩니다.",
      "<b>백업 완료</b> — 작업 시작 전 git 태그 <b>v0.31-before-34th</b>(e8acb6e)로 저장했습니다. 한마디로 33차 상태로 원복할 수 있습니다.",
      "기존 기능 100% 보존(타자 폼 마크 3 · 투수 폼 704b38e · 시그니처 폼 6+5종 · 32차 송구 8종+스파크 0개 · 31차 정밀 송구 ×0.19 · ● REPLAY(타자/투수 모드) · rttsAssistTarget null · 30차 커뮤/카톡 이벤트 · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify34.py + verify17_fly 0 FAIL · 패치노트 v0.32 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.31", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>⚡ (긴급 수정) 점프 스로우 팔 자세 — \"팔이 부러진거 같은데\"</b> — 땅볼 점프 스로우(ground_throw)와 일반 점프 스로우(throw) 모두에서 공중에 뜰 때 어깨→손 거리가 0.15m 로 접히거나(팔꿈치 30~50°) 0.57m 로 최대 신전(173°)되고, 팔꿈치 힌트가 어깨 높이 옆으로 향해 팔이 날개처럼 꺾여 나가 부러진 팔처럼 보였습니다. 점프 전용 오버핸드 코킹→릴리스 궤적으로 교체하고 어깨→손 거리를 0.34~0.535m 로 유지해 전 구간 팔꿈치 내각 <b>73°~140°</b>(자연 범위 70°~145°) · 정면/측면 카메라 모두 정상 확인(수정 스크린샷 /workspace/tmp/task33/shots/jump_throw_fixed_1280.png). 기본 폼·판정·밸런스 0% 변경.",
      "<b>⚾ KBO 시그니처 타격폼 6종 · 투구폼 5종 — 경량 델타 오버레이</b> — 봄데연구소 2026 실측(투수 23명 팔 각도·릴리스 높이·좌우)과 기사·분석 기반 타격폼(타자 22명)을 대표 아키타입으로 정리해 <b>기본 폼 위에 얹는 델타(오프셋) 숫자</b>로만 구현했습니다. <b>타격 6종</b>: 기본(마크 3 · 하이레그킥·폭발 힙턴) · 오픈 어퍼컷 거포형 · 클로즈드 풀스윙형 · 레벨 라인드라이브 컨택형 · 오픈 크라우치 출루형 · 스위치 배드볼 스프레이형. <b>투구 5종</b>: 정석 하이 쓰리쿼터(기본 704b38e) · 탑 오버핸드 105° · 오버핸드 72° · 로우 쓰리쿼터/사이드암 28° · 언더핸드 잠수함 -42°. 새 3D 메시 0 — 숫자 파라미터만 담은 <b>data/signature-forms.js</b>(약 18KB), 60fps 유지.",
      "<b>타격 델타 — 스탠스 개폐·폭·크라우치·손 높이·배트 틸트·레그리프트·스트라이드·팔로우스루</b> — 스탠스는 20° 오픈(거포형)~14° 클로즈드(최정형), 폭은 어깨너비 1.10~1.30×, 하체 크라우치는 −6cm(크라우치형), 손 높이는 눈높이 +25cm(거포형)~가슴 −18cm(크라우치형), 배트 틸트·레그리프트 정점(0.38→0.07m)·스트라이드 착지(0.20→0.09m)·팔로우스루 회전량과 배트 고도까지 아키타입별로 다릅니다. <b>컨택(스윙 0.42) 자세·타격 판정·밸런스는 0.000 그대로</b> — 보이는 폼만 달라집니다.",
      "<b>투구 델타 — 실측 팔 각도·릴리스 높이·상체 기울기·좌우</b> — 어깨→손 각도를 실측 팔 각도로 돌리고(탑 105° / 오버핸드 72° / 로우 28° / 잠수함 -42°), 상체 기울기·hip 높이·팔 신전·릴리스 좌우를 조정해 <b>실제 투구 공 릴리스 포인트</b>가 폼을 따라 움직입니다. 예: <b>고영표 잠수함 -42° → 릴리스 97cm</b>(기본 173cm, 공이 무릎 높이에서 아래→위로) · <b>신민혁 탑 105° → 177cm</b> · 조병현 92° → 193cm · 곽빈 72° → 184cm · 원태인 로우 28° → 165cm. 구종·구속·제구·판정 로직은 그대로(밸런스 0), 미리보기 궤적도 내 폼의 릴리스에서 시작합니다.",
      "<b>KBO 스타 선수 자동 매칭</b> — KBO 로스터 실제 이름으로 타자 22명·투수 23명에 아키타입을 자동 배정합니다. 노시환·강백호·디아즈·힐리어드·카스트로·데이비슨 → 오픈 어퍼컷 / 최정 → 클로즈드 풀스윙 / 구자욱·오스틴·박성한·최원준·나성범 → 레벨 라인드라이브 / 박해민·홍창기·양의지·박동원 → 오픈 크라우치 / 레이예스·김주원·박민우·문현빈 → 스위치 스프레이 / 김도영·허인서 → 기본. 투수는 신민혁·조병현 → 탑, 곽빈·안우진·최민석 → 오버핸드, 원태인·김택연·네일·올러·박영현·구창모·김재윤 → 로우/사이드암, 고영표 → 잠수함. 미등록·고교·MLB 가상 선수는 기본 폼 그대로입니다.",
      "<b>커리어 허브 '🎯 내 선수 폼' 셀렉터</b> — 커리어 허브 홈 탭 맨 아래 컴팩트 카드에서 <b>내 선수 타격폼 6종 / 투구폼 5종</b>을 칩으로 직접 고를 수 있습니다. 탭 즉시 <b>localStorage(커리어 세이브의 batForm·pitchForm)</b>에 저장되고 다음 내 타석·내 투구부터 그 폼으로 보입니다(새로고침 유지 · 옛 세이브 자동 기본값). KBO 상대 선수는 실제 실측 폼으로 자동 매칭되므로, 내가 타석에 서면 상대 투수가·내가 던지면 상대 타자가·우리 팀 동료들이 저마다의 시그니처 폼으로 움직입니다. '바로 한 판'은 기존 기본 폼 그대로.",
      "<b>기본 폼 100% 보존 · 0.000 오차</b> — 기본(마크 3 · 704b38e) 선택 시 33차 이전 원본과 좌표 <b>오차 0.000</b>을 백업 원본과 직접 비교해 검증했습니다. 31차 정밀 송구(×0.19 수동 확정 · 3D 타깃 존) · ● REPLAY · 타석 등장/퇴장 · 32차 송구 8종(리그 성향·원바운드·글러브 플립) · 스파크 0개 모두 그대로입니다.",
      "<b>백업 완료(사용자 최우선 조건)</b> — 작업 시작 전 두 겹으로 저장했습니다: git 태그 <b>v0.30-before-signature-forms</b>(da7bbe2) + 폴더 복사본 <b>/workspace/backups/baseball-3d_before_33rd</b>. 언제든 한마디로 32차 상태로 원복할 수 있습니다.",
      "기존 기능 100% 보존(타자 폼 마크 3 · 투수 투구 폼 704b38e · rttsAssistTarget null · 31차 정밀 송구·REPLAY·등장/퇴장·홈런 카메라 · 32차 송구 8종·스파크 0 · 30차 허브·커뮤/카톡·연승 모멘텀 · 29차 구종 꺾임/해금 · 28차 내야 뜬공 13% · 19차 10구장) · 60fps 저소사양·태블릿 최적화 유지 · 검증 verify33.py + verify17_fly 0 FAIL + verify32 스모크 · 패치노트 v0.31 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.30", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>⚾ 송구 모션 대개편 — 상황마다 다른 8가지 송구 폼</b> — 이제 수비수가 되는 상황에 따라 진짜 다른 송구 동작을 씁니다: <b>오버핸드</b>(외야 크로우홉 장거리·태그업) · <b>하이 쓰리쿼터</b>(기본 내야 정석) · <b>숏암 퀵 릴리스</b>(빠른 내야 — 백스윙 최소·귀 옆) · <b>사이드암</b>(횡이동·병살 피드) · <b>러닝 스로우</b>(전진 대시 땅볼) · <b>점프 스로우</b>(역동작 깊은 유격수·3루수) · <b>언더핸드 토스</b>(근거리 2루 피벗·1루 커버) · <b>글러브 플립</b>(초근거리 — 글러브째 토스). 거리·이동 방향·포지션·급함으로 자동 선택되고, 상체 기울기·어깨 코일·팔 슬롯(오버~언더)·팔꿈치·손목·팔로스루·하체 스텝이 유형별로 달라집니다(새 3D 메시 0 — 순수 리깅 키프레임·파라미터, 60fps 유지).",
      "<b>송구 물리·궤적 차별화 + 진짜 손에서 릴리스</b> — 공이 항상 그 순간 <b>실제로 드는 손(오른손·글러브 손)</b>에서 떠나고, 유형마다 릴리스 높이·발사각·도착 높이가 다릅니다(사이드암·점프는 낮게, 토스·플립은 로우→하이, 오버핸드는 높은 릴리스). <b>외야 장거리 원바운드 송구</b>가 추가돼 직송보다 낮은 각도로 72% 지점에서 한 번 바운드해 받는 사람 가슴 높이로 날아갑니다. 총 비행시간·아웃/세이프 판정은 기존과 동일하게 보정해 밸런스는 그대로입니다.",
      "<b>KBO vs MLB 리그별 송구 성향</b> — ⚾ <b>고교</b>: 기본 폼 위주(점프 8%·원바운드 52%·구속 ×0.95·글러브 플립 6%) / ⚾ <b>KBO</b>: 안정된 기본기·정석 릴리스(점프 18%·원바운드 30%·×1.00·플립 18%) / ⚾ <b>MLB</b>: 공격적인 강견 직선 송구(점프 40%·원바운드 8%·×1.06·플립 34%). '바로 한 판'은 KBO 기본값(×1.00)이라 기존 밸런스 그대로입니다.",
      "<b>RTTS 직접 수비에서도 동일 적용</b> — 병살 피드가 가까우면 <b>언더핸드 토스·글러브 플립</b>, 전진 대시 땅볼은 <b>러닝 스로우</b>, 깊은 역동작은 리그 확률로 <b>점프 스로우</b>, 급한 땅볼은 <b>숏암 퀵</b>으로 나갑니다. 31차 <b>캐주얼 3D 정밀 송구</b>(×0.19 슬로우·수동 확정·3D 타깃 존)와 기상/앉아서 송구는 100% 그대로입니다.",
      "<b>스파크/번쩍임 효과 제거</b> — 사용자 \"스파크 같은거 없애\": 타격 임팩트·포수 글러브 포구·담장 직격 순간 튀던 <b>흰 스파크 선(LineSegments)·골드/화이트 글로우 파티클·화이트 컴택트 플래시</b>를 전부 꺼 버렸습니다(그려지는 스파크 파티클 0개). 공 궤적 트레일(투구·타구·송구)과 3D 정밀 송구 타깃 존, 흙·잔디 무광 먼지 퍼프, 사운드·진동·히트스톱은 그대로입니다.",
      "<b>백업 완료(사용자 요청)</b> — 작업 전 두 겹으로 저장해 두었습니다: git 태그 <b>v0.29-before-throw-rework</b>(bfd1dc9) + 폴더 복사본 <b>/workspace/backups/baseball-3d_before_32nd</b>. 언제든 한마디로 31차 상태로 원복할 수 있습니다.",
      "기존 기능 100% 보존(타자 폼 마크 3 · 투수 투구 폼 704b38e · rttsAssistTarget null · 31차 정밀 송구·REPLAY·등장/퇴장·홈런 카메라 · 30차 허브 대청소·커뮤/카톡 이벤트·연승 모멘텀 · 29차 구종 꺾임/투수 구종 해금 · 28차 내야 뜬공 13% · 19차 10구장) · 60fps 저사양·태블릿 최적화 유지 · 패치노트 v0.30 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.29", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>🎯 정밀 송구 — 캐주얼 3D 타깃 존으로 대개편 (수동 확정!)</b> — 사용자 \"그 정밀 송구 좀더 캐주얼 하게 바꾸고, 시간 좀 더 느리게 하고 가운데 맞추고 버튼 한번 더 누르는걸 내가 하게 해줘\" · \"그 정밀송구 존을 좀 더 3D로 만들어줘\": 복잡한 24틱 눈금·코너 브래킷·이중 회전 점선 링·시간 호 게이지·2D 스티커를 전부 없애고, <b>타겟 베이스 위(가슴 높이 1.34m)에 실제로 떠 있는 입체 3D 타깃 존</b>(반투명 원판 + 중앙 골드 스윗스팟 + 앵커 빛기둥·바닥 링 + 3D 조준점, 저폴리 링 메시 8개·평시 드로우콜 0)으로 바꿨습니다. 슬로우는 <b>×0.27 → ×0.19</b> 로 더 넉넉하고, <b>타이머 자동 발사는 완전 폐지</b> — 가운데 맞춘 뒤 직접 <b>클릭/탭/Space/Enter/베이스 버튼</b>으로 발사합니다. 조준하는 동안에도 타자주자는 슬로우 속도로 계속 달려서 <b>늦게 맞추면 주자가 먼저 베이스를 밟아 세이프</b>! 새 안내는 한 줄(\"→ 1루 · 가운데 맞추고 탭/클릭/Space\")뿐입니다.",
      "<b>LASER! / GOOD! / WILD! 팝업 배지 삭제</b> — 사용자 \"그리고 레이저 송구! 그런거 안뜨게 해줘\": 확정 순간 화면 가운데 튀던 등급 배지와 포구/악송구 팝업 문구를 전부 제거했습니다(궤적·속도·정확도 자체로 느껴지게, 작은 링 펄스만 남김). 기상 중 선입력 정밀 송구(30차)와 PC(WASD/화살표/마우스/Space/숫자키 1~4) 조작은 100% 그대로입니다.",
      "<b>투수 삼진 왕큰 K / ꓘ 팝업 제거</b> — 사용자 \"투수 시점에서 삼진 됐을때 큰 k 나오는거 진짜 짜치니까 없애고\": 화면을 가리던 대형 K/ꓘ 팝 배지·슬램 링·화면 플래시·카메라 킥을 완전히 없애고, 상단 슬림 콜아웃 <b>삼진! / 헛스윙 삼진 · 삼진! / 루킹 삼진</b>만 깔끔하게 표시합니다.",
      "<b>홈런 뒤 카메라 수정 — 이제 하늘·빈 관중석을 안 쳐다봅니다</b> — 사용자 \"홈런 친 다음 부분을 좀 다듬어봐 뭔 카메라를 이상하게 쳐다보는 부분 있음\": 공이 담장을 넘어 보이지 않을 때까지 공을 따라가던 카메라가 사라진 공을 쫓아 허공·관중석을 응시하던 문제를 고쳤습니다. 이제 <b>빠던 3/4 앵글 → 외야 공 추적(담장·불꽃놀이) → 홈플레이트 뒤 하이-홈 앵글에서 타자주자를 부드럽게 팬하며 베이스 트롯 → 홈인</b>까지 끊김 없이 보간됩니다(공이 숨겨진 뒤 무한 추락하던 물리도 정지). 홈런 트롯도 살짝 경쾌하게.",
      "<b>타석 등장·퇴장 연출 + 하단 중계 바</b> — 투수 플레이에서는 아웃/삼진 후 타자가 <b>고개 숙이고 더그아웃으로 퇴장</b>하고 다음 타자가 <b>걸어 들어와 자리 잡는 등장</b> 연출이 이어지고(하단 중계 바 <b>#등번호 이름 · 타율</b>), 타자 플레이(내 타석)에서는 내 선수가 <b>배트를 들고 걸어 들어와 셋업</b>합니다(중계 바 <b>#등번호 이름 · 타율 · 홈런</b>). 자동 1.4~2.2초로 산뜻하게 진행되고 <b>클릭/탭/Space로 즉시 스킵</b>됩니다.",
      "<b>TV 중계 스타일 ● REPLAY</b> — 사용자 \"홈런이나 뭐 세이프나 아웃 같은거 리플레이 한번씩 보여줘도 좋고\": <b>홈런 · 다이빙 호수비 · 접전 세이프/아웃</b>이면 1.6~2.2초 슬로우 리플레이가 재생됩니다. 직전 약 2.3초를 30Hz 프레임 스냅샷(공·주자·수비수·타자의 위치+로컬 포즈)으로 링 버퍼에 담아 그대로 되감아 보여주며(새 3D 메시 0), 좌상단 <b>● REPLAY</b> 뱃지와 <b>스킵 ⏭</b> 버튼이 뜨고 <b>클릭/탭/Space로 즉시 스킵</b>됩니다. 홈런은 하이-홈, 접전은 베이스 쪽 3/4, 다이빙은 클로즈업 앵글입니다.",
      "<b>커뮤니티 글·댓글 순한맛 드립으로 정리</b> — 사용자 \"커뮤 글에 욕을 직접적으로 적는건 좀 그런듯 빼라\": 야갤·엠팍 게시글과 댓글 템플릿에서 직접적인 욕설·비속어를 전부 덜어내고 <b>\"아니 이걸 잡는다고?\" · \"얘는 진짜 사람인가?\" · \"오늘 타선 진짜 숨 막히네;;\" · \"거품이라 했던 분들 다 줄 서세요\" · \"너무 잘하는데 왜 우리팀임 ㅠㅠ\" · \"감독님 오늘 작전 좀 아쉽다\" · \"완전 난타당했네 아이고\"</b> 같은 찰진 순한맛 야구 커뮤 드립으로 다듬었습니다.",
      "기존 기능 100% 보존(30차 허브 대청소·커뮤/카톡 이벤트·연승 모멘텀·기상 정밀송구 · 29차 구종 꺾임/커리어 투수 구종 해금 · 28차 내야 뜬공 13% · 27차 2026 소속·컨센서스 OVR · 26차 집중 훈련 · 24차 수비 난이도 · 23차 투구 조준 드래그 · 22차 사인/궤적 · 21차 ABS · 20차 라이브 티커/XP · 19차 10구장) · 패치노트 v0.29 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.28", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>커리어 허브 홈 대청소</b> — 사용자 \"지금 메인 화면에 뭐가 너무 많아 좀 보기 쉽게 해줘\": 헤더는 <b>팀 점 + 이름 + 포지션 · 나이 · N년차</b> / 우측에 <b>OVR 60 D</b> · <b>⭐ 핵심 경기 시작 ▶</b> · <b>타이틀</b> · <b>💬 메시지</b> 배지 버튼만 남겼습니다. 중복으로 보이던 <b>수비 난이도·OVR 각각 화면에 1곳씩만</b> 표시되고, <b>MLB 포스팅 심사 5줄 박스 · 깨알 3줄 설명문 · 👥 선수단 버튼/모달</b>은 화면에서 제거했습니다(선수단 1,037명 데이터·내부 로직은 100% 보존).",
      "<b>다음 경기 매치업 2줄 심플 카드 · 하단 2열</b> — 매치업 카드는 <b>팀 VS 팀 + 구장 + 개막전/핵심 경기</b> / <b>상대 선발(ERA · 구종) + 수비 난이도</b> 두 줄로 정리했습니다. 홈 하단은 왼쪽 <b>📊 내 스텟</b>(게이지 + 통산 한 줄 요약), 오른쪽 <b>📈 팀 현황 / 이번 시즌</b>(순위 · 승패 · 연승/연패 분위기 + 최근 경기 결과 3개)로 시원하게 구성했습니다.",
      "<b>병역 탭 삭제 → 시즌 결산에서 병역 선택</b> — 사용자 \"병역 탭 없애주고 그냥 고3 지나면 그 뭐 이적 같은거 뜰때 병역 하기 같은거 추가해줘\": 허브 탭은 <b>4탭(홈 / 집중 훈련 / 순위·일정 / 커뮤니티)</b>이 됐고, 고3 졸업 이후 KBO/성인(나이 ≥ 19) 시즌 결산(재계약·이적 선택 화면)에서 아직 미필이면 <b>🪖 상무 입대(2년·야구 지속) / ⚔️ 현역 입대(1.5년)</b>, 아시안게임 개최 해면 <b>🏅 아시안게임 도전</b> 선택지가 함께 뜽니다. 기존 병역 로직(강제 입대·아시안게임 4년 주기 등)은 그대로 보존입니다.",
      "<b>팀 OVR 숫자 숨김 + 연승·연패 분위기(모멘텀)</b> — 사용자 \"그 팀 오버롤도 보여주지 말고 막 분위기 타면 좀 오르게 해줘도 될거 같고\": 매치업 카드·순위표의 <b>OVR 70.8 ▲+3.0 / 70.8▲ 숫자를 전부 숨겼습니다</b>. 대신 정규시즌 매 경기 갱신되는 <b>연승·연패 기록(c.kboLeague.streaks)</b>으로 <b>3연승↑ +(연승−2)×0.8 (최대 +4.0) · 3연패↑ (연패+2)×0.5 (최대 −2.5)</b> 분위기 보정을 <b>seasonScore에 합산</b>해 실제 승률에 반영합니다. UI에는 숫자 대신 <b>🔥 5연승 / 🥶 4연패</b> 뱃지만 보입니다.",
      "<b>커뮤니티 대개편 — 진짜 야갤·엠팍 찐텐 게시판</b> — 사용자 \"커뮤니티좀 개선해봐 없애던가 그 인터넷 글처럼 재밌게\" · \"진짜 커뮤처럼 막 욕 적어줘 이새끼는 사람인가? 이런거\": <b>[개념글] [속보] [분석] [잡담]</b> 태그와 <b>조회수 · 추천수 · 댓글 [14]</b>가 붙은 게시판 리스트로 바꿨습니다. 글을 누르면 <b>본문 + 댓글창 모달</b>이 열리고 드립·반박·실드·주작 의심 티키타카 <b>댓글 4~7개</b>가 달립니다. 홈런·호수비·실책·고타율/슬럼프·연승/연패·미필/병역·가을야구·FA/MLB 떡밥에 따라 제목·본문·댓글이 동적으로 바뀌고, <b>👍 추천</b>을 누르면 추천수가 올라갑니다(혐오·비하·성적 표현 없이 야구 플레이 반응만).",
      "<b>중간중간 오는 카톡/메시지 이벤트</b> — 사용자 \"MLB 포스팅 심사도 일단 없애 그냥 잘하면 아 그거 추가해야해 중간 중간 이벤트로 카톡, 메세지 같은거 와서 선택지 고르는거\": 핵심 경기 후 <b>첫 1~2경기 확정 · 이후 ~60%</b>로 <b>감독님 · 주장 선배 · 에이전트 · 동기 친구 · 어머니 · 구단 홍보팀 · 기자 · 타격코치 · 후배 · 아버지</b>에게서 메시지가 옵니다(<b>14종 시나리오</b>: 훈련 권유 · 회식 · 광고 촬영 · 팬 사인회 · 인터뷰 · 가족 연락 · 슬럼프 상담 · 에이전트 떡밥 등). 노란/다크 말풍선 <b>#msg-modal</b>에서 <b>2~3개 선택지</b>를 고르면 <b>인기 · 팀 케미 · 훈련 기회(trainPts) · 스텟 XP · 커뮤니티 새 글</b>이 실제 반영되고 답장 말풍선이 이어집니다. 안 읽은 메시지는 <b>💬 메시지 버튼 빨간 뱃지</b>로 표시되며 <b>localStorage(c.messages)</b>에 저장됩니다.",
      "<b>다이빙/슬라이딩 기상 중 정밀 송구 즉시 슬로우 모션 + PC 조작</b> — 사용자 \"정밀 송구 켜도 안되네 슬라이딩 한 후라서 그런가 … 먼저 누르면 일어나면서 슬로우 걸리게 가능?\" · \"컴퓨터로 하는것도 생각해야해\": 기상 도중 송구 버튼(1~4)을 미리 누르면 <b>그 순간 바로 슬로우 모션(×0.27) + 카메라가 타겟 베이스로 회전 + 레티클 표시</b>로 진입합니다. 선수는 <b>일어나면서</b> 조준하고(앉아서 송구 해금 시엔 무릎 자세), PERFECT!/GOOD/OK/MISS 확정 순간 <b>일어선 반동 그대로(fromGetup) 레이저 송구</b>를 발사합니다. PC에서도 <b>마우스 이동·클릭 확정, WASD/방향키 조준, Space/Enter 확정, 숫자키 1~4</b>가 기상 중에도 바로 동작합니다(병살 피벗·도루 저지 즉시 송구는 기존 그대로).",
      "기존 기능 100% 보존(29차 구종 꺾임·투수 구종 한정/해금 · 28차 내야 뜬공 13% · 27차 2026 소속·컨센서스 OVR·동적 팀 전력 · 26차 집중 훈련 +1 충전 · 25차 훈련 포인트 · 24차 수비 난이도 · 23차 투구 조준 드래그 · 22차 사인/궤적 · 21차 ABS · 20차 라이브 티커/XP · 19차 10구장) · 패치노트 v0.28 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.27", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>커브가 진짜 폭포수 커브가 됐습니다</b> — 사용자 \"그 투수 구종 퀄리티좀 올려줘. 커브가 너무 안꺾여\": 커브 낙차를 <b>중간 기준 −25cm → −53cm</b>로 두 배 이상 키웠습니다. 121km/h로 위에서 오다가 타자 앞에서 뚝 떨어지는 <b>12-to-6 궤도</b>(가로 +12.5cm 꺾임 포함)입니다.",
      "<b>전 구종 무브먼트 대폭 강화</b> — <b>슬라이더</b> 횡 +13→<b>+24cm</b>·종 −7→<b>−12cm</b>(날카롭게 채찍처럼) · <b>포크</b> 종 −23→<b>−39cm</b>(직구 궤도로 오다 수직 급낙하) · <b>체인지업</b> 횡 −9→<b>−17cm</b>·종 −10→<b>−20cm</b>(타자 손앞 암사이드 페이드) · <b>투심</b> 횡 −9→<b>−15cm</b>·종 −3→<b>−6cm</b>(싱킹 런) · <b>포심</b>은 살짝 라이징(<b>+2cm</b>)으로 대비감을 살렸습니다.",
      "<b>조준한 코스를 정확히 통과</b> — 변화구 초속(포물선) 보정에 더해, ABS가 보는 홈플레이트 통과 좌표를 <b>프레임 사이까지 역산(서브프레임 보정)</b>하도록 정밀화했습니다. 커브·포크처럼 낙차가 큰 구종도 존 중앙을 조준하면 그대로 들어가고, 궤적 미리보기 점선·cm 라벨도 실제 릴리스와 <b>같은 식</b>으로 계산돼 100% 맞습니다.",
      "<b>궤적 점선·라벨 가독성 UP</b> — 꺾임이 큰 구종(커브·포크·슬라이더)은 점선을 더 굵고 길게, 글로우를 강하게 그려 <b>파란 포물선</b>이 한눈에 보입니다. 구종·변화량(cm) 라벨도 더 크고 선명하게.",
      "<b>커리어 투수 구종 한정</b> — 사용자 \"커리어 모드에서 투수 구종 한정되게 해줘\": 새 투수 커리어는 <b>포심 · 슬라이더 · 체인지업 3구종</b>으로 시작합니다. 기존 투수 세이브도 자동 마이그레이션되고, 인게임 <b>투구 버튼·포수 사인 추천</b>도 보유 구종 안에서만 나옵니다.",
      "<b>🎯 새 구종 습득 — 집중 훈련 탭</b> — 나머지 <b>투심 · 커브 · 포크</b>는 커리어 허브 <b>집중 훈련</b> 탭 하단 <b>🎯 새 구종 습득</b> 카드에서 <b>훈련 기회 −2회</b>를 써서 영구히 습득합니다. 습득 즉시 저장되고 \"커브 습득! 이제 경기에서 던질 수 있어요\" 배너가 뜨며 다음 경기 투구 버튼·포수 사인에 바로 반영됩니다.",
      "<b>'바로 한 판'은 그대로 6구종</b> — 한 판 승부(퀵 피치)와 AI 투수(KBO 실제 구종 로스터, 예: 양현종 4구종)는 100% 기존 그대로입니다. AI 투수들도 강화된 꺾임을 똑같이 쓰므로 타석에서 변화구가 더 매섭게 꺾입니다.",
      "기존 기능 100% 보존(28차 내야 뜬공 13%·땅볼/병살 강화 · 27차 2026 소속·컨센서스 OVR·동적 팀 전력 · 26차 집중 훈련 +1 충전 · 25차 훈련 포인트 · 24차 수비 난이도 · 23차 투구 조준 드래그 · 22차 사인/궤적 · 21차 ABS · 20차 라이브 티커/XP · 19차 10구장) · 패치노트 v0.27 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.26", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>내야(유격수·2루수·3루수) 플라잉 아웃 대폭 축소</b> — 사용자 \"유격수 같은거 수비할때 플라잉 아웃 조금만 나오게 해줘 계속 나오니까 재미없어\": 유격수·2루수·3루수 수비 찬스에서 <b>뜬공 비중을 46% → 13%</b>로 크게 줄였습니다. 24차에서 올려 둔 텍사스 블룹 <b>42% → 10%</b> · 제자리 팝플라이 <b>4% → 3%</b>.",
      "<b>달려가 잡는 텍사스 뜬공만 10%</b> — 여전히 가끔은 내야수 뒤·옆으로 빠지는 원거리 뜬공이 나옵니다. 낙하점은 출발 위치에서 <b>4.6~11.5m</b>(평균 ~8.5m) 그대로라 제자리에서 서서 잡는 쉬운 팝업은 아닙니다.",
      "<b>땅볼·강습 땅볼 강화</b> — 남은 33%가운데 대부분을 땅볼로 돌렸습니다. <b>땅볼 43%</b>(3-유간·유-2간·선상으로 넓게 빠지는 원바운드) + <b>강습/하드 원바운드 15%</b> = <b>58%</b>. 내야수 앞에서 힘없이 죽는 약한 땅볼은 기존처럼 6%만.",
      "<b>병살·피벗 강화</b> — 1루 주자 + 0/1사에서 <b>병살·피벗 17%</b>(예전 13%). 유격수·2루수는 옆 내야수가 땅볼을 잡아 2루 커버한 나에게 송구하는 <b>피벗 찬스 9%</b>(4-6-3 · 6-4-3 · 5-4-3) + 직접 병살 <b>8%</b>, 3루수는 병살 17%. 조건이 아닐 때는 땅볼로 흡수됩니다.",
      "<b>직선타 12%</b> — 내야수 정면·옆으로 빠르게 날아오는 낮은 직선타(라인 드라이브)가 <b>12%</b>로 들어갑니다.",
      "<b>1루수·외야는 기존 그대로</b> — 1루수 분포(팝플라이 17% · 텍사스 0%)와 외야수(좌익수·중견수·우익수) 찬스 분포는 <b>100% 손대지 않았습니다</b>. 24차 다이빙 효율 상향(기상 0.96초 유지)·리그별 수비 난이도 튜닝·18차 유령 관성 제거도 그대로입니다.",
      "기존 기능 100% 보존(27차 2026 소속·컨센서스 OVR·동적 팀 전력 · 26차 집중 훈련 +1 충전 초록 안내 · 25차 훈련 포인트 · 24차 수비 난이도 · 23차 투구 조준 드래그 · 22차 사인/궤적 · 21차 ABS · 20차 라이브 티커/XP · 19차 10구장) · 패치노트 v0.26 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.25", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>2026 시즌 실제 소속 유지</b> — 2026-27 FA로 팀을 옮긴 4명을 <b>2026 시즌 실제 소속으로 원복</b>했습니다. <b>구자욱 → 삼성</b>(#5 · 좌익수), <b>홍창기 → LG</b>(#51 · 좌익수), <b>김호령 → KIA</b>(#27 · 중견수), <b>박동원 → LG</b>(#27 · 포수). 홍창기는 KIA에서 17번을 달지만 2026 LG 시절 번호는 <b>51번</b>이어서 LG 박해민(#17)과 중복되지 않게 정리했습니다.",
      "<b>구단별 인원은 2026 실제 소속 그대로</b> — 삼성 <b>15명</b>, LG <b>16명</b>, SSG·두산·키움 <b>13명</b>, 나머지 5개 구단 14명(핵심 140명 합계 그대로). 경기 선발은 항상 <b>9개 수비 포지션(포수·1루수·2루수·3루수·유격수·좌익수·중견수·우익수·지명타자)</b>으로 채워지고, 13명 구단의 빈 자리는 1군 비핵심 야수 1명(<b>SSG 김성욱 · 두산 양석환 · 키움 이주형</b>)이 보충합니다. LG·삼성의 남는 핵심 야수는 백업으로 등록됩니다.",
      "<b>2026 컨센서스 OVR 140명 반영</b> — 2026 정규시즌 성적(WAR 기반 recOvr)에 복수 출처에서 반복 확인된 컨센서스 보정치(repDelta <b>-1~+2</b>)를 더한 <b>finalOvr</b>을 핵심 140명 전원에게 부여했습니다. 예: 김도영 <b>97</b> · 오스틴 <b>89</b> · 박성한/구자욱/최원준 <b>86</b> · 곽빈 <b>85</b> · 김재윤 <b>84</b> · 힐리어드/고영표 <b>83</b> · 허인서/전상현 <b>73</b> · 안우진 <b>70</b> · 김택연 <b>64</b> · 홍창기 <b>61</b> · 문보경 <b>60</b>.",
      "<b>선수단 모달에 ⭐ OVR 배지 + 컨센서스 툴팁</b> — 선수단 모달에서 핵심 140명의 이름 옆에 OVR 배지(상향 + 초록 · 하향 − 빨강)가 표시되고, 배지에 마우스를 올리면 recOvr·보정치·컨센서스 요약이 툴팁으로 뜹니다. 모달 하단에는 구단 <b>2026 팀 평균 OVR</b>도 표시됩니다. <b>기존 게임플레이 스텟(타자 con/pow/spd/arm/fld/eye · 투수 vel/ctl/brk/sta)은 100% 그대로 보존</b>되어 타격·투구 손맛은 변하지 않습니다.",
      "<b>고정 승률 폐지 → 매 시즌 동적 팀 전력 공식</b> — 더 이상 구단별 고정 승률표를 쓰지 않습니다. 팀 기준 전력 <b>careerClubBaseOvr</b> = 2026 실제 소속 핵심 선수 finalOvr 평균(KIA <b>70.79</b> · 삼성 <b>70.27</b> · 두산 <b>69.15</b> · KT <b>69.07</b> · SSG <b>65.85</b> · LG <b>63.88</b> · 한화 <b>63.71</b> · NC <b>63.64</b> · 롯데 <b>63.57</b> · 키움 <b>63.08</b>)이고, 해마다 결정론적 시즌 컨디션 <b>N(0, 4.5)</b>이 붙습니다: <b>seasonScore(구단, 시즌) = 기준 OVR + gaussian(hash(구단, 시즌)) × 4.5</b>. 정규시즌 내내 그 해의 팀 컨디션이 일관되게 유지되고, 새 시즌이 되면 다시 굴러가 <b>해마다 우승팀·순위표가 크게 바뀝니다</b>.",
      "<b>단일 경기 승률 = Elo/Bradley-Terry형</b> — <b>p(A 승) = 1 / (1 + 10^(-(scoreA − scoreB) / 16))</b>(1 OVR 차 ≈ 승률 +3.6%p), 정규시즌 무승부 <b>5.5%</b> 별도. 우리 팀 자동 시뮬·다른 4경기·가을야구 시리즈 시뮬(WC→준PO→PO→KS)까지 전부 이 공식을 씁니다.",
      "<b>유저 개인 보정도 OVR 스케일로</b> — 신인 OVR 60~65는 팀 전력에 거의 영향이 없고(OVR 60 → 0 · 65 → +1.6), 성장해서 OVR 80+ 에이스급이 되면 팀을 끌어올립니다(OVR 70 → +3.2 · 80 → +6.4 · 90+ → <b>+9</b>).",
      "<b>커리어 허브에 팀 OVR·시즌 컨디션 표시</b> — 홈 <b>다음 경기 매치업 카드</b>의 양 팀 옆에 <b>OVR 70.8 ▲+1.4</b> 같은 배지, <b>순위/일정 탭 순위표</b>의 팀 이름 옆에 <b>팀 평균 OVR + 이번 시즌 컨디션 화살표(▲/▼)</b>가 표시됩니다(마우스를 올리면 기준 OVR·컨디션·예상 전력 상세).",
      "기존 기능 100% 보존(26차 집중 훈련 +1 충전 초록 안내·2×2 그리드 · 25차 훈련 포인트 · 24차 수비 난이도 · 23차 투구 조준 드래그 · 22차 사인/궤적 · 21차 ABS · 20차 라이브 티커/XP · 19차 10구장 · 18차 1,037명/144경기) · 패치노트 v0.25 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.24", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>커리어 허브 집중 훈련 — 직접 실행 버튼</b> — 사용자 \"시즌 결산때마다 집중 훈련 되는건 좀 너무 빈도가 작지않아?\": 이제 시즌 결산만 기다리지 않고 <b>커리어 허브 🎯 집중 훈련 탭</b>에서 각 훈련 카드의 <b>🏋️ 훈련 실행 (-1회)</b> 버튼을 눌러 바로 스텟을 성장시킵니다. 실행한 훈련은 이번 시즌 집중 훈련으로도 자동 선택됩니다.",
      "<b>훈련 포인트(훈련 기회) 시스템</b> — 새 커리어 시작 시 <b>2회</b>를 바로 가지고 시작하고, <b>직접 플레이한 핵심 경기 1판이 끝날 때마다 +1 자동 충전</b>(고교·KBO·MLB·가을야구 공통)됩니다. 최대 보유는 <b>5회</b>로 상한 클램프. 옛 세이브에도 시작 2회가 자동으로 채워집니다.",
      "<b>훈련 실행 효과 — 스텟 XP 즉시 지급</b> — 특화 훈련은 <b>주 스텟 XP +60 · 부 스텟 XP +35</b>(예: 타격 → 컨택 +60, 파워 +35 · 수비/어깨 → 수비 +60, 어깨 +35). XP 게이지가 100을 넘으면 <b>그 자리에서 스텟 +1 영구 상승</b> — 상한 99 / 하한 30 엄격 유지, OVR·게이지 바 실시간 갱신, localStorage 즉시 저장.",
      "<b>훈련 피드백 연출</b> — 훈련 탭 상단에 <b>🏋️ 남은 훈련 기회: N / 5</b> 배지·5칸 게이지 핍·안내 문구, 실행 직후 <b>결과 배너</b>(예: \"🏋️ 타격 집중 훈련 완료! 컨택 XP +60 · 파워 XP +35 (파워 62 → 63!)\"), 스텟별 XP 미니 게이지 바가 즉시 갱신됩니다.",
      "<b>기회가 없을 때</b> — 남은 훈련 기회가 0이면 실행 버튼이 비활성화되고 <b>\"다음 핵심 경기를 뛰면 +1 충전돼요\"</b> 안내가 뜹니다. <b>커리어 허브 상단 🎯 집중 훈련 탭 버튼</b>에도 남은 기회 숫자 뱃지가 붙어 바로 눌러볼 수 있습니다.",
      "<b>경기 결과 카드에도 표시</b> — 직접 뛴 경기를 끝내면 결과 카드에 <b>🏋️ 훈련 포인트 +1 (N/5)</b>가 함께 표시됩니다. 기존 <b>시즌 결산 집중 훈련 보너스(연말 스텟 추가 성장)</b>는 그대로 유지됩니다.",
      "기존 기능 100% 보존(24차 수비 난이도·다이빙 상향·내야 뜬공 분포 · 23차 투구 조준 드래그 · 22차 사인/궤적 · 21차 ABS · 20차 라이브 티커/XP · 19차 10구장 · 18차 1,037명/144경기) · 패치노트 v0.24 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.23", date: "2026.12.29", latest: false, newLabel: "",
    items: [
      "<b>커리어 리그별 수비 난이도 단계화 — 고교(쉬움) → KBO(보통) → MLB(어려움)</b> — 커리어 모드에서 리그가 올라갈수록 수비가 단계적으로 어려워집니다. 친구들의 \"수비가 어렵다\"는 평에 맞춰 수비 손맛을 다듬어, <b>고등학교는 입문자도 아웃을 잡으며 재미를 느끼게</b>, KBO는 표준 손맛, MLB는 진정한 프로급으로 맞췄습니다.",
      "<b>포구 반경 (일반 / 파울 / 다이빙 공중 / 다이빙 땅볼)</b> — 고교 <b>1.55m / 1.40m / 2.85m / 2.70m</b> · KBO <b>1.20m / 1.10m / 2.60m / 2.45m</b> · MLB <b>1.00m / 0.92m / 2.40m / 2.25m</b>. 고교에서는 달려가서 손만 뻗어도 아웃이 잡히고, MLB에서는 18차 현실화 수준(1.00~2.40m)을 유지합니다. <b>'바로 한 판'은 KBO(보통) 기본값</b>.",
      "<b>정밀 송구 조준 시간·존 크기</b> — 조준 시간 고교 <b>1.65초</b> · KBO <b>1.25초</b> · MLB <b>0.95초</b>. 조준 반경 등급 경계는 PERFECT/GOOD/OK = 고교 <b>0.30 / 0.68 / 0.96</b> · KBO <b>0.24 / 0.60 / 0.88</b> · MLB <b>0.18 / 0.52 / 0.82</b> — 고교는 골드 존이 눈에 보이게 넓고 시간도 길어 처음 잡아도 레이저 송구를 날릴 수 있습니다. 조준 민감도·시작 위치도 리그별로 완화/강화.",
      "<b>레티클도 리그 존 크기 그대로</b> — 정밀 송구 레티클의 골드 존·GOOD 링·OK 링·색상 경계가 실제 판정값에 비례해 그려집니다(고교 골드 존 ⩰1.5배 · MLB는 좁고 OK 바깥 레드 구간이 넓음). <b>커리어 허브 헤더 · 홈 매치업 카드 · RTTS 인게임 칩</b>에 현재 수비 난이도(<b>고교 · 쉬움 / KBO · 보통 / MLB · 어려움</b>)를 표시합니다.",
      "<b>다이빙 효율 상향</b> — 사용자 \"다이빙이 좀 더 효율적이면 좋겠어 더 어렵잖아\": 조이스틱 입력이 없거나 약할 때는 <b>자동으로 공(공중은 낙구 예측점 · 땅볼은 예측 요격점) 방향으로 몸을 날려</b> 허공 다이빙을 크게 줄였습니다. 초기 돌진 속도 <b>×1.45</b>(외야 9.2→13.4 · 내야 9.6→14.0 m/s)로 다이빙 이동 거리 약 2.2m → <b>3.1~3.2m</b>, 여기에 다이빙 포구 반경이 일반보다 <b>+1.17~1.40m</b> 넓어 그냥 달리는 것보다 <b>1.2~1.8m 더 먼 타구</b>까지 잡힙니다(다이빙 기상 시간은 기존 0.96초 그대로 유지).",
      "<b>내야(SS/2B/3B) 쉬운 뜬공 축소 · 달려가 잡는 원거리/텍사스 뜬공 강화</b> — 사용자 \"유격수 같은 데서 플라잉 아웃이 너무 쉬운걸 많이 주진 않았으면 … 뛰어가야 잡을 수 있는 어려운 플라잉 아웃만\": 유격수·2루수·3루수 찬스에서 제자리 근처 팝플라이를 <b>17% → 4%</b>로 대폭 줄이고, 내야수 뒤·옆으로 뛰어가 잡는 <b>텍사스 블룹·원거리 뜬공을 19% → 42%</b>로 강화했습니다. 낙하점은 출발 위치에서 <b>4.6~11.5m</b>(평균 ~8.5m) — 실제로 달리거나 다이빙해야 닿습니다.",
      "<b>18차 손맛 보존</b> — 유령 자동 끌어당김(손 떼면 0.000m 정지)은 그대로 100% 유지, 난이도는 오직 <b>포구 반경 + 정밀 송구 여유(시간·존)</b>로만 조절합니다. 기존 기능 전부 보존(23차 투구 조준 드래그·22차 투수 사인/궤적·21차 ABS 자국·20차 라이브 티커·XP·19차 10구장·18차 1,037명/144경기) · 패치노트 v0.23 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.22", date: "2026.12.28", latest: false, newLabel: "",
    items: [
      "<b>투구 조준 — 화면 드래그(스크린 터치패드) 방식</b> — 이제 ABS 존을 탭할 필요 없습니다. 3D 화면 어느 곳이나 <b>누른 채 드래그한 이동량(Δx, Δy)만큼만 조준점이 부드럽게 따라 움직입니다</b>. 손가락·마우스가 존·포수 사인 마크·궤적 미리보기를 가리지 않고, <b>손을 떼도 그 자리에 그대로 유지</b>됩니다.",
      "<b>단순 탭으로 조준점이 튀지 않음</b> — 화면을 콕 찍어도(이동량 0) 조준점은 그대로. 예전처럼 탭한 좌표로 조준점이 점프하거나 존 밖으로 튀는 일이 없습니다. 구종 버튼·[투구!]·상단 HUD·일시정지 같은 UI 버튼은 기존처럼 버튼으로만 동작합니다.",
      "<b>모든 화면에서 1:1 터치패드 감도</b> — 카메라에서 ABS 존 평면의 화면 배율(px/m)을 실시간으로 환산해, 화면에서 조준점이 <b>손가락을 그대로 따라옵니다</b>. 모바일 세로(390×844)·가로(844×390)·데스크톱(1280×720) 모두 한 번의 편한 스와이프로 존 안쪽~유인구 바깥쪽을 부드럽게 왕복할 수 있습니다.",
      "<b>실시간 연동 & 안내 힌트</b> — 드래그하는 동안 22차의 <b>구종별 궤적 미리보기 곡선·cm 라벨</b>과 <b>포수 사인 타겟 마크</b>가 즉시 따라 움직이고, 조준점이 사인 코스(17cm 반경) 안에 들어오고 사인 구종을 선택 중이면 <b>레티클·사인 마크가 에메랄드로 밝아지며 ‘◈ 포수 사인 일치!’</b>로 바뀝니다. 조준 중에는 <b>‘화면을 드래그해 코스 조준 · [투구]’</b> 안내 힌트가 은은하게 표시됩니다.",
      "기존 기능 100% 보존(22차 투수 업그레이드·포수 사인·궤적·릴리스 미터·K/ꓘ 삼진 연출·KBO arsenal·정밀 송구 카메라·21차 ABS 자국·20차 라이브 티커·XP·19차 10구장·18차 1,037명/144경기) · 패치노트 v0.22 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.21", date: "2026.12.28", latest: false, newLabel: "",
    items: [
      "<b>투수 플레이 대개편 — 포수 사인(미트 리드) 시스템</b> — 매 투구 시작 시 포수가 <b>추천 구종 + 목표 코스</b>(ABS 9분할 · 유인구 존)를 제시합니다. ABS 존 위에 은은한 <b>다이아몬드·미트 타겟 마크</b>가 펄스로 뜨고, 하단 구종 버튼의 추천 구종에는 작은 <b>‘사인’</b> 배지가 붙습니다(무시하고 다른 구종·코스를 던져도 100% 자유). 사인 구종과 코스에 가깝게 꽂으면 <b>‘포수 사인 일치!’ · ‘코스 완벽!’ · ‘포수 미트 정확!’</b> 보너스 피드백 + 헛스윙/약한 타구 유도 소폭 보정 + 커리어(제구 ▲) XP 연동",
      "<b>구종별 궤적(무브먼트) 미리보기</b> — ABS 존에서 조준점을 움직이면 현재 선택 구종의 <b>실제 브레이크 곡선</b>이 시작점(릴리스)→도착점의 <b>점선 화살표</b>로 미리 보이고, 구종명·횡/종 변화량(cm)이 함께 표시됩니다. 직구(직선+상승↑) · 슬라이더(횡변화) · 커브(큰 낙차) · 체인지업/포크(낙차) · 투심(싱커성)이 눈으로 확실히 다르게 보이고, 볼 존 바깥 <b>유인구 조준</b>도 자유롭게 허용됩니다",
      "<b>손맛 릴리스 미터 대폭 업그레이드</b> — 선명한 3색 미터(<b>골드-에메랄드 PERFECT</b> · 앰버 GREAT · 옐로우 GOOD · 레드 EARLY/LATE 실투 존)와 발광 마커. <b>PERFECT 릴리스</b>는 목표 코스 정밀 꽂힘(산포 최소) + 구속 소폭 상승(+1~2km/h) + 짧은 플래시·시원한 스냅 사운드 + <b>구종별 볼 트레일</b>(포심 밝은 화이트-골드 · 슬라이더 시안 · 커브 블루 · 체인지업/포크 에메랄드-앰버 · 투심 그린) + 코너를 걸치면 <b>‘PAINT!’ / ‘보더라인!’</b> 콜. 큰 오차 <b>EARLY/LATE</b>는 <b>‘HANGER! 실투 주의’</b> 경고 배지 + 공이 가운데로 몰리는 현실적 리스크",
      "<b>타석 볼배합 정보 & 삼진·결과 연출</b> — 오차 버전에서도 <b>ABS 노란/초록 투구 자국</b>이 투수 모드에서 그대로 누적 유지돼 이전 공을 보고 다음 구종을 고릅니다. 투구 직후 <b>구속(km/h) + 구종 + 판정 배지</b>(PAINT! · 보더라인! · 유인구 성공! · 포수 사인 일치! · 포수 미트 정확! · HANGER!)가 하단에 간결하게 팝업. <b>헛스윙 삼진(K) / 루킹 삼진(ꓘ)</b>은 강렬한 팝 배지 + 슬램 링·화면 플래시 + 짧은 카메라 임팩트 + 커리어 XP 팝업(제구 ▲▲ · 구위 ▲▲)",
      "<b>투수 시점 카메라·구종 버튼 다듬기</b> — 마운드 뒤 센터에서 ABS 존을 화면 42% 높이에 크게 담고, 투구가 날아가는 동안 부드럽게 가까워지며 타자·포수·존·궤적을 한눈에 보여 줍니다(모바일 세로 390×844 · 가로 844×390 · 데스크톱 1280×720 모두 UI와 존/미터가 겹치지 않게 비율별 화각 보정). 구종 버튼에 구종명 + 무브먼트 아이콘 + 예상 구속을 작고 깔끔하게 표시(15차 KBO 실제 투수 구종 한정 규율 유지 — 보유 구종만 노출)",
      "<b>정밀 송구 카메라 자동 회전 + 라이브 크래시 긴급 수정</b> — RTTS 정밀 송구에 들어가면 카메라가 내 선수 등 뒤 3/4에서 <b>던질 타겟 베이스 방향으로 빠르게(실시간 0.14~0.20초) 부드럽게 회전</b>해 어떤 베이스로 던져도 베이스가 화면 중앙~상단에 깔끔하게 들어오고, 레티클이 <b>실제 베이스 바로 위</b>에 고정됩니다(왼쪽 구석으로 삐져나가 화살표가 뜨는 현상 제거 · 송구 비행 중에도 같은 시선으로 추적). RTTS 다이빙 기상 중 <b>‘play is not defined’ ReferenceError</b>(rtts-chance-highlight.js 1156행)를 <b>S.play</b> 로 바로잡아 라이브 크래시를 해결했습니다",
      "패치노트 v0.21 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.20", date: "2026.12.28", latest: false, newLabel: "",
    items: [
      "<b>ABS 투구 자국 원 유지</b> — 스트라이크존 위 노란색(스트라이크 #ffd43b)·초록색(볼 #40c057) 투구 자국이 <b>다음 투구가 시작돼도 지워지지 않고</b> 타석 내내 그대로 쌓여 유지됩니다. 타격 대기·투구 중·스윙 직후·판정 직후·다음 투구 대기까지 항상 표시 — 각 공에 <b>번호(1, 2, 3…)</b>가 붙고, 최근 공은 밝은 이중 링 + 글로우로 강조. 타석이 끝나면 직전 타석 자국이 다음 타자의 <b>첫 투구 전까지</b> 흐릿한 점선 잔상으로 남아 끟기지 않습니다",
      "<b>더쇼 스타일 정밀 송구 퀄리티 대폭 업그레이드</b> — 조준에 들어가면 화면 가장자리 <b>시네마틱 다크 비네트</b>와 <b>카메라 1.8° 미세 포커스 줌</b>, 베이스 위에는 <b>입체 글로우 레티클</b>(24개 정밀 눈금 · 회전하는 얇은 조준 링 2겹 · 골드 존 · 야구공 조준점 + 십자 조준선 + 락온 링)과 바깥을 줄어드는 <b>남은 시간 호 게이지</b>가 뜽니다",
      "조준점을 움직이면 색이 <b>실시간으로 부드럽게 변하고</b> — 정중앙 골드-에메랄드 <b>PERFECT</b> 태그 + 네 모서리 락인 브래킷, 안쪽 GOOD는 선명한 옐로우/화이트, 바깥 MISS는 강렬한 레드 경고 펄스. 확정 순간에는 <b>짧은 플래시 + 링 수축 펄스 + LASER! / GOOD! / WILD! 피드백 배지</b>",
      "<b>송구 궤적·결과도 달라집니다</b> — PERFECT는 더 빠른 직선 레이저 + 밝은 골드/화이트 볼 트레일 + 베이스 포구 임팩트 링·스파크(‘레이저 포구!’), MISS는 <b>높게 뜬 오버스로우 또는 원바운드 악송구</b> + 레드 트레일 + 공이 튀어 굴러 멈추는 마무리 + 실책 연동(‘WILD!’). 베이스가 화면 밖이면 가장자리 방향 화살표 + 게이지 표시. 설정·RTTS 소형 토글 ON/OFF 및 병설 피벗·앉아서 송구·도루 저지 즉시 송구 호환 그대로",
      "모바일 세로·가로·데스크톱 모두 레티클과 안내 텍스트가 겹치거나 잘리지 않게 배치 · 패치노트 v0.20 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.19", date: "2026.12.28", latest: false, newLabel: "",
    items: [
      "<b>자동 시뮬 ‘다다다닥’ 라이브 티커</b> — 자동 시뮬을 누르면 결과 모달로 바로 점프하지 않고, 전용 라이브 오버레이에서 <b>한 경기씩 약 0.11초 간격</b>으로 연속 넘어가며 날짜/라운드(12차전 / 144) · 매치업 점수(LG 5 : 3 키움) · 승/패/무 배지 · <b>최근 6~8경기 롤링 로그</b> · <b>내 팀 실시간 순위·승무패·승률</b> · <b>내 개인 성적</b>(타자 AVG·OPS·HR·RBI·H/AB / 투수 ERA·승패·삼진·이닝)을 실시간으로 굴려 보여 주고, 진행 바(k / N) · <b>⚡ 즉시 끝내기</b> · 끝나면 결과 요약 + 확인 버튼",
      "<b>더쇼 스타일 정밀 송구</b> — RTTS에서 공을 잡고 송구 버튼을 누르면 약 1초간 <b>슬로우 모션(×0.27)</b>으로 전환됐다가, 베이스 위 <b>조이스틱 레티클</b>(골드 존=완벽 레이저 / 안쪽 링=보통 / 바깥=벗어남)에 조준점을 맞춰 다시 누르거나 시간이 끝나면 조준 정확도대로 송구됩니다. 완벽 조준은 구속 ×1.10 레이저 송구, 크게 벗어나면 <b>악송구·실책</b>. <b>설정 모달과 RTTS 인게임 소형 토글</b>에서 ON/OFF(기본 ON · 저장됨), OFF면 기존 원터치 즉시 송구 그대로(앉아서 송구·병살 피벗은 기존 즉시 송구 유지)",
      "<b>ABS 이전 투구 지점 원 표시</b> — 스트라이크존 위에 직전 투구들이 실제로 통과한 자리에 원 마커가 남습니다. <b>스트라이크 = 노란색(#ffd43b)</b> · <b>볼 = 초록색(#40c057)</b>, 가장 최근 공은 밝은 링과 구 번호 표시 — 타석이 바뀌면 초기화",
      "<b>실시간 스텟 XP 성장 팝업(더쇼 RTTS Dynamic Progression 스타일)</b> — 커리어 모드에서 볼을 지켜보면 선구안▲, 볼에 휘두르면 선구안▼, 스트라이크 파울 커트는 선구안·컨택▲, 정타·안타·홈런은 컨택/파워/주력▲, 수비 아웃·병살·다이빙 호수비·레이저 송구는 수비/어깨▲, 실책·악송구는 ▼, 투수 커리어는 스트라이크·삼진 제구/구위▲ · 볼넷·피홈런 제구▼. 스텟별 XP 게이지(0~100)가 쌓이고 100 도달 시 스텟 +1(상한 99·하한 30), 커리어 세이브에 저장",
      "<b>더쇼 스타일 외야 뜬공 숄더뷰 카메라 & 유격수 뒤 텍사스(블룹) 뜬공</b> — 외야 뜬공 추구 카메라를 선수 등 뒤 어까너머(뒤 4.4m → 포구 순간 8.2m · 높이 2.9m → 5.2m)로 바짝 붙여 낙구 링과 진행 방향이 또렷하게 보이게 재구성(하늘로 뚬아 보지 않음 · 얼굴 정면 0 유지). SS·2B·3B 찬스에 <b>내야수 뒤·내외야 사이로 떨어지는 텍사스(블룹) 뜬공</b>을 약 19% 추가 — 뒤로 달려가 잡는 손맛",
      "패치노트 v0.19 · 타이틀 버전 동기화",
    ]
  },
  {
    v: "v0.18", date: "2026.12.28", latest: false, newLabel: "",
    items: [
      "<b>KBO 10개 구단 홈구장 9곳 실제 사진·규격 기반 3D 전환</b> — 잠실(LG 트윈스 / 두산 베어스 스킨 분리) · 대구 삼성 라이온즈 파크(팔각형 직선 외야·블루 3톤 좌석) · 수원 kt wiz 파크(2026 블랙 좌석·4m 펜스) · 인천 SSG 랜더스필드(초록 펜스·63.4m 빅보드) · 부산 사직야구장(4.8m 높은 펜스·녹색 좌석·개방형) · 대전 한화생명 볼파크(우익수 <b>8m 몬스터월</b>·오렌지 파울 폴대) · 창원 NC 파크(남색 좌석) · 고척 스카이돔(<b>실내 돔 지붕</b>·하늘색 좌석·인조잔디), 기존 광주-기아 챔피언스 필드는 기본값으로 100% 보존",
      "<b>실제 구장 높이·색·랜드마크 반영</b> — 구장별 펜스 높이(2.4~4.8m)가 홈런 판정에도 적용되고, 대전 몬스터월은 홈런 라인까지 8m. 좌석 색·전광판 위치/비율·지붕(흰 캐노피/짙은 지붕/없음/돔)·외야 스탠드·배경(도시 스카이라인/산)을 실제 사진대로 구성",
      "<b>커리어 모드 구장 자동 연동</b> — 다음 경기의 홈팀(내 구단) 홈구장이 인게임에 자동 적용되고, 커리어 허브 다음 경기 매치업 카드에 🏟️ <b>구장명 배지</b> 표시",
      "<b>'바로 한 판'·설정 모달에 구장 선택 드롭다운</b> 추가 — 기본값 광주-기아 챔피언스 필드, 고른 구장이 타이틀 배경과 바로 한 판에 즉시 적용",
      "구장을 바꿀 때마다 메시·텍스처를 깔끔하게 정리(dispose) — 타자·RTTS 드로우콜 220 이하 유지, 저소양·태블릿 최적화 그대로"
    ]
  },
  {
    v: "v0.17", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "<b>KBO 10개 구단 전체 선수단 1,037명</b> 게임 반입 — 핵심 140명(상세 스텟·공식 구종 100% 보존) + 전체 로스터 경량 데이터, 허브 <b>👥 선수단</b> 모달에서 10구단 전원 열람(1군/육성/군보류/활성 필터 · 핵심 스타 배지)",
      "<b>진짜 KBO 144경기 정규시즌</b> — 10구단 라운드로빈(상대 9팀×16경기) · 승/무/패/승률/게임차 순위표 · <b>핵심 경기 8~12경기(개막전·라이벌전·연전 주요 경기·5강 막판 승부처)</b>만 직접 플레이 · 나머지는 <b>⏩ 자동 시뮬</b>로 순위표·팀 승패·개인 시즌 기록 누적",
      "<b>상위 5팀 가을야구</b> — 와일드카드(4위 1승 어드밴티지) → 준PO(5전 3선승) → PO → 한국시리즈(7전 4선승) · 내 팀 경기 직접 플레이 · 우승 시 🏆 <b>우승 반지(c.rings)</b>·커뮤니티 폭발·MLB 포스팅 가산점(OVR +1/반지, 최대 +2)",
      "<b>커리어 허브 대개편</b> — 구단 컬러 액센트 · <b>다음 경기 매치업 카드</b>(상대 구단 컬러 · 상대 선발 투수·실제 구종 미리보기 · 상대 순위 · 핵심 경기 배지) · <b>최근 5경기 폼(HOT 🔥/보통/슬럼프 ❄)</b> · 인기/팀 케미 · 소식 티커",
      "<b>경기 후 인터뷰 3지선다</b>(팀 퍼스트 / 패기·자신감 / 유쾌한 한마디) → 인기·팀 케미·커뮤니티 여론 반응",
      "<b>특수 기술 '앉아서 송구(무릎 송구)'</b> 훈련 진행도 0→100% 해금 — 다이빙/슬라이딩 직후 빠른 송구 버튼으로 일어서지 않고 무릎 꿇은 채 빠른 레이저 송구 발동",
      "<b>수비 조작감 긴급 수정</b> — 손을 떼도 선수를 낙구 링으로 끌어당기던 유령 자동 어시스트 완전 제거(0.000m 정지) · 일반 포구 반경 1.05m(다이빙 2.2~2.35m)로 현실화 · 공이 글러브 포켓까지 날아와 꽂힘 · AI 수비수 공중 뜬공 낙구점 2.4m 근처부터 부드럽게 감속"
    ]
  },
  {
    v: "v0.16", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "<b>외야 타구 시 2루수 미리 2루 대기</b> — 중견수/우익수/좌익수 타구에서 2루수(또는 컷오프 빠지면 유격수)가 베이스에 미리 들어가 대기",
      "<b>뜬공 추격 '관성 미끄러짐' 근본 수정</b> — 실제 이동 속도 기준으로 달리기 자세 유지(다리 정지 0프레임, cadence 13.5)",
      "<b>가로 폰 RTTS 조이스틱 왼쪽 24px</b> 이동",
      "외야 타구 송구 전 2루 커버·컷오프 역할 정리"
    ]
  },
  {
    v: "v0.15", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "KBO 10구단 <b>실제 2026 로스터 140명</b>(야수 9 + 투수 5) — 실제 등번호·이름·스텟·<b>구종 한정</b>(양현종 너클볼·포크볼 0)",
      "<b>리그별 상대 수준 격차 강화</b> — 고교 ×0.82~0.86 / KBO ×1.00 / MLB ×1.10~1.14",
      "<b>MLB 포스팅 난이도 대폭 상향</b> — KBO 3시즌 이상 · OVR 82+ · 시즌 등급 S/A 필수",
      "<b>진짜 홈런</b>(담장 +1.5m)일 때만 빠던 발동 — 플라이 아웃·워닝트랙 빠던 0",
      "공 잡은 뒤 송구 전 글러브→공 꺼내기(transfer) 여유 박자 추가",
      "아웃·헛스윙·GREAT 등 콜아웃 배너를 상단 HUD 바로 아래 슬림 밴드로 이동 — 중앙 시야 가림 제거"
    ]
  },
  {
    v: "v0.14", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "타이틀 화면 <b>v0.14 · 패치노트</b> 버튼 · 전체 개발 히스토리 모달 추가",
      "외야·내야 RTTS 이동 관성 제거 — 조이스틱 해제·낙구 링 도착 시 즉시 정지",
      "뜬공 포구 대기 자세는 완전히 멈췄을 때만 · 이동 중엔 항상 달리기 다리 동작",
      "외야 뜬공 포구 줌아웃 카메라 — 얼굴 정면 대신 등 뒤 3/4 어깨너머 구도",
      "공을 잡은 뒤 글러브·양손 즉시 가슴 높이로 내림"
    ]
  },
  {
    v: "v0.13", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "수비 카메라 터치/마우스 드래그 회전",
      "외야 뜬공 포구 미끄러짐 수정",
      "슬라이딩·다이빙 기상→송구 자연화(+앉아서 송구 스킬 훅)",
      "모바일 스텟 게이지 발광 강화",
      "가로 수비 발끝 구도",
      "저스텟 뜬공 보정 완화"
    ]
  },
  {
    v: "v0.12", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "하이라이트 스킵 이닝 투수 투구수·체력 현실적 소모",
      "집중 훈련 밸런스 개편",
      "아시안게임 4년 주기 대기",
      "가로 커리어 허브 2단 그리드"
    ]
  },
  {
    v: "v0.11", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "가로 모드 초슬림 1줄 상단 바 &amp; 컴팩트 스윙 버튼",
      "공 잡은 뒤(hold) 자유 이동 &amp; 직접 베이스 밟기 포스 아웃",
      "투수 이름 다양화('리카르도' 제거)"
    ]
  },
  {
    v: "v0.10", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "1루 송구→2루타 버그 수정",
      "1B/3B 비찬스 커버",
      "핸드폰 전용 화면 회전 버튼"
    ]
  },
  {
    v: "v0.9", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "외야 뜬공 MLB The Show 스타일 카메라(바닥 낙구 링 추격→도달 시 줌아웃 포구)",
      "고교 3년제·졸업 드래프트·시즌 중 이적 잠금"
    ]
  },
  {
    v: "v0.8", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "외야 뜬공 카메라 고정 앵커 &amp; 현실적 다이빙 기상",
      "커리어 저스텟 타격 난이도 현실화",
      "공 예측 위치 떨림 제거",
      "유격수 강습 바운드/좌우 땅볼 분포"
    ]
  },
  {
    v: "v0.7", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "정규 9이닝 전환",
      "하이라이트 스킵 전용 전환 카드 &amp; 자동 투수 교체 제거",
      "시즌 결산 수비 35% / 타격 65%"
    ]
  },
  {
    v: "v0.6", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "커리어 전용 허브(홈·집중 훈련·순위/일정·병역·커뮤니티·계약서)",
      "하이라이트 직접 타격+수비 교차",
      "KBO 10구단 유니폼/대표 선수"
    ]
  },
  {
    v: "v0.5", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "커리어 스텟(30~99)",
      "연 1회 S~F 평가/성장",
      "OVR 영입 심사",
      "총 144개 팀(고교 104 / KBO 10 / MLB 30)",
      "반응형 레이아웃"
    ]
  },
  {
    v: "v0.4", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "광주-기아 챔피언스 필드 실제 사진 기반 재건축",
      "메인 타이틀 화면",
      "병살타/지면 마찰 현실화"
    ]
  },
  {
    v: "v0.3", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "RTTS 고정 포지션 직접 수비 — 전 9포지션",
      "조이스틱·원터치 송구·내 포지션 찬스 100% 진입",
      "포수 도루 저지·병살 피벗·외야 보살",
      "수비 성적 카드"
    ]
  },
  {
    v: "v0.2", date: "2026.12.26", latest: false, newLabel: "",
    items: [
      "타구 회전(백/탑/사이드스핀)",
      "홈런 밸런스",
      "구장 파울 구역 &amp; 전체 최적화(태블릿·저사양 대응)",
      "투수 폼 전면 재작성",
      "타자 폼 마크 3 확정"
    ]
  },
  {
    v: "v0.1", date: "2026.12.22~25", latest: false, newLabel: "",
    items: [
      "Three.js WebGL 3D 전면 개편",
      "수비 다이빙/송구",
      "주루/슬라이딩",
      "KBO 문자 중계",
      "실시간 타격폼/배트 회수 다듬기"
    ]
  }
];

(function renderPatchNotes() {
  const list = document.getElementById("pn-list");
  if (!list) return;
  list.innerHTML = PATCH_NOTES.map(function (n) {
    return '<article class="pn-item' + (n.latest ? ' latest' : '') + '">' +
      '<div class="pn-item-head"><span class="pn-v">' + n.v + '</span><span class="pn-date">' + n.date + '</span>' +
      (n.latest ? '<span class="pn-new">' + (n.newLabel || '최신') + '</span>' : '') + '</div>' +
      '<ul class="pn-ul">' + n.items.map(function (it) { return '<li>' + it + '</li>'; }).join('') + '</ul>' +
      '</article>';
  }).join('');
})();

