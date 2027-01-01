/**
 * engine/fielding-play.js — 볼 인 플레이: 수비 AI·추격, 송구/컷오프, 포구·태그·주루·슬라이딩, 플레이 판정
 *   · 주요 진입점: updateFieldersAI/computeGroundChaser/cutoffSpotFor/assignOutfieldCutoff ·
 *     beginThrow/releaseThrow/resolveThrowArrival/onCatch/onHomeRun · updateRunners/goOnHit ·
 *     hardResolvePlay/endPlay/updatePlay · groundSurface/stepGroundBall(지면 물리)
 * · 의존성: engine/gameplay-sim.js, engine/app-shell.js.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Ball in play: fielders, runners, throws, catches
// ─────────────────────────────────────────────────────────────
function pushTrail(b, max) {
  b.trail.push({ x: b.x, y: b.y, z: b.z });
  if (b.trail.length > max) b.trail.shift();
}
function allRunnersSettled() {
  for (let i = 0; i < S.runners.length; i++) {
    const s = S.runners[i].state;
    if (s === "run" || s === "retreat") return false;
  }
  return true;
}
function onRunnerScores(r) {
  const _before = { home: S.runs.home, away: S.runs.away };
  S.runs[r.team]++;
  S.runsThisInning[r.team]++;
  const play = S.play;
  if (S.mode === "bat" && r.team === "home") { S.points += 80; buzz(35); }
  // 홈런 예고(willHR) 중 펜스를 넘기기 전에 주자가 먼저 홈을 밟아도 '득점!' 콜아웃은 홈런 배너에 맡긴다
  if (!(play && (play.hr || play.willHR))) {
    showCallout("득점!", `${TEAMS[r.team].name} ${S.runs.home} : ${S.runs.away}`, "#ffd166", 650);
    const _other = r.team === "home" ? "away" : "home";
    const _bt = _before[r.team], _ot = _before[_other], _at = S.runs[r.team], _ao = S.runs[_other];
    const _kr = TEAMS[r.team].kor, _ko = TEAMS[_other].kor;
    const _scLine = `${S.runs.home} : ${S.runs.away}`;
    if (_bt < _ot && _at > _ao) commSay(`역전! ${_kr} ${_scLine} ${_ko}! ${commBatter()}의 타점으로 경기가 뒤집힙니다!`, "score");
    else if (_bt === _ot && _at > _ao) commSay(`앞서 나갑니다! ${_kr} ${_scLine} ${_ko}. ${commBatter()} 타점.`, "score");
    else if (_at === _ao) commSay(`동점! ${_kr} ${_scLine} ${_ko}.`, "score");
    else commSay(`득점! ${_kr} ${_scLine} ${_ko}.`, "score");
  }
  playSound("cheer");
  updateHUD();
}

function updateRunners(dt) {
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.state === "out") { r.outT = (r.outT || 0) + dt; continue; }
    if (r.state === "score") { r.scoreT = (r.scoreT || 0) + dt; continue; }
    if (r.state === "hold" || r.state === "lead") continue;
    if (r.delay > 0) { r.delay -= dt; if (r.delay > 0) continue; }
    if (r.state === "retreat") {
      const bp = BASE_POS[r.cur];
      const dx = bp.x - r.x, dz = bp.z - r.z; const d = Math.hypot(dx, dz);
      const step = r.speed * 0.9 * dt;
      if (d <= step || d < 0.05) { r.x = bp.x; r.z = bp.z; r.dest = r.cur; r.state = "hold"; }
      else { r.x += dx / d * step; r.z += dz / d * step; }
      continue;
    }
    if (r.state === "run") {
      if (r.cur >= r.dest) { r.state = "hold"; continue; }
      const wp = r.cur + 1;
      const tgt = wp === 4 ? HOME_POS : BASE_POS[wp];
      const dx = tgt.x - r.x, dz = tgt.z - r.z; const d = Math.hypot(dx, dz);
      let sp = r.speed;
      // 2루를 노리는 주자(1B→2B, dest 2 이상)는 이 구간에서만 전력질주 — 평소 1루 주루·타자 기본 속도는 그대로
      if (r.cur === 1 && r.dest >= 2) sp = Math.max(sp, SPRINT_2B * leagueRunMul());
      else if (r.isBatter && r.cur === 1) sp *= (S.play && S.play.wallHit) ? 1.20 : 0.93;
      // 슬라이딩 구간(베이스 3.8m 전): 피트퍼스트 진입과 같은 조건(canSlideToBase)에서만 소폭 가속 +14%
      // (홈런 산책 hrTrot·볼넷 walk·중간 베이스 통과는 canSlideToBase가 false라 자동 제외)
      if (d <= SLIDE_2B_ZONE && canSlideToBase(r, wp)) sp *= SLIDE_BOOST;
      const step = sp * dt;
      if (d <= step || d < 0.04) {
        r.x = tgt.x; r.z = tgt.z; r.cur = wp; r.arriveT = S.t;   // 31차: 접전 리플레이 판정용 베이스 도착 시각
        if (r.cur === 4) { r.state = "score"; r.scoreT = 0; r.scoreAnimT = 0; r.scoreHoldT = null; r.scoreRiseT = 0; onRunnerScores(r); }
        else if (r.cur >= r.dest) { r.state = "hold"; r.slideHoldT = null; r.slideRiseT = 0; }
        else {
          // 중간 베이스를 통과해 계속 뛰는 주자는 슬라이딩 상태를 끊고 다음 베이스용으로 새로 시작한다
          r.slideOn = false; r.slideWp = null; r.slideDust = false; r.slideDust2 = false; r.slideT = 0; r.slideHoldT = null; r.slideRiseT = 0;
        }
      } else { r.x += dx / d * step; r.z += dz / d * step; }
    }
  }
}

// ── 지면(흙/잔디) 마찰: updatePlay의 실제 굴러가는 공 물리와 computeGroundChaser·predictGroundThrough의
//    예측이 '같은 함수'를 쓰도록 한 곳에 모은다. (예전엔 실제 구름 0.55^dt·바운드 0.85, 예측은 공중 0.84까지 섞여 달랐다)
//    내야 흙(반경 32m 안)은 바운드 수평 0.85·구름 0.59/s, 외야 잔디는 조금 더 강하게 0.82·0.55/s.
//    (구름 roll은 1초 뒤 남는 속도 비율 → 클수록 감속이 작다. 12-26 1차 완화 0.39→0.49·0.35→0.45 에 이어,
//     40차(v0.38) 사용자 "공 마찰력좀 줄이고" — 마찰 감속을 기존 대비 약 25% 추가 완화: 구름 0.49→0.59·0.45→0.55 (초당 감속 계수 −ln 0.713→0.528/s · 0.799→0.598/s) · 바운드 감속 0.80→0.85·0.76→0.82 (−20%→−15% · −24%→−18%).
//     갭 라인드라이브·빠른 땅볼이 잔디를 쭉 뻗어 2루타가 자연스럽게 나온다 · 담장 충돌·정지 판정은 그대로)
const GROUND_DIRT = { bounce: 0.85, roll: 0.59 };
const GROUND_GRASS = { bounce: 0.82, roll: 0.55 };
function groundSurface(x, z) { return Math.hypot(x, z) < 32 ? GROUND_DIRT : GROUND_GRASS; }
// ── 타구 회전(스핀) 비행 물리 — 백스핀(+)/탑스핀(−)·사이드스핀(rad/s). 추가 난수·추가 드로우콜 0.
//    ω = back·(v̂×ŷ) + side·ŷ → 마그누스 가속도 a = SPIN_KM·(ω×v) (back>0 위로 뜸, side>0 오른쪽(+x)으로 휨).
//    스핀 항력(SPIN_KD)으로 뜨는 만큼 공기저항을 더해 7e782da 홈런 밸런스(비거리 분포)를 유지한다.
const SPIN_KM = 0.00055;      // 마그누스 계수 (ω×v → 가속도)
const SPIN_KD = 0.00052;      // 스핀 항력 계수 — 1,800타구(등급별 300) 실전엔진 소크로 7e782da 홈런 분포 유지 확인(전체 HR 8.56→8.22%)
const SPIN_DECAY = 0.94;      // 공중 스핀 감쇠(/s)
const SPIN_VIS = 0.3;         // 공 메시 시각 회전 배율(60fps에서 실밥이 또렷이 보이게 — 축·방향은 실제 스핀 그대로)
const SPIN_ROLL_R = 0.12;     // 지면 구름 시각용 반지름(m) ≈ 실제 0.0365m ÷ SPIN_VIS — ω = (ŷ×v)/r
function stepSpinAir(b, dt) {
  const vx = b.vx, vy = b.vy, vz = b.vz, v = Math.hypot(vx, vy, vz);
  if (v < 0.05) { b.wx = b.wy = b.wz = 0; return; }
  const back = b.backSpin || 0, side = b.sideSpin || 0;
  const ox = -back * vz / v, oy = side, oz = back * vx / v;   // ω = back·(v̂×ŷ) + side·ŷ
  b.wx = ox; b.wy = oy; b.wz = oz;                            // 공 메시 회전에 쓰는 각속도(rad/s)
  b.vx += SPIN_KM * (oy * vz - oz * vy) * dt;                 // 마그누스 a = KM·(ω×v)
  b.vy += SPIN_KM * (oz * vx - ox * vz) * dt;
  b.vz += SPIN_KM * (ox * vy - oy * vx) * dt;
  const dec = Math.pow(SPIN_DECAY, dt);
  b.backSpin = back * dec; b.sideSpin = side * dec;
}
function stepGroundBall(b, h) {
  // b = { x, y, z, vx, vy, vz } — updatePlay ground 단계와 같은 적분·바운드·마찰. 바운드하면 true.
  // 타구 스핀이 있으면(b.backSpin != null): 탑스핀(−)은 낮게 튀어 더 뻗고, 백스핀(+)은 높게 뜨며 덜 나간다.
  b.vy += GRAV * h;
  b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  if (b.y <= 0.14) {
    b.y = 0.14;
    const gs = groundSurface(b.x, b.z);
    const sp = (b.backSpin != null) ? clamp(b.backSpin / 140, -1, 1) : 0;
    if (Math.abs(b.vy) > 1.8) { b.vy = -b.vy * (0.46 * (1 + 0.16 * sp)); b.vx *= gs.bounce * (1 - 0.07 * sp); b.vz *= gs.bounce * (1 - 0.07 * sp); if (b.backSpin != null) { b.backSpin *= 0.45; b.sideSpin *= 0.45; } return true; }
    b.vy = 0;
    const fr = Math.pow(gs.roll * (1 - 0.06 * sp), h);
    b.vx *= fr; b.vz *= fr;
    if (b.backSpin != null) { const dg = Math.pow(0.55, h); b.backSpin *= dg; b.sideSpin *= dg; }
  }
  return false;
}

// 내야수(0..3) 땅볼 추격 깊이 제한 — 수비 위치(f.hz) 기준 옆·살짝 앞까지만 끊고 뒤로 길게 쫓지 않는다.
//  · 유격수(2)·2루수(1): f.hz + 2.5m 까지만(뒤로 쫓지 않고 횡이동 우선). 공이 +3.0m 라인을 넘으면 추격 포기 → 외야수 인계.
//  · 1루수(0)·3루수(3): 기존 기본 동작 유지 — 제 쪽 라인으로 흐르는 공은 기존처럼 추격(깊이 허용 ~11m, 기존 최대 목표 21.8m 중 대부분).
//  · 그보다 깊거나 중간으로 빠진 공은 내야수 누구도 쫓지 않고 외야수(LF/CF/RF)가 처리한다.
const INFIELD_LATERAL_Z = 2.5;    // max tz - f.hz (SS/2B가 뒤로 허용되는 최대 깊이)
const INFIELD_BACK_GIVEUP = 3.0;  // b.z > f.hz + 3.0 이면 SS/2B는 추격 포기
const INFIELD_CORNER_Z = 11.0;    // 1B/3B가 뒤로 허용되는 최대 깊이(기존 동작 보존)
const INFIELD_CORNER_GIVEUP = 12.0;
// Find the earliest point on the rolling/bouncing ball's path that a fielder can ACTUALLY reach in front of it
function computeGroundChaser() {
  const b = S.ball;
  const pts = [];
  const sb = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
  const step = 0.07;
  for (let i = 0; i <= 62; i++) {
    pts.push({ x: sb.x, z: sb.z, t: i * step });
    stepGroundBall(sb, step);
    if (Math.hypot(sb.x, sb.z) > FENCE_DIST - 0.8) { pts.push({ x: sb.x, z: sb.z, t: (i + 1) * step }); break; }
  }
  const prevChaser = (S.play && S.play.kind === "hit" && S.play.stage === "ground") ? S.play.chaserIdx : -1;
  let bestIdx = -1, bestP = null, bestScore = 1e9;
  for (let i = 0; i < S.fielders.length; i++) {
    const f = S.fielders[i];
    const lateralInf = (i === 1 || i === 2);   // 2루수·유격수: 뒤로 추격 금지
    const zBack = lateralInf ? INFIELD_LATERAL_Z : INFIELD_CORNER_Z;
    const zGive = lateralInf ? INFIELD_BACK_GIVEUP : INFIELD_CORNER_GIVEUP;
    if (i < 4 && b.z > f.hz + zGive) continue;   // 이미 그 라인을 지나침 → 외야수 인계
    const zCap = i < 4 ? f.hz + zBack : 1e9;
    let chosen = null, chosenK = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      if (p.z > zCap) continue;
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      // realistic reach accounting for accel ramp & modest glove reach (prevents overrunning/getting passed)
      const reach = Math.max(0, p.t - 0.18) * f.speed + 0.55;
      if (d <= reach) { chosen = p; chosenK = k; break; }
    }
    let late = false;
    if (!chosen) {
      if (i < 4) continue;   // 허용 깊이 안에서 닿을 지점이 없다 → 외야수에게 인계
      chosen = pts[pts.length - 1]; chosenK = pts.length; late = true;
    }
    let score = chosen.t + (late ? 8 : 0) + chosenK * 0.001 + Math.hypot(chosen.x - f.x, chosen.z - f.z) * 0.004;
    if (i === prevChaser) score -= 0.15;   // 같은 타구에서 2루수↔유격수가 프레임마다 번갈아 쫓지 않게 유지
    if (score < bestScore) { bestScore = score; bestIdx = i; bestP = chosen; }
  }
  if (bestIdx < 0) { bestIdx = 4; bestP = pts[pts.length - 1]; }
  return { idx: bestIdx, x: bestP.x, z: bestP.z };
}

// 굴러가는 땅볼이 내야수를 지나쳐 외야로 빠질지 실제와 같은 stepGroundBall로 끝까지 굴려 예측한다.
// 내야수(0..3) 누구도 그 경로에 computeGroundChaser와 같은 도달 모델(reach)로 닿지 못하면 '통과'.
// depth = 예상 정지(또는 담장) 지점의 깊이 → goOnHit가 수비수가 잡기 전에 주자를 출발시킨다.
function predictGroundThrough() {
  const b = S.ball;
  const sb = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
  const step = 0.05;
  let through = true, ex = sb.x, ez = sb.z, maxD = Math.hypot(sb.x, sb.z);
  for (let i = 1; i <= 90; i++) {
    stepGroundBall(sb, step);
    const t = i * step;
    const d = Math.hypot(sb.x, sb.z);
    if (d > maxD) maxD = d;
    ex = sb.x; ez = sb.z;
    if (through) {
      for (let fi = 0; fi < 4; fi++) {
        const f = S.fielders[fi];
        // 내야수 추격 깊이 제한 — computeGroundChaser와 같은 도달 모델(SS/2B f.hz+2.5 · 1B/3B f.hz+6.0)
        if (sb.z > f.hz + ((fi === 1 || fi === 2) ? INFIELD_LATERAL_Z : INFIELD_CORNER_Z)) continue;
        const reach = Math.max(0, t - 0.18) * f.speed + 0.55;
        if (Math.hypot(f.x - sb.x, f.z - sb.z) <= reach) { through = false; break; }
      }
    }
    if (d > FENCE_DIST - 0.8 || Math.hypot(sb.vx, sb.vz) < 0.5) break;
  }
  return { through: through, x: ex, z: ez, depth: maxD };
}

// 파울 타구 수비 반응 시작 시각(타구 순간 기준 초) — 공이 뜬 것을 확인하고 반응하는 시간 (45차: 0.50 → 0.36, 파울 타구도 조금 더 빨리 반응해 끝까지 쫓는다)
const FOUL_CHASE_REACT = 0.36;
// 45차: 굴러가는 파울 타구가 최종적으로 멈추는 지점(관중석 벽·경기장 안쪽 경계까지) — updatePlay의 stepGroundBall·foulStandsSurf와
//   같은 물리로 예측한다. 파울 데드볼 판정·주자 복귀 규칙은 그대로 두고, 수비수의 '시각적 추격 목표 좌표'로만 쓴다.
function foulRollRestPoint(maxT) {
  const b = S.ball;
  const sb = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, backSpin: b.backSpin, sideSpin: b.sideSpin };
  const step = 0.06, lim = (maxT != null) ? maxT : 2.6;
  let ex = sb.x, ez = sb.z, t = 0;
  for (let i = 0; i < 48; i++) {
    stepGroundBall(sb, step);
    t += step;
    ex = sb.x; ez = sb.z;
    const syF = foulStandsSurf(sb.x, sb.z);
    if (syF >= 0 && sb.y <= syF + 0.15) break;            // 관중석 앞 벽 — 공이 여기서 멈춘다
    if (Math.hypot(sb.x, sb.z) > FENCE_DIST - 1.1) break;
    if (Math.hypot(sb.vx, sb.vz) < 0.8) break;            // 굴러 멈춤
    if (t >= lim) break;
  }
  return { x: ex, z: ez };
}
function updateFieldersAI(dt) {
  const play = S.play;
  const b = S.ball;
  const isFoulAir = play && play.stage === "air" && (play.foulContact || Math.abs(play.spray) > 45);
  const isFoulPlay = !!(play && (play.foulContact || play.foul));
  const fairReacted = play && play.t >= 0.52;
  // 파울 타구도 페어 타구처럼 타구 순간 뒤 반응해 예상 낙하 지점(관중석이면 경계)으로 쫓아간다
  const foulReacted = play && play.t >= FOUL_CHASE_REACT;
  // 45차: 파울 땅볼/바운드 타구 — 공이 굴러가는 동안은 멈출 지점까지, 관중석·경계에 공이 멈춘 뒤에도 그 공 앞 경계까지 마저 달려간다
  const foulGroundChase = !!(play && play.kind === "hit" && play.stage === "ground" && play.foul && !play.ended);
  let chasing = play && ((play.stage === "air" && ((!isFoulAir && fairReacted) || (isFoulAir && foulReacted))) || (play.stage === "ground" && ((!play.foul && fairReacted) || foulGroundChase)));
  // 파울 타구가 관중석/경계에 멈춰 선 뒤에만 쫓던 수비수는 그 자리에 서서 공을 지켜본다 (45차: 공 앞 경계에 다 도착했을 때도 포함)
  let foulWatch = (play && play.foul && play.stage === "ground" && !foulGroundChase && play.foulChaserIdx != null) ? play.foulChaserIdx : -1;
  let chaser = -1, px = b.x, pz = b.z;
  if (chasing) {
    if (play.stage === "air") {
      let sx = b.x, sy = b.y, sz = b.z, svx = b.vx, svy = b.vy, svz = b.vz;
      const step = 0.06, drag = Math.pow(0.75, step);
      for (let k = 0; k < 100; k++) {
        if (sy <= 0.14) break;
        svx *= drag; svz *= drag;
        svy += GRAV * 1.65 * step;
        sx += svx * step; sy += svy * step; sz += svz * step;
        if (Math.hypot(sx, sz) > FENCE_DIST - 1.1 && sz > 0) break;
        // 파울 지역 관중석으로 들어가는 타구는 관중석 표면에서 멈춘다 — 수비수는 관중석 앞 경계까지만 쫓는다
        if (isFoulAir && svy < 0) {
          const syS = foulStandsSurf(sx, sz);
          if (syS >= 0 && sy <= syS + 0.15) break;
        }
      }
      const tgtP = { x: sx, z: clamp(sz, -10.5, FENCE_DIST - 1.1) };
      if (isFoulAir) clampToFoulChase(tgtP); else clampToStadium(tgtP);
      px = tgtP.x; pz = tgtP.z;
      let minD = 1e18;
      for (let i = 0; i < S.fielders.length; i++) {
        if (pz > 46 && i < 4) continue;
        const f = S.fielders[i];
        const d = Math.hypot(f.x - px, f.z - pz);
        if (d < minD) { minD = d; chaser = i; }
      }
      if (chaser < 0) chaser = 5;
      if (S.mode === "rtts") {
        if (S.rttsPos === "P") {
          // 43차: 투수(P) 뜬공 처리 축소 — 기존 '8.5m 이내 & 내야수보다 2m 멀어도 빼앗음'이 너무 넓었다
          //   마운드 바로 위 팝플라이(낙하점 3.8m 이내)이면서 내야수보다 0.5m 이상 확실히 가까울 때만 투수
          // 44차: launch < 15 저탄성 라인/원바운드성 타구는 투수 chaser 배정에서 제외(공중 포구는 pComeR 반경만) — 뜬공·팝업만 투수 몫
          const pd0 = Math.hypot(S.pitcher.x - px, S.pitcher.z - pz);
          if (play.launch >= 15 && pd0 <= 3.8 && pd0 < minD - 0.5) chaser = 7;
        } else if (S.rttsPos === "C") {
          const cd0 = Math.hypot(px, pz - 0.26);
          if (cd0 <= 9.5) chaser = -2;
        }
      }
    } else if (foulGroundChase) {
      // 45차: 굴러가는 파울 타구 추격 — 가장 가까운 야수(전에 쫓던 foulChaserIdx 가 있으면 1.5m 우선)가 공이 멈출 지점(파울 라인·관중석 경계 끝)으로 끝까지 따라간다.
      //   공이 관중석·경계에 멈춘 뒤에는 그 공 바로 앞 경계 좌표로 마저 달려가고, 0.35m 안에 닿으면 foulWatch(ready_field 자세로 공을 지켜본다)로 전환.
      const live = !play.foulStands && Math.hypot(b.vx || 0, b.vz || 0) > 0.6 && play.foulTimer > 0.02;
      const tgt = live ? foulRollRestPoint(play.foulTimer) : { x: b.x, z: b.z };
      clampToFoulChase(tgt);
      const prevF = play.foulChaserIdx;
      let bd = 1e18;
      for (let i = 0; i < 7; i++) {
        const f = S.fielders[i];
        const d = Math.hypot(f.x - tgt.x, f.z - tgt.z) - (i === prevF ? 1.5 : 0);
        if (d < bd) { bd = d; chaser = i; }
      }
      if (chaser < 0) chaser = 5;
      px = tgt.x; pz = tgt.z;
      if (Math.hypot(S.fielders[chaser].x - px, S.fielders[chaser].z - pz) < 0.35) { chasing = false; foulWatch = chaser; }
    } else {
      const g = computeGroundChaser();
      chaser = g.idx; px = g.x; pz = g.z;
      if (S.mode === "rtts") {
        if (S.rttsPos === "P") {
          const gp = rttsPitcherGroundReach();
          if (gp) { chaser = 7; px = gp.x; pz = gp.z; }
        } else if (S.rttsPos === "C") {
          const cc = rttsCatcherGroundReach();
          if (cc) { chaser = -2; px = cc.x; pz = cc.z; }
        }
      }
    }
    play.chaserIdx = chaser;
    if (isFoulAir || foulGroundChase) play.foulChaserIdx = chaser;
  }
  // 컷오프 예고: 외야수가 공을 처리할 상황이고 리드 주자가 3루/홈으로 달리고 있으면
  // 유격수(좌·중견수) / 2루수(우익수)가 미리 컷오프 자리로 스퍼트해 들어간다
  let preCut = -1, preCutSpot = null;
  if (chasing && !isFoulPlay && !play.foul && chaser >= 4 && chaser <= 6) {
    const _lr = pickLeadThreat();
    let _ptgt = (_lr && _lr.dest >= 3) ? _lr.dest : 0;
    if (!_ptgt && play.stage === "air") {
      // 플라이 태그업 대비: 깊은 타구(낙하 지점 66m+/76m+)에 3루/2루 주자가 있으면 포구 전부터 컷오프 자리로 미리 들어간다
      const _dep = Math.hypot(px, pz);
      for (let _ri = 0; _ri < S.runners.length; _ri++) {
        const _rr = S.runners[_ri];
        if (_rr.isBatter || _rr.state === "out" || _rr.state === "score") continue;
        if (_rr.orig === 3 && _dep >= 66) _ptgt = Math.max(_ptgt, 4);
        else if (_rr.orig === 2 && _dep >= 76) _ptgt = Math.max(_ptgt, 3);
      }
    }
    if (_ptgt >= 3) {
      preCut = cutoffManFor(chaser);
      preCutSpot = cutoffSpotFor(_ptgt, px, pz, preCut);
    }
  }
  // 17차: 외야(특히 중견수)로 타구가 가면 외야수가 공을 잡아 송구하기 전부터 2루 베이스 커버가 먼저 들어가 글러브 대고 기다린다.
  //  · 중견수·우익수·좌익수 타구 → 2루수(1)가 2루 베이스로 전력질주(2루 송구 수신자와 같은 기준: holder !== 1 → 2루수)
  //  · 2루수가 그 외야수의 컷오프맨으로 빠지는 날(우익수 → 2루수)엔 유격수(2)가 2루를 커버(coverManForOutfield)
  //  · 외야수가 공을 쥐고 있는 동안(hold·포구 caught)에도 같은 선수가 2루 베이스를 지킨다
  const ofChaser = !!(chasing && !isFoulPlay && !play.foul && chaser >= 4 && chaser <= 6);
  const ofHolderIdx = (play && play.kind === "hit" && !play.ended && !play.foul && !play.foulContact && !play.hr)
    ? ((play.stage === "hold" && play.holder >= 4 && play.holder <= 6) ? play.holder
      : ((play.stage === "caught" && play.caughtBy >= 4 && play.caughtBy <= 6) ? play.caughtBy : -1))
    : -1;
  const cover2B = ofChaser ? coverManForOutfield(preCut)
    : (ofHolderIdx >= 4 ? coverManForOutfield(-1) : -1);
  const throwing = play && (play.stage === "windup" || play.stage === "throw" || play.stage === "after");
  // a live forced runner means the cover man has to beat the throw to the bag: he sprints the whole way and
  // brakes only on the base (no 2.2m easy-approach ramp) instead of arriving late and being snapped onto the bag
  const coverThreat = S.runners.some((r) => !r.isBatter && (r.state === "run" || r.state === "retreat"));
  // 10차: 타자주자가 1루로 뛰고 있으면 1루 커버도 전력질주 — 기존엔 비포스 주자만 threat 로 봐서 1루수가 걸어갔다
  const batterThreat = !!play && S.runners.some((r) => r.isBatter && r.state === "run" && r.cur < 1);
  const firstCoverSprint = coverThreat || batterThreat;
  // 10차: 공이 수비수 손에 머무는 hold 구간(내가 땅볼을 잡고 송구 버튼을 누르기 전·피벗 대기)에도 1B·3B 는 베이스 커버 유지
  const holdCover = !!(play && play.kind === "hit" && !play.ended && !play.foul && !play.foulContact && !play.hr && play.stage === "hold");
  for (let i = 0; i < S.fielders.length; i++) {
    const f = S.fielders[i];
    if (S.mode === "rtts" && rttsIsMyIdx(i)) { rttsAimFielder(f); continue; }   // 내 포지션(1B·3B·SS·…)이면 조작권 100% 내 선수
    f._coverSprint = false;
    f._cutoffRun = false;
    f._chase = !!chasing && i === chaser;
    f._foulWatch = i === foulWatch;
    f._foulChase = !!(chasing && i === chaser && (isFoulAir || foulGroundChase)) || (i === foulWatch);   // 45차: 파울 타구 추격·관전 중(넓은 경계·시선·속도 처리)
    if (throwing) {
      if (play.holder === i) { f.tx = f.x; f.tz = f.z; }
      else if (play.throwTarget === 200 && i === (play.cutoffIdx != null ? play.cutoffIdx : 2)) {
        const cp = play.cutoffPos;
        if (cp) { f.tx = cp.x; f.tz = cp.z; }
        else {
          const hf = getDefender(play.holder);
          f.tx = hf ? clamp(hf.x * 0.42, -16, 16) : 0;
          f.tz = hf ? clamp(hf.z * 0.48, 28, 42) : 34;
        }
        f._coverSprint = true; f._cutoffRun = true;
      }
      else if (play.throwTarget === 1 && i === 0) { f.tx = BASE_POS[1].x; f.tz = BASE_POS[1].z; f._coverSprint = firstCoverSprint; }
      else if (play.throwTarget === 2 && ((play.holder !== 1 && i === 1) || (play.holder === 1 && i === 2))) { f.tx = BASE_POS[2].x; f.tz = BASE_POS[2].z; f._coverSprint = true; }   // 17차: 2루 송구 수신자는 항상 전력질주로 베이스 커버
      else if (play.throwTarget === 3 && i === 3) { f.tx = BASE_POS[3].x; f.tz = BASE_POS[3].z; f._coverSprint = coverThreat; }
      else if (play.throwTarget === 4 && i === 0 && play.stage !== "after") { f.tx = 2.8; f.tz = -3.0; f._coverSprint = true; }   // 10차: 홈 송구 때 1B 가 홈 뒤로 백업
      // 10차: 송구가 다른 베이스(중계·컷오프)로 가는 동안에도 1B·3B 는 자기 베이스 커버를 유지(다음 송구·중계 대비)
      else if (i === 0) { f.tx = BASE_POS[1].x; f.tz = BASE_POS[1].z; f._coverSprint = firstCoverSprint; }
      else if (i === 3) { f.tx = BASE_POS[3].x; f.tz = BASE_POS[3].z; f._coverSprint = coverThreat; }
      else { f.tx = f.hx; f.tz = f.hz; }
      continue;
    }
    if (!chasing) {
      if (i === foulWatch) { f.tx = f.x; f.tz = f.z; }   // 파울 데드볼: 쫓던 수비수는 그 자리에 멈춰 지켜본다
      else if (holdCover && i === 0) { f.tx = BASE_POS[1].x; f.tz = BASE_POS[1].z; f._coverSprint = firstCoverSprint; }   // 10차: 공을 쥔 채 송구 대기 중 1B 커버 유지
      else if (holdCover && i === 3) { f.tx = BASE_POS[3].x; f.tz = BASE_POS[3].z; f._coverSprint = coverThreat; }   // 10차: 3B 커버 유지
      else if (cover2B >= 0 && (i === 1 || i === 2) && i === cover2B) { f.tx = BASE_POS[2].x; f.tz = BASE_POS[2].z; f._coverSprint = true; }   // 17차: 외야수가 공을 쥔 동안 2루 베이스 커버 유지(기본 2루수, 2루수가 컷오프면 유격수)
      else if (holdCover && (i === 1 || i === 2) && coverThreat && cover2B < 0) { f.tx = BASE_POS[2].x; f.tz = BASE_POS[2].z; f._coverSprint = true; }   // 10차: 주자가 뛰면 2루 커버 유지
      else { f.tx = f.hx; f.tz = f.hz; }
      continue;
    }
    if (i === chaser) { f.tx = px; f.tz = pz; }
    else if (preCut === i && preCutSpot) { f.tx = preCutSpot.x; f.tz = preCutSpot.z; f._coverSprint = true; f._cutoffRun = true; }
    else if (isFoulPlay) { f.tx = f.hx; f.tz = f.hz; }   // 파울은 주자가 없어 베이스 커버로 움직이지 않는다
    else if (i === 0) { f.tx = BASE_POS[1].x; f.tz = BASE_POS[1].z; f._coverSprint = firstCoverSprint; }
    else if (i === 1) {
      // 2루수·유격수는 뛰는 주자가 있을 때(포스·병살)만 2루 베이스로 커버 들어가고,
      // 그 외에는 5.2m 뒤(2루 방향)로 뛰지 않고 수비 위치에서 다음 플레이를 받는다.
      // 17차: 외야 타구(중견수 등)면 송구 전부터 2루 베이스로 전력질주해 글러브 대고 대기(cover2B === 1)
      if (cover2B === 1 || (coverThreat && cover2B < 0)) { f.tx = BASE_POS[2].x; f.tz = BASE_POS[2].z; f._coverSprint = true; }
      else { f.tx = f.hx; f.tz = f.hz; }
    }
    else if (i === 2) {
      if (cover2B === 2 || (chaser === 1 && coverThreat && cover2B < 0)) { f.tx = BASE_POS[2].x; f.tz = BASE_POS[2].z; f._coverSprint = true; }
      else { f.tx = f.hx; f.tz = f.hz; }
    } else if (i === 3) { f.tx = BASE_POS[3].x; f.tz = BASE_POS[3].z; f._coverSprint = coverThreat; }   // 10차: 3B 가 제자리에 서 있지 않고 3루 베이스를 커버(송구 대비)
    else { f.tx = f.hx; f.tz = f.hz; }
  }
  const pt = S.pitcher;
  if (S.mode === "rtts" && S.rttsPos === "P") {
    rttsAimPitcher(pt);
  } else if (chasing && chaser === 7) {
    pt.tx = px; pt.tz = pz;
  } else if (play && play.stage === "windup" && play.holder === 7) {
    pt.tx = pt.x; pt.tz = pt.z;
  } else if ((chasing && chaser === 0) || (play && (play.stage === "windup" || play.stage === "throw") && play.holder === 0 && play.throwTarget === 1)) {
    pt.tx = BASE_POS[1].x; pt.tz = BASE_POS[1].z;
  } else { pt.tx = 0; pt.tz = MOUND_Z; }
  moveFielders(dt);
  movePitcher(dt);
  if (S.mode === "rtts") rttsStepCatcher(dt);
}

function snapLeadRunners() {
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.state === "lead") {
      const bp = BASE_POS[r.cur];
      r.x = bp.x; r.z = bp.z; r.dest = r.cur; r.state = "hold";
    }
  }
}

function pickLeadThreat() {
  let best = null;
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    // Ignore runners standing still on a base (hold/lead/out/score) so fielders don't throw needlessly to 3B!
    if (r.state !== "run" || r.cur >= r.dest) continue;
    if (!best) { best = r; continue; }
    if (r.dest > best.dest) best = r;
    else if (r.dest === best.dest && !r.isBatter && best.isBatter) best = r;
  }
  if (best) return best;
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.state !== "retreat") continue;
    if (!best || r.dest > best.dest) best = r;
  }
  return best;
}

// ── 외야 → 내야 컷오프 릴레이 ──
// 외야수(좌·중·우)가 3루/홈으로 던질 거리가 45m 이상이고 그쪽으로 뛰는 주자가 있으면
// 유격수(좌·중견수 담당) 또는 2루수(우익수 담당)가 컷오프맨으로 들어가 중계 송구를 잇는다.
//  · 컷오프 자리: 베이스(홈/3루)에서 외야수의 볼 위치를 잇는 선상, 홈은 42%·3루는 36% 지점(가까이 20m/14m~38m/26m)
//  · 수신 → 회전 → 송구 템포: CUTOFF_WINDUP(0.40s) · 송구 계수 1.00 (기존 CF→SS→홈 전용 0.42s·0.98보다 반 박자 빠르게)
const CUTOFF_MIN_DIST = 45;
const CUTOFF_WINDUP = 0.40;
// 컷오프수는 외야수가 던진 공을 정면으로 마주 보며 서지 않고, 몸을 목표(홈/3루) 쪽으로 열어 둔 오픈 스탠스로 받는다
// (어깨는 최대 CUTOFF_OPEN≈54°까지 목표 쪽, 고개만 뒤 흥미로 공을 따라간다) — 포구 뒤 180° 스핀 대신 약 55°만 돌아 던진다.
const CUTOFF_OPEN = 0.95;
function cutoffStanceYaw(fx, fz, bx, bz, target) {
  const t = basePos(target || 4);
  const dy = Math.atan2(t.x - fx, t.z - fz);
  const by = Math.atan2(bx - fx, bz - fz);
  const off = Math.atan2(Math.sin(by - dy), Math.cos(by - dy));
  return dy + clamp(off, -CUTOFF_OPEN, CUTOFF_OPEN);
}
function cutoffManFor(ofIdx) { return ofIdx === 6 ? 1 : 2; }   // 우익수 → 2루수, 좌익수·중견수 → 유격수
// 17차: 외야 타구 때 2루 베이스 커버 담당 — 기본은 2루수(1)(2루 송구 수신자와 같은 기준: holder !== 1 → 2루수).
//  단 그 외야수의 컷오프맨이 2루수로 빠지는 날(우익수 → cutoffManFor(6) = 1)엔 유격수(2)가 2루를 커버한다.
function coverManForOutfield(cutoffIdx) {
  return cutoffIdx === 1 ? 2 : 1;
}
function cutoffDistFor(target, dist) {
  if (target === 4) return clamp(dist * 0.42, 20, 38);
  return clamp(dist * 0.36, 14, 26);
}
function cutoffSpotFor(target, bx, bz, ci) {
  const tb = basePos(target);
  const dx = bx - tb.x, dz = bz - tb.z;
  const d = Math.max(1, Math.hypot(dx, dz));
  const dist = cutoffDistFor(target, d);
  const o = { x: tb.x + dx / d * dist, z: tb.z + dz / d * dist };
  clampToStadium(o);
  return o;
}
// 외야수(4=좌·5=중·6=우)가 3루/홈으로 던지는 장거리(45m+) 송구면 컷오프 릴레이를 배정하고 throwTarget 200(컷오프행)을 돌려준다.
// 그 외에는 원래 target을 그대로 돌려준다. (땅볼 처리 · 태그업 송구 공용)
function assignOutfieldCutoff(play, idx, target) {
  play.cutoffToHome = false; play.cutoffPending = false; play.cutoffIdx = -1; play.cutoffTarget = -1; play.cutoffPos = null;
  play.pickupIdx = idx;
  if (idx >= 4 && idx <= 6 && target >= 3) {
    const tbag = basePos(target);
    const dBag = Math.hypot(tbag.x - S.ball.x, tbag.z - S.ball.z);
    if (dBag >= CUTOFF_MIN_DIST) {
      const ci = cutoffManFor(idx);
      play.cutoffPending = true;
      play.cutoffIdx = ci;
      play.cutoffTarget = target;
      play.cutoffPos = cutoffSpotFor(target, S.ball.x, S.ball.z, ci);
      play.cutoffToHome = target === 4;
      return 200;
    }
  }
  return target;
}

// ── 내야 땅볼 줍기(scoop) → 트랜스퍼(gather) → 발놀림(plant/stride) → 송구 연속 동작 ──
// 사용자: "주워서 송구까지가 부자연스러워" / "잡고 스텝 밟고 던져야지" / "시간 넉넉할때는 송구 천천히 하는것도 멋있던데" /
//         "공 주름 보고 던지기" — 내야수(idx 0..3, 7)가 굴러오는 공을 주울 때만 적용한다(기존 원 포즈/릴레이/태그업/컷오프 불변).
//  · 급할 때(fast): 0.44초 기존 윈드업 그대로 — 빠른 scoop → 트랜스퍼 → plant 스텝 → stride 스텝 → 릴리스 (ETA·아웃 판정 보존)
//  · 여유 클 때(slow): 주자 ETA − 기존 송구 ETA ≥ 0.70초면 윈드업 +0.30초(총 0.74초) — 한 템포 더 여유로운 scoop → gather hold +
//    공 실밥 보는 짧은 시선(약 0.16초) → 리셋 셔플 → plant → stride(크로우홉) → 힘 뺀 릴리스. 그래도 주자보다 최소 0.40초 먼저 도착.
// 타임라인(prog: 윈드업 0→1, 팔로스루 1→1.35). 좌표는 오른손잡이 내야수의 로컬 좌표(+z=목표 방향, +x=오른쪽, y=위).
const GS_TL = {
  fast: { relaxed: false, attach: 0.20, carryEnd: 0.26, xferA: 0.32, xferB: 0.42, turnA: 0.28, turnB: 0.86, entryEnd: 0.17,
          total: 0.82, preShift: 0.68, rootKeys: [[0.00, 0], [0.42, 0], [0.58, 0.12], [0.80, 0.54], [1.00, 0.68], [1.30, 0.82]] },
  slow: { relaxed: true, attach: 0.17, carryEnd: 0.25, xferA: 0.30, xferB: 0.40, turnA: 0.52, turnB: 0.90, entryEnd: 0.16,
          total: 0.80, preShift: 0.66, rootKeys: [[0.00, 0], [0.40, 0], [0.52, 0.04], [0.64, 0.16], [0.86, 0.54], [1.00, 0.66], [1.30, 0.80]] }
};
const GS_SLOW_MARGIN = 0.70;   // 이 이상 여유가 있으면 여유 있는(천천히/실밥 확인) 송구
const GS_SLOW_EXTRA = 0.30;    // 여유 송구에서 늘리는 윈드업 시간(초) — 남는 여유는 최소 0.40초 확보
// 땅볼 줍기~송구 동안 수비수의 실제 위치(f.x/f.z): 접근(공 앞 0.44m까지) → stand → [fast: plant+stride / slow: 리셋 셔플+plant+stride] → drive → 팔로스루 스텝
function groundScoopPos(play, prog) {
  const gs = play && play.groundScoop;
  if (!gs) return null;
  const tl = gs.tl || GS_TL.fast;
  if (prog <= tl.attach) {
    const u = smooth(0, tl.attach, prog);
    return { x: lerp(gs.fromX, gs.standX, u), z: lerp(gs.fromZ, gs.standZ, u) };
  }
  const d = kf(prog, tl.rootKeys) * gs.shiftK;
  return { x: gs.standX + gs.tx * d, z: gs.standZ + gs.tz * d };
}

// ── 외야 플라이 포구(catchHold) → 가슴 gather → 크로우홉 송구 타임라인 ──
// 윈드업 0.42초(도착 시각·판정 불변) 안에서 진입 구간을 '포구 프레임 이후 경과 시간(초)' 기준으로 잡는다(e = 경과 − 포구프레임).
//   e = 0(포구 프레임): wait_catch 자세 그대로(holdBlend 1 → 포구 순간 포즈 팝 없음, dt 무관)
//   0~0.08초: 글러브가 공을 품고 가슴 gather로 내려온다(약 5프레임, 프레임당 0.15m — 기존 0.19m)
//   0.08~0.115초: 가슴 앞에서 글러브→오른손 전환(두 손이 0.08m 간격 — 공-손 접착, 공 이동 ~0.08m)
//   0.115~끝: throw 포즈 0.14→1.00 (knee load → stride → overhand release → follow-through)
//   루트 전진(hop)·몸 회전도 같은 재타이밍 진행도(pp)를 따라 움직인다(진입 중 발 미끄러짐 없음).
const CATCH_DROP_TIME = 0.08, CATCH_XFER_A = 0.08, CATCH_XFER_B = 0.115, CATCH_POSE_HOLD = 0.14;
// 14차: 공을 잡은 직후(caught) 글러브를 가슴 높이(ready)로 내리는 짧은 cross-fade 시간(초) — 만세 자세 유지 0초(≤0.15초)
const CATCH_DOWN_FADE = 0.12;
// 비선형 리타이밍: 전환(0.115초) 이후 남은 시간(q 0→1)을 throw 포즈 진행도(p 0.14→1.00)에 1:1로 붙이지 않고,
// 손이 가장 빠르게 움직이는 구간(arm cock p 0.19~0.33 · 릴리스 p 0.85~1.00)에 시간을 더 주고
// 거의 정지에 가까운 구간(가슴 gather 직후 p 0.14~0.19 · p 0.33~0.44)의 시간을 덜어낸다.
// → handR 최대 프레임 이동 0.254 → 0.188m/frame (RF)·0.256 → 0.186 (CF). 윈드업 0.42초·릴리스 시각(p=1.00 at q=1)·포구 프레임은 그대로.
const CATCH_WARP = [
  [0.000, 0.1400], [0.050, 0.1862], [0.100, 0.2183], [0.150, 0.2473], [0.200, 0.2868], [0.250, 0.3343],
  [0.300, 0.3819], [0.350, 0.4295], [0.400, 0.4770], [0.450, 0.5246], [0.500, 0.5722], [0.550, 0.6197],
  [0.600, 0.6673], [0.650, 0.7149], [0.700, 0.7624], [0.750, 0.8100], [0.800, 0.8529], [0.850, 0.8871],
  [0.900, 0.9317], [0.950, 0.9623], [1.000, 1.0000]
];
function catchWarpPose(q) {
  q = clamp(q, 0, 1);
  const W = CATCH_WARP;
  for (let i = 1; i < W.length; i++) {
    if (q <= W[i][0]) {
      const a = W[i - 1], b = W[i];
      return a[1] + (b[1] - a[1]) * ((q - a[0]) / Math.max(1e-6, b[0] - a[0]));
    }
  }
  return 1;
}
function catchRetimeProg(prog, T, el0) {
  const e = Math.max(0, clamp(prog, 0, 1) * T - (el0 || 0));
  const T2 = Math.max(0.1, T - (el0 || 0));
  if (e <= CATCH_XFER_B) return CATCH_POSE_HOLD * (e / CATCH_XFER_B);
  return catchWarpPose((e - CATCH_XFER_B) / Math.max(0.05, T2 - CATCH_XFER_B));
}

// ── 컷오프/릴레이 수신(recvThrow) 재타이밍: 0.40초 윈드업 안에서 수신 → 회전 → 송구를 고르게 나눈다 ──
//   구 버전은 prog 0→1을 throw 포즈에 1:1로 붙여: 포구 직후 0.067초 만에 가슴→어깨 뒤 arm cock(로컬 0.53m)가
//   3프레임에 휘몰아쳤고(handR 0.253m/frame, k235 피크), 글러브→오른손 전환은 오른손이 이미 빠져나가는 중에
//   이뤄져 공이 프레임당 0.145m 튀었으며, 몸 회전(약 140°)은 prog 0.14~0.70에 몰려 릴리스 프레임에도 목표에서
//   34.5° 덜 돌아 있었다. 이제: 글러브 흡수 0.075초(q 0~0.167, p 0~0.01 유지) → 가슴 gather 하강(q 0.167~0.317, p→0.16)
//   → 전환(q 0.317~0.417, p 0.16→0.22, 두 손 간격 ~0.12m) → arm cock(q 0.417~0.60, p 0.22→0.34, 4.4프레임)
//   → 남은 q 0.60~1.00(9.6프레임)에 p 0.34→1.00을 고르게. 몸 회전은 오픈 스탠스(cutoffStanceYaw)에서 목표까지 약 0.95rad만
//   q 0.12~0.88에 돌고, 포구 후 셔플(runPhase)은 끈다. 윈드업 0.40초·릴리스 시각(q=1)·도착 판정 시각은 그대로.
const RECV_CATCH_T = 0.075, RECV_XFER_A = 0.16, RECV_XFER_B = 0.22, RECV_TURN_A = 0.12, RECV_TURN_B = 0.88;
const RECV_WARP = [
  [0.0000, 0.0000], [0.1667, 0.0100], [0.3167, 0.1600], [0.4167, 0.2200], [0.6000, 0.3400], [0.6583, 0.4600],
  [0.7167, 0.6000], [0.7750, 0.7200], [0.8792, 0.8600], [1.0000, 1.0000]
];
function recvWarpPose(q) {
  q = clamp(q, 0, 1);
  const W = RECV_WARP;
  for (let i = 1; i < W.length; i++) {
    if (q <= W[i][0]) {
      const a = W[i - 1], b = W[i];
      return a[1] + (b[1] - a[1]) * ((q - a[0]) / Math.max(1e-6, b[0] - a[0]));
    }
  }
  return 1;
}

function beginThrow(idx) {
  const play = S.play, f = getDefender(idx);
  if (S.mode === "rtts" && play && play.kind === "hit" && play.rttsNear && !play.rttsTouched && !play.rttsErr && idx !== rttsMyIdx() && !play.rttsPivot && !play.foul && !play.foulContact && !play.caught) rttsRegisterError(play);
  f.groundScoopThrow = false;   // 새 송구 시작 — 땅볼 scoop 시퀀스는 아래에서만 켠다
  play.groundScoop = null; play.relaxedThrow = false;   // 이전 포구/중계 정보 초기화 (이번 송구가 땅볼 포구일 때만 다시 설정)
  play.throwBounce = null; play.throwStyle = null;      // 32차: 이전 송구의 원바운드/스타일 초기화 (아래에서 다시 선택)
  const _diveWas = f.diveT > 0;
  if (_diveWas && !play.divingStop) f.diveT = 0;   // 공을 잡았으면 남은 다이빙 자세를 끊고 바로 일어서 송구
  const pDepth = Math.hypot(S.ball.x, S.ball.z);
  play.pickupDepth = pDepth;
  play.pickupInfielder = idx <= 3 || idx === 7;
  // an outfielder picking the ball up = the ball got through: send runners
  if (idx >= 4 && idx !== 7) goOnHit(S.ball.x, S.ball.z);
  // save where the ball actually was so the glove-to-hand transfer blends smoothly (no teleport snap)
  play.pickupStart = { x: S.ball.x, y: S.ball.y, z: S.ball.z };
  // 2·3루 추가 진루는 정적 거리 컷이 아니라 실제 승부(주자 ETA vs 송구 ETA)로 정한다.
  // 기존에는 pDepth<70(갭 62) 밖이면 무조건 2루로 뛰게 해서, 잡히는 타구도 2루에서 아웃되는 경우가 많았고
  // 반대로 잡기 쉬운 타구는 2루타가 아예 없었다. 이제 goOnHit가 적극적으로 2루/3루를 찍어도,
  // 송구가 주자보다 0.32초 이상 빨리 도착하면 무리하지 않고 직전 베이스에 머문다(타자는 1루, 3루 도전 중이면 2루).
  // 송구 ETA는 releaseThrow의 실제 구속모델(아웃필드 32.5×0.85, 담장타 0.84, 인필드 31.5×0.96)과 준비동작 시간을 반영한다.
  const _leagueSpd = throwLeagueSpeed();   // 32차: 리그별 송구 구속(고교 ×0.95 · KBO ×1.00 · MLB ×1.06) — releaseThrow 와 같은 배율
  const throwEtaTo = (bag) => {
    const tp = basePos(bag);
    const dd = Math.hypot(tp.x - S.ball.x, tp.z - S.ball.z);
    if (idx <= 3 || idx === 7) return 0.44 + Math.max(0, dd - 1.4) / (30.0 * _leagueSpd);
    const direct = play.wallHit ? (0.56 + Math.max(0, dd - 1.4) / (27.3 * _leagueSpd)) : (0.52 + Math.max(0, dd - 1.4) / (29.5 * _leagueSpd));
    // 45m 이상 3루·홈 송구는 컷오프 릴레이를 거친다 — 1차 송구 + 회전·송구(CUTOFF_WINDUP) + 2차 송구 시간으로 계산
    if (bag >= 3 && dd >= CUTOFF_MIN_DIST) {
      const cd = cutoffDistFor(bag, dd);
      const first = (play.wallHit ? 0.56 : 0.52) + Math.max(0, dd - cd - 1.4) / ((play.wallHit ? 32.5 * 0.84 : 32.5 * 0.92) * _leagueSpd);
      const second = CUTOFF_WINDUP + Math.max(0, cd - 1.4) / (31.5 * _leagueSpd);
      return first + second;
    }
    return direct;
  };
  // 앞선 비포스 주자(1·2루)가 3루로 뛰는 경우에도 같은 송구 ETA 승부를 본다 — 송구가 0.30초 이상 빠르면
  // 무리하지 않고 2루에 머물거나(이미 2루를 지났으면) 2루로 되돌아온다. 2루 주자가 포스일 때만 3루까지 가야 한다.
  const forcedAt = play.forcedAtPlay || [false, false, false];
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.isBatter || r.state !== "run" || r.cur >= r.dest || r.dest !== 3) continue;
    if (r.orig >= 2 && forcedAt[r.orig - 1]) continue;   // 2루 포스 주자는 3루까지 가야 한다
    const rs = Math.max(r.speed || 10.3, 1);
    let eta3B;
    if (r.cur === 2) eta3B = Math.hypot(BASE_POS[3].x - r.x, BASE_POS[3].z - r.z) / rs;
    else {
      // 1루에서 3루까지 노리는 경우: 2루 경유(1루→2루는 전력질주 SPRINT_2B)
      const d2 = Math.hypot(BASE_POS[2].x - r.x, BASE_POS[2].z - r.z);
      eta3B = d2 / Math.max(rs, SPRINT_2B * leagueRunMul()) + 27.4 / rs;
    }
    if (eta3B > throwEtaTo(3) - 0.30) {
      if (r.cur === 2) { r.dest = 2; r.state = "retreat"; }
      else r.dest = 2;
    }
  }
  const br = S.runners.find((r) => r.isBatter && r.state !== "out" && r.state !== "score");
  // 앞선 주자가 더 먼 베이스로 뛰고 있으면 송구는 그쪽(3루/홈)으로 간다 — 그 타구의 배터 2루는 승부 대상이 아니므로
  // 브레이크 없이 그대로 달려 2루타를 노린다(예전 동작과 동일).
  // 35차: `>=` → `>` — 앞선 주자가 타자주자와 '같은 베이스'로 향하는 경우(예: 깊은 타구에서 1루 주자가 3루를 포기하고
  //   2루로 되돌아온 dest=2)까지 여기서 걸러 버리면 타자주자의 2루 ETA 판정이 통째로 건너뛰어져, 1루 주자가 이미 2루에
  //   안착한 뒤에도 타자주자가 dest=2 로 남아 뒤늦은 2루 송구 도착 순간 '2루 송구 아웃'으로 오판됐다.
  const brIsLead = br && !S.runners.some((r) => r !== br && r.state !== "out" && r.state !== "score" && r.dest > br.dest && r.cur < r.dest);
  if (br && brIsLead && br.state === "run" && br.cur <= 1 && br.dest >= 2) {
    const dTo1B = Math.hypot(BASE_POS[1].x - br.x, BASE_POS[1].z - br.z);
    const dTo2B = br.cur === 0 ? dTo1B + 27.4 : Math.hypot(BASE_POS[2].x - br.x, BASE_POS[2].z - br.z);
    const eta2B = br.cur === 0 ? dTo1B / (br.speed || 9.3) + 27.4 / (SPRINT_2B * leagueRunMul())
                               : dTo2B / Math.max(br.speed || 9.3, SPRINT_2B * leagueRunMul());
    if (br.cur === 0 || eta2B > throwEtaTo(2) - 0.32) {
      br.dest = 1;
      if (br.cur === 1) br.state = "retreat";
    } else if (br.dest >= 3) {
      const eta3B = eta2B + 27.4 / (br.speed || 9.3);
      if (eta3B > throwEtaTo(3) - 0.32) br.dest = 2;
    }
  } else if (br && brIsLead && br.state === "run" && br.cur === 2 && br.dest >= 3) {
    const eta3B = Math.hypot(BASE_POS[3].x - br.x, BASE_POS[3].z - br.z) / (br.speed || 9.3);
    if (eta3B > throwEtaTo(3) - 0.32) { br.dest = 2; br.state = "retreat"; }
  }
  // 35차: 앞선 주자의 최종 목적지가 타자주자와 같은 베이스면 타자주자는 그 베이스로 더 진루하지 않는다(직전 베이스로 복귀).
  //   · 위 3루 ETA 루프에서 1루 주자가 3루를 포기하고 dest=2 로 돌아온 경우, 타자주자가 2루 ETA 승부에서 이기면(eta2B ≤ 송구 ETA)
  //     타자주자도 dest=2 로 남아 이미 2루에 안착한 주자와 겹치거나, 2루 송구 도착 시 타자주자가 '2루 송구 아웃'으로 오판됐다.
  //   · 같은 목적지의 앞선 주자가 있으면 타자주자는 진루를 포기하고 직전 베이스(1루)로 돌아간다.
  if (br && br.state === "run" && br.dest > 1 && br.cur < br.dest && S.runners.some((r) => r !== br && r.state !== "out" && r.state !== "score" && r.dest === br.dest)) {
    br.dest = Math.max(1, br.cur);
    if (br.cur >= 1) br.state = "retreat";
  }
  const lead = pickLeadThreat();
  if (!lead) {
    // All runners already safely on base — hold the ball calmly instead of throwing needlessly
    play.stage = "caught"; play.caught = false; play.holder = idx; play.stageT = 0;
    S.ball.vx = 0; S.ball.vy = 0; S.ball.vz = 0; S.ball.trail = [];
    playSound("mitt");
    updateHUD();
    return;
  }
  let target = lead.dest;
  if ((idx >= 4 && idx !== 7) || pDepth >= 44) target = Math.max(2, target);
  // 장거리(45m+) 3루/홈 송구는 컷오프 중계: 외야수 → 유격수(좌·중)/2루수(우) → 3루/홈
  target = assignOutfieldCutoff(play, idx, target);
  play.throwTarget = target;
  play.throwFromInfield = idx <= 3 || idx === 7;

  // Distinguish routine set-feet catches vs off-balance / running-away / diving grabs
  const tp = throwDestPos(play);
  const destYaw = Math.atan2(tp.x - f.x, tp.z - f.z);
  const turnAng = Math.abs(Math.atan2(Math.sin(destYaw - f.yaw), Math.cos(destYaw - f.yaw)));
  const chaseDist = Math.hypot(f.x - f.hx, f.z - f.hz);
  const wasDiving = _diveWas || f.diveT > 0 || f.pose === "dive" || !!play.divingStop;
  let windup = 0.44;
  let throwFactor = 1.02;
  if (play.divingStop) {
    // dive-slide knock-down (0.00–0.38) → gather on the knee & slower seated throw (0.38–1.00)
    windup = DIVE_STOP_WINDUP; throwFactor = 0.72;
  } else if (wasDiving) {
    windup = 0.78; throwFactor = 0.82;
  } else if (play.wallHit) {
    // carom off the wall: quick crow-hop relay from deep outfield
    windup = 0.56; throwFactor = 0.84;
  } else if (chaseDist > 9.5) {
    windup = 0.52; throwFactor = 0.92;
  } else if (play.throwFromInfield) {
    // realistic infield gather, set feet, and throw (ground outs / double-play feeds)
    windup = 0.44; throwFactor = 0.96;
  } else if (turnAng > 1.35) {
    windup = 0.54; throwFactor = 0.92;
  }

  // quick low-stride throw for infielders (and the pitcher) when not recovering from a dive
  play.quickThrow = (idx <= 3 || idx === 7) && !play.divingStop && !wasDiving;

  // ── 땅볼/라이너 포구: scoop → gather → 발놀림 → 송구 연속 동작 설정 (fromGroundPick) ──
  //  내야(0..3,7)뿐 아니라 외야수(4..6)가 떨어지는 라이너·안타성 타구를 주워 송구할 때도 같은 scoop→crow-hop 흐름을 쓴다.
  //  (기존 외야 포구는 서 있는 채로 공이 땅에서 가슴으로 0.13초 만에 날아오고 첫 프레임에 run→throw로 튀었다.)
  //  담장 직격 반동구(wallHit)도 같은 흐름: 튕겨 나온 공에 글러브를 내리고(공 정지 → attach dG 0)→ 전환→plant/stride→오버핸드 릴리스.
  //  (기존 wallHit은 구 throw 포즈로 1프레임 스냅 + 공이 최대 1.4m 날아서 글러브에 박혔고, catchYaw도 홈쪽 고정 f.yaw를 썼다.)
  const fromGroundPick = play.stage === "ground" && !play.foul && !play.divingStop && !wasDiving;
  if (fromGroundPick) {
    const bx0 = play.pickupStart.x, bz0 = play.pickupStart.z;
    const ddx = bx0 - f.x, ddz = bz0 - f.z;
    const d0 = Math.hypot(ddx, ddz) || 1e-3;
    const dirX = ddx / d0, dirZ = ddz / d0;
    const stand = Math.min(0.44, d0);               // 공 바로 앞 0.44m까지 파고들어 글러브를 뻗는다
    const sx = bx0 - dirX * stand, sz = bz0 - dirZ * stand;
    const tpG = throwDestPos(play);
    const tdx = tpG.x - sx, tdz = tpG.z - sz, td = Math.hypot(tdx, tdz) || 1e-3;
    const tlFast = GS_TL.fast;
    // 대상 베이스까지 공간이 좁으면(베이스 바로 옆 등) 전진 이동을 줄인다
    const room = td > 1.25 ? (td - 1.25) / tlFast.total : 0;
    const shiftK = clamp(room, 0, 1);
    play.groundScoop = {
      owner: idx,                                   // 이 scoop 시퀀스의 주인(송구수) — 같은 플레이의 후속 중계 송구와 구분
      fromX: f.x, fromZ: f.z, standX: sx, standZ: sz,
      tx: tdx / td, tz: tdz / td, shiftK: shiftK,
      scoopY: clamp(play.pickupStart.y, 0.12, 1.36),
      tl: tlFast
    };
    play.scoopYaw = Math.atan2(ddx, ddz);          // 공을 바라보고 포구
    f.catchYaw = play.scoopYaw;
    f.groundScoopThrow = true;
    play.relaxedThrow = false;
    // ── 여유 계산: 대상 베이스로 뛰는 주자 도착 ETA − 지금(빠른 0.44초) 송구 도착 ETA ──
    let slack = 99;
    for (let ri = 0; ri < S.runners.length; ri++) {
      const r = S.runners[ri];
      if (r.state !== "run" && r.state !== "retreat") continue;
      if (r.dest !== target || r.cur >= target) continue;
      const bp = target === 4 ? HOME_POS : BASE_POS[target];
      let spR = r.speed || 9.3;
      if (r.cur === 1 && r.dest >= 2) spR = Math.max(spR, SPRINT_2B * leagueRunMul());
      else if (r.isBatter && r.cur === 1) spR *= (play.wallHit ? 1.20 : 0.93);
      const etaR = Math.hypot(bp.x - r.x, bp.z - r.z) / spR + Math.max(0, r.delay || 0);
      const distB = Math.hypot(bp.x - bx0, bp.z - bz0);
      const flight = Math.max(0.12, (Math.max(0.2, distB - tlFast.preShift * shiftK) - 1.45) / (31.5 * throwFactor));
      slack = Math.min(slack, etaR - (windup + flight));
    }
    // 병살 기회(2루 포스 주자 + 1루로 뛰는 타자주자 + 2아웃 전)면 여유 송구(+0.30초)를 생략하고 빠르게 2루로 던진다
    const dpOn = target === 2 && S.outs < 2 && S.runners.some((r) => r.isBatter && r.state === "run" && r.cur === 0 && r.dest === 1) && S.runners.some((r) => !r.isBatter && r.orig === 1 && r.state === "run" && r.dest === 2);
    if (slack >= GS_SLOW_MARGIN && (idx <= 3 || idx === 7) && !dpOn) {
      // 여유 있음 → 한 템포 더: 기존 윈드업 + 0.30초(실밥 확인 + 리셋 셔플 + 크로우홉). 그래도 최소 0.40초 먼저 도착해 아웃
      // (외야수 원거리 송구는 윈드업·도착 시각을 기존 그대로 유지하기 위해 여유 송구 확장을 적용하지 않는다 — fast 타임라인만 사용)
      play.relaxedThrow = true;
      play.groundScoop.tl = GS_TL.slow;
      windup = windup + GS_SLOW_EXTRA;
    }
    play.scoopSlack = +slack.toFixed(3);
  }

  // 3차: RTTS 병살 피벗 — 피더의 2루 피드 송구는 반 박자 빠르게(0.34s, 깊게 쫓았으면 0.42s)
  if (S.mode === "rtts" && play.rttsPivot && idx === play.rttsPivot.feeder && !play.divingStop && !wasDiving) { windup = chaseDist > 9.5 ? 0.42 : 0.34; }
  // ── 32차: 상황별 송구 스타일 선택 — 거리 · 이동(chaseDist·turnAng) · 포지션 · 급함 · 리그 성향 ──
  //   · 외야(4~6)는 크로우홉 오버핸드, 내야는 정석 하이 쓰리쿼터 / 급하면 숏암 퀵 / 병살 피드는 사이드암 /
  //     전진 대시 땅볼은 러닝 스로우 / 깊은 역동작(백핸드)은 리그 확률로 점프 스로우 / 근거리 피드는 토스·글러브 플립
  //   · 타이밍(windup·throwFactor·tt)은 건드리지 않는다 — 모션·궤적 모양만 바꾼다.
  {
    const twp = throwDestPos(play);
    const dThr = Math.hypot(twp.x - f.x, twp.z - f.z);
    const infThrow = !!play.quickThrow;
    const dpFeed = !!(S.mode === "rtts" && play.rttsPivot && idx !== rttsMyIdx());
    play.throwStyle = pickThrowStyle({
      idx: idx, dist: dThr, inf: infThrow && !play.divingStop && !wasDiving,
      urgent: !!(infThrow && windup <= 0.42) || dpFeed, pivot: dpFeed, dpFeed: dpFeed,
      fromGround: fromGroundPick || !!play.wallHit, chaseDist: chaseDist,
      reverse: turnAng > 1.35 && chaseDist >= 3.5, backhand: turnAng > 1.9,
      close: dThr <= 5.4, moving: false
    });
  }
  play.stage = "windup"; play.holder = idx; play.windupDur = windup; play.throwTimer = windup; play.throwFactor = throwFactor; play.stageT = 0;
  f.catchYaw = play.divingStop ? f.diveYaw : (play.groundScoop ? play.scoopYaw : f.yaw);
  S.ball.vx = 0; S.ball.vy = 0; S.ball.vz = 0; S.ball.trail = [];
  S.throwAnim = 0;
  playSound("mitt");
  updateHUD();
}
function throwArmAngle(prog) {
  const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  if (prog < 0.32) return lerp(-0.35, -1.65, sm(0, 0.32, prog));
  if (prog < 0.68) return lerp(-1.65, -0.25, sm(0.32, 0.68, prog));
  if (prog <= 1.0) return lerp(-0.25, 1.35, sm(0.68, 1.0, prog));
  return lerp(1.35, 1.85, sm(1.0, 1.35, prog));
}
// ── Dive-stop seated throw timing ──
// An infield diving knock-down keeps the fielder in the dive/skid for the first 38% of the windup
// (≈0.40s of the 1.05s windup), then he gathers on his right knee and throws seated across the diamond.
const DIVE_STOP_WINDUP = 1.05;
const DIVE_STOP_DIVE_FRAC = 0.38;
const DIVE_STOP_DP_END = 0.74; // the dive/slide ends on the grass-skid keyframe, right before the seated gather
function diveStopSeatedSp(v) { return clamp((v - DIVE_STOP_DIVE_FRAC) / (1 - DIVE_STOP_DIVE_FRAC), 0, 1.4); }
function throwDestPos(play) {
  if (play && play.throwTarget === 200) {
    const ci = (play.cutoffIdx != null) ? play.cutoffIdx : 2;
    const cf = S.fielders[ci];
    const cp = play.cutoffPos;
    if (cf && cp) {
      // 컷오프수가 아직 자리로 뛰는 중이면 컷오프 자리를, 자리 잡으면 그의 글러브 위치를 겨냥한다
      if (Math.hypot(cf.x - cp.x, cf.z - cp.z) > 0.8) return cp;
      return { x: cf.x, z: cf.z };
    }
    if (cf) return { x: cf.x, z: cf.z };
  }
  return basePos(play ? play.throwTarget : 1);
}
// Place the held ball on the current throw pose's glove / throwing hand.
// Pure placement (no yaw / crow-hop / throwAnim state change) so it can be used twice:
//   1) from tick (holdBallAtFielder) right after the throw clock advances, and
//   2) again in syncEngine after syncFielders/syncPitcher have posed THIS frame (fresh _gloveW/_handW cache),
//      so the drawn ball stops trailing a fast glove drop / arm cocking by one rendered frame.
function placeHeldBall(f, prog) {
  const play = S.play, b = S.ball;
  const tp = throwDestPos(play);
  const destYaw = Math.atan2(tp.x - f.x, tp.z - f.z);
  if (play.divingStop || play.kneelThrow) {
    // ── dive-stop / kneel → seated throw ball path (matches the throw_seated pose) ──
    // 18차: kneelThrow(앉아서 송구)는 이미 무릎 자세에서 시작하므로 진행도를 0.38 → 1.0(무릎 gather → whip) 구간으로 매핑
    if (play.kneelThrow) prog = DIVE_STOP_DIVE_FRAC + clamp(prog, 0, 1) * (1 - DIVE_STOP_DIVE_FRAC);
    // 0.00–0.38 dive/slide: the knocked-down ball sits on the infield and is smothered into the outstretched glove
    // 0.38–0.57 gather: rides in the LEFT glove as he comes up on his knee
    // 0.57–0.64 transfer: glove → RIGHT hand at the belly
    // 0.64–1.00 coil/whip: tracks the actual RIGHT throwing hand of the throw_seated pose
    const s0 = play.pickupStart || { x: b.x, y: Math.max(0.14, b.y), z: b.z };
    const glw = f._gloveW, hdw = f._handW;
    const gx0 = glw ? glw.x : f.x - Math.cos(f.yaw) * 0.24 + Math.sin(f.yaw) * 0.30;
    const gy0 = glw ? Math.max(0.115, glw.y) : 0.18;
    const gz0 = glw ? glw.z : f.z + Math.cos(f.yaw) * 0.30;
    const hx0 = hdw ? hdw.x : f.x + Math.cos(f.yaw) * 0.28 + Math.sin(f.yaw) * 0.20;
    const hy0 = hdw ? Math.max(0.10, hdw.y) : 0.85;
    const hz0 = hdw ? hdw.z : f.z + Math.cos(f.yaw) * 0.20;
    const sp = (prog - DIVE_STOP_DIVE_FRAC) / (1 - DIVE_STOP_DIVE_FRAC);
    if (prog < DIVE_STOP_DIVE_FRAC) {
      const u = clamp((prog - 0.14) / 0.20, 0, 1);
      const e = u * u * (3 - 2 * u);
      b.x = lerp(s0.x, gx0, e); b.y = lerp(s0.y, gy0, e); b.z = lerp(s0.z, gz0, e);
    } else if (sp < 0.30) {
      b.x = gx0; b.y = gy0; b.z = gz0;
    } else if (sp < 0.42) {
      const u = clamp((sp - 0.30) / 0.12, 0, 1);
      const e = u * u * (3 - 2 * u);
      b.x = lerp(gx0, hx0, e); b.y = lerp(gy0, hy0, e); b.z = lerp(gz0, hz0, e);
    } else {
      b.x = hx0; b.y = hy0; b.z = hz0;
    }
    return;
  }
  if (play.groundScoop && play.groundScoop.owner === play.holder) {
    // ── 인필드 땅볼 scoop→gather→송구 공 경로 (ground_throw 포즈와 같은 타임라인 tl) ──
    //   0→attach: 공은 주운 바닥 자리에 그대로, 글러브가 내려와 덮는다 (공이 튀어오르지 않음)
    //   attach→xferA: 글러브 속에 담겨 상승   xferA→xferB: 글러브→오른손 전환   xferB→: 오른손 장착·송구
    //   (같은 플레이의 후속 중계 송구에는 적용하지 않는다 — holder === owner일 때만. 중계는 기존 glove→hand 경로)
    const tl = play.groundScoop.tl || GS_TL.fast;
    const s0 = play.pickupStart || { x: b.x, y: Math.max(0.11, b.y), z: b.z };
    const glw = f._gloveW, hdw = f._handW;
    if (play.throwStyle && play.throwStyle.glove) {
      // 32차: 글러브 플립(땅볼 scoop) — 공이 글러브에 낀 채 글러브째 토스한다(오른손 전환 없음). attach 전에는 바닥 그대로.
      if (prog < tl.attach) { b.x = s0.x; b.y = Math.max(0.11, s0.y); b.z = s0.z; }
      else if (glw) { b.x = glw.x; b.y = glw.y; b.z = glw.z; }
      return;
    }
    if (prog < tl.attach) {
      b.x = s0.x; b.y = Math.max(0.11, s0.y); b.z = s0.z;
    } else if (prog < tl.xferA) {
      if (glw) { b.x = glw.x; b.y = glw.y; b.z = glw.z; }
    } else if (prog < tl.xferB) {
      const u = (prog - tl.xferA) / (tl.xferB - tl.xferA), e = u * u * (3 - 2 * u);
      const gx = glw ? glw.x : s0.x, gy = glw ? glw.y : s0.y, gz = glw ? glw.z : s0.z;
      const hx = hdw ? hdw.x : gx, hy = hdw ? hdw.y : gy, hz = hdw ? hdw.z : gz;
      b.x = lerp(gx, hx, e); b.y = lerp(gy, hy, e); b.z = lerp(gz, hz, e);
    } else if (hdw) {
      b.x = hdw.x; b.y = hdw.y; b.z = hdw.z;
    } else if (glw) {
      b.x = glw.x; b.y = glw.y; b.z = glw.z;
    }
    return;
  }
  const tYaw = f.yaw;
  const rX = Math.cos(tYaw), rZ = -Math.sin(tYaw);
  const fX = Math.sin(tYaw), fZ = Math.cos(tYaw);
  // glue the ball to the ACTUAL glove / throwing hand of the throw pose (world positions cached from the rig every frame)
  // — the old analytic hand formula drifted up to ~0.3m off the pose's hand at release and floated high above a diving fielder
  const glw1 = f._gloveW, hdw1 = f._handW;
  const armAng1 = throwArmAngle(prog);
  // right throwing hand position
  const hx = hdw1 ? hdw1.x : f.x + rX * 0.28 + fX * Math.sin(armAng1) * 0.42;
  const hy = hdw1 ? hdw1.y : 1.32 + Math.cos(armAng1) * 0.40;
  const hz = hdw1 ? hdw1.z : f.z + rZ * 0.28 + fZ * Math.sin(armAng1) * 0.42;
  // left glove hand position (reaches low/forward in front of chest)
  const gx = glw1 ? glw1.x : f.x - rX * 0.24 + fX * 0.30;
  const gy = glw1 ? glw1.y : 1.02;
  const gz = glw1 ? glw1.z : f.z - rZ * 0.24 + fZ * 0.30;
  if (play.throwStyle && play.throwStyle.glove) {
    // 32차: 글러브 플립 — 공이 글러브에 낀 채 글러브째 토스(오른손으로 옮기지 않는다). 릴리스도 글러브 손에서.
    const e = smooth(0, 0.14, prog);
    const sx = play.pickupStart ? play.pickupStart.x : gx;
    const sy = play.pickupStart ? play.pickupStart.y : gy;
    const sz = play.pickupStart ? play.pickupStart.z : gz;
    b.x = lerp(sx, gx, e); b.y = lerp(sy, gy, e); b.z = lerp(sz, gz, e);
    return;
  }
  if (play.recvThrow && !play.catchHold) {
    // ── 컷오프/릴레이 수신 공 경로 (recvWarpPose와 같은 시계) ──
    //   도착 후 0.075초: 비행하던 위치(_recvFrom)에서 지금 글러브로 날아와 담김(흡수)
    //   → 글러브 착수 유지(p < 0.16) → 가슴 gather에서 글러브→오른손 전환(p 0.16~0.22) → 오른손 장착 후 릴리스
    const rp = recvWarpPose(prog);
    const el = prog * (play.windupDur || CUTOFF_WINDUP);
    if (play._recvFrom && el < RECV_CATCH_T) {
      const u = clamp(el / RECV_CATCH_T, 0, 1), e = u;   // 등속에 가까운 흡수(첫 프레임 이동 ≈ 비행 속도)
      const s0 = play._recvFrom;
      b.x = lerp(s0.x, gx, e); b.y = lerp(s0.y, gy, e); b.z = lerp(s0.z, gz, e);
    } else if (rp < RECV_XFER_A) {
      b.x = gx; b.y = gy; b.z = gz;
    } else if (rp < RECV_XFER_B) {
      const u = (rp - RECV_XFER_A) / (RECV_XFER_B - RECV_XFER_A), e = u * u * (3 - 2 * u);
      b.x = lerp(gx, hx, e); b.y = lerp(gy, hy, e); b.z = lerp(gz, hz, e);
    } else {
      b.x = hx; b.y = hy; b.z = hz;
    }
    return;
  }
  // glove→hand hand-over windows (prog is the fraction of the windup):
  //   catchHold (routine fly tag-up): the ball rides in the glove while it drops to the chest (catch elapsed 0→0.08s), then hands over 0.08→0.115s
  //   recvThrow (cutoff / relay reception): rides in the glove down to the chest gather 0→0.16, hands over 0.16→0.24
  //   gloveHeld (dive-catch tag-up / other caught balls): quick settle 0→0.04, hands over 0.04→0.18
  //   quickThrow grounder: ball rises into the chest-gather glove 0→0.10, handed over at the gather 0.10→0.22
  //   outfield crow-hop: 0→0.26 and 0.26→0.46 (unchanged)
  let tA, tB;
  if (play.catchHold) { const _e0 = play._catchEl0 || 0; tA = (_e0 + CATCH_XFER_A) / play.windupDur; tB = (_e0 + CATCH_XFER_B) / play.windupDur; }
  else if (play.recvThrow) { tA = 0.16; tB = 0.24; }
  else if (play.gloveHeld) { tA = 0.04; tB = 0.18; }
  else if (play.quickThrow && !play.diveStop) { tA = 0.10; tB = 0.22; }
  else { tA = 0.26; tB = 0.46; }
  if ((play.catchHold || play.recvThrow) && prog < tA) {
    // the ball is already in the glove: keep it glued to the live glove while the glove rides down to the chest
    b.x = gx; b.y = gy; b.z = gz;
  } else if (prog < tA) {
    // Stage 1: catch smoothly into the LEFT glove (a ball already caught in the glove only settles for a beat)
    const u = prog / tA;
    const e = u * u * (3 - 2 * u);
    const sx = play.pickupStart ? play.pickupStart.x : gx;
    const sy = play.pickupStart ? play.pickupStart.y : gy;
    const sz = play.pickupStart ? play.pickupStart.z : gz;
    b.x = lerp(sx, gx, e);
    b.y = lerp(sy, gy, e);
    b.z = lerp(sz, gz, e);
  } else if (prog < tB) {
    // Stage 2: transfer from LEFT glove across chest into RIGHT throwing hand while the hands are together at the
    // gather (glove↔hand 0.08–0.17m apart instead of the 0.4–0.9m gap the cocked pose opens later)
    const u = (prog - tA) / (tB - tA);
    const e = u * u * (3 - 2 * u);
    b.x = lerp(gx, hx, e);
    b.y = lerp(gy, hy, e);
    b.z = lerp(gz, hz, e);
  } else {
    // Stage 3: follow RIGHT throwing hand windup & release
    b.x = hx; b.y = hy; b.z = hz;
  }
}
function holdBallAtFielder(f, dt) {
  const play = S.play;
  const tp = throwDestPos(play);
  const destYaw = Math.atan2(tp.x - f.x, tp.z - f.z);
  const prog = clamp(1 - play.throwTimer / play.windupDur, 0, 1);
  // 외야 fly 포구(catchHold): 포구 프레임의 경과 시간을 기록(이후 블렌드·전환 시각의 기준점 — dt와 무관하게 포구 프레임 자세가 wait_catch와 일치)
  if (play.catchHold && play._catchEl0 == null) play._catchEl0 = Math.max(0, play.windupDur - play.throwTimer);
  const progK = play.kneelThrow ? (DIVE_STOP_DIVE_FRAC + clamp(prog, 0, 1) * (1 - DIVE_STOP_DIVE_FRAC)) : prog;   // 18차: 앉아서 송구는 0.38(무릎 gather)부터
  if (play.divingStop || play.kneelThrow) {
    const sy0 = f.catchYaw != null ? f.catchYaw : destYaw;
    const dy0 = Math.atan2(Math.sin(destYaw - sy0), Math.cos(destYaw - sy0));
    const tu0 = clamp((progK - 0.34) / 0.32, 0, 1);
    f.yaw = sy0 + dy0 * (tu0 * tu0 * (3 - 2 * tu0));
    S.throwAnim = progK;
    placeHeldBall(f, progK);
    return;
  }
  const gsScoopOwn = (play.groundScoop && play.groundScoop.owner === play.holder) ? play.groundScoop : null;
  if (gsScoopOwn) {
    // 땅볼 scoop→송구: 실제 루트 이동(접근→stand→plant/stride→drive). 발이 디뎌지는 구간과 같은 타임라인.
    const gpos = groundScoopPos(play, prog);
    if (gpos) { f.x = gpos.x; f.z = gpos.z; clampToStadium(f); }
  }
  const tlScoop = gsScoopOwn ? (gsScoopOwn.tl || GS_TL.fast) : null;
  // 외야 fly 포구(catchHold)는 자세와 같이 루트 전진(hop)·몸 회전도 재타이밍 진행도를 따라간다
  // (포구 직후 gather 동안에는 발이 미끄러지지 않고, stride에 맞춰 앞으로 나간다)
  const hopProg = (play.catchHold && !play.throwFromInfield) ? catchRetimeProg(prog, play.windupDur, play._catchEl0) : prog;
  // 39차: 정밀 송구 조준 중 미리 재생한 송구 준비 동작(aimArm0)에서 이어 진행 — prog 0→1 을 aimArm0→1 로 매핑
  const armProg = (play.aimArm0 > 0) ? clamp(play.aimArm0 + (1 - play.aimArm0) * prog, 0, 1) : prog;
  const turnProg = (play.aimArm0 > 0) ? armProg : hopProg;
  const turnEase = turnProg * turnProg * (3 - 2 * turnProg);
  const startYaw = f.catchYaw != null ? f.catchYaw : destYaw;
  const dYaw = Math.atan2(Math.sin(destYaw - startYaw), Math.cos(destYaw - startYaw));
  // 땅볼 scoop은 포구(attach) 동안 공을 바라보다가 plant/stride에서 골반이 먼저 열리며 목표로 돌고,
  // 릴리스(prog 1.0) 전(turnB)에 몸이 목표를 향해 열려 있게 한다.
  const tYaw = tlScoop
    ? startYaw + dYaw * (smooth(tlScoop.turnA, tlScoop.turnB, prog))
    : startYaw + dYaw * clamp(turnEase / 0.65, 0, 1);
  f.yaw = tYaw;
  const fX = Math.sin(tYaw), fZ = Math.cos(tYaw);
  // natural crow-hop forward momentum while gathering & throwing
  if (dt && !play.throwFromInfield && hopProg > 0.10 && hopProg < 0.85) {
    const hopSpd = Math.sin(hopProg * Math.PI) * 2.1;
    const nx = f.x + fX * hopSpd * dt, nz = f.z + fZ * hopSpd * dt;
    const clamped = { x: nx, z: nz };
    clampToStadium(clamped);
    f.x = clamped.x; f.z = clamped.z;
  }
  S.throwAnim = armProg;
  placeHeldBall(f, armProg);
}
function releaseThrow(holderIdx) {
  const play = S.play, f = getDefender(holderIdx), b = S.ball;
  const tp = throwDestPos(play);
  f.throwFollowT = 0.30;
  f.throwYaw = Math.atan2(tp.x - f.x, tp.z - f.z);
  const _st = play.throwStyle || null;                                  // 32차: 이번 송구의 유형
  const _lg = throwLeague(_st && _st.league);                           // 리그 성향(구속 배율)
  play.throwBounce = null;
  let spd = ((holderIdx <= 3 || holderIdx === 7) ? 31.5 : 32.5) * (play.throwFactor || 1) * _lg.speed;
  const dx = tp.x - b.x, dz = tp.z - b.z;
  const dist = Math.max(1, Math.hypot(dx, dz));
  let tt = Math.max(0.12, dist / spd);
  if (play.groundScoop && play.groundScoop.owner === holderIdx && !play.relaxedThrow) {
    // 급한(fast) 땅볼 송구: 루트가 베이스 쪽으로 이동하고 손이 더 뻗어 비행거리가 짧아진 만큼
    // 비행시간을 보정해 기존 0.44초·정지 릴리스와 도착 시각을 같게 유지한다(아웃/세이프 타이밍·밸런스 보존).
    // 담장 직격(wallHit)은 구(old) 흐름의 크로우홉 전진(≈0.69m)+팔 릴리스 오프셋(≈0.35m)을 실측 보정한 1.34m를 쓴다
    // — 구 wallHit 송구의 실제 릴리스 지점·도착 시각과 일치시켜 판정(아웃/세이프) 분포를 보존한다.
    const gs = play.groundScoop;
    const offK = play.wallHit ? 1.34 : 0.70;
    const dOld = Math.hypot(tp.x - (gs.fromX + gs.tx * offK), tp.z - (gs.fromZ + gs.tz * offK));
    const arrOld = Math.max(0.12, (dOld - 1.45) / spd);
    const rem = Math.max(0.5, dist - 1.45);
    tt = Math.max(0.12, arrOld * dist / rem);
  }
  if (S.mode === "rtts") {
    const isInfR = holderIdx <= 3 || holderIdx === 7 || holderIdx === -2;
    // 20차: 정밀 송구 등급 반영 — 완벽=레이저(빠름·직선) / 보통=약간 느림 / 벗어남=악송구(타겟 옆으로 크게 벗어나 실책)
    const _pg = play.throwGrade;
    if (_pg === "perfect") spd *= 1.10;
    else if (_pg === "ok") spd *= 0.95;
    else if (_pg === "miss") {
      // 21차: 악송구는 두 갈래 — 높게 뜬 오버스로우('high') 또는 베이스 앞·옆에 꽂히는 원바운드('low')
      const nx = -dz / dist, nz = dx / dist; const side = Math.random() < 0.5 ? -1 : 1; const off = 1.9 + Math.random() * 1.3;
      const kind = Math.random() < 0.5 ? "high" : "low";
      if (kind === "high") {
        const mx = tp.x + nx * side * off, mz = tp.z + nz * side * off;
        play.throwMiss = { x: mx, z: mz, kind: "high", off: off };
        const mdx = mx - b.x, mdz = mz - b.z; const mdist = Math.max(1, Math.hypot(mdx, mdz));
        tt = Math.max(0.12, mdist / (spd * 0.82));
        const hiY = 2.65 + Math.random() * 0.85;   // 2.65~3.5m 높이로 베이스 위를 넘어감
        b.vx = mdx / tt; b.vz = mdz / tt; b.vy = (hiY - b.y - 0.5 * GRAV * tt * tt) / tt;
      } else {
        const f2 = 0.50 + Math.random() * 0.16;    // 베이스 전·옆 50~66% 지점에 원바운드
        const bx2 = b.x + (tp.x + nx * side * off - b.x) * f2, bz2 = b.z + (tp.z + nz * side * off - b.z) * f2;
        play.throwMiss = { x: bx2, z: bz2, kind: "low", off: off };
        const mdx = bx2 - b.x, mdz = bz2 - b.z; const mdist = Math.max(1, Math.hypot(mdx, mdz));
        tt = Math.max(0.10, mdist / (spd * 1.02));
        b.vx = mdx / tt; b.vz = mdz / tt; b.vy = (0.12 - b.y - 0.5 * GRAV * tt * tt) / tt;
      }
      b.trail = []; play.rttsHop = false; play.rttsHopped = false;
      play.stage = "throw"; play.stageT = 0;
      playSound("throw");
      return;
    }
    const _aimAdj = _st ? (_st.aimAdj || 0) : 0;   // 32차: 스타일별 도착 높이(사이드·점프 낮게 · 토스/플립 높게)
    if (isInfR || dist < 46) {
      // 내야·근거리: 빠르고 낮은 레이저 직선 송구
      tt = Math.max(0.10, dist / (spd * 1.06));
      b.vx = dx / tt; b.vz = dz / tt;
      b.vy = ((1.02 + _aimAdj) - b.y - 0.5 * GRAV * tt * tt) / tt;
      play.rttsHop = false; play.rttsHopped = false;
    } else if (dist >= 48) {
      // 외야 장거리: 중력 포물선 롱토스 + 원바운드(스타일 frac 지점 착지 후 0.62 반발·0.90 감속)
      play.rttsHop = true; play.rttsHopped = false;
      const t1 = tt * ((_st && _st.bounceFrac) ? _st.bounceFrac : 0.72);
      const vh = dist / (t1 + 0.90 * (tt - t1));
      b.vx = dx / dist * vh; b.vz = dz / dist * vh;
      b.vy = (0.14 - b.y - 0.5 * GRAV * t1 * t1) / t1;
    } else {
      b.vx = dx / tt; b.vz = dz / tt;
      b.vy = ((1.05 + _aimAdj) - b.y - 0.5 * GRAV * tt * tt) / tt;
      play.rttsHop = false; play.rttsHopped = false;
    }
  } else if (_st && _st.bounce) {
    // 32차: 외야 장거리 · 점프 스로우 원바운드 — 총 비행시간 tt 는 그대로 두고 frac 지점에서 한 번 바운드 후 목표로
    //   (직송보다 낮은 발사각 → 땅에 닿아 튀어 오르며 받는 사람 가슴 높이로. 도착 시각·아웃/세이프 판정 불변)
    const t1 = tt * (_st.bounceFrac || 0.72);
    const vh = dist / (t1 + 0.90 * (tt - t1));
    b.vx = dx / dist * vh; b.vz = dz / dist * vh;
    b.vy = (0.14 - b.y - 0.5 * GRAV * t1 * t1) / t1;
    play.throwBounce = { frac: _st.bounceFrac || 0.72, bounced: false };
    play.rttsHop = false; play.rttsHopped = false;
  } else {
    const aimY = 1.15 + (_st ? (_st.aimAdj || 0) : 0);
    b.vx = dx / tt; b.vz = dz / tt;
    b.vy = (aimY - b.y - 0.5 * GRAV * tt * tt) / tt;
  }
  b.trail = [];
  play.stage = "throw"; play.stageT = 0;
  playSound("throw");
}
// ── 65차: 포스 아웃 성립 조건(실제 야구 규칙) — '강제 진루 주자가 바로 그 다음 베이스로 향할 때'만 포스 아웃 ──
//   · 타자주자는 1루에서만 포스(r.isBatter && tb === 1)
//   · 내야 주자는 타구 시점에 강제 진루였고(forcedAtPlay[r.orig-1]) 지금 향하는 베이스가 '바로 그 다음 베이스'(tb === r.orig+1)일 때만 포스
//     (1루 주자가 3루를 노리는 경우 forcedAtPlay[0] 은 true 여도 3루는 태그 플레이 — orig < tb 만 보면 오판한다)
//   · 1루가 비어 있는 2루 주자의 3루, 1·2루가 비어 있는 3루 주자의 홈, 타자주자의 2루 도전은 모두 태그 플레이
//   · 타자주자가 1루에서 이미 아웃되면(play.batterOut) 뒤 주자들의 포스도 모두 풀린다
//   비포스 주자는 송구 도착 순간 실제로 그 베이스로 뛰고(state === "run") 있고 태그 거리(TAG_OUT_RADIUS) 안에 있어야만 아웃.
const TAG_OUT_RADIUS = 3.0;   // 태그 아웃 성립 거리(m) — 베이스(글러브)에서 이 안에 들어와 있을 때만 글러브가 닿는다
function isForceOutAt(r, tb, play) {
  if (!r || r.cur >= tb) return false;
  if (tb === 1) return !!r.isBatter;
  if (r.isBatter || r.orig == null) return false;
  if (tb !== r.orig + 1) return false;
  if (play && play.batterOut) return false;
  return !!(play && play.forcedAtPlay && play.forcedAtPlay[r.orig - 1]);
}
function resolveThrowArrival() {
  const play = S.play; if (!play || play.ended) return;
  play.throwBounce = null;   // 32차: 원바운드 플래그 정리(도착 판정 로직은 그대로)
  if (play.cutoffPending && play.throwTarget === 200) {
    // ── 외야 → 유격수/2루수 컷오프 수신 → 회전 → 3루/홈 송구 ──
    const ci = (play.cutoffIdx != null) ? play.cutoffIdx : 2;
    const cf = S.fielders[ci];
    const b = S.ball;
    const fromF = play.holder != null ? getDefender(play.holder) : null;
    const throwerIdx = (play.pickupIdx != null) ? play.pickupIdx : play.holder;
    const relayTarget0 = play.cutoffTarget || 4;
    if (cf) {
      // 오픈 스탠스(목표 쪽으로 몸을 열어 둔 채 공을 받는다) — 포구 순간의 몸 방향은 대기 자세(receive_glove)와 같아 팝이 없다
      cf.catchYaw = cutoffStanceYaw(cf.x, cf.z, (fromF ? fromF.x : b.x), (fromF ? fromF.z : b.z), relayTarget0);
      cf.receiveYaw = cf.catchYaw;
      cf.receiveT = 0.30;
      cf.postGazeT = 1.05;
      cf.postGazeSrc = fromF ? { x: fromF.x, z: fromF.z } : null;
      // 수신 글러브 흡수: 포구 프레임에 공을 글러브로 순간이동(약 1.0~1.4m 팝)시키지 않고, 지금 비행 위치를
      // 기록해 두었다가 placeHeldBall이 0.075초 동안 날아오던 속도감으로 글러브 속에 담는다 (recvThrow 분기).
      if (cf._gloveW) { play._recvFrom = { x: b.x, y: b.y, z: b.z }; }
      else { b.x = cf.x; b.y = 1.44; b.z = cf.z; play._recvFrom = null; }
      play.cutoffMiss = (play.cutoffPos && cf) ? +Math.hypot(cf.x - play.cutoffPos.x, cf.z - play.cutoffPos.z).toFixed(2) : 0;
    }
    b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
    // 태그업(플라이 포구→송구)으로 시작된 컷오프 릴레이: 외야수의 catchHold(플라이 wait_catch 유지)를 여기서 끈다.
    // 남겨 두면 컷오프수가 포구 순간 wait_catch 자세(글러브 1.8m)로 튀고 catchRetime/CATCH_WARP로 잘못 재타이밍된다.
    play.catchHold = false; play._catchEl0 = null;
    const relayTarget = play.cutoffTarget || 4;
    play.cutoffPending = false;
    play.cutoffToHome = false;
    play.isRelay = true;
    play.holder = ci;
    play.throwTarget = relayTarget;
    play.throwFactor = 1.0;
    play.stage = "windup";
    play.windupDur = CUTOFF_WINDUP;
    play.throwTimer = CUTOFF_WINDUP;
    play.stageT = 0;
    play.throwFromInfield = true; play.quickThrow = true;
    // 32차: 컷오프 릴레이 송구 스타일 — 컷오프맨(내야) → 베이스 거리·급함 기준
    {
      const tpS = throwDestPos(play);
      const dS = Math.hypot(tpS.x - (cf ? cf.x : 0), tpS.z - (cf ? cf.z : 0));
      play.throwStyle = pickThrowStyle({ idx: ci, dist: dS, inf: true, urgent: true, fromGround: false, chaseDist: 0, reverse: false });
    }
    // the cutoff man receives it in the glove: blend receive_glove → infield gather over the first windup frames
    // while the ball rides down in the glove, then hands over to the throwing hand at the chest (no pose snap at
    // the end of receiveT, no 0.6m ball jump at the arrival frame)
    play.recvThrow = true;
    play.pickupStart = { x: b.x, y: b.y, z: b.z };
    play.gloveHeld = true;
    S.throwAnim = 0;
    if (S.st) {
      S.st.relays = (S.st.relays || 0) + 1;
      if (relayTarget === 4) S.st.relayHome = (S.st.relayHome || 0) + 1; else S.st.relayThird = (S.st.relayThird || 0) + 1;
    }
    const cutPos = commPos(ci);
    const ofPos = commPos(throwerIdx);
    const tgtTxt = (relayTarget === 4) ? "홈" : baseName(relayTarget);
    const tgtJosa = (relayTarget === 4) ? "으로" : "로";
    showCallout("중계 플레이!", `${cutPos} 컷오프 → ${tgtTxt} 송구!`, "#38bdf8", 580);
    commSay(`${ofPos} 잡아 ${cutPos} 컷오프! ${cutPos} ${tgtTxt}${tgtJosa} 레이저 송구!`, "relay");
    playSound("mitt");
    updateHUD();
    return;
  }
  const tb = play.throwTarget;
  const tp = basePos(tb);
  const b = S.ball;
  // 21차: 정밀 송구 악송구(조준 실패) — 높게 뜬 오버스로우 또는 원바운드로 빗나가 주자 세이프 + 실책 처리
  if (play.throwMiss) {
    const mv = play.throwMiss;
    const merrKind = mv.kind || "low";
    if (merrKind === "low") {
      // 땅에 꽂힌 공이 튀어 오름
      b.x = mv.x; b.z = mv.z; b.y = Math.max(0.12, Math.min(b.y, 0.24));
      b.vy = 2.6; b.vx *= 0.62; b.vz *= 0.62;
      if (typeof playSound === "function") playSound("bounce");
      if (typeof spawnParticles === "function") spawnParticles(b.x, 0.16, b.z, "#c9a06a", 7);
    } else {
      // 이미 베이스 위로 높이 지나가 떨어진 자리 — 그 자리에서 낙하·바운드
      b.y = Math.max(0.12, b.y);
      b.vx *= 0.45; b.vy = 1.2; b.vz *= 0.45;
    }
    S.preciseImpact = { t: 0, dur: 0.95, grade: "miss", x: b.x, y: Math.max(0.45, b.y), z: b.z, base: tb, out: false, kind: merrKind };
    if (tb === 1) { const br1 = S.runners.find((r) => r.isBatter && r.state !== "out" && r.state !== "score"); if (br1 && br1.cur >= 1 && br1.state !== "hold") br1.dest = 1; }
    showCallout("악송구!", baseName(tb) + " 벗어남 · 주자 세이프", "#f97316", 820);
    if (typeof rttsShowToast === "function") rttsShowToast(merrKind === "high" ? "악송구! 높게 떴습니다" : "악송구! 원바운드로 벗어났습니다", "red");
    if (S.rttsStats) S.rttsStats.errors = (S.rttsStats.errors || 0) + 1;
    if (typeof careerXpEvent === "function") careerXpEvent("throw_error");
    play.rttsThrowErr = true;
    if (typeof rttsThrowOutcomeFx === "function") rttsThrowOutcomeFx(play, null, S.runners.find((r) => r.dest === tb && r.state === "run") || null);
    if (typeof snapLeadRunners === "function") snapLeadRunners();
    play.stage = "after"; play.stageT = 0;
    updateHUD();
    return;
  }
  const fromF = play.holder != null ? getDefender(play.holder) : null;
  const recvIdx = tb === 1 ? 0 : (tb === 2 ? (play.holder !== 1 ? 1 : 2) : (tb === 3 ? 3 : -1));
  const rf = recvIdx >= 0 ? getDefender(recvIdx) : null;
  if (rf) {
    rf.receiveT = 0.55;
    rf.receiveYaw = Math.atan2((fromF ? fromF.x : b.x) - rf.x, (fromF ? fromF.z : b.z) - rf.z);
    rf.postGazeT = 1.05;
    rf.postGazeSrc = fromF ? { x: fromF.x, z: fromF.z } : null;
    // place the caught ball visibly in the receiver's LEFT glove hand instead of his chest center
    const grX = Math.cos(rf.receiveYaw), grZ = -Math.sin(rf.receiveYaw);
    const gfX = Math.sin(rf.receiveYaw), gfZ = Math.cos(rf.receiveYaw);
    b.x = rf.x - grX * 0.22 + gfX * 0.44;
    b.y = 1.44;
    b.z = rf.z - grZ * 0.22 + gfZ * 0.44;
  } else {
    b.x = tp.x; b.y = 1.05; b.z = tp.z;
  }
  b.vx = 0; b.vy = 0; b.vz = 0;
  // 3차: 병살 피벗 피드가 2루로 도착 — 2루를 커버한 내 선수가 공을 받아야(베이스 2.6m 이내) 포스 아웃·피벗 성립
  const pvFeed = (S.mode === "rtts" && play.rttsPivot && play.rttsPivot.phase === "feed" && tb === 2 && recvIdx === rttsMyIdx()) ? play.rttsPivot : null;
  const pvNear = pvFeed ? (!!rf && Math.hypot(rf.x - tp.x, rf.z - tp.z) <= 2.6) : false;
  if (pvFeed) { rf.receiveT = 0.55; rf.postGazeT = 1.05; }
  const list = S.runners.filter((r) => r.dest === tb && r.state !== "out" && r.state !== "score");
  let outRunner = null, safeRunner = null, retreatRunner = null;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (r.cur < tb) {
      const isForce = isForceOutAt(r, tb, play);
      if (pvFeed) {
        if (pvNear) { if (!outRunner) outRunner = r; }
        else if (!safeRunner) safeRunner = r;
      } else if (!play.throwFromInfield && tb === 2 && Math.hypot(tp.x - r.x, tp.z - r.z) <= 1.65) {
        // close-play sliding margin on outfield throws into 2B: tie/close goes SAFE to the runner
        r.cur = 2; r.x = tp.x; r.z = tp.z; r.state = "hold";
        if (!safeRunner) safeRunner = r;
      } else if (isForce) {
        // 65차: 포스 아웃 — 강제 진루 주자가 베이스에 닿기 전이면 곧바로 성립(기존 규칙 그대로)
        if (!outRunner) outRunner = r;
      } else {
        // 65차: 비포스(태그 플레이) — 실제로 이 베이스로 뛰고 있고 송구 도착 때 태그 거리 안일 때만 아웃.
        //   아직 2루에 서 있거나(lead/hold/retreat) 베이스에서 멀면 아웃 금지 → 세이프·직전 베이스로 귀루.
        const dTag = Math.hypot(tp.x - r.x, tp.z - r.z);
        if (r.state === "run" && dTag <= TAG_OUT_RADIUS) { if (!outRunner) outRunner = r; }
        else if (!safeRunner) { safeRunner = r; retreatRunner = r; }
      }
    }
    else if (!safeRunner) safeRunner = r;
  }
  if (pvFeed && !pvNear) {
    play.rttsPivot.done = true; play.rttsPivot.phase = "fail";
    rttsShowToast("2루 커버 실패! 세이프", "red");
  }
  // ── 10차: 1루 송구 2루타 버그 수정 ──────────────────────────────
  //  goOnHit(관통 예측)가 타자주자의 dest 를 미리 2(2루 도전)로 올려 둔 상태에서 내야수가 공을 잡아
  //  빠르게 1루로 던지면, 기존 list(dest === 1)에 타자주자가 없어 아웃 판정이 통째로 빠지고
  //  그대로 2루까지 달려 '2루타'로 기록됐다.
  //   · 타자주자가 아직 1루에 닿지 않았으면(cur < 1, run) dest 와 무관하게 1루 포스 아웃 후보다.
  //   · 이미 1루를 밟았으면(세이프) 볼은 1루수 글러브 — 아래에서 타자주자를 1루에 붙여 둔다(2루로 계속 달리지 않음).
  let brAtFirst = null;
  if (tb === 1) {
    brAtFirst = S.runners.find((r) => r.isBatter && r.state !== "out" && r.state !== "score") || null;
    if (brAtFirst) {
      if (brAtFirst.state === "run" && brAtFirst.cur < 1) {
        if (!outRunner && list.indexOf(brAtFirst) < 0) outRunner = brAtFirst;
      } else if (!outRunner && !safeRunner) {
        safeRunner = brAtFirst;
      }
    }
  }
  // 31차: 접전 세이프/아웃 판정 — 송구 도착 순간 주자가 베이스에 바짝 붙어 있었는지(아웃/세이프 차이) 기록 → REPLAY 트리거
  {
    let minD = 999;
    for (let i = 0; i < list.length; i++) {
      const rr = list[i];
      if (rr.state === "run" && rr.cur < tb) { const dd = Math.hypot(rr.x - tp.x, rr.z - tp.z); if (dd < minD) minD = dd; }
      else if (rr.arriveT != null && (S.t - rr.arriveT) <= 0.85) minD = 0;
    }
    if (brAtFirst && brAtFirst.state === "run" && brAtFirst.cur < 1) {
      const dd = Math.hypot(brAtFirst.x - tp.x, brAtFirst.z - tp.z); if (dd < minD) minD = dd;
    }
    if (minD <= 2.4) { play.closePlay = true; play.replayFocus = { x: tp.x, z: tp.z }; }
  }
  // 65차: 비포스 주자가 송구 도착 시점에 태그 거리 밖 → 아웃 없이 직전 베이스로 귀루(야수선택으로 타자주자는 살아남는다)
  if (retreatRunner && !outRunner) {
    const back = retreatRunner.cur;   // 직전 베이스 = 지금까지 밟은 베이스(updateRunners 의 retreat 는 BASE_POS[r.cur] 로 돌아간다)
    if (back >= 1) {
      // 귀루할 베이스가 뒤 주자에게 막혀 있으면(예: 2루 주자의 3루 귀루인데 타자주자가 이미 2루에 안착·2루로 향하던 중)
      // 뒤 주자를 직전 베이스로 물린다 — 두 주자가 같은 베이스에 겹치지 않게(35차 '같은 목적지 복귀' 규칙과 같은 방향)
      for (let i = 0; i < S.runners.length; i++) {
        const t = S.runners[i];
        if (t === retreatRunner || t.state === "out" || t.state === "score") continue;
        if (t.cur >= back && t.cur < tb) {
          if (t.cur === back && back >= 2) { t.cur = back - 1; t.dest = back - 1; t.state = "retreat"; }
        } else if (t.dest === back && t.cur < back) {
          t.dest = Math.max(1, t.cur);
          if (t.cur >= t.dest) t.state = "hold";
        }
      }
      retreatRunner.dest = back;
      if (retreatRunner.state === "run") retreatRunner.state = "retreat";
    } else {
      // 아직 1루도 밟지 못한 타자주자(2루 도전 중) → 1루에서 멈춘다 (retreat 는 cur>=1 베이스에서만 가능)
      retreatRunner.dest = 1;
    }
  }
  // 65차: RTTS — 주자가 향하지 않는 베이스(포스 없음·비어 있음)로 송구가 갔을 때도 아웃 없음
  const noThreatThrow = !outRunner && !safeRunner && tb >= 2 && !pvFeed;
  if (outRunner) {
    outRunner.state = "out"; outRunner.outAt = tb; outRunner.outT = 0;
    S.outs++;
    if (outRunner.isBatter) play.batterOut = true;
    const br = S.runners.find((r) => r.isBatter && r.state === "run" && r.cur === 0 && r.dest === 1);
    if (!play.isRelay && play.throwFromInfield && (tb === 2 || tb === 3) && S.outs < 3 && br) {
      // 2루/3루 포스아웃 후 1루로 병살타 중계 송구! (tb=4 홈 포스아웃은 1루 중계 대상이 아니다 — 3루수가 홈으로 순간이동하던 버그)
      const coverIdx = tb === 2 ? (play.holder === 1 ? 2 : 1) : 3;
      const fc = getDefender(coverIdx);
      if (S.mode === "rtts" && tb === 2 && play.rttsPivot && coverIdx === rttsMyIdx()) {
        // 3차: 자동 중계 대신 — 내 선수가 2루에서 공을 받고 유저의 원터치(1루)를 기다린다(선입력 시 즉시 송구)
        rttsPivotReceive(play, tp, coverIdx, fromF);
        updateHUD();
        return;
      }
      if (fc) {
        // the covering infielder takes the toss at the bag from the heading he is turning from (drawYaw):
        // place the caught ball in his raised receive_glove glove at the base instead of his pre-cover position
        const gyaw = fc.drawYaw != null ? fc.drawYaw : (fc.receiveYaw != null ? fc.receiveYaw : 0);
        // if he is still short of the bag, remember where he came from so the draw can blend him onto the base
        // over a short 0.25s glide (no 1-frame teleport); when the sprint already got him there this is a no-op
        if (Math.hypot(tp.x - fc.x, tp.z - fc.z) > 0.05) { fc._coverFrom = { x: fc.x, z: fc.z }; fc._coverT = 0; }
        else fc._coverFrom = null;
        fc.x = tp.x; fc.z = tp.z; fc.catchYaw = Math.atan2(-fc.x, -fc.z);
        const cg = Math.cos(gyaw), sg = Math.sin(gyaw);
        b.x = tp.x + (-0.18) * cg + 0.48 * sg;
        b.y = 1.44;
        b.z = tp.z - (-0.18) * sg + 0.48 * cg;
      }
      play.isRelay = true;
      play.holder = coverIdx;
      play.throwTarget = 1;
      play.throwFactor = S.mode === "rtts" ? 1.16 : 1.10;   // 2루 피벗→1루 병살 중계 송구: 조금 더 빠르게(0.94→1.10, 31.5→34.7m/s)
      play.stage = "windup";
      play.windupDur = S.mode === "rtts" ? 0.26 : 0.36;     // 피벗 후 릴리스까지 0.62→0.36초 — 빠른 정면 땅볼은 병살, 느린·깊은 땅볼은 1아웃/야수선택(0.62였을 때는 타자주자 1루 도달 3.05초 전에 못 미쳐 병살 0%)
      play.throwTimer = play.windupDur;
      play.stageT = 0;
      play.throwFromInfield = true; play.quickThrow = true;
      play.recvThrow = true;
      // 32차: 2루 포스 피벗 → 1루 중계 송구 스타일 (피벗 = 사이드암·숏암·정석 확률)
      {
        const tpP = basePos(1);
        const dP = Math.hypot(tpP.x - fc.x, tpP.z - fc.z);
        play.throwStyle = pickThrowStyle({ idx: coverIdx, dist: dP, inf: true, urgent: true, pivot: true, dpFeed: true, fromGround: false, chaseDist: 0, reverse: false });
      }
      play.pickupStart = { x: b.x, y: b.y, z: b.z };
      play.gloveHeld = true;
      S.throwAnim = 0;
      const _relayForce = isForceOutAt(outRunner, tb, play);
      showCallout(_relayForce ? "포스 아웃!" : "태그 아웃!", baseName(tb) + " 아웃 · 1루 중계!", "#ff6b6b", 520);
      commSay(`${_relayForce ? "포스 아웃" : "태그 아웃"}! ${baseName(tb)}에서 잡아 1루로 중계 송구!`, "out");
      playSound("out");
      updateHUD();
      return;
    }
    const isDP = play.isRelay && !play.caught && (S.outs - play.outsBefore) >= 2;
    showCallout(isDP ? "병살타!" : "아웃!", isDP ? "더블플레이 완성!" : (baseName(tb) + " 송구 아웃"), "#ff6b6b", isDP ? 900 : 600);
    if (!outRunner.isBatter) {
      const _slid = !!outRunner.slideOn && outRunner.slideWp === tb;
      const _forceOut = isForceOutAt(outRunner, tb, play);
      if (tb === 4) {
        commSay(_slid ? `슬라이딩 태그 아웃! 홈에서 글러브가 먼저 닿았습니다! ${S.outs}아웃.` : `홈 태그 아웃! 송구가 정확했습니다! ${S.outs}아웃.`, "out");
      } else {
        commSay(_slid ? `슬라이딩 태그 아웃! ${baseName(tb)}에서 아웃! ${S.outs}아웃.`
          : (_forceOut ? `포스 아웃! ${baseName(tb)} 아웃! ${S.outs}아웃.` : `태그 아웃! ${baseName(tb)} 송구 아웃! ${S.outs}아웃.`), "out");
      }
    }
    playSound("out");
    if (S.mode === "pitch") { S.points += isDP ? 120 : 50; buzz(isDP ? [30, 30, 50] : 25); }
  } else if (safeRunner && (tb >= 2 || safeRunner.isBatter)) {
    if (retreatRunner === safeRunner) {
      // 65차: 비포스 주자 — 포스가 없어 태그하지 못했고, 주자는 직전 베이스로 돌아간다
      const _backIdx = safeRunner.cur >= 1 ? safeRunner.cur : 1;
      const _backName = baseName(_backIdx);
      showCallout("세이프!", baseName(tb) + " 포스 없음 · " + _backName + (safeRunner.cur >= 1 ? " 귀루" : " 진루"), "#4ade80", 600);
      commSay(`포스 플레이가 아닙니다! ${baseName(tb)}에는 태그가 없어 세이프 — 주자가 ${_backName}로 돌아갑니다.`, "hit");
      playSound("safe");
    } else {
      showCallout("세이프!", baseName(tb) + " 세이프", "#4ade80", 560);
      if (!safeRunner.isBatter) {
        const _slidS = !!safeRunner.slideOn && safeRunner.slideWp === tb;
        commSay(_slidS ? `세이프! 헤드퍼스트 슬라이딩으로 ${baseName(tb)} 세이프!` : `세이프! ${baseName(tb)}에서 살아남습니다!`, "hit");
      }
      playSound("safe");
    }
    // 10차: 1루로 온 송구가 늦었으면(타자주자가 이미 1루를 밟음) 타자주자는 1루에 머문다 — dest 가 2여도 계속 2루로 달려 '2루타'가 되지 않는다
    if (tb === 1 && safeRunner.isBatter) {
      safeRunner.dest = 1;
      if (safeRunner.cur >= 1) { safeRunner.cur = 1; if (safeRunner.state !== "hold") safeRunner.state = "retreat"; }
    }
  } else if (noThreatThrow) {
    // 65차: RTTS 송구가 아무도 향하지 않는 베이스로 — 포스 없음·세이프 (아웃 0)
    if (S.mode === "rtts" && (play.rttsUserThrow || play.rttsTouched)) {
      showCallout("세이프!", baseName(tb) + " 포스 없음 · 세이프", "#4ade80", 600);
      commSay(`포스 플레이가 없습니다! ${baseName(tb)}로 향하는 주자가 없어 그대로 세이프.`, "hit");
      playSound("safe");
    }
  }
  // 슬라이딩 태그 연출(시각 전용 — 아웃/세이프 판정·기록은 위에서 그대로 끝났다):
  //   2·3루·홈으로 슬라이딩 들어온 주자가 아웃 또는 세이프 접전이면, 송구를 받은 수비수/포수가
  //   글러브를 낮게 주자 쪽으로 찍어 내리는 짧은 태그 동작(TAG_SLIDE_DUR)을 이어 간다.
  //   아웃이 슬라이딩 초반(아직 베이스 3m 밖)에 나는 경우가 많아, 주자가 베이스에 닿을 쪼음까지
  //   delay를 두어 글러브가 내려찍는 순간과 주자 도착을 맞춘다.
  {
    let tagRunner = null;
    if (outRunner && outRunner.slideOn && outRunner.slideWp === tb) tagRunner = outRunner;
    else if (safeRunner && safeRunner.slideOn && safeRunner.slideWp === tb) tagRunner = safeRunner;
    if (tagRunner) {
      const sT0 = tagRunner.slideT || 0;
      const seg = tagRunner.slideWp === 4 ? 3.8 : 3.8;
      const delay = tagRunner.state === "out" ? clamp((1 - sT0) * (seg / 10.3) - 0.10, 0, 0.30) : 0;
      if (rf) {
        rf.tagDelay = delay; rf.tagT = 0; rf.tagDur = TAG_SLIDE_DUR; rf.tagProg = 0;
        rf.tagYaw = Math.atan2(tagRunner.x - rf.x, tagRunner.z - rf.z);
        rf.receiveT = Math.max(rf.receiveT, delay + TAG_SLIDE_DUR + 0.02);
      } else if (tb === 4 && RIGS.catcher) {
        // 홈: 포수가 태그한다 (syncCatcherAndUmp의 홈 수신 자세에서 이어짐) — 3루 쪽에서 들어오는 주자를 향해 몸을 돌린다
        RIGS.catcher._tag = { delay: delay, dur: TAG_SLIDE_DUR, t: 0, yaw: slideYawFor(4) + Math.PI };
      }
    }
  }
  if (S.mode === "rtts") {
    const myThrower = play.rttsUserThrow && play.holder === rttsMyIdx();
    if (outRunner && myThrower) {
      rttsStat("a");
      if (play.throwGrade === "perfect") {
        // 20차: 완벽 조준 레이저 송구
        showCallout("정확한 송구!", baseName(tb) + " 정확히 꿰뚫었습니다!", "#ffd166", 820);
        rttsShowToast("송구 아웃!", "gold");
        if (typeof careerXpEvent === "function") careerXpEvent("laser_throw");
      } else if (typeof careerXpEvent === "function") careerXpEvent("good_throw");
      if (play.rttsAssist && (tb === 3 || tb === 4)) {
        rttsStat("ofAssist");
        showCallout("보살!", baseName(tb) + " 송구 아웃!", "#38bdf8", 1000);
        rttsShowToast("외야 보살! 아웃!", "cyan");
      }
    } else if (play.rttsAssist && myThrower && safeRunner) {
      showCallout("세이프!", "보살 무산 · 주자 세이프", "#4ade80", 850);
      rttsShowToast("아쉽다! 보살 무산", "red");
    }
    rttsThrowOutcomeFx(play, outRunner, safeRunner);
  }
  // 21차: 정밀 송구 포구 임팩트 피드백(베이스에서 링 펄스·배지) — 악송구는 위 throwMiss 분기에서 따로 처리
  if (S.mode === "rtts" && play.throwGrade && !play.throwMiss) {
    S.preciseImpact = { t: 0, dur: 0.80, grade: play.throwGrade, x: b.x, y: 1.30, z: b.z, base: tb, out: !!outRunner };
  }
  snapLeadRunners();
  play.stage = "after"; play.stageT = 0;
  updateHUD();
}

function onCatch(idx) {
  const play = S.play; if (!play || play.ended) return;
  cancelBatFlip(play);   // 15차: 잡히면 빠던 취소 — 플라이 아웃 빠던 0
  const b = S.ball, f = getDefender(idx);
  const isFoul = Math.abs(b.x) > b.z + 0.05 || b.z <= 0.25;
  play.foulFlyOut = !!(play.foulContact || isFoul);
  if (play.foulFlyOut && typeof markFoulPitch === "function") markFoulPitch(play);   // 54차: 파울 플라이도 파울 공 — ABS 주황 마커
  play.stage = "caught"; play.caught = true; play.caughtBy = idx; play.holder = idx;
  // air-dive catch: remember it so the fielder can finish the slide & rise (dp 1.0→1.35) while the ball
  // rides in his glove instead of snapping to wait_catch with the ball frozen at chest height
  play.diveCatch = f.diveT > 0;
  const rttsMineCatch = S.mode === "rtts" && idx === rttsMyIdx();
  if (play.diveCatch) {
    // RTTS 내 선수의 다이빙 캐치는 AI용 0.42초 회복(_diveRecover) 대신 현실적인 기상 타이머(_rttsGetUp)로 일어선다
    f._diveRecover = rttsMineCatch ? 1 : 0;
    play.diveCatchYaw = f.diveYaw != null ? f.diveYaw : f.yaw;
  }
  if (rttsMineCatch) { play.stageT = 0; play.holdT = 0; }
  play._catchFrom = { x: b.x, y: b.y, z: b.z };   // 18차: 포구 순간 공 위치 — 글러브 포켓까지 짧은 활주(순간이동 방지)
  play._catchS = (typeof S.t === "number") ? S.t : 0;
  b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
  b.x = f.x; b.y = play.diveCatch && f._gloveW ? f._gloveW.y : 1.45; b.z = f.z;
  play.catchDist = Math.hypot(b.x, b.z);
  playSound("mitt");
  const br = S.runners.find((r) => r.isBatter);
  if (br) { br.state = "out"; br.outAt = 0; outPlace(br); S.outs++; play.batterOut = true; }
  else { S.outs++; play.batterOut = true; }
  const outsBefore = play.outsBefore;
  let tagDest = 0;
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.isBatter || r.state === "out") continue;
    if (r.state === "score") {
      // undo premature score if ball was caught in the air
      S.runs[r.team] = Math.max(0, S.runs[r.team] - 1);
      S.runsThisInning[r.team] = Math.max(0, S.runsThisInning[r.team] - 1);
      commSay(`아, 공중에서 잡히며 득점 취소! ${TEAMS[r.team].kor} ${S.runs.home} : ${S.runs.away}.`, "info");
    }
    r.cur = r.orig;
    if (!play.foulFlyOut && outsBefore < 2 && r.orig === 3 && play.catchDist >= 66) {
      const bp = BASE_POS[3]; r.x = bp.x; r.z = bp.z;
      r.state = "run"; r.dest = 4; if (tagDest < 4) tagDest = 4;
    } else if (!play.foulFlyOut && outsBefore < 2 && r.orig === 2 && play.catchDist >= 76) {
      const bp = BASE_POS[2]; r.x = bp.x; r.z = bp.z;
      r.state = "run"; r.dest = 3; if (tagDest < 3) tagDest = 3;
    } else {
      r.state = "retreat"; r.dest = r.orig;
    }
  }
  // make sure tag runners don't collide
  if (tagDest === 4) {
    for (let i = 0; i < S.runners.length; i++) {
      const r = S.runners[i];
      if (!r.isBatter && r.cur === 2 && r.state === "run" && r.dest === 3) { r.state = "retreat"; r.dest = 2; }
    }
  }
  updateHUD();
  if (play.foulFlyOut) {
    commSay(`파울 플라이 아웃! ${commJosa(commFielder(idx), "이", "가")} 파울 지역에서 잡아냅니다. ${S.outs}아웃.`, "out");
  } else if (play.diveCatch) {
    commSay(`호수비! ${commFielder(idx)}, 몸을 날려 다이빙 캐치! ${S.outs}아웃.`, "relay");
  }
  if (tagDest > 0 && rttsMineCatch && !play.foulFlyOut) {
    // RTTS 내 선수: 태그업 송구는 버튼으로 직접(프리버퍼 즉시 송구는 rttsOnAirCatch에서 처리)
    f.catchYaw = f.yaw;
    S.throwAnim = 0;
    play.rttsTagDest = tagDest;
    play.stage = "caught"; play.stageT = 0; play.delayedTag = null;
    showCallout("플라이 아웃!", "태그업 · " + baseName(tagDest) + " 송구", "#ff8b93", 700);
    if (!play.diveCatch) commSay(`플라이 아웃! ${commJosa(commFielder(idx), "이", "가")} 잡아채고 ${baseName(tagDest)} 주자를 노립니다. ${S.outs}아웃.`, "out");
  } else if (tagDest > 0) {
    f.catchYaw = f.yaw;
    S.throwAnim = 0;
    if (play.diveCatch) {
      // still on the turf: let the dive & rise finish first, then throw to the bag (started in updatePlay)
      play.delayedTag = { dest: tagDest, idx: idx };
      play.diveTag = true;
      showCallout("플라이 아웃!", "태그업 · 다이빙 캐치!", "#ff8b93", 700);
    } else {
      play.stage = "windup"; play.holder = idx; play.windupDur = 0.42; play.throwTimer = 0.42; play.stageT = 0;
      play.throwFromInfield = idx <= 3; play.quickThrow = play.throwFromInfield;
      play.throwTarget = assignOutfieldCutoff(play, idx, tagDest);   // 외야 태그업 장거리 송구도 컷오프 릴레이
      // 32차: 태그업 송구 스타일 — 외야수는 크로우홉 오버핸드(장거리면 원바운드 후보), 내야수는 정석·숏암
      {
        const tpT = throwDestPos(play);
        const dT = Math.hypot(tpT.x - f.x, tpT.z - f.z);
        play.throwStyle = pickThrowStyle({ idx: idx, dist: dT, inf: idx <= 3, urgent: idx <= 3, fromGround: false, chaseDist: 0, reverse: false });
      }
      // routine catch: the glove is still up in the wait_catch hold — start the windup from that exact pose and
      // ride the glove down to the chest gather (no 0.78m glove snap on the first windup frame)
      play.catchHold = true;
      play.pickupStart = f._gloveW ? { x: f._gloveW.x, y: f._gloveW.y, z: f._gloveW.z } : { x: S.ball.x, y: S.ball.y, z: S.ball.z };
      play.gloveHeld = true;
      showCallout("플라이 아웃!", "태그업 · " + baseName(tagDest) + " 송구", "#ff8b93", 750);
      if (!play.foulFlyOut && !play.diveCatch) commSay(`플라이 아웃! ${commJosa(commFielder(idx), "이", "가")} 잡아채고 ${baseName(tagDest)} 주자를 노립니다. ${S.outs}아웃.`, "out");
    }
  } else {
    showCallout("플라이 아웃!", null, "#ff8b93", 550);
    if (!play.foulFlyOut && !play.diveCatch) commSay(commPick([`플라이 아웃! ${commBatter()}의 타구, ${commJosa(commFielder(idx), "이", "가")} 안정적으로 잡아냅니다. ${S.outs}아웃.`, `플라이 아웃! ${commFielder(idx)}, 자리 잡고 받아냅니다. ${S.outs}아웃.`]), "out");
  }
}
function outPlace(r) { r.outT = 0; }

function onHomeRun() {
  const play = S.play; const b = S.ball;
  play.hr = true; play.stage = "hr"; play.stageT = 0;
  const d = Math.hypot(b.x, b.z) + b.y * 1.15;
  play.hrDist = d;
  const alive = S.runners.filter((r) => r.state !== "out" && r.state !== "score");
  // 타격 직후 바로 출발한 주자가 펜스를 넘기기 전에 이미 홈을 밟았을 수 있다 → 타점에 합산
  const scoredEarly = Math.max(0, S.runs[battingTeam()] - play.runsAtStart);
  play.hrRBI = Math.max(1, alive.length + scoredEarly);
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.state === "out" || r.state === "score") continue;
    r.state = "run"; r.dest = 4; r.speed = r.isBatter ? 21.5 : 22.5;   // 31차: 트롯 템포 살짝 경쾌하게(홈런 판정 불변·시각 전용)
    r.hrTrot = true;   // 홈런 산책: 슬라이딩하지 않고 그대로 홈을 돈다
    r.delay = (r.isBatter && play.batFlip && play.batFlipT < 1.65) ? (1.65 - play.batFlipT) : 0;
  }
  if (!play.batFlip || play.batFlipT >= 1.65) S.batterLeftBox = true;
  showBanner("💥 HOME RUN!", `비거리 ${d.toFixed(1)}m · ${play.hrRBI}점 홈런!`, 1600);
  showCallout("HOME RUN!", `${Math.round(play.exit * 3.6 * 0.8)} km/h · ${d.toFixed(1)}m`, "#ffd166", 1100);
  {
    const _bt = battingTeam(), _ot = _bt === "home" ? "away" : "home";
    const _afterBat = play.runsAtStart + play.hrRBI, _opp = S.runs[_ot];
    let _hrWord = "홈런!";
    if (_afterBat > _opp && play.runsAtStart < _opp) _hrWord = "역전 홈런!";
    else if (_afterBat === _opp && play.runsAtStart < _opp) _hrWord = "동점 홈런!";
    else if (_afterBat > _opp && play.runsAtStart === _opp) _hrWord = "결승 홈런!";
    commSay(`${_hrWord} ${commBatter()}의 타구, 비거리 ${d.toFixed(1)}m로 담장을 넘어갑니다! ${play.hrRBI}점 홈런!`, "hr");
  }
  playSound("hr");
  buzz([60, 40, 90, 40, 140]);
  S.shake = 14;
  if (typeof replayCaptureHR === "function") replayCaptureHR();   // 31차: 홈런 궤적 클립 보관(트롯 뒤 REPLAY)
  if (S.mode === "rtts" && S.rttsPos === "P" && typeof careerXpEvent === "function") careerXpEvent("pitch_homerun");   // 20차: 투수 커리어 피홈런 → 제구 소폭↓
  spawnFireworks(b.x, Math.max(4, b.y), b.z);
  S.points += 500;
  updateHUD();
}

function spawnFireworks(x, y, z) {
  const cols = ["#ffd166", "#ff6b6b", "#38bdf8", "#4ade80", "#f472b6", "#ffffff"];
  const fwK = (typeof perf !== "undefined" && perf.particleK) || 1;
  for (let k = 0; k < 5; k++) {
    const cx = x + (Math.random() - 0.5) * 30, cy = y + 5 + Math.random() * 14, cz = z + (Math.random() - 0.5) * 20;
    for (let i = 0; i < Math.max(4, Math.round(26 * fwK)); i++) {
      const a = Math.random() * TAU, e = Math.random() * Math.PI - Math.PI / 2;
      const sp = 3 + Math.random() * 8;
      particles.push({ x: cx, y: cy, z: cz, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.abs(Math.sin(e)) * sp + 2, vz: Math.sin(a) * Math.cos(e) * sp, life: 1 + Math.random() * 0.6, color: cols[Math.floor(Math.random() * cols.length)], grav: 0.35, size: 0.16 });
    }
  }
}

function resolveFoulBallInPlay() {
  const play = S.play; if (!play || play.ended) return;
  play.ended = true;
  // 54차: 파울로 끝난 공도 ABS에 주황 마커로 기록(플레이트 통과점)
  if (typeof markFoulPitch === "function") markFoulPitch(play);
  S.phase = "dead";
  S.ball.trail = [];
  S.outs = play.outsBefore; // no outs on a foul ball
  if (S.strikes < 2) S.strikes++;
  logEvent("foul " + S.balls + "-" + S.strikes);
  S.runners = []; syncRunnersFromBases();
  showBanner("파울!", S.strikes >= 2 ? "2스트라이크 · 파울" : `스트라이크 ${S.strikes}`, 820);
  commSay(`파울! ${commBatter()}의 타구가 파울 라인 밖으로 벗어납니다. ${S.strikes >= 2 ? "2스트라이크 파울." : "스트라이크 " + S.strikes + "."}`, "foul");
  playSound("foul");
  updateHUD();
  after(1.47, () => { if (S.phase === "dead") beginAtBat(true); });   // 34차: 같은 타석 파울 뒤 다음 투구 — walkup 재실행 금지
}

function hardResolvePlay() {
  const play = S.play; if (!play || play.ended) return;
  if (S.st) S.st.hardResolve++;
  if (play.stage === "windup" || play.stage === "throw") {
    play.stage = "throw";
    resolveThrowArrival();
  }
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.state === "out" || r.state === "score" || r.state === "hold") continue;
    if (r.dest >= 4 && r.cur >= 3) { r.cur = 4; r.state = "score"; r.scoreT = 0; onRunnerScores(r); }
    else {
      const idx = clamp(r.dest, 1, 3);
      const p = BASE_POS[idx];
      r.cur = idx; r.x = p.x; r.z = p.z; r.state = "hold"; r.dest = idx;
    }
  }
  endPlay();
}

function endPlay() {
  const play = S.play; if (!play || play.ended) return;
  if (S.rttsAim && typeof rttsAimCancel === "function") rttsAimCancel();   // 31차: 플레이 종료(주자가 먼저 세이프 등) → 조준·슬로우 즉시 해제
  if (S.mode === "rtts") rttsEndPlayHook(play);
  play.ended = true;
  S.phase = "dead";
  S.ball.visible = false; S.ball.trail = [];
  const bt = battingTeam();
  if (S.runners.length > 0) {
    const nb = [false, false, false];
    for (let i = 0; i < S.runners.length; i++) {
      const r = S.runners[i];
      if (r.state === "out" || r.state === "score") continue;
      if (r.cur >= 1 && r.cur <= 3) nb[r.cur - 1] = true;
    }
    S.bases = nb;
  }
  const br = S.runners.find((r) => r.isBatter);
  const sc = S.runs[bt] - play.runsAtStart;
  const outsInPlay = S.outs - play.outsBefore;
  const kmh = Math.round(play.exit * 3.6 * 0.8);
  let title = "", sub = "", pts = 0;
  if (play.hr) {
    S.hits[bt]++;
    title = "🎉 홈런!";
    sub = `비거리 ${play.hrDist.toFixed(1)}m · ${sc}타점`;
    pts = 500 + sc * 80;
  } else if (play.caught) {
    if (sc > 0) { title = "희생플라이!"; sub = `${play.catchDist.toFixed(1)}m 희생플라이 · ${sc}점`; pts = 140; }
    else if (play.foulFlyOut) { title = "파울 플라이 아웃!"; sub = `파울 지역 포구 · ${S.outs}아웃`; }
    else { title = "플라이 아웃!"; sub = `${play.catchDist.toFixed(1)}m · 타구속도 ${kmh}km/h`; }
  } else if (br && br.state === "out") {
    const ob = br.outAt || 1;
    if (outsInPlay >= 2) { title = "병살타!"; sub = `더블플레이! · ${S.outs}아웃`; }
    else if (ob === 1) { title = "땅볼 아웃!"; sub = (play.rttsBagOut === 1 ? "1루 베이스 직접 밟고 아웃" : "1루 송구 아웃") + ` · 타구속도 ${kmh}km/h` + (outsInPlay > 1 ? ` · ${outsInPlay}아웃` : ""); }
    else { title = "아웃!"; sub = `${baseName(ob)} 태그 아웃` + (outsInPlay > 1 ? ` · ${outsInPlay}아웃` : ""); }
  } else if (play.rttsBagOut >= 2 && br) {
    // 11차: RTTS에서 직접 베이스를 밟은 포스 아웃(타자주자는 세이프) — 안타가 아니다
    if (outsInPlay >= 2) { title = "병살타!"; sub = `더블플레이! · ${S.outs}아웃`; }
    else { title = "포스 아웃!"; sub = `${baseName(play.rttsBagOut)} 베이스 직접 밟아 아웃 · 타구속도 ${kmh}km/h`; }
  } else if (br) {
    const bd = br.cur;
    if (bd >= 4) { title = "홈런!"; sub = "그라운드 홈런"; S.hits[bt]++; pts = 600; }
    else if (bd === 3) { title = "3루타!"; sub = `타구속도 ${kmh}km/h` + (sc ? ` · ${sc}점` : ""); S.hits[bt]++; pts = 420 + sc * 80; }
    else if (bd === 2) { title = "2루타!"; sub = `타구속도 ${kmh}km/h` + (sc ? ` · ${sc}점` : ""); S.hits[bt]++; pts = 250 + sc * 80; }
    else {
      const depth = play.pickupDepth != null ? play.pickupDepth : (play.bouncePos ? Math.hypot(play.bouncePos.x, play.bouncePos.z) : 0);
      const infield = play.pickupInfielder && depth < 44;
      title = infield ? "내야 안타!" : "안타!";
      sub = `타구속도 ${kmh}km/h` + (sc ? ` · ${sc}점` : "") + (outsInPlay > 0 ? ` · 주자 아웃` : "");
      S.hits[bt]++; pts = 100 + sc * 80;
    }
  } else { title = "플레이 종료"; }
  if (hlBatOn()) hlRecordBatPlay(play, br, sc);   // 7차: 하이라이트 내 타석 인플레이 결과 기록
  if (S.mode === "bat") {
    const isUserHit = play.hr || (br && br.state !== "out" && !play.caught);
    if (isUserHit) {
      S.hitStreak = (S.hitStreak || 0) + 1;
      if (S.hitStreak >= 2) {
        const streakBonus = (S.hitStreak - 1) * 60;
        pts += streakBonus;
        sub += ` · 🔥 ${S.hitStreak}연속 안타!`;
      }
    } else if (play.caught || (br && br.state === "out")) {
      S.hitStreak = 0;
    }
    S.points += pts;
  }
  else S.points += Math.round(pts * 0.4) + outsInPlay * 45;
  if (S.st && play.hr && play.hrDist > (S.st.maxHrDist || 0)) S.st.maxHrDist = play.hrDist;
  S.balls = 0; S.strikes = 0;
  logEvent("end " + title + " " + sub + " | outs " + S.outs);
  // 캐스터 마무리 멘트 (홈런·파울 플라이·태그 아웃 등 이미 중계한 상황은 건너뛴다)
  {
    const bname = commBatter();
    const sp = play.spray || 0;
    if (play.hr) { /* onHomeRun에서 이미 중계 */ }
    else if (play.caught) {
      if (!play.foulFlyOut && sc > 0) commSay(`희생플라이! ${bname}의 깊은 타구, ${sc}점으로 이어집니다!`, "score");
    } else if (br && br.state === "out") {
      const obF = br.outAt || 1;
      if (outsInPlay >= 2) commSay(`병살타! ${bname}의 타구가 더블플레이로 이어집니다. ${S.outs}아웃.`, "out");
      else if (obF === 1) commSay(play.rttsBagOut === 1 ? `아웃! ${bname}, 1루 베이스를 직접 밟아 잡아냅니다. ${S.outs}아웃.` : `땅볼 아웃! ${bname}, 1루 송구에 아웃됩니다. ${S.outs}아웃.`, "out");
      else if (obF >= 2 && br.isBatter) commSay(`${baseName(obF)} 태그 아웃! ${bname}, 욕심이 화가 되었습니다. ${S.outs}아웃.`, "out");
    } else if (play.rttsBagOut >= 2) {
      commSay(`포스 아웃! ${bname}의 땅볼, ${baseName(play.rttsBagOut)} 베이스를 직접 밟아 잡아냅니다. ${S.outs}아웃.`, "out");
    } else if (br) {
      const bdC = br.cur;
      if (bdC >= 4) commSay(`그라운드 홈런! ${bname}, 내야를 가르고 홈까지 들어옵니다!`, "hr");
      else if (bdC === 3) commSay(`3루타! ${bname}, ${sp < -8 ? "좌중간" : (sp > 8 ? "우중간" : "중견수 앞")}을 완전히 가르는 대형 타구입니다!`, "hit");
      else if (bdC === 2) {
        const dir2 = sp < -8 ? "좌중간" : (sp > 8 ? "우중간" : "중견수 앞");
        commSay(`${dir2}을 가르는 2루타! ${bname}, 2루 도착!` + (sc > 0 ? ` 그 사이 ${sc}점 홈인.` : ""), "hit");
      } else {
        const depth3 = play.pickupDepth != null ? play.pickupDepth : (play.bouncePos ? Math.hypot(play.bouncePos.x, play.bouncePos.z) : 0);
        const infield3 = play.pickupInfielder && depth3 < 44;
        if (infield3) commSay(`내야 안타! ${bname}의 빠른 발이 살려냅니다!` + (sc > 0 ? ` 그 사이 ${sc}점 홈인.` : ""), "hit");
        else commSay(`안타! ${bname}의 ${sp < -8 ? "좌전" : (sp > 8 ? "우전" : "중전")} 안타!` + (sc > 0 ? ` 그 사이 ${sc}점 홈인.` : ""), "hit");
      }
    }
  }
  if (S.st) {
    if (play.hr) { S.st.hr++; if (play.barrel) S.st.barrelHR++; }
    else if (play.caught) { S.st.caught++; if (sc > 0) S.st.sacFly++; }
    else if (br && br.state === "out") { S.st.batterOut++; }
    else if (play.rttsBagOut >= 2) { /* 11차: 직접 밟은 포스 아웃 — 안타로 기록하지 않는다 */ }
    else if (br) {
      const bd2 = br.cur;
      if (bd2 === 3) S.st.triple++;
      else if (bd2 === 2) S.st.double++;
      else {
        const depth2 = play.pickupDepth != null ? play.pickupDepth : (play.bouncePos ? Math.hypot(play.bouncePos.x, play.bouncePos.z) : 0);
        const infield2 = play.pickupInfielder && depth2 < 44;
        if (infield2) S.st.infieldSingle++; else S.st.single++;
      }
    }
    if (outsInPlay > 0 && !(br && br.state === "out")) S.st.runnerOut += outsInPlay;
  }
  updateHUD();
  // 31차: TV 중계 REPLAY — 홈런 · 다이빙 호수비 · 접전 세이프/아웃이면 플레이 직후 1.6~2.2초 슬로우 리플레이
  if (!S.replay && typeof replayTrigger === "function") {
    const _rk = (typeof replayKindOf === "function") ? replayKindOf(play) : null;
    if (_rk) replayTrigger(_rk, play);
  }
  const delayMs = play.hr ? 1150 : 1250;
  showBanner(title, sub, delayMs + 100);
  after(delayMs / 1000, () => { afterPlay(); });
}

function updatePlay(dt) {
  const play = S.play; if (!play || play.ended) return;
  const b = S.ball;
  play.t += dt; play.stageT += dt;
  if (play.batFlip) {
    play.batFlipT += dt;
    if (play.batFlipT >= 1.65 && !S.batterLeftBox) {
      S.batterLeftBox = true;
      const br = S.runners.find((r) => r.isBatter);
      if (br) br.delay = 0;
    }
  }

  if (play.kind === "walk") {
    updateRunners(dt);
    if (allRunnersSettled()) endWalkPlay();
    return;
  }    if (play.kind !== "hit") return;

  const _pbx = b.x, _pby = b.y, _pbz = b.z; // pre-step ball position for swept catch / pick-up tests

  // physics
  if (play.stage === "hr") {
    // keep the home-run ball flying out into the stands after clearing the fence
    // 31차: 시야를 벗어나 숨겨진 공은 물리 적분을 멈춘다(하늘·지하로 무한 추락하던 값이 카메라 목표를 끌고 가던 문제 방지)
    if (b.visible) {
      const airDragHr = Math.pow(0.75, dt) * Math.exp(-SPIN_KD * Math.abs(b.backSpin || 0) * dt);
      b.vx *= airDragHr; b.vz *= airDragHr; b.vy += GRAV * 1.65 * dt; stepSpinAir(b, dt);
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      pushTrail(b, 22);
      const dHr = Math.hypot(b.x, b.z);
      if (dHr > play.maxDist) play.maxDist = dHr;
      if (b.y < 0.3 || dHr > 150) { b.visible = false; b.trail = []; b.vx = 0; b.vy = 0; b.vz = 0; }
    }
  }
  if (play.stage === "air" || play.stage === "ground") {
    if (play.stage === "air") {
      const airDrag = Math.pow(0.75, dt) * Math.exp(-SPIN_KD * Math.abs(b.backSpin || 0) * dt);
      b.vx *= airDrag; b.vz *= airDrag;
      b.vy += GRAV * 1.65 * dt; stepSpinAir(b, dt);
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      pushTrail(b, 22);
      const dNow = Math.hypot(b.x, b.z);
      if (dNow > play.maxDist) play.maxDist = dNow;
      // home run or mid-air outfield wall rebound
      if (!play.foulContact) {
        const fairAng = Math.abs(Math.atan2(b.x, b.z)) <= Math.PI / 4 + 0.01;
        if (dNow >= FENCE_DIST - 0.55 && fairAng && b.z > 0) {
          if (b.y > fenceHeightAt(b.x, b.z)) { onHomeRun(); return; }
          if (b.y > 0.14) {
            const nx = b.x / dNow, nz = b.z / dNow;
            b.x = nx * (FENCE_DIST - 0.6); b.z = nz * (FENCE_DIST - 0.6);
            const dot = b.vx * nx + b.vz * nz;
            if (dot > 0) { b.vx -= 1.58 * dot * nx; b.vz -= 1.58 * dot * nz; }
            b.vx *= 0.68; b.vz *= 0.68; b.vy = Math.max(-2.5, b.vy * 0.35);
            cancelBatFlip(play);   // 15차: 담장 직격이면 빠던 취소
            play.stage = "ground"; play.stageT = 0; play.wallHit = true;
            play.wallHitT = play.t; play.wallHitPt = { x: b.x, y: b.y, z: b.z };
            play.bouncePos = { x: b.x, z: b.z };
            if (play.landDist == null) play.landDist = dNow;   // 52차: 담장 직격 순간 비거리 고정
            playSound("crack"); S.shake = Math.max(S.shake, 5.5);
            // 32차: 담장 직격 골드 스파크 파티클·글로우 플래시 제거 — 무광 먼지 퍼프(spawnWallDust)만 유지
            spawnWallDust(b.x, b.y, b.z, nx, nz, 12);
            showCallout("펜스 직격!", "담장 맞고 튕겨 나옵니다!", "#ffd166", 900);
            commSay(`펜스 직격! ${commBatter()}의 타구가 담장을 맞고 튕겨 나옵니다!`, "hit");
            goOnHit(b.x, b.z);
          }
        }
      }
      // 파울 타구가 파울 지역 관중석(1·3루 윙 스탠드·홈 보울)으로 내려오면 관중이 잡는다 — 관중석 표면에서 공을 멈추고 파울 콜
      if ((play.foulContact || Math.abs(b.x) > b.z + 0.05 || b.z <= 0.25) && b.vy < 0) {
        const syF = foulStandsSurf(b.x, b.z);
        if (syF >= 0 && b.y <= syF + 0.15) {
          b.y = syF + 0.15; b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
          play.stage = "ground"; play.stageT = 0; play.foul = true; play.foulStands = true; play.foulTimer = 0.62;
          if (play.landDist == null) play.landDist = dNow;   // 52차: 파울 관중석 착지 순간 비거리 고정
          showBanner("파울!", S.strikes >= 2 ? "2스트라이크 · 파울" : `스트라이크 ${S.strikes + 1}`, 780);
          playSound("foul");
          snapLeadRunners();
        }
      }
      if (b.y <= 0.14) {
        b.y = 0.14;
        const isFoul = Math.abs(b.x) > b.z + 0.05 || b.z <= 0.25;
        if (play.foulContact || isFoul) {
          play.stage = "ground"; play.stageT = 0; play.foul = true; play.foulTimer = 0.95;
          if (play.landDist == null) play.landDist = dNow;   // 52차: 파울 첫 착지 순간 비거리 고정
          playSound("bounce"); spawnParticles(b.x, 0.16, b.z, "#a3e635", 8);
          b.vy = Math.max(1.8, Math.abs(b.vy) * 0.45); b.vx *= 0.82; b.vz *= 0.82;
          showBanner("파울!", S.strikes >= 2 ? "2스트라이크 · 파울" : `스트라이크 ${S.strikes + 1}`, 780);
          playSound("foul");
          snapLeadRunners();
        } else {
          // fair landing / first bounce
          cancelBatFlip(play);   // 15차: 인플레이 땅볼이면 빠던 취소
          play.stage = "ground"; play.stageT = 0; play.bouncePos = { x: b.x, z: b.z };
          if (play.landDist == null) play.landDist = dNow;   // 52차: 첫 땅 착지 순간 비거리 고정
          playSound("bounce"); spawnParticles(b.x, 0.16, b.z, "#a3e635", 10);
          const gs0 = groundSurface(b.x, b.z);
          b.vy = -Math.abs(b.vy) * 0.42; b.vx *= gs0.bounce; b.vz *= gs0.bounce;
          goOnHit(b.x, b.z);
        }
      } else if (!play.foulContact && !play.runnersCommitted && play.t >= 0.28) {
        // early hit read in flight: ball dropping low in front of the fielders (bloop / liner) or a clear-hit
        // prediction → send the runners before the ball lands. (Real bounce / wall goOnHit below stays.)
        const read = predictHitRead(b);
        if (read.isFair && ((b.y <= 3.6 && read.landT > 0.27 && read.minEta > read.landT - 0.27) || read.clearHit)) {
          commitClearHit(read);
        }
      }
    } else if (play.foulStands) {
      // 관중석에 들어간 파울 타구: 관중 손에 멈춘 채 파울 콜 대기
      play.foulTimer -= dt;
      if (play.foulTimer <= 0) { resolveFoulBallInPlay(); return; }
    } else {
      // 지면 물리(바운드 수평 감속 0.76~0.80 · 구름 마찰 0.45~0.49/s)는 computeGroundChaser 예측과 같은 stepGroundBall
      const bounced = stepGroundBall(b, dt);
      // 구르는 느낌: 지면에서는 수평 속도에 맞춘 구름 각속도 ω = (ŷ×v)/r 로 빠르게 흡수(바운드 후에도 감쇠하며 자연히 구름)
      { const k = Math.min(1, 10 * dt), rr = SPIN_ROLL_R;
        b.wx += (b.vz / rr - b.wx) * k; b.wy += (0 - b.wy) * k; b.wz += (-b.vx / rr - b.wz) * k; }
      pushTrail(b, 14);
      const dNow = Math.hypot(b.x, b.z);
      // 52차: 굴러가는 동안(ground)에는 비거리(maxDist)를 더 늘리지 않는다 — 첫 착지 순간 거리에서 고정
      if (bounced) { playSound("bounce"); spawnParticles(b.x, 0.15, b.z, "#a3e635", 5); }
      // outfield wall rebound (ground / one-hop into the wall = automatic double!)
      if (b.y < fenceHeightAt(b.x, b.z) && dNow > FENCE_DIST - 0.6 && Math.abs(b.x) < b.z) {
        const nx = b.x / dNow, nz = b.z / dNow;
        const dot = b.vx * nx + b.vz * nz;
        if (dot > 0) { b.vx -= 1.6 * dot * nx; b.vz -= 1.6 * dot * nz; b.vx *= 0.8; b.vz *= 0.8; }
        if (!play.foul && !play.wallHit) {
          play.wallHit = true; play.wallHitT = play.t; play.wallHitPt = { x: b.x, y: b.y, z: b.z };
          playSound("bounce");
          // 32차: 담장 맞은 공의 골드 스파크 파티클·글로우 플래시 제거 — 무광 먼지 퍼프만 유지
          spawnWallDust(b.x, Math.max(0.25, b.y), b.z, nx, nz, 10);
          goOnHit(b.x, b.z);
        }
      }
      // 내야를 뚫고 굴러가는 땅볼: 외야수가 잡기 전에 예상 정지 지점으로 주자 출발을 즉시 갱신
      // (예전엔 외야수가 공을 잡는 beginThrow에서야 goOnHit가 불려 비포스 2·3루 주자가 그때까지 'lead'로 서 있었다)
      if (!play.foul && !play.foulContact && !play.wallHit) {
        const thru = predictGroundThrough();
        if (thru.through && thru.depth > play.depthMax + 0.5) goOnHit(thru.x, thru.z);
      }
      if (play.foul) {
        // 굴러가던 파울 타구가 관중석 앞 벽에 닿으면 관중석으로 들어가 멈춘다
        if (!play.foulStands) {
          const syF = foulStandsSurf(b.x, b.z);
          if (syF >= 0 && b.y <= syF + 0.15) { b.vx = 0; b.vy = 0; b.vz = 0; b.trail = []; play.foulStands = true; play.foulTimer = Math.min(play.foulTimer, 0.45); }
        }
        play.foulTimer -= dt;
        if (play.foulTimer <= 0) { resolveFoulBallInPlay(); return; }
      }
    }
  }

  updateFieldersAI(dt);
  if (S.mode === "rtts") rttsPlayWatch();

  // catch / pick-up
  if ((play.stage === "air" || play.stage === "ground") && !play.foul) {
    if (S.mode === "rtts") rttsTryField(play, b, _pbx, _pby, _pbz);
  }
  if ((play.stage === "air" || play.stage === "ground") && !play.foul) {
    let cand = -1, cd = 1e18;
    for (let i = 0; i < S.fielders.length; i++) {
      if (S.mode === "rtts" && rttsIsMyIdx(i)) continue;
      const f = S.fielders[i];
      const d = Math.hypot(f.x - b.x, f.z - b.z);
      if (d < cd) { cd = d; cand = i; }
    }
    if (play.stage === "air") {
      const isFoulBall = play.foulContact || Math.abs(b.x) > b.z + 0.05 || b.z <= 0.25;
      // 파울 플라이: 떨어지는 공(vy<0)이면 내야 얕은 팝업(launch>=20)부터 수비수가 쫓아가 포구할 수 있다
      const canCatchFoul = !isFoulBall || (play.launch >= 20 && play.t >= 0.55 && b.vy < 0);
      const catchRad = isFoulBall ? 1.0 : 1.32;
      const isLiner = play.launch < 16.5 && play.exit >= 25.5;
      const isLowDrive = play.launch <= 15;   // 직선타·낮은 라인드라이브: 공중 다이빙 금지(자세 낮추고 기다렸다가 포구→송구)
      const pitcherCanCatchAir = play.launch >= 35 && b.vy < 0 && play.t >= 0.75;
      // swept catch test along this frame's ball step — a 45 m/s fly ball must never tunnel
      // through a fielder between frames when the frame rate dips (dt up to 0.05s)
      let swCand = -1;
      if (canCatchFoul && play.t > (play.reaction || 0.24) * 0.45) {
        for (let s = 1; s <= 5 && swCand < 0; s++) {
          const fr = s / 5;
          const sx = _pbx + (b.x - _pbx) * fr, sy = _pby + (b.y - _pby) * fr, sz = _pbz + (b.z - _pbz) * fr;
          if (sy < 0.02 || sy > 2.35) continue;
          let bc = -1, bd = catchRad;
          for (let i = 0; i < S.fielders.length; i++) {
            if (S.mode === "rtts" && rttsIsMyIdx(i)) continue;
            const fl = S.fielders[i];
            const dd = Math.hypot(fl.x - sx, fl.z - sz);
            if (dd < bd) { bd = dd; bc = i; }
          }
          if (bc >= 0 && !(bc === 7 && !pitcherCanCatchAir)) swCand = bc;
        }
      }
      if (!canCatchFoul) {
        // low/fast foul balls or early foul trajectory cannot be robot-caught
      } else if (isLiner) {
        if (swCand >= 0) onCatch(swCand);
      } else if (swCand >= 0) {
        onCatch(swCand);
      } else if (!isFoulBall && !isLowDrive && cand !== 7 && cd >= 1.22 && cd < 1.68 && b.y <= 0.45 && b.vy < 0 && b.y > 0.06 && play.t > 0.55 && !(play.diveTried && play.diveTried[cand])) {
        if (!play.diveTried) play.diveTried = {};
        play.diveTried[cand] = true;
        // only a fraction of genuinely out-of-reach balls become a desperate dive attempt
        if (Math.random() < 0.25) {
          const df = getDefender(cand);
          df.diveDur = 0.96;
          df.diveT = 0.96;
          df.diveYaw = Math.atan2(b.x - df.x, b.z - df.z);
          const lunge = clamp(cd * 0.78, 0.95, 1.85) / 0.50;
          df.diveVx = Math.sin(df.diveYaw) * lunge;
          df.diveVz = Math.cos(df.diveYaw) * lunge;
          spawnParticles(df.x, 0.12, df.z, "#a3e635", 8);
          if (Math.random() < 0.45) {
            onCatch(cand);
            showCallout("다이빙 캐치!", "끝까지 따라가 잡아냅니다!", "#38bdf8", 900);
          }
        }
      }
    } else if (b.y < 1.35) {
      // swept ground pick-up — slightly tighter glove reach so the ball actually meets the fielder
      let pickCand = -1, pickD = 1.25;
      const dxS = b.x - _pbx, dzS = b.z - _pbz;
      const l2 = dxS * dxS + dzS * dzS || 1e-6;
      for (let i = 0; i < S.fielders.length; i++) {
        if (S.mode === "rtts" && rttsIsMyIdx(i)) continue;
        const fl = S.fielders[i];
        const u = clamp(((fl.x - _pbx) * dxS + (fl.z - _pbz) * dzS) / l2, 0, 1);
        const px2 = _pbx + dxS * u, pz2 = _pbz + dzS * u;
        const dd = Math.hypot(fl.x - px2, fl.z - pz2);
        if (dd < pickD) { pickD = dd; pickCand = i; }
      }
      if (pickCand >= 0) {
        beginThrow(pickCand);
      } else if (!play.foul && !play.foulContact && play.t > (play.reaction || 0) * 0.45 && Math.hypot(b.vx, b.vz) > 9.0 && !isLowLineDrive(play)) {
        // infield diving knock-down stop → seated throw across the diamond!
        // tried aggressively by distance (near balls nearly always, long reaches mostly), but long reaches usually get through
        let diveCand = -1, diveD = 2.35, diveNear = false;
        const spdG = Math.hypot(b.vx, b.vz) || 1;
        for (let i = 0; i <= 3; i++) {
          if (play.infieldDiveTried && play.infieldDiveTried[i]) continue;
          if (S.mode === "rtts" && rttsIsMyIdx(i)) continue;
          if (i !== play.chaserIdx) continue;   // 타구를 쫓는 수비수만 다이빙 시도(옆에서 지나가는 다른 내야수는 손도 대지 않는다)
          const fl = S.fielders[i];
          const u = clamp(((fl.x - _pbx) * dxS + (fl.z - _pbz) * dzS) / l2, 0, 1);
          const px2 = _pbx + dxS * u, pz2 = _pbz + dzS * u;
          const dd = Math.hypot(fl.x - px2, fl.z - pz2);
          if (dd >= 1.25 && dd < diveD) {
            diveD = dd; diveCand = i;
            // "right beside him" = the ball's next ~0.25s path (with ground drag) passes within 1.75m of the fielder
            const tca = clamp(((fl.x - b.x) * b.vx + (fl.z - b.z) * b.vz) / (spdG * spdG), 0, 0.25);
            const calm = b.vx * tca * 0.90, calz = b.vz * tca * 0.90;
            diveNear = Math.hypot(fl.x - (b.x + calm), fl.z - (b.z + calz)) <= 1.75;
          }
        }
        if (diveCand >= 0) {
          if (!play.infieldDiveTried) play.infieldDiveTried = {};
          play.infieldDiveTried[diveCand] = true;
          const nearDive = diveNear;
          if (!play.infieldDiveLog) play.infieldDiveLog = [];
          const diveRec = { cand: diveCand, dd: +diveD.toFixed(2), near: nearDive, fired: false, stop: false };
          play.infieldDiveLog.push(diveRec);
          // 루틴한 정면 땅볼 금지: 지금 화면에서 1.25m 밖이어도 공이 계속 이 수비수 쪽으로 굴러와
          // 곧 포구 반경 안에 들어오면 다이빙하지 않는다 — 자세를 낮추고 기다렸다가 포구→송구.
          const fcheck = S.fielders[diveCand];
          const fb = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
          let willRollIn = false;
          for (let sfi = 1; sfi <= 14; sfi++) {
            stepGroundBall(fb, 0.05);
            if (Math.hypot(fb.x - fcheck.x, fb.z - fcheck.z) <= 1.35) { willRollIn = true; break; }
          }
          if (willRollIn) diveRec.skip = "rollin";
          // 여기까지 오는 건 정상 포구 반경 밖으로 옆으로 빠지는 타구뿐이고, 그중에서도 가끔(약 30%·12%)만
          // 다이빙 스톱이 나온다.
          if (!willRollIn && Math.random() < (nearDive ? 0.30 : 0.12)) {
            const df = S.fielders[diveCand];
            const dyaw = Math.atan2(b.x - df.x, b.z - df.z);
            const willStop = Math.random() < (nearDive ? 0.55 : 0.30);
            diveRec.fired = true; diveRec.stop = willStop;
            // dive-stop: the dive/skid lasts only the first 38% of the seated-throw windup (≈0.40s);
            // otherwise a full 4-phase dive (0.88s) that recovers to his feet.
            const diveDurIn = willStop ? DIVE_STOP_WINDUP * DIVE_STOP_DIVE_FRAC : 0.88;
            // lunge speed so the glove actually reaches the knocked-down ball by the end of the dive/skid
            const lunge = willStop ? clamp(diveD - 0.95, 0.12, 1.50) / 0.163 : clamp(diveD * 0.72, 0.85, 1.75) / 0.42;
            df.diveDur = diveDurIn;
            df.diveT = diveDurIn;
            df.diveYaw = dyaw;
            df.diveVx = Math.sin(dyaw) * lunge;
            df.diveVz = Math.cos(dyaw) * lunge;
            spawnParticles(df.x, 0.10, df.z, "#c9a06a", 10);
            if (willStop) {
              play.divingStop = true;
              df.seatedThrow = true;
              showCallout("호수비!", "다이빙으로 막고 앉은 채 송구!", "#38bdf8", 850);
              commSay(`호수비! ${commJosa(commFielder(diveCand), "이", "가")} 다이빙으로 막아내고 앉은 채로 송구합니다!`, "relay");
              beginThrow(diveCand);
            }
          }
        }
      }
    }
  }

  if (play.stage === "caught" && play.delayedTag) {
    // dive-catch tag-up: wait until the fielder has finished the dive + rise, then fire to the bag
    const tidx = play.delayedTag.idx, td = play.delayedTag.dest, df = getDefender(tidx);
    if (df && df.diveT <= 0 && (df._diveRecover || 0) >= 1) {
      play.delayedTag = null;
      df.catchYaw = df.drawYaw != null ? df.drawYaw : df.yaw;
      S.throwAnim = 0;
      // start the glove→hand blend from where the ball actually sits in the glove pocket (no snap to the glove centre)
      play.pickupStart = { x: S.ball.x, y: S.ball.y, z: S.ball.z };
      play.gloveHeld = true;   // ball is already in the glove: transfer to the throwing hand while the hands are still together
      // infield tag-up = compact quick step (0.44s); outfield tag-up = full crow-hop gather (0.62s)
      const tagWind = tidx <= 3 ? 0.44 : 0.62;
      play.stage = "windup"; play.holder = tidx; play.windupDur = tagWind; play.throwTimer = tagWind; play.stageT = 0;
      play.throwFromInfield = tidx <= 3; play.quickThrow = play.throwFromInfield;
      play.throwTarget = assignOutfieldCutoff(play, tidx, td);   // 외야 태그업 장거리 송구도 컷오프 릴레이
      play.throwStyle = pickThrowStyle({ idx: tidx, dist: td, inf: tidx <= 3, urgent: tidx <= 3, fromGround: false, chaseDist: 0, reverse: false });   // 32차: 태그업 송구 스타일(외야=오버핸드)
      showCallout("태그업!", baseName(td) + " 송구", "#ff8b93", 700);
      playSound("mitt");
    }
  }
  if (play.stage === "windup") {
    play.throwTimer -= dt;
    const f = getDefender(play.holder);
    if (f) holdBallAtFielder(f, dt);
    if (play.throwTimer <= 0) releaseThrow(play.holder);
  } else if (play.stage === "throw") {
    b.vy += GRAV * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    pushTrail(b, 12);
    if (play.rttsHop && !play.rttsHopped && b.y <= 0.14) {
      b.y = 0.14; b.vy = -b.vy * 0.62; b.vx *= 0.90; b.vz *= 0.90; play.rttsHopped = true;
      playSound("bounce"); spawnParticles(b.x, 0.16, b.z, "#c9a06a", 5);
    }
    if (play.throwBounce && !play.throwBounce.bounced && b.y <= 0.14) {
      // 32차: 원바운드 송구(AI) — frac 지점에서 한 번 튀어 오른다
      b.y = 0.14; b.vy = -b.vy * 0.62; b.vx *= 0.90; b.vz *= 0.90; play.throwBounce.bounced = true;
      playSound("bounce"); spawnParticles(b.x, 0.16, b.z, "#c9a06a", 5);
    }
    const tp = throwDestPos(play);
    const d = Math.hypot(b.x - tp.x, b.z - tp.z);
    if (d < 1.45 || b.y < 0.06 || play.stageT > 5.5) resolveThrowArrival();
  } else if (play.stage === "after" && play.rttsThrowErr && !play.missSettled) {
    // 21차: 악송구로 흘러간 공이 바닥에 튀고 굴러 멈추는 마무리(시각 전용 — 판정·물리 밸런스 불변)
    b.vy += GRAV * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    pushTrail(b, 12);   // 빨간 악송구 트레일이 굴러가는 공을 따라 이어지게
    if (b.y <= 0.12) {
      b.y = 0.12;
      if (Math.abs(b.vy) > 0.75) { b.vy = -b.vy * 0.42; if (typeof playSound === "function") playSound("bounce"); }
      else { b.vy = 0; }
      b.vx *= 0.78; b.vz *= 0.78;
      if (Math.abs(b.vy) <= 0.75 && Math.abs(b.vx) + Math.abs(b.vz) < 0.5) { b.vx = 0; b.vz = 0; play.missSettled = true; }
    }
  } else if (play.stage === "hold") {
    play.holdT = (play.holdT || 0) + dt;
  }

  updateRunners(dt);

  // ── 11차: RTTS — 공을 쥔 내 선수가 직접 뛰어 베이스를 밟으면 포스 아웃 (hold 중) ──
  //   (달리는 중이든 베이스 위에 서 있든 매 프레임 판정. 강제 진루 주자가 베이스에 닿기 전일 때만)
  const rttsHoldMine = S.mode === "rtts" && S.phase === "play" && play.kind === "hit" && play.stage === "hold" && play.holder === rttsMyIdx();
  if (rttsHoldMine) rttsHoldBagOut(play);
  // 공을 쥔 채(hold·포구 직후 caught) 직접 달리는 동안에는 자동 종료를 보류 — 베이스 커버·송구 각도를 만들 시간을 준다
  const rttsMeEnt = (rttsHoldMine || (S.mode === "rtts" && S.phase === "play" && play.stage === "caught" && play.caughtBy === rttsMyIdx())) ? rttsEntity() : null;
  const rttsHoldRun = !!(rttsMeEnt && rttsMeEnt._rttsMove);
  const rttsMineHold = S.mode === "rtts" && play.caughtBy != null && play.caughtBy === rttsMyIdx();
  const minStageWait = play.stage === "caught" ? (rttsMineHold ? (rttsHoldRun && !play.rttsBagOut ? 8.0 : (play.diveCatch ? 2.05 : 1.7)) : (play.diveCatch ? 1.56 : 1.15)) : (play.stage === "after" ? 0.85 : 0.36);
  if ((play.stage === "after" || play.stage === "caught" || play.stage === "hr") && !play.delayedTag && play.stageT >= minStageWait && allRunnersSettled()) {
    endPlay();
    return;
  }
  if (play.stage === "hold") {
    if (rttsHoldRun && !play.rttsBagOut) { if (play.stageT >= 8.0) { endPlay(); return; } }   // 직접 달리는 동안엔 종료 보류(최대 8초)
    else if ((allRunnersSettled() && play.stageT >= 0.9) || play.stageT >= 3.2) { endPlay(); return; }
  }
  if (play.t > 16) hardResolvePlay();
}
