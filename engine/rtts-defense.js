/**
 * engine/rtts-defense.js — RTTS 고정 포지션 직접 수비 모드(S.mode === "rtts"): 조이스틱 이동·다이빙·포구·원터치 송구·베이스 커버·포수 도루 저지·수비 카메라 드래그
 *   · 주요 진입점: rttsSetPos · rttsBindInput/rttsKeydown/rttsInputVec · rttsTick · rttsTryField/rttsCatchFx/
 *     rttsOnAirCatch/rttsOnGroundPick/rttsHoldBall · rttsStartThrow/rttsThrowInput/rttsPivotReceive ·
 *     syncRttsWorld · rttsComputeCameraGoal/rttsCamDragTick · syncRttsCatcherActive
 * · 의존성: engine/gameplay-sim.js, engine/fielding-play.js, engine/objects-camera.js, engine/scene-sync.js.
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// RTTS 고정 포지션 직접 수비 모드 (S.mode === "rtts")
//   · 전 9개 포지션(P·C·1B·2B·SS·3B·LF·CF·RF) — 선택 포지션 야수가 '내 선수'
//   · WASD/방향키 + 좌하단 터치 조이스틱(pointerId 분리) 이동
//   · 다이빙(Space) + 원터치 송구 1/2/3/홈(1/2/3/4·H) + 프리버퍼
//   · 착지/이동 가이드 원형 마커(공유 링 1메시) · 3인칭 추적 카메라
//   · 기존 타자/투수 모드 경로는 mode === "rtts" 가드 안에서만 동작
// ═════════════════════════════════════════════════════════════
const RTTS_POS_KEYS = ["SS", "2B", "3B", "1B", "LF", "CF", "RF", "P", "C"];
const RTTS_POS_LABEL = { P: "투수", C: "포수", "1B": "1루수", "2B": "2루수", SS: "유격수", "3B": "3루수", LF: "좌익수", CF: "중견수", RF: "우익수" };
const RTTS_FIELD_IDX = { "1B": 0, "2B": 1, SS: 2, "3B": 3, LF: 4, CF: 5, RF: 6, P: 7, C: -2 };
let RTTS_POS = "SS";
let rttsToastUntil = 0;
let rttsHudPrev = { skip: null, pend: -1, dp: null, cool: null, toast: "", ap: 0 };
let rttsCardOpen = false;
const rttsThrowBtns = {};

// ═════════════════════════════════════════════════════════════
// 24차: 커리어 리그별 수비 난이도 단계화 — 고교(쉬움) → KBO(보통) → MLB(어려움)
//   · 단일 헬퍼 rttsDefenseTuning() 이 포구 반경 · 정밀 송구 시간/존 · 조준 감도를 전부 결정한다(매직넘버 분산 0)
//   · 커리어(S.careerOn && S.career.league)에서만 리그 배율 적용 · '바로 한 판'(!S.careerOn)은 KBO(보통) 기본값
//   · 18차에서 제거한 유령 자동 끌어당김(rttsAssistTarget → null)은 그대로 유지 — 난이도는 오직 포구 반경 + 정밀 송구 여유로만 조절
// ═════════════════════════════════════════════════════════════
const RTTS_DEF_TUNE = {
  //              포구 반경(m)          정밀 송구 — 조준 시간(s) · 존 경계(조준 반경 r: 0~1.15) · 조준 속도 · 시작 반경
  // 36차(사용자 "수비 어렵대 수비 조금 더 쉽게 해주셈"): 전체 한 단계 완화 — 포구 반경 +0.28~0.35m · 다이빙 반경 +0.30~0.40m · 조준 시간 +0.25~0.35초 · 존 +0.06~0.08 · 조준 속도 -0.10~-0.18 · 시작 반경 -0.08~-0.14 (HS → KBO → MLB 단계감 유지)
  // 43차(사용자 "그냥 연타 두번해서 송구 잘 되는 버그있음"): 시작 조준점을 바깥 가장자리(>= GOOD 경계 밖)로 — 조준 없이 바로 발사하면 OK 끝자리/MISS
  // 44차(사용자 "투수가 수비해야 하는거 거의 한 2~3%정도로 줄여줘"): 투수(P) 전용 컴백 반경 pComeR(비다이빙) · pDiveR(다이빙) — 마운드에 선 투수가 잡는 범위를 리그별로 축소(실측 2.0~3.5%)
  hs:  { key: "hs",  label: "고교", tier: "쉬움",   catchR: 1.90, foulCatchR: 1.75, diveAirR: 3.25, diveGroundR: 3.10, aimDur: 2.00, perfect: 0.38, good: 0.76, ok: 1.02, aimSpeed: 0.95, startR0: 0.92, startR1: 1.08, pComeR: 0.20, pDiveR: 2.10 },
  kbo: { key: "kbo", label: "KBO",  tier: "보통",   catchR: 1.55, foulCatchR: 1.42, diveAirR: 2.95, diveGroundR: 2.80, aimDur: 1.55, perfect: 0.32, good: 0.68, ok: 0.95, aimSpeed: 1.12, startR0: 0.95, startR1: 1.12, pComeR: 0.32, pDiveR: 1.90 },
  mlb: { key: "mlb", label: "MLB",  tier: "어려움", catchR: 1.28, foulCatchR: 1.18, diveAirR: 2.70, diveGroundR: 2.55, aimDur: 1.20, perfect: 0.25, good: 0.60, ok: 0.88, aimSpeed: 1.32, startR0: 0.98, startR1: 1.14, pComeR: 0.40, pDiveR: 1.75 }
};
function rttsDefenseLeagueKey() {
  if (S.careerOn && S.career && S.career.league && RTTS_DEF_TUNE[S.career.league]) return S.career.league;
  return "kbo";   // 바로 한 판 = KBO(보통) 기본
}
function rttsDefenseTuning(leagueKey) {
  const k = (leagueKey && RTTS_DEF_TUNE[leagueKey]) ? leagueKey : rttsDefenseLeagueKey();
  return RTTS_DEF_TUNE[k];
}
function rttsDefenseTierText(leagueKey) {
  const T = rttsDefenseTuning(leagueKey);
  return T.label + " · " + T.tier;
}
function syncRttsDefChip() {
  if (typeof document === "undefined" || !document.getElementById) return;
  const el = document.getElementById("rtts-def-chip");
  if (el) el.textContent = "🧤 수비 난이도 " + rttsDefenseTierText();
  if (typeof preciseThrowSyncUI === "function") preciseThrowSyncUI();   // 51차: 정밀 송구 칩 — 커리어 해금 상태(잠김/해금)에 맞춰 표시 갱신(내부 캐시로 변경 시에만 DOM 기록)
}

// ═════════════════════════════════════════════════════════════
// 47차: AI 투수 카운트별 존 비율 — 라이브 AI 타석 볼넷률(BB%) 현실화 (releaseRttsPitch 전용 · 유저 투구 releaseAiPitch 무관 · 유저 수동 타격 무관)
//   · 46차까지 3볼 카운트에도 존에 86%(×제구)를 꽂아, AI 타자가 지켜보면 그대로 스트라이크가 되어
//     KBO BB% 1.8% · MLB BB% 0.4% 로 무너져 있었다(고교 6.5% 는 정상 밴드).
//   · 값은 '제구 배율(_ctlK = 리그 변화구/제구 × KBO 스타 제구)'에 곱하는 배율이고,
//     아래 수치는 라이브 AI 타석 2,000 PA/리그 실측으로 목표 밴드(KBO 6.0~9.5% · MLB 6.5~10.0% · 고교 5.5~9.5%)에 맞춘 경험값이다.
//   · 고교는 46차 그대로(기본 0.58 · 2S 0.50 · 3볼 0.86) — 이미 6.5% 로 밴드 안이라 손대지 않는다.
// ═════════════════════════════════════════════════════════════
const AI_PITCH_ZONE_TUNE = {
  //      기본(0~2볼)  2스트라이크   3볼(승부 회피)
  hs:  { n: 0.58,  s2: 0.50, b3: 0.86 },
  kbo: { n: 0.58,  s2: 0.50, b3: 0.42 },
  mlb: { n: 0.544, s2: 0.47, b3: 0.29 }
};
function aiPitchZoneTune() {
  const k = rttsDefenseLeagueKey();   // 커리어 리그 · '바로 한 판'은 KBO 기본
  return AI_PITCH_ZONE_TUNE[k] || AI_PITCH_ZONE_TUNE.kbo;
}

function isRttsP() { return S.mode === "rtts" && S.rttsPos === "P"; }
function isPitchCtrl() { return S.mode === "pitch" || isRttsP(); }
function pitchDockVisible() {
  // 71차: RTTS 투수도 타석 등장·퇴장(walkup) 중에는 투수 도크를 보여 준다(투구 모드와 같은 화면 · 수비 패드로 바뀌지 않게)
  return S.mode === "pitch" || (isRttsP() && (S.phase === "aim" || S.phase === "gauge" || S.phase === "windup" || S.phase === "pitch" || S.phase === "pre" || S.phase === "walkup"));
}
function rttsMyIdx() { return RTTS_FIELD_IDX[S.rttsPos] != null ? RTTS_FIELD_IDX[S.rttsPos] : 2; }
function rttsIsMyIdx(idx) { return idx === rttsMyIdx(); }
function rttsEntity() { const idx = rttsMyIdx(); return getDefender(idx); }
function rttsPlayerInfo() {
  const pos = S.rttsPos;
  const cname = (S.careerOn && S.career && S.career.pos === pos) ? S.career.name : null;   // 4차: 커리어에서는 내 선수 이름으로
  if (pos === "P") { const p = pitcherOf("home"); return { pos: pos, label: "투수", num: p.num, name: cname || p.name }; }
  if (pos === "C") { const e = TEAMS.home.lineup[8]; return { pos: pos, label: "포수", num: e.num, name: cname || e.name }; }
  const e = lineupEntry(TEAMS.home, FIELDER_POS_NAMES[RTTS_FIELD_IDX[pos]]);
  return { pos: pos, label: RTTS_POS_LABEL[pos], num: e.num, name: cname || e.name };
}
function rttsResetCat() {
  const c = S.rttsCat; if (!c) return;
  c.x = 0; c.z = CATCHER_Z; c.tx = 0; c.tz = CATCHER_Z; c.vx = 0; c.vz = 0; c.yaw = 0; c.drawYaw = 0;
  c.diveT = 0; c.diveDur = 0.66; c.diveYaw = 0; c.diveVx = 0; c.diveVz = 0; c.throwFollowT = 0; c.runPh = 0;
  c.catchYaw = null; c._gloveW = null; c._handW = null; c._diveRecover = 0; c.postGazeT = 0; c._rttsMove = false;
}

// ── 입력: WASD/방향키 + 터치 조이스틱(카메라 기준 화면 방향) ──
function rttsInputVec() {
  let ix = 0, iy = 0;
  const k = S.rttsKeys || {};
  if (k.KeyW || k.ArrowUp) iy += 1;
  if (k.KeyS || k.ArrowDown) iy -= 1;
  if (k.KeyD || k.ArrowRight) ix += 1;
  if (k.KeyA || k.ArrowLeft) ix -= 1;
  ix += (S.rttsJoy && S.rttsJoy.x) || 0;
  iy -= (S.rttsJoy && S.rttsJoy.y) || 0;
  let m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; m = 1; }
  // 3차: 작은 데드존(0.08) + 부드러운 2차 곡선(t^1.35) — 미세 위치 조정은 섬세하게, 꾹 밀면 전력 질주
  const RTT_DEAD = 0.08;
  if (m <= RTT_DEAD) return { x: 0, z: 0, mag: 0 };
  const magCurve = Math.pow(Math.min(1, (m - RTT_DEAD) / (1 - RTT_DEAD)), 1.35);
  let fx = cam.tx - cam.px, fz = cam.tz - cam.pz;
  let fl = Math.hypot(fx, fz);
  if (fl < 0.01) { const e = rttsEntity(); fx = -e.x; fz = -e.z; fl = Math.hypot(fx, fz) || 1; }
  const fwdX = fx / fl, fwdZ = fz / fl, rightX = fwdZ, rightZ = -fwdX;
  let dx = fwdX * iy + rightX * ix, dz = fwdZ * iy + rightZ * ix;
  const dl = Math.hypot(dx, dz) || 1;
  return { x: dx / dl, z: dz / dl, mag: Math.min(1, magCurve) };
}
function rttsClearKeys() { S.rttsKeys = {}; S.rttsJoy.x = 0; S.rttsJoy.y = 0; if (ui.rttsJoy) ui.rttsJoy.classList.remove("active"); if (ui.rttsJoyKnob) ui.rttsJoyKnob.style.transform = "translate(0px,0px)"; }
function rttsKeydown(e) {
  const c = e.code || "";
  // 31차: RTTS REPLAY 재생 중 Space/Enter 즉시 스킵
  if (S.replay && (c === "Space" || e.key === " " || c === "Enter" || e.key === "Enter")) { if (e.preventDefault) e.preventDefault(); if (typeof replaySkip === "function") replaySkip(); return true; }
  // 30차: PC 정밀 송구 조준 중 — Space/Enter 로 즉시 확정 (숫자키 1~4 는 아래 rttsThrowInput → rttsAimCommit)
  // 43차: 확정 잠금(AIM_COMMIT_LOCK 0.25초)은 rttsAimCommit 내부 가드가 담당 — 연타/더블탭은 무시된다
  if (S.rttsAim && (c === "Space" || e.key === " " || c === "Enter" || c === "NumpadEnter" || e.key === "Enter")) { if (e.preventDefault) e.preventDefault(); rttsAimCommit(); return true; }
  if (c === "Space" || e.key === " ") { rttsDive(); return true; }
  if (c === "Digit1" || e.key === "1") { rttsThrowInput(1); return true; }
  if (c === "Digit2" || e.key === "2") { rttsThrowInput(2); return true; }
  if (c === "Digit3" || e.key === "3") { rttsThrowInput(3); return true; }
  if (c === "Digit4" || c === "KeyH" || e.key === "4" || e.key === "h" || e.key === "H") { rttsThrowInput(4); return true; }
  if (c === "ArrowUp" || c === "ArrowDown" || c === "ArrowLeft" || c === "ArrowRight") { if (e.preventDefault) e.preventDefault(); if (!e.repeat) S.rttsKeys[c] = true; return true; }
  if (c === "KeyW" || c === "KeyA" || c === "KeyS" || c === "KeyD") { if (!e.repeat) S.rttsKeys[c] = true; return true; }
  return false;
}
function rttsBindInput() {
  // 20차: 정밀 송구 인게임 소형 토글
  const ptTog = (typeof document !== "undefined" && document.getElementById) ? document.getElementById("rtts-precise-toggle") : null;
  if (ptTog && ptTog.addEventListener) ptTog.addEventListener("click", (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const _pst = rttsPreciseState();
    if (_pst.locked) { rttsShowToast(_pst.why, "gold"); preciseThrowSyncUI(); return; }   // 51차: 잠김(고교·KBO·MLB 미해금) — 토글 무시 + 안내 토스트만
    preciseThrowSet(!S.preciseThrow); rttsShowToast(S.preciseThrow ? "정밀 송구 ON" : "정밀 송구 OFF", "gold");
  });
  if (typeof canvas !== "undefined" && canvas && canvas.addEventListener) canvas.addEventListener("pointermove", (e) => { if (S.rttsAim) rttsAimPointer(e); });
  // 포지션 칩
  if (typeof document !== "undefined" && document.querySelectorAll) {
    document.querySelectorAll(".pos-chip").forEach((b) => {
      if (b && b.addEventListener) b.addEventListener("pointerdown", (e) => { if (e && e.preventDefault) e.preventDefault(); if (e && e.stopPropagation) e.stopPropagation(); rttsSetPos(b.dataset && b.dataset.pos); });
    });
    document.querySelectorAll(".rtts-throw").forEach((b) => {
      const base = Number(b.dataset && b.dataset.base) || 1;
      rttsThrowBtns[base] = b;
      if (b && b.addEventListener) b.addEventListener("pointerdown", (e) => {
        if (e && e.preventDefault) e.preventDefault(); if (e && e.stopPropagation) e.stopPropagation();
        rttsBtnPressFx(b); rttsThrowInput(base);
      });
    });
  }
  if (ui.rttsStat && ui.rttsStat.addEventListener) ui.rttsStat.addEventListener("click", (e) => { if (e && e.stopPropagation) e.stopPropagation(); if (S.mode !== "rtts") return; rttsShowCard(!rttsCardOpen); });
  if (ui.rttsCardClose && ui.rttsCardClose.addEventListener) ui.rttsCardClose.addEventListener("click", (e) => { if (e && e.stopPropagation) e.stopPropagation(); rttsShowCard(false); });
  if (ui.rttsCard && ui.rttsCard.addEventListener) ui.rttsCard.addEventListener("pointerdown", (e) => { if (e && e.stopPropagation) e.stopPropagation(); });
  if (ui.rttsDive && ui.rttsDive.addEventListener) ui.rttsDive.addEventListener("pointerdown", (e) => { if (e && e.preventDefault) e.preventDefault(); rttsBtnPressFx(ui.rttsDive); rttsDive(); });
  if (ui.rttsSkip && ui.rttsSkip.addEventListener) ui.rttsSkip.addEventListener("pointerdown", (e) => { if (e && e.preventDefault) e.preventDefault(); if (e && e.stopPropagation) e.stopPropagation(); rttsSkip(); });
  // 가상 터치 조이스틱 — pointerId 분리로 다른 손가락의 송구/다이빙과 동시 입력 가능
  const joy = ui.rttsJoy, knob = ui.rttsJoyKnob;
  if (joy && joy.addEventListener) {
    let pid = null;
    const setFrom = (e) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const r = (rect.width || 120) * 0.34;
      const len = Math.hypot(dx, dy);
      if (len > r) { dx = dx / len * r; dy = dy / len * r; }
      S.rttsJoy.x = dx / r; S.rttsJoy.y = dy / r;
      if (knob) knob.style.transform = "translate(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px)";
    };
    const reset = (e) => {
      if (e && e.pointerId != null && pid !== null && pid !== e.pointerId) return;
      pid = null; S.rttsJoy.x = 0; S.rttsJoy.y = 0; joy.classList.remove("active");
      if (knob) knob.style.transform = "translate(0px,0px)";
    };
    joy.addEventListener("pointerdown", (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (e && e.stopPropagation) e.stopPropagation();
      if (pid !== null) return;
      pid = e.pointerId;
      try { joy.setPointerCapture(e.pointerId); } catch (err) {}
      joy.classList.add("active");
      setFrom(e);
    });
    joy.addEventListener("pointermove", (e) => {
      if (pid === null || (e && e.pointerId !== pid)) return;
      if (e && e.preventDefault) e.preventDefault();
      setFrom(e);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => joy.addEventListener(ev, reset));
  }
  window.addEventListener("keyup", (e) => {
    if (S.mode !== "rtts" || !e) return;
    const c = e.code || e.key;
    if (S.rttsKeys[c]) delete S.rttsKeys[c];
  });
  window.addEventListener("blur", () => { rttsClearKeys(); });
}

// ── AI 타구 분포: 수비 모드에서만 내 구역으로 오는 타구를 ~46%로 편향 ──
function rttsBiasHit(exit, launch, spray, q, barrel) {
  // 43차: 투수(P) 모드 — 타구를 투수 정면으로 강제로 몰던 46% 편향(약한 땅볼·강습 정면타)을 제거한다
  //   사용자 "투수가 수비 참여 잘 안나어게 해줘" · "이상한 공 하지 말고": P 모드는 일반 타구 분포를 그대로 쓴다
  if (S.mode === "rtts" && S.rttsPos === "P") return { exit: exit, launch: launch, spray: spray };
  if (S.mode === "rtts" && S.rttsPos !== "P") {
    const ch = S.rttsChance;
    if (!ch || ch.kind === "steal") { S.rttsChanceUsed = null; return { exit: exit, launch: launch, spray: spray }; }
    S.rttsChanceUsed = ch; S.rttsChance = null;
    const c = rttsChanceBall(ch);
    if (c) return c;
    S.rttsChanceUsed = null;
    // 폴백: 찬스를 못 만들면 기존 편향 확률로
  }
  const prob = barrel ? 0.22 : 0.46;
  if (Math.random() >= prob) return { exit: exit, launch: launch, spray: spray };
  const pos = S.rttsPos;
  const j = () => (Math.random() * 2 - 1);
  let sp, ex, la;
  if (pos === "C") {
    if (Math.random() < 0.62) { sp = j() * 26; la = 52 + Math.random() * 14; ex = 10 + Math.random() * 11; }
    else { sp = j() * 28; la = -12 + Math.random() * 12; ex = 8 + Math.random() * 9; }
  } else if (pos === "SS" || pos === "2B" || pos === "3B" || pos === "1B") {
    const baseAng = pos === "SS" ? -13.7 : pos === "2B" ? 13.7 : pos === "3B" ? -37.3 : 37.3;
    const jit = pos === "SS" || pos === "2B" ? 10 : 8.5;
    // 58차(사용자 "유격수 같은 위치에서 플라잉 아웃 나오는 빈도 더 줄여 겁나 재미없네"):
    //   내야 폴백의 뜬공을 28%(45차: 깊은 텍사스 6% + 쉬운 뜬공 22%) → 총 6%(깊은 텍사스 2%[hi≥0.98] + 쉬운 뜬공 4%[0.94≤hi<0.98])로 대폭 축소.
    //   나머지 94%는 땅볼·강습·낮은 라이너 — 땅볼 56%(hi<0.56, launch -6~8° · exit 23~35, 1B·3B 는 28% 낮은 라인드라이브 launch 3~12°) ·
    //   강한 땅볼(하드 원바운드) 24%(0.56≤hi<0.80, launch -16~-6° · exit 40~54) · 낮은 라이너 14%(0.80≤hi<0.94, launch 2~12° · exit 30~42).
    //   launch ≥ 15° 비율 = 텍사스 2% + 쉬운 뜬공 4%×80% = 5.2%.
    const hi = Math.random();
    if (hi >= 0.98) {
      // 45차: 아슬아슬한 내야 플라이 — 내야수 머리 위·뒤쪽 깊은 텍사스/외야 경계 또는 양옆 갭·라인 경계.
      //   전력질주·다이빙으로 쫓아가야 잡히는 코스로만 뽑는다.
      //   · 깊은 텍사스: exit 36.4~38.0(쉬운 뜬공 최대 36·1B/3B 라인드라이브 최대 37 과 겹치지 않는 깊이) · launch 19~30° · 정면 머리 위·뒤
      //   · 갭/라인 경계: spray 옵셋 ±10.5~15° (1B·3B 는 안쪽 갭으로만 — 바깥은 파울 라인 ±45° 클램프에 걸린다) · exit 30~36 · launch 15~28°
      if (Math.random() < 0.5) {
        ex = 36.4 + Math.random() * 1.6;
        la = 19 + Math.random() * 11;
        sp = baseAng + j() * Math.min(4, jit);
      } else {
        const side = pos === "1B" ? -1 : pos === "3B" ? 1 : (Math.random() < 0.5 ? -1 : 1);
        sp = baseAng + side * (10.5 + Math.random() * 4.5);
        ex = 30 + Math.random() * 6;
        la = 15 + Math.random() * 13;
      }
    } else if (hi >= 0.94) {
      // 58차: 쉬운 뜬공 22% → 4% (0.94≤hi<0.98) — 28차 쉬운 뜬공 분포 그대로, 비중만 대폭 축소
      sp = baseAng + j() * jit;
      la = 12 + Math.random() * 15; ex = 27 + Math.random() * 9;
    } else if (hi >= 0.80) {
      // 58차: 낮은 라이너 14% (0.80≤hi<0.94) — launch 2~12° 로 낮게 날아오는 직선타(공중 뜬공 아님)
      sp = baseAng + j() * jit;
      la = 2 + Math.random() * 10; ex = 30 + Math.random() * 12;
    } else if (hi >= 0.56) {
      // 58차: 강한 땅볼(하드 원바운드) 24% (0.56≤hi<0.80) — 8차 후속 하드 찹퍼처럼 바닥을 강하게 때리는 음의 발사각
      sp = baseAng + j() * jit;
      la = -16 + Math.random() * 10; ex = 40 + Math.random() * 14;
    } else {
      // 58차: 땅볼 56% (hi<0.56) — 1B·3B 는 28% 낮은 라인드라이브(launch 3~12°, 뜬공이 되지 않게 15° 미만)
      sp = baseAng + j() * jit;
      la = -6 + Math.random() * 14; ex = 23 + Math.random() * 12;
      if (pos === "1B" || pos === "3B") { if (Math.random() < 0.28) { la = 3 + Math.random() * 9; ex = 29 + Math.random() * 8; } }
    }
  } else {
    const baseAng = pos === "LF" ? -26.6 : pos === "CF" ? 0 : 26.6;
    const jit = pos === "CF" ? 14 : 9;
    sp = baseAng + j() * jit;
    if (Math.random() < 0.18) { la = 14 + Math.random() * 5; ex = 43 + Math.random() * 3; }
    else { la = 25 + Math.random() * 9; ex = 47 + Math.random() * 5; }
  }
  sp = clamp(sp, -43, 43);
  return { exit: ex, launch: clamp(la, -18, 62), spray: sp };
}

// ── 수비 모드 AI 투수(홈팀) — AI 타자(S.aiPlan)와 맞붙는다 ──
function releaseRttsPitch() {
  if (S.mode !== "rtts" || isRttsP()) return;
  const p = pitcherOf("home");
  const key = chooseAiPitchKey(p);
  const def = PITCH_BOOK[key];
  const stam01 = clamp(S.staminaByTeam.home / 100, 0, 1);
  const stamMul = 0.90 + 0.10 * stam01;
  const _hasPk = !!(p.pk && p.pk[key] != null);
  const kmh = Math.round(pitchBaseKmh(p, key, def) * leaguePitchMul() * stamMul + (_hasPk ? 0 : careerStarPitchKmh(p)) + (Math.random() * 4 - 2));   // 15차: KBO 구종별 실제 구속(pk)
  const mps = kmh / 3.6;
  const _lb = leagueBrkMul();
  const _lm = (typeof leagueMovMul === "function") ? leagueMovMul() : _lb;   // 40차: 리그 투수 변화구 무브먼트 스텟(고교 0.50 · KBO/MLB/바로 한 판 기존 그대로)
  const _ps = (typeof careerStarPitchScalars === "function") ? careerStarPitchScalars(p) : null;
  const _ctlK = _lb * (_ps ? _ps.ctl : 1);
  const _pzt = aiPitchZoneTune();   // 47차: 리그별 카운트 존 비율(3볼 카운트에서 승부를 피한다)
  let inZoneProb = _pzt.n * _ctlK;
  if (S.balls === 3) inZoneProb = _pzt.b3 * _ctlK; else if (S.strikes === 2) inZoneProb = _pzt.s2 * _ctlK;
  inZoneProb = clamp(inZoneProb, 0.18, 0.96);
  const throwStrike = Math.random() < inZoneProb;
  let tx, ty;
  const zW = ZONE.xR - ZONE.xL, zH = ZONE.yT - ZONE.yB;
  if (throwStrike) {
    tx = ZONE.xL + 0.05 + Math.random() * (zW - 0.10);
    ty = ZONE.yB + 0.05 + Math.random() * (zH - 0.10);
    if (Math.random() < 0.62) {
      const side = Math.random() < 0.5 ? -1 : 1;
      tx = clamp(ZONE.xL + zW * 0.5 + side * (zW * 0.28 + Math.random() * zW * 0.2), ZONE.xL + 0.03, ZONE.xR - 0.03);
    }
    if (Math.random() < 0.58) ty = Math.random() < 0.5 ? (ZONE.yB + 0.06 + Math.random() * 0.16) : (ZONE.yT - 0.06 - Math.random() * 0.16);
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
  b.backSpin = 0; b.sideSpin = 0; b.qSpin = false;
  computePitchVelocities(b, tx, ty, def.ax * brk, def.ay * brk, mps);
  S.phase = "pitch";
  const gr0 = Math.random();
  const rgrade = gr0 < 0.08 ? "perfect" : (gr0 < 0.40 ? "great" : (gr0 < 0.90 ? "good" : "miss"));
  S.pitchInfo = { key: key, def: def, kmh: kmh, mps: mps, px: tx, py: ty, ax: b.ax, ay: b.ay, by: "ai", grade: rgrade, crossed: false };
  S.pitchFollow = 0;
  mittBegin(b, S.pitchInfo, -0.04, 0.84);
  S.pitchCount.home++;
  S.staminaByTeam.home = Math.max(ARM_STAM_FLOOR, S.staminaByTeam.home - (hlOn() ? HL_STAM_PER_PITCH : REG_STAM.pitchAi));   // 9이닝 정규 경기(RTTS 바로 한 판): 1구당 1.3% · 하이라이트(스킵 포함): 1구당 0.93% 동일 공식 · 54차 하한 8%
  S.aiExecuted = false; S.swingAim = null; S.userSwung = false;
  S.aiPlan = decideAiBatter(S.pitchInfo);
  if (S.mode === "rtts") rttsChanceOverridePlan();
  if (ui.pitchBadge) ui.pitchBadge.innerHTML = `<b style="color:${def.col}">${def.name}</b> ${kmh}km/h`;
  playSound("whoosh");
  updateHUD();
}

// ── 수비 위치/스텝/포지션 변경 ──
function rttsSetPos(pos) {
  if (RTTS_POS_KEYS.indexOf(pos) < 0) return;
  if (S.careerOn && S.career) return;   // 4차: 커리어 진행 중에는 내 포지션 고정
  if (S.rttsPos === pos) { syncRttsPosUI(); return; }
  const prev = S.rttsPos;
  if (S.mode === "rtts" && S.rttsSteal) rttsStealAbort();
  S.rttsChance = null; S.rttsChanceUsed = null;
  if (S.play) { S.play.rttsPivot = null; S.play.rttsAssist = null; }
  rttsShowCard(false);
  S.rttsPos = pos; RTTS_POS = pos;
  S.rttsPending = 0; rttsClearKeys();
  if (S.mode === "rtts") {
    if (S.phase === "aim" && pos !== "P") { S.phase = "pre"; S.preTimer = 0.8; }
    else if (S.phase === "pre" && pos === "P") { S.phase = "aim"; }
    if (prev !== "P" && prev !== "C") { const pf = S.fielders[RTTS_FIELD_IDX[prev]]; if (pf) { pf._rttsMove = false; pf._chase = false; } }
    if (prev === "C") { const c = S.rttsCat; c.diveT = 0; c.throwFollowT = 0; }
    if (pos === "C") rttsResetCat();
    camSnapNext = true;
  }
  playSound("ui");
  syncRttsPosUI();
  updateHUD();
}
function syncRttsPosUI() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  document.querySelectorAll(".pos-chip").forEach((b) => { if (b && b.classList) b.classList.toggle("active", !!(b.dataset && b.dataset.pos === S.rttsPos)); });
}

// ── 피드백 / HUD ──
function rttsStat(name) {
  if (S.rttsStats) S.rttsStats[name] = (S.rttsStats[name] || 0) + 1;
  // 20차: 수비 실시간 스텟 XP — 처리/포수/병삼/호수비/보삼/도루저지
  if (typeof careerXpEvent === "function") {
    if (name === "po") careerXpEvent("catch_out");
    else if (name === "dp") careerXpEvent("dp_play");
    else if (name === "great") careerXpEvent("dive_great");
    else if (name === "ofAssist") careerXpEvent("of_assist");
    else if (name === "stealsCaught") careerXpEvent("steal_caught");
  }
  if (rttsCardOpen) rttsUpdateCard(); markHUD();
}
// ── RTTS 오늘의 수비 성적 카드 (처리 PO/A · E · DP · 호수비 · 도루 저지 · 보살 · FPCT) ──
function rttsFpct(st) { const po = (st && st.po) || 0, a = (st && st.a) || 0, e = (st && st.errors) || 0; const d = po + a + e; return d > 0 ? (po + a) / d : 1; }
function rttsSummaryText() {
  const st = S.rttsStats || {};
  return `처리(PO/A) ${st.po || 0}/${st.a || 0} · 실책(E) ${st.errors || 0} · 병살(DP) ${st.dp || 0} · 호수비 ${st.great || 0} · 도루 저지 ${st.stealsCaught || 0} · 보살 ${st.ofAssist || 0} · 수비율(FPCT) ${rttsFpct(st).toFixed(3)}`;
}
function rttsUpdateCard() {
  if (S.mode !== "rtts") return;
  const info = rttsPlayerInfo();
  const st = S.rttsStats || {};
  if (ui.rttsCardPos) ui.rttsCardPos.textContent = info.pos + " #" + info.num;
  if (ui.rcPoa) ui.rcPoa.textContent = `${st.po || 0} / ${st.a || 0}`;
  if (ui.rcErr) ui.rcErr.textContent = String(st.errors || 0);
  if (ui.rcDp) ui.rcDp.textContent = String(st.dp || 0);
  if (ui.rcGreat) ui.rcGreat.textContent = String(st.great || 0);
  if (ui.rcSteal) ui.rcSteal.textContent = String(st.stealsCaught || 0);
  if (ui.rcAssist) ui.rcAssist.textContent = String(st.ofAssist || 0);
  if (ui.rcFpct) ui.rcFpct.textContent = rttsFpct(st).toFixed(3);
}
function rttsShowCard(on) {
  rttsCardOpen = !!on;
  if (ui.rttsCard && ui.rttsCard.classList) ui.rttsCard.classList.toggle("show", rttsCardOpen);
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.toggle("rtts-card-open", rttsCardOpen);
  if (rttsCardOpen) rttsUpdateCard();
}
function rttsShowToast(text, tone) {
  if (!ui.rttsToast) return;
  // 66차: 말풍선 단일 슬롯 — 토스트가 뜨면 배너·콜아웃을 즉시 내려 동시에 2개가 겹쳐 뜨지 않는다
  try {
    if (ui.callout) ui.callout.classList.remove("show");
    if (ui.banner) ui.banner.classList.remove("show");
  } catch (e) {}
  ui.rttsToast.textContent = text || "";
  ui.rttsToast.className = "rtts-toast show" + (tone ? " tone-" + tone : "");
  rttsToastUntil = S.t + 1.25;
  rttsHudPrev.toast = text || "";
}
function updateRttsHUD() {
  const on = S.mode === "rtts";
  if (ui.rttsBar) ui.rttsBar.classList.toggle("hidden", !on);
  if (ui.rttsPad) ui.rttsPad.classList.toggle("hidden", !on || (isRttsP() && pitchDockVisible()));
  if (ui.rttsSkip) { if (!on) ui.rttsSkip.classList.add("hidden"); }
  if (!on) { if (ui.rttsToast) { ui.rttsToast.classList.remove("show"); rttsToastUntil = 0; } return; }
  syncRttsDefChip();   // 24차: 인게임 수비 난이도 칩(고교 · 쉬움 / KBO · 보통 / MLB · 어려움)
  const info = rttsPlayerInfo();
  const st = S.rttsStats || { chances: 0, errors: 0, dp: 0 };
  if (ui.rttsStat) {
    if (S.careerOn && S.career && S.career.pos === "P") ui.rttsStat.innerHTML = `<span><b>${info.pos} #${info.num} ${info.name}</b></span><span>탈삼진 <span class="rs-num">${(S.st && S.st.kPitch) || 0}</span> · 실점 <span class="rs-num">${S.runs.away || 0}</span></span>`;
    else ui.rttsStat.innerHTML = `<span><b>${info.pos} #${info.num} ${info.name}</b></span><span><span class="rs-num">${st.chances}</span> 처리 · <span class="rs-num">${st.errors}</span> 실책 · <span class="rs-num">${st.dp}</span> 병살</span>`;
  }
  if (rttsCardOpen) rttsUpdateCard();
  syncRttsPosUI();
  if (!isPitchCtrl() && ui.pitchBadge) {
    if (S.phase === "pitch" && S.pitchInfo && S.pitchInfo.def) ui.pitchBadge.innerHTML = `<b style="color:${S.pitchInfo.def.col}">${S.pitchInfo.def.name}</b> ${S.pitchInfo.kmh}km/h`;
    else if (S.phase === "windup" && S.pitchInfo && S.pitchInfo.def) ui.pitchBadge.innerHTML = `<b style="color:${S.pitchInfo.def.col}">${S.pitchInfo.def.name}</b>`;
    else if (S.phase === "play") ui.pitchBadge.textContent = "수비 중";
    else ui.pitchBadge.textContent = `${info.pos} · #${info.num} ${info.name}`;
    ui.pitchBadge.style.color = "";
  }
}
function rttsDpPossible() {
  const pl = S.play;
  return S.mode === "rtts" && S.phase === "play" && pl && pl.kind === "hit" && !pl.ended && !pl.rttsPivot && S.outs < 2 && !!(S.bases && S.bases[0]) && (pl.stage === "air" || pl.stage === "ground" || pl.stage === "hold" || pl.stage === "caught");
}
function rttsUpdateDynamicHUD() {
  if (S.mode !== "rtts") return;
  if (ui.rttsToast && rttsToastUntil && S.t > rttsToastUntil) { ui.rttsToast.classList.remove("show"); rttsToastUntil = 0; }
  const pl = S.play;
  const skipOn = S.phase === "play" && pl && pl.kind === "hit" && !pl.ended && pl.stage !== "after";
  if (ui.rttsSkip && rttsHudPrev.skip !== skipOn) { ui.rttsSkip.classList.toggle("hidden", !skipOn); rttsHudPrev.skip = skipOn; }
  const pend = (S.rttsPending && S.t <= S.rttsPendingUntil) ? S.rttsPending : 0;
  if (pend !== S.rttsPending) { S.rttsPending = 0; }
  if (rttsHudPrev.pend !== pend) {
    for (const k in rttsThrowBtns) { const b = rttsThrowBtns[k]; if (b && b.classList) b.classList.toggle("pending", Number(k) === pend); }
    rttsHudPrev.pend = pend;
  }
  const dp = rttsDpPossible();
  if (rttsHudPrev.dp !== dp) { const b2 = rttsThrowBtns[2]; if (b2 && b2.classList) b2.classList.toggle("dp-hint", dp && pend !== 2); rttsHudPrev.dp = dp; }
  const cool = S.t < (S.rttsDiveCd || 0);
  if (rttsHudPrev.cool !== cool) { if (ui.rttsDive) ui.rttsDive.classList.toggle("cool", cool); rttsHudPrev.cool = cool; }
  const stl = S.rttsSteal;
  const pulse = (stl && (stl.phase === "run" || stl.phase === "ready")) ? stl.base : 0;
  if (rttsHudPrev.stealPulse !== pulse) {
    for (const k in rttsThrowBtns) { const b = rttsThrowBtns[k]; if (b && b.classList) b.classList.toggle("steal-pulse", Number(k) === pulse); }
    rttsHudPrev.stealPulse = pulse;
  }
  // 3차: 병살 피벗은 '1루', 외야 보살 찬스는 포구 직후 '홈/3루' 버튼을 펄스로 강조
  let ap = 0;
  if (S.mode === "rtts" && S.phase === "play" && pl && pl.kind === "hit" && !pl.ended) {
    if (pl.rttsPivot && !pl.rttsPivot.done && !(pl.rttsPivot.received && (pl.stage === "windup" || pl.stage === "throw"))) ap = 1;
    else if (pl.rttsAssist && pl.rttsTagDest && pl.stage === "caught" && pl.holder === rttsMyIdx()) ap = pl.rttsTagDest;
  }
  if (rttsHudPrev.ap !== ap) {
    for (const k in rttsThrowBtns) { const b = rttsThrowBtns[k]; if (b && b.classList) b.classList.toggle("assist-pulse", Number(k) === ap); }
    rttsHudPrev.ap = ap;
  }
}
function rttsTick(dt) {
  if (S.mode !== "rtts") return;
  rttsCamDragTick(dt);   // 13차: 드래그 유지 시간·자동 복귀 감쇠
  if (S.rttsCat && S.rttsCat.throwFollowT > 0) S.rttsCat.throwFollowT = Math.max(0, S.rttsCat.throwFollowT - dt);
  // 포수 찬스: 공이 투수 손을 떠난 순간(투구 중 실시간) 주자가 도루 스타트
  if (S.rttsPos === "C" && S.phase === "pitch" && S.rttsChance && S.rttsChance.kind === "steal" && !S.rttsSteal && S.ball.visible) rttsStealBegin();
  rttsDiveRecoverTick(dt);
  if (S.rttsSteal) rttsStealTick(dt);
  rttsUpdateDynamicHUD();
}

// ── 수동 이동(AI 타깃 대체) ──
// 18차(사용자 "관성 아직 보여" · "가까이 가면 공 사라져"): 유령 자동 끌어당김 완전 제거 — 조이스틱/키보드에서 손을 떼면
//   선수는 그 자리에 즉시 멈춘다(0.000m drift). 낙구 링으로 자동으로 끌어당기던 반경 3.4m(공중)·4.4m(땅볼) 어시스트는 0m 완전 OFF.
//   (병설 피벗 2루 베이스 이동 보조 rttsPivotAssist 는 별도로 유지 — 일반 뜽공·땅볼 추격에는 전혀 쓰이지 않는다)
function rttsAssistTarget(ent) {
  return null;
  /* legacy auto-pull (18차 제거):
  const play = S.play;
  if (!play || play.kind !== "hit" || play.ended || play.foul || play.foulContact || play.hr) return null;
  if (play.stage !== "air" && play.stage !== "ground") return null;
  const myIdx = rttsMyIdx();
  const pnt = rttsPredictPoint(); if (!pnt) return null;
  const d = Math.hypot(pnt.x - ent.x, pnt.z - ent.z);
  const isMine = play.chaserIdx === myIdx;
  const maxR = play.stage === "air" ? 3.4 : 4.4;
  if (!isMine && d > 2.4) return null;
  if (d > maxR || d < 0.25) return null;
  const minMag = play.stage === "air" ? (d < 0.9 ? clamp(0.12 + (d - 0.25) * 0.55, 0.12, 0.45) : 0.45) : 0.45;
  return { x: (pnt.x - ent.x) / d, z: (pnt.z - ent.z) / d, mag: clamp(d / 1.5, minMag, 0.95) };
  */
}
// 3차: 병살 피벗 — 피더가 2루로 송구하는 동안 2루 베이스로 이동하는 어시스트(입력이 없을 때만)
function rttsPivotAssist(f) {
  const play = S.play; const pv = play && play.rttsPivot;
  if (!pv || pv.received || pv.done) return null;
  if (play.holder === rttsMyIdx()) return null;
  if (!(play.stage === "air" || play.stage === "ground" || play.stage === "windup" || play.stage === "throw")) return null;
  const bp = BASE_POS[2];
  const dx = bp.x - f.x, dz = bp.z - f.z, d = Math.hypot(dx, dz);
  if (d <= 0.3) return null;
  return { x: dx / d, z: dz / d, mag: clamp(d / 1.6, 0.5, 1) };
}
function rttsAimFielder(f) {
  f._coverSprint = false; f._cutoffRun = false; f._foulWatch = false; f._chase = false; f._foulChase = false; f._rttsMove = false;
  const play = S.play;
  // 3차: 병살 피벗 — 피더가 공을 잡아 2루로 던지는 동안에도 2루 커버로 계속 이동할 수 있다
  const pvMove = !!(S.mode === "rtts" && S.phase === "play" && play && play.rttsPivot && !play.rttsPivot.received && !play.rttsPivot.done && play.holder !== rttsMyIdx() && (play.stage === "windup" || play.stage === "throw"));
  // 11차: 공을 잡은 뒤(hold·포구 직후 caught)에도 조이스틱·WASD 로 자유롭게 달릴 수 있다 —
  //   직접 1·2·3루/홈을 밟아 포스 아웃·베이스 커버하거나 송구 각도를 만든 뒤 원터치 송구. (다이빙 기상 중·송구 중 잠금은 아래에서 그대로 유지)
  const meHold = !!(S.mode === "rtts" && S.phase === "play" && play && play.kind === "hit" && !play.ended && !play.foul && !play.foulContact
    && ((play.stage === "hold" && play.holder === rttsMyIdx()) || (play.stage === "caught" && play.caughtBy === rttsMyIdx())));
  if (S.phase === "play" && play && (play.stage === "windup" || play.stage === "throw" || play.stage === "after" || play.stage === "hold" || play.stage === "caught" || play.stage === "hr") && !pvMove && !meHold) {
    // 14차: 이동 잠금 구간(송구·타구 처리 후 등)에서는 잔여 속도를 즉시 0으로 — 다리 위치만 바뀌는 미끄러짐 제거
    f.tx = f.x; f.tz = f.z; f.vx = 0; f.vz = 0; return;
  }
  if (f.diveT > 0) return;
  // 39차: 정밀 송구 조준 중에는 내 야수 위치 완전 잠금 — 조이스틱/WASD/화살표 입력은 조준점(am.ax·am.ay)만 움직인다
  //   (기상 애니메이션은 아래 _rttsGetUp 분기·moveFielders 가 그대로 유지, 위치 이동만 0.00m)
  if (S.rttsAim) { f.tx = f.x; f.tz = f.z; f.vx = 0; f.vz = 0; f._rttsMove = false; return; }
  if ((f._rttsGetUp || 0) > 0) { f.tx = f.x; f.tz = f.z; f._rttsMove = false; f.vx = 0; f.vz = 0; return; }   // 기상 중: 제자리에서 일어선다(이동 입력 무시)
  let u = rttsInputVec();
  if (u.mag <= 0.05 && S.phase === "play") { const a = rttsPivotAssist(f) || rttsAssistTarget(f); if (a) u = a; }
  if (u.mag > 0.05) {
    let tx = f.x + u.x * 2.2 * u.mag, tz = f.z + u.z * 2.2 * u.mag;
    if (S.phase !== "play") {
      // 투구 전에는 제 포지션 주변(반경 5.5m)만 소폭 이동
      const ox = tx - f.hx, oz = tz - f.hz; const od = Math.hypot(ox, oz);
      if (od > 5.5) { tx = f.hx + ox / od * 5.5; tz = f.hz + oz / od * 5.5; }
    }
    f.tx = tx; f.tz = tz; f._rttsMove = true;
  } else {
    // 14차: 스틱 해제·낙구 링 도착(어시스트 종료) 시 즉시 정지 스냅 — 감속 미끄러짐(관성) 0
    f.tx = f.x; f.tz = f.z; f.vx = 0; f.vz = 0;
  }
}
function rttsAimPitcher(pt) {
  const play = S.play;
  if (S.phase !== "play" || !play) { pt.tx = 0; pt.tz = MOUND_Z; return; }
  // 11차: 투수도 공을 잡은 뒤(hold·caught)에는 달릴 수 있다
  const meHoldP = !!(S.mode === "rtts" && rttsMyIdx() === 7 && play.kind === "hit" && !play.ended && !play.foul && !play.foulContact
    && ((play.stage === "hold" && play.holder === 7) || (play.stage === "caught" && play.caughtBy === 7)));
  if ((play.stage === "windup" || play.stage === "throw" || play.stage === "after" || play.stage === "hold" || play.stage === "caught" || play.stage === "hr") && !meHoldP) { pt.tx = pt.x; pt.tz = pt.z; pt.vx = 0; pt.vz = 0; return; }
  if (pt.diveT > 0) return;
  if (S.rttsAim) { pt.tx = pt.x; pt.tz = pt.z; pt._rttsMove = false; pt.vx = 0; pt.vz = 0; return; }   // 39차: 정밀 송구 조준 중 이동 잠금
  let u = rttsInputVec();
  if (u.mag <= 0.05) { const a = rttsAssistTarget(pt); if (a) u = a; }
  if (u.mag > 0.05) { pt.tx = pt.x + u.x * 2.0 * u.mag; pt.tz = pt.z + u.z * 2.0 * u.mag; pt._rttsMove = true; }
  else { pt.tx = pt.x; pt.tz = pt.z; pt._rttsMove = false; pt.vx = 0; pt.vz = 0; }   // 14차: 스틱 해제·어시스트 종료 즉시 정지 스냅
}
function rttsIdleAim() {
  // phase !== "play" 일 때(updateFieldersIdle) — 내 선수만 수동 조작 위치로 덮어쓴다
  if (S.rttsPos === "C" || S.rttsPos === "P") return;
  const i = rttsMyIdx(); const f = S.fielders[i]; if (!f) return;
  rttsAimFielder(f);
}
function rttsStepCatcher(dt) {
  const c = S.rttsCat; if (!c) return;
  const play = S.play;
  const active = S.mode === "rtts" && S.rttsPos === "C" && S.phase === "play" && play && play.kind === "hit" && !play.ended;
  if (!active) {
    if (c.diveT > 0) c.diveT = Math.max(0, c.diveT - dt);
    if (S.mode === "rtts" && S.rttsPos === "C" && S.phase !== "play") { c.x = 0; c.z = CATCHER_Z; c.vx = 0; c.vz = 0; c.yaw = 0; c.drawYaw = 0; c.tx = 0; c.tz = CATCHER_Z; }
    return;
  }
  // 11차: 포수도 공을 잡은 뒤(hold·caught)에는 달릴 수 있다 (기상 중 잠금은 아래 diveT 분기 그대로)
  const meHoldC = !!(S.mode === "rtts" && S.phase === "play" && play.kind === "hit" && !play.ended && !play.foul && !play.foulContact
    && ((play.stage === "hold" && play.holder === -2) || (play.stage === "caught" && play.caughtBy === -2)));
  const lock = ((play.stage === "windup" || play.stage === "throw" || play.stage === "after" || play.stage === "hold" || play.stage === "caught" || play.stage === "hr") && !meHoldC) || !!S.rttsAim;   // 39차: 정밀 송구 조준 중에도 이동 잠금
  if (c.diveT > 0) {
    const prev = 1 - c.diveT / (c.diveDur || 0.66);
    c.diveT = Math.max(0, c.diveT - dt);
    const cur = 1 - c.diveT / (c.diveDur || 0.66);
    if (cur < 0.62) {
      const damp = Math.max(0.15, 1 - prev * 1.4);
      c.x += c.diveVx * damp * dt; c.z += c.diveVz * damp * dt;
      const o = { x: c.x, z: c.z }; clampToStadium(o); c.x = clamp(o.x, -14, 14); c.z = Math.max(-2.4, o.z);
    }
    return;
  }
  if (lock) { c.vx = 0; c.vz = 0; c._rttsMove = false; return; }
  let u = rttsInputVec();
  if (u.mag <= 0.05) { const a = rttsAssistTarget(c); if (a) u = a; }
  if (u.mag <= 0.05) {
    // 14차: 스틱 해제·어시스트 종료 즉시 정지 스냅 — 속도가 남아 미끄러지지 않는다
    c.vx = 0; c.vz = 0; c._rttsMove = false; c.tx = c.x; c.tz = c.z;
    return;
  }
  const spd = 8.4 * u.mag * careerStatMul("spd") * ((typeof careerSkillRunSpdMul === "function") ? careerSkillRunSpdMul() : 1);   // 5차: 커리어 주력 · 89차: d_spd_burst·d_spd_slide·d_spd_gold 이동 속도 보정(커리어+노드 시에만)
  const txv = u.x * spd, tzv = u.z * spd;
  const k = 1 - Math.exp(-dt * 9);
  c.vx += (txv - c.vx) * k; c.vz += (tzv - c.vz) * k;
  c.x += c.vx * dt; c.z += c.vz * dt;
  const dHome = Math.hypot(c.x, c.z - 0.26);
  if (dHome > 14) { const s = 14 / dHome; c.x *= s; c.z = 0.26 + (c.z - 0.26) * s; }
  const o = { x: c.x, z: c.z }; clampToStadium(o); c.x = o.x; c.z = Math.max(-2.2, o.z);
  c._rttsMove = Math.hypot(c.vx, c.vz) > 0.10;
  if (c._rttsMove) c.runPh = (c.runPh || 0) + dt * clamp(3.6 + Math.hypot(c.vx, c.vz) * 1.15, 4.4, 10.2);
  c.tx = c.x + c.vx * 0.25; c.tz = c.z + c.vz * 0.25;
}
// 24차: 무입력·약입력 다이빙의 자동 돌진 방향 — 공(공중은 낙구 예측점 · 땅볼은 예측 요격점) 방향으로 날아가 허공 다이빙을 줄인다
function rttsDiveAutoDir(ent) {
  let tx = null, tz = null;
  const play = S.play;
  if (play && play.kind === "hit" && (play.stage === "air" || play.stage === "ground")) {
    let p = null;
    try { p = rttsPredictPoint(); } catch (e) { p = null; }
    if (p && isFinite(p.x) && isFinite(p.z)) { tx = p.x; tz = p.z; }
  }
  let dx = (tx != null ? tx - ent.x : S.ball.x - ent.x), dz = (tz != null ? tz - ent.z : S.ball.z - ent.z);
  let l = Math.hypot(dx, dz);
  if (l < 0.45) { dx = S.ball.x - ent.x; dz = S.ball.z - ent.z; l = Math.hypot(dx, dz); }   // 이미 도착점 위면 공 실제 (x,z) 방향
  if (l < 0.25) { dx = Math.sin(ent.yaw || 0); dz = Math.cos(ent.yaw || 0); l = 1; }
  return { x: dx / l, z: dz / l };
}
const RTTS_DIVE_DUR = 0.66;
// 24차: 다이빙 돌진 상향 — 초기 속도 ×1.45 (외야 9.2→13.4 · 내야 9.6→14.0 m/s)
//   같은 다이빙 시간(0.62 슬라이드 구간)에 이동 거리 약 2.2m → 3.1~3.2m (+약 1.0m) · 다이빙 포구 반경도 일반 대비 +1.17~1.40m
const RTTS_DIVE_LUNGE_OF = 13.4, RTTS_DIVE_LUNGE_IF = 14.0;
function rttsDive() {
  if (S.mode !== "rtts" || S.paused) return;
  const play = S.play;
  if (S.phase !== "play" || !play || play.ended || play.kind !== "hit") return;
  if (play.stage !== "air" && play.stage !== "ground") return;
  const idx = rttsMyIdx(); const ent = rttsEntity(); if (!ent) return;
  if (ent.diveT > 0 || S.t < (S.rttsDiveCd || 0) || play.holder === idx) return;
  const u = rttsInputVec();
  let dx, dz;
  if (u.mag > 0.25) { dx = u.x; dz = u.z; }   // 24차: 약입력(<=0.25)은 무입력에 가깝다고 보고 자동 방향 사용
  else { const a = rttsDiveAutoDir(ent); dx = a.x; dz = a.z; }
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const dur = RTTS_DIVE_DUR;
  ent.diveDur = dur; ent.diveT = dur; ent.diveYaw = Math.atan2(dx, dz); ent._rttsGetUp = 0; ent._rttsGetUpDur = 0; ent._diveRecover = null; S.rttsWasDiving = false;
  const _fldMul = careerStatMul("fld");   // 5차: 커리어 수비력(다이빙 거리·회복)
  const lunge = (idx >= 4 && idx <= 6 ? RTTS_DIVE_LUNGE_OF : RTTS_DIVE_LUNGE_IF) * _fldMul;
  ent.diveVx = dx * lunge; ent.diveVz = dz * lunge;
  ent._rttsMove = false;
  S.rttsDiveCd = S.t + dur + rttsGetupDur();   // 다이빙 쿨다운 = 다이빙 + 현실적인 기상 시간(기상이 끝날 때까지 다시 다이빙 불가)
  spawnParticles(ent.x, 0.12, ent.z, "#a3e635", 6);
  playSound("whoosh"); buzz(14);
}

// ── 착지/이동 가이드 예측 ──
//   8차 후속: 매 프레임 재시뮬레이션으로 낙구 마커·카메라 목표가 파르르 떨리던 문제 수정 —
//   단계(air→ground)마다 예측 좌표를 한 번만 확정해 고정하고, 남은 시간만 부드럽게 줄인다 (지터 0).
//   ※ 실제 타구 물리와 같은 1/60 스텝으로 적분하고, 첫 예측(발사/바운드 직후)을 그대로 쓴다.
function rttsPredictRaw(stage) {
  const b = S.ball;
  const sb = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, backSpin: b.backSpin || 0, sideSpin: b.sideSpin || 0, wx: 0, wy: 0, wz: 0 };
  if (stage === "air") {
    const dt = 1 / 60; let t = 0;
    for (let i = 0; i < 300; i++) {
      const airDrag = Math.pow(0.75, dt) * Math.exp(-SPIN_KD * Math.abs(sb.backSpin || 0) * dt);
      sb.vx *= airDrag; sb.vz *= airDrag; sb.vy += GRAV * 1.65 * dt;
      stepSpinAir(sb, dt);
      sb.x += sb.vx * dt; sb.y += sb.vy * dt; sb.z += sb.vz * dt; t += dt;
      const d = Math.hypot(sb.x, sb.z);
      if (d >= FENCE_DIST - 0.55 && sb.z > 0) return null;
      if (sb.y <= 0.14) return { x: sb.x, z: sb.z, t: t, air: true };
    }
    return null;
  }
  const ent = rttsEntity(); if (!ent) return null;
  let t = 0; let best = null;
  const closest = { x: sb.x, z: sb.z, t: 0, d: 1e9 };
  for (let i = 0; i <= 120; i++) {
    const d = Math.hypot(sb.x - ent.x, sb.z - ent.z);
    if (d < closest.d) { closest.d = d; closest.x = sb.x; closest.z = sb.z; closest.t = t; }
    if (!best) {
      const reach = Math.max(0, t - 0.12) * (ent.speed || 8.8) * careerStatMul("spd") + 1.25;
      if (d <= reach) best = { x: sb.x, z: sb.z, t: t, air: false };
    }
    stepGroundBall(sb, 1 / 60); t += 1 / 60;
    if (Math.hypot(sb.vx, sb.vz) < 0.7) break;
    if (Math.hypot(sb.x, sb.z) > FENCE_DIST - 1.0) break;
  }
  if (best) return best;
  return { x: closest.x, z: closest.z, t: closest.t, air: false, closest: true };
}
function rttsPredictPoint() {
  const play = S.play;
  if (!play || play.ended || play.kind !== "hit") return null;
  if (play.stage !== "air" && play.stage !== "ground") return null;
  if (play.foul || play.foulContact || play.hr) return null;
  const st = play._rttsP;
  if (st && st.stage === play.stage) {
    // 같은 단계: 확정 좌표는 그대로, 남은 시간만 경과에 따라 줄인다 (마커·카메라 목표 흔들림 0)
    const rem = Math.max(0, st.ttl - (play.t - st.t0));
    return { x: st.x, z: st.z, t: rem, air: st.air, closest: st.closest };
  }
  const raw = rttsPredictRaw(play.stage);
  if (!raw) { play._rttsP = null; return null; }
  play._rttsP = { stage: play.stage, x: raw.x, z: raw.z, t0: play.t, ttl: raw.t, air: !!raw.air, closest: !!raw.closest };
  return { x: raw.x, z: raw.z, t: raw.t, air: !!raw.air, closest: !!raw.closest };
}
// RTTS P/C: 내야 땅볼·팝업을 투수/포수가 처리할 수 있으면 chaser로 지정(AI 야수는 비켜선다)
function rttsReachOnGround(ent, baseR) {
  const b = S.ball;
  const sb = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, backSpin: b.backSpin || 0, sideSpin: b.sideSpin || 0 };
  const step = 0.07; let best = null;
  const spd = (ent.speed || 8.6) * careerStatMul("spd") * ((typeof careerSkillRunSpdMul === "function") ? careerSkillRunSpdMul() : 1);   // 5차: 커리어 주력 · 89차: 이동 속도 보정(커리어+노드 시에만)
  // 44차: 기본 글러브 반경 1.4m 는 포수 등 그대로, 투수는 리그별 컴백 반경(pComeR)을 넘겨준다
  const reach0 = (baseR != null) ? baseR : 1.4;
  for (let i = 0; i <= 45; i++) {
    const t = i * step;
    const d = Math.hypot(sb.x - ent.x, sb.z - ent.z);
    const reach = Math.max(0, t - 0.12) * spd + reach0;
    if (d <= reach) { best = { x: sb.x, z: sb.z, t: t }; break; }
    stepGroundBall(sb, step);
    if (Math.hypot(sb.vx, sb.vz) < 0.6) break;
    if (Math.hypot(sb.x, sb.z) > FENCE_DIST - 1.0) break;
  }
  return best;
}
// 43차: 투수 땅볼 처리 범위 대폭 축소 — 기존 '2.8초·마운드 반경 13m'는 내야 땅볼 대부분을 투수가 가로챘다(사용자 "투수가 수비 참여하게 계속 시킨다")
//   · 마운드 정면으로 오는 강습/약한 굴림(포수-마운드 사이 짧은 거리, 마운드 중심 반경 4.2m 이내)
//   · 그리고 그 지점에서 내야수보다 확실히 가까운 경우에만 투수에게 배정한다. 나머지 내야 땅볼은 전부 야수(0~3) 몫.
// 44차: 투수 컴백 반경(pComeR)을 글러브 시작 반경으로 — 마운드에 서 있는 투수가 발을 떼지 않고 닿는 범위는 pComeR 뿐, 나머지는 (t-0.12)×스피드로 달려가야 한다.
//   43차의 1.4m 고정 반경은 옆으로 지나가는 땅볼까지 모두 투수에게 배정했다.
function rttsPitcherGroundReach() {
  const g = rttsReachOnGround(S.pitcher, rttsDefenseTuning().pComeR);
  if (!g) return null;
  if (g.t > 1.6) return null;                                        // 늦게 도달하는 굴림은 야수 몫
  if (Math.hypot(g.x, g.z - MOUND_Z) > 4.2) return null;            // 마운드 부근(전후 포함)만
  let minF = 1e9;
  for (let i = 0; i < 4; i++) { const f = S.fielders[i]; const d = Math.hypot(f.x - g.x, f.z - g.z); if (d < minF) minF = d; }
  if (Math.hypot(S.pitcher.x - g.x, S.pitcher.z - g.z) >= minF - 0.5) return null;   // 내야수보다 명확히 가까울 때만
  return g;
}
function rttsCatcherGroundReach() {
  const g = rttsReachOnGround(S.rttsCat);
  if (!g) return null;
  if (Math.hypot(g.x, g.z - 0.26) > 11.5) return null;
  return g;
}

// ── 공 처리: 내구 경계 판정 + 자동 포구/픽업 ──
function rttsPlayWatch() {
  const play = S.play; if (!play || play.ended || play.kind !== "hit") return;
  if (play.foul || play.foulContact || play.hr) return;
  if (play.rttsPivot) return;   // 3차: 피벗은 피더가 잡는 공 — 내 '놓침' 판정 대상이 아니다
  if (!play.rttsMineChecked && play.t >= 0.62) {
    play.rttsMineChecked = true;
    play.rttsMine = play.chaserIdx === rttsMyIdx();
  }
  if (play.rttsTouched) return;
  // 69차: 투수(P)는 옆으로 굴러가는 땅볼을 잡지 않는 게 정상(44차 pComeR 컴백 반경) — '놓침(rttsNear)' 실책 판정에서 제외한다.
  //   · S.rttsPos !== "P" 가드만 추가: 야수(C·1B·2B·3B·SS·LF·CF·RF)의 rttsNear 판정은 종전과 100% 동일(0-diff)
  const ent = rttsEntity(); if (!ent) return;
  const b = S.ball;
  if (play.stage === "air") {
    if (S.rttsPos !== "P" && b.y <= 2.4 && b.y >= 0.1) {
      const d = Math.hypot(ent.x - b.x, ent.z - b.z);
      if (d <= 3.2) play.rttsNear = true;
    }
  } else if (play.stage === "ground") {
    if (S.rttsPos !== "P" && b.y <= 1.1) {
      const d = Math.hypot(ent.x - b.x, ent.z - b.z);
      if (d <= 3.2) play.rttsNear = true;
    }
  }
}
function rttsTryField(play, b, pbx, pby, pbz) {
  if (!play || play.ended || play.kind !== "hit") return;
  if (play.foul) return;
  const idx = rttsMyIdx(); const ent = rttsEntity(); if (!ent) return;
  if (ent.diveT === undefined) return;
  if (play.stage === "air") {
    const isFoulBall = play.foulContact || Math.abs(b.x) > b.z + 0.05 || b.z <= 0.25;
    if (isFoulBall && !(play.launch >= 20 && play.t >= 0.55 && b.vy < 0)) return;
    if (b.y > 2.45 || b.y < 0.02) return;
    if (play.t <= (play.reaction || 0.24) * 0.4) return;
    const diving = ent.diveT > 0;
    // 24차: 리그별 포구 반경(고교 1.55 / KBO 1.20 / MLB 1.00 · 파울 1.40/1.10/0.92 · 다이빙 2.85/2.60/2.40) — 18차 현실화를 리그별로 단계화 + 다이빙 보상 강화
    const _dt = rttsDefenseTuning();
    const rad0 = (diving ? _dt.diveAirR : (isFoulBall ? _dt.foulCatchR : _dt.catchR)) * careerStatMul("fld") * ((typeof careerArchReach === "function") ? careerArchReach() : 1) * ((typeof careerSkillReachMul === "function") ? careerSkillReachMul() : 1) * ((diving && typeof careerSkillDiveMul === "function") ? careerSkillDiveMul() : 1);   // 5차: 커리어 수비력(포구 범위) · 83차: ironglove 「철벽 반응」 · 87차: d_fld_gold 「철벽 레이저」 +10% · 89차: d_fld_dive 「다이빙 반경 확장」 다이빙 +10%(커리어+노드 시에만)
    // 44차: 투수(P)는 글러브·발밑 컴백 반경(pComeR)으로 축소 — 낮게 날아오는 센터 강습 타구(launch < 15)는 정면 컴백만 잡고 옆으로 빠지는 타구는 내야수에게 통과
    //   · 마운드 위로 떨어지는 팝플라이(launch >= 15)·파울 팝업은 기존 반경(rad0) 유지, 다이빙은 pDiveR 로 제한(사용자가 직접 조작했을 때만)
    const rad = (S.rttsPos === "P" && !isFoulBall) ? (diving ? Math.min(rad0, _dt.pDiveR) : (play.launch >= 15 ? rad0 : Math.min(rad0, _dt.pComeR))) : rad0;
    let hit = false;
    for (let s = 1; s <= 5 && !hit; s++) {
      const fr = s / 5;
      const sx = pbx + (b.x - pbx) * fr, sy = pby + (b.y - pby) * fr, sz = pbz + (b.z - pbz) * fr;
      if (sy < 0.02 || sy > 2.45) continue;
      const d = Math.hypot(ent.x - sx, ent.z - sz);
      if (d <= rad) {
        let aiNear = 1e9;
        for (let i = 0; i < 7; i++) { if (rttsIsMyIdx(i)) continue; const fl = S.fielders[i]; const dd = Math.hypot(fl.x - sx, fl.z - sz); if (dd < aiNear) aiNear = dd; }
        if (aiNear + 0.08 < d && play.chaserIdx !== idx) continue;
        hit = true;
      }
    }
    if (hit) rttsOnAirCatch(idx, ent);
  } else if (play.stage === "ground") {
    if (b.y >= 1.35) return;
    const diving = ent.diveT > 0;
    // 24차: 땅볼도 리그별 포구 반경(일반 1.55/1.20/1.00 · 다이빙 2.70/2.45/2.25)
    const _dt = rttsDefenseTuning();
    const rad0 = (diving ? _dt.diveGroundR : _dt.catchR) * careerStatMul("fld") * ((typeof careerArchReach === "function") ? careerArchReach() : 1) * ((typeof careerSkillReachMul === "function") ? careerSkillReachMul() : 1) * ((diving && typeof careerSkillDiveMul === "function") ? careerSkillDiveMul() : 1);   // 5차: 커리어 수비력(포구 범위) · 83차: ironglove 「철벽 반응」 · 87차: d_fld_gold 「철벽 레이저」 +10% · 89차: d_fld_dive 「다이빙 반경 확장」 다이빙 +10%(커리어+노드 시에만)
    // 44차: 투수(P) 땅볼도 컴백 반경(pComeR)으로 축소 — 마운드 정면으로 오는 공만 잡고, 마운드 옆으로 빠지는 땅볼은 내야수에게 통과(다이빙은 pDiveR)
    //   · 팝플라이(launch >= 15)가 마운드 옆에 떨어졌을 때는 기존 반경(rad0) 유지 — 43차처럼 정상 포구
    const rad = (S.rttsPos === "P") ? (diving ? Math.min(rad0, _dt.pDiveR) : (play.launch >= 15 ? rad0 : Math.min(rad0, _dt.pComeR))) : rad0;
    const dxS = b.x - pbx, dzS = b.z - pbz; const l2 = dxS * dxS + dzS * dzS || 1e-6;
    const u = clamp(((ent.x - pbx) * dxS + (ent.z - pbz) * dzS) / l2, 0, 1);
    const px2 = pbx + dxS * u, pz2 = pbz + dzS * u;
    const dd = Math.hypot(ent.x - px2, ent.z - pz2);
    if (dd <= rad) {
      let aiNear = 1e9;
      for (let i = 0; i < 7; i++) { if (rttsIsMyIdx(i)) continue; const fl = S.fielders[i]; const d2 = Math.hypot(fl.x - px2, fl.z - pz2); if (d2 < aiNear) aiNear = d2; }
      if (aiNear + 0.08 < dd && play.chaserIdx !== idx) return;
      rttsOnGroundPick(idx, ent);
    }
  }
}
function rttsCatchFx(strong) {
  playSound("mittpop");
  buzz(strong ? 26 : 14);
  S.shake = Math.max(S.shake, strong ? 3.2 : 1.6);
  if (ENG.camPunch) ENG.camPunch = { t: 0, dur: 0.14, amp: strong ? 0.34 : 0.2, seed: 2.1 + Math.random() * 3 };
}
function rttsOnAirCatch(idx, ent) {
  const play = S.play;
  const wasDive = ent.diveT > 0;
  if (wasDive) { play.diveGreat = true; play.replayFocus = { x: ent.x, z: ent.z }; }   // 31차: 다이빙 호수비 → TV 중계 REPLAY
  const gettingUp = (ent._rttsGetUp || 0) > 0;
  if (!wasDive && !gettingUp) { ent._rttsGetUp = 0; ent._rttsGetUpDur = 0; }   // 기상 중에 잡으면 기상은 이어서 마친다
  play.rttsTouched = true;
  const prevDive = play.diveCatch;
  onCatch(idx);
  rttsStat("chances"); rttsStat("po");
  rttsCatchFx(wasDive);
  if (wasDive || play.diveCatch) { showCallout("호수비!", "다이빙 캐치!", "#38bdf8", 900); rttsShowToast("다이빙 포구!", "cyan"); rttsStat("great"); }
  else if (play.rttsAssist && play.rttsTagDest) rttsShowToast("태그업! " + baseName(play.rttsTagDest) + " 송구!", "gold");
  else rttsShowToast("포구! 1·2·3·홈 송구", "gold");
  if (S.rttsPending) {
    const base = S.rttsPending; S.rttsPending = 0;
    if ((wasDive || gettingUp) && S.mode === "rtts" && idx === rttsMyIdx()) {
      // 30차: 다이빙·기상 중 선입력 정밀 송구 — 그 순간 슬로우 모션 + 레티클(일어나면서/앉아서), 확정 시 반동 그대로 레이저 송구
      if (rttsPreciseThrowEnabled() && rttsBeginGetupPreciseAim(base, { getupReady: true })) return;
      // 18차: '앉아서 송구' 해금 상태 + 빠른 송구 선택 → 일어서지 않고 무릎 상대로 레이저 송구
      if (rttsKneelThrowSkill()) { rttsBeginKneelThrow(idx, base); return; }
      // 다이빙·기상 중에는 일어서기 전에 던지지 않는다 — 눌러 둔 송구는 기상이 끝나면 실행
      S.rttsPending = base; S.rttsPendingUntil = S.t + (ent.diveT || 0) + (ent._rttsGetUp || 0) + 2.6;
    } else if (rttsPreciseThrowEnabled() && S.mode === "rtts" && idx === rttsMyIdx() && !(play.rttsPivot && play.rttsPivot.received)) {
      // 39차 긴급 수정: 공중볼 예약 송구(선입력)도 정밀 송구 ON 이면 정밀 송구(슬로우 모션 + 3D 타깃 존)로 진입
      rttsAimBegin(base, true, false);
    } else rttsStartThrow(idx, base, { fromAir: true, ground: false, prebuffered: true });
  }
  void prevDive;
}
function rttsOnGroundPick(idx, ent) {
  const play = S.play, b = S.ball;
  const wasDive = ent.diveT > 0;
  if (wasDive) { play.diveGreat = true; play.replayFocus = { x: ent.x, z: ent.z }; }   // 31차: 다이빙 호수비 → TV 중계 REPLAY
  const gettingUp = (ent._rttsGetUp || 0) > 0;
  play.rttsTouched = true;
  play.holder = idx;
  play.pickupStart = { x: b.x, y: b.y, z: b.z };
  rttsStat("chances");
  rttsCatchFx(wasDive);
  if (wasDive) { showCallout("호수비!", "다이빙으로 막아냈습니다!", "#38bdf8", 850); rttsShowToast("다이빙 포구!", "cyan"); rttsStat("great"); }
  else rttsShowToast("포구! 1·2·3·홈 송구", "gold");
  if ((wasDive || gettingUp) && S.mode === "rtts" && idx === rttsMyIdx()) {
    // 땅볼 다이빙 포구(또는 기상 중 포구): 먼저 일어선다 — 눌러 둔 송구(선입력)는 기상이 끝나면 실행
    const base = S.rttsPending || 0;
    rttsHoldBall(idx, true, wasDive);
    // 30차: 기상 중 선입력 정밀 송구 — 일어나면서(또는 앉은 자세로) 슬로우 모션 레티클
    if (base && rttsPreciseThrowEnabled() && rttsBeginGetupPreciseAim(base, { getupReady: true })) return;
    // 18차: '앉아서 송구' 해금 + 빠른 송구(선입력) → 일어서지 않고 무릎 상대로 빠른 레이저 송구
    if (base && rttsKneelThrowSkill()) { rttsBeginKneelThrow(idx, base); return; }
    if (base) { S.rttsPending = base; S.rttsPendingUntil = S.t + (ent._rttsGetUp || 0) + 3.0; }
  } else if (S.rttsPending) {
    const base = S.rttsPending; S.rttsPending = 0;
    if (rttsPreciseThrowEnabled() && S.mode === "rtts" && idx === rttsMyIdx() && !(play.rttsPivot && play.rttsPivot.received)) {
      // 39차 긴급 수정: 땅볼 예약 송구(선입력)도 정밀 송구 ON 이면 정밀 송구로 진입 — 먼저 공을 쥔 hold 상태로 만든 뒤 조준 시작
      rttsHoldBall(idx, true);
      rttsAimBegin(base, false, true);
    } else rttsStartThrow(idx, base, { fromAir: false, ground: true, prebuffered: true });
  } else {
    rttsHoldBall(idx, true);
  }
}
function rttsHoldBall(idx, fromGround, wasDive) {
  const play = S.play, b = S.ball;
  play.stage = "hold"; play.stageT = 0; play.holdT = 0;
  play.holder = idx; play.caught = false; play.caughtBy = null; play.throwTarget = -1;
  play.catchHold = false; play.gloveHeld = false; play.recvThrow = false; play.groundScoop = null; play.isRelay = false;
  play.delayedTag = null; play.rttsHoldFrom = fromGround ? "ground" : "air";
  b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
  const ent = getDefender(idx);
  if (ent) {
    ent.seatedThrow = false; ent.groundScoopThrow = false;
    const mineRtts = S.mode === "rtts" && idx === rttsMyIdx();
    if (wasDive && mineRtts) rttsBeginGetup(ent);   // 다이빙 포구: 공을 쥔 채로 일어선다
    else if (mineRtts && (ent._rttsGetUp || 0) > 0) { ent.diveT = 0; }   // 기상 중 포구: 기상 계속
    else { ent.diveT = 0; ent._rttsGetUp = 0; }
  }
  playSound("mitt"); updateHUD();
}
// 3차: 병살 피벗 — 2루를 커버한 내 선수가 피더의 송구를 받아(포스 아웃) 직접 1루로 피벗 송구한다
function rttsPivotReceive(play, tp, myIdx, fromF) {
  const f = getDefender(myIdx), b = S.ball;
  const pv = play.rttsPivot; if (!pv) return;
  pv.phase = "hold"; pv.received = true;
  if (f) {
    if (Math.hypot(tp.x - f.x, tp.z - f.z) > 0.05) { f._coverFrom = { x: f.x, z: f.z }; f._coverT = 0; }
    else f._coverFrom = null;
    f.x = tp.x; f.z = tp.z; f.tx = tp.x; f.tz = tp.z; f.vx = 0; f.vz = 0;
    const fromX = fromF ? fromF.x : b.x, fromZ = fromF ? fromF.z : b.z;
    f.receiveYaw = Math.atan2(fromX - f.x, fromZ - f.z);
    f.catchYaw = f.receiveYaw;
    f.receiveT = 0.40;
    f.diveT = 0; f._rttsGetUp = 0;
  }
  b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
  play.stage = "hold"; play.stageT = 0; play.holdT = 0;
  play.holder = myIdx; play.caught = false; play.caughtBy = null; play.throwTarget = -1;
  play.catchHold = false; play.gloveHeld = false; play.recvThrow = false; play.groundScoop = null; play.delayedTag = null;
  play.rttsHoldFrom = "air"; play.isRelay = true;
  rttsStat("chances"); rttsStat("po");
  showCallout("포스 아웃!", "2루 아웃 · 1루로 피벗!", "#38bdf8", 640);
  rttsShowToast("피벗 찬스! 1루 송구!", "gold");
  playSound("out"); buzz(22); S.shake = Math.max(S.shake, 3.2); hitStop = Math.max(hitStop, 0.02);
  if (S.rttsPending && S.t <= S.rttsPendingUntil) {
    const base = S.rttsPending; S.rttsPending = 0;
    rttsStartThrow(myIdx, base, { fromAir: true, ground: false, prebuffered: true, pivot: true });
  }
}
// 18차: '앉아서 송구' 해금 — 다이빙/슬라이딩 직후 일어서지 않고 무릎 꿇은 자세에서 바로 던지는 빠른 레이저 송구
function rttsBeginKneelThrow(idx, base) {
  const play = S.play, ent = getDefender(idx);
  if (!play || play.ended || play.kind !== "hit" || play.holder !== idx) return false;
  if (S.mode !== "rtts" || idx !== rttsMyIdx() || !rttsKneelThrowSkill()) return false;
  if (rttsPreciseThrowEnabled()) {
    // 39차 긴급 수정: 앉아서 송구 해금 상태에서도 정밀 송구 ON 이면 무릎 정밀 송구(rttsBeginGetupPreciseAim 의 kneelThrow)로 진입
    if (rttsBeginGetupPreciseAim(base, { getupReady: false })) return true;
  }
  if (!(base >= 1 && base <= 4)) return false;
  if (ent) { ent.diveT = 0; ent._diveRecover = 1; ent._rttsGetUp = 0; ent._rttsGetUpDur = 0; ent.vx = 0; ent.vz = 0; ent._rttsMove = false; }
  S.rttsWasDiving = false;   // 다이빙 종료 프레임에 rttsDiveRecoverTick 이 기상을 다시 시작하지 않게
  S.rttsPending = 0; S.rttsPendingUntil = 0;
  rttsStartThrow(idx, base, { kneelThrow: true, prebuffered: true, ground: false });
  rttsShowToast("앉아서 송구! → " + baseName(base), "gold");
  return true;
}
// 30차: 기상 중 선입력 정밀 송구 — 기상 도중 송구 버튼을 미리 누르면 그 순간 슬로우 모션(×0.27) + 타겟 베이스 카메라 회전 +
//   레티클이 바로 떠서 조준 가능. 선수는 일어나면서(또는 kneelThrow 해금 시 무릎 자세로) 기다리고,
//   확정 순간 일어선 반동 그대로(fromGetup) 또는 앉은 자세(kneelThrow)로 레이저 송구를 발사한다.
function rttsBeginGetupPreciseAim(base, opts) {
  const play = S.play;
  if (!rttsPreciseThrowEnabled()) return false;   // 51차: 정밀 송구 해금 게이트(커리어 hs·kbo·MLB 미해금 잠김)
  if (!play || play.ended || play.kind !== "hit") return false;
  if (S.mode !== "rtts" || S.rttsSteal) return false;
  if (!(base >= 1 && base <= 4)) return false;
  if (play.rttsPivot && play.rttsPivot.received) return false;   // 병살 피벗 즉시 송구는 기존 그대로
  const my = rttsMyIdx(), me = rttsEntity();
  if (!me || play.holder !== my) return false;
  if (!((me.diveT || 0) > 0 || (me._rttsGetUp || 0) > 0)) return false;
  if (S.rttsAim) return true;   // 이미 조준 중
  const kneel = rttsKneelThrowSkill();
  S.rttsPending = 0; S.rttsPendingUntil = 0;
  const getupReady = (opts && opts.getupReady != null) ? !!opts.getupReady : !(play.stage === "air");
  const ok = rttsAimBegin(base, play.stage === "caught", false, { fromGetup: true, kneelThrow: kneel, getupReady: getupReady });
  if (!ok) return false;
  if (kneel) {
    // 앉아서 송구 해금: 일어서지 않고 무릎 자세 유지(기상 진행도 gu=0 고정 → 접수 직후 무릎 포즈)
    me._rttsGetDp0 = 1.0;
    me._rttsGetUpDur = me._rttsGetUpDur || rttsGetupDur();
    me._rttsGetUp = me._rttsGetUpDur;
    me.diveT = 0; me._diveRecover = 1;
    S.rttsWasDiving = false;
  } else {
    if ((me._rttsGetUp || 0) <= 0) rttsBeginGetup(me);   // 다이빙 도중 포구라면 남은 다이빙 자세에서 이어 기상 시작
    me.diveT = 0; me._diveRecover = 1;
    S.rttsWasDiving = false;
  }
  rttsShowToast((kneel ? "앉아서 정밀 송구! → " : "기상 중 정밀 송구! → ") + baseName(base), "gold");
  return true;
}
function rttsStartThrow(idx, base, opts) {
  opts = opts || {};
  const play = S.play, f = getDefender(idx), b = S.ball;
  if (!play || play.ended) return;
  if (play.holder != null && play.holder !== idx && play.holder !== -1) return;
  if (!(base >= 1 && base <= 4)) return;
  // 39차: 정밀 송구 조준 중 미리 재생한 송구 준비 동작(aimArm 0~0.64) 지점에서 이어 던진다 (병살 피벗·앉아서 송구는 기존 그대로)
  const _aimArm0 = (opts.aimArm != null && !opts.pivot && !opts.kneelThrow) ? clamp(opts.aimArm, 0, 0.9) : 0;
  if (f.diveT > 0) { f.diveT = 0; f._diveRecover = 1; }
  f._rttsGetUp = 0;
  play.kneelThrow = !!opts.kneelThrow;   // 18차: '앉아서 송구' 해금 시 무릎 송구(throw_seated) 플래그
  if (!opts.kneelThrow) f.seatedThrow = false;
  play.rttsUserThrow = true;
  play.rttsThrowBase = base;
  // 20차: 정밀 송구 조준 정확도(0~1) · 등급(perfect/good/ok/miss) — 악송구 판정·구속에 반영
  play.throwAcc = (opts.aimAcc != null) ? opts.aimAcc : null;
  play.throwGrade = opts.aimGrade || null;
  play.throwMiss = null;
  play.stageT = 0; if (!opts.pivot) play.isRelay = false; play.delayedTag = null;
  play.caught = play.caught || false;
  const inf = idx <= 3 || idx === 7 || idx === -2;
  const tpB = basePos(base);
  const ddx = tpB.x - f.x, ddz = tpB.z - f.z; const td = Math.hypot(ddx, ddz) || 1;
  const assistThrow = !!(S.mode === "rtts" && play.rttsAssist && (base === 3 || base === 4));
  // 32차: 상황별 송구 스타일 — 거리 · 이동 방향(역동작) · 포지션 · 급함 · 리그 성향
  {
    const mvx = f.vx || 0, mvz = f.vz || 0;
    const toward = (mvx * ddx + mvz * ddz) / td;
    const moving = Math.hypot(mvx, mvz) > 0.8 || !!f._rttsMove;
    const dHome = Math.hypot(f.x - (f.hx != null ? f.hx : f.x), f.z - (f.hz != null ? f.hz : f.z));
    const dpFeed = !!(play.rttsPivot && play.rttsPivot.feeder === idx && !play.rttsPivot.received);
    play.throwStyle = pickThrowStyle({
      idx: idx, dist: td, inf: inf,
      urgent: !!opts.prebuffered || !!opts.fromGetup || !!opts.pivot || dpFeed,
      pivot: dpFeed, dpFeed: dpFeed,
      fromGround: !!opts.ground || !!(play.groundScoop && play.groundScoop.owner === idx),
      chaseDist: dHome, reverse: toward < -1.2 && dHome > 3.0, backhand: toward < -1.2 && dHome > 3.0,
      close: td <= 5.4, moving: moving && toward > 0.5 && !!opts.ground,
      forced: opts.kneelThrow ? "threequarter" : null
    });
  }
  let windup = 0.36, factor = 0.98;
  if (opts.pivot) {
    // 3차: 병살 피벗 — 2루에서 공을 받자마자(또는 선입력 시 더 빠르게) 1루로 피벗 송구
    play.catchHold = false; play.gloveHeld = true; play.groundScoop = null; play.recvThrow = false;
    f.groundScoopThrow = false;
    play.pickupStart = { x: b.x, y: b.y, z: b.z };
    windup = opts.prebuffered ? 0.16 : 0.24;
    factor = 1.16;
    if (play.rttsPivot) play.rttsPivot.phase = "throw";
  } else if (assistThrow) {
    // 3차: 외야 보살 롱토스 — 잡자마자(선입력 0.16s / 즉시 0.26s) 크로우홉 송구, 컷오프 없이 홈/3루로 직선 송구
    play.catchHold = true; play._catchEl0 = 0;
    play.gloveHeld = true;
    play.groundScoop = null; f.groundScoopThrow = false;
    play.pickupStart = f._gloveW ? { x: f._gloveW.x, y: f._gloveW.y, z: f._gloveW.z } : { x: b.x, y: b.y, z: b.z };
    windup = opts.prebuffered ? 0.16 : 0.26;
    factor = 1.04;
    play.cutoffPending = false; play.cutoffIdx = -1; play.cutoffTarget = -1; play.cutoffPos = null; play.cutoffToHome = false; play.isRelay = false;
  } else if (opts.kneelThrow) {
    // 18차: '앉아서 송구' 해금 — 다이빙/슬라이딩 직후 일어서지 않고 무릎 꿇은 자세(throw_seated)에서 바로 던지는 빠른 레이저 송구
    //   · 기상(0.85~1.10초)을 생략하고 짧은 gather→whip (인필드 0.30초 · 외야 0.36초) · 송구 계수 1.06
    // 50차: 수비(fld) 해금 등급 — Lv.1(75~84) 기존 값 그대로(×1.00) · Lv.2 마스터(85~99) 더 빠르고 강한 릴리스(윈드업 ×0.94→0.84 · 송구 계수 ×1.03→1.10)
    const _kt = (typeof kneelThrowFldTune === "function" && S.careerOn && S.career && S.career.stats) ? kneelThrowFldTune(S.career.stats.fld) : null;
    const _kw = _kt ? _kt.windupMul : 1, _kf = _kt ? _kt.factorMul : 1;
    play.catchHold = false; play.gloveHeld = true; play.groundScoop = null; play.recvThrow = false;
    play.getupHoldPose = null;
    f.groundScoopThrow = false; f.seatedThrow = true;
    play.pickupStart = f._gloveW ? { x: f._gloveW.x, y: Math.max(0.12, f._gloveW.y), z: f._gloveW.z } : { x: b.x, y: Math.max(0.12, b.y), z: b.z };
    f.catchYaw = f.drawYaw != null ? f.drawYaw : (f.yaw != null ? f.yaw : Math.atan2(-f.x, -f.z));
    windup = (inf ? 0.30 : 0.36) * _kw;
    factor = 1.06 * _kf;
  } else if (opts.fromGetup) {
    // 13차: 다이빙·슬라이딩 기상 직후 첫 송구 — 기상이 끝난 자세(공중 포구=wait_catch · 땅볼 포구=ready)에서
    //   가슴 gather → plant → 송구로 자연스럽게 넘어간다. 몸 회전은 하체가 먼저 열리고 어깨가 뒤따라 돌며,
    //   글러브는 getupDrop(0.14초) 동안 가슴으로 내려온다. (opts.kneelThrow 는 향후 '앉아서 송구' 훈련 해금용 훅 — 미구현)
    play.catchHold = true; play._catchEl0 = 0;
    play.gloveHeld = true; play.groundScoop = null;
    f.groundScoopThrow = false;
    play.pickupStart = f._gloveW ? { x: f._gloveW.x, y: f._gloveW.y, z: f._gloveW.z } : { x: b.x, y: b.y, z: b.z };
    play.getupHoldPose = opts.getupReady ? "ready" : "wait_catch";
    play.getupDrop = 0.14;
    f.catchYaw = f.drawYaw != null ? f.drawYaw : (f.yaw != null ? f.yaw : Math.atan2(-f.x, -f.z));
    windup = opts.getupReady ? (inf ? 0.34 : 0.42) : (inf ? 0.32 : 0.40);
    factor = 0.98;
  } else if (opts.ground && !(_aimArm0 > 0)) {
    const tl = GS_TL.fast;
    play.groundScoop = {
      owner: idx, fromX: f.x, fromZ: f.z, standX: f.x, standZ: f.z,
      tx: ddx / td, tz: ddz / td, shiftK: clamp((td - 1.25) / tl.total, 0, 1),
      scoopY: clamp(b.y, 0.12, 1.36), tl: tl
    };
    const sbx = b.x - f.x, sbz = b.z - f.z;
    f.catchYaw = (Math.hypot(sbx, sbz) > 0.18) ? Math.atan2(sbx, sbz) : (f.yaw || 0);
    f.groundScoopThrow = true;
    play.groundScoop && (play.scoopYaw = f.catchYaw);
    windup = opts.prebuffered ? 0.12 : (inf ? 0.24 : 0.32);
    factor = opts.prebuffered ? 1.03 : 0.99;
  } else {
    play.catchHold = true; play._catchEl0 = 0;
    play.gloveHeld = true;
    play.groundScoop = null;
    f.groundScoopThrow = false;
    play.pickupStart = f._gloveW ? { x: f._gloveW.x, y: f._gloveW.y, z: f._gloveW.z } : { x: b.x, y: b.y, z: b.z };
    // 14차: RTTS는 공을 잡은 순간 글러브가 이미 가슴 높이(ready) — 포구 직후 아주 짧은 순간(0.12초 미만)에 바로 던진 경우에만
    //   직전 wait_catch 스냅샷에서 이어 주고, 그 외에는 ready 자세에서 가슴 gather로 자연스럽게 잇는다(만세로 다시 올라가는 팝 0).
    const _freshCatch = (play.stage === "caught" && (f._caughtT || 0) < CATCH_DOWN_FADE);
    play.getupHoldPose = _freshCatch ? "wait_catch" : "ready";
    play.getupDrop = _freshCatch ? CATCH_DROP_TIME : 0.10;
    windup = opts.prebuffered ? (inf ? 0.22 : 0.28) : (inf ? 0.34 : 0.46);
    factor = 0.98;
  }
  // 15차: 공을 잡은 뒤 송구 전 자연스러운 여유 박자 — 선입력(예약) 송구도 최소 0.22~0.30초의 글러브→공 꺼내기(transfer)와
  //   스텝 잡는 시간을 둔다. 기존에는 선입력 땅볼이 0.12초 만에 휙 나가 '잡자마자 던지는' 느낌이었다. 예약 자체는 그대로 유지.
  const RTTS_TRANSFER_MIN = 0.26;   // 최소 transfer + 스텝 박자(초)
  const RTTS_PIVOT_MIN = 0.22;      // 병살 피벗은 조금 빠르게(그래도 최소 0.22초)
  if (_aimArm0 > 0) {
    // 39차: 조준 중 이미 aimArm(0~0.64)까지 재생했으니 남은 구간(aimArm→1)만큼만 윈드업을 진행 — 그 지점에서 이어 릴리스·팔로우스루
    windup = Math.max(0.12, windup * (1 - _aimArm0));
    play.catchHold = false; play.getupHoldPose = null; play.getupDrop = 0; play.gloveHeld = true;   // 조준 자세에서 바로 이어지게 포구 홀드 블렌드·재타이밍을 끈다
    play.aimArm0 = _aimArm0;
  } else {
    windup = Math.max(windup, opts.pivot ? RTTS_PIVOT_MIN : RTTS_TRANSFER_MIN);
    play.aimArm0 = 0;
  }
  play.transferMin = opts.pivot ? RTTS_PIVOT_MIN : RTTS_TRANSFER_MIN;
  play.pickupIdx = idx;
  play.throwFromInfield = inf;
  play.quickThrow = inf;
  const _armMul = careerStatMul("arm");   // 5차: 커리어 어깨(송구 속도 · 커리어만)
  factor *= _armMul * ((typeof careerSkillThrowSpeedMul === "function") ? careerSkillThrowSpeedMul() : 1);   // 85차: d_fld_gold 「철벽 레이저」 송구 속도 +4% → 87차: +10%
  if (opts.aimAcc != null) factor *= (0.84 + 0.26 * clamp(opts.aimAcc, 0, 1));   // 20차: 정밀 송구 — 완벽 조준 ×1.10 · 벗어남 ×0.85
  if (_armMul !== 1) windup *= clamp(1 - (_armMul - 1) * 0.30, 0.92, 1.05);
  play.throwFactor = factor;
  play.throwTarget = assistThrow ? base : assignOutfieldCutoff(play, idx, base);
  play.stage = "windup"; play.holder = idx; play.windupDur = windup; play.throwTimer = windup;
  S.throwAnim = _aimArm0;   // 39차: 조준 중 준비 동작 지점에서 시작(0 이면 기존과 동일)
  rttsShowToast(assistThrow ? ("롱토스 → " + baseName(base) + "!") : ("송구 → " + baseName(base)), "gold");
  playSound("throw");
  updateHUD();
}
function rttsThrowInput(base) {
  if (S.mode !== "rtts" || S.paused) return;
  if (!(base >= 1 && base <= 4)) return;
  // 20차: 정밀 송구 조준 중에 송구 버튼을 다시 누르면 — 지금 조준점으로 즉시 송구(조기 확정)
  if (S.rttsAim) { rttsAimCommit(); return; }
  if (S.rttsSteal) { rttsStealThrowInput(base); return; }
  const play = S.play; const my = rttsMyIdx();
  // 다이빙 중·기상 중에는 바로 던지지 않는다 — 송구 버튼은 기상이 끝나면 실행되도록 버퍼에 쌓아 둔다 (일어나기 전에 서서 던지는 자세로 튀지 않게)
  const entMe = rttsEntity();
  if (entMe && (entMe.diveT > 0 || (entMe._rttsGetUp || 0) > 0) && S.phase === "play" && play && !play.ended && play.kind === "hit") {
    // 30차: 기상 도중 송구 선입력 + 정밀 송구 ON — 그 순간 슬로우 모션 + 레티클(일어나면서/앉은 자세로)
    if (play.holder === my && rttsPreciseThrowEnabled() && !(play.rttsPivot && play.rttsPivot.received)) {
      if (rttsBeginGetupPreciseAim(base, { getupReady: !(play.stage === "air") })) return;
    }
    // 18차: '앉아서 송구' 해금 상태에서 공을 쥐고 있으면 — 다이빙/기상 중에도 빠르게 송구 버튼을 누르는 순간
    //   일어서지 않고 무릎 꿇은 자세(throw_seated)에서 바로 레이저 송구 발동! (미해금 시 기존 기상→송구 그대로)
    if (play.holder === my && rttsKneelThrowSkill()) { rttsBeginKneelThrow(my, base); return; }
    S.rttsPending = base; S.rttsPendingUntil = S.t + (entMe.diveT || 0) + (entMe._rttsGetUp || 0) + 2.6;
    playSound("tick"); buzz(8);
    rttsShowToast((entMe.diveT > 0 ? "다이빙 후 송구 예약 → " : "기상 후 송구 → ") + baseName(base), "gold");
    return;
  }
  if (S.phase === "play" && play && !play.ended && play.kind === "hit" && play.holder === my && (play.stage === "hold" || play.stage === "caught")) {
    const pvThrow = !!(play.rttsPivot && play.rttsPivot.received);
    // 20차: 정밀 송구 ON — 공을 잡은 뒤 송구 버튼을 누르면 바로 던지지 않고 슬로우 모션 조준 단계로 진입
    //   (병살 피벗은 빠르고 복잡한 연속 동작이라 기존 즉시 송구 유지 — 앉아서 송구·피벗과 충돌 없음)
    if (rttsPreciseThrowEnabled() && !pvThrow) { rttsAimBegin(base, play.stage === "caught", play.stage === "hold" && play.rttsHoldFrom === "ground"); return; }
    rttsStartThrow(my, base, { fromAir: play.stage === "caught", ground: play.stage === "hold" && play.rttsHoldFrom === "ground", prebuffered: false, pivot: pvThrow });
    return;
  }  // 3차: 병살 피벗 — 피더가 2루로 던지는 동안 1루(등)를 미리 눌러 두면 포구 즉시 피벗 송구(선입력)
  if (S.phase === "play" && play && !play.ended && play.kind === "hit" && play.rttsPivot && !play.rttsPivot.received && !play.rttsPivot.done && play.holder !== my && (play.stage === "air" || play.stage === "ground" || play.stage === "windup" || play.stage === "throw")) {
    S.rttsPending = base; S.rttsPendingUntil = S.t + 2.6;
    playSound("tick"); buzz(8);
    rttsShowToast("선입력 → " + baseName(base) + " 피벗!", "cyan");
    return;
  }
  if (S.phase === "play" && play && !play.ended && play.kind === "hit" && (play.stage === "air" || play.stage === "ground") && !play.rttsTouched) {
    // 3차: 뜬공(외야 보살 롱토스)은 체공이 길어(최대 ~4초+) 포구 직전까지 선입력 유지 — 땅볼은 1.8초
    S.rttsPending = base; S.rttsPendingUntil = S.t + (play.rttsAssist || play.stage === "air" ? 6.0 : 1.8);
    playSound("tick"); buzz(8);
    rttsShowToast("송구 예약 → " + baseName(base), "gold");
    return;
  }
}
// ═════════════════════════════════════════════════════════════
// 20차: 더쇼(MLB The Show) 스타일 정밀 송구 — 슬로우 모션 + 조준 레티클 + ON/OFF
//   · ON: 공을 잡고 1/2/3/홈 송구 버튼을 누르면 실시간 조준 시간(36차: 리그별 2.00 / 1.55 / 1.20초) 동안 게임 타임스케일 ×0.16 슬로우 모션
//     → 베이스 위 레티클(골드 존=완벽 / GOOD 링 / OK 링 / 바깥=벗어남) 위에서 조이스틱·방향키·마우스로 조준점을 움직이고
//     송구 버튼을 다시 누르거나 시간이 끝나면 조준 정확도에 따라 송구 구속·정확도 반영(완벽=레이저 · 벗어남=악송구)
//   · OFF: 기존 원터치 즉시 송구 그대로
//   · 24차: 조준 시간·PERFECT/GOOD/OK 존 크기·조준 속도·시작 반경은 전부 rttsDefenseTuning() 의 리그별 값
// ═════════════════════════════════════════════════════════════
const PRECISE_THROW_LS_KEY = "baseball3d_v26_precise_throw";
const PRECISE_THROW_TS = 0.16;           // 36차: ×0.19 → ×0.16 (조준 중 슬로우 모션 여유 소폭 확대 · 수동 확정은 그대로)
const AIM_COMMIT_LOCK = 0.25;            // 43차: 정밀 송구 조준 진입 후 실시간 0.25초 — 실수 더블탭/연타로 바로 발사되지 않게
// 39차: 조준 중 천천히 공을 빼서 백스윙·코킹·던지기 직전까지 — 실제 윈드업 0.42초를 ×0.16 슬로우 모션으로 재생(실시간 약 0.38/초), 릴리스 직전(0.64)에서 멈춘다
const AIM_ARM_DUR = 0.42, AIM_ARM_CAP = 0.64;
// ═════════════════════════════════════════════════════════════
// 51차: 정밀(레이저) 송구 해금 규칙 — 단일 게이트 rttsPreciseThrowEnabled()
//   · 커리어 고교(hs) · KBO(kbo): 무조건 잠김 → 일반 송구만(레이저·정밀 조준·슬로우 모션 0회). 훈련 불가.
//   · 커리어 MLB(mlb) + 미해금: 잠김 → 훈련 탭 '정밀(레이저) 송구' 훈련 3회(preciseTrain 0→3 · 훈련 기회 -1/회)로 해금
//   · 커리어 MLB + 해금(preciseUnlocked || preciseTrain >= 3): S.preciseThrow 토글대로 동작
//   · 비커리어(!S.careerOn · '바로 한 판'): 기존 S.preciseThrow ON/OFF 토글 그대로(0-diff)
//   · 저장값 S.preciseThrow 자체는 절대 덮어쓰지 않는다 — 잠김은 게이트로만 막아 MLB 해금 시 저장값 그대로 부활
// ═════════════════════════════════════════════════════════════
const PRECISE_TRAIN_NEED = 3;
function rttsPreciseState() {
  if (!(S.careerOn && S.career && S.career.league)) return { locked: false, league: "quick", train: PRECISE_TRAIN_NEED, need: PRECISE_TRAIN_NEED, unlocked: true, canTrain: false, why: "" };
  const lg = S.career.league;
  const train = clamp(Math.floor(Number(S.career.preciseTrain) || 0), 0, PRECISE_TRAIN_NEED);
  const unlocked = !!(S.career.preciseUnlocked || train >= PRECISE_TRAIN_NEED);
  if (unlocked) return { locked: false, league: lg, train: PRECISE_TRAIN_NEED, need: PRECISE_TRAIN_NEED, unlocked: true, canTrain: false, why: "" };   // 85차(v0.82): 스킬 트리 「정밀 레이저 송구」 노드(d_laser) 해금 — 리그 무관 잠금 해제
  return { locked: true, league: lg, train: train, need: PRECISE_TRAIN_NEED, unlocked: false, canTrain: false, why: "스킬 트리 「정밀 레이저 송구」 노드로 해금하세요" };
}
function rttsPreciseThrowEnabled() {
  const st = rttsPreciseState();
  if (st.locked) return false;
  return !!S.preciseThrow;
}
function preciseThrowLoad() {
  try { const v = localStorage.getItem(PRECISE_THROW_LS_KEY); S.preciseThrow = (v !== "0"); } catch (e) { S.preciseThrow = true; }
  preciseThrowSyncUI();
  return S.preciseThrow;
}
let _ptUiKey = "";
function preciseThrowSyncUI() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  const on = !!S.preciseThrow;
  const st = rttsPreciseState();   // 51차: 커리어 고교·KBO·MLB 미해금이면 🔒 잠김 표시(토글 무시는 클릭 핸들러 + 게이트가 담당)
  const key = (on ? "1" : "0") + "|" + (st.locked ? ("L:" + st.league + ":" + st.train) : "ok");
  if (key === _ptUiKey) return;
  _ptUiKey = key;
  document.querySelectorAll("#set-precise-throw button").forEach((b) => b.classList.toggle("active", (b.dataset.p === "1") === on));
  const tog = document.getElementById("rtts-precise-toggle");
  if (tog) {
    if (st.locked) { tog.textContent = "🔒 정밀 송구 (MLB 훈련)"; tog.classList.add("off"); tog.classList.add("locked"); if (tog.setAttribute) tog.setAttribute("aria-disabled", "true"); }
    else { tog.textContent = "🎯 정밀 송구 " + (on ? "ON" : "OFF"); tog.classList.toggle("off", !on); tog.classList.remove("locked"); if (tog.removeAttribute) tog.removeAttribute("aria-disabled"); }
  }
}
function preciseThrowSet(on) {
  S.preciseThrow = !!on;
  try { localStorage.setItem(PRECISE_THROW_LS_KEY, S.preciseThrow ? "1" : "0"); } catch (e) {}
  if (!rttsPreciseThrowEnabled() && S.rttsAim) rttsAimCancel();   // 51차: 꺼짐 또는 잠김 상태로 바뀌면 진행 중 조준 취소
  preciseThrowSyncUI();
  return S.preciseThrow;
}
function rttsAimBegin(base, fromAir, ground, extra) {
  if (!rttsPreciseThrowEnabled()) return false;   // 51차: 정밀 송구 해금 게이트 — 모든 조준 진입 경로의 최종 관문
  const play = S.play; if (!play || play.ended) return false;
  const _dt = rttsDefenseTuning();
  const r0 = _dt.startR0 + Math.random() * (_dt.startR1 - _dt.startR0);   // 43차: 시작 조준점은 바깥 가장자리(무작위 방향 · 고교 0.92~1.08 · KBO 0.95~1.12 · MLB 0.98~1.14)
  const a0 = Math.random() * Math.PI * 2;
  extra = extra || {};
  S.rttsAim = { base: base, t: 0, dur: _dt.aimDur, ax: Math.cos(a0) * r0, ay: Math.sin(a0) * r0, fromAir: !!fromAir, ground: !!ground,
    fromGetup: !!extra.fromGetup, kneelThrow: !!extra.kneelThrow, getupReady: (extra.getupReady != null) ? !!extra.getupReady : true, arm: 0 };   // 30차: 기상 중 정밀 송구 플래그 · 39차: arm = 조준 중 천천히 재생하는 송구 준비 동작 진행도(0~0.64)
  S.timeScale = PRECISE_THROW_TS;
  S.preciseFx = null; S.preciseImpact = null;   // 21차: 새 조준 시작 — 이전 확정/임팩트 피드백 정리
  // 21차: 조준 시작 토스트는 생략 — 레티클 안내 배지·비네트·슬로모션이 이미 진입을 알려줌(작은 화면에서 레티클과 겹침 방지)
  if (typeof playSound === "function") playSound("tick");
  return true;
}
function rttsAimCancel() {
  if (S.rttsAim) { S.rttsAim = null; }
  S.timeScale = 1;
}
function rttsAimVec() {
  // 조이스틱(화면 x 오른쪽 · y 아래쪽) + 방향키/WASD(화면 기준 2D) — 역입력(뒤로 뛰는 중)도 그대로가 화면 기준
  const k = S.rttsKeys || {}, j = S.rttsJoy || { x: 0, y: 0 };
  let ix = ((k.KeyD || k.ArrowRight) ? 1 : 0) - ((k.KeyA || k.ArrowLeft) ? 1 : 0) + (j.x || 0);
  let iy = ((k.KeyS || k.ArrowDown) ? 1 : 0) - ((k.KeyW || k.ArrowUp) ? 1 : 0) + (j.y || 0);
  const m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; }
  return { x: ix, y: iy };
}
function rttsAimGradeOf(r) {
  // 36차: 조준 반경(0~1.15) → 등급. 존 경계는 리그별 rttsDefenseTuning() — 고교 0.38/0.76/1.02 · KBO 0.32/0.68/0.95 · MLB 0.25/0.60/0.88
  const T = rttsDefenseTuning();
  const rr = r * ((typeof careerArchThrowAcc === "function") ? careerArchThrowAcc() : 1) * ((typeof careerSkillThrowAccMul === "function") ? careerSkillThrowAccMul() : 1);   // 83차: ironglove 「철벽 반응」 정밀 송구 정확 +3% (조준 반경 ×0.97 · 커리어 야수 한정) · 87차: d_fld_gold 「철벽 레이저」 송구 정확 +10% (조준 반경 ×0.90)
  return rr <= T.perfect ? "perfect" : (rr <= T.good ? "good" : (rr <= T.ok ? "ok" : "miss"));
}
function rttsAimAccuracy(am) {
  const T = rttsDefenseTuning();
  const r = Math.hypot(am.ax, am.ay);
  const rEff = r * ((typeof careerArchThrowAcc === "function") ? careerArchThrowAcc() : 1) * ((typeof careerSkillThrowAccMul === "function") ? careerSkillThrowAccMul() : 1);   // 83차: ironglove 「철벽 반응」 송구 정확 +3% · 87차: d_fld_gold 「철벽 레이저」 송구 정확 +10%
  const grade = rttsAimGradeOf(r);
  const accFloor = T.perfect * 0.6;                               // 60점 만점 시작점(고교 0.228 · KBO 0.192 · MLB 0.150)
  const acc = clamp(1 - (rEff - accFloor) / (1.15 - accFloor), 0.05, 1);
  return { r: r, grade: grade, acc: acc };
}
function rttsAimTick(rawDt) {
  const am = S.rttsAim; if (!am) return;
  // 31차: 조준 중 플레이가 먼저 끝나면(주자가 1루/홈을 먼저 밟아 세이프 등) 슬로우 해제 + 조준 취소 — 늦게 맞추면 자연히 세이프!
  const plA = S.play;
  if (S.phase !== "play" || !plA || plA.ended || plA.kind !== "hit" || plA.holder !== rttsMyIdx()) { rttsAimCancel(); return; }
  am.t += rawDt;
  // 30차: 기상 중 정밀 송구 — 선수는 실시간(rawDt)으로 일어난다 (슬로우 모션에 끌려가지 않게)
  //   · kneelThrow 해금 시에는 무릎 자세 고정(rttsBeginGetupPreciseAim 에서 gu=0 으로 설정)
  if (am.fromGetup && !am.kneelThrow) {
    const me = rttsEntity();
    if (me) {
      if ((me.diveT || 0) > 0) { me.diveT = 0; me._diveRecover = 1; }
      if ((me._rttsGetUp || 0) > 0) {
        me._rttsGetUp = Math.max(0, me._rttsGetUp - rawDt);
        if (me._rttsGetUp <= 0) S.rttsWasDiving = false;
      }
    }
  }
  // 39차: 조준 중 천천히 송구 준비 동작(가슴 gather → 공 빼기 → 백스윙·코킹 → 던지기 직전) — 위치 이동 없이 자세만 재생
  //   · 기상 중 정밀 송구는 일어선 뒤부터, 앉아서 송구(kneelThrow)는 전용 무릎 송구 포즈를 쓰므로 진행 안 함
  const meArm = rttsEntity();
  const getupGoing = !!(am.fromGetup && !am.kneelThrow && meArm && (meArm._rttsGetUp || 0) > 0);
  if (!getupGoing && !am.kneelThrow) am.arm = Math.min(AIM_ARM_CAP, (am.arm || 0) + rawDt * PRECISE_THROW_TS / AIM_ARM_DUR);
  const v = rttsAimVec();
  if (v.x || v.y) {
    const spd = rttsDefenseTuning().aimSpeed;   // 36차: 리그별 조준 민감도(고교 0.95 완화 · KBO 1.12 · MLB 1.32)
    am.ax += v.x * spd * rawDt;
    am.ay += v.y * spd * rawDt;
    const r = Math.hypot(am.ax, am.ay);
    if (r > 1.15) { am.ax *= 1.15 / r; am.ay *= 1.15 / r; }
  }
  // 21차: 조준 진입과 동시에 카메라를 1.8° 미세 줌인(실시간 0.22초 램프 — 슬로우 모션에 끌려가지 않게 rawDt 사용)
  const ck = (S.aimCamK || 0) + rawDt / 0.22;
  S.aimCamK = ck >= 1 ? 1 : ck;
  if (S.timeScale !== PRECISE_THROW_TS) S.timeScale = PRECISE_THROW_TS;
  // 31차: 자동 발사(타이머 자동 확정) 폐지 — 조준점을 가운데 맞춘 뒤 유저가 직접 클릭/탭/Space/Enter/베이스 버튼으로 발사한다.
  //   오래 끌면 슬로우 중에도 타자주자가 계속 달려(타임스케일 × dt) 베이스를 먼저 밟는다 → 세이프.
}
function rttsAimCommit(force) {
  const am = S.rttsAim; if (!am) return false;
  // 43차: 조준 진입 직후 AIM_COMMIT_LOCK(0.25초 실시간) 동안은 확정 무시 — 송구 버튼/화면/Space 연타(더블탭)로 바로 발사되던 버그 방지
  if (!force && am.t < AIM_COMMIT_LOCK) return false;
  const ctr = (typeof rttsAimCenter === "function") ? rttsAimCenter({ x: 0, y: 0 }) : null;
  const ac = rttsAimAccuracy(am);
  // 21차: 확정 순간 플래시 + 링 수축 펄스 + LASER!/GOOD/WILD! 배지 (조준 UI 가 사라진 뒤에도 그 자리에서 재생)
  S.preciseFx = { t: 0, dur: 0.66, grade: ac.grade, hit: ac.r, base: am.base, cx: ctr ? ctr.x : W * 0.5, cy: ctr ? ctr.y : H * 0.48, R: ctr ? ctr.R : rttsAimRmax(), clamped: !!(ctr && ctr.clamped), rawX: ctr ? ctr.rawX : W * 0.5, rawY: ctr ? ctr.rawY : H * 0.48 };
  S.rttsAim = null; S.timeScale = 1;
  const play = S.play;
  if (!play || play.ended || play.holder !== rttsMyIdx()) return;
  // 31차: 확정 순간 팝업 배지(LASER!/GOOD!/WILD!)·문구 토스트 제거 — 공 궤적·속도·정확도 자체로 느끼게. (발사 토스트는 rttsStartThrow 의 작은 "송구 → N루" 하나만)
  if (typeof playSound === "function") playSound(ac.grade === "miss" ? "boo" : "tick");
  // 30차: 기상 중 정밀 송구 확정 — 일어선 반동(fromGetup) 또는 앉은 자세(kneelThrow) 플래그 그대로 레이저 송구 발사
  if (am.fromGetup) {
    const me = rttsEntity();
    if (me) { if ((me.diveT || 0) > 0) { me.diveT = 0; me._diveRecover = 1; } me._rttsGetUp = 0; }
    S.rttsWasDiving = false;
    rttsStartThrow(rttsMyIdx(), am.base, { fromAir: am.fromAir, ground: am.ground, prebuffered: false, pivot: false, fromGetup: true, getupReady: (am.getupReady != null) ? !!am.getupReady : true, kneelThrow: !!am.kneelThrow, aimAcc: ac.acc, aimGrade: ac.grade, aimArm: am.arm || 0 });
    return true;
  }
  // 39차: 조준 중 미리 재생한 송구 준비 동작(aimArm) 지점에서 이어 윈드업 → 릴리스 → 팔로우스루
  rttsStartThrow(rttsMyIdx(), am.base, { fromAir: am.fromAir, ground: am.ground, prebuffered: false, pivot: false, aimAcc: ac.acc, aimGrade: ac.grade, aimArm: am.arm || 0 });
  return true;
}
// 37차: 3D 타깃 존 화면 반경(px) — 모바일 세로/가로 390 → 85.8px(짧은 변의 22%) · 데스크톱 1280×720 → 140px.
//   이전 64*clamp(min/620, 0.82, 1.35) 는 모바일 52.5px·데스크톱 74.3px 로 너무 작았다(사용자 "존나 작아서 안보여").
function rttsAimRmax() { return clamp(Math.min(W, H) * 0.22, 82, 140); }
// 22차: 정밀 송구 카메라 구도 — 내 선수 등 뒤 3/4 어깨너머에서 타겟 베이스를 화면 중앙~상단에 두는 시점 계산.
//   카메라→베이스(레티클 기준 높이 y=1.0) 수평 방향을 시선 축으로 잡아 베이스가 항상 가로 중앙에 오게 하고,
//   세로 위치는 상단 HUD·안내 pill 여백을 피한 뒤(가능하면 화면 46%)에 자동으로 맞춘다.
function rttsAimCamGoal(hx, hz, tx, tz, out) {
  const vw = (typeof W !== "undefined" && W) ? W : 960, vh = (typeof H !== "undefined" && H) ? H : 600;
  const aspect = vw / Math.max(1, vh);
  const isPort = aspect < 0.8, isShort = vh <= 500;
  let dx = tx - hx, dz = tz - hz, D = Math.hypot(dx, dz);
  if (D < 0.6) { dx = -hx; dz = -hz; D = Math.hypot(dx, dz) || 1; }
  const ux = dx / D, uz = dz / D;
  const back = isPort ? 5.4 : (isShort ? 5.0 : 5.3);
  const camY = isPort ? 3.5 : (isShort ? 3.05 : 3.3);
  const side = isPort ? 0.20 : 0.24;   // 등 뒤 3/4 어깨너머(약 11~14°)
  const rx = uz, rz = -ux;            // 진행 방향 오른쪽
  const off = back * Math.tan(side);
  const eye = { x: hx - ux * back + rx * off, z: hz - uz * back + rz * off };
  clampToStadium(eye);
  if (eye.z < -11.5) eye.z = -11.5;
  // 카메라 → 베이스(레티클 기준점 y=1.0) 수평 방향을 시선 축으로 → 베이스가 가로 정중앙
  const bx = tx - eye.x, bz = tz - eye.z, Dh = Math.hypot(bx, bz) || 1;
  const dirX = bx / Dh, dirZ = bz / Dh;
  const fov = isPort ? 52 : (isShort ? 50 : 48);
  // 세로: 상단 HUD·안내 pill(위)·하단 pill 여백을 피한 화면 y(px) — 가능하면 46% 높이
  const R = rttsAimRmax();
  const topSafe = (typeof aimSafeTop === "function") ? aimSafeTop() : 0;
  const mT = Math.max(R * 1.27 + 44, topSafe + R * 1.27 + 36);
  const mB = R * 1.27 + 38;
  const yPx = clamp(vh * 0.46, mT + 3, Math.max(mT + 3, vh - mB - 3));
  const yf = yPx / vh;
  const halfF = Math.tan(fov * Math.PI / 360);
  const NDCy = 1 - 2 * yf;
  const depB = Math.atan2(camY - 1.0, Dh);
  const depA = depB + Math.atan(NDCy * halfF);
  const L = clamp(Dh * 0.55, 6, 30);
  const lookY = camY - L * Math.tan(depA);
  out.px = eye.x; out.py = camY; out.pz = eye.z;
  out.tx = eye.x + dirX * L; out.ty = lookY; out.tz = eye.z + dirZ * L;
  out.fov = fov;
  return out;
}
// 21차: 화면 상단 HUD(.top-ui)가 차지하는 높이 — 레티클과 위쪽 안내 텍스트가 HUD 에 가리지 않게 예약(0.3초 캐시)
let _aimSafeTopKey = "", _aimSafeTopVal = 0, _aimSafeTopAt = 0;
function aimSafeTop() {
  const tnow = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  const key = W + "x" + H;
  if (_aimSafeTopKey === key && (tnow - _aimSafeTopAt) < 300) return _aimSafeTopVal;
  let v = 0;
  try {
    const sels = [".top-ui", ".top-extra", ".rtts-bar"];
    for (let i = 0; i < sels.length; i++) {
      const el = (typeof document !== "undefined" && document.querySelector) ? document.querySelector(sels[i]) : null;
      if (el && el.getBoundingClientRect) { const r = el.getBoundingClientRect(); if (r && r.height > 0 && r.bottom > v && r.width > 60) v = Math.min(H * 0.42, r.bottom); }
    }
  } catch (e) {}
  _aimSafeTopKey = key; _aimSafeTopVal = v; _aimSafeTopAt = tnow;
  return v;
}
// ═════════════════════════════════════════════════════════════
// 31차: 캐주얼 3D 정밀 송구 타깃 존 — 타겟 베이스 위(가슴 높이 y≈1.16m)에 실제로 떠 있는 반투명 3D 원판
//   · 브랜드: 카메라를 향하되 살짝 기울어(원근 타원) 입체감 · 조준점(ax, ay)은 이 3D 평면 위 좌표
//   · 화면 픽셀 반경은 늘 비슷하게(Rpx = rttsAimRmax) 보이도록 현재 거리의 px/m 로 세계 반지름 Rw 를 역산
// ═════════════════════════════════════════════════════════════
const AIM_ZONE_Y = 1.34;
const AIM_ZONE_TILT = 0.24;
function rttsAimZoneFrame() {
  const am = S.rttsAim; if (!am) return null;
  const tb = basePos(am.base);
  const C = { x: tb.x, y: AIM_ZONE_Y, z: tb.z };
  const ctrS = (typeof projectToScreen === "function") ? projectToScreen(C.x, C.y, C.z, { x: 0, y: 0 }) : null;
  const sx = ctrS ? ctrS.x : W * 0.5, sy = ctrS ? ctrS.y : H * 0.48;
  // 화면 기준 오른쪽(rv)·위(uv) 축을 시뮬 좌표로 — 카메라 월드 행렬에서 얻고, 화면 투영 이동 방향으로 부호를 확인
  let rv = { x: 1, y: 0, z: 0 }, uv = { x: 0, y: 1, z: 0 };
  if (camera3 && camera3.matrixWorld && typeof projectToScreen === "function") {
    const e = camera3.matrixWorld.elements;
    rv = { x: -e[0], y: e[1], z: e[2] };
    uv = { x: -e[4], y: e[5], z: e[6] };
    const pr = projectToScreen(C.x + rv.x, C.y + rv.y, C.z + rv.z, { x: 0, y: 0 });
    if (pr && pr.x < sx) { rv.x = -rv.x; rv.y = -rv.y; rv.z = -rv.z; }
    const pu = projectToScreen(C.x + uv.x, C.y + uv.y, C.z + uv.z, { x: 0, y: 0 });
    if (pu && pu.y > sy) { uv.x = -uv.x; uv.y = -uv.y; uv.z = -uv.z; }
  }
  // 3D 입체감: 법선(카메라 방향)을 화면 오른쪽으로 살짝 기울여 원판이 살짝 돌아간 타원으로 보이게
  let nv = { x: 0, y: 0, z: 1 };
  if (camera3) {
    nv.x = -camera3.position.x - C.x; nv.y = camera3.position.y - C.y; nv.z = camera3.position.z - C.z;
    let l = Math.hypot(nv.x, nv.y, nv.z) || 1; nv.x /= l; nv.y /= l; nv.z /= l;
    nv.x += rv.x * AIM_ZONE_TILT; nv.y += rv.y * AIM_ZONE_TILT; nv.z += rv.z * AIM_ZONE_TILT;
    l = Math.hypot(nv.x, nv.y, nv.z) || 1; nv.x /= l; nv.y /= l; nv.z /= l;
  }
  // rv·uv 를 법선에 직교화(정규화)
  let d = rv.x * nv.x + rv.y * nv.y + rv.z * nv.z;
  rv = { x: rv.x - nv.x * d, y: rv.y - nv.y * d, z: rv.z - nv.z * d };
  let rl = Math.hypot(rv.x, rv.y, rv.z) || 1; rv.x /= rl; rv.y /= rl; rv.z /= rl;
  d = uv.x * nv.x + uv.y * nv.y + uv.z * nv.z;
  uv = { x: uv.x - nv.x * d, y: uv.y - nv.y * d, z: uv.z - nv.z * d };
  const ul = Math.hypot(uv.x, uv.y, uv.z) || 1; uv.x /= ul; uv.y /= ul; uv.z /= ul;
  // 1m 당 화면 픽셀(현재 카메라·거리) → 화면 반경 Rpx 와 같은 크기로 보이는 세계 반지름 Rw
  const Rpx = rttsAimRmax();
  let pxPerM = 30;
  if (typeof projectToScreen === "function") {
    const p1 = projectToScreen(C.x + rv.x, C.y + rv.y, C.z + rv.z, { x: 0, y: 0 });
    if (p1) pxPerM = Math.hypot(p1.x - sx, p1.y - sy);
  }
  if (!(pxPerM > 0.5)) pxPerM = 30;
  // 37차: 원거리 송구(SS→1B · 3B→1B · CF→Home …)에서도 화면 반경이 Rpx 그대로 유지되게 상한을 1.65 → 26m 로 대폭 해제.
  //   (존 메시는 depthTest off 가산 오버레이라 세계 크기가 커도 화면에는 항상 같은 크기의 타깃으로 보인다 — 1.65m 캡 때문에 원거리에서 점처럼 작아졌다)
  const Rw = clamp(Rpx / pxPerM, 0.40, 26);
  const Rp = Rw * pxPerM;
  return { C: C, rv: rv, uv: uv, nv: nv, sx: sx, sy: sy, Rpx: Rp, Rw: Rw, pxPerM: pxPerM };
}
// 정밀 송구 존 중심(화면 좌표) — 3D 존 중심을 투영하고, 안내 텍스트가 화면 밖으로 잘리지 않게만 클램프
function rttsAimCenter(out) {
  const am = S.rttsAim; if (!am) return null;
  const fr = rttsAimZoneFrame(); if (!fr) return null;
  const R = fr.Rpx;
  const C = { x: 0, y: 0, R: R };
  C.x = fr.sx; C.y = fr.sy;
  const topSafe = (typeof aimSafeTop === "function") ? aimSafeTop() : 0;
  const mL = R * 1.08 + 20, mR = R * 1.08 + 20, mB = R * 1.08 + 30;
  const mT = Math.max(R * 1.08 + 34, topSafe + R * 1.08 + 26);
  C.rawX = C.x; C.rawY = C.y;
  C.x = clamp(C.x, mL, Math.max(mL, W - mR)); C.y = clamp(C.y, mT, Math.max(mT, H - mB));
  C.clamped = Math.abs(C.x - C.rawX) > 0.5 || Math.abs(C.y - C.rawY) > 0.5;
  return C;
}
function rttsAimPointer(e) {
  const am = S.rttsAim; if (!am || !e) return;
  try {
    const fr = rttsAimZoneFrame(); if (!fr) return;
    am.ax = clamp((e.clientX - fr.sx) / fr.Rpx, -1.15, 1.15);
    am.ay = clamp((e.clientY - fr.sy) / fr.Rpx, -1.15, 1.15);
  } catch (err) {}
}

// ── 11차: RTTS — 공을 쥔 내 선수가 직접 베이스를 밟으면 그 자리에서 포스 아웃 ──
//   · 전에는 hold 상태에서 조이스틱이 잠겨 송구 버튼만 눌러야 했다 → 이제 달려서 1·2·3루/홈을 직접 밟는다.
//   · 판정 대상은 '아직 베이스에 닿지 않은 강제 진루 주자'뿐(비포스 주자는 태그 플레이 — 기존 송구 판정 그대로).
//   · 65차 확인: 직접 밟는 포스도 송구 판정(isForceOutAt)과 같은 규칙 — 주자가 향하는 베이스가 바로 그 다음 베이스(r.orig === tb - 1)이고
//     타구 시점 강제 진루(forced[tb - 2])일 때만 아웃. 1루가 빈 2루 주자의 3루·3루 단독 주자의 홈 등 비포스 주자는 직접 밟아도 아웃되지 않는다.
//     타자주자가 1루에서 이미 아웃되면(play.batterOut) 뒤 주자들의 포스도 풀린다.
//   · 공이 먼저 베이스에 닿았으면 아웃(타자주자는 1루, 1루 주자는 2루 …). 동시에 닿으면 세이프(기존 근접 판정과 같은 룰).
const RTTS_BAG_STEP_R = 0.95;   // 베이스 밟기 판정 반경(m) — 발이 베이스에 닿는 거리
function rttsHoldBagOut(play) {
  if (!play || play.ended || play.kind !== "hit" || play.stage !== "hold" || S.mode !== "rtts" || S.phase !== "play") return false;
  const my = rttsMyIdx();
  if (play.holder !== my) return false;
  const me = rttsEntity(); if (!me) return false;
  const forced = play.forcedAtPlay || [false, false, false];
  for (let tb = 1; tb <= 4; tb++) {
    const bp = tb === 4 ? HOME_POS : BASE_POS[tb];
    if (Math.hypot(me.x - bp.x, me.z - bp.z) > RTTS_BAG_STEP_R) continue;
    let outR = null;
    for (let i = 0; i < S.runners.length; i++) {
      const r = S.runners[i];
      if (r.state !== "run" || r.cur >= tb || (r.dest || 0) < tb) continue;
      if (tb === 1) { if (!r.isBatter) continue; }
      else if (play.batterOut || !(r.orig === tb - 1 && forced[tb - 2])) continue;   // 65차: 포스는 바로 다음 베이스·강제 진루일 때만(비포스 주자는 태그 아웃 — 직접 밟기로는 아웃 불가)
      outR = r; break;
    }
    if (!outR) continue;
    outR.state = "out"; outR.outAt = tb; outR.outT = 0;
    S.outs++;
    if (outR.isBatter) play.batterOut = true;
    play.rttsBagOut = tb;
    const isBr = outR.isBatter;
    const posTxt = my === 7 ? "투수" : commPos(my);
    showCallout(isBr ? "아웃!" : "포스 아웃!", baseName(tb) + " 직접 밟고 아웃!", "#ff6b6b", 720);
    commSay(isBr ? `아웃! ${posTxt}가 1루 베이스를 직접 밟아 잡아냅니다! ${S.outs}아웃.` : `포스 아웃! ${posTxt}가 ${baseName(tb)} 베이스를 직접 밟아 잡아냅니다! ${S.outs}아웃.`, "out");
    rttsStat("po");
    rttsShowToast(isBr ? "1루 밟고 아웃!" : baseName(tb) + " 밟고 포스 아웃!", "gold");
    playSound("out"); buzz(isBr ? 22 : [26, 20, 40]);
    S.shake = Math.max(S.shake, 3.6);
    updateHUD();
    return true;
  }
  return false;
}
function rttsRegisterError(play) {
  if (!play || play.rttsErr) return;
  play.rttsErr = true;
  if (S.rttsStats) S.rttsStats.errors++;
  if (typeof careerXpEvent === "function") careerXpEvent("error_drop");   // 20차: 포구 실책 → 수비·어개 소폭↓
  showCallout("에러 (놓침)", "타구를 놓쳤습니다", "#ff6b6b", 950);
  rttsShowToast("에러 (놓침)", "red");
  if (typeof playSound === "function") playSound("boo");
  markHUD();
}
function rttsEndPlayHook(play) {
  if (!play || play.kind !== "hit") return;
  // 69차: 투수(P)에게는 '놓침' 실책을 찍지 않는다(안전 가드 — 투수가 직접 잡아 던진 뒤의 악송구는 fielding-play 의 throwMiss 경로 그대로 유지)
  if (S.rttsPos !== "P" && play.rttsNear && !play.rttsTouched && !play.rttsErr && !play.rttsPivot && !play.hr && !play.caught && !play.foulFlyOut && !play.foul && !play.foulContact) rttsRegisterError(play);
}
function rttsThrowOutcomeFx(play, outRunner, safeRunner) {
  if (!play || !(play.rttsUserThrow || play.rttsTouched)) return;
  const outsInPlay = S.outs - play.outsBefore;
  if (outRunner) {
    S.shake = Math.max(S.shake, outsInPlay >= 2 ? 6.2 : 4.2);
    buzz(outsInPlay >= 2 ? [30, 25, 45] : 24);
    hitStop = Math.max(hitStop, 0.03);
    if (outsInPlay >= 2 && !play.rttsDpCounted) {
      play.rttsDpCounted = true;
      rttsStat("dp");
      rttsShowToast(play.rttsAssist && play.holder === rttsMyIdx() ? "외야 보살! 아웃!" : "병살 참여!", "cyan");
    } else if (outsInPlay === 1) {
      const _ofA = play.rttsAssist && play.holder === rttsMyIdx();
      rttsShowToast(_ofA ? "외야 보살! 아웃!" : "아웃!", _ofA ? "cyan" : "gold");
    }
  } else if (safeRunner) {
    S.shake = Math.max(S.shake, 1.8);
  }
}
function rttsSkip() {
  if (S.mode !== "rtts" || S.paused) return;
  if (S.phase !== "play" || !S.play || S.play.ended || S.play.kind !== "hit") return;
  hardResolvePlay();
  if (S.phase === "dead") {
    S.timers = [];
    afterPlay();
    rttsShowToast("다음 타자 ⏭", "gold");
    updateHUD();
  }
}

// ── 월드(마커) + 3인칭 카메라 ──
function syncRttsWorld(now, dt) {
  if (!ENG.rttsMarker) return;
  const play = S.play, b = S.ball;
  let show = false, mx = 0, mz = 0, hot = false;
  let outerShow = false, outerK = 0, outerAir = false;
  // 3차: 병살 피벗 — 2루 커버 마커
  const pvCtl = !!(S.mode === "rtts" && S.phase === "play" && play && play.rttsPivot && !play.rttsPivot.received && !play.rttsPivot.done && !play.ended);
  if (pvCtl) {
    show = true; hot = true; mx = BASE_POS[2].x; mz = BASE_POS[2].z;
  } else if (S.mode === "rtts" && S.phase === "play" && play && play.kind === "hit" && !play.ended && !play.foul && !play.foulContact && (play.stage === "air" || play.stage === "ground")) {
    const ent = rttsEntity();
    const pnt = rttsPredictPoint();
    if (ent && pnt) {
      const idx = rttsMyIdx();
      const range = idx === 7 ? 12 : (idx === -2 ? 13 : (idx >= 4 && idx <= 6 ? 22 : 14));
      const near = Math.hypot(ent.x - pnt.x, ent.z - pnt.z) <= range;
      const mine = play.chaserIdx === idx || (idx === 7 && play.chaserIdx === 7) || (idx === -2 && play.chaserIdx === -2);
      if (near || mine) {
        show = true; mx = pnt.x; mz = pnt.z;
        hot = pnt.air ? (pnt.t <= 1.8) : (pnt.t <= 1.2);
        // 3차 동적 타겟 링: 공중은 남은 체공 시간(pnt.t)에 맞춰 정확히, 땅볼은 포구 추천 지점을 은은하게 안내
        outerShow = true; outerAir = !!pnt.air;
        outerK = clamp(1 - pnt.t / (pnt.air ? 2.6 : 1.5), 0, 1);
      }
    }
  }
  const m = ENG.rttsMarker;
  m.visible = show;
  const ringPulse = Math.sin(S.t * 7.0);
  if (show) {
    const pulse = 1 + ringPulse * 0.055;
    m.position.set(mx, 0.045, mz);
    m.scale.set(pulse, pulse, 1);
    if (pvCtl) {
      m.material.color.setHex(0xffd166);
      m.material.opacity = 0.82 + ringPulse * 0.12;
    } else if (outerShow) {
      // 안쪽 링: 가까워질수록 선명해진다
      const rIn = lerp(0.72, 1.0, outerK), gIn = lerp(0.90, 0.82, outerK), bIn = lerp(1.0, 0.42, outerK);
      m.material.color.setRGB(rIn, gIn, bIn);
      m.material.opacity = (outerAir ? 0.36 + 0.54 * outerK : 0.30 + 0.34 * outerK) + ringPulse * 0.08;
    } else {
      m.material.color.setHex(hot ? 0xffd166 : 0xffffff);
      m.material.opacity = (hot ? 0.78 : 0.62) + ringPulse * 0.12;
    }
  }
  const ro = ENG.rttsRingOuter;
  if (ro) {
    ro.visible = outerShow && !pvCtl;
    if (ro.visible) {
      // 바깥 원: 공중은 남은 체공 시간에 비례해(0.62/s) 안쪽으로 조여 들고, 땅볼은 완만하게(0.34/s) 은은하게
      const toGo = outerAir ? (1 - outerK) * 2.6 : (1 - outerK) * 1.5;
      const sc = 1.04 + (outerAir ? toGo * 0.62 : toGo * 0.34);
      ro.position.set(mx, 0.040, mz);
      ro.scale.set(sc, sc, 1);
      const rO = lerp(0.62, 1.0, outerK), gO = lerp(0.88, 0.82, outerK), bO = lerp(1.0, 0.38, outerK);
      ro.material.color.setRGB(rO, gO, bO);
      ro.material.opacity = outerAir ? (0.26 + 0.56 * outerK) : (0.20 + 0.30 * outerK);
    }
  }
  // 내 선수 발밑 식별 링(골드·얇게·은은하게) — 혼전/외야 이동 중에도 내 선수가 한눈에
  const sr = ENG.rttsSelfRing;
  if (sr) {
    const me = rttsEntity();
    const showSelf = !!(me && !S.gameOver && S.half === "top");   // 7차: 하이라이트 경기 말(공격·시뮬)에는 내 수비수 링 숨김
    sr.visible = showSelf;
    if (showSelf) {
      const pu = 1 + Math.sin(S.t * 3.4) * 0.04;
      sr.position.set(me.x, 0.04, me.z);
      sr.scale.set(pu, pu, 1);
      sr.material.opacity = 0.46 + Math.sin(S.t * 3.4) * 0.10;
    }
  }
}
// ── 13차: RTTS 수비 카메라 수동 드래그 회전 ──
//   기본은 기존 자동 추적 카메라(ofFly The Show 스타일 포함) 100% 그대로. 빈 캔버스 영역을 터치(모바일)·마우스(PC)로
//   드래그하면 자동 카메라 위에 yaw(좌우 무제한)·pitch(상하 소폭 클램프) 오프셋을 공전으로 얹는다.
//   조이스틱·송구·다이빙 버튼은 각자 다른 요소 + pointerId 분리라 서로 간섭하지 않는다 (캔버스 위에서 시작한 포인터만 추적).
//   · 70차: 공전 피벗을 시선 목표(공·홈) → '내 선수(캐릭터)' 로 변경(사용자 "그 화면 돌릴때 내 캐릭터 기준으로 돌아가게 해줄래 좀 불편하네").
//     카메라와 시선 목표를 피벗 (내 선수 x·z, 높이 1.15m) 주위로 같은 각도로 강체 회전 → 내 선수가 화면 제자리에 고정된다.
const rttsCamDrag = { yaw: 0, pitch: 0, pid: null, lastX: 0, lastY: 0, active: false, holdT: 0, playRef: null };
const RTTS_CAM_HOLD = 2.1;        // 드래그를 놓은 뒤 수동 시선을 유지하는 시간(초)
const RTTS_CAM_PITCH_MAX = 0.36;  // 상하 오프셋 클램프(rad ≈ ±20.6°)
const RTTS_CAM_RETURN = 2.8;      // 자동 추적으로 돌아오는 감쇠 속도(1/s)
function rttsCamDragReset() { rttsCamDrag.yaw = 0; rttsCamDrag.pitch = 0; rttsCamDrag.pid = null; rttsCamDrag.active = false; rttsCamDrag.holdT = 0; rttsCamDrag.playRef = null; }
function rttsCamDragAllowed() {
  if (S.mode !== "rtts" || S.paused || titleActive) return false;
  if (S.rttsAim) return false;   // 22차: 정밀 송구 조준 중에는 카메라가 타겟 베이스를 자동으로 비추므로 수동 드래그 회전을 막는다
  if (typeof document !== "undefined" && document.body && document.body.classList && document.body.classList.contains("hl-skip-on")) return false;
  // RTTS 투수: 조준/게이지 구간의 화면 탭은 기존 투구 입력이라 드래그 회전을 쓰지 않는다
  if (isRttsP() && (S.phase === "aim" || S.phase === "gauge")) return false;
  return true;
}
function rttsCamDragStart(pid, x, y) {
  if (!rttsCamDragAllowed() || rttsCamDrag.pid !== null) return false;
  rttsCamDrag.pid = pid; rttsCamDrag.lastX = x; rttsCamDrag.lastY = y; rttsCamDrag.active = true; rttsCamDrag.holdT = RTTS_CAM_HOLD;
  return true;
}
function rttsCamDragMove(pid, x, y) {
  if (rttsCamDrag.pid === null || pid !== rttsCamDrag.pid) return;
  const dx = x - rttsCamDrag.lastX, dy = y - rttsCamDrag.lastY;
  rttsCamDrag.lastX = x; rttsCamDrag.lastY = y;
  if (!dx && !dy) return;
  const vwCss = (typeof window !== "undefined" && window.innerWidth) ? window.innerWidth : 960;
  const sens = 2.2 / clamp(vwCss, 420, 1200);   // 화면 폭 한 번 ≈ 105~126° 회전
  rttsCamDrag.yaw += dx * sens;                                                      // 오른쪽으로 드래그 → 시선 오른쪽
  rttsCamDrag.pitch = clamp(rttsCamDrag.pitch - dy * sens * 0.62, -RTTS_CAM_PITCH_MAX, RTTS_CAM_PITCH_MAX);   // 위로 드래그 → 위를 봄
  rttsCamDrag.holdT = RTTS_CAM_HOLD;
}
function rttsCamDragEnd(pid) {
  if (rttsCamDrag.pid === null || (pid != null && pid !== rttsCamDrag.pid)) return;
  rttsCamDrag.pid = null; rttsCamDrag.active = false; rttsCamDrag.holdT = RTTS_CAM_HOLD;
}
function rttsCamDragTick(dt) {
  if (S.play !== rttsCamDrag.playRef) {   // 새 타구/플레이가 시작되면 자연 복귀 (스냅 없이 감쇠)
    rttsCamDrag.playRef = S.play;
    if (!rttsCamDrag.active) rttsCamDrag.holdT = 0;
  }
  if (rttsCamDrag.active) return;
  if (rttsCamDrag.holdT > 0) { rttsCamDrag.holdT = Math.max(0, rttsCamDrag.holdT - dt); return; }
  if (Math.abs(rttsCamDrag.yaw) < 0.0005 && Math.abs(rttsCamDrag.pitch) < 0.0005) { rttsCamDrag.yaw = 0; rttsCamDrag.pitch = 0; return; }
  const k = 1 - Math.exp(-dt * RTTS_CAM_RETURN);
  rttsCamDrag.yaw -= rttsCamDrag.yaw * k;
  rttsCamDrag.pitch -= rttsCamDrag.pitch * k;
}
function rttsCamArc() {
  const yaw = rttsCamDrag.yaw, pit = rttsCamDrag.pitch;
  if (!rttsCamDrag.active && Math.abs(yaw) < 0.0005 && Math.abs(pit) < 0.0005) return;
  // 70차: 피벗 = 내 선수(캐릭터). RTTS 현재 내 선수 좌표(투수 S.pitcher · 포수 S.rttsCat · 야수 S.fielders[myIdx]) —
  //   없으면(비정상 상태) 기존처럼 시선 목표 (camGoal.tx, camGoal.ty, camGoal.tz) 로 폴백.
  const me = (typeof rttsEntity === "function") ? rttsEntity() : null;
  const hasMe = !!(me && isFinite(me.x) && isFinite(me.z));
  const ax = hasMe ? me.x : camGoal.tx, az = hasMe ? me.z : camGoal.tz;
  const ay = hasMe ? 1.15 : camGoal.ty;                       // 내 선수 가슴/허리 높이(지면 0 + 1.15m)
  let rpx = camGoal.px - ax, rpy = camGoal.py - ay, rpz = camGoal.pz - az;   // 피벗 → 카메라
  let rtx = camGoal.tx - ax, rty = camGoal.ty - ay, rtz = camGoal.tz - az;   // 피벗 → 시선 목표
  if (yaw !== 0) {
    // (px,pz) 와 (tx,tz) 를 둘 다 내 선수(ax,az) 중심으로 같은 yaw 회전 → 내 선수가 화면에서 제자리 유지!
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const npx = rpx * cy + rpz * sy, npz = -rpx * sy + rpz * cy;
    const ntx = rtx * cy + rtz * sy, ntz = -rtx * sy + rtz * cy;
    rpx = npx; rpz = npz; rtx = ntx; rtz = ntz;
  }
  if (pit !== 0) {
    // 상하 회전도 피벗(내 선수) 중심 강체 회전 — 카메라↔선수 거리 유지, 고도각 phi 를 0.03~1.30rad 로 클램프.
    //   피벗→카메라 수평 방향 h 와 수직(y) 이 이루는 평면에서 카메라·시선 목표를 같은 각도 a 만큼 돌린다.
    const R = Math.hypot(rpx, rpz);
    if (R > 1e-4) {
      const hx = rpx / R, hz = rpz / R;
      const kT = rtx * (-hz) + rtz * hx;                     // 시선 목표의 회전축 성분(불변)
      const sT = rtx * hx + rtz * hz;                        // 시선 목표의 수평 진행 성분
      const phi0 = Math.atan2(rpy, R);
      const a = clamp(phi0 - pit, 0.03, 1.30) - phi0;        // 위로 드래그(pit>0) → 카메라가 내려앉고 위를 본다
      const ca = Math.cos(a), sa = Math.sin(a);
      const sC = R * ca - rpy * sa, uC = R * sa + rpy * ca;
      const sT1 = sT * ca - rty * sa, uT1 = sT * sa + rty * ca;
      rpx = sC * hx; rpz = sC * hz; rpy = uC;
      rtx = sT1 * hx - kT * hz; rtz = sT1 * hz + kT * hx; rty = uT1;
    }
  }
  camGoal.px = ax + rpx; camGoal.py = Math.max(0.35, ay + rpy); camGoal.pz = az + rpz;
  camGoal.tx = ax + rtx; camGoal.ty = ay + rty; camGoal.tz = az + rtz;
}

// 13차: 가로 화면 RTTS 추적 카메라 — 내 선수 발끝·골드 링(발밑 반경 0.5m)이 화면 아래로 잘리지 않게
//   필요한 만큼만 시선 목표를 아래로 내려 하향 피치를 확보한다. (aspect > 1.3 가로 화면에만 적용 — 세로 화면·외야 뜬공 The Show 카메라 무변화)
function rttsWideFeetGuard(hx, hz) {
  const vwG = (typeof W !== "undefined" && W) ? W : 960, vhG = (typeof H !== "undefined" && H) ? H : 600;
  if ((vwG / Math.max(1, vhG)) <= 1.3) return;
  const D = Math.hypot(camGoal.px - hx, camGoal.pz - hz);
  if (D < 1.0 || camGoal.py < 0.4) return;
  const halfF = (camGoal.fov * Math.PI / 180) / 2;
  const thF = Math.atan2(camGoal.py, D);                 // 카메라 → 발끝(지면) 내려보는 각
  const needRel = Math.atan(0.82 * Math.tan(halfF));     // 발끝을 화면 91% 높이에 두는 시선 아래 각도
  const needPitch = clamp(thF - needRel, 0, 0.92);
  const Lh = Math.hypot(camGoal.tx - camGoal.px, camGoal.tz - camGoal.pz);
  if (Lh < 0.5) return;
  const curPitch = Math.atan2(camGoal.py - camGoal.ty, Lh);
  if (needPitch > curPitch) camGoal.ty = camGoal.py - Lh * Math.tan(needPitch);
}

function rttsComputeCameraGoal() {
  const b = S.ball, p = S.play, pos = S.rttsPos;
  const ent = rttsEntity() || { x: 0, z: 0, yaw: 0 };
  const inPlay = S.phase === "play" && p && p.kind === "hit" && !p.ended;
  if (pos === "P" && (!inPlay || pitchHoldNow())) {
    // 22차: 투수 시점 카메라 공용 함수(화면 42%에 ABS 존 · 투구 중 부드러운 푸시인)
    // 79차: 타격 임팩트 홀드(pitchHoldNow) 동안은 맞는 순간·팔로스루를 투수 시점 그대로 보여 준다 (pr=1 — 투구 도달 시점 화각 유지)
    const pr = (S.phase === "pitch" && S.pitchInfo) ? clamp((MOUND_Z - b.z) / (MOUND_Z - PLATE_Z), 0, 1) : (pitchHoldNow() ? 1 : 0);
    pitchCamGoal(pr);
    return;
  }
  if (pos === "C" && !inPlay) {
    const breathe = Math.sin(S.t * 1.3) * 0.010;
    const vwC = (typeof W !== "undefined" && W) ? W : 960, vhC = (typeof H !== "undefined" && H) ? H : 600;
    const portC = (vwC / vhC) < 0.8;
    const eyeX = portC ? 0.34 : 0.74, eyeY = portC ? 1.98 : 2.10, eyeZ = portC ? -3.55 : -3.30;
    const lookY = 1.14, lookZ = portC ? 2.6 : 3.4, baseFov = portC ? 48 : 43;
    camGoal.px = eyeX; camGoal.py = eyeY + breathe; camGoal.pz = eyeZ;
    camGoal.tx = portC ? 0.0 : -0.08; camGoal.ty = lookY; camGoal.tz = lookZ;
    camGoal.fov = baseFov;
    if (S.phase === "pitch" && S.pitchInfo && b.visible) {
      const bk = clamp((MOUND_Z - b.z) / (MOUND_Z - PLATE_Z), 0, 1);
      camGoal.tx = (portC ? 0.0 : -0.08) + b.x * 0.55 * bk; camGoal.ty = lerp(lookY + 0.14, b.y, 0.35 + 0.25 * bk);
      camGoal.fov = baseFov - bk * 2.0;
    }
    return;
  }
  const myIdx = rttsMyIdx();
  const inf = myIdx >= 0 && myIdx <= 3 || myIdx === 7;
  const hx = ent.x || 0, hz = ent.z || 0;
  const vw = (typeof W !== "undefined" && W) ? W : 960, vh = (typeof H !== "undefined" && H) ? H : 600;
  const isPortraitV = (vw / vh) < 0.8;
  const isShortV = vh <= 500;
  const isWideV = !isPortraitV && (vw / Math.max(1, vh)) > 1.3;   // 13차: 가로(폰 가로·데스크톱) — 발끝·골드 링이 잘리지 않게 낮은 구도
  if (!inPlay) {
    // 내 선수 뒤·살짝 위에서 홈/타석 방향을 내려다보는 3인칭 시점 (선수가 컨트롤 패드 위쪽에 보이게 틸트)
    const rH = Math.hypot(hx, hz);
    const homeX = rH > 1.5 ? -hx / rH : 0, homeZ = rH > 1.5 ? -hz / rH : 1;   // 선수→홈 방향
    const back0 = isPortraitV ? (inf ? 4.2 : 5.0) : (isShortV ? (inf ? 4.8 : 6.2) : (inf ? 4.7 : 6.4));
    const hgt0 = isPortraitV ? (inf ? 4.2 : 4.8) : (isShortV ? (inf ? 4.4 : 5.6) : (inf ? 4.3 : 5.8));
    // 13차: 가로 화면(aspect > 1.3)은 카메라 높이를 낮추고(4.3~5.8 → 3.0/3.8) 시선 거리를 줄여 발끝·골드 링까지 여유 있게 담는다.
    //   (세로 화면 구도는 기존 그대로 — isWideV 는 isPortraitV 가 아닐 때만 true)
    const back = isWideV ? (inf ? 5.0 : 6.4) : back0;
    const hgt = isWideV ? (inf ? 3.0 : 3.8) : hgt0;
    const eye = { x: clamp(hx - homeX * back, -70, 70), z: clamp(hz - homeZ * back, -12.5, 98) };
    const lookD = isWideV ? (inf ? 10.5 : 14.0) : (isPortraitV ? (inf ? 5.5 : 8.0) : (isShortV ? (inf ? 8.0 : 11.0) : (inf ? 13.0 : 16.0)));
    // 세로 화면: 조이스틱(왼)과 송구 버튼(오른) 사이 빈 가운데로 내 선수 전신이 보이게 카메라를 옆으로 살짝 비켜 세운다(+ 틸트 미세 상향)
    const pOff = isPortraitV ? 0.26 : 0;
    const pRgtX = homeZ, pRgtZ = -homeX;   // 선수 시선 기준 오른쪽
    camGoal.px = eye.x + pRgtX * pOff; camGoal.py = hgt; camGoal.pz = eye.z + pRgtZ * pOff;
    camGoal.tx = clamp(hx + homeX * lookD, -30, 30) + pRgtX * pOff; camGoal.ty = isPortraitV ? 1.04 : (isWideV ? 1.0 : 1.15); camGoal.tz = Math.max(hz + homeZ * lookD, -2.0) + pRgtZ * pOff;
    camGoal.fov = isPortraitV ? 55 : (isShortV ? 58 : (inf ? 50 : 47));
    if (S.phase === "pitch" && S.pitchInfo && b.visible) {
      const pr = clamp((MOUND_Z - b.z) / (MOUND_Z - PLATE_Z), 0, 1);
      camGoal.tx += b.x * 0.5 * pr;
      camGoal.ty = 1.15 + clamp((b.y - 1.1) * 0.08, -0.1, 0.25);
      camGoal.fov -= 2.0 * Math.sin(pr * Math.PI);
    } else if (S.phase === "windup") {
      camGoal.fov -= 1.2;
    }
    rttsWideFeetGuard(hx, hz);   // 13차: 가로 화면에서 발끝·골드 링이 화면 아래로 잘리면 그만큼만 시선을 내린다
    return;
  }
  const pnt = rttsPredictPoint();
  const isAirStage = !!(p && p.stage === "air");
  let tx, tz, isThrowView = false;
  if (pnt) { tx = pnt.x; tz = pnt.z; }
  else if (p && (p.stage === "windup" || p.stage === "throw")) { const dtp = throwDestPos(p); tx = dtp.x; tz = dtp.z; isThrowView = true; }
  else if (p && (p.stage === "hold" || p.stage === "caught" || p.stage === "after")) { tx = 0; tz = 0.6; }
  else { tx = b.x; tz = b.z; }
  const ddx = tx - hx, ddz = tz - hz; const ddRaw = Math.hypot(ddx, ddz); const dd = Math.max(ddRaw, 0.01);
  const r = Math.hypot(hx, hz) || 1;
  let dirX, dirZ;
  if (pos === "C") {
    if (dd > 0.8) { dirX = -ddx / dd; dirZ = -ddz / dd; } else { dirX = hx / r; dirZ = hz / r; }
    const bl = clamp(dd / 6, 0, 1);
    dirX = lerp(-0.9, dirX, bl); dirZ = lerp(-0.25, dirZ, bl);
  } else if (isThrowView && r > 1.5) {
    // 송구 중: 시선을 목표 베이스(62%)와 홈 방향(38%)의 중간으로 두어 카메라가 크게 돌지 않고 선수와 송구 궤적을 함께 담는다
    const vx0 = 0.62 * (ddx / dd) + 0.38 * (-hx / r), vz0 = 0.62 * (ddz / dd) + 0.38 * (-hz / r);
    const vl = Math.hypot(vx0, vz0) || 1;
    dirX = -vx0 / vl; dirZ = -vz0 / vl;
  } else if (dd > 0.8) { dirX = -ddx / dd; dirZ = -ddz / dd; }
  else { dirX = hx / r; dirZ = hz / r; }
  const dl = Math.hypot(dirX, dirZ) || 1; dirX /= dl; dirZ /= dl;
  const hi = isAirStage ? clamp((b.y - 2) / 18, 0, 1) : 0;   // (외야 뜬공 이외의 플라이) 살짝 뒤·높게 + 화각 확대
  // ── 9차: 외야(LF/CF/RF) 뜬공 전용 — MLB The Show RTTS 스타일 카메라 (기존 FOV 92° 광각 스카이캠·하늘 upTilt 완전 제거) ──
  //   ① 추격: 하늘의 공을 쫓지 않는다. 내 선수 뒤 고정 높이·거리의 차분한 3인칭 지상 시점(FOV 50°)으로
  //      내 선수와 바닥 낙구 예측 링(rttsMarker + 수축하는 rttsRingOuter)에만 집중한다.
  //      내 선수 → 낙구 링 방향이 화면 앞쪽에 놓이도록 그 방향의 뒤에 서되, 방향 변화는 각도 완만 전환(최대 ~430°/s).
  //   ② 포구: 낙구 링 5.5m 이내 도달(distToRing < 5.5) 또는 공이 10m 아래로 하강(b.y < 10)하면
  //      살짝 뒤·위로 부드럽게 줌아웃(FOV 56°) — 떨어지는 공이 글러브로 쏙 들어오는 장면을 조금 멀리서 보여 준다.
  //   ③ 포구 직후: 아래 _ofHand 오비트(약 0.62초)가 기존 송구/hold 시점으로 자연스럽게 돌려 놓는다.
  const isOFpos = pos === "LF" || pos === "CF" || pos === "RF";
  const ofFly = isAirStage && isOFpos && !p.foul && !p.foulContact && !p.hr && p.launch >= 12;
  // ── 14차: 외야 뜬공 포구 줌아웃 카메라 — 얼굴 정면 0% (등 뒤 3/4 어깨너머) ──
  //   예전엔 ck→1 에서 홈 쪽(roomK)으로 카메라를 최대 180° 돌려, 깊은 타구(담장 쪽으로 뛰는 경우)에서
  //   카메라가 선수 정면(단순한 얼굴)을 비췄다. 이제는 내 선수의 시선(달리는 방향 = 내 선수 → 낙구 링)을 기준으로
  //   '등 뒤에서 글러브 쪽 26° 3/4 어깨너머'로만 줌아웃한다 — 등번호·모자·뻗은 글러브와 떨어지는 공이 함께 담긴다.
  if (ofFly) {
    // 20차: 더쇼 RTTS 숄더뷰 재구성 — 선수 등 뒤 어까너머에 바짝 붙어(4.4m→8.2m) 낙구 링과 진행 방향이 화면 앞쪽 중앙에 또렷하게 보이게 한다.
    //   전에는 카메라가 너무 멀고 높아(6.6→10m · 4.6→6.5m) 선수가 작아 보이고 하늘로 뚬아 보였다.
    //   · 추경: 선수 등 뒤에서 글러버 쪽으로 17° 어까너머(OF_SIDE 0.30) · 눈높이 2.9m · 시선은 링 방향 지면 1.05m → 하늘로 끌어올리지 않는다
    //   · 도달/포구 직전: 뒤 3/4(29°)로 부드럽게 줌아웃(뒤 8.2m · 높이 5.2m · FOV 56°) — 떨어지는 공이 글러버로 쏨 들어오는 장면
    const OF_SIDE = 0.30, OF_SIDE_C = 0.50;                             // 추경 어까너머 17° → 포구 순간 등 뒤 3/4 29°
    const dd2 = Math.hypot(ddx, ddz);                                   // 내 선수 → 낙구 링 거리
    const rk = clamp((7.0 - dd2) / 1.5, 0, 1);                          // 링 7.0m → 5.5m 접근
    const dk = b.vy <= 0 ? clamp((12.0 - b.y) / 2.0, 0, 1) : 0;         // 공이 꼭대기를 지나 12m → 10m 하강할 때만 (상승 중 오발동 방지)
    const ckR = Math.max(rk, dk);
    const ck = ckR * ckR * (3 - 2 * ckR);                               // 부드러운 스무스스텝 줌아웃
    const osc = isPortraitV ? 0.88 : (isShortV ? 0.94 : 1.0);           // 화면 비율 보정
    const chBack = lerp(4.4 * osc, 8.2 * osc, ck);                      // 선수 뒤 거리 4.4m → 8.2m (숄더뷰)
    const chHgt = lerp(2.9, 5.2, ck);                                   // 높이 2.9m → 5.2m (하늘로 뚬지 않음)
    const chFov = lerp(isPortraitV ? 56 : (isShortV ? 54 : 52), isPortraitV ? 60 : 56, ck);
    const homeA = Math.atan2(-hx / r, -hz / r);
    if (p._ofChaseA == null) p._ofChaseA = homeA;
    if (dd2 > 1.0) p._ofChaseA = Math.atan2(ddx / dd2, ddz / dd2);      // 내 선수 → 낙구 링 방향(달리기·공 응시 방향. 링이 발밑이면 마지막 방향 유지)
    if (p._ofToA == null) p._ofToA = p._ofChaseA;                       // 시작은 추경 방향 정후방과 연속
    const sideNow = lerp(OF_SIDE, OF_SIDE_C, ck);
    const wantA = p._ofChaseA + sideNow;                                // 추경 어까너머(17°) → 포구 3/4(29°)
    const ofDt = clamp(S.t - (p._ofToT == null ? S.t : p._ofToT), 0, 0.1);
    p._ofToT = S.t;
    const da = Math.atan2(Math.sin(wantA - p._ofToA), Math.cos(wantA - p._ofToA));
    p._ofToA += clamp((1 - Math.exp(-ofDt * 6.0)) * da, -7.5 * ofDt, 7.5 * ofDt);
    const toX = Math.sin(p._ofToA), toZ = Math.cos(p._ofToA);
    const eye = { x: hx - toX * chBack, z: hz - toZ * chBack };
    clampToStadium(eye);
    if (eye.z < -11.5) eye.z = -11.5;
    camGoal.px = eye.x; camGoal.py = chHgt; camGoal.pz = eye.z;
    const ofLookD = lerp(7.2, 4.5, ck);
    camGoal.tx = hx + toX * ofLookD; camGoal.tz = hz + toZ * ofLookD;
    camGoal.ty = lerp(1.05, 2.4 + clamp((b.y - 10.0) / 8.0, 0, 1) * 0.5, ck);   // 지면·글러버 높이 중심 — 포구 직전에만 살짝 위로
    camGoal.fov = chFov;
    p._ofLast = { toA: p._ofToA, back: chBack, hgt: chHgt, fov: chFov, lx: camGoal.tx, ly: camGoal.ty, lz: camGoal.tz, side: sideNow };
    return;
  }
  // ── 22차: 정밀 송구 조준 — 카메라가 내 선수 등 뒤 3/4에서 타겟 베이스 방향으로 빠르게 회전(베이스 중앙 조준) ──
  if (inPlay && p && p.kind === "hit" && S.rttsAim) {
    const tb = basePos(S.rttsAim.base);
    rttsAimCamGoal(hx, hz, tb.x, tb.z, camGoal);
    p._ofLast = null; p._ofHand = null;
    return;
  }
  // ── 22차: 송구 확정 후 공이 날아가는 동안(윈드업·비행)도 같은 타겟 베이스 시선으로 부드럽게 추적 ──
  if (inPlay && p && p.kind === "hit" && !p.foul && !p.foulContact && !p.hr && (p.stage === "windup" || p.stage === "throw") && p.holder === myIdx) {
    const td = throwDestPos(p);
    if (td) { rttsAimCamGoal(hx, hz, td.x, td.z, camGoal); p._ofLast = null; p._ofHand = null; return; }
  }
  // 14차: 외야 뜬공을 내가 잡은 직후(caught · after) — 포구 줌아웃의 '등 뒤 3/4' 시선을 그대로 유지한다.
  //   (예전엔 _ofHand 0.62초 오비트가 카메라를 홈 방향 기준 위치로 돌려 — 깊은 타구에서 선수 얼굴이 드러났다)
  //   내 선수의 현재 몸 방향(달리기·정지 모두) 뒤 + 글러브 쪽 26° → 어떤 방향으로 움직여도 얼굴 정면은 보이지 않는다.
  if (isOFpos && p.kind === "hit" && p._ofCatchYaw != null && S.phase === "play" && (p.stage === "caught" || p.stage === "after")) {
    const OF_SIDE = 0.50;
    const myRig = RIGS.fielders[myIdx];
    const fyaw = (myRig && myRig.root) ? myRig.root.rotation.y : p._ofCatchYaw;
    const az = fyaw + OF_SIDE;
    const osc = isPortraitV ? 0.88 : (isShortV ? 0.94 : 1.0);
    const hBack = 8.2 * osc, hHgt = 5.2, hFov = isPortraitV ? 60 : 56;
    const toX = Math.sin(az), toZ = Math.cos(az);
    const eye = { x: hx - toX * hBack, z: hz - toZ * hBack };
    clampToStadium(eye);
    if (eye.z < -11.5) eye.z = -11.5;
    camGoal.px = eye.x; camGoal.py = hHgt; camGoal.pz = eye.z;
    camGoal.tx = hx + toX * 4.5; camGoal.tz = hz + toZ * 4.5;
    camGoal.ty = 2.4 + clamp((b.y - 10.0) / 8.0, 0, 1) * 0.5;
    camGoal.fov = hFov;
    p._ofLast = null; p._ofHand = null;   // caught 이후엔 오비트 인계 없이 이 시점을 그대로 유지 (포구 후 내려오는 글러브·공이 한 화면에)
    return;
  }
  // 기저(내야·포수·외야 라이너/파울/홈런·송구·hold 등) — 기존 그대로
  if (isAirStage && p._ofLast) { p._ofLast = null; p._ofHand = null; }   // 비행 중 파울·홈런으로 바뀌면 외야 뜬공 인계 상태 해제
  const baseBack = pos === "C" ? 3.1 : (isPortraitV ? (inf ? 4.4 : 5.2) : (inf ? 5.1 : 6.6));
  const baseHgt = pos === "C" ? 2.5 : (isPortraitV ? (inf ? 4.2 : 4.9) : (isWideV ? (inf ? 2.9 : 3.7) : (inf ? 4.5 : 5.9)));   // 13차: 가로 화면은 카메라 높이를 낮춰 발끝·골드 링 확보
  const back = baseBack + hi * (inf ? 1.8 : 3.2);
  const hgt = baseHgt + hi * 1.5 + clamp((b.y - 2) * 0.22, 0, 1.8);
  const eye = { x: hx + dirX * back, z: hz + dirZ * back };
  clampToStadium(eye);
  if (eye.z < -11.5) eye.z = -11.5;
  camGoal.px = eye.x; camGoal.py = hgt; camGoal.pz = eye.z;
  // 시선: 플라이는 착지점까지 넓게, 송구는 목표 베이스 방향으로 최소 7.5m 앞을 본다
  const lookMax = pos === "C" ? 12 : (isPortraitV ? (inf ? 9 : 12) : 18);
  const lookD = isAirStage ? Math.min(ddRaw + 2.5, lookMax) : Math.min(Math.max(ddRaw * 0.62, isThrowView ? 7.5 : 0), lookMax);
  const lX = pos === "C" ? lerp(-0.06, tx, Math.min(1, dd / 12) * 0.8) : hx + (dd > 0.05 ? ddx / dd : 0) * lookD;
  const lZ = pos === "C" ? lerp(8.0, tz, Math.min(1, dd / 12) * 0.8) : hz + (dd > 0.05 ? ddz / dd : 0) * lookD;
  camGoal.tx = lX; camGoal.tz = lZ;
  const distTo = Math.hypot(tx - camGoal.px, tz - camGoal.pz);
  if (isAirStage) {
    // 높이 뜬 플라이는 카메라가 살짝 위를 쳐다보며 공을 따라간다(오래된 착지 마커가 화면 밖으로 나가도 공은 계속 보이게)
    const wantUpTilt = clamp((b.y - 7) * 1.1, 0, 13);
    const upTy = camGoal.py + Math.tan(wantUpTilt * Math.PI / 180) * distTo;
    camGoal.ty = lerp(1.15, upTy, clamp((b.y - 5) / 5, 0, 1));
  } else {
    camGoal.ty = 1.15 + clamp((b.y - 1.2) * 0.30, 0, 2.2);
  }
  camGoal.fov = pos === "C" ? clamp(45 - distTo * 0.08, 40, 47) : clamp((isPortraitV ? 55 : 51) + hi * 7 - distTo * 0.06, 45, 62);
  rttsWideFeetGuard(hx, hz);   // 13차: 가로 화면 기본 추적(땅볼·hold·송구 등)에서도 발끝·골드 링이 화면 안에 오게
  // ── 9차: 외야 뜬공 포구 직후 인계 — 포구 순간 시점(낙구 링 뒤·홈 쪽)에서 기존 송구/hold 시점(외야 쪽 뒤·홈을 봄)으로
  //   선수 위를 스치는 약 0.62초 오비트로 되돌린다. (깊은 뜬공은 두 시점이 180° 달라 직선 보간하면 시선이 수직으로 꺾인다)
  if (p && p._ofLast && !isAirStage && p.kind === "hit" && !p.ended && S.phase === "play") {
    if (p._ofHand == null) p._ofHand = { t0: S.t, last: p._ofLast };
    const hd = 0.62;
    const u = clamp((S.t - p._ofHand.t0) / hd, 0, 1);
    if (u >= 1) { p._ofLast = null; p._ofHand = null; }
    else {
      const e = u * u * (3 - 2 * u);
      const L = p._ofHand.last;
      const baseA = Math.atan2(dirX, dirZ);                         // 기저 카메라의 카메라 오프셋 방위
      const fromA = L.toA + Math.PI;                                // 포구 순간의 카메라 오프셋 방위
      const da = Math.atan2(Math.sin(baseA - fromA), Math.cos(baseA - fromA));
      const baseBack2 = Math.hypot(camGoal.px - hx, camGoal.pz - hz);
      const back2 = lerp(L.back, baseBack2, e) + Math.sin(u * Math.PI) * 2.0;    // 머리 위로 살짝 솟는 아크
      const hgt2 = lerp(L.hgt, camGoal.py, e) + Math.sin(u * Math.PI) * 1.2;
      const a2 = fromA + da * e;
      const eye2 = { x: hx + Math.sin(a2) * back2, z: hz + Math.cos(a2) * back2 };
      clampToStadium(eye2);
      if (eye2.z < -11.5) eye2.z = -11.5;
      camGoal.px = eye2.x; camGoal.py = hgt2; camGoal.pz = eye2.z;
      camGoal.tx = lerp(L.lx, camGoal.tx, e); camGoal.ty = lerp(L.ly, camGoal.ty, e); camGoal.tz = lerp(L.lz, camGoal.tz, e);
      camGoal.fov = lerp(L.fov, camGoal.fov, e);
    }
  }
}

// ── 포수(내 선수) 활성 프레이밍: 수비 중 RIGS.catcher를 rttsCat 엔티티로 구동 ──
function syncRttsCatcherActive(now, dtc) {
  const cat = RIGS.catcher, c = S.rttsCat, pl = S.play;
  if (!cat || !c || !pl) return;
  let pose = "ready", yaw = c.drawYaw || 0, armVal = S.throwAnim, diveT = 0, runPhase = null, stride = 1.0, infieldThrow = false, gaze = null, groundThrow = false, scoopEntry = 0, scoopBall = null;
  const moving = Math.hypot(c.vx || 0, c.vz || 0) > 0.10;
  const isHolder = pl.stage === "windup" && pl.holder === -2;
  const ftFollow = c.throwFollowT > 0;
  if (c.diveT > 0) { pose = "dive"; yaw = c.diveYaw || 0; diveT = 1 - c.diveT / (c.diveDur || 0.66); }
  else if ((c._rttsGetUp || 0) > 0) { pose = "dive"; yaw = c.diveYaw || yaw; const cg = 1 - clamp(c._rttsGetUp / (c._rttsGetUpDur || 0.96), 0, 1); diveT = rttsGetupDp(c, cg); }
  else if (S.rttsWasDiving && c.diveT <= 0 && !(c._diveRecover != null && c._diveRecover < 1)) { pose = "dive"; yaw = c.diveYaw || yaw; diveT = 1.0; }
  else if (S.rttsAim && S.mode === "rtts" && S.rttsPos === "C" && pl.kind === "hit" && !pl.ended && !pl.diveCatch && ((pl.stage === "hold" && pl.holder === -2) || (pl.stage === "caught" && pl.caughtBy === -2))) {
    // 39차: 정밀 송구 조준 중 천천히 송구 준비 동작(가슴 gather → 코킹 → 던지기 직전 · ×0.16 슬로우 모션)
    const tbC = basePos(S.rttsAim.base); const dC = Math.atan2(tbC.x - c.x, tbC.z - c.z);
    pose = "throw"; infieldThrow = true; armVal = clamp(S.rttsAim.arm || 0, 0, 1); yaw = dC;
    gaze = Math.atan2(Math.sin(dC - (c.drawYaw != null ? c.drawYaw : dC)), Math.cos(dC - (c.drawYaw != null ? c.drawYaw : dC)));
  }
  else if (pl.stage === "caught" && pl.caughtBy === -2 && !pl.diveCatch) { if (moving) { pose = "run"; yaw = Math.atan2(c.vx, c.vz); stride = clamp(Math.hypot(c.vx, c.vz) / 5.5, 0.38, 1.0); } else { pose = "ready"; yaw = Math.atan2(-c.x, -c.z) || 0; } }
  else if (isHolder || ftFollow) {
    const tp = throwDestPos(pl);
    const destYaw = Math.atan2(tp.x - c.x, tp.z - c.z);
    const sy = c.catchYaw != null ? c.catchYaw : destYaw;
    const dy = Math.atan2(Math.sin(destYaw - sy), Math.cos(destYaw - sy));
    const gsHold = !!pl.groundScoop && pl.groundScoop.owner === -2;
    const tlH = gsHold ? (pl.groundScoop.tl || GS_TL.fast) : null;
    const tu = clamp(isHolder ? (gsHold ? (S.throwAnim - tlH.turnA) / (tlH.turnB - tlH.turnA) : (S.throwAnim - 0.14) / 0.56) : 1, 0, 1);
    const te = tu * tu * (3 - 2 * tu);
    yaw = sy + dy * te;
    if (gsHold) { pose = "ground_throw"; groundThrow = true; infieldThrow = true; scoopEntry = clamp(1 - smooth(0, tlH.entryEnd, S.throwAnim), 0, 1); gaze = 0; }
    else { pose = "throw"; infieldThrow = true; armVal = isHolder ? S.throwAnim : 1.0 + (1 - clamp(c.throwFollowT / 0.30, 0, 1)) * 0.35; }
    if (!isHolder) { pose = "throw"; yaw = c.throwYaw != null ? c.throwYaw : yaw; armVal = 1.0 + (1 - clamp(c.throwFollowT / 0.30, 0, 1)) * 0.35; }
  }
  else if (pl.stage === "hold" && pl.holder === -2) { if (moving) { pose = "run"; yaw = Math.atan2(c.vx, c.vz); stride = clamp(Math.hypot(c.vx, c.vz) / 5.5, 0.38, 1.0); } else { pose = "ready"; yaw = Math.atan2(-c.x, -c.z) || 0; } }
  else if (moving) {
    pose = "run"; yaw = Math.atan2(c.vx, c.vz); stride = clamp(Math.hypot(c.vx, c.vz) / 5.5, 0.38, 1.0);
    const byaw = Math.atan2(S.ball.x - c.x, S.ball.z - c.z);
    gaze = Math.atan2(Math.sin(byaw - (c.drawYaw != null ? c.drawYaw : yaw)), Math.cos(byaw - (c.drawYaw != null ? c.drawYaw : yaw)));
  } else if (pl.chaserIdx === -2 && (pl.stage === "air" || pl.stage === "ground")) {
    pose = (pl.stage === "air" && S.ball.y > 1.5) ? "wait_catch" : "ready_field";
    yaw = Math.atan2(S.ball.x - c.x, S.ball.z - c.z);
  } else { pose = "ready"; yaw = Math.atan2(S.ball.x - c.x, S.ball.z - c.z); }
  if (c.drawYaw == null) c.drawYaw = yaw;
  else {
    const dyS = Math.atan2(Math.sin(yaw - c.drawYaw), Math.cos(yaw - c.drawYaw));
    const tspd = pose === "dive" ? 16 : (pose === "throw" || pose === "ground_throw") ? 14 : (pose === "run" ? 8.5 : 7.0);
    c.drawYaw += dyS * (1 - Math.exp(-(dtc || 0.016) * tspd));
  }
  if (pose === "run") { c.runPh = (c.runPh || 0) + (dtc || 0.016) * clamp(3.6 + Math.hypot(c.vx, c.vz) * 1.15, 4.4, 10.2); runPhase = (c.runPh || 0) + 5.1; }
  if (groundThrow && pl.groundScoop && pl.groundScoop.owner === -2 && pl.pickupStart && S.throwAnim < 0.36) {
    const yawR = c.drawYaw || 0, cs = Math.cos(yawR), sn = Math.sin(yawR);
    const dxb = pl.pickupStart.x - c.x, dzb = pl.pickupStart.z - c.z;
    scoopBall = { x: dxb * cs - dzb * sn, y: pl.pickupStart.y, z: dxb * sn + dzb * cs };
  }
  cat.root.position.set(c.x, 0, c.z);
  cat.root.rotation.set(0, c.drawYaw != null ? c.drawYaw : 0, 0);
  cat.root.scale.setScalar(1);
  // 14차: 포수 포구 직후 자세 전환(wait_catch → ready) 짧은 cross-fade (시각 전용)
  let cFadeFrom = null, cFadeW = 1;
  const _cCaught = !!(pl.stage === "caught" && pl.caughtBy === -2 && !pl.diveCatch && c.diveT <= 0 && !((c._rttsGetUp || 0) > 0));
  if (_cCaught) { if (c._catCatchPose !== pose) { c._catCatchPose = pose; c._wcSnap = cat._localPose; c._wcT = 0; c._wcDur = CATCH_DOWN_FADE; } }
  else c._catCatchPose = null;
  if (c._wcSnap) {
    c._wcT = (c._wcT || 0) + (dtc || 0.016);
    const kC = clamp(c._wcT / (c._wcDur || CATCH_DOWN_FADE), 0, 1);
    cFadeFrom = c._wcSnap; cFadeW = kC * kC * (3 - 2 * kC);
    if (kC >= 1) { c._wcSnap = null; c._wcT = null; }
  }
  // 61차: 팔로우스루 종료 후 ready/run 복귀 — 직전 팔로우 포즈에서 0.20초 cross-fade (시각 전용 · 판정 0-diff)
  if (!ftFollow && c._ftSnap && cFadeFrom == null) {
    if (c._ftT == null) c._ftT = 0;
    c._ftT += (dtc || 0.016);
    const kFtC = clamp(c._ftT / 0.20, 0, 1);
    if (kFtC >= 1) { c._ftSnap = null; c._ftT = null; }
    else { cFadeFrom = c._ftSnap; cFadeW = kFtC * kFtC * (3 - 2 * kFtC); }
  }
  // 61차: 포수(내 선수) 송구 전환 1프레임 스냅 제거 — syncFielders 와 같은 규칙의 시각 전용 cross-fade(판정·물리 0-diff)
  //   · 윈드업 진입(throw/ground_throw): 직전 자세에서 0.10~0.12초(윈드업 62% 상한) · S.throwAnim 0.70 가드 전에 fadeW=1 로 종료 → 릴리스 _handW 0-diff
  //   · 팔로우스루 종료(throwFollowT → 0): 직전 팔로우 포즈에서 0.20초 cross-fade
  //   · 포구·대기·이동 자세 전환: 0.10~0.12초 (달리기 중엔 fadeLegs=false 로 상체만)
  if (cFadeFrom != null) { c._trSnap = null; c._trT = null; c._trWind = false; }
  else {
    const aimC = !!(S.rttsAim && S.mode === "rtts" && S.rttsPos === "C");
    if (!aimC && cat._poseName && cat._poseName !== pose && cat._localPose) {
      const isThrowWindC = !!(isHolder && (pose === "throw" || pose === "ground_throw") && pl.throwTarget > 0);
      const wdurC = pl.windupDur || 0.36;
      let tdurC;
      if (isThrowWindC) tdurC = Math.min(0.12, wdurC * 0.62);
      else if (pose === "receive_glove" || pose === "dive" || pose === "wait_catch") tdurC = 0.10;
      else tdurC = 0.12;
      tdurC = Math.max(0.04, tdurC);
      if (isThrowWindC && S.throwAnim > 0.70) tdurC = 0;
      if (tdurC > 0) { c._trSnap = cat._localPose; c._trT = 0; c._trDur = tdurC; c._trWind = isThrowWindC; }
    }
    if (c._trSnap) {
      c._trT = (c._trT || 0) + (dtc || 0.016);
      const kTrC = clamp(c._trT / (c._trDur || 0.12), 0, 1);
      if (kTrC >= 1 || (c._trWind && S.throwAnim > 0.70)) { c._trSnap = null; c._trT = null; c._trWind = false; }
      else { cFadeFrom = c._trSnap; cFadeW = kTrC * kTrC * (3 - 2 * kTrC); }
    }
  }
  const scoopEntryC = (c._trSnap && cFadeFrom === c._trSnap) ? 0 : scoopEntry;   // 61차: 이중 보간 방지
  poseFielder(cat, pose, { arm: armVal, dive: diveT, now: now, seed: 5.3, dt: dtc, runPhase: runPhase, stride: stride, infield: infieldThrow, throwStyle: (pose === "throw" || pose === "ground_throw") && pl.throwStyle && !S.rttsAim ? pl.throwStyle : null, gaze: gaze, groundScoop: groundThrow, scoopBall: scoopBall, scoopTl: groundThrow && pl.groundScoop ? pl.groundScoop.tl : null, entry: scoopEntryC, hipSep: groundThrow ? 0.85 : 0.20, windupDur: pl.windupDur || 0.36, fadeFrom: cFadeFrom, fadeW: cFadeW, fadeLegs: !(pose === "run" && Math.hypot(c.vx || 0, c.vz || 0) > 0.20) });
  if (ftFollow) { c._ftSnap = cat._localPose; c._ftT = null; }
  if (cat.handLocalL) { rigWorld(cat, cat.handLocalL[0], cat.handLocalL[1], cat.handLocalL[2], _V7); c._gloveW = { x: _V7.x, y: _V7.y, z: _V7.z }; cat._gloveW = c._gloveW; }
  if (cat.handLocalR) { rigWorld(cat, cat.handLocalR[0], cat.handLocalR[1], cat.handLocalR[2], _V7); c._handW = { x: _V7.x, y: _V7.y, z: _V7.z }; cat._handW = c._handW; }
}
