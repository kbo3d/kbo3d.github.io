/**
 * engine/present.js — 31차 연출 프레젠테이션 모듈
 *   1) 타석 등장·퇴장 연출(walkup): 투수 플레이 아웃/삼진 후 타자 고개 숙이고 더그아웃 퇴장 → 다음 타자 걸어 들어와 셋업 /
 *      타자 플레이(내 타석) 내 선수 걸어 들어와 셋업 + 하단 중계 바(#등번호 이름 · 타율 [· 홈런]). 클릭/탭/Space 즉시 스킵.
 *      71차: RTTS 투수(isRttsP)도 투수 시점 연출 대상에 포함(pitch 모드와 같은 규칙).
 *   2) TV 중계 스타일 REPLAY: 홈런 · 다이빙 호수비 · 접전 세이프/아웃이면 1.6~2.2초 슬로우 리플레이.
 *      프레임 링 버퍼(약 2.3초 · 30Hz · 로컬 포즈 스냅샷)를 그대로 재생 — 새 3D 메시 0, 드로우콜 증가 0.
 *      좌상단 ● REPLAY 뱃지 + 스킵 버튼 / 클릭·탭·Space 즉시 스킵.
 * · 의존성: engine/gameplay-sim.js, engine/fielding-play.js, engine/scene-sync.js, engine/poses-anim.js, engine/objects-camera.js.
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// 1) 타석 등장 · 퇴장 연출
// ═════════════════════════════════════════════════════════════
const WALKUP_IN_DUR = 1.55;
const WALKUP_OUT_DUR = 0.62;
const WALKUP_DUG = { home: { x: 2.7, z: 0.9 }, away: { x: -2.7, z: 0.9 } };   // 타석 옆 온덱/더그아웃 쪽(타자 모드 bat 카메라용)
// 74차: 투수 시점(pitch · RTTS 투수) walkup — 포수 옆(±2.7m)은 텔레포토 투구 화면 안이라 타자가 화면 안에서 뿅 생기고 화면 안에서 멈춰 사라졌다.
//   시작·종료 지점을 좌우 먼 더그아웃 쪽으로 넓혀 타자 메시(배트 포함)가 화면 밖(|ndc.x| ≥ 1.30 · 노출 0px)에서 출발해 화면 가장자리로 걸어 들어오고,
//   퇴장은 화면 밖까지 완전히 빠져나간 뒤에 다음 타자가 들어온다.
// 82차: 77차에서 투수 카메라가 z=42m 로 뒤로 당겨지며 고정 ±9.2m 는 가로가 넓은 화면(844×390 등)에서 화면 가장자리에 걸렸다.
//   → walkupFarDug() 가 현재 투수 시점 카메라(pitchCamGoal(0))의 투영으로 해상도별 최소 화면 밖 X 를 동적으로 계산한다(최소 11m ~ 최대 24m · 1m 단위).
const WALKUP_FAR_MIN = 11.0, WALKUP_FAR_MAX = 24.0, WALKUP_FAR_NDC = 1.30;
const WALKUP_FAR_HALF_W = 1.0, WALKUP_FAR_TOP_Y = 2.35, WALKUP_FAR_Z0 = 0.9, WALKUP_FAR_HALF_Z = 0.6;   // 배트·메시 경계(반폭 1.0m · 높이 0~2.35m · 깊이 z±0.6m)
function walkupFarDug(teamKey) {
  const side = (teamKey === "away") ? -1 : 1;
  // 투수 시점 카메라 목표(pr=0) — 실제 camera3 가 아직 전환 중이어도 흔들리지 않게 pitchCamGoal 값으로 계산(상태는 원복)
  let px = 0, py = 4.4, pz = 42, ty = 0, tz = 0, fov = 9.15, ok = false;
  if (typeof pitchCamGoal === "function" && typeof camGoal !== "undefined") {
    const sv = { px: camGoal.px, py: camGoal.py, pz: camGoal.pz, tx: camGoal.tx, ty: camGoal.ty, tz: camGoal.tz, fov: camGoal.fov };
    const hasCy = (typeof _pitchCy !== "undefined"), svCy = hasCy ? _pitchCy : 0;
    try {
      pitchCamGoal(0);
      px = camGoal.px; py = camGoal.py; pz = camGoal.pz; ty = camGoal.ty; tz = camGoal.tz; fov = camGoal.fov; ok = true;
    } catch (e) {}
    camGoal.px = sv.px; camGoal.py = sv.py; camGoal.pz = sv.pz; camGoal.tx = sv.tx; camGoal.ty = sv.ty; camGoal.tz = sv.tz; camGoal.fov = sv.fov;
    if (hasCy) _pitchCy = svCy;
  }
  if (!ok) return { x: side * WALKUP_FAR_MAX, z: WALKUP_FAR_Z0 };
  const aspect = (typeof W === "number" && W > 0 && typeof H === "number" && H > 0) ? (W / H) : 1.6;
  const uH = Math.tan(fov * Math.PI / 360) * aspect;
  const fy0 = ty - py, fz0 = tz - pz, fl = Math.hypot(fy0, fz0) || 1;
  const fy = fy0 / fl, fz = fz0 / fl;
  const xs = [0, WALKUP_FAR_HALF_W * 0.5, WALKUP_FAR_HALF_W];   // 안쪽 모서리까지 전부 화면 밖이어야 한다
  const ys = [0, 0.6, 1.2, 1.8, WALKUP_FAR_TOP_Y];
  const zs = [WALKUP_FAR_Z0 - WALKUP_FAR_HALF_Z, WALKUP_FAR_Z0, WALKUP_FAR_Z0 + WALKUP_FAR_HALF_Z];
  const depthAt = (yw, zw) => (yw - py) * fy + (zw - pz) * fz;
  let dMax = 0;
  for (let j = 0; j < ys.length; j++) for (let k = 0; k < zs.length; k++) { const d = depthAt(ys[j], zs[k]); if (d > dMax) dMax = d; }
  // 가장 먼 깊이(화면상 가장 작게 보이는 쪽) 기준 — 안쪽 모서리(X − 반폭)가 NDC 1.30 이상이 되는 최소 X
  function farEdgeNdc(xAbs) { return ((xAbs - WALKUP_FAR_HALF_W) / dMax) / uH; }
  let x = WALKUP_FAR_MIN;
  for (; x < WALKUP_FAR_MAX; x += 1.0) { if (farEdgeNdc(x) >= WALKUP_FAR_NDC) break; }
  if (farEdgeNdc(x) < WALKUP_FAR_NDC) x = WALKUP_FAR_MAX;
  x = Math.round(x * 10) / 10;
  return { x: side * x, z: WALKUP_FAR_Z0 };
}
const WALKUP_FAR_SPD_IN = 4.4;    // 입장 중간 구간 조깅 속도(m/s) — 거리(dist)에 따라 dur = dist / 속도
const WALKUP_FAR_SPD_OUT = 6.0;   // 퇴장 중간 구간 속도(m/s) — 고개 숙인 채 빠르게 더그아웃으로
const WALKUP_FAR_PH_PER_M = 2.5;  // 보폭 위상(rad/m): 이동 거리에 비례해 runPh 를 진행 — 발이 미끄러지지 않게
// 투수 시점 이동 이징 — 처음·끝 15%만 부드럽게 가감속하고 중간은 일정 속도(가속도 연속 · 최고속 = 평균의 1.176배)
function walkupFarEase(u) {
  const a = 0.15, V = 1 / (1 - a);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < a) { const s = u / a; return V * a * (s * s * s - s * s * s * s / 2); }
  if (u > 1 - a) { const s = (1 - u) / a; return 1 - V * a * (s * s * s - s * s * s * s / 2); }
  return V * (u - a / 2);
}

function walkupBarSet(info, mode) {
  const el = (typeof document !== "undefined") ? document.getElementById("walkup-bar") : null;
  if (!el) return;
  const n = document.getElementById("wb-num"), nm = document.getElementById("wb-name"), mt = document.getElementById("wb-meta");
  if (n) n.textContent = "#" + (info && info.num != null ? info.num : 0);
  if (nm) nm.textContent = info && info.name ? info.name : "";
  if (mt) mt.textContent = "타율 " + (info && info.avg ? info.avg : ".000") + (mode === "bat" ? " · 홈런 " + ((info && info.hr) || 0) : "");
  el.classList.remove("hidden");
}
function walkupBarHide() {
  const el = (typeof document !== "undefined") ? document.getElementById("walkup-bar") : null;
  if (el) el.classList.add("hidden");
}
function walkupInfoOfBatter(b) {
  let hr = 0;
  if (S.career && S.career.season) hr = S.career.season.hr || 0;
  else if (S.st) hr = S.st.hr || 0;
  return { num: b.num, name: b.name, avg: b.avg || ".000", hr: hr };
}
function walkupSpec(kind, opts) {
  const far = opts.mode === "pitch";   // 74차: 투수 시점(투수 모드 · RTTS 투수)만 화면 밖 먼 더그아웃 좌표 · 82차: 해상도별 동적 계산
  const dug = far ? walkupFarDug(opts.teamKey) : (WALKUP_DUG[opts.teamKey] || WALKUP_DUG.home);
  const from = opts.from || (kind === "out" ? { x: BATTER_BOX.x, z: BATTER_BOX.z } : dug);
  const to = opts.to || (kind === "out" ? dug : { x: BATTER_BOX.x, z: BATTER_BOX.z });
  const yaw = Math.atan2(to.x - from.x, to.z - from.z);
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const dur = far ? dist / (kind === "out" ? WALKUP_FAR_SPD_OUT : WALKUP_FAR_SPD_IN) : (kind === "out" ? WALKUP_OUT_DUR : WALKUP_IN_DUR);
  return { kind: kind, info: opts.info, teamKey: opts.teamKey, from: from, to: to, yaw: yaw, headDown: !!opts.headDown,
    mode: opts.mode, resume: opts.resume, next: opts.next || null, t: 0, dur: dur, dist: dist, far: far, pe: 0, runPh: 0, role: "batter" };
}
function walkupBegin(spec) {
  S.walkup = spec;
  S.phase = "walkup";
  if (spec.kind === "out") walkupBarHide();
  else walkupBarSet(spec.info, spec.mode);
  updateHUD();
  return spec;
}
// 71차: 투수 시점(투수 모드 · RTTS 투수)인지 — 두 모드 모두 같은 투구 카메라/연출 규칙을 쓴다
function walkupIsPitcher() { return S.mode === "pitch" || (typeof isRttsP === "function" && isRttsP()); }
// beginAtBat 끝에서 호출 — 투수(모드·RTTS P)/타자 모드에서 타석 등장(+직전 아웃이면 퇴장) 연출을 시작한다
function walkupOnAtBat() {
  const pitcherMode = walkupIsPitcher();   // 71차: RTTS 투수(isRttsP)도 투수 시점 연출 대상에 포함
  if (S.mode !== "pitch" && S.mode !== "bat" && !pitcherMode) return false;
  if (typeof hlSkip !== "undefined" && hlSkip && hlSkip.active) return false;
  // 34차: 같은 타석의 볼·스트라이크·파울 뒤에는 등장 연출을 다시 켜지 않는다 — 새 타석(0-0)일 때만
  if (S.balls !== 0 || S.strikes !== 0) return false;
  const team = battingTeam();
  const b = currentBatter();
  if (!b) return false;
  const resume = S.phase;   // "aim"(pitch·RTTS P) 또는 "pre"(bat)
  if (pitcherMode && S.prevBatterInfo && S.lastPlayOut) {
    // 직전 타자 아웃/삼진 → 고개 숙이고 더그아웃으로 퇴장 → 다음 타자 등장
    const pb = S.prevBatterInfo;
    const pk = pb.teamKey || team;
    const nextSpec = walkupSpec("in", { info: walkupInfoOfBatter(b), teamKey: team, mode: "pitch", resume: resume });
    const outSpec = walkupSpec("out", { info: pb, teamKey: pk, from: { x: BATTER_BOX.x, z: BATTER_BOX.z }, headDown: true, mode: "pitch", resume: resume, next: nextSpec });
    S.prevBatterInfo = null; S.lastPlayOut = false;
    walkupBegin(outSpec);
    return true;
  }
  S.prevBatterInfo = null; S.lastPlayOut = false;
  walkupBegin(walkupSpec("in", { info: walkupInfoOfBatter(b), teamKey: team, mode: pitcherMode ? "pitch" : S.mode, resume: resume }));
  return true;
}
function walkupTick(dt) {
  const w = S.walkup; if (!w) return;
  w.t += dt;
  if (w.t < w.dur) return;
  if (w.next) {
    const nx = w.next; S.walkup = null;
    walkupBegin(nx);
    return;
  }
  walkupFinish();
}
function walkupFinish() {
  const w = S.walkup; if (!w) return;
  S.walkup = null; walkupBarHide();
  if (S.phase === "walkup") S.phase = w.resume || (walkupIsPitcher() ? "aim" : "pre");
  updateHUD();
}
function walkupSkip() {
  const w = S.walkup; if (!w) return false;
  S.walkup = null; walkupBarHide();
  if (S.phase === "walkup") S.phase = w.resume || (walkupIsPitcher() ? "aim" : "pre");
  updateHUD();
  return true;
}

// ═════════════════════════════════════════════════════════════
// 2) TV 중계 스타일 REPLAY — 프레임 링 버퍼(약 2.3초 · 30Hz)
// ═════════════════════════════════════════════════════════════
const REPLAY_CAP = 96;            // 상한(30Hz × 3.2초) — 실제 저장은 시간 기준(≈30Hz)이라 저프레임에서도 촘촘히 남는다
const REPLAY_DT = 1 / 32;         // 스냅샷 간격(초)
const REPLAY = { buf: [], n: 0, frame: null, clips: {} };

function replayClearBuf() { REPLAY.buf = []; REPLAY.n = 0; }
function replayReset() {
  replayClearBuf();
  REPLAY.frame = null;
  S.replay = null; S.pendingReplay = null;
  replayUiHide();
}
function replayUiShow() {
  const el = (typeof document !== "undefined") ? document.getElementById("replay-ui") : null;
  if (el) el.classList.remove("hidden");
}
function replayUiHide() {
  const el = (typeof document !== "undefined") ? document.getElementById("replay-ui") : null;
  if (el) el.classList.add("hidden");
}
function replaySnapRig(rig) {
  if (!rig || !rig.root) return null;
  if (!rig.root.visible) return { vis: false };
  const s = { vis: true, x: rig.root.position.x, y: rig.root.position.y, z: rig.root.position.z, ry: rig.root.rotation.y, lp: null };
  const L = rig._localPose;
  if (L) {
    s.lp = { hipY: L.hipY, hipZ: L.hipZ, lean: L.lean, torsoYaw: L.torsoYaw, hipsYaw: L.hipsYaw, roll: L.roll,
      footL: L.footL.slice(), footR: L.footR.slice(), footPitchL: L.footPitchL, footPitchR: L.footPitchR, footYawL: L.footYawL, footYawR: L.footYawR,
      hintL: L.hintL.slice(), hintR: L.hintR.slice(), handL: L.handL.slice(), handR: L.handR.slice(), eHintL: L.eHintL.slice(), eHintR: L.eHintR.slice(),
      gloveRot: L.gloveRot.slice(), headYaw: L.headYaw, headPitch: L.headPitch };
    if (rig.glove) s.glove = { vis: !!rig.glove.visible, p: rig.glove.position.toArray(), q: rig.glove.quaternion.toArray() };
    if (rig.armL && rig.armL.hand) s.hL = !!rig.armL.hand.visible;
  }
  if (rig.bat) s.bat = { vis: !!rig.bat.visible, p: rig.bat.position.toArray(), q: rig.bat.quaternion.toArray() };
  return s;
}
// syncEngine 끝에서 매 렌더 프레임 호출 — 진행 중인 플레이의 2프레임에 1번(≈30Hz) 스냅샷 저장
function replayRecordFrame() {
  if (S.replay || !S.play || S.phase !== "play" || S.play.ended) return;
  if (!RIGS || !RIGS.fielders || !RIGS.fielders.length) return;
  const lastT = REPLAY.buf.length ? REPLAY.buf[REPLAY.buf.length - 1].t : -1;
  if (lastT >= 0 && (S.t - lastT) < REPLAY_DT) return;
  REPLAY.n++;
  const b = S.ball;
  const e = { t: S.t, ball: { x: b.x, y: b.y, z: b.z, vis: !!b.visible },
    f: [], run: [], bat: replaySnapRig(RIGS.batter), pit: replaySnapRig(RIGS.pitcher), cat: replaySnapRig(RIGS.catcher), ump: replaySnapRig(RIGS.ump) };
  for (let i = 0; i < RIGS.fielders.length; i++) e.f.push(replaySnapRig(RIGS.fielders[i]));
  for (let i = 0; i < RIGS.runners.length; i++) e.run.push(replaySnapRig(RIGS.runners[i]));
  REPLAY.buf.push(e);
  if (REPLAY.buf.length > REPLAY_CAP) REPLAY.buf.shift();
}
// 홈런 순간(담장 넘어감) — 공이 빠질 때까지의 궤적을 클립으로 보관(트롯이 끝난 뒤 endPlay 에서 재생)
function replayCaptureHR() {
  if (S.mode === "rtts") return;   // 34차: 수비(RTTS) 플레이에서는 리플레이를 준비하지 않는다
  if (!REPLAY.buf.length) return;
  const tEnd = REPLAY.buf[REPLAY.buf.length - 1].t;
  const win = 1.4;
  let i0 = 0;
  for (let i = REPLAY.buf.length - 1; i >= 0; i--) { if (tEnd - REPLAY.buf[i].t >= win) { i0 = i; break; } }
  S.pendingReplay = { kind: "hr", frames: REPLAY.buf.slice(i0) };
}
function replayKindOf(play) {
  if (!play) return null;
  if (play.hr) return "hr";
  if (play.diveCatch || play.divingStop || play.diveGreat) return "dive";
  if (play.closePlay) return "close";
  return null;
}
// endPlay 끝에서 호출 — 조건에 맞으면 슬로우 리플레이 시작(시뮬레이션은 리플레이 동안 정지)
function replayTrigger(kind, play) {
  if (S.replay || titleActive) return false;
  if (S.mode === "rtts") return false;   // 34차: 수비(RTTS) 플레이에서는 TV 중계 REPLAY를 켜지 않는다(타자·투수 모드만)
  if (typeof engineOK !== "undefined" && !engineOK) return false;
  let frames = null, dur = 1.9;
  if (kind === "hr" && S.pendingReplay && S.pendingReplay.kind === "hr") { frames = S.pendingReplay.frames; dur = 2.0; }
  else frames = REPLAY.buf.slice();
  S.pendingReplay = null;
  if (!frames || frames.length < 8) return false;
  const tEnd = frames[frames.length - 1].t;
  const win = kind === "hr" ? 1.4 : (kind === "dive" ? 1.6 : 1.35);
  let i0 = 0;
  for (let i = frames.length - 1; i >= 0; i--) { if (tEnd - frames[i].t >= win) { i0 = i; break; } }
  frames = frames.slice(i0);
  if (frames.length < 6) return false;
  // 포커스 + TV 중계 카메라 구도
  let focus = { x: 0, y: 1.15, z: 0 }, dist = 11, h = 4.6, fov = 24, a0 = 0.55;
  if (kind === "hr") {
    const b0 = frames[0].ball, b1 = frames[frames.length - 1].ball;
    focus = { x: (b0.x + b1.x) * 0.5, y: clamp((b0.y + b1.y) * 0.36, 1.6, 10), z: (b0.z + b1.z) * 0.5 };
    const span = Math.hypot(b1.x - b0.x, b1.y - b0.y, b1.z - b0.z);
    dist = clamp(span * 0.52, 12, 30);
    h = clamp(focus.y + 5.5, 6.5, 18);
    fov = 38;
    a0 = 0.62 + Math.atan2(focus.x, Math.max(1, focus.z)) * 0.25;
  } else {
    const rf = (play && play.replayFocus) ? play.replayFocus : null;
    let fx = rf ? rf.x : 0, fz = rf ? rf.z : 0;
    if (!rf && kind === "dive" && play) {
      // 다이빙 포구 위치(포구 직후 버퍼의 공 위치)
      const bLast = frames[Math.max(0, frames.length - 3)].ball;
      fx = bLast.x; fz = bLast.z;
    }
    focus = { x: fx, y: kind === "dive" ? 0.85 : 1.15, z: fz };
    dist = kind === "dive" ? 8.5 : 11.0;
    h = kind === "dive" ? 2.9 : 4.6;
    fov = kind === "dive" ? 27 : 24;
    a0 = Math.atan2(-fx, fz) + (kind === "dive" ? 0.72 : 0.55);
  }
  S.replay = { kind: kind, t: 0, dur: dur, frames: frames, n: frames.length, focus: focus, dist: dist, h: h, fov: fov, a0: a0 };
  REPLAY.frame = null;
  S.ball.trail = [];
  replayUiShow();
  camSnapNext = true;   // TV 리플레이 컷
  return true;
}
function replayBallNow() {
  const fr = REPLAY.frame; if (!fr) return null;
  const a = fr.a.ball, b = fr.b.ball, f = fr.f;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, vis: f < 0.5 ? !!a.vis : !!b.vis };
}
function replayTick(dt) {
  const r = S.replay; if (!r) return;
  r.t += dt;
  if (r.t >= r.dur) { replayStop(); return; }
  const u = clamp(r.t / r.dur, 0, 1);
  const fi = u * (r.n - 1);
  const i = Math.min(r.n - 2, Math.floor(fi)), f = fi - i;
  REPLAY.frame = { a: r.frames[i], b: r.frames[i + 1], f: f };
  const rb = replayBallNow();
  if (rb && rb.vis) {
    S.ball.trail.push({ x: rb.x, y: rb.y, z: rb.z });
    if (S.ball.trail.length > 42) S.ball.trail.shift();
  }
}
function replayStop() {
  if (!S.replay) return;
  S.replay = null; REPLAY.frame = null;
  replayClearBuf();
  replayUiHide();
  if (S.ball) S.ball.trail = [];
  camSnapNext = true;
  updateHUD();
}
function replaySkip() {
  if (!S.replay) return false;
  replayStop();
  return true;
}
function replayLerpRig(sa, sb, f) {
  if (!sa || !sb) return sa || sb;
  if (!sa.vis || !sb.vis) return f < 0.5 ? sa : sb;
  const o = { vis: true, x: lerpArr(sa.x, sb.x, f), y: lerpArr(sa.y, sb.y, f), z: lerpArr(sa.z, sb.z, f), ry: lerpArr(sa.ry, sb.ry, f), lp: null, hL: f < 0.5 ? sa.hL : sb.hL };
  if (sa.lp && sb.lp) {
    const A = sa.lp, B = sb.lp;
    o.lp = { hipY: lerpArr(A.hipY, B.hipY, f), hipZ: lerpArr(A.hipZ, B.hipZ, f), lean: lerpArr(A.lean, B.lean, f), torsoYaw: lerpArr(A.torsoYaw, B.torsoYaw, f),
      hipsYaw: lerpArr(A.hipsYaw, B.hipsYaw, f), roll: lerpArr(A.roll, B.roll, f), footL: lerpArr(A.footL, B.footL, f), footR: lerpArr(A.footR, B.footR, f),
      footPitchL: lerpArr(A.footPitchL, B.footPitchL, f), footPitchR: lerpArr(A.footPitchR, B.footPitchR, f), footYawL: lerpArr(A.footYawL, B.footYawL, f), footYawR: lerpArr(A.footYawR, B.footYawR, f),
      hintL: lerpArr(A.hintL, B.hintL, f), hintR: lerpArr(A.hintR, B.hintR, f), handL: lerpArr(A.handL, B.handL, f), handR: lerpArr(A.handR, B.handR, f),
      eHintL: lerpArr(A.eHintL, B.eHintL, f), eHintR: lerpArr(A.eHintR, B.eHintR, f), gloveRot: lerpArr(A.gloveRot, B.gloveRot, f),
      headYaw: lerpArr(A.headYaw, B.headYaw, f), headPitch: lerpArr(A.headPitch, B.headPitch, f) };
  } else o.lp = f < 0.5 ? sa.lp : sb.lp;
  if (sa.glove && sb.glove) o.glove = { vis: f < 0.5 ? sa.glove.vis : sb.glove.vis, p: lerpArr(sa.glove.p, sb.glove.p, f), q: lerpArr(sa.glove.q, sb.glove.q, f) };
  else o.glove = f < 0.5 ? sa.glove : sb.glove;
  if (sa.bat && sb.bat) o.bat = { vis: f < 0.5 ? sa.bat.vis : sb.bat.vis, p: lerpArr(sa.bat.p, sb.bat.p, f), q: lerpArr(sa.bat.q, sb.bat.q, f) };
  else o.bat = f < 0.5 ? sa.bat : sb.bat;
  return o;
}
// 저장된 로컬 포즈(rig._localPose 스냅샷)를 그대로 적용 — poseFielder 의 마무리와 같은 순서
function applySnapPose(rig, s) {
  if (!rig || !rig.root || !s) return;
  rig.root.visible = !!s.vis;
  if (!s.vis) return;
  rig.root.position.set(s.x, s.y, s.z);
  rig.root.rotation.set(0, s.ry, 0);
  if (!s.lp) return;
  const L = s.lp;
  poseTorso(rig, 0, L.hipY, L.hipZ, L.torsoYaw, L.lean, L.roll, L.hipsYaw);
  poseHeadNeck(rig, rig.neckBase.x + 0.02 * Math.sin(L.headYaw), rig.neckBase.y + 0.135, rig.neckBase.z + 0.035, L.headYaw, L.headPitch, 0);
  poseHipsAndLegs(rig, 0, L.hipY - 0.02, L.hipZ, L.hipsYaw, L.footL, L.footR, L.hintL[0], L.hintL[1], L.hintL[2], L.hintR[0], L.hintR[1], L.hintR[2], L.footYawL, L.footYawR, L.footPitchL, L.footPitchR, 0.088);
  poseArm(rig, -1, rig.shL.x, rig.shL.y, rig.shL.z, L.handL[0], L.handL[1], L.handL[2], L.eHintL[0], L.eHintL[1], L.eHintL[2]);
  poseArm(rig, 1, rig.shR.x, rig.shR.y, rig.shR.z, L.handR[0], L.handR[1], L.handR[2], L.eHintR[0], L.eHintR[1], L.eHintR[2]);
  if (rig.glove && s.glove) {
    rig.glove.visible = !!s.glove.vis;
    if (s.glove.vis) { rig.glove.position.fromArray(s.glove.p); rig.glove.quaternion.fromArray(s.glove.q); }
  }
  if (rig.armL && rig.armL.hand && s.hL != null) rig.armL.hand.visible = !!s.hL;
  if (rig.bat && s.bat) {
    rig.bat.visible = !!s.bat.vis;
    if (s.bat.vis) { rig.bat.position.fromArray(s.bat.p); rig.bat.quaternion.fromArray(s.bat.q); }
  }
}
// syncEngine 끝 — 기록된 스냅샷 프레임을 실제 리그·공에 덮어 그린다
function replayApplyFrame() {
  const fr = REPLAY.frame;
  if (!fr || !S.replay || !RIGS) return;
  const A = fr.a, B = fr.b, f = fr.f;
  for (let i = 0; i < RIGS.fielders.length && i < A.f.length; i++) applySnapPose(RIGS.fielders[i], replayLerpRig(A.f[i], B.f[i], f));
  for (let i = 0; i < RIGS.runners.length && i < A.run.length; i++) applySnapPose(RIGS.runners[i], replayLerpRig(A.run[i], B.run[i], f));
  applySnapPose(RIGS.batter, replayLerpRig(A.bat, B.bat, f));
  applySnapPose(RIGS.pitcher, replayLerpRig(A.pit, B.pit, f));
  applySnapPose(RIGS.catcher, replayLerpRig(A.cat, B.cat, f));
  applySnapPose(RIGS.ump, replayLerpRig(A.ump, B.ump, f));
}
