/**
 * engine/app-shell.js — 앱 셸: DOM 참조(canvas·$·ui), WebAudio 사운드, 뷰포트/카메라 공유 상태, 야구장 기본 상수·수식
 *   · 모든 모듈이 공유하는 ui(DOM 요소 참조)·cam/camGoal·W/H/DPR·GRAV/PLATE_Z/FENCE_* 등 상수
 *   · clamp · lerp · gauss · basePos · baseName · playSound/tone/noiseBurst/buzz
 * · 의존성: 없음 (가장 먼저 로드되는 엔진 모듈).
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// DOM
// ─────────────────────────────────────────────────────────────
const canvas = document.getElementById("game");
const $ = (id) => document.getElementById(id);
const ui = {
  scoreHome: $("score-home"), scoreAway: $("score-away"),
  inningMain: $("inning-main"), inningSub: $("inning-sub"),
  bd: [$("bd0"), $("bd1"), $("bd2")], sd: [$("sd0"), $("sd1")], od: [$("od0"), $("od1")],
  pitchBadge: $("pitch-badge"), matchup: $("matchup-line"),
  base: [$("base1"), $("base2"), $("base3")],
  banner: $("banner"), bannerTitle: $("banner-title"), bannerSub: $("banner-sub"),
  callout: $("callout"), calloutTitle: $("callout-title"), calloutSub: $("callout-sub"),
  dockBat: $("dock-bat"), dockPitch: $("dock-pitch"),
  guessPad: $("guess-pad"), guessLabel: $("guess-label"), swingType: $("swing-type"),
  batHint: $("bat-hint"), pitchGrid: $("pitch-grid"), pitchHint: $("pitch-hint"), pitchResult: $("pitch-result"),
  actionBtn: $("action-btn"), pitchActionBtn: $("pitch-action-btn"),
  gaugeWrap: $("gauge-wrap"), gaugeMarker: $("gauge-marker"),
  modal: $("modal"), modalTitle: $("modal-title"), modalDesc: $("modal-desc"),
  boxBody: $("box-body"), modalPoints: $("modal-points"), modalBest: $("modal-best"),
  retryBtn: $("retry-btn"), modalBatBtn: $("modal-bat-btn"), modalPitchBtn: $("modal-pitch-btn"),
  soundBtn: $("sound-toggle"),
  pauseBtn: $("pause-toggle"), pauseOverlay: $("pause-overlay"), pauseSub: $("pause-sub"),
  pauseResumeBtn: $("pause-resume-btn"), pauseRestartBtn: $("pause-restart-btn"),
  pauseBatBtn: $("pause-bat-btn"), pausePitchBtn: $("pause-pitch-btn"),
  fpsChip: $("fps-chip"), qualityToggle: $("quality-toggle"),
  metrics: $("metrics"), fx: $("fx"),
  commWrap: $("comm-wrap"), commTicker: $("comm-ticker"), commText: $("comm-text"),
  commToggle: $("comm-toggle"), commPanel: $("comm-panel"), commList: $("comm-list"),
  commHeadMeta: $("comm-head-meta"), commClose: $("comm-close"),
  rttsBar: $("rtts-bar"), rttsPosRow: $("rtts-pos-row"), rttsStat: $("rtts-stat"),
  rttsSkip: $("rtts-skip"), rttsToast: $("rtts-toast"), rttsPad: $("rtts-pad"), rttsSim: $("rtts-sim"),
  hlCover: $("hl-sim-cover"),
  rttsJoy: $("rtts-joy"), rttsJoyKnob: $("rtts-joy-knob"), rttsDive: $("rtts-dive"),
  pauseRttsBtn: $("pause-rtts-btn"), modalRttsBtn: $("modal-rtts-btn"),
  rttsCard: $("rtts-card"), rttsCardClose: $("rtts-card-close"), rttsCardPos: $("rtts-card-pos"),
  rcPoa: $("rc-poa"), rcErr: $("rc-err"), rcDp: $("rc-dp"), rcGreat: $("rc-great"), rcSteal: $("rc-steal"), rcAssist: $("rc-assist"), rcFpct: $("rc-fpct"),
  pauseRttsSummary: $("pause-rtts-summary")
};

// ─────────────────────────────────────────────────────────────
// Audio (WebAudio synth, guarded for iPhone)
// ─────────────────────────────────────────────────────────────
let soundOn = true;
let audioCtx = null;
function getAudio() {
  if (!soundOn) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch (e) { return null; }
}
function unlockAudio() {
  const ac = getAudio();
  if (!ac) return;
  try {
    if (ac.state === "suspended") ac.resume().catch(() => {});
  } catch (e) {}
}
document.addEventListener("pointerdown", unlockAudio, { passive: true });
document.addEventListener("touchstart", unlockAudio, { passive: true });
function tone(freq, dur, type, vol, slideTo, when) {
  const ac = getAudio(); if (!ac) return;
  try {
    const t0 = ac.currentTime + (when || 0);
    const osc = ac.createOscillator(); const g = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g); g.connect(ac.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  } catch (e) {}
}
function noiseBurst(dur, vol, freq, q, when) {
  const ac = getAudio(); if (!ac) return;
  try {
    const t0 = ac.currentTime + (when || 0);
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.6);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 1400; f.Q.value = q || 0.7;
    const g = ac.createGain(); g.gain.value = vol || 0.25;
    src.connect(f); f.connect(g); g.connect(ac.destination);
    src.start(t0);
  } catch (e) {}
}
function playSound(name) {
  switch (name) {
    case "crack": {
      // layered wood-bat crack: crisp splinter transient → brittle click → resonant barrel thump → brief crowd roar swell
      noiseBurst(0.018, 0.95, 5200, 1.4);          // high splinter transient
      noiseBurst(0.085, 0.90, 2400, 0.65);         // wooden crack body
      noiseBurst(0.07, 0.62, 620, 0.85);           // hollow shell knock
      tone(3100, 0.016, "square", 0.46, 1150);     // sharp click
      tone(1450, 0.045, "square", 0.40, 180);
      tone(168, 0.17, "sine", 0.78, 52);           // resonant low body thump
      tone(420, 0.13, "triangle", 0.66, 70);
      noiseBurst(0.95, 0.17, 820, 0.5, 0.03);      // brief crowd roar swell
      noiseBurst(0.85, 0.10, 2500, 0.6, 0.04);
      break;
    }
    case "hit": {
      noiseBurst(0.02, 0.82, 4200, 1.2);
      noiseBurst(0.07, 0.74, 1900, 0.7);
      noiseBurst(0.06, 0.50, 520, 0.85);
      tone(2200, 0.018, "square", 0.34, 850);
      tone(980, 0.04, "square", 0.32, 150);
      tone(150, 0.14, "sine", 0.58, 54);
      tone(340, 0.11, "triangle", 0.52, 72);
      break;
    }
    case "whoosh":
      noiseBurst(0.12, 0.12, 700, 0.9);
      break;
    case "snap":
      // 22차: PERFECT 릴리스 시원한 스냅 — 고음 클릭 + 짧은 가죽 팝
      noiseBurst(0.018, 0.55, 4200, 1.4);
      noiseBurst(0.045, 0.34, 1700, 1.0);
      tone(1850, 0.03, "triangle", 0.18, 900);
      break;
    case "throw":
      noiseBurst(0.09, 0.14, 900, 1.0);
      break;
    case "mitt":
      tone(150, 0.09, "triangle", 0.34, 48);
      noiseBurst(0.04, 0.2, 500, 1);
      break;
    case "mittpop":
      // crisp leather "퍽" as the pitch snaps into the catcher's mitt
      noiseBurst(0.022, 0.62, 2200, 1.3);
      noiseBurst(0.06, 0.42, 640, 0.9);
      tone(215, 0.05, "triangle", 0.44, 95);
      tone(98, 0.08, "sine", 0.42, 46);
      break;
    case "bounce":
      tone(110, 0.07, "sine", 0.16, 55);
      break;
    case "tick":
      tone(880, 0.035, "square", 0.07);
      break;
    case "ui":
      tone(660, 0.05, "triangle", 0.13);
      break;
    case "nice":
      tone(784, 0.07, "triangle", 0.16); tone(1046, 0.1, "triangle", 0.14, null, 0.06);
      break;
    case "ball":
      tone(300, 0.07, "sine", 0.13); tone(230, 0.09, "sine", 0.12, null, 0.08);
      break;
    case "strike":
      tone(920, 0.07, "square", 0.1); tone(1280, 0.1, "square", 0.1, null, 0.08);
      break;
    case "out":
      tone(240, 0.14, "sawtooth", 0.16, 150);
      break;
    case "safe":
      tone(660, 0.07, "triangle", 0.15); tone(880, 0.1, "triangle", 0.15, null, 0.07);
      break;
    case "foul":
      tone(340, 0.08, "square", 0.09); tone(280, 0.1, "square", 0.08, null, 0.08);
      break;
    case "hr":
      // crowd roar + fanfare
      noiseBurst(1.6, 0.22, 900, 0.5);
      noiseBurst(1.6, 0.16, 2600, 0.6);
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, "sawtooth", 0.18, null, 0.12 + i * 0.11));
      break;
    case "cheer":
      noiseBurst(0.9, 0.16, 1000, 0.5);
      break;
    case "boo":
      noiseBurst(0.6, 0.12, 320, 0.5);
      break;
  }
}
if (ui.soundBtn) ui.soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  ui.soundBtn.textContent = soundOn ? "🔊" : "🔇";
  if (soundOn) playSound("ui");
});
function buzz(pattern) {
  try { if (navigator && navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
}

// ─────────────────────────────────────────────────────────────
// Viewport / camera / projection

// ─────────────────────────────────────────────────────────────
// Viewport & shared camera state (3D camera is driven by the WebGL engine below)
// ─────────────────────────────────────────────────────────────
let W = 0, H = 0, DPR = 1;
const fxCanvas = document.getElementById("fx");
// CPU-backed 2D overlay: avoids GPU canvas ghost frames (stale reticle/timing ring) on headless / software GL
const fxCtx = fxCanvas ? fxCanvas.getContext("2d", { willReadFrequently: true }) : null;
// camera state: eye (px,py,pz) -> look target (tx,ty,tz), vertical fov in degrees
const cam = { px: 0, py: 3, pz: 12, tx: 0, ty: 1, tz: 0, fov: 55 };
const camGoal = { px: 0, py: 3, pz: 12, tx: 0, ty: 1, tz: 0, fov: 55 };
let camSnapNext = true;
let titleActive = false;   // 4차: 메인(타이틀) 화면 — 타이틀 카메라 회전 + 게임 틱 정지


// ─────────────────────────────────────────────────────────────
// Baseball world constants
// ─────────────────────────────────────────────────────────────
const GRAV = -9.8;
const FENCE_DIST = 92;
const FENCE_H = 3.2;
// 19차: 구장별 펜스 높이 — 기본은 FENCE_H(광주-기아 챔피언스 필드 3.2m). 다른 구장은 core-scene 의 setStadiumPhysics 가 설정.
//   대전 한화생명 볼파크의 우익수 8m 몬스터월처럼 각도에 따라 높이가 다른 구간은 stadiumFenceHeightFn 이 처리한다.
let stadiumFenceH = FENCE_H;
let stadiumFenceHeightFn = null;
function fenceHeightAt(x, z) {
  if (stadiumFenceHeightFn) { const h = stadiumFenceHeightFn(x, z); if (h != null) return h; }
  return stadiumFenceH;
}
function setStadiumPhysics(preset) {
  if (!preset || preset.id === "gwangju-kia") { stadiumFenceH = FENCE_H; stadiumFenceHeightFn = null; return; }
  stadiumFenceH = preset.fenceH;
  const mw = preset.render && preset.render.monster;
  if (mw) {
    const a1 = mw.a1 * Math.PI / 180, a2 = mw.a2 * Math.PI / 180;
    stadiumFenceHeightFn = function (x, z) {
      if (x > 0 && z > 0) { const a = Math.atan2(x, z); if (a >= a1 && a <= a2) return mw.h; }
      return preset.fenceH;
    };
  } else stadiumFenceHeightFn = null;
}
const MOUND_Z = 18.44;
const PLATE_Z = 0.25;
const ZONE = { xL: -0.25, xR: 0.25, yB: 0.50, yT: 1.30 };
const BASE_POS = [null, { x: 19.4, z: 19.4 }, { x: 0, z: 38.8 }, { x: -19.4, z: 19.4 }];
const SPRINT_2B = 10.8;   // 2루 도전 구간(1B→2B) 전력질주 속도 — 일반 타자 주루 9.3 m/s 대비 약 +16%
const SLIDE_2B_ZONE = 3.8; // 2루 베이스까지 이 거리 안으로 들어오면 피트퍼스트 슬라이딩 진입
const SLIDE_BOOST = 1.14;  // 슬라이딩 구간(베이스 3.8m 전) 소폭 가속 +14% — 세이프 타이밍·타격감
const TAG_SLIDE_DUR = 0.42; // 슬라이딩 태그(수비수 글러브를 낮게 찍어 내리는 동작) 지속 시간(초)
const HOME_POS = { x: 0, z: 0.08 };
const BATTER_BOX = { x: -0.74, z: 0.26 };
const MAX_INNINGS = 9;                        // 정규 9이닝 (커리어 하이라이트 경기 HL_INNINGS=9와 동일)
const MAX_EXTRA_INNINGS = MAX_INNINGS + 3;    // 연장 10~12회(최대 +3이닝)까지, 동점이면 무승부
// 9이닝 기준 투수 체력 밸런스 (54차: 완투 하한 40% 해제 — 선발이 실제로 지치면 불펜으로 교체된다)
const REG_STAM = { pitchAi: 1.3, pitchUserPerfect: 1.15, pitchUserOther: 1.45, simPa: 5, recover: 8 };
// 하이라이트 경기(스킵 시뮬 포함): 실제로 던진 공·스킵된 타석의 시뮬 공 모두 "1구 = 0.93%" 동일 공식으로 체력 소모(이닝 회복 +11)
const HL_STAM_PER_PITCH = 0.93;
const HL_STAM_RECOVER = 11;
const ARM_STAM_FLOOR = 8;    // 54차: 체력 하한 40% → 8% (완투 방지 하한 해제 · 0 아래 음수만 방지 — 피로 경고선 35%·구속/제구 저하가 실제로 발동)
const PITCHER_HOOK_STAM = 30;   // 54차: 투수 교체 기준 체력(%) — 이닝/타석 전환 시 이 값 이하이면 불펜 교체
const PITCHER_SUB_MAX = 3;      // 54차: 경기당 최대 불펜 교체 횟수(선발 + 구원 3명)
const TAU = Math.PI * 2;

function basePos(idx) { return idx === 4 ? HOME_POS : BASE_POS[idx]; }
function baseName(idx) { return idx === 4 ? "홈" : (idx === 1 ? "1루" : idx === 2 ? "2루" : idx === 3 ? "3루" : "홈"); }
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) * 1.0; }
