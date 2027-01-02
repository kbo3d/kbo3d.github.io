/**
 * engine/gameplay-sim.js — 야구 시뮬레이션 핵심: 게임 상태 S, 필드 초기화, 모드/이닝 흐름, 투구 선택·릴리스,
 *   AI 타자, 존 판정, 사용자 입력/스윙 판정, 타구 생성·비행(물리), 볼/스트라이크/볼넷 결과
 *   · 주요 진입점: startMode/beginHalf/beginAtBat · chooseAiPitchKey/releaseAiPitch/releaseUserPitch ·
 *     decideAiBatter · inZone/predictCross/swingWindows · judgeUserSwing/startBattedBall/makeBattedBall ·
 *     updatePitchFlight · resolveStrike/resolveBall/startWalk
 * · 의존성: data/teams-world.js, engine/app-shell.js.
 */
"use strict";

// Pitch arsenal: speed (km/h), acceleration (m/s²) applied along the flight
// 29차: 전 구종 꺾임(무브먼트) 대폭 강화 — 커브는 12-to-6 폭포수 낙차(중간 낙차 ~-53cm), 슬라이더는 날카로운 횡+종, 포크는 수직 급낙하
// 67차(v0.64): 전 6구종 무브먼트(ax/ay)를 2026 Baseball Savant(MLB Statcast) 실측 비율로 정밀 재교정 —
//   포심 대비 상대 무브먼트(암사이드 +, 낙차 −)[cm]: 투심 +19/−20 · 체인지업 +16/−46 · 포크 +8/−48 · 슬라이더 −30/−51 · 커브 −43/−97 를
//   공통 스케일 k=0.64 로 맞췄다(게임 break = 0.125·a·T², GOOD brk 0.95 · PITCH_BOOK 기본 구속 기준 · Δ = 각 구종 break − 포심 break).
//   → 체인지업 횡:종 = 1:2.86 (29차 −15.8/−18.5cm 의 1:1.17 → 실제 야구처럼 종낙차가 횡의 ~3배), 슬라이더도 횡보다 종이 큰 실제 비율.
//   ※ 구종별 ax/ay 는 궤적 곡률만 바꾼다 — computePitchVelocities 가 조준점(px,py) 통과하도록 초속을 풀므로 판정·존·볼넷률 불변.
const PITCH_BOOK = {
  four:   { key: "four",   name: "포심",     kmh: 151, ax:  0.0, ay:   1.0,  col: "#ff6b6b" },   // 기준(0/0) — 약간 라이징(대비감 ↑)
  two:    { key: "two",    name: "투심",     kmh: 147, ax: -5.6, ay:  -5.0,  col: "#fb923c" },   // Statcast Δ +19/−20 · 싱킹 · 암사이드 런
  slider: { key: "slider", name: "슬라이더", kmh: 136, ax:  7.6, ay: -12.1,  col: "#ffd166" },   // Statcast Δ −30/−51 · 글러브사이드 횡+종
  curve:  { key: "curve",  name: "커브",     kmh: 121, ax:  8.6, ay: -18.8,  col: "#38bdf8" },   // Statcast Δ −43/−97 · 최대 낙차 + 글러브사이드
  change: { key: "change", name: "체인지업", kmh: 131, ax: -3.8, ay: -10.1,  col: "#34d399" },   // Statcast Δ +16/−46 · 종낙차가 횡의 ~3배(암사이드 살짝)
  fork:   { key: "fork",   name: "포크",     kmh: 134, ax: -2.0, ay: -11.0,  col: "#a78bfa" },   // Statcast Δ +8/−48 · 거의 직선 급낙하
  // 89차(v0.86): 최종 보스 구종 스위퍼 — Statcast k=0.64 기준 실제 물리. 일반 슬라이더(ax +7.6 · ay −12.1) 대비 가로 횡변화 약 2배(ax +15.0),
  //   종낙차는 살짝 덜 떨어지며(ay −10.0) 수평으로 미친 듯이 휩쓸고 지나간다(오타니/야마모토급 마구 · 구속 132km/h)
  sweeper: { key: "sweeper", name: "스위퍼",   kmh: 132, ax: 15.0, ay: -10.0,  col: "#22d3ee" }    // 최종 보스 결정구 · 시안 일렉트릭
};
const PITCH_ORDER = ["four", "two", "slider", "curve", "change", "fork", "sweeper"];
// ── 22차: 구종별 무브먼트 아이콘(구종 버튼) · 포수 사인(미트 리드) · 궤적 미리보기 ──
const PITCH_MOVE_ICON = { four: "↑", two: "↘", slider: "→", curve: "⤵", change: "↓", fork: "⇊", sweeper: "⤻" };
// 22차: 구종별 연출 색(미리보기 궤적·트레일과 동일 계열) — 포심 화이트-골드 · 투심 그린 · 슬라이더 시안 · 커브 블루 · 체인지업 에메랄드 · 포크 앰버 · 89차 스위퍼 시안 일렉트릭
const PITCH_FX_COL = { four: "#fff0b8", two: "#7dffb0", slider: "#3ee6ff", curve: "#5b8cff", change: "#4df2a8", fork: "#ffb040", sweeper: "#22d3ee" };
const SIGN_CELL_NAMES = ["왼쪽 높게", "가운데 높게", "오른쪽 높게", "왼쪽 중간", "가운데 중간", "오른쪽 중간", "왼쪽 낮게", "가운데 낮게", "오른쪽 낮게"];
const SIGN_CHASE_NAMES = ["왼쪽 낮게 유인구", "오른쪽 낮게 유인구", "오른쪽 높게 유인구", "왼쪽 높게 유인구", "가운데 낮은 유인구"];
function signPickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
// 82차(v0.79): 포수 '이유 있는 사인' — 투수의 실제 보유 구종(arsenal) 안에서 타자 기억(S.aiMind.hist)·카운트·주자·성향을 읽어 볼배합을 짠다.
//   · 같은 구종 반복 회피(sameRun ≥ 2 → 다른 구종/높이, 보유 구종 1개뿐이면 코스라도 반대로)
//   · 터널링 리드: 높은 빠른 공 뒤 → 낮은 변화구/떨어지는 유인구 · 낮은 변화구 뒤 → 높은 빠른 공
//   · 빠른 공 연속(prevFastRun ≥ 2) 뒤 → 오프스피드(체인지업·커브·포크) 또는 바깥 슬라이더
//   · 3볼(3-0·3-1·3-2) → 존 안 빠른 공 승부(볼넷 회피·유인구 금지) / 2스트라이크 → 승부 유인구 확률↑
//   · 득점권(RISP) → 낮은 코스·코너 위주(가운데 한복판 셀 4 회피) · 호전성 높은 타자(chase > 0.55) → 유인구 비중↑
//   · 판단 이유는 sg.reason 에만 내부 기록(테스트 훅 검증용) — 화면 문구·배지·토스트 0개(기존 사인 마크만 표시).
function makeCatcherSign() {
  const p = pitcherOf("home");
  const ar = (p && p.arsenal && p.arsenal.length) ? p.arsenal : ["four"];
  const fast = ar.filter((k) => k === "four" || k === "two");
  const off = ar.filter((k) => k !== "four" && k !== "two");
  const app = S.aiApproach || approachForBatter(currentBatter());
  const hasKey = (k) => ar.indexOf(k) >= 0;
  // 이 타자의 최근 투구 이력 — 포수는 투수·타자의 수싸움을 기억에서 읽는다(S.aiMind 없으면 카운트·성향만으로)
  const mind = (S.aiMind && S.aiMind.gen === S.gen) ? S.aiMind : null;
  const hist = (mind && mind.hist) ? mind.hist[aiMindBatterKey(currentBatter())] : null;
  const prev = (hist && hist.length) ? hist[hist.length - 1] : null;
  let sameRun = 0, prevFastRun = 0;
  if (prev) {
    for (let i = hist.length - 1; i >= 0; i--) { if (hist[i].key === prev.key) sameRun++; else break; }
    for (let i = hist.length - 1; i >= 0; i--) { if (hist[i].fast) prevFastRun++; else break; }
  }
  const balls = S.balls || 0, strikes = S.strikes || 0;
  const risp = !!(S.bases && (S.bases[1] || S.bases[2]));
  const chaseTend = app.chase > 0.55;
  const zW = ZONE.xR - ZONE.xL, zH = ZONE.yT - ZONE.yB;
  const lowOff = off.filter((k) => k === "fork" || k === "change" || k === "curve" || k === "sweeper");   // 89차: 낮게 떨어지는 변화구에 스위퍼 포함

  let key = null, height = "mid", wantChase = false, reason = "count";
  if (balls >= 3) {
    // 3-0·3-1·3-2 — 볼넷 회피: 스트라이크 존 안 빠른 공 우선(유인구 금지)
    reason = "avoid_walk";
    key = fast.length ? signPickOne(fast) : ar[0];
    height = "mid"; wantChase = false;
  } else if (prev && prev.fast && prev.h === "high") {
    // 터널링 리드 ①: 직전이 높은 빠른 공 → 낮은 변화구/떨어지는 유인구(fork·change·curve, 없으면 slider)
    reason = "tunnel_high_to_low";
    key = lowOff.length ? signPickOne(lowOff) : (hasKey("slider") ? "slider" : (off.length ? signPickOne(off) : (fast.length ? signPickOne(fast) : ar[0])));
    height = "low";
    wantChase = (strikes === 2) || chaseTend || Math.random() < 0.62;
  } else if (prev && prev.h === "low" && !prev.fast) {
    // 터널링 리드 ②: 직전이 낮은 변화구 → 높은 빠른 공(존 상단·높은 유인구)
    reason = "tunnel_low_to_high";
    key = fast.length ? signPickOne(fast) : (off.length ? signPickOne(off) : ar[0]);
    height = fast.length ? "high" : "low";
    wantChase = (strikes === 2) || chaseTend || Math.random() < 0.45;
  } else if (prevFastRun >= 2 && Math.random() < 0.78 && (lowOff.length || hasKey("slider") || off.length)) {
    // 빠른 공 연속 뒤 → 오프스피드(체인지업·커브·포크) 또는 바깥으로 빠지는 슬라이더로 타이밍 붕괴 유도
    reason = "fast_run_offspeed";
    key = lowOff.length ? signPickOne(lowOff) : (hasKey("slider") ? "slider" : signPickOne(off));
    height = "low";
    wantChase = (strikes === 2) || chaseTend || Math.random() < 0.55;
  } else if (strikes === 2) {
    // 0-2·1-2·2-2 — 승부 유인구(높은 직구·바깥 슬라이더·낮은 포크/체인지업/커브) 확률 높게
    reason = "chase_k2";
    wantChase = Math.random() < (0.58 + (chaseTend ? 0.16 : 0));
    if (wantChase) {
      const kinds = [];
      if (fast.length) kinds.push("fast");
      if (hasKey("slider")) kinds.push("slider");
      if (lowOff.length) kinds.push("low");
      const kd = kinds.length ? signPickOne(kinds) : "any";
      if (kd === "fast") { key = signPickOne(fast); height = "high"; }
      else if (kd === "slider") { key = "slider"; height = "low"; }
      else if (kd === "low") { key = signPickOne(lowOff); height = "low"; }
      else { key = off.length ? signPickOne(off) : (fast.length ? signPickOne(fast) : ar[0]); height = "low"; }
    } else {
      if (fast.length && (Math.random() < 0.42 || !off.length)) key = signPickOne(fast);
      else key = off.length ? signPickOne(off) : ar[0];
      height = (key === "four" || key === "two") ? (Math.random() < 0.40 ? "high" : "mid") : ((key === "fork" || key === "curve" || key === "sweeper") ? "low" : (Math.random() < 0.5 ? "low" : "mid"));
    }
  } else {
    // 평상시 카운트 승부 — 직구 비중 56%(변화구 없으면 직구) · 호전성 높은 타자는 유인구 비중↑
    if (fast.length && (Math.random() < 0.56 || !off.length)) key = signPickOne(fast);
    else key = off.length ? signPickOne(off) : ar[0];
    if (key === "four" || key === "two") height = Math.random() < 0.40 ? "high" : "mid";
    else height = (key === "fork" || key === "curve" || key === "sweeper") ? "low" : (Math.random() < 0.5 ? "low" : "mid");
    wantChase = Math.random() < (0.16 + (chaseTend ? 0.16 : 0));
  }

  // 같은 구종 반복 회피 — 같은 구종 2연속(sameRun ≥ 2) 뒤에는 다른 구종/높이 강제 우선(보유 구종이 1개뿐이면 코스라도 반대로)
  if (sameRun >= 2 && prev && key === prev.key) {
    const alts = ar.filter((k) => k !== prev.key);
    const altLow = alts.filter((k) => k === "fork" || k === "change" || k === "curve" || k === "slider" || k === "sweeper");
    const altFast = alts.filter((k) => k === "four" || k === "two");
    if (reason === "avoid_walk") {
      // 3볼은 빠른 공 승부 유지 — 다른 빠른 공이 있으면 바꾸고, 없으면 코스 반대로
      if (altFast.length) key = signPickOne(altFast);
      height = "mid";
    } else if (alts.length) {
      if (prev.h === "high" && altLow.length) key = signPickOne(altLow);
      else if (prev.h === "low" && altFast.length) key = signPickOne(altFast);
      else key = signPickOne(alts);
      height = (key === "four" || key === "two") ? "high" : "low";
      reason = "repeat_break";
    } else {
      height = (prev.h === "high") ? "low" : "high";
      reason = "repeat_break";
    }
  }
  // 빠른 공 유인구는 높은 쪽(존 상단 위)으로 — 유인구를 던질 때만 높이 보정
  if (wantChase && (key === "four" || key === "two")) height = "high";

  let chaseIdx = -1, cell = -1, x, y;
  if (wantChase) {
    // 유인구 코스 — 높은 빠른 공은 좌우 높은 유인구(2·3), 낮은 변화구·슬라이더는 낮은 유인구(0·1·4)
    if ((key === "four" || key === "two") && height === "high") chaseIdx = Math.random() < 0.5 ? 2 : 3;
    else if (key === "slider" || key === "sweeper") chaseIdx = Math.random() < 0.5 ? 0 : 1;   // 89차: 스위퍼도 바같쪽으로 휩쓸어 빠지는 유인구
    else chaseIdx = [0, 1, 4][Math.floor(Math.random() * 3)];
    if (sameRun >= 2 && prev && prev.inZ === false) {
      // 같은 구종 반복 — 직전 유인구와 반대 높이 쪽으로
      if (prev.h === "high" && (chaseIdx === 2 || chaseIdx === 3)) chaseIdx = Math.random() < 0.5 ? 0 : 1;
      else if (prev.h === "low" && (chaseIdx === 0 || chaseIdx === 1 || chaseIdx === 4)) chaseIdx = Math.random() < 0.5 ? 2 : 3;
    }
    if (chaseIdx <= 1) { x = (chaseIdx === 0 ? 1 : -1) * (ZONE.xR + 0.12); y = ZONE.yB - 0.10; }
    else if (chaseIdx === 2) { x = ZONE.xR + 0.09; y = ZONE.yT + 0.12; }
    else if (chaseIdx === 3) { x = ZONE.xL - 0.09; y = ZONE.yT + 0.12; }
    else { x = (Math.random() < 0.5 ? -1 : 1) * 0.10; y = ZONE.yB - 0.17; }
  } else {
    // 스트라이크 존 9분할 — 득점권은 낮은 코스·코너 위주(가운데 한복판 셀 4 회피)
    const cornerP = (strikes === 2 || chaseTend || risp) ? 0.78 : 0.50;
    const rows = risp ? [2, 2, 1] : (height === "high" ? [0, 0, 0, 1] : (height === "low" ? [2, 2, 2, 1] : [1, 1, 2, 0]));
    let row = rows[Math.floor(Math.random() * rows.length)];
    let col = Math.random() < cornerP ? (Math.random() < 0.5 ? 0 : 2) : (Math.random() < 0.5 ? 0 : (Math.random() < 0.5 ? 2 : 1));
    if (risp && row === 1 && col === 1) col = Math.random() < 0.5 ? 0 : 2;   // 득점권 — 가운데 한복판(셀 4) 회피
    if (risp && row === 0) row = Math.random() < 0.5 ? 2 : 1;
    cell = row * 3 + col;
    x = ZONE.xL + (col + 0.5) * zW / 3 + (Math.random() - 0.5) * 0.03;
    y = ZONE.yT - (row + 0.5) * zH / 3 + (Math.random() - 0.5) * 0.03;
    const cc = aiMindCourse(x, y);
    if (sameRun >= 2 && prev && prev.inZ !== false && cc.h === prev.h && cc.v === prev.v) {
      // 같은 코스 반복 — 반대 코너·반대 높이로 강제 이동
      const nc = (col === 0) ? 2 : 0;
      const nr = (row === 0) ? 2 : (row === 2 ? 0 : 2);
      cell = nr * 3 + nc;
      x = ZONE.xL + (nc + 0.5) * zW / 3 + (Math.random() - 0.5) * 0.03;
      y = ZONE.yT - (nr + 0.5) * zH / 3 + (Math.random() - 0.5) * 0.03;
    }
  }
  x = clamp(x, -0.60, 0.60); y = clamp(y, 0.12, 1.68);
  return { pitch: key, x: x, y: y, cell: cell, chase: chaseIdx >= 0, chaseIdx: chaseIdx,
    name: chaseIdx >= 0 ? SIGN_CHASE_NAMES[chaseIdx] : SIGN_CELL_NAMES[cell], reason: reason };
}
// 23차: 조준 중 실시간 포수 사인 일치 상태 — 결과 판정(releaseUserPitch)과 같은 기준:
//   코스 = 사인 지점 17cm 반경(dist<=1.0) · 구종 = 선택 구종이 사인 구종과 같을 때
function aimSignState() {
  const sg = S.catcherSign;
  if (!sg) return { has: false, pitchOk: false, courseNear: false, both: false, dist: 9 };
  const dist = Math.hypot((S.aim.x - sg.x) / 0.17, (S.aim.y - sg.y) / 0.17);
  const pitchOk = S.selectedPitch === sg.pitch;
  const courseNear = dist <= 1.0;
  return { has: true, pitchOk: pitchOk, courseNear: courseNear, both: pitchOk && courseNear, dist: Math.round(dist * 100) / 100 };
}
// 22차: 구종별 궤적(무브먼트) 미리보기 파라미터 — 실제 릴리스와 같은 물리식(가속도·구속·T)으로
//   시작점(릴리스) → 예상 도착점(S.aim) 곡선을 그린다. breakX/breakY = 비행 중간 지점의 직선 대비 휨(m).
// 29차: 미리보기 파라미터를 굿(GOOD) 릴리스와 정확히 같은 식으로 맞춘다 — 구속 반올림·체력 변화구 이중 보정까지 동일
//   (실제 릴리스: brk = gradeBreak(0.95) × (0.76 + 0.24·stam) × (0.75 + 0.25·stam) × careerStatMul("brk"))
function pitchPreviewParams(key) {
  const def = PITCH_BOOK[key] || PITCH_BOOK.four;
  const p = pitcherOf("home");
  const stam01 = clamp(S.staminaByTeam.home / 100, 0, 1);
  const brk = 0.95 * (0.76 + 0.24 * stam01) * (0.75 + 0.25 * stam01);
  const kmh = Math.max(1, Math.min(Math.round(pitchBaseKmh(p, key, def) * leaguePitchMul() * (0.91 + 0.09 * stam01) * careerStatMul("vel")), careerPitchKmhCap(def) || 1e9));   // 67차: 고교 hs.pitch 0.91 → 신인 vel 56(×0.98) 포심 135km/h · 커리어 유저 투수는 리그별 상한(포심 hs 152 · kbo 160 · mlb 165)
  const mps = Math.max(20, kmh / 3.6);
  // 29차: 실제 릴리스는 마운드(18.44m)에서 0.76m 앞(실측 pitcherReleasePoint z = 17.68) → 미리보기 시작점 z0 도 같게 맞춰
  //   비행 시간 T 를 실제 공과 동일하게 쓰면 미리보기 break(cm)가 실제 꺾임과 정확히 일치한다(예: 커브 -49.8cm).
  // 33차: 내 커리어 투수의 시그니처 투구폼(잠수함 등)이면 실제 그 폼의 릴리스 포인트에서 미리보기를 시작한다(기본 폼은 기존 상수 그대로).
  let x0 = PITCH_PREVIEW.x0, y0 = PITCH_PREVIEW.y0, z0 = PITCH_PREVIEW.z0;
  if (typeof sigPitcherFormFor === "function") {
    try { const hf = sigPitcherFormFor(p.name); if (hf && hf.active) { const rp = pitcherReleasePoint(hf); x0 = rp.x; y0 = rp.y; z0 = rp.z; } } catch (e) {}   // 34차: 홈 투수 폼을 바로 넘긴다(순수 계산 — 리그 자세 무변경)
  }
  const T = (z0 - PLATE_Z) / mps;
  const bk = careerStatMul("brk") * ((typeof careerArchBrkMul === "function") ? careerArchBrkMul(key) : 1) * ((typeof careerSkillBrkMul === "function") ? careerSkillBrkMul(key) : 1);   // 83차: breaker 「날카로운 각도」 변화구 무브먼트 +3% · 85차: p_brk_gold 「마구의 각도」 ×1.04 — 실제 릴리스와 같은 식 유지 → 87차: ×1.10
  const ax = def.ax * brk * bk, ay = def.ay * brk * bk;
  const breakX = 0.125 * ax * T * T, breakY = 0.125 * ay * T * T;
  return { def: def, key: def.key, kmh: kmh, T: T, ax: ax, ay: ay, breakX: breakX, breakY: breakY, x0: x0, y0: y0, z0: z0 };
}
const PITCH_PREVIEW = { x0: -0.13, y0: 1.99, z0: 17.68 };   // 29차: 실측 릴리스 지점(pitcherReleasePoint() ≈ -0.13, 1.99, 17.68)과 일치 — 미리보기 점선이 실제 공 궤도 위에 그려진다
function pitchPreviewPoint(pr, aimX, aimY, s, out) {
  const pv = (pr && typeof pr === "object") ? pr : pitchPreviewParams(pr);
  const T = pv.T, ax = pv.ax, ay = pv.ay;
  const X0 = (pv.x0 != null) ? pv.x0 : PITCH_PREVIEW.x0, Y0 = (pv.y0 != null) ? pv.y0 : PITCH_PREVIEW.y0, Z0 = (pv.z0 != null) ? pv.z0 : PITCH_PREVIEW.z0;
  const o = out || { x: 0, y: 0, z: 0 };
  o.x = lerp(X0, aimX, s) - 0.5 * ax * T * T * s * (1 - s);
  o.y = lerp(Y0, aimY, s) - 0.5 * ay * T * T * s * (1 - s);
  o.z = lerp(Z0, PLATE_Z, s);
  return o;
}
// Pitching delivery timing: the windup drives the pose 0 → PITCH_RELEASE_A (the ball leaves the hand there);
// the follow-through keeps running after release (PITCH_FOLLOW_DUR) up to PITCH_END_A (balance, then reset).
const PITCH_RELEASE_A = 0.80, PITCH_END_A = 1.32, PITCH_FOLLOW_DUR = 0.62;
// follow-through 끝(1.32) 뒤에는 루버로 되돌아와 셋업 자세로 다리를 모으는 복귀 동작이 이어진다.
// PITCH_RECOVER_DUR 동안 진행되고 PITCH_RECOVER_END(posePitcher(0)과 동일 자세)에서 끝난다.
const PITCH_RECOVER_DUR = 0.60, PITCH_RECOVER_END = 2.20;
const PITCH_CLOCK_END = PITCH_FOLLOW_DUR + PITCH_RECOVER_DUR;
function pitchAnimFor(followT) {
  if (followT <= PITCH_FOLLOW_DUR) return PITCH_RELEASE_A + clamp(followT / PITCH_FOLLOW_DUR, 0, 1) * (PITCH_END_A - PITCH_RELEASE_A);
  return PITCH_END_A + clamp((followT - PITCH_FOLLOW_DUR) / PITCH_RECOVER_DUR, 0, 1) * (PITCH_RECOVER_END - PITCH_END_A);
}
const MITT_Z = -0.86;       // ball position when it snaps into the catcher's mitt pocket (catcher rig stands at z = -1.4)
const CATCHER_Z = -1.4;

// Fielders (7): 1B, 2B, SS, 3B, LF, CF, RF
const FIELDER_HOMES = [
  { pos: "1B", hx: 16.0, hz: 21.0, speed: 8.8 },
  { pos: "2B", hx: 8.2,  hz: 33.6, speed: 9.2 },
  { pos: "SS", hx: -8.2, hz: 33.6, speed: 9.4 },
  { pos: "3B", hx: -16.0, hz: 21.0, speed: 8.8 },
  { pos: "LF", hx: -36,  hz: 72,   speed: 8.6 },
  { pos: "CF", hx: 0,    hz: 80,   speed: 9.0 },
  { pos: "RF", hx: 36,   hz: 72,   speed: 8.6 }
];
// Predict where the ball will be in the air: outfielders only chase deep once the predicted
// landing spot is beyond the infield (old rule: pz > 46). Kept for the deep-play filter.

// ─────────────────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────────────────
function makeBall() {
  return { x: 0, y: 2, z: MOUND_Z, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, bounces: 0, trail: [], visible: false,
    backSpin: 0, sideSpin: 0, wx: 0, wy: 0, wz: 0, qSpin: false };   // 타구 회전: 백스핀(+)/탑스핀(−)·사이드스핀(rad/s), 시각 회전 ω(rad/s), qSpin=타구 스핀 회전 사용
}
const S = {
  gen: 0,
  mode: "bat",              // 'bat' (user bats) | 'pitch' (user pitches)
  phase: "pre",             // 'pre' | 'aim' | 'gauge' | 'windup' | 'pitch' | 'play' | 'dead' | 'break' | 'over'
  inning: 1,
  half: "bottom",           // 'top' (away bats) | 'bottom' (home bats)
  outs: 0, balls: 0, strikes: 0,
  bases: [false, false, false],
  runs: { home: 0, away: 0 },
  hits: { home: 0, away: 0 },
  lineScore: { home: [], away: [] },
  runsThisInning: { home: 0, away: 0 },
  orderIdx: { home: 0, away: 0 },
  pitcherIdx: { home: 0, away: 0 },
  pitcherSubs: { home: 0, away: 0 },          // 54차: 팀별 불펜 교체 횟수(경기당 PITCHER_SUB_MAX)
  pitcherUsed: { home: {}, away: {} },       // 54차: 이미 등판한 투수 index(중복 등판 방지)
  bullpenExtra: { home: [], away: [] },      // 54차: 로스터 인원이 부족할 때 추가 생성한 구원투수(로스터 원본 불변)
  pitcherChangeLog: [],                      // 54차: 투수 교체 기록 { side, inning, half, out, in, stamAt, reason }
  pitchCount: { home: 0, away: 0 },
  staminaByTeam: { home: 100, away: 100 },
  points: 0,
  t: 0,
  timers: [],
  guess: -1,
  swingType: "contact",
  selectedPitch: "four",
  aim: { x: 0, y: 0.90 },
  gaugeT: 0, gaugeDur: 0.8, gaugeGrade: null, gaugeWf: 1,
  preTimer: 0, windupT: 0, windupDur: 0.5, pitchFollow: 0,
  mitt: null,
  pitchInfo: null, pendingContact: null, userSwung: false, swingResult: null, whiffPending: false, swingAim: null,
  aiPlan: null, aiExecuted: false, aiApproach: null,
  aiMind: null,             // 80차(v0.77): 속으로 생각하는 AI 타자 상태 { gen, hist:{ 타자키: 최근 12구 }, atBat:{ key, n }, last }
  ball: makeBall(),
  comm: [],                 // KBO 캐스터 문자 중계 최근 기록 (최신이 뒤)
  play: null,
  toss: null,               // strikeout catcher→pitcher return toss (pitch mode): { t, wind, relK, fly, released, flyT, done, p0, p1 }
  runners: [],
  fielders: FIELDER_HOMES.map((f) => ({ pos: f.pos, hx: f.hx, hz: f.hz, x: f.hx, z: f.hz, tx: f.hx, tz: f.hz, speed: f.speed, yaw: Math.atan2(-f.hx, -f.hz), diveT: 0, diveDur: 0.62, diveYaw: 0, diveVx: 0, diveVz: 0 })),
  pitcher: { x: 0, z: MOUND_Z, tx: 0, tz: MOUND_Z, speed: 9.4, yaw: Math.PI, diveT: 0, diveDur: 0.62, diveYaw: 0, diveVx: 0, diveVz: 0 },
  batSwing: 0, pitchAnim: 0, throwAnim: 0, batterLeftBox: false, swingToContact: 0, swingRate: 0,
  zoneMark: null,
  pitchMarks: [],           // 20차→21차: ABS 투구 통과 지점 원 마커(스트라이크=노랑 · 볼=초록) — 타석 내내/다음 투구 대기까지 유지
  pitchMarksPrev: [],       // 21차: 직전 타석 자국 잔상 — 새 타자 등장~첫 투구 통과 전까지 유지
  catcherSign: null,        // 22차: 포수 사인(추천 구종 + 목표 코스) { pitch, x, y, cell, chase, name }
  pitchFx: null,            // 22차: 릴리스 순간 플래시/실투(HANGER) 경고 { t0, dur, grade, hanger, x, y, key }
  kFx: null,                // 22차: 삼진 팝 배지(K/ꓘ) { t0, dur, whiff, kind }
  pitchResult: null,        // 22차: 투구 직후 결과 배지 상태 { html, tone, t, until }
  timeScale: 1,             // 20차: 정밀 송구 슬로우 모션 게임 타임스케일(평시 1)
  animLagMs: 0,             // 51차: 슬로우 모션 동안 쌓인 벽시계 지연(ms) — 애니메이션 시각 = now − animLagMs (팔·다리 속도 동기화)
  animNow: 0,               // 51차: 스케일된 애니메이션 시각(ms) — syncEngine 이 매 프레임 갱신(자세 함수 now 로 전달)
  preciseThrow: true,       // 20차: 더쇼 스타일 정밀 송구 ON/OFF(localStorage baseball3d_v26_precise_throw)
  rttsAim: null,            // 20차: 정밀 송구 조준 상태 { base, t, dur, ax, ay, ... }
  aimCamK: 0,               // 21차: 정밀 송구 조준 중 카메라 미세 FOV 줌(0→1, 실시간)
  preciseFx: null,          // 21차: 조준 확정 플래시·링 수축 펄스·피드백 배지 { t, dur, grade, cx, cy, R, base, hit }
  preciseImpact: null,      // 21차: 베이스 포구/악송구 임팩트 피드백 { t, dur, grade, x, y, z, base, out }
  shake: 0, hitStop: 0,
  gameOver: false,
  hlPitch: null,   // 75차: 커리어 투수 하이라이트 상태(선발/계투/마무리) — 야수·바로 한 판은 null
  paused: false,
  rttsPos: "SS", rttsJoy: { x: 0, y: 0 }, rttsKeys: {}, rttsStats: { chances: 0, errors: 0, dp: 0, po: 0, a: 0, great: 0, stealsCaught: 0, ofAssist: 0 },
  rttsPending: 0, rttsPendingUntil: 0, rttsDiveCd: 0,
  rttsCat: { x: 0, z: CATCHER_Z, tx: 0, tz: CATCHER_Z, speed: 8.4, yaw: 0, drawYaw: 0, vx: 0, vz: 0, diveT: 0, diveDur: 0.66, diveYaw: 0, diveVx: 0, diveVz: 0, throwFollowT: 0, runPh: 0, _gloveW: null, _handW: null }
};
let bannerTimerHandle = null;
let calloutTimerHandle = null;

function battingTeam() { return S.half === "bottom" ? "home" : "away"; }
function fieldingTeam() { return S.half === "bottom" ? "away" : "home"; }
// 54차: 팀 투수 목록 = 로스터(TEAMS[side].pitchers) + 추가 생성 불펜(S.bullpenExtra[side]) — 로스터 원본은 건드리지 않는다
function teamPitcherCount(teamKey) {
  const t = TEAMS[teamKey];
  const base = (t && t.pitchers) ? t.pitchers.length : 0;
  const ex = (S.bullpenExtra && S.bullpenExtra[teamKey]) ? S.bullpenExtra[teamKey].length : 0;
  return base + ex;
}
function teamPitcherAt(teamKey, i) {
  const t = TEAMS[teamKey];
  const base = (t && t.pitchers) || [];
  if (i < base.length) return base[i];
  const ex = (S.bullpenExtra && S.bullpenExtra[teamKey]) || [];
  return ex[i - base.length] || null;
}
function pitcherOf(teamKey) {
  const n = teamPitcherCount(teamKey);
  if (!n) return null;
  return teamPitcherAt(teamKey, clamp(S.pitcherIdx[teamKey], 0, n - 1));
}
function currentBatter() {
  const bt = battingTeam();
  return TEAMS[bt].lineup[S.orderIdx[bt] % 9];
}

// Timers driven by game clock (deterministic, testable, no stale setTimeout)
function after(delay, fn) { S.timers.push({ at: S.t + Math.max(0, delay), fn: fn }); }
function runTimers() {
  if (!S.timers.length) return;
  let due = null;
  for (let i = S.timers.length - 1; i >= 0; i--) {
    if (S.timers[i].at <= S.t) { (due || (due = [])).push(S.timers[i]); S.timers.splice(i, 1); }
  }
  if (!due) return;
  due.sort((a, b) => a.at - b.at);
  for (let i = 0; i < due.length; i++) {
    try { due[i].fn(); } catch (e) { /* keep the game alive even if one callback fails */ if (typeof console !== "undefined") console.error(e); }
  }
}


// ─────────────────────────────────────────────────────────────
// Field setup helpers
// ─────────────────────────────────────────────────────────────
function resetFielders() {
  for (let i = 0; i < S.fielders.length; i++) {
    const f = S.fielders[i];
    f.x = f.hx; f.z = f.hz; f.tx = f.hx; f.tz = f.hz; f.yaw = Math.atan2(-f.hx, -f.hz);
    f.drawYaw = null; f.postGazeT = 0; f.postGazeSrc = null; f.runPh = 0; f.vx = 0; f.vz = 0; f.seatedThrow = false; f._diveRecover = 0; f._coverFrom = null; f._coverT = 0; f._chase = false;
    f._waitCatch = false; f._wcSnap = null; f._wcT = null; f._rttsGetUp = 0; f._rttsGetUpDur = 0; f._rttsGetDp0 = null; f._foulChase = false; f._foulWatch = false;
  }
}
function resetPitcher() {
  S.pitcher.x = 0; S.pitcher.z = MOUND_Z; S.pitcher.tx = 0; S.pitcher.tz = MOUND_Z; S.pitcher.yaw = Math.PI;
}
function syncRunnersFromBases() {
  const off = battingTeam();
  S.runners = [];
  for (let b = 1; b <= 3; b++) {
    if (!S.bases[b - 1]) continue;
    const p = BASE_POS[b];
    S.runners.push({ team: off, isBatter: false, cur: b, orig: b, dest: b, state: "hold", x: p.x, z: p.z, speed: 10.3 * leagueRunMul(), delay: 0, outT: 0, scoreT: 0 });
  }
}
// 파울 지역 관중석(1·3루 쪽 윙 스탠드 · 홈 쪽 백스톱 보울)의 윗면 높이 — 관중석 밖이면 -1.
// buildStadium의 인필 2단 그랜드스탠드 기하(광주-기아 챔피언스 필드: 하부 16° · 상부 32°)와 같은 수치.
//  · 윙: 벽에서 바깥 b 0~12m y1.44→4.88 / 통로 12~13.3m y4.88 / 상부 13.3~24.3m y6.25→13.12 / 뒤벽 24.3~25.1m y14.6
//  · 홈 보울: r16.3~28.3m y1.44→4.88 / 통로 28.3~29.6m y4.88 / 상부 29.6~40.6m y6.25→13.12 / 뒤벽 r40.6~41.4m y14.6
function foulStandsSurf(x, z) {
  const ax = Math.abs(x), inv = Math.SQRT1_2;
  const T16 = 0.28675, T32 = 0.62487;   // tan16° · tan32° (실제 챔피언스 필드 하부·상부 스탠드 경사)
  const v = (ax - z) * inv;   // 45° 파울 라인 바깥쪽 수직 거리(m)
  const u = (ax + z) * inv;   // 홈에서 파울 라인을 따라 나간 거리(m)
  if (z > 0) {
    const aW = u - 7.90;                       // 윙 스탠드 시작(홈 보울 앞 끝 r16.3·106°)부터의 거리
    if (aW >= 0 && aW <= 85.0) {
      const vW = 14.256 - 0.01414 * aW;        // 이 지점 스탠드 안쪽 끝(벽)의 수직 거리 — 코너(r93.8)까지 14.26→13.05m
      const b = v - vW;                        // 스탠드 안쪽 벽에서 바깥쪽으로 나간 거리
      if (b >= 0 && b <= 12.0) return 1.44 + b * T16;
      if (b > 12.0 && b <= 13.3) return 4.88;
      if (b > 13.3 && b <= 24.3) return 6.25 + (b - 13.3) * T32;
      if (b > 24.3 && b <= 25.1) return 14.6;
    }
  }
  const r = Math.hypot(x, z);
  if (z <= 0 && r >= 16.3) {
    if (r <= 28.3) return 1.44 + (r - 16.3) * T16;
    if (r <= 29.6) return 4.88;
    if (r <= 40.6) return 6.25 + (r - 29.6) * T32;
    return 14.6;
  }
  return -1;
}
function clampToStadium(o) {
  const FL = FENCE_DIST * Math.SQRT1_2;
  if (o.z < -10.5) o.z = -10.5;
  const t = clamp((o.z + 12) / (FL + 12), 0, 1);
  const maxSide = 15.8 + t * (FL - 17.0);
  if (o.x > maxSide) o.x = maxSide;
  else if (o.x < -maxSide) o.x = -maxSide;
  const d = Math.hypot(o.x, o.z);
  if (o.z <= 0 && d > 13.6) {
    const s = 13.6 / d; o.x *= s; o.z *= s;
  } else if (o.z > 0 && d > FENCE_DIST - 1.1) {
    const s = (FENCE_DIST - 1.1) / d; o.x *= s; o.z *= s;
  }
}
// 45차: 파울 타구를 쫓는 수비수 전용 경계 — 관중석 안쪽 벽(불스탠드 윙 벽·백스톡 벽) 바로 앞까지 추격할 수 있게 넓힌다.
//   (clampToStadium 의 옆 경계 15.8+t*(FL-17) 은 외야 쪽 파울 지역에서 실제 윙 스탠드 벽보다 8~10m 안쪽이라, 파울 타구가 경계까지 굴러가도 중간에 멈춰 섰다)
//   · foulStandsSurf 와 같은 기하: 윙 벽은 파울 라인 바깥 vW = 14.256 - 0.01414·aW (aW = u-7.9, u=(|x|+z)/√2) → 그보다 0.5m 안쪽까지
//   · 홈 뒤(z<=0)는 백스톡 벽(r15.6) 0.4m 앞인 r15.2 까지 · 담장은 FENCE_DIST-1.1 그대로 · 홈 근처(aW<0)는 기존 clampToStadium 그대로
function clampToFoulChase(o) {
  if (o.z < -10.5) o.z = -10.5;
  if (o.z <= 0) {
    const d0 = Math.hypot(o.x, o.z);
    if (d0 > 15.2) { const s = 15.2 / d0; o.x *= s; o.z *= s; }
    return;
  }
  const inv = Math.SQRT1_2, FL = FENCE_DIST * inv;
  const ax0 = Math.abs(o.x);
  const u0 = (ax0 + o.z) * inv;
  let maxSide;
  if (u0 < 7.9) {
    const t = clamp((o.z + 12) / (FL + 12), 0, 1);
    maxSide = 15.8 + t * (FL - 17.0);
  } else {
    let xw = ax0;
    for (let k = 0; k < 4; k++) {
      const u = (xw + o.z) * inv;
      const aW = clamp(u - 7.9, 0, 85.0);
      const vW = 14.256 - 0.01414 * aW;
      xw = o.z + Math.SQRT2 * (vW - 0.5);
    }
    maxSide = Math.max(xw, 0);
  }
  if (o.x > maxSide) o.x = maxSide;
  else if (o.x < -maxSide) o.x = -maxSide;
  const d = Math.hypot(o.x, o.z);
  if (d > FENCE_DIST - 1.1) { const s = (FENCE_DIST - 1.1) / d; o.x *= s; o.z *= s; }
}
function moveFielders(dt) {
  const reacting = S.play && S.play.kind === "hit" && S.play.t < (S.play.reaction || 0);
  for (let i = 0; i < S.fielders.length; i++) {
    const f = S.fielders[i];
    if (f.diveT > 0) {
      const prev = 1 - f.diveT / (f.diveDur || 0.62);
      f.diveT = Math.max(0, f.diveT - dt);
      const cur = 1 - f.diveT / (f.diveDur || 0.62);
      const slideFrac = (S.play && S.play.divingStop && S.play.holder === i) ? 1.0 : 0.62;
      if (cur < slideFrac) {
        const damp = Math.max(0.15, 1 - prev * 1.4);
        f.x += f.diveVx * damp * dt;
        f.z += f.diveVz * damp * dt;
      }
      clampToStadium(f);
      continue;
    }
    if (S.mode === "rtts" && i === rttsMyIdx() && (f._rttsGetUp || 0) > 0) {
      // 다이빙 후 기상 중: 조이스틱 이동은 잠그되, 다이빙 도중 포구해 아직 잔디를 미끄러지는 구간(dp<0.62)은
      // 다이빙 관성으로 계속 미끄러진다 — 포즈는 슬라이드인데 루트만 얼음처럼 멈춰 서지 않게. (13차)
      const dpG = rttsGetupDp(f);
      // 39차: 정밀 송구 조준 중에는 기상 애니메이션만 유지하고 위치 이동은 완전 잠금(슬라이딩 관성도 0)
      if (!S.rttsAim && dpG < 0.62 && f.diveVx != null && f.diveVz != null) {
        const damp = Math.max(0.15, 1 - dpG * 1.4);
        f.x += f.diveVx * damp * dt; f.z += f.diveVz * damp * dt;
        clampToStadium(f);
      }
      f.vx = 0; f.vz = 0;
      continue;
    }
    if (reacting || (S.play && S.play.kind === "hit" && S.play.stage === "windup" && S.play.holder === i)) {
      f.vx = (f.vx || 0) * Math.exp(-dt * 12);
      f.vz = (f.vz || 0) * Math.exp(-dt * 12);
      continue;
    }
    const dx = f.tx - f.x, dz = f.tz - f.z; const d = Math.hypot(dx, dz);
    // cover men (forcing a runner at a base) sprint the full way and brake only on the bag
    const coverRun = !!f._coverSprint;
    const chaseRun = !!f._chase && !coverRun;
    const _spdMul = (S.mode === "rtts" && i === rttsMyIdx()) ? careerStatMul("spd") * ((typeof careerSkillRunSpdMul === "function") ? careerSkillRunSpdMul() : 1) : leagueFieldMul();   // 5차: 커리어 주력 · 15차: 리그별 수비 스피드(고교 0.86 · MLB 1.10 · 바로 한 판 1.00) · 89차: d_spd_burst·d_spd_slide·d_spd_gold 이동 속도(커리어+노드 시에만)
    const maxSpd = (S.phase === "play" || f._foulChase) ? f.speed * (coverRun ? 1.26 : 1) * _spdMul : Math.min(f.speed, 3.2) * _spdMul;
    // smooth acceleration ramp + braking curve as fielder approaches target
    // (chasing a ground ball: sprint right to the ball — the old 2.2m easy-settle brake made him stop ~2m short
    //  and reach for a dive instead of fielding it cleanly in a low ready stance)
    // 18차(사용자 "예측하는데 근처에 가서는 천천히" — AI 수비수 대상): 공중(air) 뜽공을 자동 추격하는 AI 수비수는
    //   낙구 예측점 반경 2.4m 안쪽부터 부드럽게 감속 — d=2.4m → 100% · d=0.35m → 30% · d<0.25m → 정지 후 공 밑에서 대기.
    //   (유저 조이스틱 조작(_rttsMove)은 이 분기를 타지 않음 — 기존 풀 반응성 / 17차 달리기 자세 안전망도 그대로)
    let arrive;
    if (chaseRun && S.play && S.play.kind === "hit" && S.play.stage === "air") {
      arrive = d < 0.25 ? 0 : clamp(0.30 + 0.70 * smooth(0.35, 2.4, d), 0.30, 1);
    } else {
      arrive = clamp(d / (coverRun ? 0.30 : (chaseRun ? 0.45 : 2.2)), 0, 1);
    }
    const tgtVx = d > 0.08 ? (dx / d) * maxSpd * arrive : 0;
    const tgtVz = d > 0.08 ? (dz / d) * maxSpd * arrive : 0;
    const accel = d > 0.08 ? (coverRun ? 10.0 : (chaseRun ? ((S.play && S.play.kind === "hit" && S.play.stage === "air") ? 11.5 : 8.0) : 6.2)) : 9.0;
    const k = 1 - Math.exp(-dt * accel);
    f.vx = (f.vx || 0) + (tgtVx - (f.vx || 0)) * k;
    f.vz = (f.vz || 0) + (tgtVz - (f.vz || 0)) * k;
    const curSpd = Math.hypot(f.vx, f.vz);
    if (d <= 0.12 && curSpd < 0.25) { f.vx = 0; f.vz = 0; }
    else {
      f.x += f.vx * dt; f.z += f.vz * dt;
      // prevent overshooting past target if almost there
      const ndx = f.tx - f.x, ndz = f.tz - f.z;
      if (dx * ndx + dz * ndz < 0 && d < 0.6) { f.x = f.tx; f.z = f.tz; f.vx = 0; f.vz = 0; }
    }
    if (f._foulChase) clampToFoulChase(f); else clampToStadium(f);
  }
}
function getDefender(idx) { return idx === 7 ? S.pitcher : (idx === -2 ? S.rttsCat : S.fielders[idx]); }
function movePitcher(dt) {
  const p = S.pitcher;
  if (p.diveT > 0) {
    const prev = 1 - p.diveT / (p.diveDur || 0.62);
    p.diveT = Math.max(0, p.diveT - dt);
    if (prev < 0.62) {
      const damp = Math.max(0.15, 1 - prev * 1.4);
      p.x += p.diveVx * damp * dt;
      p.z += p.diveVz * damp * dt;
    }
    clampToStadium(p);
    return;
  }
  if ((S.play && S.play.kind === "hit" && S.play.t < (S.play.reaction || 0)) ||
      (S.play && S.play.kind === "hit" && S.play.stage === "windup" && S.play.holder === 7)) {
    p.vx = (p.vx || 0) * Math.exp(-dt * 12);
    p.vz = (p.vz || 0) * Math.exp(-dt * 12);
    return;
  }
  const dx = p.tx - p.x, dz = p.tz - p.z; const d = Math.hypot(dx, dz);
  const maxSpd = ((S.phase === "play") ? p.speed : Math.min(p.speed, 2.8)) * leagueFieldMul();   // 15차: 리그별 수비 스피드
  const arrive = clamp(d / 2.0, 0, 1);
  const tgtVx = d > 0.10 ? (dx / d) * maxSpd * arrive : 0;
  const tgtVz = d > 0.10 ? (dz / d) * maxSpd * arrive : 0;
  const accel = d > 0.10 ? 6.0 : 8.5;
  const k = 1 - Math.exp(-dt * accel);
  p.vx = (p.vx || 0) + (tgtVx - (p.vx || 0)) * k;
  p.vz = (p.vz || 0) + (tgtVz - (p.vz || 0)) * k;
  if (d <= 0.15 && Math.hypot(p.vx, p.vz) < 0.25) { p.vx = 0; p.vz = 0; }
  else { p.x += p.vx * dt; p.z += p.vz * dt; }
  clampToStadium(p);
}
function updateFieldersIdle(dt) {
  const pl = S.play;
  // 45차: 파울 데드볼 구간 — 쫓던 수비수는 파울 타구가 아직 굴러가고 있으면 그 공이 멈출 지점까지,
  //   공이 멈춘 뒤에도 그 공 앞 경계까지 마저 달려간다. 0.35m 안에 닿으면 그 자리에 서서 공을 지켜본다 (판정·주자 규칙은 그대로)
  const hold = (pl && pl.kind === "hit" && pl.foul && !pl.caught && pl.foulChaserIdx != null) ? pl.foulChaserIdx : -1;
  let fRoll = null;
  if (hold >= 0 && pl.stage === "ground" && S.ball.visible) {
    const live = !pl.foulStands && Math.hypot(S.ball.vx || 0, S.ball.vz || 0) > 0.6;
    fRoll = live ? foulRollRestPoint(1.5) : { x: S.ball.x, z: S.ball.z };
    clampToFoulChase(fRoll);
    const hf = S.fielders[hold];
    if (hf && Math.hypot(hf.x - fRoll.x, hf.z - fRoll.z) < 0.35) fRoll = null;
  }
  for (let i = 0; i < S.fielders.length; i++) {
    const f = S.fielders[i];
    if (i === hold && fRoll) { f.tx = fRoll.x; f.tz = fRoll.z; f._foulWatch = false; f._chase = true; f._foulChase = true; }
    else if (i === hold) { f.tx = f.x; f.tz = f.z; f._foulWatch = true; f._chase = false; f._foulChase = true; }
    else { f.tx = f.hx; f.tz = f.hz; f._chase = false; f._foulWatch = false; f._foulChase = false; }
  }
  S.pitcher.tx = 0; S.pitcher.tz = MOUND_Z;
  if (S.mode === "rtts") { rttsIdleAim(); }
  moveFielders(dt); movePitcher(dt);
  if (S.mode === "rtts") rttsStepCatcher(dt);
}

// ─────────────────────────────────────────────────────────────
// Mode / half-inning flow
// ─────────────────────────────────────────────────────────────
function bestKey(m) { return "baseball3d_v26_best_" + m; }
function getBest(m) { try { return parseInt(localStorage.getItem(bestKey(m)) || "0", 10) || 0; } catch (e) { return 0; } }
function saveBest(m, v) {
  const c = getBest(m);
  if (v > c) { try { localStorage.setItem(bestKey(m), String(v)); } catch (e) {} return v; }
  return c;
}

function updateDockVisibility() {
  placeCommWrap();
  if (ui.dockBat) ui.dockBat.classList.toggle("hidden", S.mode !== "bat");
  if (ui.dockPitch) ui.dockPitch.classList.toggle("hidden", !pitchDockVisible());
  updateRttsHUD();
}

function startMode(m) {
  S.gen++;
  S.timers = [];
  if (S.careerOn && S.career) { m = "rtts"; RTTS_POS = S.career.pos; }   // 4차: 커리어 경기는 내 포지션 RTTS 고정
  S.mode = (m === "pitch") ? "pitch" : (m === "rtts" ? "rtts" : "bat");
  S.inning = 1;
  S.half = S.mode === "bat" ? "bottom" : "top";
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.toggle("rtts-mode", S.mode === "rtts");
  S.rttsPos = RTTS_POS;
  S.rttsPending = 0; S.rttsPendingUntil = 0; S.rttsDiveCd = 0; S.rttsStats = { chances: 0, errors: 0, dp: 0, po: 0, a: 0, great: 0, stealsCaught: 0, ofAssist: 0 };
  S.rttsKeys = {}; S.rttsJoy.x = 0; S.rttsJoy.y = 0;
  rttsCamDragReset();   // 13차: 새 게임/모드 전환 시 수동 카메라 오프셋 초기화
  rttsResetCat();
  rttsHudPrev = { skip: null, pend: -1, dp: null, cool: null, toast: "", stealPulse: 0, ap: 0 };
  S.rttsChance = null; S.rttsChanceUsed = null; S.rttsSteal = null; S.rttsWasDiving = false;
  // 7차: 커리어 야수 경기 = 하이라이트 경기 상태 초기화 (바로 한 판·커리어 투수는 null)
  S.hl = (S.careerOn && S.career && S.career.pos !== "P") ? hlNewState() : null;
  // 75차: 커리어 투수 경기 = 투수 하이라이트 상태(보직별 핵심 타자만 직접 투구) · 야수/바로 한 판은 null
  S.hlPitch = (S.careerOn && S.career && S.career.pos === "P" && typeof hlpNewState === "function") ? hlpNewState() : null;
  hlCoverHide(true);   // 8차 후속: 새 경기/타이틀 복귀 시 스킵 오버레이 상태 초기화
  if (ui.rttsSim && ui.rttsSim.classList) ui.rttsSim.classList.remove("show");
  rttsShowCard(false);
  S.outs = 0; S.balls = 0; S.strikes = 0;
  S.bases = [false, false, false];
  S.runs = { home: 0, away: 0 };
  S.hits = { home: 0, away: 0 };
  S.lineScore = { home: [], away: [] };
  S.runsThisInning = { home: 0, away: 0 };
  S.orderIdx = { home: 0, away: 0 };
  S.pitcherIdx = { home: 0, away: 0 };
  S.pitcherSubs = { home: 0, away: 0 };
  S.pitcherUsed = { home: {}, away: {} };
  S.bullpenExtra = { home: [], away: [] };
  S.pitcherChangeLog = [];
  S.pitchCount = { home: 0, away: 0 };
  S.staminaByTeam = { home: 100, away: 100 };
  S.points = 0;
  S.play = null; S.toss = null; S.runners = [];
  S.walkup = null; S.prevBatterInfo = null; S.lastPlayOut = false;   // 31차: 타석 등장·퇴장 연출 상태 초기화
  if (typeof walkupBarHide === "function") walkupBarHide();
  if (typeof replayReset === "function") replayReset();   // 31차: REPLAY 버퍼 초기화
  S.events = [];
  commReset();
  S.ball = makeBall();
  S.pitchInfo = null; S.pendingContact = null; S.userSwung = false; S.swingResult = null; S.whiffPending = false; S.swingAim = null;
  S.aiPlan = null; S.aiExecuted = false;
  S.mitt = null; S.pitchFollow = 0;
  S.guess = -1; S.aim = { x: 0, y: 0.90 };
  S.gaugeT = 0; S.gaugeGrade = null; S.gaugeWf = 1;
  S.aiApproach = null;
  S.aiMind = null;          // 80차(v0.77): 새 경기 — AI 타자 기억(hist)·노림수·타석 기억 통째로 리셋
  S.fatigueShown = false;
  S.zoneMark = null; S.pitchMarks = []; S.pitchMarksPrev = []; S.rttsAim = null; S.aimCamK = 0; S.preciseFx = null; S.preciseImpact = null; S.timeScale = 1; S.animLagMs = 0; S.animNow = 0; S.shake = 0; S.hitStop = 0; hitStop = 0;
  S.catcherSign = null; S.pitchFx = null; S.kFx = null; S.pitchResult = null; S.pitchResultPending = null;
  if (typeof hidePitchResult === "function") hidePitchResult();
  S.batSwing = 0; S.batRecover = 0; S.pitchAnim = 0; S.throwAnim = 0; S.batterLeftBox = false;
  S.swingToContact = 0; S.swingRate = 0;
  S.hitStreak = 0; S.kStreak = 0;
  S.gameOver = false;
  S.st = { kBat: 0, kPitch: 0, kBatSwing: 0, kBatLook: 0, kPitchSwing: 0, kPitchLook: 0, bbBat: 0, bbPitch: 0, hardResolve: 0, batted: 0, foulContact: 0, hr: 0, caught: 0, sacFly: 0, batterOut: 0, single: 0, double: 0, triple: 0, infieldSingle: 0, runnerOut: 0, maxExitKmh: 0, maxHrDist: 0, grades: { PERFECT: 0, GREAT: 0, GOOD: 0, EARLY: 0, LATE: 0, MISS: 0 }, swings: 0, swingIn: 0, swingOut: 0, barrel: 0, barrelHR: 0, battedByAI: 0, relays: 0, relayHome: 0, relayThird: 0 };
  S.selectedPitch = ((pitcherOf("home").arsenal && pitcherOf("home").arsenal.length) ? pitcherOf("home").arsenal : ["four"])[0];
  S.paused = false; perf.paused = false; perf.frameAcc = 0;
  if (ui.pauseOverlay) ui.pauseOverlay.classList.remove("show");
  if (ui.pauseBtn) { ui.pauseBtn.textContent = "⏸️"; ui.pauseBtn.setAttribute("aria-label", "일시정지"); }
  if (ui.modal) ui.modal.classList.remove("show");
  if (typeof document !== "undefined" && document.querySelectorAll) {
    document.querySelectorAll(".mode-btn").forEach((b) => { if (b && b.classList) b.classList.toggle("active", b.dataset && b.dataset.mode === S.mode); });
  }
  resetFielders(); resetPitcher();
  updateDockVisibility(); updatePitchGrid(); updateGuessPad();
  setCameraView(true);
  hideBanner();
  hlBadgeUpdate();
  beginHalf(true);
}

function beginHalf(firstHalf) {
  S.outs = 0; S.balls = 0; S.strikes = 0;
  S.bases = [false, false, false];
  S.runsThisInning[battingTeam()] = 0;
  S.play = null;
  S.zoneMark = null;
  retirePitchMarks();   // 21차: 이닝 교대 시에도 직전 타석 자국을 잔상으로 보존(이미 비었으면 no-op)
  S.ball.visible = false; S.ball.trail = [];
  S.pitchFollow = 0; S.pitchAnim = 0;   // 새 이닝은 세트 자세에서 시작 (직전 타석의 투구·복귀 클럭 초기화)
  resetFielders(); resetPitcher();
  // 8차 후속: 8회 자동 투수 교체(불펜·마무리) 제거 — 경기 내내 선발 투수·선발 라인업 그대로 진행(사용자 "막 선수 바뀌고 그런거 없애줘")
  // 54차: 체력 하한(40%) 해제 + 현실적 불펜 교체 — 이닝 사이 회복 뒤 체력이 바닥이면 beginAtBat/maybeSubPitcher 가 불펜으로 교체한다
  const _hlHalfNow = hlOn();
  const pitchingSide = fieldingTeam();
  S.staminaByTeam[pitchingSide] = Math.min(100, S.staminaByTeam[pitchingSide] + (_hlHalfNow ? HL_STAM_RECOVER : REG_STAM.recover) * (isPitchCtrl() ? careerStatMul("sta") : 1));   // 5차: 커리어 체력 회복 · 7차: 하이라이트 9이닝은 회복량 ↑ · 9이닝 패치: 정규 경기 이닝 사이 +8
  if (S.mode === "rtts") { rttsResetCat(); S.rttsPending = 0; if (rttsCardOpen) rttsShowCard(false); }
  syncRunnersFromBases();
  setCameraView(false);
  updatePitchGrid();
  S.phase = "break";
  updateHUD();
  if (hlSkip.active) hlCoverUpdate(null);   // 8차 후속: 스킵 중 다음 하프 이닝 시작 — 오버레이 이닝·점수 갱신
  beginAtBat();
  if (firstHalf) {
    showCallout(S.mode === "bat" ? `${S.inning}회말 공격` : `${S.inning}회초 수비`, TEAMS[battingTeam()].name + " 타격", "#ffd166", 850);   // 6차: 커리어 팀 이름 반영 (기본 LIONS/EAGLES 동일)
  }
  const _cb0 = currentBatter();
  commSay(`${S.inning}회${S.half === "bottom" ? "말" : "초"} ${TEAMS[battingTeam()].kor} 공격 시작! 선두 타자 #${_cb0.num} ${_cb0.name}`, "info");
}

// sameAtBat = 같은 타석의 다음 투구 준비(볼·스트라이크·파울 뒤) — true 면 타석 등장 연출(walkup)을 다시 켜지 않는다.
function beginAtBat(sameAtBat) {
  // 75차: 커리어 투수 하이라이트 — 비-하이라이트 타석·공격 이닝은 빠른 시뮬로 넘기고, 핵심 타자만 직접 투구한다
  if (!sameAtBat && hlPitchOn() && typeof hlpAtBatPlan === "function") { if (!hlpAtBatPlan()) return; }
  // 54차: 새 타자·새 이닝 진입 시 투수 체력이 바닥(<= 30%)이거나 8~9회 리드 마무리 상황이면 불펜 교체(같은 타석 다음 투구에서는 교체 없음)
  if (!sameAtBat) maybeSubPitcher(fieldingTeam(), {});
  if (S.mode === "rtts" && !isRttsP() && !rttsAtBatPlan()) return;
  hlCoverHide();   // 8차 후속: 실제 하이라이트(내 타석·내 수비 찬스)가 시작되는 순간에만 스킵 오버레이를 거둔다
  S.phase = (S.mode === "pitch" || isRttsP()) ? "aim" : "pre";
  S.outsBeforeAtBat = S.outs;   // 71차: 삼진(S.play 없음)도 afterPlay 에서 '직전 타자 아웃'으로 판별하기 위한 타석 시작 아웃 수
  if (S.mode === "rtts") { rttsResetCat(); S.rttsPending = 0; S.rttsPendingUntil = 0; }
  S.userSwung = false; S.swingResult = null; S.pendingContact = null; S.whiffPending = false;
  S.aiPlan = null; S.aiExecuted = false; S.aiApproach = null;
  if (!sameAtBat && S.aiMind) S.aiMind.atBat = null;   // 80차(v0.77): 새 타자 입장 — 타석 기억(atBat) 초기화, 경기 기억(hist)은 유지
  // 팔로스루→루버 복귀 동작이 아직 끝나지 않았으면 다음 타석 aim/pre 에서도 이어서 마저 재생(스냅 방지).
  // 공이 인플레이 됐던 타석(S.play 존재) 뒤에는 이미 수비 자세를 거쳤으므로 바로 리셋한다.
  const keepRecover = !S.play && S.pitchFollow > 0 && S.pitchFollow < PITCH_CLOCK_END;
  S.mitt = null;
  if (!keepRecover) { S.pitchFollow = 0; S.pitchAnim = 0; }
  // 헛스윙·파울 뒤 다음 타석이 빨리 오면 회수(batRecover)가 아직 끝나지 않았을 수 있으므로, 그때는 리셋하지 않고 pre에서도 이어서 마저 재생한다(회수 중간 자세 → 대기 자세 한 프레임 스냅 방지)
  const keepBatRecover = !S.play && S.batSwing <= 0 && S.batRecover > 0;
  S.batSwing = 0; if (!keepBatRecover) S.batRecover = 0; S.throwAnim = 0; S.swingToContact = 0; S.swingRate = 0;
  S.batterLeftBox = false;
  S.ball.visible = false; S.ball.trail = []; S.ball.vx = S.ball.vy = S.ball.vz = 0;
  S.ball.backSpin = 0; S.ball.sideSpin = 0; S.ball.wx = S.ball.wy = S.ball.wz = 0; S.ball.qSpin = false;
  S.zoneMark = null;
  // 66차: 투구 결과 칩은 포수가 공을 잡아 'dead'(결과)가 된 순간 표시한다 — 공이 미트로 날아가는 마지막 구간까지는 아무 말풍선도 없다
  if (S.pitchResultPending) { const _pr = S.pitchResultPending; S.pitchResultPending = null; if (typeof showPitchResult === "function") showPitchResult(_pr.html, _pr.tone, _pr.ms); }
  // 21차: ABS 투구 자국은 beginAtBat(다음 투구·다음 타석)에서 지우지 않는다 —
  //   같은 타석의 다음 투구는 그대로 쌓이고, 타석이 끝나면 afterPlay→retirePitchMarks 가 직전 타석 잔상으로 옮긴다.
  if (!S.pitchMarks) S.pitchMarks = [];
  if (!S.pitchMarksPrev) S.pitchMarksPrev = [];
  S.play = null;
  if (S.toss) S.toss = null;
  resetFielders(); resetPitcher();
  syncRunnersFromBases();
  setCameraView(false);
  if (S.mode === "bat") {
    S.preTimer = (S.balls === 0 && S.strikes === 0) ? 1.25 : 1.00;
    if (S.staminaByTeam.away > 35) S.fatigueShown = false;
    else if (!S.fatigueShown) {
      // first cue that the opposing starter is worn down: one short callout, then the amber hint + badge carry it
      S.fatigueShown = true;
      showCallout("상대 투수 체력 저하!", "구속·변화구가 떨어지기 시작해요", "#fbbf24", 900);
    }
    if (ui.pitchBadge) {
      const clutch = S.inning >= (hlOn() ? S.hl.innings : MAX_INNINGS) && S.runs.home <= S.runs.away;
      const risp = S.bases[1] || S.bases[2];
      if (clutch && S.balls === 0 && S.strikes === 0) { ui.pitchBadge.textContent = "🔥 끝내기 찬스!"; ui.pitchBadge.style.color = "#ffd166"; }
      else if (risp && S.balls === 0 && S.strikes === 0) { ui.pitchBadge.textContent = "🔥 득점권 찬스!"; ui.pitchBadge.style.color = "#4ade80"; }
      else if (S.staminaByTeam.away <= 35) { ui.pitchBadge.textContent = "상대 투수 체력↓"; ui.pitchBadge.style.color = "#fbbf24"; }
      else { ui.pitchBadge.textContent = "투수 와인드업"; ui.pitchBadge.style.color = ""; }
    }
  } else if (isPitchCtrl()) {
    const arsenal = (pitcherOf("home").arsenal && pitcherOf("home").arsenal.length) ? pitcherOf("home").arsenal : ["four"];
    if (arsenal.indexOf(S.selectedPitch) < 0) S.selectedPitch = arsenal[0];
    // 22차: 매 투구(타석) 시작 시 포수 사인 — 추천 구종 + 목표 코스(ABS 9분할 / 유인구)
    S.catcherSign = makeCatcherSign();
    // 71차: 직전 투구 구속 칩은 다음 투구 조준(aim) 중에도 오른쪽 구석에 남긴다 — 새 투구 비행(phase 'pitch') 시작 시 updateHUD 가 숨김
    if (ui.pitchBadge) ui.pitchBadge.textContent = "코스 선택";
  } else {
    S.catcherSign = null;
    S.preTimer = 1.05 + Math.random() * 0.35;
    if (ui.pitchBadge) ui.pitchBadge.textContent = "투수 와인드업";
  }
  updatePitchGrid();
  updateHUD();
  // 31차: 투수/타자 모드 타석 등장(+직전 아웃이면 퇴장) 연출 — 클릭/탭/Space 즉시 스킵, 자동 1.4~2.2초
  // 34차: 실제로 새 타석이 시작될 때만(같은 타석의 다음 투구 재개 sameAtBat 아님) — 매 투구 등장 연출 재실행 버그 수정
  if (typeof walkupOnAtBat === "function" && !sameAtBat) walkupOnAtBat();
}

// ─────────────────────────────────────────────────────────────
// 54차: 현실적 투수 교체 — 체력 하한(40%)을 해제해 선발이 실제로 지치면 불펜으로 교체한다
//   · 체력이 PITCHER_HOOK_STAM(30%) 이하가 되면 다음 타자/이닝 전환(beginAtBat)에서 교체 · 경기당 최대 PITCHER_SUB_MAX(3)회
//   · 8~9회 1~3점 리드면 마무리(CL) 우선 등판 · 이미 등판한 투수는 index 단조 증가로 다시 올리지 않는다(중복 등판 0)
//   · 커리어 투수(P)의 유저 본인(home)은 강제 교체하지 않는다 — 마운드에서 내려가면 플레이가 끝나므로 피로 페널티만 발동
//   · 불펜이 2명뿐인 '바로 한 판'·고교·MLB 로스터는 이름 풀에서 구원투수를 1명씩 추가 생성(이름·스텟은 직전 투수 계승)
// ─────────────────────────────────────────────────────────────
function isUserPlayerPitcher(side) {
  return side === "home" && S.mode === "rtts" && S.rttsPos === "P";
}
function addReliefArm(side, team) {
  if (!S.bullpenExtra) S.bullpenExtra = { home: [], away: [] };
  if (!S.bullpenExtra[side]) S.bullpenExtra[side] = [];
  const ex = S.bullpenExtra[side], base = team.pitchers || [];
  const used = {};
  for (let i = 0; i < base.length; i++) used[base[i].name] = true;
  for (let i = 0; i < ex.length; i++) used[ex[i].name] = true;
  let pool = null;
  if (S.careerOn && S.career && S.career.league === "mlb" && typeof PITCHER_POOL_MLB !== "undefined") pool = PITCHER_POOL_MLB;
  else if (S.careerOn && S.career && S.career.league === "hs" && typeof PITCHER_POOL_HS !== "undefined") pool = PITCHER_POOL_HS;
  if (!pool && typeof PITCHER_POOL_QUICK !== "undefined") pool = PITCHER_POOL_QUICK[side] || PITCHER_POOL_QUICK.home;
  const src = ex.length ? ex[ex.length - 1] : (base.length ? base[base.length - 1] : { num: 0, name: "불펜", era: "—", velo: 0, arsenal: ["four", "slider", "change"] });
  const total = base.length + ex.length;
  let nm = null;
  if (pool) for (let i = 0; i < pool.length; i++) { const c = pool[i]; if (c && !used[c]) { nm = c; break; } }
  if (!nm) nm = (src.name || "불펜") + (total + 1);
  const arm = Object.assign({}, src, {
    num: (Number(src.num) || 0) + 1 + total, name: nm, era: src.era || "—", role: "RP", bullpen: true,
    arsenal: (src.arsenal && src.arsenal.length ? src.arsenal : ["four", "slider", "change"]).slice()
  });
  if (src.pk) arm.pk = Object.assign({}, src.pk);
  if (src.tat) arm.tat = Object.assign({}, src.tat);
  ex.push(arm);
  return base.length + ex.length - 1;
}
function pickRelieverIdx(side, team, wantSave) {
  const cur = S.pitcherIdx[side] || 0;
  if (!S.pitcherUsed) S.pitcherUsed = { home: {}, away: {} };
  if (!S.pitcherUsed[side]) S.pitcherUsed[side] = {};
  const used = S.pitcherUsed[side];
  used[cur] = true;
  const n = teamPitcherCount(side);
  const cand = [];
  for (let i = cur + 1; i < n; i++) if (!used[i]) cand.push(i);
  if (!cand.length) return -1;
  const roleOf = function (i) { const p = teamPitcherAt(side, i) || {}; return p.role || (p.bullpen ? "RP" : ""); };
  const pickRole = function (roles) { for (let k = 0; k < cand.length; k++) if (roles.indexOf(roleOf(cand[k])) >= 0) return cand[k]; return -1; };
  if (wantSave) {
    const cl = pickRole(["CL"]); if (cl >= 0) return cl;
    const su = pickRole(["SU", "RP"]); if (su >= 0) return su;
  } else {
    const su = pickRole(["SU", "RP"]); if (su >= 0) return su;   // 비세이브 상황은 셋업·중간계투 우선(마무리는 아낀다)
  }
  if (roleOf(cand[0]) === "CL") { const sp = pickRole(["SP1", "SP2", "SP3", "SP"]); if (sp >= 0) return sp; }
  return cand[0];
}
function subPitcher(side, reason, opts) {
  if (isUserPlayerPitcher(side)) return null;
  const team = TEAMS[side];
  if (!team || !team.pitchers || !team.pitchers.length) return null;
  const oldIdx = S.pitcherIdx[side] || 0, oldP = pitcherOf(side);
  let next = pickRelieverIdx(side, team, reason === "save");
  if (next < 0) next = addReliefArm(side, team);
  if (next < 0 || next >= teamPitcherCount(side) || next === oldIdx) return null;
  S.pitcherUsed[side][oldIdx] = true;
  S.pitcherUsed[side][next] = true;
  S.pitcherIdx[side] = next;
  const newP = pitcherOf(side);
  const stamWas = Math.round(S.staminaByTeam[side]);
  S.staminaByTeam[side] = 100;   // 54차: 새 투수는 만충 체력으로 등판
  S.pitchCount[side] = 0;        // 새 투수 투구 수 1구째부터
  S.pitcherSubs[side] = (S.pitcherSubs[side] || 0) + 1;
  const rec = { side: side, inning: S.inning, half: S.half, out: oldP.name, "in": newP.name, stamAt: stamWas, reason: reason || "stamina", t: S.t };
  S.pitcherChangeLog.push(rec);
  if (!opts || !opts.sim) showCallout("투수 교체", `${TEAMS[side].kor} · #${newP.num} ${newP.name} 등판`, "#7dd3fc", 950);
  commSay(`투수 교체! ${TEAMS[side].kor} ${oldP.name} 내려가고 #${newP.num} ${newP.name} 올라옵니다.`, "info");
  if (side === "home" && isPitchCtrl()) {
    const ar = (newP.arsenal && newP.arsenal.length) ? newP.arsenal : ["four"];
    if (ar.indexOf(S.selectedPitch) < 0) S.selectedPitch = ar[0];
  }
  if (typeof updateHUD === "function") updateHUD();
  return rec;
}
function maybeSubPitcher(side, opts) {
  if (S.phase === "over" || S.gameOver) return null;
  if (isUserPlayerPitcher(side)) return null;
  const subs = (S.pitcherSubs && S.pitcherSubs[side]) || 0;
  if (subs >= PITCHER_SUB_MAX) return null;
  const st = (S.staminaByTeam[side] != null) ? S.staminaByTeam[side] : 100;
  const lead = (side === "home") ? (S.runs.home - S.runs.away) : (S.runs.away - S.runs.home);
  const saveSpot = S.inning >= (MAX_INNINGS - 1) && lead > 0 && lead <= 3 && st <= 82;   // 8~9회 1~3점 리드 → 마무리
  if (st > PITCHER_HOOK_STAM && !saveSpot) return null;
  const team = TEAMS[side];
  if (!team || !team.pitchers || !team.pitchers.length) return null;
  return subPitcher(side, (saveSpot && st > PITCHER_HOOK_STAM) ? "save" : "stamina", opts);
}

// ─────────────────────────────────────────────────────────────
// Pitch selection / release
// ─────────────────────────────────────────────────────────────
function chooseAiPitchKey(p) {
  // 15차: AI 투수는 그 투수의 실제 arsenal(실제 구사 구종) 안에서만 공을 던진다 — 양현종이 너클볼/포크볼을 던지는 일 0
  const ar = (p && p.arsenal && p.arsenal.length) ? p.arsenal : ["four"];
  if (!(p && p.pk)) {
    // 바로 한 판·고교·MLB(기본 로스터) — 기존 분포 그대로(밸런스 무변경)
    const fast0 = ["four", "two"];
    const off0 = ar.filter((k) => fast0.indexOf(k) < 0);
    let key0;
    if (S.balls === 3) key0 = Math.random() < 0.82 ? "four" : (ar.indexOf("two") >= 0 ? "two" : ar[0]);
    else if (S.strikes === 2) key0 = (off0.length && Math.random() < 0.55) ? off0[Math.floor(Math.random() * off0.length)] : "four";
    else if (Math.random() < 0.56) key0 = ar.indexOf("two") >= 0 ? "two" : "four";
    else key0 = off0.length ? off0[Math.floor(Math.random() * off0.length)] : "four";
    if (ar.indexOf(key0) < 0) key0 = ar[0];
    return key0;
  }
  const fast = ar.filter((k) => k === "four" || k === "two");
  const off = ar.filter((k) => k !== "four" && k !== "two");
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const fastPick = () => {
    if (fast.indexOf("two") >= 0 && (fast.indexOf("four") < 0 || Math.random() < 0.55)) return "two";
    return fast.length ? pick(fast) : pick(ar);
  };
  let key = null;
  if (S.balls === 3) {            // 3볼: 최대한 스트라이크 — 패스트볼 계열 우선
    if (fast.length && Math.random() < 0.82) key = fastPick();
    else if (off.length && Math.random() < 0.55) key = pick(off);
  } else if (S.strikes === 2) {   // 2스트라이크: 변화구 승부
    if (off.length && Math.random() < 0.55) key = pick(off);
    else if (fast.length) key = fastPick();
  } else {                        // 그 외: 패스트볼 계열 56% · 변화구 44%
    if (fast.length && Math.random() < 0.56) key = fastPick();
    else if (off.length) key = pick(off);
  }
  if (key == null || ar.indexOf(key) < 0) key = fast.length ? pick(fast) : ar[0];
  return key;
}

// 15차: 구종별 실제 평균 구속(KBO 로스터 pk) — 있으면 그 구속, 없으면 PITCH_BOOK 기본 + velo 오프셋
function pitchBaseKmh(p, key, def) {
  if (p && p.pk && p.pk[key] != null) return p.pk[key];
  return def.kmh + ((p && p.velo) || 0);
}
// 67차(v0.64): 커리어 유저 투수 최종 구속의 현실 상한 — 리그별 배율(hs 1.007 · kbo 1.060 · mlb 1.093)을 PITCH_BOOK 기본 구속에 곱한 값을 넘지 못한다.
//   포심 기준 hs 152 · kbo 160 · mlb 165 km/h(다른 구종은 같은 비율: 슬라이더 hs 136 · kbo 144 · mlb 148 등).
//   careerStatMul("vel") 자체는 그대로(성장 +0.5%/pt) 두고 최종 kmh 만 clamp — 비커리어(바로 한 판)·AI 투수는 null → 0-diff.
function careerPitchKmhCap(def) {
  if (!(S.careerOn && S.career) || !def) return null;
  const m = (typeof leagueVeloCapMul === "function") ? leagueVeloCapMul() : null;
  return m != null ? Math.floor(def.kmh * m) : null;
}
function computePitchVelocities(b, px, py, ax, ay, mps) {
  const startX = b.x, startY = b.y, startZ = b.z;
  const t = (startZ - PLATE_Z) / mps;
  // solve x(t) = px with constant accel: px = x0 + vx t + 0.5 ax t^2
  b.ax = ax; b.ay = ay;
  b.vx = (px - startX - 0.5 * ax * t * t) / t;
  b.vy = (py - startY - 0.5 * ay * t * t) / t;
  b.vz = -mps;
  return t;
}

function releaseAiPitch() {
  const p = pitcherOf("away");
  const key = chooseAiPitchKey(p);
  const def = PITCH_BOOK[key];
  const stam01 = clamp(S.staminaByTeam.away / 100, 0, 1);
  const stamMul = 0.90 + 0.10 * stam01;
  const _hasPk = !!(p.pk && p.pk[key] != null);
  const kmh = Math.round(pitchBaseKmh(p, key, def) * leaguePitchMul() * stamMul + (_hasPk ? 0 : careerStarPitchKmh(p)) + (Math.random() * 4 - 2));   // 15차: KBO 구종별 실제 구속(pk) · 6차 스타 투수 보정은 pk 없을 때만
  const mps = kmh / 3.6;
  const _lb = leagueBrkMul();                                               // 15차: 리그 변화구/제구 배율(고교 0.82 · KBO 1.00 · MLB 1.14) — 제구(_ctlK)
  const _lm = (typeof leagueMovMul === "function") ? leagueMovMul() : _lb;   // 40차: 리그 투수 변화구 무브먼트 스텟(고교 0.50 · KBO 1.00 · MLB 1.14 · 바로 한 판 1.00)
  const _ps = (typeof careerStarPitchScalars === "function") ? careerStarPitchScalars(p) : null;   // 15차: KBO 실제 투수 제구·구위 스텟
  const _ctlK = _lb * (_ps ? _ps.ctl : 1);
  let inZoneProb = 0.58 * _ctlK;
  if (S.balls === 3) inZoneProb = 0.86 * _ctlK;
  else if (S.strikes === 2) inZoneProb = 0.50 * _ctlK;
  inZoneProb = clamp(inZoneProb, 0.18, 0.96);
  const throwStrike = Math.random() < inZoneProb;
  let tx, ty;
  const zW = ZONE.xR - ZONE.xL, zH = ZONE.yT - ZONE.yB;
  if (throwStrike) {
    tx = ZONE.xL + 0.05 + Math.random() * (zW - 0.10);
    ty = ZONE.yB + 0.05 + Math.random() * (zH - 0.10);
    if (Math.random() < 0.62) {
      const side = Math.random() < 0.5 ? -1 : 1;
      tx = ZONE.xL + zW * 0.5 + side * (zW * 0.28 + Math.random() * zW * 0.2);
      tx = clamp(tx, ZONE.xL + 0.03, ZONE.xR - 0.03);
    }
    if (Math.random() < 0.58) {
      if (Math.random() < 0.5) ty = ZONE.yB + 0.06 + Math.random() * 0.16; // low zone
      else ty = ZONE.yT - 0.06 - Math.random() * 0.16;                    // high zone
    }
  } else {
    const side = Math.random();
    if (side < 0.45) { tx = (Math.random() < 0.5 ? -1 : 1) * (ZONE.xR + 0.04 + Math.random() * 0.17); ty = ZONE.yB + 0.1 + Math.random() * (zH - 0.2); }
    else if (side < 0.8) { tx = ZONE.xL + 0.05 + Math.random() * (zW - 0.1); ty = ZONE.yB - (0.05 + Math.random() * 0.16); }
    else { tx = ZONE.xL + 0.05 + Math.random() * (zW - 0.1); ty = ZONE.yT + 0.06 + Math.random() * 0.18; }
  }
  const scatterBoost = 1 + (1 - stam01) * 1.6;
  tx += (Math.random() - 0.5) * 0.05 * scatterBoost / _ctlK; ty += (Math.random() - 0.5) * 0.045 * scatterBoost / _ctlK;
  const b = S.ball;
  const rp = pitcherReleasePoint();
  b.x = rp.x; b.y = rp.y; b.z = rp.z; b.trail = []; b.visible = true; b.bounces = 0;
  const brk = (0.85 + Math.random() * 0.3) * (0.72 + 0.28 * stam01) * _lm * (_ps ? _ps.brk : 1);
  b.backSpin = 0; b.sideSpin = 0; b.qSpin = false;   // 새 투구는 기존 투구 스핀 회전(rotation)으로
  computePitchVelocities(b, tx, ty, def.ax * brk, def.ay * brk, mps);
  S.phase = "pitch";
  S.pitchInfo = { key: key, def: def, kmh: kmh, mps: mps, px: tx, py: ty, ax: b.ax, ay: b.ay, by: "ai", grade: "good", crossed: false };
  S.pitchFollow = 0;
  mittBegin(b, S.pitchInfo, -0.04, 0.84);
  S.pitchCount.away++;
  S.staminaByTeam.away = Math.max(ARM_STAM_FLOOR, S.staminaByTeam.away - (hlOn() ? HL_STAM_PER_PITCH : REG_STAM.pitchAi));   // 9이닝 정규 경기: 1구당 1.3% · 하이라이트(스킵 포함): 1구당 0.93% 동일 공식 · 54차 하한 8%(35%↓ 피로 경고·구속/제구 저하 발동)
  S.swingResult = null; S.userSwung = false; S.pendingContact = null; S.whiffPending = false; S.swingToContact = 0; S.swingRate = 0; S.swingAim = null;
  if (hlBatOn()) S.hl.bat.pitches++;
  if (ui.pitchBadge) ui.pitchBadge.innerHTML = `<b style="color:${def.col}">${def.name}</b> ${kmh}km/h` + (S.staminaByTeam.away / 100 < 0.36 ? ` <span style="color:#fbbf24;font-size:9.5px">체력↓</span>` : "");
  playSound("whoosh");
  updateHUD();
}

function startGauge() {
  if (S.phase !== "aim" || !isPitchCtrl()) return;
  // 체력이 떨어지면 게이지가 빨라지고(0.84s→0.60s) PERFECT/GREAT/GOOD 구간이 좁아진다(100%→74%)
  const stam01 = clamp(S.staminaByTeam.home / 100, 0, 1);
  S.gaugeWf = clamp((0.74 + 0.26 * stam01) * careerStatMul("ctl") * ((typeof careerArchGaugeMul === "function") ? careerArchGaugeMul() : 1) * ((typeof careerSkillGaugeMul === "function") ? careerSkillGaugeMul() : 1) * ((typeof careerSkillGaugeCtxMul === "function") ? careerSkillGaugeCtxMul() : 1), 0.55, 1.12);   // 5차: 커리어 제구(판정 창) · 83차: command 「칼제구」 +3% · 87차: p_ctl_paint 「보더라인 마스터」 ×1.08 · 89차: p_ctl_first 「초구 스트라이크」 · p_ctl_2s 「2S 결정구 제구」 · p_sta_focus 「승부처 집중」(상황별 · 커리어+노드 시에만)
  S.gaugeDur = 0.60 + 0.24 * stam01;
  S.phase = "gauge"; S.gaugeT = 0; S.gaugeGrade = null;
  if (ui.gaugeWrap && ui.gaugeWrap.style && ui.gaugeWrap.style.setProperty) {
    ui.gaugeWrap.style.setProperty("--gw-perfectplus", (4 * S.gaugeWf * ((typeof careerSkillPerfectPlusMul === "function") ? careerSkillPerfectPlusMul() : 1)).toFixed(2) + "%");   // 84차: 게이지 정중앙 초정밀 PERFECT+ 폭(가운데 4%) · 85차: p_ctl_gold 「강심장 에이스」 ×1.15 → 87차: ×1.30
    ui.gaugeWrap.style.setProperty("--gw-perfect", (14 * S.gaugeWf).toFixed(1) + "%");
    ui.gaugeWrap.style.setProperty("--gw-great", (34 * S.gaugeWf).toFixed(1) + "%");
    ui.gaugeWrap.style.setProperty("--gw-good", (60 * S.gaugeWf).toFixed(1) + "%");
  }
  playSound("ui");
  updateHUD();
}
function gradeFromPos(pos) {
  const wf = S.gaugeWf || 1;
  const d = Math.abs(pos - 0.5);
  if (d <= 0.020 * wf * ((typeof careerSkillPerfectPlusMul === "function") ? careerSkillPerfectPlusMul() : 1) + 1e-9) return "perfect+";   // 84차: 정중앙 초정밀 PERFECT+ — PERFECT(가운데 14%) 안의 가운데 4% 폭 (+1e-9: 0.5+0.02 경계 부동소수점 보정) · 85차: p_ctl_gold 「강심장 에이스」 구간 폭 ×1.15 → 87차: ×1.30
  if (d <= 0.07 * wf) return "perfect";
  if (d <= 0.17 * wf) return "great";
  if (d <= 0.30 * wf) return "good";
  return "miss";
}
function resolveGaugeTap() {
  if (S.phase !== "gauge") return;
  const pos = clamp(S.gaugeT / S.gaugeDur, 0, 1.08);
  finishGauge(gradeFromPos(pos), pos);
}
function finishGauge(grade, pos) {
  S.gaugeGrade = grade;
  // 84차: PERFECT+ 는 황금(#ffe066) 콜아웃 — "PERFECT+!" / "초정밀 릴리스 · 레이저 제구!"
  const col = grade === "perfect+" ? "#ffe066" : grade === "perfect" ? "#ffd166" : grade === "great" ? "#4ade80" : grade === "good" ? "#38bdf8" : "#ff6b6b";
  const txt = grade === "perfect+" ? "PERFECT+!" : grade === "perfect" ? "PERFECT!" : grade === "great" ? "GREAT!" : grade === "good" ? "GOOD" : "MISS!";
  const sub = grade === "perfect+" ? "초정밀 릴리스 · 레이저 제구!" : grade === "perfect" ? "완벽한 제구 · 최고 구속!" : grade === "great" ? "날카로운 제구" : grade === "good" ? "무난한 제구" : (pos < 0.24 ? "너무 빠름 · 제구가 흔들려요" : "너무 늦음 · 실투성 공");
  // 22차: EARLY/LATE 큰 오차는 HANGER!(실투 주의) 경고 배지 — 공이 가운데로 몰릴 수 있다
  if (grade === "miss") showCallout("HANGER!", "실투 주의 · " + (pos < 0.24 ? "EARLY 너무 빠름" : "LATE 너무 늦음"), "#ff6b6b", 950);
  else showCallout(txt, sub, col, 950);
  // 22차: 탭 순간 즉시 플래시(실투 경고 포함) — 릴리스 때 한 번 더 갱신된다
  S.pitchFx = { t0: S.t, dur: grade === "miss" ? 0.86 : (grade === "perfect+" ? 0.70 : 0.55), grade: grade, hanger: grade === "miss", x: S.aim.x, y: S.aim.y, key: S.selectedPitch };
  if (grade === "perfect+") { playSound("snap"); buzz([14, 18, 28]); }
  else if (grade === "perfect") playSound("nice");
  else playSound("ui");
  S.phase = "windup"; S.windupDur = 0.88; S.windupT = S.windupDur; S.pitchAnim = 0; S.pitchFollow = 0;
  updateHUD();
}

function releaseUserPitch() {
  const p = pitcherOf("home");
  const _arU = (p && p.arsenal && p.arsenal.length) ? p.arsenal : ["four"];   // 29차: 보유 구종(arsenal) 밖 선택은 보유 구종으로 자동 보정
  const key = (_arU.indexOf(S.selectedPitch) >= 0) ? S.selectedPitch : _arU[0];
  const def = PITCH_BOOK[key];
  const grade = S.gaugeGrade || "good";
  const stam01 = clamp(S.staminaByTeam.home / 100, 0, 1);
  const stamMul = 0.91 + 0.09 * stam01;
  const _velMul = careerStatMul("vel"), _ctlMul = careerStatMul("ctl"), _brkMul = careerStatMul("brk"), _staMul = careerStatMul("sta");   // 5차: 커리어 투수 스텟(바로 한 판은 모두 1.000)
  const gradeVeloAdd = grade === "perfect+" ? 4 : grade === "perfect" ? 2 : grade === "great" ? 1 : grade === "good" ? 0 : -2;   // 22차: PERFECT +2km/h · GREAT +1 · 실투 −2 · 84차: 정중앙 초정밀 PERFECT+ +4km/h
  const gradeBreak = (grade === "perfect+" ? 1.24 : grade === "perfect" ? 1.15 : grade === "great" ? 1.06 : grade === "good" ? 0.95 : 0.72) * (0.76 + 0.24 * stam01);   // 84차: PERFECT+ 1.24 (PERFECT 1.15)
  const gradeScatter = (grade === "perfect+" ? 0.008 : grade === "perfect" ? 0.022 : grade === "great" ? 0.05 : grade === "good" ? 0.11 : 0.29) + (1 - stam01) * 0.09;   // 84차: PERFECT+ 0.008 — 조준한 점 그대로 레이저 제구 (PERFECT 0.022)
  const kmh = Math.round(pitchBaseKmh(p, key, def) * leaguePitchMul() * stamMul * _velMul + (Math.random() * 2 - 1)) + gradeVeloAdd + ((typeof careerSkillClutchVeloAdd === "function") ? careerSkillClutchVeloAdd() : 0);   // 15차: KBO 구종별 실제 구속(pk) 반영 · 22차 등급 보정 · 89차: p_sta_gear·p_sta_gold 승부처 구속 +(2~3)km/h(득점권 한정 · 커리어+노드 시에만)
  const _vcap = careerPitchKmhCap(def);   // 67차: 커리어 유저 투수 리그별 구속 상한(등급 보정 포함 후 clamp — hs 포심 152 · kbo 160 · mlb 165)
  const kmhC = (_vcap != null && kmh > _vcap) ? _vcap : kmh;
  const mps = kmhC / 3.6;
  const sc = (gradeScatter + (1 - stam01) * 0.05) / _ctlMul * ((typeof careerArchScatterMul === "function") ? careerArchScatterMul() : 1) * ((typeof careerSkillRispScatterMul === "function" && S.bases && (S.bases[1] || S.bases[2])) ? careerSkillRispScatterMul() : 1) * ((typeof careerSkillScatterMul === "function") ? careerSkillScatterMul() : 1) * ((typeof careerSkillCtxScatterMul === "function") ? careerSkillCtxScatterMul() : 1);   // 83차: command 「칼제구」 릴리스 산포 −3% · 87차: p_mnd_clutch 「위기 탈출」 득점권 산포 −15% · 89차: p_ctl_gold 「핀포인트 에이스」 산포 −15% · p_sta_runner 「주자 억제」 / p_sta_gold 「강심장 에이스」 상황 산포(커리어+노드 시에만)
  let tx = S.aim.x + gauss() * sc;
  let ty = S.aim.y + gauss() * sc * 0.8;
  // 22차: 실투(HANGER) — 공이 가운데(존 중앙 높이)로 몰리는 현실적 리스크
  if (grade === "miss") {
    tx = lerp(tx, gauss() * 0.03, 0.42);
    ty = lerp(ty, 0.92 + gauss() * 0.04, 0.42);
  }
  tx = clamp(tx, -0.78, 0.78); ty = clamp(ty, 0.04, 1.92);
  const brk = gradeBreak * (0.75 + 0.25 * stam01) * _brkMul * ((typeof careerArchBrkMul === "function") ? careerArchBrkMul(key) : 1) * ((typeof careerSkillBrkMul === "function") ? careerSkillBrkMul(key) : 1);   // 83차: breaker 「날카로운 각도」 변화구 무브먼트 +3% · 85차: p_brk_gold 「마구의 각도」 ×1.04 → 87차: +10%
  const b = S.ball;
  const rp = pitcherReleasePoint();
  b.x = rp.x; b.y = rp.y; b.z = rp.z; b.trail = []; b.visible = true; b.bounces = 0;
  b.backSpin = 0; b.sideSpin = 0; b.qSpin = false;   // 새 투구는 기존 투구 스핀 회전(rotation)으로
  computePitchVelocities(b, tx, ty, def.ax * brk, def.ay * brk, mps);
  S.phase = "pitch";
  // 22차: 포수 사인 판정(추천 구종 일치 + 목표 코스 근접도 — 17cm 반경 안이면 코스 완벽)
  const sg = S.catcherSign;
  let sign = null;
  if (sg) {
    const pitchHit = key === sg.pitch;
    const dist = Math.hypot((tx - sg.x) / 0.17, (ty - sg.y) / 0.17);
    const courseHit = dist <= 1.0;
    sign = { pitch: pitchHit, course: courseHit, dist: Math.round(dist * 100) / 100, both: pitchHit && courseHit };
  }
  S.pitchInfo = { key: key, def: def, kmh: kmhC, mps: mps, px: tx, py: ty, ax: b.ax, ay: b.ay, by: "user", grade: grade, crossed: false, sign: sign, hanger: grade === "miss", aimX: S.aim.x, aimY: S.aim.y };
  S.pitchFollow = 0;
  mittBegin(b, S.pitchInfo, clamp(S.aim.x, -0.52, 0.52), clamp(S.aim.y, 0.34, 1.58));
  S.pitchCount.home++;
  S.staminaByTeam.home = Math.max(ARM_STAM_FLOOR, S.staminaByTeam.home - (((grade === "perfect" || grade === "perfect+") ? REG_STAM.pitchUserPerfect : REG_STAM.pitchUserOther) / _staMul) * ((typeof careerSkillStamCostMul === "function") ? careerSkillStamCostMul() : 1));   // 5차: 커리어 체력(소모↓) · 9이닝 정규 경기 기준 1구당 1.15~1.45% · 54차 하한 8% · 89차: p_sta_fat 「피로 감소」 투구 체력 소모 −12%(커리어+노드 시에만)
  S.aiExecuted = false; S.swingAim = null;
  S.aiPlan = decideAiBatter(S.pitchInfo);
  // 22차: 릴리스 순간 플래시 갱신 + PERFECT 사운드(시원한 스냅)
  S.pitchFx = { t0: S.t, dur: grade === "perfect+" ? 0.70 : (grade === "perfect" ? 0.60 : (grade === "miss" ? 0.80 : 0.45)), grade: grade, hanger: grade === "miss", x: tx, y: ty, key: key };   // 84차: PERFECT+ 는 0.70 — 살짝 더 시원한 플래시
  if (ui.pitchBadge) ui.pitchBadge.innerHTML = `<b style="color:${def.col}">${def.name}</b> ${kmhC}km/h` + (stam01 < 0.36 ? ` <span style="color:#fbbf24;font-size:9.5px">체력↓</span>` : "");
  if (grade === "perfect+") { playSound("snap"); buzz([14, 18, 28]); } else if (grade === "perfect") { playSound("snap"); buzz([10, 16]); } else { playSound("whoosh"); buzz(12); }   // 84차: PERFECT+ 강한 스냅 진동
  // 22차: 사인 일치 + 코스 완벽 보너스 → 커리어(제구 ▲) XP
  if (isRttsP() && sign && typeof careerXpEvent === "function") {
    if (sign.both) careerXpEvent("pitch_sign");
    else if (sign.course) careerXpEvent("pitch_course");
  }
  updateHUD();
}

// AI 타자 성향: 상대 팀 타순마다 고정된 유형(초구 공략·신중·적극·컨택·장타)이 있어
// 투수 모드 상단 배지에 표시되고, 초구/유인구 승부 확률에 반영됩니다.
const AI_APPROACHES = [
  { key: "first",   name: "초구 공략형", col: "#ff9d7a", aggro: 0.95, chase: 0.55 },
  { key: "patient", name: "신중한 유형", col: "#7dd3fc", aggro: 0.30, chase: 0.35 },
  { key: "free",    name: "적극 공격형", col: "#fbbf24", aggro: 0.75, chase: 0.85 },
  { key: "contact", name: "컨택형",     col: "#86efac", aggro: 0.50, chase: 0.45 },
  { key: "power",   name: "장타형",     col: "#f472b6", aggro: 0.65, chase: 0.60 }
];
function approachForBatter(bat) {
  // 타순별 스카우팅 성향(상대 팀 라인업 1~9번 순 — 5가지 유형이 고루 섞이게 배정)
  const ORDER = ["first", "contact", "power", "free", "patient", "contact", "power", "first", "patient"];
  const bt = battingTeam();
  const lu = (TEAMS[bt] && TEAMS[bt].lineup) || [];
  const idx = bat ? lu.indexOf(bat) : -1;
  if (idx >= 0) {
    const want = ORDER[idx % ORDER.length];
    for (let i = 0; i < AI_APPROACHES.length; i++) if (AI_APPROACHES[i].key === want) return AI_APPROACHES[i];
  }
  let h = 0;
  const nm = (bat && bat.name) ? bat.name : "";
  for (let i = 0; i < nm.length; i++) h = (h * 31 + nm.charCodeAt(i)) % 997;
  return AI_APPROACHES[(h + ((bat && bat.num) || 0)) % AI_APPROACHES.length];
}

// ─────────────────────────────────────────────────────────────
// 80차(v0.77): 속으로 생각하는 AI 타자 — 기억·적응 · 노림수 · 완급/터널링 · 상황 판단
//   · 타자는 속으로만 판단한다 — 화면 문구/힌트 UI 0개, 결과(헛스윙·파울·약한 타구·강타)로만 체감.
//   · S.aiMind = { gen, hist: { 구단:등번호:이름 → 최근 12구 }, atBat: { key, n }, last }
//     - 새 경기(startMode)에서 통째로 리셋 · 새 타자(beginAtBat !sameAtBat)에서 atBat 리셋(경기 기억 hist 는 유지)
//     - 투수 모드(pitch)·커리어 투수(rtts P)의 AI 타자만 생각한다 — RTTS 야수 모드(SS/CF 등)는 기존 흐름 그대로 0-diff
// ─────────────────────────────────────────────────────────────
const AI_MIND_HIST_MAX = 12;
const AI_MIND_KMH_TUNNEL = 14;
const AI_MIND_KMH_SAME = 6;
const AI_MIND_KMH_FAST = 140;      // 81차(v0.78): 계속 빠른 공 압박은 140km/h 이상 실제 빠른 공(포심·투심)만
const AI_MIND_KMH_SLOW = 12;       // 81차(v0.78): 직전 공보다 갑자기 느려진 낙폭(km/h) → sudden_slow
const AI_MIND_KMH_SLOW_SET = 10;   // 81차(v0.78): 연속 빠른 공 뒤 느린 공 낙폭(km/h) → sudden_slow_set
const AI_MIND_CHASE_BD = 0.22;     // 81차(v0.78): 승부 유인구 추격 — 존 바로 바깥(이보다 멀리 빠진 공은 제외)
const AI_MIND_SWINGOUT_CAP = 1.55; // 81차(v0.78): 유인구 추격 배율 과중첩 방지 상한(볼넷이 사라지지 않게)
function aiMindFresh() { return { gen: S.gen, hist: {}, atBat: null, last: null }; }
function aiMindState() {
  if (!S.aiMind || S.aiMind.gen !== S.gen) S.aiMind = aiMindFresh();
  return S.aiMind;
}
function aiMindBatterKey(bat) {
  return battingTeam() + ":" + ((bat && bat.num != null) ? bat.num : 0) + ":" + ((bat && bat.name) || "");
}
// 코스 분류 — 상하 high/mid/low(존 중심 ±0.16m) · 좌우 in/mid/out(중심 ±0.08m, in = 타자 박스 쪽 x<0)
function aiMindCourse(px, py) {
  const cy = (ZONE.yB + ZONE.yT) / 2, cx = (ZONE.xL + ZONE.xR) / 2;
  return {
    h: py > cy + 0.16 ? "high" : (py < cy - 0.16 ? "low" : "mid"),
    v: px < cx - 0.08 ? "in" : (px > cx + 0.08 ? "out" : "mid")
  };
}
// 노림수 — 카운트·타자 성향(aggro·장타형)·이 타자 상대 구종 패턴(seenFastRatio)으로 속으로 정한다
function aiMindGuessFor(app, hist) {
  const n = hist.length;
  let seenFastRatio = 0.5;
  if (n >= 2) { let f = 0; for (let i = 0; i < n; i++) if (hist[i].fast) f++; seenFastRatio = f / n; }
  const b = S.balls, s = S.strikes;
  const powKey = app.key === "power" ? 1 : 0;
  let pFast;
  if (b === 3) pFast = 0.90;                                                    // 3볼: 투수는 거의 직구로 승부
  else if (b >= 2 && s <= 1) pFast = 0.50 + 0.28 * app.aggro + 0.12 * powKey;   // 2-0·2-1·3-1 유리 카운트 → 직구 노림
  else if (s === 2) pFast = 0.16 + (1 - app.aggro) * 0.10;                      // 투수 유리(0-2·1-2): 변화구 승부 대비
  else if (b === 0 && s === 0) pFast = 0.30 + 0.42 * app.aggro;                 // 초구: 공략형은 직구를 노린다
  else pFast = 0.42 + 0.18 * app.aggro;
  pFast = clamp(pFast + (seenFastRatio - 0.5) * 0.5, 0.06, 0.94);
  const kind = Math.random() < pFast ? "fast" : "off";
  const r = Math.random();
  let course;
  if (s === 2) course = r < 0.42 ? "low" : (r < 0.76 ? "out" : (r < 0.90 ? "high" : "any"));
  else if (b >= 2 && s <= 1) course = r < 0.36 ? "in" : (r < 0.66 ? "high" : (r < 0.86 ? "low" : "any"));
  else if (b === 0 && s === 0) course = r < 0.38 ? "high" : (r < 0.68 ? "in" : (r < 0.88 ? "any" : "out"));
  else course = r < 0.30 ? "high" : (r < 0.55 ? "low" : (r < 0.80 ? "in" : "any"));
  return { kind: kind, course: course };
}
function aiMindBegin(info) {
  if (!info || info.px == null || info.py == null) return null;
  // 투수 모드(pitch) · 커리어 투수(rtts P)에서만 — RTTS 야수 모드(SS/CF 등)는 기존 그대로 0-diff
  if (!(typeof isPitchCtrl === "function" && isPitchCtrl())) return null;
  const app = S.aiApproach || (S.aiApproach = approachForBatter(currentBatter()));
  const st = aiMindState();
  const key = aiMindBatterKey(currentBatter());
  let hist = st.hist[key];
  if (!hist) { hist = []; st.hist[key] = hist; }
  if (!st.atBat || st.atBat.key !== key) st.atBat = { key: key, n: 0 };
  const px = info.px, py = info.py, inZ = inZone(px, py);
  const course = aiMindCourse(px, py);
  const prev = hist.length ? hist[hist.length - 1] : null;
  const fast = (info.key === "four" || info.key === "two");
  const kmh = info.kmh || 0;

  // ① 기억·적응 — 같은 구종/코스 연속(2연속 눈에 익음 · 3연속+ 간파) + 파울 커트 적응
  let sameKeyRun = 0, sameZoneRun = 0;
  for (let i = hist.length - 1; i >= 0; i--) { if (hist[i].key === info.key) sameKeyRun++; else break; }
  for (let i = hist.length - 1; i >= 0; i--) { if (hist[i].h === course.h && hist[i].v === course.v) sameZoneRun++; else break; }
  const run = Math.max(sameKeyRun, sameZoneRun);
  let ctMul = 1, qAdd = 0, swingIn = 1, memTag = "none";
  if (run >= 2) { ctMul *= 1.10; qAdd += 0.07; swingIn *= 1.05; memTag = "read3"; }
  else if (run >= 1) { ctMul *= 1.04; qAdd += 0.03; memTag = "read2"; }
  if (prev && prev.foul && prev.key === info.key) { ctMul *= 1.05; qAdd += 0.04; if (memTag === "none") memTag = "foul"; }

  // ② 노림수 적중/빗나감
  const guess = aiMindGuessFor(app, hist);
  const kindHit = ((guess.kind === "fast") === fast);
  let courseHit = false, courseOpp = false;
  if (guess.course === "any") courseHit = true;
  else if (guess.course === "high") { courseHit = (course.h === "high"); courseOpp = (course.h === "low"); }
  else if (guess.course === "low") { courseHit = (course.h === "low"); courseOpp = (course.h === "high"); }
  else if (guess.course === "in") { courseHit = (course.v === "in"); courseOpp = (course.v === "out"); }
  else if (guess.course === "out") { courseHit = (course.v === "out"); courseOpp = (course.v === "in"); }
  let swingInGuess = 1, gTag = "none";
  if (kindHit && courseHit) { ctMul *= 1.08; qAdd += 0.07; swingInGuess = 1.05; gTag = "both"; }
  else if (kindHit && !courseOpp) { ctMul *= 1.03; qAdd += 0.03; gTag = "kind"; }
  else { ctMul *= 0.87; qAdd -= 0.09; gTag = "miss"; }   // 구종 역수(직구↔변화구) 또는 코스 반대 → 타이밍 붕괴

  // ③ 완급 & 볼배합(터널링) — 구속 차 ≥14km/h + 상하 반대 코스면 시선·타이밍 붕괴, 같은 높이·비슷한 구속 반복은 맞추기 쉬움
  //    81차(v0.78): 같은 높이에서도 갑자기 느린 공(sudden_slow)에 타이밍이 앞서 당황 · 3구+ 계속 빠른 공(fast_rush)에 타이밍이 밀려 조급
  let swingOut = 1, tTag = "none", chaseTag = "none";
  // 실제 빠른 공(포심/투심 · 140km/h 이상) 연속 — 느린 공 연투는 해당 없음 · prevFastRun 은 직전까지의 연속 빠른 공 수
  let fastRun = 0, prevFastRun = 0;
  if (fast && kmh >= AI_MIND_KMH_FAST) {
    fastRun = 1;
    for (let i = hist.length - 1; i >= 0; i--) { if (hist[i].fast && (hist[i].kmh || 0) >= AI_MIND_KMH_FAST) fastRun++; else break; }
  }
  for (let i = hist.length - 1; i >= 0; i--) { if (hist[i].fast && (hist[i].kmh || 0) >= AI_MIND_KMH_FAST) prevFastRun++; else break; }
  if (prev) {
    const dkmh = Math.abs(kmh - (prev.kmh || 0));
    const upDownOpp = (prev.h === "high" && course.h === "low") || (prev.h === "low" && course.h === "high");
    const slowDrop = (prev.kmh || 0) - kmh;
    if (dkmh >= AI_MIND_KMH_TUNNEL && upDownOpp) {
      ctMul *= 0.82; qAdd -= 0.10; if (!inZ) swingOut *= 1.18; tTag = "tunnel";
    } else if (prevFastRun >= 2 && slowDrop >= AI_MIND_KMH_SLOW_SET) {
      // 81차: 연속 빠른 공 뒤 갑자기 느린 공 — 눈이 빠른 공에 굳어 타이밍이 크게 앞선다
      ctMul *= 0.97; qAdd -= 0.01; if (!inZ) swingOut *= 1.18; tTag = "sudden_slow_set";
    } else if (slowDrop >= AI_MIND_KMH_SLOW) {
      // 81차: 직전 공에서 −12km/h 이상 갑자기 느려진 공 — 같은 높이/중간 높이여도 타이밍이 앞으로 쏠려 당황
      ctMul *= 0.985; qAdd -= 0.006; if (!inZ) swingOut *= 1.12; tTag = "sudden_slow";
    } else if (fastRun < 3 && dkmh < AI_MIND_KMH_SAME && prev.h === course.h && prev.key !== info.key) {
      ctMul *= 1.03; tTag = "same";
    }
  }
  // 81차: 계속 빠른 공 압박 — 같은 구종·같은 높이 3연속(read3 간파)이 아닌 빠른 공 3구+ 부터 타이밍이 밀려 조급(늦을까 봐)
  const sameSpot3 = (run >= 2 && prev && prev.key === info.key && prev.h === course.h);
  if (tTag === "none" && fastRun >= 3 && !sameSpot3) {
    if (fastRun >= 4) { ctMul *= 0.97; qAdd -= 0.01; swingIn *= 1.06; tTag = "fast_rush4"; }
    else { ctMul *= 0.985; qAdd -= 0.006; swingIn *= 1.04; tTag = "fast_rush"; }
  }
  // ④ 승부 유인구 추격 — 존 바로 바깥(borderDist ≤ 0.22)의 높은 직구 · 바깥으로 빠지는 슬라이더 · 낮게 떨어지는 포크/체인지업/커브
  //    81차(v0.78): 압박(불리한 카운트 — 특히 0-2 최대 · 주자 많음/득점권 · 역전·동점 기회)에 비례해 더 잘 속는다
  //    3-0·3-1 타자 유리 카운트는 여유가 있으므로 OFF · 과중첩 방지 위해 최종 swingOut 은 1.55 상한
  if (!inZ && !(S.balls === 3 && S.strikes <= 1)) {
    const dxo = Math.max(ZONE.xL - px, px - ZONE.xR, 0), dyo = Math.max(ZONE.yB - py, py - ZONE.yT, 0);
    if (Math.hypot(dxo, dyo) <= AI_MIND_CHASE_BD) {
      const k2 = (S.strikes === 2);
      let ch = 0;
      if (fast && py > ZONE.yT) { ch = k2 ? 1.25 : 1.18; chaseTag = "high_fast"; }                                              // 높은 직구(포심·투심)
      else if (info.key === "sweeper" && (px < ZONE.xL || px > ZONE.xR)) { ch = k2 ? 1.30 : 1.22; chaseTag = "out_sweeper"; }   // 89차: 바깥으로 휩쓰는 스위퍼 — 배트가 끌려 나온다
      else if (info.key === "slider" && (px < ZONE.xL || px > ZONE.xR)) { ch = k2 ? 1.28 : 1.20; chaseTag = "out_slider"; }     // 바깥으로 빠지는 슬라이더
      else if ((info.key === "fork" || info.key === "change" || info.key === "curve") && py < ZONE.yB) { ch = k2 ? 1.30 : 1.22; chaseTag = "low_drop"; }  // 낮게 떨어지는 포크·체인지업·커브
      if (ch > 0) {
        let lever = ch;
        // 직전 공과 상하/좌우 반대(터널링)면 한 단계 더 속는다
        if (prev && ((prev.h === "high" && py < ZONE.yB) || (prev.h === "low" && py > ZONE.yT) || (prev.v === "in" && px > ZONE.xR) || (prev.v === "out" && px < ZONE.xL))) lever *= 1.06;
        // ① 불리한 카운트 — 쫓기는 2스트라이크에서 가장 강하게, 특히 0-2 최대
        if (k2) lever *= (S.balls === 0 ? 1.08 : (S.balls === 1 ? 1.04 : 1));
        // ② 주자 많을 때 — 득점권 또는 주자 2명+
        const runnerCount = S.bases ? ((S.bases[0] ? 1 : 0) + (S.bases[1] ? 1 : 0) + (S.bases[2] ? 1 : 0)) : 0;
        const rispOn = !!(S.bases && (S.bases[1] || S.bases[2]));
        if (rispOn && runnerCount >= 2) lever *= 1.14;
        else if (rispOn || runnerCount >= 2) lever *= 1.10;
        // ③ 역전/동점 기회 — 주자 출루 + 동점·1~3점 차 추격(또는 7회 이후 3점 차 이내)
        const diff = S.runs ? (battingTeam() === "away" ? S.runs.away - S.runs.home : S.runs.home - S.runs.away) : 0;
        if (runnerCount >= 1 && ((diff >= -3 && diff <= 0) || (S.inning >= 7 && Math.abs(diff) <= 3))) lever *= 1.12;
        swingOut *= lever;
      }
    }
  }
  if (swingOut > AI_MIND_SWINGOUT_CAP) swingOut = AI_MIND_SWINGOUT_CAP;

  // ⑤ 상황 판단 — 3-0 코너 지켜보기 · 2스트라이크 컨택 보호(커트/파울↑) · 3루 득점권 컨택·발사각
  let cd = 0;
  if (inZ) {
    const cx = (ZONE.xL + ZONE.xR) / 2, cy = (ZONE.yB + ZONE.yT) / 2;
    cd = Math.hypot((px - cx) / ((ZONE.xR - ZONE.xL) / 2), (py - cy) / ((ZONE.yT - ZONE.yB) / 2));
  }
  const takeZone = (S.balls === 3 && S.strikes === 0 && inZ && cd >= 0.45);
  const protect2k = (S.strikes === 2);
  let cutAdd = 0;
  if (protect2k) {
    ctMul *= 1.02;
    const edge = Math.min(px - ZONE.xL, ZONE.xR - px, py - ZONE.yB, ZONE.yT - py);
    cutAdd = (inZ && edge < 0.06) ? 0.06 : 0.025;
  }
  const risp3 = !!(S.bases && S.bases[2] && S.outs < 2);
  if (risp3) { ctMul *= 1.04; if (course.h !== "low") qAdd += 0.03; }

  return { st: st, key: key, hist: hist, atBat: st.atBat, app: app, inZ: inZ, course: course, fast: fast, kmh: kmh,
    run: run, memTag: memTag, guess: guess, kindHit: kindHit, courseHit: courseHit, courseOpp: courseOpp, gTag: gTag,
    tTag: tTag, fastRun: fastRun, chaseTag: chaseTag, takeZone: takeZone, protect2k: protect2k, risp3: risp3, cutAdd: cutAdd,
    ctMul: ctMul, qAdd: qAdd, swingIn: swingIn * swingInGuess, swingOut: swingOut };
}
function aiMindEnd(m, info, plan) {
  m.hist.push({ key: info.key, fast: m.fast, kmh: Math.round(m.kmh || 0), h: m.course.h, v: m.course.v, inZ: m.inZ, foul: !!(plan && plan.foul) });
  if (m.hist.length > AI_MIND_HIST_MAX) m.hist.shift();
  m.atBat.n++;
  m.st.last = { key: m.key, atBatN: m.atBat.n, course: m.course, guess: m.guess,
    hit: { kind: m.kindHit, course: m.courseHit, opp: m.courseOpp, tag: m.gTag },
    memTag: m.memTag, run: m.run, tunnel: m.tTag, fastRun: m.fastRun || 0, chase: m.chaseTag || "none", takeZone: m.takeZone, protect2k: m.protect2k, risp3: m.risp3,
    swingProb: m.spUsed != null ? m.spUsed : null, contactProb: m.ctUsed != null ? m.ctUsed : null,
    swing: !!(plan && plan.swing), contact: !!(plan && plan.contact), foul: !!(plan && plan.foul), q: (plan && plan.q != null) ? +plan.q.toFixed(4) : null };
}

// ── 84차(v0.81): 고교야구 리그 한정 AI 타자 현실 밸런스 (KBO·MLB·바로 한 판 0-diff) ──
//   고교 투수로 뛸 때 AI 타자의 삼진·헛스윙만 현실 고교 수준(10대 후반)으로 낮춘다 — 컨택 확률↑ · 2스트라이크 파울 커트 여유↑.
//   타구 질(q)·배럴·홈런 확률은 건드리지 않으므로 HR/PA 는 그대로 희귀하게 유지된다.
function hsAiBatterOn() { return !!(typeof S !== "undefined" && S.careerOn && S.career && S.career.league === "hs"); }
const HS_AI_CT_MUL = 1.30;   // 고교 AI 타자 컨택 확률 배수
const HS_AI_CUT_ADD = 0.04;  // 고교 AI 타자 2스트라이크 파울 커트 여유 가산

// AI batter decision, evaluated at release from the exact plate-crossing point
function decideAiBatter(info) {
  const mind = aiMindBegin(info);
  const plan = aiBatterDecideCore(info, mind);
  if (mind) aiMindEnd(mind, info, plan);
  return plan;
}
function aiBatterDecideCore(info, mind) {
  const px = info.px, py = info.py;
  const inZ = inZone(px, py);
  const dxOut = Math.max(ZONE.xL - px, px - ZONE.xR, 0);
  const dyOut = Math.max(ZONE.yB - py, py - ZONE.yT, 0);
  const borderDist = Math.hypot(dxOut, dyOut);
  const insideEdge = inZ ? Math.min(px - ZONE.xL, ZONE.xR - px, py - ZONE.yB, ZONE.yT - py) : 0;
  // 86차(v0.83): 존 중심 정규화 거리 cd — 0 = 존 한가운데(실투), 1 = 존 가장자리(모서리). 한가운데 실투 스윙 보정에 쓴다
  const _zcx = (ZONE.xL + ZONE.xR) / 2, _zcy = (ZONE.yB + ZONE.yT) / 2;
  const cd = Math.hypot((px - _zcx) / ((ZONE.xR - ZONE.xL) / 2), (py - _zcy) / ((ZONE.yT - ZONE.yB) / 2));
  // 타자 성향(초구 공략형/신중한 유형/적극 공격형/컨택형/장타형)을 볼카운트 성향에 곱한다
  const app = S.aiApproach || (S.aiApproach = approachForBatter(currentBatter()));
  const first = S.balls === 0 && S.strikes === 0;
  let swingProb;
  if (inZ) {
    // 46차(v0.44): AI 타자 존 안 스윙률 상향(0.60 → 0.68) — 루킹 삼진이 많아 KBO 25.8% · 고교 28.1% 로 높던 삼진율을 현실(20%대 초반)로
    swingProb = 0.68;
    if (first) swingProb = lerp(0.34, 0.76, app.aggro);          // 초구: 공략형은 먼저 방망이, 신중한 타자는 지켜본다
    else if (S.strikes === 2) swingProb = 0.90;
    else if (S.balls >= 3) swingProb = 0.78;
    else if (S.balls === 2 && S.strikes === 0) swingProb = 0.80;   // 2-0 유리한 카운트
    else if (S.balls === 2 && S.strikes === 1) swingProb = 0.74;
    else if (S.balls === 1 && S.strikes === 2) swingProb = 0.86;
    if (insideEdge < 0.045) swingProb -= 0.08;
    // 86차(v0.83): 투수가 존 한가운데로 몰린 실투를 던지면 AI 타자도 적극적으로 휘두른다 (사용자 "너무 정 가운데 같애 그러면 휘두르게 해줘")
    //   · 데드센터(cd <= 0.35): 거의 확실히 스윙 — 0-0 초구는 성향별 0.85~0.94, 그 외 카운트는 0.92~0.95(상한 clamp 0.95)
    //   · 중심 근접(0.35 < cd <= 0.58): 가장자리로 갈수록 매끄럽게 기존 확률로 되돌아간다 (cd 0.58 경계에서 정확히 기존값 = 계단 0)
    //   · 가장자리·코너(cd > 0.58): 완전 0-diff · 3-0 은 제외(기존 그린라이트/takeZone 규칙 유지) · 타구 질 q·contactProb 무변경
    if (!(S.balls === 3 && S.strikes === 0) && cd < 0.58) {
      const _mt = cd <= 0.35 ? 1 : (0.58 - cd) / (0.58 - 0.35);
      const _peak = first ? lerp(0.85, 0.94, app.aggro) : Math.max(swingProb + 0.24, 0.92);
      if (_peak > swingProb) swingProb += (_peak - swingProb) * _mt;
    }
  } else {
    // 46차(v0.44): AI 타자 유인구 추격 현실화 — 기존 0.13(너무 소극적) → 0.25 · 2스트라이크 경계 0.36/0.14 → 0.44/0.24
    //   · KBO 2.7% · MLB 0.6% 로 무너져 있던 볼넷률을 7~9% 대로 정상화(리그 존 비율이 낮은 고교는 더 적극적으로)
    const _zc = clamp(0.58 * leagueBrkMul(), 0.18, 0.96);
    const _chaseAdj = clamp(0.58 / _zc, 0.80, 1.30);
    swingProb = S.balls >= 3 ? 0.07 : 0.25 * _chaseAdj;
    if (S.balls < 3) {
      if (S.strikes === 2) swingProb = (borderDist < 0.12 ? 0.44 : 0.24) * _chaseAdj;   // 2스트라이크: 존 밖 경계 유인구에 배트가 나간다
      else if (borderDist < 0.06) swingProb += 0.08;
      if (info.grade === "miss" && borderDist < 0.22) swingProb += 0.10;  // 실투성 공
      swingProb *= 0.55 + app.chase * 0.9;                               // 호전성: 유인구를 따라 나가는 정도
      if (first) swingProb *= 0.55;                                       // 초구가 존을 벗어나면 대개 지켜본다
    }
  }
  if (info.sign && info.sign.both) swingProb *= 1.04;   // 22차: 사인 일치 + 코스 완벽 — 배트가 조금 더 따라 나온다
  if (mind) {
    if (mind.takeZone) swingProb *= 0.22;                        // 80차: 3-0 — 존 한가운데(cd<0.45)가 아니면 거의 지켜본다
    if (inZ && !mind.takeZone) swingProb *= mind.swingIn;        // 80차: 같은 공 간파·노림수 적중 → 방망이가 더 따라 나온다
    if (!inZ) swingProb *= mind.swingOut;                        // 80차: 완급·터널링에 속은 유인구 추격
  }
  if (!inZ && typeof careerSkillChaseMul === "function") swingProb *= careerSkillChaseMul(info.key);   // 89차(v0.86): p_vel_ride 「구위 압박」 포심·투심 유인구 추격 +6% (커리어+노드 시에만)
  if (!inZ && info.key === "sweeper") swingProb *= 1.14;   // 89차: 최종 보스 스위퍼 — 바깥으로 휘어 나가는 공에 배트가 끌려 나온다('바로 한 판'은 스위퍼 없음 = 0-diff)
  const spClamped = clamp(swingProb, 0.02, 0.95);
  if (mind) mind.spUsed = spClamped;
  if (Math.random() > spClamped) return { swing: false, inZ: inZ, borderDist: borderDist };

  let contactProb = 0.80;   // 46차: 0.76 → 0.80 (AI 헛스윙·삼진율 현실화)
  if (app.key === "contact") contactProb *= 1.06;
  else if (app.key === "power") contactProb *= 0.95;
  else if (app.key === "free") contactProb *= 0.98;
  if (info.grade === "perfect" || info.grade === "perfect+") contactProb *= 0.80;   // 84차: PERFECT+ 도 PERFECT 와 동일한 완벽 코스 취급
  else if (info.grade === "great") contactProb *= 0.90;
  else if (info.grade === "miss") contactProb *= 1.32;
  const fast = (info.key === "four" || info.key === "two");
  contactProb *= fast ? 1.05 : 0.92;
  if (info.key === "sweeper") contactProb *= 0.88;   // 89차(v0.86): 최종 보스 스위퍼 — 헛스윙 보정 (변화구 0.92 위에 추가 −12%, 직구 대비 최강 헛스윙 · '바로 한 판'은 스위퍼 없음 = 0-diff)
  // 83차(v0.80): 커리어 투수 아키타입 기본 패시브 — fireballer 「묵직한 구위」 포심·투심 헛스윙 +2% · breaker 「날카로운 각도」 변화구 헛스윙 +3% ('바로 한 판' 0-diff)
  if (fast) contactProb *= (typeof careerArchHeatMul === "function") ? careerArchHeatMul() : 1;
  else contactProb *= (typeof careerArchBreakWhiffMul === "function") ? careerArchBreakWhiffMul() : 1;
  if (fast && typeof careerSkillHeatMul === "function") contactProb *= careerSkillHeatMul(info.key);   // 85차(v0.82): p_vel_gold 「하이 라이저」 포심·투심 헛스윙 소폭↑ (×0.98 · 커리어+노드 시에만) → 87차(v0.84): 헛스윙 +6% (contactProb ×0.94 · 커리어+노드 시에만)
  if (inZ) { if (insideEdge < 0.05) contactProb *= 0.88; }
  else contactProb *= borderDist < 0.08 ? 0.70 : 0.50;
  if (S.strikes === 2) contactProb *= 0.95;
  if (info.kmh >= 148) contactProb *= 0.96;
  // 6차: 커리어 KBO — 상대 스타 타자 스텟을 소폭 반영 (바로 한 판은 _sb=null → 0)
  const _sb = (S.careerOn && S.career && S.career.league === "kbo" && typeof careerStarBatScalars === "function") ? careerStarBatScalars(currentBatter()) : null;
  if (_sb) contactProb *= _sb.contact;
  const _lc = leagueContactMul();   // 15차: 리그별 상대 타자 컨택(고교 0.85 · KBO 1.00 · MLB 1.12)
  // 46차(v0.44): AI 타자 헛스윙·삼진율 정상화 — 15차의 리그 컨택 배율을 contactProb 에는 10% 폭으로만 반영
  //   (종전 hs 0.85 → 삼진 27.5% · MLB 1.12 → 17.3% 로 역방향으로 벌어져 있던 것을 hs 0.985 · KBO 1.000 · MLB 1.012 로 완화)
  //   · q(타구 질) 쪽 `(lc - 1) * 0.45` 와 pow 반영은 그대로 → 리그 격차는 유지
  contactProb *= 0.90 + 0.10 * _lc;
  // 47차(v0.45): 볼넷률이 오르면 타석 종료가 볼넷으로 빠져 K% 가 함께 내려간다 — MLB(_lc 1.12)는 압축된 컨택 배율 위에 0.94 를 한 번 더 곱해
  //   K% 18~26% 대역(실측 18.55%)을 지킨다. 고교 0.985 · KBO 1.000 은 46차 그대로(0-diff).
  if (_lc > 1) contactProb *= 0.94;
  // 22차: 포수 사인 일치 + 코스 완벽 → 헛스윙/약한 타구 유도 소폭 보정(컨택 확률 ↓)
  // 43차(사용자 "포수 사인에 던졌을때도 쳐지게 해줘"): 사인 일치 시 타자가 거의 못 치던 것을 완화 — 0.89→0.97 · 0.95→0.99
  if (info.sign) {
    if (info.sign.both) contactProb *= 0.97;
    else if (info.sign.pitch || info.sign.course) contactProb *= 0.99;
  }
  if (mind) contactProb *= mind.ctMul;   // 80차: 기억·노림수·터널링·상황 판단 보정
  if (hsAiBatterOn()) contactProb *= HS_AI_CT_MUL;   // 84차: 고교 한정 AI 컨택 상향 — 삼진·헛스윙 축소 · 홈런·장타 확률은 그대로
  contactProb = clamp(contactProb, 0.12, 0.93);
  if (mind) mind.ctUsed = contactProb;
  if (Math.random() > contactProb) return { swing: true, contact: false, inZ: inZ, foul: false };

  let q;
  if (info.grade === "miss") q = 0.76 + Math.random() * 0.24;
  else if (info.grade === "good") q = 0.34 + Math.random() * 0.44;
  else if (info.grade === "great") q = 0.15 + Math.random() * 0.45;
  else q = 0.04 + Math.random() * 0.36;
  if (inZ) {
    q += 0.14 * (1 - Math.min(1, cd));   // cd 는 86차부터 함수 상단에서 공용 계산(수식·값 동일)
    if (fast) q += 0.04;
    if (app.key === "power") q += 0.05;
    if (_sb) q += _sb.pow;
    q += (_lc - 1) * 0.45;   // 15차: 리그별 상대 타자 컨택(MLB +0.054 · 고교 −0.0675)
  }
  if (info.sign && info.sign.both) q *= 0.96;   // 22차: 사인·코스 일치 시 약한 타구 유도(타구 질 ↓) · 43차: 0.84 → 0.96 완화
  if (mind) q += mind.qAdd;                     // 80차: 간파·노림수 적중 + / 역수·터널링 −
  if (typeof careerSkillAiQAdd === "function") q += careerSkillAiQAdd(info.key);   // 89차(v0.86): p_vel_gold 「하이 라이저」 포심·투심 타구 질 −8% · p_four_rise·p_vel_tunnel·p_vel_two 등 직구 타구 질 보정(커리어+노드 시에만)
  if (info.key === "sweeper") q -= 0.06;   // 89차(v0.86): 스위퍼 정타 억제 — 접촉해도 타구 질 −6%
  q = clamp(q, 0, 1);
  if (!inZ) return { swing: true, contact: true, foul: true, q: q, inZ: false };
  const cut = (mind ? mind.cutAdd : 0) + ((hsAiBatterOn() && S.strikes === 2) ? HS_AI_CUT_ADD : 0);   // 80차: 2스트라이크 컨택 보호 — 존 경계 커트/파울 확률 ↑ · 84차: 고교 한정 2스트라이크 커트 여유 +0.04
  if (q < 0.4 && Math.random() < 0.32 + cut) return { swing: true, contact: true, foul: true, q: q, inZ: true };
  if (Math.random() < 0.06 + cut * 0.6) return { swing: true, contact: true, foul: true, q: q, inZ: true };
  return { swing: true, contact: true, foul: false, q: q, inZ: true };
}

// ─────────────────────────────────────────────────────────────
// Zone helpers
// ─────────────────────────────────────────────────────────────
function inZone(px, py) {
  return px >= ZONE.xL && px <= ZONE.xR && py >= ZONE.yB && py <= ZONE.yT;
}
function zoneCell(px, py) {
  if (!inZone(px, py)) return -1;
  const w = (ZONE.xR - ZONE.xL) / 3, h = (ZONE.yT - ZONE.yB) / 3;
  const col = px < ZONE.xL + w ? 0 : (px < ZONE.xL + 2 * w ? 1 : 2);
  const row = py > ZONE.yB + 2 * h ? 0 : (py > ZONE.yB + h ? 1 : 2);
  return row * 3 + col;
}
// 8차 후속: 투구 예측 교차점(플레이트 평면 X/Y)은 투구가 떠난 순간 한 번만 확정해 S.pitchInfo.crossX/crossY 에 고정한다.
//   (속도·가속도가 일정한 투구 궤적이라 첫 계산값이 곧 실제 교차점 — 매 프레임 재예측하던 값의 미세한 흔들림을 없앰)
function predictCross() {
  const b = S.ball, info = S.pitchInfo;
  if (info && info.crossX != null) {
    return { px: info.crossX, py: info.crossY, t: (b.z - PLATE_Z) / Math.max(0.1, -b.vz) };
  }
  const t = (b.z - PLATE_Z) / Math.max(0.1, -b.vz);
  // works for both signs of t: extrapolates forward before the plate AND back-extrapolates to the plate plane for late swings
  const px = b.x + b.vx * t + 0.5 * b.ax * t * t, py = b.y + b.vy * t + 0.5 * b.ay * t * t;
  if (info && S.phase === "pitch") { info.crossX = px; info.crossY = py; }
  return { px: px, py: py, t: t };
}
// 29차: ABS 판정용 정확한 플레이트 통과점 — 프레임 스텝이 플레이트를 지나친 뒤(최대 0.6m)라도
//   일정 가속도 궤적을 그 시간만큼 되돌려 계산한다(커브·포크처럼 낙차가 큰 구종도 조준점을 정확히 통과).
function pitchCrossPointAt(b) {
  const back = (PLATE_Z - b.z) / ((b.vz < -0.1) ? b.vz : -0.1);   // 음수 = 지금 위치에서 플레이트까지 되돌아가는 시간
  return { x: b.x + b.vx * back + 0.5 * b.ax * back * back, y: b.y + b.vy * back + 0.5 * b.ay * back * back };
}
// shared timing windows — the visual ring and the swing judgment read the exact same numbers
function swingWindows(guessHit, inZ) {
  // 40차(v0.38) 사용자 "좀 치기 쉽게" — 컨택 창을 넓혀 헛스윙을 줄인다(존 안 0.175→0.215 · 보더라인 0.125→0.155 · GOOD/GREAT/PERFECT 도 소폭 확대)
  let wPerf = 0.048, wGreat = 0.082, wGood = 0.128, wContact = inZ ? 0.215 : 0.155;
  if (guessHit) { wContact += 0.025; wGood += 0.012; }
  // 7차: 커리어 하이라이트 내 타석에서만 선구안(eye)이 타이밍 창을 소폭 보정 (기준 60 = ×1.00 · 바로 한 판 ×1.000)
  if (hlBatOn()) {
    const em = hlStatMul("eye");
    wPerf *= em; wGreat *= em; wGood *= em; wContact *= em;
  }
  // 85차(v0.82): d_eye_2 「풀카운트 장인」 — 2스트라이크(2S·3-2) 타이밍 창 ×1.04 (커리어 + 노드 보유 시에만) → 87차(v0.84): +10% (×1.10)
  if (S.strikes === 2 && typeof careerSkillFullCountMul === "function") { const _fm = careerSkillFullCountMul(); wPerf *= _fm; wGreat *= _fm; wGood *= _fm; wContact *= _fm; }
  // 89차(v0.86): d_pow_first 「초구 킬러」 — 0-0 초구 타이밍 창 +8% (커리어+노드 시에만 · '바로 한 판' 0-diff)
  if (typeof careerSkillFirstPitchWinMul === "function") { const _fp = careerSkillFirstPitchWinMul(); if (_fp !== 1) { wPerf *= _fp; wGreat *= _fp; wGood *= _fp; wContact *= _fp; } }
  return { wPerf: wPerf, wGreat: wGreat, wGood: wGood, wContact: wContact };
}

// ─────────────────────────────────────────────────────────────
// User input handlers
// ─────────────────────────────────────────────────────────────
function onFieldTap(x, y) {
  if (S.paused) return;
  if (S.phase === "over" || S.phase === "break" || S.phase === "dead") return;
  if (S.mode === "bat") {
    if (S.phase === "pitch") judgeUserSwing();
  } else if (isPitchCtrl()) {
    // 23차: aim 단계에서는 화면 탭으로 조준점을 옮기지 않는다 — 캔버스 드래그(setAimByDrag)의 상대 이동으로만 조준
    //   (탭 한 번에 조준점이 손가락 쪽으로 튀거나 존·포수 사인·궤적을 가리던 문제 제거 · 게이지 탭 판정은 그대로)
    if (S.phase === "gauge") resolveGaugeTap();
  }
}
function onActionBtn() {
  if (S.paused) return;
  if (S.phase === "over" || S.phase === "break" || S.phase === "dead") return;
  if (S.mode === "bat") {
    if (S.phase === "pitch") judgeUserSwing();
  } else if (isPitchCtrl()) {
    if (S.phase === "aim") startGauge();
    else if (S.phase === "gauge") resolveGaugeTap();
  }
}

function judgeUserSwing() {
  if (S.mode !== "bat" || S.phase !== "pitch" || S.userSwung) return;
  if (!S.pitchInfo) return;
  const b = S.ball;
  const tRem = (b.z - PLATE_Z) / Math.abs(b.vz);
  if (tRem < -0.22) return; // way past the mitt — the pitch is already resolved
  S.userSwung = true;
  S.batSwing = 1;
  S.batRecover = 0;
  // swing clock: reach the flush-contact keyframe (raw 0.458 → swProg 0.42) exactly when the bat meets the ball
  const contactDelay = Math.max(0, tRem - 0.012);
  S.swingToContact = contactDelay > 0.012 ? contactDelay : 0;
  // 경쾌한 스윙 템포: 컨택 전 속도를 [1.9, 3.6]/s로 제한해 컨택까지 0.13~0.24초(실제 야구 스윙 템포)로 빠르게 휘두른다.
  // (임팩트 순간 startBattedBall이 배트를 컨택 키프레임 0.542로 스냅하고 판정은 tRem으로 따로 하므로 컨택 정확도와 무관)
  S.swingRate = S.swingToContact > 0 ? clamp(0.458 / S.swingToContact, 1.9, 3.6) : 3.6;
  // remember where this pitch will be when the barrel reaches the contact keyframe, so the swing is aimed at that ball
  S.swingAim = {
    x: b.x + b.vx * contactDelay + 0.5 * b.ax * contactDelay * contactDelay,
    y: b.y + b.vy * contactDelay + 0.5 * b.ay * contactDelay * contactDelay,
    z: b.z + b.vz * contactDelay
  };
  playSound("whoosh");
  buzz(10);
  const cr = predictCross();
  const px = cr.px, py = cr.py;
  const inZ = inZone(px, py);
  const guessHit = isGuessHit(px, py);
  const type = "normal";
  const wins = swingWindows(guessHit, inZ);
  const wPerf = wins.wPerf, wGreat = wins.wGreat, wGood = wins.wGood, wContact = wins.wContact;
  const a = Math.abs(tRem);
  let grade, quality;
  if (a <= wPerf) { grade = "PERFECT"; quality = 1.0; }
  else if (a <= wGreat) { grade = "GREAT"; quality = 0.86; }
  else if (a <= wGood) { grade = "GOOD"; quality = 0.62; }
  else if (a <= wContact) { grade = tRem > 0 ? "EARLY" : "LATE"; quality = 0.32; }
  else { grade = "MISS"; quality = 0; }
  S.swingResult = { grade: grade, quality: quality, tErr: tRem, inZ: inZ, px: px, py: py, guessHit: guessHit, type: type };
  if (S.st) { S.st.swings++; S.st.grades[grade] = (S.st.grades[grade] || 0) + 1; if (inZ) S.st.swingIn++; else S.st.swingOut++; }

  if (grade === "MISS") {
    S.whiffPending = true;
    if (typeof careerXpEvent === "function") careerXpEvent(inZ ? "swing_miss" : "chase_ball");
    showCallout("헛스윙!", tRem > 0 ? "EARLY · 너무 빨랐어요" : "LATE · 너무 늦었어요", "#ff6b6b", 800);
    if (S.pitchInfo && S.pitchInfo.crossed) after(0.04, resolveWhiffIfPending);
    return;
  }
  if (!inZ) {
    const dxOut = Math.max(ZONE.xL - px, px - ZONE.xR, 0);
    const dyOut = Math.max(ZONE.yB - py, py - ZONE.yT, 0);
    const outDist = Math.hypot(dxOut, dyOut);
    const _zoneEye = hlBatOn() ? hlStatMul("eye") : 1;   // 7차→8차: 커리어 하이라이트 타석 — 선구안 존 경계 보정(커브)
    const _zoneEyeA = _zoneEye * ((typeof careerArchOn === "function" && careerArchOn("tablesetter")) ? 1.02 : 1) * ((typeof careerSkillContactEdgeMul === "function") ? careerSkillContactEdgeMul() : 1) * ((typeof careerSkillBadBallMul === "function") ? careerSkillBadBallMul() : 1);   // 83차: tablesetter 「끈질긴 눈」 +2% · 87차: d_con_gold 「안타 제조기」 존 경계 파울 커트 +10% · 89차: d_con_bad 「배드볼 히터」 커트 폭 +8%(커리어+노드 시에만)
    if (outDist > 0.10 * _zoneEyeA) {   // 40차: 보더라인 허용 폭 0.08→0.10 (그보다 먼 볼은 여전히 헛스윙)
      S.whiffPending = true;
      if (typeof careerXpEvent === "function") careerXpEvent("chase_ball");
      showCallout("헛스윙!", "존에서 너무 먼 볼", "#ff6b6b", 800);
      if (S.pitchInfo && S.pitchInfo.crossed) after(0.04, resolveWhiffIfPending);
      return;
    }
    // borderline pitch just outside the corner → foul
    showCallout(grade, guessHit ? "게스 적중!" : "보더라인 · 파울", gradeColor(grade), 800);
    if (typeof careerXpEvent === "function") careerXpEvent("foul_cut");
    const params = makeBattedBall({ q: 0.25, type: type, inZone: false, guessHit: false, tErr: tRem, px: px, py: py, forceFoul: true });
    params.foulContact = true; params.cx = px; params.cy = py;
    scheduleContact(tRem, params);
    return;
  }
  // 7차: 커리어 하이라이트 내 타석 — 컨택(con)이 스위트스팟 여유(q 가산·약타구 파울 확률)에 소폭 반영
  const _conShift = hlConQShift();
  // 83차(v0.80): 아키타입 기본 패시브 — cleanup 「클린업의 위압감」 장타 질 q +0.02 · tablesetter 「끈질긴 눈」 존 경계(0.06m) 컨택 q +0.02 (커리어 경기 한정 · '바로 한 판' 0-diff)
  let _archQ = 0;
  if (typeof careerArchOn === "function") {
    if (careerArchOn("cleanup")) _archQ += 0.02;
    if (careerArchOn("tablesetter") && Math.min(px - ZONE.xL, ZONE.xR - px, py - ZONE.yB, ZONE.yT - py) < 0.06) _archQ += 0.02;
  }
  // 85차(v0.82): 스킬 트리 패시브 — d_con_gold 「안타 제조기」 존 경계 컨택 +0.03 · d_pow_gold 「클러치 거포」 득점권 장타 q +0.03 → 87차(v0.84): 각 +0.10 (+10%)
  if (typeof careerSkillOn === "function") {
    if (careerSkillOn("d_con_gold") && Math.min(px - ZONE.xL, ZONE.xR - px, py - ZONE.yB, ZONE.yT - py) < 0.06) _archQ += 0.10;
    if (careerSkillOn("d_pow_gold") && quality >= 0.62 && S.bases && (S.bases[1] || S.bases[2])) _archQ += 0.10;
  }
  const q = clamp(quality + (guessHit ? 0.06 : 0) + _conShift + _archQ, 0, 1.05);
  let forceFoul = false;
  // 40차: 약타구(q<0.4) 파울 확률 0.42→0.24 — 파울 도배 대신 인플레이 땅볼/뜬공 아웃이 실제로 나오게
  if (q < 0.4 && Math.random() < 0.24 / (1 + _conShift * 2.2)) forceFoul = true;
  // 20차: 실시간 스텟 XP — 파울 커트 / 정타(PERFECT·GREAT·GOOD) 이벤트
  if (typeof careerXpEvent === "function") careerXpEvent(forceFoul ? "foul_cut" : (grade === "PERFECT" ? "perfect_contact" : (grade === "GREAT" ? "great_contact" : "good_contact")));
  showCallout(grade + (guessHit ? " · 적중!" : ""), guessHit ? "게스 적중 보너스!" : "타이밍 타격", gradeColor(grade), 800);
  if (grade === "PERFECT") buzz([20, 20, 30]);
  const params = makeBattedBall({ q: q, type: type, inZone: true, guessHit: guessHit, tErr: tRem, px: px, py: py, forceFoul: forceFoul });
  params.cx = px; params.cy = py;
  S.points += grade === "PERFECT" ? 40 : (grade === "GREAT" ? 25 : 12);
  scheduleContact(tRem, params);
}

function scheduleContact(tRem, params) {
  S.pendingContact = params;
  S.whiffPending = false;
  const delay = Math.max(0, tRem - 0.012);
  if (delay <= 0.002) { launchPendingContact(); return; }
  after(delay, () => { if (S.phase === "pitch" && S.pendingContact === params) launchPendingContact(); });
}
function launchPendingContact() {
  if (S.phase !== "pitch" || !S.pendingContact) return;
  const p = S.pendingContact; S.pendingContact = null;
  startBattedBall(p);
}
function resolveWhiffIfPending() {
  if (S.phase !== "pitch" || !S.whiffPending || S.pendingContact) return;
  S.whiffPending = false;
  const sr = S.swingResult;
  resolveStrike("헛스윙!", sr ? (sr.tErr > 0 ? "EARLY · 타이밍이 빨랐어요" : "LATE · 타이밍이 늦었어요") : null);
}

// 46차(v0.44): AI 타석 전용 타구 모델 (type === "ai" · inZone) — 사용자 "라이브 AI 타율·MLB 홈런 비율 현실로"
//   decideAiBatter 가 만든 q(타구 질: 컨택·파워 스텟, 리그 컨택/파워, 투구 등급이 이미 반영)를
//   리그별 현실 타구 분포(약한 땅볼·땅볼 아웃·내야 관통·블룹·라인드라이브 · 2루타 · 뜬공 아웃 · 팝업 · 홈런)로 매핑한다.
//   · 반환 exit·launch·spray 는 최종 물리 단위(startBattedBall 에 그대로 전달되는 값)
//   · tmp/task46/sweepmap.json (exit × launch × spray × 3리그 → 실제 수비 처리) 실측으로 각 구간을 보정
//   · 유저 수동 타격(type !== "ai")은 이 함수를 호출하지 않는다 → 0-diff
//   · 리그 계수(고교 < KBO < MLB): HR 가중 0.066/0.170/0.160 · 2루타 가중 0.27/0.25/0.21 · 라인드라이브 기저 0.10/0.055/0.012
function aiBattedBall(q) {
  const t = clamp((q - 0.25) / 0.75, 0, 1);
  const lgk = (typeof leagueCfg === "function" && leagueCfg()) ? leagueCfg().key : "kbo";   // 바로 한 판(null)은 KBO 와 동일
  const hrK = lgk === "hs" ? 0.066 : (lgk === "mlb" ? 0.160 : 0.170);
  const b2K = lgk === "hs" ? 0.270 : (lgk === "mlb" ? 0.210 : 0.250);
  const ldK = lgk === "hs" ? 0.100 : (lgk === "mlb" ? 0.012 : 0.055);
  const wHr = hrK * Math.pow(t, 2.2);
  const w2b = b2K * Math.pow(t, 1.5);
  const wLd = ldK + 0.15 * t;
  const wBlp = 0.085 - 0.03 * t;
  const wGbh = 0.035 + 0.02 * t;
  const wFly = 0.18 + 0.30 * t;
  const wPop = 0.14 - 0.09 * t;
  const wOut = Math.max(0.02, 1 - (wHr + w2b + wLd + wBlp + wGbh + wFly + wPop));
  const wGbo = wOut * 0.72, wWeak = wOut * 0.28;
  let r = Math.random() * (wHr + w2b + wLd + wBlp + wGbh + wFly + wPop + wGbo + wWeak);
  let sp = clamp(gauss() * 28, -25, 25);   // 기본 좌우 분산(sd 14°)
  let ex, la;
  if ((r -= wHr) < 0) {
    ex = 58 + Math.random() * 3; la = 22 + Math.random() * 12; sp = clamp(gauss() * 28, -22, 22);
  } else if ((r -= w2b) < 0) {
    ex = 48 + Math.random() * 6; la = 11 + Math.random() * 4; sp = (Math.random() < 0.5 ? -1 : 1) * (32 + Math.random() * 5);
  } else if ((r -= wLd) < 0) {
    ex = 43 + Math.random() * 5; la = 10 + Math.random() * 4; sp = clamp(gauss() * 24, -25, 25);
  } else if ((r -= wBlp) < 0) {
    ex = 37 + Math.random() * 3; la = 20 + Math.random() * 10; sp = clamp(gauss() * 20, -20, 20);
  } else if ((r -= wGbh) < 0) {
    ex = 45 + Math.random() * 5; la = -8 + Math.random() * 8; sp = (Math.random() < 0.5 ? -1 : 1) * (16 + Math.random() * 14);
  } else if ((r -= wFly) < 0) {
    ex = 44 + Math.random() * 9; la = 24 + Math.random() * 14; sp = clamp(gauss() * 28, -25, 25);
  } else if ((r -= wPop) < 0) {
    ex = 30 + Math.random() * 4; la = 40 + Math.random() * 15; sp = clamp(gauss() * 30, -25, 25);
  } else if ((r -= wGbo) < 0) {
    // 69차: 46차의 '마운드 정면(pcP) 억지 분기' 제거 — 투수가 수비할 수 있을 만한 타구를 일부러 만들지 않는다.
    //   기본 좌우 분산(sd 14° = gauss()*28 · gauss() 는 균등 3개 합이라 sd 0.5)의 자연 정규분포 그대로 ±25° 안에서 뽑는다.
    ex = 34 + Math.random() * 4; la = -6 + Math.random() * 8;
    sp = clamp(gauss() * 28, -25, 25);
  } else {
    ex = 34 + Math.random() * 2; la = -8 + Math.random() * 10;
    sp = clamp(gauss() * 28, -24, 24);
  }
  return { exit: ex, launch: la, spray: sp };
}

function makeBattedBall(opts) {
  const q = opts.q, type = opts.type, inZ = opts.inZone, guessHit = opts.guessHit, tErr = opts.tErr || 0, px = opts.px || 0;
  const pyv = opts.py != null ? opts.py : 0.9;
  const pbias = clamp((pyv - 0.9) * 14, -7, 7);
  let exit, launch, _aiSpray = null, _aiModeled = false;
  const _ai = (type === "ai");   // 40차: AI 타격(type==="ai")은 이번 밸런스 변경에서 100% 제외 — 기존 그대로
  const barrel = inZ && (_ai ? q >= 0.90 : q >= 0.84);
  const _hlDisp = (hlBatOn() && type !== "ai") ? hlConSpread() : 1;   // 8차 후속: 커리어 하이라이트 타석 — con 낮으면 발사각·방향 분산 확대(정타여도 야수 정면·뜬공 아웃 증가) · 바로 한 판 = 1.000
  // 13차: 커리어 하이라이트 타석 — con 낮을 때의 발사각 보정은 ± 분산(평균 0)으로만 쓴다. 예전엔 +14~18° 일방 상승이라
  //   맞히는 공 대부분이 뜬공·팝업이 됐다. 저스텟 난이도는 타이밍 창(eye)·출구속도(pow)·분산(disp)이 그대로 유지한다. 바로 한 판 = 0
  const _hlLift = ((hlBatOn() && type !== "ai") ? hlConLift() * (Math.random() * 2 - 1) : 0);
  let gapSpray = null;   // 40차: 갭 라인드라이브·땅볼 아웃 전용 방향(실측 갭 ±8~±18° · 내야 처리권 ±3~±22°) — null 이면 기존 spray 공식
  if (_ai && inZ) {
    // 46차: AI 타석 전용 타구 모델(최종 물리 단위) → 아래 일반 분기·1.54 배율을 건너뛰도록 raw 로 환산
    const _m = aiBattedBall(q);
    exit = _m.exit / 1.54; launch = _m.launch; _aiSpray = _m.spray; _aiModeled = true;
  } else if (!inZ) {
    exit = 16 + Math.random() * 11;
    launch = -8 + Math.random() * 56;
  } else if (barrel) {
    const bq = clamp((q - 0.84) / 0.21, 0, 1);
    // 40차: GREAT/PERFECT 배럴 정타 — 좌중간·우중간 갭을 가르는 강한 라인드라이브 비중 확대 → 2루타↑ · 홈런은 늘리지 않는다
    //   실전 엔진 스윕 실측: CF 0° · 코너 외야수 ±26.6° 라서 진짜 갭은 ±8~±18° · 그 방향에서 raw exit 32~36 · launch 11~17° 가 2루타 62% · 홈런 0% (brief 의 34.5~40.5·±16~30 은 엔진에서 뜬공/홈런으로 확인되어 실측 2루타 구간으로 보정)
    //   남은 확률은 기존 배럴 분포(높은 발사각·최고 구속 포함) 그대로 — 홈런 비율은 기존 이하 유지
    if (!_ai && Math.random() < 0.24) {
      gapSpray = (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 10);
      exit = 32.0 + Math.random() * 4.0;
      launch = 11.0 + Math.random() * 6.0;
    } else {
      exit = 29.8 + Math.pow(Math.random(), 3.0) * 9.0 * (0.62 + 0.38 * bq) + bq * 2.2;
      launch = 15.3 + 4.5837 + (Math.pow(Math.random(), 1.4) - 0.4167) * _hlDisp * 11.0 + pbias * 0.8 + (bq - 0.5) * 2.4 + _hlLift;
    }
  } else if (!_ai && q < 0.52) {
    // 40차: 타이밍 어긋난 약타구(EARLY/LATE 등 q<0.52 비배럴) — 두 갈래로 명확히: 땅볼 아웃 55% / 뜬공·팝업 아웃 45%
    //   땅볼: launch -10°~+5° · exit 21~27 m/s(스윕 OUT 94%) · 내야수가 처리할 수 있는 방향 ±3~±22°
    //   뜬공: launch +36°~+58° · exit 27~31 m/s(스윕 FLY 99%) · 야수 정면으로 여유 있게 포구
    if (Math.random() < 0.55) {
      exit = 21.0 + Math.random() * 6.0;
      launch = -10.0 + Math.random() * 15.0;
      gapSpray = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 19);
    } else {
      exit = 27.0 + Math.random() * 4.0;
      launch = 36.0 + Math.random() * 22.0;
      gapSpray = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 24);
    }
  } else {
    // GOOD/EARLY/LATE: line drives, grounders and flares — mostly 40–80m in play, not automatic popups
    // 비배럴 타구는 담장을 넘지 않도록 상한을 살짝 낮춰(구 q=0.8 exit 58.8→56.0) 배럴 정타만 홈런이 되게 한다
    const qc = clamp(q, 0, 1);
    exit = 27.0 + Math.pow(qc, 0.9) * 11.2;
    launch = -1.0 + qc * 17.5 + (Math.random() - 0.5) * 17.0 * _hlDisp + pbias + _hlLift;
  }
  if (type === "power") {
    if (barrel) { launch += 1.5; exit *= 1.03; }
    else { exit *= 1.08; launch += 4.5; }
  } else if (type === "contact") {
    exit *= 0.94; launch -= 4.5;
  } else if (type === "ai" && !_aiModeled) {
    exit *= 0.99 * leaguePowerMul();   // 4차: 리그별 AI 타자 파워(고교 ×0.90 · MLB ×1.06 · 바로 한 판 ×1.00)
  }
  if (guessHit) { exit *= 1.03; launch += 1.2; }
  exit *= 1.54;
  if (hlBatOn() && type !== "ai") exit *= hlStatMul("pow");   // 7차→8차: 커리어 하이라이트 타석 — 파워(pow) 커브가 출구속도에 반영(45 ×0.76 · 75 ×1.00 · 90 ×1.09)
  if (!_ai && inZ && !opts.forceFoul && !opts.foulContact && typeof careerSkillExitMul === "function") { const _em = careerSkillExitMul(); if (_em !== 1) exit *= _em; }   // 89차(v0.86): d_pow_exit 「배럴 강타」 타구 속도 +3%(커리어+노드 시에만)
  launch = clamp(launch, -18, 62);
  // 89차(v0.86): d_pow_launch 「발사각 마스터」 타구 발사각 +3° · d_spd_infield 「내야 안타 스페셜」 땅볼(launch < 10°) 타구 속도 +4% (커리어+노드 시에만 · '바로 한 판' 0-diff)
  if (!_ai && inZ && !opts.forceFoul && !opts.foulContact) {
    if (typeof careerSkillLaunchAdd === "function") { const _la = careerSkillLaunchAdd(); if (_la) launch = clamp(launch + _la, -18, 62); }
    if (launch < 10 && typeof careerSkillGroundExitMul === "function") { const _ge = careerSkillGroundExitMul(); if (_ge !== 1) exit *= _ge; }
  }
  let spray;
  if (_aiSpray != null) {
    spray = _aiSpray;   // 46차: AI 타구 모델이 정한 방향(각 구간 실측 보정)
  } else if (!inZ) {
    const sign = px >= 0 ? 1 : -1;
    spray = sign * (48 + Math.random() * 20);
  } else if (opts.forceFoul) {
    const sign = Math.random() < 0.5 ? -1 : 1;
    spray = sign * (47 + Math.random() * 16);
  } else if (gapSpray != null) {
    spray = clamp(gapSpray + (Math.random() - 0.5) * 4, -42, 42);   // 40차: 갭 라인드라이브(±8~±18°) · 땅볼(내야 처리권 ±3~±22°) · 뜬공(±1~±25°) 고정 방향
  } else {
    const sprayBase = clamp(-tErr * 110 + (px / ZONE.xR) * -10, -30, 30);
    spray = clamp(sprayBase + (Math.random() - 0.5) * (34 - clamp(q, 0, 1) * 8) * _hlDisp, -42, 42);
  }
  // 87차(v0.84): d_pow_oppo 「밀어치기 장인」 — 반대 방향(오른쪽, spray ≥ 6°) 타구 질 q +0.08 (+8%) · 89차(v0.86): d_pow_pull 「당겨치기 강타」 — 당겨친 방향(spray ≤ −6°)도 q +0.08 (+8%)
  if (!_ai && inZ && !opts.forceFoul && !opts.foulContact) {
    let _sideQ = 0;
    if (spray >= 6 && typeof careerSkillOppoOn === "function" && careerSkillOppoOn()) _sideQ += 0.08;
    if (spray <= -6 && typeof careerSkillPullOn === "function" && careerSkillPullOn()) _sideQ += 0.08;
    if (_sideQ > 0) {
      const _q0 = clamp(q, 0, 1), _q1 = clamp(q + _sideQ, 0, 1);
      exit *= (27.0 + Math.pow(_q1, 0.9) * 11.2) / (27.0 + Math.pow(_q0, 0.9) * 11.2);
      launch = clamp(launch + (_q1 - _q0) * 17.5, -18, 62);
    }
  }
  if (S.mode === "rtts" && inZ && !opts.forceFoul && !opts.foulContact) {
    const rb = rttsBiasHit(exit, launch, spray, q, barrel);
    exit = rb.exit; launch = rb.launch; spray = rb.spray;
  }
  return { exit: exit, launch: launch, spray: spray, foulContact: !inZ || !!opts.forceFoul, barrel: inZ && barrel };
}

function leadPoint(baseIdx) {
  const from = BASE_POS[baseIdx];
  const to = baseIdx === 3 ? HOME_POS : BASE_POS[baseIdx + 1];
  const dx = to.x - from.x, dz = to.z - from.z; const d = Math.hypot(dx, dz) || 1;
  const L = 2.1;
  return { x: from.x + dx / d * L, z: from.z + dz / d * L };
}

// 낮은 라인드라이브(원바운드 포함): 내야 다이빙 스톱 대신 자세를 낮추고 기다렸다가 포구→송구.
// 진짜 땅볼(launch < 4)의 옆으로 벗어난 다이빙 스톱은 그대로 허용한다.
function isLowLineDrive(play) { return !!play && play.launch >= 4 && play.launch <= 15; }

// 15차: 타구 비행 정밀 시뮬 — updatePlay의 공중 물리(공기저항 0.75^dt + 스핀 항력 SPIN_KD + 마그누스 SPIN_KM + 중력 1.65g)를
//   그대로 복제한다(기존 predictHR은 스핀을 무시해 워닝트랙 뜬공·플라이 아웃을 홈런으로 오판 → 엉뚱한 빠던이 나왔다).
function simulateBattedFlight(start, simDt) {
  const dt = simDt || (1 / 60);
  const sb = { x: start.x, y: start.y, z: start.z, vx: start.vx, vy: start.vy, vz: start.vz,
    backSpin: start.backSpin || 0, sideSpin: start.sideSpin || 0, wx: 0, wy: 0, wz: 0 };
  let crossed = false, crossH = -99, crossX = 0, crossZ = 0, landDist = 0;
  for (let i = 0; i < 600; i++) {
    const airDrag = Math.pow(0.75, dt) * Math.exp(-SPIN_KD * Math.abs(sb.backSpin || 0) * dt);
    sb.vx *= airDrag; sb.vz *= airDrag; sb.vy += GRAV * 1.65 * dt; stepSpinAir(sb, dt);
    sb.x += sb.vx * dt; sb.y += sb.vy * dt; sb.z += sb.vz * dt;
    const d = Math.hypot(sb.x, sb.z);
    if (!crossed && d >= FENCE_DIST - 0.55 && sb.z > 0 && Math.abs(Math.atan2(sb.x, sb.z)) <= Math.PI / 4 + 0.01) {
      crossed = true; crossH = sb.y; crossX = sb.x; crossZ = sb.z;
    }
    if (sb.y <= 0.14) { landDist = d; break; }
    if (d > landDist) landDist = d;
  }
  return { hr: crossed && crossH > fenceHeightAt(crossX, crossZ), crossH: crossH, landDist: landDist };
}
// 진짜 홈런 = 실제 물리로 담장(FENCE_H)을 넘고, 비거리(projDist)가 담장 + 1.5m 이상 — 워닝트랙·플라이 아웃 오판 0
function predictHR(b) {
  const r = simulateBattedFlight(b, 1 / 60);
  return !!(r.hr && r.landDist >= FENCE_DIST + 1.5);
}
// 15차: 빠던이 걸린 타구가 실제로는 담장 맞고/땅에 떨어지거나 잡히면 즉시 취소(플라이 아웃·워닝트랙 빠던 0 보장)
function cancelBatFlip(play) {
  if (!play || !play.batFlip || play.hr) return;
  play.batFlip = false; play.batFlipT = 0;
  if (S.play === play && S.phase === "play") {
    S.batterLeftBox = true;
    const br = S.runners.find((r) => r.isBatter);
    if (br && br.delay > 0) br.delay = 0;
  }
}

// Early hit read off the bat: simulate the same air physics as updatePlay (drag 0.75^dt, GRAV*1.65) to the
// landing point or the fence, then ask whether the defense can realistically get there before the ball
// comes down. Used to send runners right at contact on clear hits (line drives / gap shots / off the wall),
// while ambiguous fly balls stay in "lead" so routine fly-outs keep their tag-up / retouch rules.
function predictHitRead(b) {
  let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz;
  const dt = 0.06, drag = Math.pow(0.75, dt);
  let landT = 0, isWall = false, isHR = false;
  for (let i = 0; i < 85; i++) {
    vx *= drag; vz *= drag; vy += GRAV * 1.65 * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    landT += dt;
    const d = Math.hypot(x, z);
    if (d >= FENCE_DIST - 0.55 && z > 0 && Math.abs(Math.atan2(x, z)) <= Math.PI / 4 + 0.01) {
      if (y > fenceHeightAt(x, z)) isHR = true; else isWall = true;
      break;
    }
    if (y <= 0.14) { y = 0.14; break; }
  }
  const isFair = Math.abs(x) <= z + 0.05 && z > 0.25;
  const landDist = Math.hypot(x, z);
  // fielder arrival time matches the real chaser model: chase starts at play.t 0.52 (updateFieldersAI),
  // then a 6.2 accel ramp / brake costs ~0.16s on top of the straight-line run over the 1.35m reach credit.
  const playT = S.play ? S.play.t : 0;
  const react = Math.max(0, 0.52 - playT);
  let minEta = 1e9;
  for (let i = 0; i < S.fielders.length && i <= 6; i++) {
    const f = S.fielders[i];
    const travel = Math.max(0, Math.hypot(f.x - x, f.z - z) - 1.35);
    const eta = react + (travel > 0.01 ? 0.16 + travel / f.speed : 0);
    if (eta < minEta) minEta = eta;
  }
  // an air ball is catchable in its last ~0.27s (descending through glove height within the 1.32m catch radius)
  const reachT = landT - 0.27;
  // clearHit: 수비가 닿지 못하는 안타성 타구 — 얕은 블룹(14~23m)도 포함하고 홈런(isHR)도 즉시 출발한다.
  // 루틴 플라이 아웃(minEta <= reachT)은 false → 'lead' 유지(태그업·리터치 보존).
  const clearHit = isFair && (isHR || isWall || (landT > 0.27 && minEta > reachT));
  return { clearHit: clearHit, landX: x, landZ: z, landT: landT, landDist: landDist, isFair: isFair, isWall: isWall, isHR: isHR, minEta: minEta };
}

function startBattedBall(params) {
  const b = S.ball;
  const play = S.play;
  S.pendingContact = null;
  S.mitt = null;   // a swing that makes contact means the ball never reaches the mitt
  // 54차: 타구 순간의 "플레이트 평면 통과점"을 미리 구해 둔다 — 파울로 끝나면 이 좌표를 ABS 주황 마커로 그린다(타격이 공을 바꾸기 전의 투구 궤적 기준)
  let _crossPt = null;
  try {
    const _pi = S.pitchInfo;
    if (_pi) {
      if (_pi.crossX != null && _pi.crossY != null) _crossPt = { x: _pi.crossX, y: _pi.crossY };
      else _crossPt = pitchCrossPointAt(b);
    }
  } catch (e) {}
  // late swing: snap the contact point back to where the pitch crossed the plate (not 2m behind it in the mitt)
  if (params.cx != null && b.z < PLATE_Z) { b.x = params.cx; b.y = params.cy; b.z = PLATE_Z; }
  else if (b.z < 0.1) b.z = PLATE_Z;
  // the bat meets the ball exactly where the frozen contact frame shows it (aim was predicted at swing start)
  if (S.swingAim) S.swingAim = { x: b.x, y: b.y, z: b.z };
  const rad = Math.PI / 180;
  const lr = params.launch * rad, sr = params.spray * rad;
  const v = params.exit;
  b.vx = Math.sin(sr) * Math.cos(lr) * v;
  b.vz = Math.cos(sr) * Math.cos(lr) * v;
  b.vy = Math.sin(lr) * v;
  b.ax = 0; b.ay = GRAV;
  b.bounces = 0; b.trail = []; b.visible = true;
  // 타구 스핀(결정론적·추가 난수 0): 발사각→백스핀(+)·탑스핀(−), 스프레이→사이드스핀(좌·우로 휘는 슬라이스/훅)
  b.backSpin = clamp((params.launch - 6) * 85 + (params.exit - 30) * 22, -2200, 2200) * Math.PI / 30;
  b.sideSpin = clamp(params.spray * 9, -420, 420) * Math.PI / 30;
  b.wx = b.wy = b.wz = 0; b.qSpin = true;
  S.phase = "play";
  // 71차: 배트에 맞는 순간(0ms)에도 직전 투구 구속 칩은 오른쪽 구석(도크 위)에 그대로 유지한다 — 공·존 시야를 가리지 않고,
  //   다음 투구 비행(phase 'pitch')이 시작될 때 updateHUD 가 즉시 숨긴다. (타자 모드는 종전 그대로 숨김 · 66차)
  if (typeof isPitchCtrl === "function" && isPitchCtrl()) {
    if (S.pitchResultPending) {
      const _pr = S.pitchResultPending; S.pitchResultPending = null;
      if (typeof showPitchResult === "function") showPitchResult(_pr.html, _pr.tone, _pr.ms);
    } else if (S.pitchInfo && S.pitchInfo.kmh && S.pitchInfo.def && typeof showPitchResult === "function") {
      showPitchResult(`<b>${S.pitchInfo.kmh}</b>km/h ${S.pitchInfo.def.name}`, "info", 2400);
    }
  } else if (typeof hidePitchResult === "function") hidePitchResult();
  if (ui.pitchHint && ui.pitchHint.classList) ui.pitchHint.classList.add("hidden");
  const bt = battingTeam();
  const willHR = !params.foulContact && predictHR(b);
  const hitRead = params.foulContact ? null : predictHitRead(b);
  S.play = {
    kind: "hit", t: 0, stage: "air", stageT: 0,
    foulContact: !!params.foulContact, foul: false, caught: false, hr: false, ended: false,
    crossX: _crossPt ? _crossPt.x : null, crossY: _crossPt ? _crossPt.y : null, foulMarked: false,   // 54차: 파울 ABS 마커용 통과점
    outsBefore: S.outs, runsAtStart: S.runs[bt],
    exit: params.exit, launch: params.launch, spray: params.spray,
    willHR: willHR, batFlip: willHR, batFlipT: 0,
    maxDist: Math.hypot(b.x, b.z), landDist: null, bouncePos: null,   // 52차: landDist — 첫 착지(땅·파울·관중석·담장) 순간 비거리 고정값
    swingGrade: S.swingResult ? S.swingResult.grade : (S.aiPlan ? "ai" : null),
    swingType: S.swingResult ? S.swingResult.type : "ai",
    barrel: !!params.barrel,
    chaserIdx: -1, holder: -1, throwTarget: -1, throwTimer: 0, windupDur: 0.34,
    reaction: 0.24,
    throwFromInfield: false, runnersCommitted: false, catchDist: 0, hrDist: 0, hrRBI: 0
  };
  if (params.foulContact) {
    // no runners move on a foul; just play out the ball and call it foul
  } else {
    buildPlayRunners(params.launch >= 19.5 && params.exit < 41, willHR, hitRead);
  }
  if (S.st) { S.st.batted++; if (S.mode === "pitch") S.st.battedByAI++; if (params.foulContact) S.st.foulContact++; if (params.barrel) S.st.barrel++; }
  // shot feedback
  const kmh = Math.round(params.exit * 3.6 * 0.8);
  if (S.st && !params.foulContact && kmh > (S.st.maxExitKmh || 0)) S.st.maxExitKmh = kmh;
  if (S.pitchInfo) S.pitchInfo.crossed = true; // contact made → every pitch timing/guess ring hides immediately
  // (keep the pre-contact swing samples so the ribbon shows the whole loaded arc through contact & extension)
  // contact tier drives hit-stop, audio, haptics, flash & camera punch
  const g0 = S.swingResult ? S.swingResult.grade : null;
  const tier = params.foulContact ? "foul" : ((params.barrel || g0 === "PERFECT") ? "barrel" : ((g0 === "GREAT" || params.exit >= 33) ? "great" : "good"));
  if (tier === "barrel" || tier === "great") playSound("crack"); else playSound("hit");
  // tiered haptic thump right at contact (Android Chrome navigator.vibrate; harmless no-op elsewhere)
  buzz(tier === "barrel" ? [55, 25, 95] : (tier === "great" ? [38, 18, 25] : (tier === "good" ? 26 : 15)));
  // punchier, differentiated freeze-frame: PERFECT/barrel 0.095s · GREAT/solid 0.055s · GOOD 0.025s · foul 0.015s
  hitStop = tier === "barrel" ? 0.095 : (tier === "great" ? 0.055 : (tier === "good" ? 0.025 : 0.015));
  S.shake = clamp(params.exit * (tier === "barrel" ? 0.30 : (tier === "great" ? 0.22 : 0.14)), 1.8, 13.5);
  // 32차: 타격 임팩트 스파크/불꽃/화이트 플래시 제거 (사용자 "스파크 같은거 없애") — 파티클·스파크 선·컴택트 플래시 모두 0
  // (hitStop·S.shake·사운드·진동·공 궤적 트레일은 그대로 유지)
  // bat at the flush-contact keyframe (swProg 0.42) on impact, then follow through
  S.batSwing = 0.542; S.batRecover = 0; S.swingToContact = 0; S.swingRate = 0;
  onBattedBallFx(params, kmh);
  // in pitching mode the play is seen from the batting broadcast angle (cut)
  if (S.mode === "pitch") {
    snapPlayCamera();
  }
  if (S.mode === "rtts") {
    S.play.rttsTouched = false; S.play.rttsNear = false; S.play.rttsErr = false; S.play.rttsUserThrow = false;
    S.play.rttsMine = false; S.play.rttsMineChecked = false;
    S.play.rttsDpCounted = false; S.play.rttsTagDest = 0; S.rttsPending = 0;
    S.play.rttsPivot = null; S.play.rttsAssist = null;
    const cu = (S.rttsPos !== "P") ? S.rttsChanceUsed : null;
    if (cu && cu.kind === "pivot") {
      S.play.rttsPivot = { feeder: cu.feeder != null ? cu.feeder : 1, phase: "feed", received: false, done: false };
      rttsShowToast("2루 커버! 1루 선입력 가능", "cyan");
      showCallout("병살 피벗!", "2루 커버 → 1루 송구!", "#38bdf8", 780);
    } else if (cu && cu.kind === "assist") {
      S.play.rttsAssist = { dest: cu.dest || 4 };
      rttsShowToast("태그업 대비! " + baseName(cu.dest || 4) + " 송구", "cyan");
    }
  }
  updateHUD();
}

function buildPlayRunners(isFly, willHR, hitRead) {
  const off = battingTeam();
  const list = [];
  const on = [S.bases[0], S.bases[1], S.bases[2]];
  const forced = [on[0], on[0] && on[1], on[0] && on[1] && on[2]];
  if (S.play) {
    S.play.forcedAtPlay = forced;
    S.play.bonus = -1;
    S.play.depthMax = 0;
  }
  for (let b = 1; b <= 3; b++) {
    if (!on[b - 1]) continue;
    const p = BASE_POS[b];
    const r = { team: off, isBatter: false, cur: b, orig: b, dest: b, state: "hold", x: p.x, z: p.z, speed: 10.3 * leagueRunMul(), delay: 0, outT: 0, scoreT: 0 };
    if (isFly) {
      const lp = leadPoint(b); r.state = "lead"; r.x = lp.x; r.z = lp.z;
    } else if (forced[b - 1]) {
      r.state = "run"; r.dest = b + 1;
    } else {
      const lp = leadPoint(b); r.state = "lead"; r.x = lp.x; r.z = lp.z;
    }
    list.push(r);
  }
  const br = { team: off, isBatter: true, cur: 0, orig: 0, dest: 1, state: "run", x: BATTER_BOX.x, z: BATTER_BOX.z, speed: 9.3 * leagueRunMul(), delay: willHR ? 1.65 : 0.06, outT: 0, scoreT: 0 };
  list.push(br);
  S.runners = list;
  S.batterLeftBox = !willHR;
  // clear hit read (line drive / gap / wall / shallow bloop / home run): everyone breaks off the bat — no waiting for the bounce.
  // Ambiguous fly balls (clearHit false) stay in "lead" so routine fly-outs keep their tag-up rules.
  if (hitRead && hitRead.clearHit && S.play) {
    commitClearHit(hitRead);
  }
}

// Assign destinations along the basepath chain (3B → 2B → 1B → batter), never colliding.
// bonus = how many extra bases non-forced runners may try; forced runners always take at least 1.
function goOnHit(bx, bz) {
  const play = S.play; if (!play || play.foulContact) return;
  const depth = Math.hypot(bx, bz);
  if (depth > play.depthMax) play.depthMax = depth;
  const d = play.depthMax;
  // 보너스 기준을 타자 2루타·갭·3루타 기준과 일치시킨다(기존 d>=60/84는 타자 d>=56/갭44·80과 어긋나
  // 44~60m 깨끗한 안타·갭 타구에서 비포스 주자가 서 있었다).
  const isGap = Math.abs(play.spray || 0) >= 10 && d >= 44;
  let bonus;
  if (d >= 80) bonus = 2;
  else if (d >= 56 || isGap) bonus = 1;
  else bonus = 0;
  const forced = play.forcedAtPlay || [false, false, false];
  let prevDest = 5, minDest = 9;
  for (let b = 3; b >= 1; b--) {
    const r = S.runners.find((x) => !x.isBatter && x.orig === b && x.state !== "out" && x.state !== "score");
    if (!r) continue;
    const adv = Math.max(forced[b - 1] ? 1 : 0, bonus);
    let dest = Math.min(4, b + adv);
    dest = Math.min(dest, prevDest - 1);
    dest = Math.max(b, dest);
    r.dest = dest;
    if (dest > r.cur && (r.state === "lead" || r.state === "hold")) r.state = "run";
    prevDest = dest;
    if (dest < minDest) minDest = dest;
  }
  let bDest = 1;
  // 공기저항(0.75^dt) 때문에 잘 맞은 타구도 50~60m에서 죽으므로, 기존 74m/92m 기준은 2루타·3루타가 거의 없었다.
  // 2루타 56m(갭 44m), 3루타 80m(담장 82m)으로 낮춰 정상적인 2루타 빈도로 맞춘다.
  if (play.wallHit) bDest = d >= 82 ? 3 : 2;
  else if (d >= 80) bDest = 3;
  else if (d >= 56 || isGap) bDest = 2;
  if (minDest < 9) bDest = Math.min(bDest, minDest - 1);
  const br = S.runners.find((r) => r.isBatter);
  if (br && br.state !== "out" && br.state !== "score") {
    br.dest = Math.max(1, bDest);
    if (br.dest > br.cur && br.state !== "run") br.state = "run";
  }
}

// 홈런성 타구: 주자들이 담장 통과를 기다리지 않고 타격 순간 바로 홈을 향해 출발한다.
// (펜스를 넘기 전에 3루 주자가 먼저 홈을 밟을 수 있어 콜아웃은 onRunnerScores에서 willHR로 억제하고,
//  onHomeRun이 속도·트롯을 이어받는다.)
function startHomeRunRunners() {
  const play = S.play; if (!play || play.foulContact || play.hr) return;
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.state === "out" || r.state === "score" || r.isBatter) continue;
    r.state = "run"; r.dest = 4; r.hrTrot = true;
  }
  play.runnersCommitted = true;
}
// 공중 판독이 '명백한 안타/홈런'이면 즉시 주자 출발 (파울·루틴 플라이 아웃은 clearHit=false라 호출되지 않는다)
function commitClearHit(read) {
  const play = S.play; if (!play || play.foulContact) return;
  play.runnersCommitted = true;
  if (read.isHR || play.willHR) startHomeRunRunners();
  else goOnHit(read.landX, read.landZ);
}

// ─────────────────────────────────────────────────────────────
// Pitch flight update (both modes)
// ─────────────────────────────────────────────────────────────
// ── catcher mitt receive ──
// Called at release with the ball's start state: predicts where the pitch arrives at the mitt plane
// and stores the target the catcher's glove reaches for (sx, sy = where the glove was already presenting).
function mittBegin(b, info, sx, sy) {
  const dur = clamp((b.z - MITT_Z) / Math.max(0.5, Math.abs(b.vz)), 0.02, 1.2);
  let mx = b.x + b.vx * dur + 0.5 * b.ax * dur * dur;
  let my = b.y + b.vy * dur + 0.5 * b.ay * dur * dur;
  mx = clamp(mx, -0.64, 0.64); my = clamp(my, 0.24, 1.68);
  S.mitt = {
    state: "fly", tx: mx, ty: my, sx: sx, sy: sy, dur: dur, t: 0, ct: 0,
    inZone: inZone(info.px, info.py), verdict: null, vTitle: null, vSub: null, hold: false
  };
  return S.mitt;
}
function mittCatch() {
  const m = S.mitt; if (!m || m.state !== "fly") return;
  m.state = "caught"; m.ct = 0;
  const b = S.ball; b.x = m.tx; b.y = m.ty; b.z = MITT_Z;
  playSound("mittpop");
  buzz(12);
  // 72차: 고속 직구(포심·투심 142km/h+)를 투수 시점에서 받았을 때 — 미트 포구 순간의 짧은 화각 펀치 + 묵직한 미세 킥 "퍽!" (연출 전용)
  const _pi = S.pitchInfo;
  if (_pi && (_pi.key === "four" || _pi.key === "two") && (_pi.kmh || 0) >= PITCH_FAST_KMH && (S.mode === "pitch" || (typeof isRttsP === "function" && isRttsP()))) {
    ENG.fovKick = Math.min(ENG.fovKick || 0, -(1.0 + Math.min(0.8, ((_pi.kmh || 0) - PITCH_FAST_KMH) * 0.03)));
    S.shake = Math.max(S.shake || 0, 1.8);
  }
}

// ── strikeout return toss: the catcher takes the ball out of the mitt and flips it back to the mound ──
// Runs in the "dead" beat after a strikeout in pitch mode (the catcher is only on screen there):
//   0 → wind*relK: right hand reaches to the mitt, takes the ball, underhand swings forward (release at relK=0.70)
//   after release: the ball arcs to the pitcher's chest over `fly` seconds and the beat ends.
function startCatcherToss() {
  if (S.mode !== "pitch") return;
  if (!RIGS.catcher || !RIGS.catcher.root.visible || !RIGS.catcher._gloveW) return;
  // the ball leaves the leather with the hand — without this the held-mitt ball snaps back into the glove after the toss lands
  if (S.mitt) S.mitt.hold = false;
  S.toss = { t: 0, wind: 0.56, relK: 0.70, fly: 0.52, released: false, flyT: 0, done: false, p0: null, p1: null };
}
function updateToss(dt) {
  const ts = S.toss; if (!ts || ts.done) return;
  ts.t += dt;
  if (!ts.released && ts.t >= ts.wind * ts.relK) {
    const hw = RIGS.catcher && RIGS.catcher._handW;
    ts.p0 = hw ? { x: hw.x, y: hw.y + 0.02, z: hw.z + 0.05 } : { x: 0.2, y: 0.86, z: -0.86 };
    ts.p0Pending = true;   // refined to the release-frame posed hand in syncBallAndTrail (no 1-frame cache lag at release)
    ts.p1 = { x: S.pitcher.x + 0.04, y: 1.28, z: S.pitcher.z - 0.34 };
    ts.released = true; ts.flyT = 0;
    playSound("throw");
  }
  if (ts.released) {
    ts.flyT += dt;
    if (ts.flyT >= ts.fly) {
      ts.done = true; playSound("mitt");
      // the toss is over once the ball reaches the pitcher's chest — release the handler so the catcher settles back to his crouch
      if (S.toss === ts) S.toss = null;
    }
  }
}

function updatePitchFlight(dt) {
  const b = S.ball, info = S.pitchInfo;
  if (!info) return;
  if (S.mitt) {
    if (S.mitt.state !== "fly") return; // held in the leather — the call is on its way
    S.mitt.t += dt;
  }
  b.x += (b.vx + 0.5 * b.ax * dt) * dt;
  b.y += (b.vy + 0.5 * b.ay * dt) * dt;
  b.vx += b.ax * dt; b.vy += b.ay * dt;
  b.z += b.vz * dt;
  b.trail.push({ x: b.x, y: b.y, z: b.z });
  // 73차: 72차의 고속 직구 18프레임 버퍼는 투구 트레일 제거와 함께 기존 10프레임으로 원복(리본은 phase "pitch"에서 미표시)
  if (b.trail.length > 10) b.trail.shift();
  const tRem = (b.z - PLATE_Z) / Math.abs(b.vz);

  if (S.mode === "pitch" || S.mode === "rtts") {
    const plan = S.aiPlan;
    if (plan && !S.aiExecuted && plan.swing && !info.crossed) {
      if (!plan.contact) {
        if (tRem <= 0.06) { S.aiExecuted = true; S.batSwing = 1; S.swingAim = { x: b.x + b.vx * 0.16, y: b.y + b.vy * 0.16, z: b.z + b.vz * 0.16 }; playSound("whoosh"); }
      } else if (plan.foul) {
        if (tRem <= 0.05) {
          S.aiExecuted = true; S.batSwing = 1; S.swingAim = { x: b.x, y: b.y, z: b.z }; playSound("whoosh");
          const p = makeBattedBall({ q: plan.q, type: "ai", inZone: false, guessHit: false, tErr: 0, px: S.pitchInfo.px, py: S.pitchInfo.py, forceFoul: true });
          p.foulContact = true;
          startBattedBall(p);
          return;
        }
      } else {
        if (tRem <= 0.045) {
          S.aiExecuted = true; S.batSwing = 1; S.swingAim = { x: b.x, y: b.y, z: b.z };
          const p = makeBattedBall({ q: plan.q, type: "ai", inZone: true, guessHit: false, tErr: 0, px: S.pitchInfo.px, py: S.pitchInfo.py, forceFoul: false });
          startBattedBall(p);
          return;
        }
      }
    }
    if (b.z <= PLATE_Z && !info.crossed) {
      info.crossed = true;
      const _cp = pitchCrossPointAt(b);
      const px = _cp.x, py = _cp.y, inZ = inZone(px, py);   // 29차: 서브프레임 보정 통과점
      S.zoneMark = { x: px, y: py, strike: inZ, until: S.t + 0.95 };
      pushPitchMark(px, py, inZ);
      // 22차: 투구 직후 판정 — 코너 PAINT!/보더라인! · 유인구 성공! · 포수 사인/미트 배지 + 콜아웃
      if (info.by === "user" && isPitchCtrl()) {
        const plan0 = S.aiPlan;
        let edgeFrac = 0;
        if (inZ) {
          const ex = Math.min(px - ZONE.xL, ZONE.xR - px) / (ZONE.xR - ZONE.xL);
          const ey = Math.min(py - ZONE.yB, ZONE.yT - py) / (ZONE.yT - ZONE.yB);
          edgeFrac = Math.min(ex, ey);
        }
        const corner = inZ && edgeFrac <= 0.11;
        const paint = corner && (info.grade === "perfect" || info.grade === "perfect+");   // 84차: PERFECT+ 코너도 PAINT! 호환
        const border = corner && !paint;
        const aimedOutside = info.aimX != null && !inZone(info.aimX, info.aimY);
        const chaseOk = aimedOutside && !!plan0 && plan0.swing && (!plan0.contact || plan0.foul || (plan0.q != null && plan0.q < 0.4));
        const sgR = info.sign || null;
        info.paint = paint; info.border = border; info.chaseOk = chaseOk; info.edgeFrac = edgeFrac;
        let co = null;
        if (paint) co = ["PAINT!", "코너를 정확히 찌른 완벽한 제구!", "#ffe066"];
        else if (sgR && sgR.both) co = ["포수 사인 일치!", "코스 완벽! · 포수 미트 정확!", "#4ade80"];
        else if (chaseOk) co = ["유인구 성공!", "존 밖 유인구에 방망이가 나갔습니다", "#fbbf24"];
        else if (border) co = ["보더라인!", "스트라이크 존 가장자리", "#7dd3fc"];
        else if (sgR && sgR.course) co = ["코스 완벽!", "포수 미트 정확!", "#86efac"];
        else if (sgR && sgR.pitch) co = ["포수 사인 일치!", "구종 일치 · 코스는 아쉬움", "#a7f3d0"];
        if (co) showCallout(co[0], co[1], co[2], 820);
        if (paint) S.shake = Math.max(S.shake || 0, 6);
        // 결과 배지: 구속(km/h) + 구종 + 판정 태그
        const tags = [];
        if (paint) tags.push(["PAINT!", "gold"]);
        else if (border) tags.push(["보더라인!", "cyan"]);
        if (sgR && sgR.both) tags.push(["포수 사인 일치!", "emerald"]);
        else if (sgR && sgR.course) tags.push(["포수 미트 정확!", "emerald"]);
        else if (sgR && sgR.pitch) tags.push(["사인 구종 일치", "emerald"]);
        if (chaseOk) tags.push(["유인구 성공!", "amber"]);
        if (info.hanger) tags.push(["HANGER!", "red"]);
        const tone = tags.length ? tags[0][1] : "info";
        const tagsHtml = tags.length ? (" " + tags.map((t) => `<em class="${t[1]}">${t[0]}</em>`).join(" ")) : "";
        if (typeof showPitchResult === "function") S.pitchResultPending = { html: `<b>${info.kmh}</b>km/h ${info.def.name}${tagsHtml}`, tone: tone, ms: 2400 };   // 71차: 66차 1.1초 → 2.4초 (미트 포구 dead 순간 표시 · 타격/파울 중에도 유지)
      }
      // the pitch keeps flying into the catcher's mitt — the verdict drops as the leather pops
      const mt = S.mitt || mittBegin(b, info, -0.04, 0.84);
      if (plan && plan.swing && !plan.contact) {
        mt.verdict = "strike"; mt.vTitle = "헛스윙!"; mt.vSub = plan.inZ ? null : "존 밖 유인구에 방망이가 나갔어요";
      } else if (!plan || !plan.swing) {
        if (inZ) { mt.verdict = "strike"; mt.vTitle = "스트라이크!"; mt.vSub = "ABS 판정 · 존 안쪽"; }
        else mt.verdict = "ball";
      }
      return;
    }
    if (S.mitt && b.z <= MITT_Z) {
      mittCatch();
      const mt = S.mitt, v = mt.verdict; mt.verdict = null;
      if (S.mode === "rtts" && S.rttsSteal) { rttsStealOnCatch(mt, v); return; }
      if (v === "strike") resolveStrike(mt.vTitle || "스트라이크!", mt.vSub || null);
      else if (v === "ball") resolveBall();
      return;
    }
    if (b.z < -3.6 && !info.crossed) {
      info.crossed = true;
      if (plan && plan.swing && !plan.contact) resolveStrike("헛스윙!", null);
      else if (inZone(b.x, b.y)) { pushPitchMark(b.x, b.y, true); resolveStrike("스트라이크!", null); }
      else { pushPitchMark(b.x, b.y, false); resolveBall(); }
    }
    return;
  }

  // user batting mode
  if (S.pendingContact) {
    // contact launch is queued by timer
    return;
  }
  if (b.z <= PLATE_Z && !info.crossed) {
    info.crossed = true;
    const _cp = pitchCrossPointAt(b);
    const px = _cp.x, py = _cp.y, inZ = inZone(px, py);   // 29차: 서브프레임 보정 통과점
    S.zoneMark = { x: px, y: py, strike: inZ, until: S.t + 0.95 };
    pushPitchMark(px, py, inZ);
    const mt = S.mitt || mittBegin(b, info, -0.04, 0.84);
    if (S.userSwung) {
      // the swing missed — the pitch still runs into the leather before the call (handled at the catch)
      if (S.whiffPending) mt.verdict = "whiff";
    } else {
      // short late-swing window while the ball travels into the catcher's mitt
      after(0.095, () => {
        if (S.phase !== "pitch" || S.userSwung || S.pendingContact || S.pitchInfo !== info) return;
        if (inZ) resolveStrike("스트라이크!", "지켜본 공 · ABS 존 안쪽");
        else resolveBall();
      });
    }
    return;
  }
  if (S.mitt && b.z <= MITT_Z) {
    mittCatch();
    const mt = S.mitt, v = mt.verdict; mt.verdict = null;
    if (v === "whiff") resolveWhiffIfPending();
    return;
  }
  if (b.z < -3.6 && !info.crossed) {
    info.crossed = true;
    if (S.userSwung) resolveWhiffIfPending();
    else if (inZone(b.x, b.y)) { pushPitchMark(b.x, b.y, true); resolveStrike("스트라이크!", null); }
    else { pushPitchMark(b.x, b.y, false); resolveBall(); }
  }
}

// ─────────────────────────────────────────────────────────────
// Pitch results: ball / strike / walk
// ─────────────────────────────────────────────────────────────
function logEvent(ev) { if (!S.events) S.events = []; S.events.push(ev); if (S.events.length > 120) S.events.shift(); }
// 20차: ABS 투구 통과 지점 기록(px, py = 홈플레이트 평면 통과 좌표) — 스트라이크=노랑 · 볼=초록 원 마커
// 21차: 같은 타석의 투구는 계속 누적(다음 투구의 pre/windup/pitch 중에도 유지). 새 타석 첫 투구가 통과하면 직전 타석 잔상 제거
// 54차: kind="foul" 이면 파울(파울 팁·헛맞은 파울·라인 밖 파울) — 주황(#fb923c) 마커로 따로 표시한다
function pushPitchMark(px, py, inZ, kind) {
  if (!S.pitchMarks) S.pitchMarks = [];
  if (!S.pitchMarks.length) S.pitchMarksPrev = [];   // 21차: 이 타석 첫 투구 → 직전 타석 잔상 지우기
  const isFoul = (kind === "foul");
  S.pitchMarks.push({ x: px, y: py, strike: isFoul ? false : !!inZ, foul: isFoul, kind: isFoul ? "foul" : (inZ ? "strike" : "ball"), t: S.t });
  if (S.pitchMarks.length > 9) S.pitchMarks.shift();
}
// 54차: 파울로 끝난 공도 ABS에 주황 마커로 기록 — 타구 순간 저장해 둔 플레이트 통과점(play.crossX/crossY)을 쓴다. 타석/플레이당 1회만.
function markFoulPitch(play) {
  if (!play || play.foulMarked) return false;
  play.foulMarked = true;
  let x = play.crossX, y = play.crossY;
  if (x == null || y == null) {
    const pi = S.pitchInfo;
    if (pi && pi.crossX != null) { x = pi.crossX; y = pi.crossY; }
    else if (pi && pi.px != null) { x = pi.px; y = pi.py; }
    else { x = 0; y = 0.9; }
  }
  pushPitchMark(x, y, false, "foul");
  return true;
}
// 21차: 타석 종료(다음 타자 등장) — 현재 타석 자국을 '직전 타석 잔상'으로 옮겨 새 타자의 첫 투구 전까지 보여 준다
function retirePitchMarks() {
  if (S.pitchMarks && S.pitchMarks.length) {
    S.pitchMarksPrev = S.pitchMarks.slice(-9);
    S.pitchMarks = [];
  }
}
function resolveStrike(title, sub) {
  if (S.phase === "dead" || S.phase === "over" || S.phase === "break") return;
  S.phase = "dead";
  S.ball.visible = false; S.ball.trail = [];
  if (S.mitt) S.mitt.hold = true;   // the caught ball stays in the leather while the call shows
  S.strikes++;
  logEvent("strike " + title + " " + S.balls + "-" + S.strikes);
  playSound("strike");
  buzz(15);
  updateHUD();
  if (S.pitchResultPending) { const _pr = S.pitchResultPending; S.pitchResultPending = null; if (typeof showPitchResult === "function") showPitchResult(_pr.html, _pr.tone, _pr.ms); }
  if (S.strikes >= 3) {
    S.outs++; S.balls = 0; S.strikes = 0;
    if (hlBatOn()) hlApplyBatEvent("so", 0);   // 7차: 하이라이트 내 타석 삼진 기록
    if (isRttsP() && typeof careerXpEvent === "function") careerXpEvent("pitch_k");   // 20차: 투수 커리어 삼진 → 제구·구위↑
    if (S.mode === "pitch") S.points += 120;
    if (S.st) { if (S.mode === "bat") S.st.kBat++; else S.st.kPitch++; if (title.indexOf("헛스윙") >= 0) { if (S.mode === "bat") S.st.kBatSwing++; else S.st.kPitchSwing++; } else { if (S.mode === "bat") S.st.kBatLook++; else S.st.kPitchLook++; } }
    const kToss = S.mode === "pitch";
    // 31차: 왕큰 K/ꓘ 팝업·플래시 완전 제거 — 상단 슬림 콜아웃(삼진! / 헛스윙 삼진 · 루킹 삼진)만 깔끔하게
    S.kFx = null;
    showCallout("삼진!", title.indexOf("헛스윙") >= 0 ? "헛스윙 삼진" : "루킹 삼진", title.indexOf("헛스윙") >= 0 ? "#ffd166" : "#7dd3fc", 880);
    {
      const _whiff = title.indexOf("헛스윙") >= 0;
      const _bn = commBatter(), _pt = commPitcher(), _pn = commPitchName();
      commSay(_whiff
        ? commPick([`헛스윙 삼진! ${_bn}, ${_pt}의 ${_pn}에 방망이가 헛돕니다. ${S.outs}아웃.`, `헛스윙 삼진! ${_bn}의 배트가 ${commJosa(_pn, "을", "를")} 놓쳤습니다. ${S.outs}아웃.`])
        : commPick([`루킹 삼진! ${_bn}, ${commJosa(_pn, "을", "를")} 그대로 지켜보며 ${S.outs}아웃.`, `루킹 삼진! ${_pt}의 ${_pn} 앞에서 ${_bn} 얼어붙었습니다. ${S.outs}아웃.`]), "out");
    }
    updateHUD();
    if (kToss) {
      // short beat: catcher flips the ball back to the mound, then the next batter steps in (no abrupt dead→bat cut)
      after(0.24, () => { if (S.phase === "dead" && !(S.toss && !S.toss.done)) startCatcherToss(); });
      after(1.46, () => { afterPlay(); });
    } else {
      after(1.15, () => { afterPlay(); });
    }
  } else {
    showBanner(title, (sub ? sub + " · " : "") + `S ${S.strikes}`, 820);
    if (isRttsP() && typeof careerXpEvent === "function") careerXpEvent("pitch_strike");   // 20차: 투수 커리어 스트라이크 → 제구↑
    {
      const _pn2 = commPitchName(), _bn2 = commBatter(), _pt2 = commPitcher();
      if (title.indexOf("헛스윙") >= 0) {
        commSay(commPick([`헛스윙! ${_pt2}의 ${_pn2}에 방망이가 헛돕니다. ${commCountPhrase()}`, `헛스윙! ${_bn2}, 타이밍을 맞추지 못합니다. ${commCountPhrase()}`]), "strike");
      } else {
        commSay(commPick([`스트라이크! ${commJosa(_pn2, "이", "가")} 존을 꿰뚫습니다. ${commCountPhrase()}`, `스트라이크! ${_bn2}, 지켜봅니다. ${commCountPhrase()}`]), "strike");
      }
    }
    after(1.40, () => { if (S.phase === "dead") beginAtBat(true); });   // 34차: 같은 타석 다음 투구 — walkup 재실행 금지
  }
}

function resolveBall() {
  if (S.phase === "dead" || S.phase === "over" || S.phase === "break") return;
  S.phase = "dead";
  S.ball.visible = false; S.ball.trail = [];
  if (S.mitt) S.mitt.hold = true;   // the caught ball stays in the leather while the call shows
  S.balls++;
  logEvent("ball " + S.balls);
  playSound("ball");
  updateHUD();
  if (S.pitchResultPending) { const _pr = S.pitchResultPending; S.pitchResultPending = null; if (typeof showPitchResult === "function") showPitchResult(_pr.html, _pr.tone, _pr.ms); }
  if (S.balls >= 4) {
    if (isRttsP() && typeof careerXpEvent === "function") careerXpEvent("pitch_walk");   // 20차: 투수 커리어 볼넷 → 제구 소폭↓
    if (S.mode === "pitch") {
      // 4볼: 포수가 미트에서 공을 꺼내 투수에게 짧게 토스한 뒤(삼진 토스 재사용) 타자가 1루로 걸어간다 —
      // 미트 속 공이 허공에서 뚝 사라지지 않게 이어지는 마무리 템포(타자 모드는 기존 0.62s 유지)
      showBanner("볼넷!", "4볼 출루", 1200);
      after(0.24, () => { if (S.phase === "dead" && !(S.toss && !S.toss.done)) startCatcherToss(); });
      after(1.20, () => { if (S.phase === "dead") startWalk(); });
    } else {
      showBanner("볼넷!", "4볼 출루", 780);
      after(0.62, () => { if (S.phase === "dead") startWalk(); });
    }
  } else {
    showBanner("볼!", `B ${S.balls} · S ${S.strikes}`, 720);
    if (typeof careerXpEvent === "function") {
      if (isRttsP()) careerXpEvent("pitch_ball");            // 투수 커리어 볼 → 제구 소폭↓
      else if (S.mode === "bat") careerXpEvent("take_ball");   // 20차: 타자 커리어 — 볼을 침착하게 지켜봄 → 선구안↑
    }
    {
      const _pi = S.pitchInfo;
      const _where = (_pi && _pi.py > ZONE.yT) ? "높게" : ((_pi && _pi.py < ZONE.yB) ? "낮게" : "존을 벗어나");
      commSay(commPick([`볼! ${commPitcher()}의 ${commPitchName()}, ${_where} 빠집니다. ${commCountPhrase()}`, `볼! ${commJosa(commPitchName(), "이", "가")} ${_where} 빠집니다. ${commCountPhrase()}`]), "ball");
    }
    after(1.31, () => { if (S.phase === "dead") beginAtBat(true); });   // 34차: 같은 타석 다음 투구 — walkup 재실행 금지
  }
}

function startWalk() {
  const bt = battingTeam();
  S.balls = 0; S.strikes = 0;
  S.phase = "play"; S.ball.visible = false;
  logEvent("walk");
  if (S.st) { if (S.mode === "bat") S.st.bbBat++; else S.st.bbPitch++; }
  S.play = { kind: "walk", t: 0, stage: "walk", stageT: 0, ended: false, runsAtStart: S.runs[bt], outsBefore: S.outs };
  const on = [S.bases[0], S.bases[1], S.bases[2]];
  if (hlBatOn()) hlApplyBatEvent("bb", (on[0] && on[1] && on[2]) ? 1 : 0);   // 7차: 하이라이트 내 타석 볼넷 기록(만루면 밀어내기 1타점)
  const list = [];
  for (let b = 3; b >= 1; b--) {
    if (!on[b - 1]) continue;
    const p = BASE_POS[b];
    const forced = b === 1 ? true : (b === 2 ? on[0] : (on[0] && on[1]));
    list.push({ team: bt, isBatter: false, cur: b, orig: b, dest: forced ? b + 1 : b, state: forced ? "run" : "hold", x: p.x, z: p.z, speed: 9.4 * leagueRunMul(), delay: 0, outT: 0, scoreT: 0 });
  }
  list.push({ team: bt, isBatter: true, cur: 0, orig: 0, dest: 1, state: "run", x: BATTER_BOX.x, z: BATTER_BOX.z, speed: 9.4 * leagueRunMul(), delay: 0.08, outT: 0, scoreT: 0 });
  S.runners = list;
  S.batterLeftBox = true;
  showBanner("볼넷!", on[0] ? "밀어내기 진루" : "1루 출루", 900);
  showCallout("볼넷", "4볼 · 1루 출루", "#4ade80", 700);
  commSay(on[0] && on[1] && on[2]
    ? `볼넷! ${commBatter()}, 밀어내기 볼넷으로 1점을 밀어냅니다!`
    : commPick([`볼넷! ${commBatter()}, ${commPitcher()}에게 4볼을 골라 1루로 걸어 나갑니다.`, `볼넷! ${commBatter()}의 선구안, 볼넷으로 출루합니다.`]), "hit");
  playSound("ball");
  setCameraView(false);
  updateHUD();
}
function endWalkPlay() {
  const play = S.play; if (!play || play.ended) return;
  play.ended = true; S.phase = "dead";
  const bt = battingTeam();
  const nb = [false, false, false];
  for (const r of S.runners) {
    if (r.state === "out" || r.state === "score") continue;
    if (r.cur >= 1 && r.cur <= 3) nb[r.cur - 1] = true;
  }
  S.bases = nb;
  const sc = S.runs[bt] - play.runsAtStart;
  if (sc > 0) showBanner("밀어내기 득점!", `${sc}타점 볼넷`, 1050);
  S.points += 60 + sc * 80;
  updateHUD();
  after(1.0, () => { afterPlay(); });
}
