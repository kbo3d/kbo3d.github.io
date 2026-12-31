/**
 * engine/quality-boot.js — 그래픽 품질(높음/보통/낮음)·FPS 표시·60fps 자동 하향(Auto-Governor)·일시정지,
 *   엔진 부팅(setupScene/initEngine/resize/render), 입력 배선(initInput)과 boot()
 *   · 주요 진입점: applyQuality/applyDynDpr/cycleQuality/initPerfUI · setPaused/togglePause · resize ·
 *     setupScene/initEngine/render · initInput/setSwingTypeUI · boot()
 *   · boot()는 index.html 맨 끝 인라인 스크립트에서 1회 호출된다.
 * · 의존성: 모든 엔진 모듈.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Graphics quality (높음/보통/낮음) · FPS 표시 · 60fps 자동 하향(Auto-Governor) · 60fps 캡
//   높음: DPR ≤ 2.0 · 2048 섀도우(PCFSoft) · 파티클 100%
//   보통(기본): DPR ≤ 1.25 · 1024 섀도우(PCF) · 파티클 85%   ← 저사양/내장그래픽 PC의 기본값
//   낮음: DPR 1.0 · 섀도우맵 끔(가벼운 원형 blob 그림자) · 파티클 50% · 글로우 50% · 안티앨리어싱 없음(부팅 시)
// ─────────────────────────────────────────────────────────────
const QUALITY_CFG = {
  high:   { key: "high",   label: "높음", dprCap: 2.0,  shadow: true,  shadowSize: 2048, shadowType: "soft",  particles: 1.0,  glow: 1.0 },
  medium: { key: "medium", label: "보통", dprCap: 1.25, shadow: true,  shadowSize: 1024, shadowType: "pcf",   particles: 0.85, glow: 0.85 },
  low:    { key: "low",    label: "낮음", dprCap: 1.0,  shadow: false, shadowSize: 512,  shadowType: "basic", particles: 0.5,  glow: 0.5 }
};
const QUALITY_ORDER = ["high", "medium", "low"];
// 모바일·태블릿(Android/iPad/iPhone): 부팅 시 4x MSAA 생략(중·낮음 품질은 유지), 프레임 저하 시 자동 하향은 아래 Auto-Governor가 맡는다
const IS_TOUCH_PLATFORM = (function () { try { return /Android|iPhone|iPad|iPod|Mobile/i.test((typeof navigator !== "undefined" && navigator.userAgent) || ""); } catch (e) { return false; } })();
const perf = {
  level: "medium", saved: "medium", auto: false, dynDpr: 1,
  particleK: 0.85, glowK: 0.85,
  showFps: true, fps: 60, frames: 0, winDur: 0, lastDrop: 0, warmUntil: 0,
  highRefresh: false, cap60: true, rafSamples: [], probeN: 0, frameAcc: 0,
  paused: false
};
try {
  const q0 = localStorage.getItem("baseball3d_v26_quality");
  if (q0 && QUALITY_CFG[q0]) perf.saved = q0;
  if (localStorage.getItem("baseball3d_v26_fps") === "0") perf.showFps = false;
} catch (e) {}
perf.level = perf.saved;
function qualityCfg() { return QUALITY_CFG[perf.level] || QUALITY_CFG.medium; }
function updateFpsChip() {
  if (!ui.fpsChip) return;
  ui.fpsChip.classList.toggle("hidden-fps", !perf.showFps);
  ui.fpsChip.textContent = perf.showFps ? (Math.round(perf.fps) + " FPS") : "·";
  ui.fpsChip.classList.toggle("warn", perf.showFps && perf.fps < 52);
}
function applyQuality(level, opts) {
  opts = opts || {};
  if (!QUALITY_CFG[level]) level = "medium";
  perf.level = level;
  const cfg = QUALITY_CFG[level];
  perf.particleK = cfg.particles; perf.glowK = cfg.glow;
  if (!opts.auto) perf.auto = false;
  if (!opts.silent) { try { localStorage.setItem("baseball3d_v26_quality", level); } catch (e) {} }
  if (ui.qualityToggle) {
    ui.qualityToggle.textContent = cfg.label + (perf.auto ? "↓" : "");
    ui.qualityToggle.classList.toggle("auto", !!perf.auto);
    ui.qualityToggle.title = "그래픽 품질: " + cfg.label + (perf.auto ? " (프레임 저하로 자동 조정)" : "") + " · 탭해서 변경";
  }
  if (!opts.auto) perf.dynDpr = 1;
  DPR = Math.min(window.devicePixelRatio || 1, cfg.dprCap) * (perf.dynDpr || 1);
  if (renderer) { renderer.setPixelRatio(DPR); renderer.setSize(W, H, false); }
  if (fxCanvas && fxCtx) {
    fxCanvas.width = Math.floor(W * DPR); fxCanvas.height = Math.floor(H * DPR);
    fxCanvas.style.width = W + "px"; fxCanvas.style.height = H + "px";
    fxCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  if (renderer && T3) {
    renderer.shadowMap.enabled = cfg.shadow;
    renderer.shadowMap.type = cfg.shadowType === "soft" ? T3.PCFSoftShadowMap : (cfg.shadowType === "pcf" ? T3.PCFShadowMap : T3.BasicShadowMap);
    renderer.shadowMap.needsUpdate = true;
  }
  if (sunLight) {
    sunLight.castShadow = cfg.shadow;
    if (sunLight.shadow) {
      sunLight.shadow.mapSize.set(cfg.shadowSize, cfg.shadowSize);
      if (sunLight.shadow.map) { try { sunLight.shadow.map.dispose(); } catch (e) {} sunLight.shadow.map = null; }
    }
  }
  if (scene) scene.traverse(function (o) { if (o.isMesh && o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (let i = 0; i < ms.length; i++) ms[i].needsUpdate = true; } });
  if (ENG.blobs) { for (let i = 0; i < ENG.blobs.length; i++) ENG.blobs[i].visible = !cfg.shadow; }
  perf.warmUntil = (typeof performance !== "undefined" ? performance.now() : 0) + 1200;
  perf.frames = 0; perf.winDur = 0; perf.frameAcc = 0;
  updateFpsChip();
}
// '낮음'에서도 52fps 미만이면 해상도(DPR)만 단계적으로 낮춘다(0.85 → 0.70) — 셰이더 재컴파일 없이 즉시 적용
function applyDynDpr() {
  const cfg = qualityCfg();
  DPR = Math.max(0.6, Math.min(window.devicePixelRatio || 1, cfg.dprCap) * (perf.dynDpr || 1));
  if (renderer) { renderer.setPixelRatio(DPR); renderer.setSize(W, H, false); }
  if (fxCanvas && fxCtx) {
    fxCanvas.width = Math.floor(W * DPR); fxCanvas.height = Math.floor(H * DPR);
    fxCanvas.style.width = W + "px"; fxCanvas.style.height = H + "px";
    fxCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
}
function cycleQuality() {
  const i = QUALITY_ORDER.indexOf(perf.level);
  const next = QUALITY_ORDER[(i + 1) % QUALITY_ORDER.length];
  perf.auto = false; perf.lastDrop = 0;
  applyQuality(next, {});
  if (typeof playSound === "function") playSound("ui");
}
function initPerfUI() {
  if (ui.qualityToggle && ui.qualityToggle.addEventListener) {
    ui.qualityToggle.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); cycleQuality(); });
  }
  if (ui.fpsChip && ui.fpsChip.addEventListener) {
    ui.fpsChip.addEventListener("click", (e) => {
      if (e && e.preventDefault) e.preventDefault();
      perf.showFps = !perf.showFps;
      try { localStorage.setItem("baseball3d_v26_fps", perf.showFps ? "1" : "0"); } catch (err) {}
      updateFpsChip();
    });
  }
  updateFpsChip();
}
// ── 일시정지(⏸️): 게임 시계·타이머·투구 게이지·공·주자·수비를 모두 멈추고 오버레이를 띄운다 ──
function setPaused(v) {
  v = !!v;
  if (titleActive) return;   // 4차: 타이틀 화면에서는 일시정지 없음
  if (v && S.phase === "over") return;
  if (S.paused === v) return;
  S.paused = v;
  perf.paused = v;
  if (ui.pauseOverlay) ui.pauseOverlay.classList.toggle("show", v);
  if (ui.pauseBtn) {
    ui.pauseBtn.textContent = v ? "▶" : "⏸️";
    ui.pauseBtn.setAttribute("aria-label", v ? "계속하기" : "일시정지");
  }
  if (ui.pauseSub) ui.pauseSub.textContent = v ? (S.mode === "bat" ? "타자 모드 · 잠시 멈췄어요. 이어서 플레이하세요." : (S.mode === "rtts" ? "수비 (RTTS) 모드 · 잠시 멈췄어요. 이어서 플레이하세요." : "투수 모드 · 잠시 멈췄어요. 이어서 플레이하세요.")) : "잠시 멈췄어요. 이어서 플레이하세요.";
  if (ui.pauseRttsSummary) {
    const showSum = !!(v && S.mode === "rtts");
    ui.pauseRttsSummary.classList.toggle("show", showSum);
    if (showSum) ui.pauseRttsSummary.textContent = "🧤 오늘의 수비 성적 · " + rttsSummaryText();
  }
  if (!v) { perf.frames = 0; perf.winDur = 0; perf.frameAcc = 0; perf.warmUntil = (typeof performance !== "undefined" ? performance.now() : 0) + 1200; }
  if (v && typeof playSound === "function") playSound("ui");
}
function togglePause() { setPaused(!S.paused); }

// ─────────────────────────────────────────────────────────────
// Boot the engine
// ─────────────────────────────────────────────────────────────
function resize() {
  W = window.innerWidth || 390; H = window.innerHeight || 750;
  DPR = Math.min(window.devicePixelRatio || 1, (typeof qualityCfg === "function" ? qualityCfg().dprCap : 2)) * (perf.dynDpr || 1);
  if (renderer) { renderer.setPixelRatio(DPR); renderer.setSize(W, H, false); }
  if (camera3) { camera3.aspect = W / H; camera3.updateProjectionMatrix(); }
  if (fxCanvas && fxCtx) {
    fxCanvas.width = Math.floor(W * DPR); fxCanvas.height = Math.floor(H * DPR);
    fxCanvas.style.width = W + "px"; fxCanvas.style.height = H + "px";
    fxCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  if (typeof commLayoutTicker === "function") commLayoutTicker();
}
window.addEventListener("resize", resize);

let ctxHandlersBound = false;
function freezeStaticGroup(root) {
  root.traverse(function (o) { if (o !== root && o.matrixAutoUpdate) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
}
function freezeSceneStatics() {
  for (let i = 0; i < scene.children.length; i++) {
    const o = scene.children[i];
    if (o.isMesh || o.isPoints) { o.updateMatrix(); o.matrixAutoUpdate = false; }
  }
}
function setupScene() {
  // (re)build the whole 3D scene on the existing renderer — also used after a WebGL context restore
  scene = new T3.Scene();
  scene.autoUpdate = false;   // render()에서 updateMatrixWorld() 1회만 호출(베이크 + 렌더러 중복 갱신 방지)
  worldGroup = new T3.Group();
  worldGroup.scale.x = -1; // mirror sim X → true right-handed ballpark (1B on the right from behind home)
  scene.add(worldGroup);
  scene.background = new T3.Color(0x030a14);
  scene.fog = new T3.Fog(0x081726, 180, 620);
  camera3 = new T3.PerspectiveCamera(60, (window.innerWidth || 390) / (window.innerHeight || 750), 0.10, 900);
  camera3.position.set(0, 5, -10);

  // night stadium floodlights
  const hemi = new T3.HemisphereLight(0x9dbfef, 0x244134, 0.46);
  scene.add(hemi);
  sunLight = new T3.DirectionalLight(0xfff0dc, 1.16);
  sunLight.position.set(-34, 60, 14);
  sunLight.target.position.set(0, 0, 24); scene.add(sunLight.target);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);   // 기본 '보통' 크기 — applyQuality가 등급별로 다시 맞춘다
  const scm = sunLight.shadow.camera;
  scm.left = -46; scm.right = 46; scm.top = 46; scm.bottom = -46; scm.near = 8; scm.far = 150;
  scm.updateProjectionMatrix();
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  const fill = new T3.DirectionalLight(0xa9c8ff, 0.32); fill.position.set(44, 46, -26); scene.add(fill);
  const rim = new T3.DirectionalLight(0xdce8ff, 0.30); rim.position.set(4, 42, 115); scene.add(rim);

  // reset dynamic caches for a clean rebuild
  scoreboardCanvas = null; scoreboardTex = null; lastScoreKey = ""; scoreboardDirty = false;
  RIGS.fielders = []; RIGS.pitcher = null; RIGS.catcher = null; RIGS.ump = null; RIGS.batter = null; RIGS.runners = []; RIGS.numTex = {}; RIGS.backTex = {}; RIGS.frontTex = {};
  ENG.aimDots = []; ENG.rings = []; ENG.flipState = null; ENG.fovKick = 0; ENG.rttsMarker = null; ENG.rttsSelfRing = null; ENG.rttsRingOuter = null; ENG.trailCount = 0; ENG.swingPts = []; ENG.flashState = null; ENG.sparkList = []; ENG.camPunch = null; ENG.blobs = [];
  RIG_MAT_CACHE = {}; TEAM_MAT_CACHE = {}; rigPoolReset();

  initSharedGeo();
  initSharedMats();
  buildSkyAndLights();
  buildFieldAndStadium(currentStadiumId);   // 19차: 선택된 KBO 홈구장 프리셋(기본 광주-기아 챔피언스 필드) 필드+스타디움 통합 빌드
  freezeStaticGroup(worldGroup);   // 정적 구장 메시는 행렬 1회 계산 후 matrixAutoUpdate 끔
  freezeSceneStatics();
  createRigs();
  buildBallAndFx();
  // mirrored world flips triangle winding → let shadow map render both sides
  worldGroup.traverse(function (o) {
    if (o.isMesh && o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < mats.length; i++) { mats[i].shadowSide = T3.DoubleSide; mats[i].needsUpdate = true; }
    }
  });
}

function initEngine() {
  if (!T3) {
    console.error("three.js missing");
    if (window.__showErr) window.__showErr("3D 엔진(three.js)을 불러오지 못했습니다.");
    return;
  }
  const glCanvas = document.getElementById("game");
  // '낮음'에서는 부팅부터 안티앨리어싱 없는 컨텍스트를 먼저 시도한다(내장그래픽 PC)
  const wantAA = perf.saved !== "low" && !IS_TOUCH_PLATFORM;
  const optsList = wantAA ? [
    { canvas: glCanvas, antialias: true, alpha: false, powerPreference: "high-performance" },
    { canvas: glCanvas, antialias: false, alpha: false, powerPreference: "default" },
    { canvas: glCanvas, antialias: false, alpha: false }
  ] : [
    { canvas: glCanvas, antialias: false, alpha: false, powerPreference: "high-performance" },
    { canvas: glCanvas, antialias: false, alpha: false, powerPreference: "default" },
    { canvas: glCanvas, antialias: false, alpha: false }
  ];
  let lastErr = null;
  for (let oi = 0; oi < optsList.length; oi++) {
    try {
      renderer = new T3.WebGLRenderer(optsList[oi]);
      if (renderer && renderer.getContext && renderer.getContext()) break;
    } catch (e) {
      lastErr = e;
      renderer = null;
    }
  }
  if (!renderer) {
    if (window.__showErr) window.__showErr("WebGL 3D 그래픽 초기화 실패: " + (lastErr && lastErr.message ? lastErr.message : lastErr));
    return;
  }
  maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityCfg().dprCap) * (perf.dynDpr || 1));
  renderer.setSize(window.innerWidth || 390, window.innerHeight || 750, false);
  renderer.outputEncoding = T3.sRGBEncoding;
  renderer.toneMapping = T3.LinearToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = qualityCfg().shadow;
  renderer.shadowMap.type = qualityCfg().shadowType === "soft" ? T3.PCFSoftShadowMap : (qualityCfg().shadowType === "pcf" ? T3.PCFShadowMap : T3.BasicShadowMap);
  try {
    setupScene();
  } catch (e) {
    if (window.__showErr) window.__showErr("구장 씬 초기화 오류: " + (e && e.message ? e.message : e) + "\n" + (e && e.stack ? e.stack.slice(0, 400) : ""));
    return;
  }
  if (!ctxHandlersBound && glCanvas && glCanvas.addEventListener) {
    ctxHandlersBound = true;
    glCanvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); }, false);
    glCanvas.addEventListener("webglcontextrestored", function () {
      // three r128 keeps stale GL handles after a context restore → rebuild the scene from scratch
      try { setupScene(); resize(); applyQuality(perf.level, { auto: perf.auto, silent: true }); } catch (err) {}
    }, false);
  }
  engineOK = true;
  resize();
}

function render(now) {
  if (!engineOK) return;
  syncEngine(now);
  applyCameraNow();
  scene.updateMatrixWorld();                 // scene.autoUpdate=false → 여기서 1회 갱신(카메라는 렌더러가 갱신)
  if (RIG_POOL.src.length) bakeRigs();       // 리그 파츠 인스턴스 행렬 갱신
  renderer.render(scene, camera3);
  scoreboardDirty = false;   // 48차: 전광판 캔버스 → GPU 텍스처 업로드 완료
  drawFxOverlay(now);
}

// ─────────────────────────────────────────────────────────────
// Input wiring + boot
// ─────────────────────────────────────────────────────────────
function setSwingTypeUI(t) {
  S.swingType = (t === "power") ? "power" : "contact";
  if (typeof document !== "undefined" && document.querySelectorAll) {
    document.querySelectorAll(".seg-btn").forEach((x) => { if (x && x.classList && x.dataset) x.classList.toggle("active", x.dataset.st === S.swingType); });
  }
  markHUD();
  updateHUD();
}

function initInput() {
  if (canvas.addEventListener) {
    // ── 23차: 투구 조준 = 화면 드래그(스크린 터치패드) 상대 이동 ──
    //   · aim 단계에서 캔버스(3D 화면) 어느 곳이나 누른 채 끌면 끌어온 이동량(Δx, Δy)만큼만 조준점이 움직인다.
    //   · 누른 지점으로 조준점이 튀지 않고(단순 탭 = 이동 0 → 변화 없음), 손을 떼도 그 위치에 그대로 유지된다.
    //   · 구종 버튼·[투구!]·상단 HUD·일시정지 등 UI는 캔버스가 아닌 다른 요소라 이 핸들러에 오지 않는다(버튼 전용 동작 그대로).
    //   · 게이지 단계의 캔버스 탭(릴리스 미터 탭)과 타격 모드의 캔버스 탭(스윙)은 기존 onFieldTap 그대로.
    const aimDragStart = (e, x, y) => {
      if (!(isPitchCtrl() && S.phase === "aim" && !S.paused)) return false;
      if (e && e.pointerType === "mouse" && e.button != null && e.button !== 0) return false;   // 마우스 오른쪽·가운데 클릭은 무시
      if (AIM_DRAG.pid !== null) return true;   // 이미 드래그 중(다른 손가락) → 두 번째 손가락은 조준을 튀게 하지 않고 무시
      AIM_DRAG.pid = (e && e.pointerId != null) ? e.pointerId : "mouse";
      AIM_DRAG.active = true; AIM_DRAG.lastX = x; AIM_DRAG.lastY = y; AIM_DRAG.startX = x; AIM_DRAG.startY = y;
      AIM_DRAG.moved = 0; AIM_DRAG.totalPx = 0;
      AIM_DRAG.born = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      if (e && e.pointerId != null) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
      return true;
    };
    const aimDragMove = (e) => {
      if (AIM_DRAG.pid === null || !e || e.pointerId !== AIM_DRAG.pid) return false;
      if (!(isPitchCtrl() && S.phase === "aim")) return true;   // 단계가 바뀌었으면 이동 무시(업 이벤트에서 종료)
      const nx = (e.clientX != null) ? e.clientX : AIM_DRAG.lastX;
      const ny = (e.clientY != null) ? e.clientY : AIM_DRAG.lastY;
      const dx = nx - AIM_DRAG.lastX, dy = ny - AIM_DRAG.lastY;
      AIM_DRAG.lastX = nx; AIM_DRAG.lastY = ny;
      if (dx !== 0 || dy !== 0) {
        AIM_DRAG.totalPx += Math.hypot(dx, dy);
        if (setAimByDrag(dx, dy)) AIM_DRAG.moved++;
      }
      return true;
    };
    const aimDragEnd = (e) => {
      if (AIM_DRAG.pid === null) return false;
      if (e && e.pointerId != null && e.pointerId !== AIM_DRAG.pid) return false;
      if (e && e.pointerId != null) { try { canvas.releasePointerCapture(e.pointerId); } catch (err) {} }
      AIM_DRAG.pid = null; AIM_DRAG.active = false;
      return true;
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (e && e.preventDefault) e.preventDefault();
      const x = (e && e.clientX != null) ? e.clientX : 0;
      const y = (e && e.clientY != null) ? e.clientY : 0;
      // 31차: 타석 등장·퇴장 연출 / TV 중계 REPLAY — 탭/클릭 즉시 스킵
      if (S.walkup && typeof walkupSkip === "function") { walkupSkip(); return; }
      if (S.replay && typeof replaySkip === "function") { replaySkip(); return; }
      // 30차: RTTS 정밀 송구 조준 중 마우스 클릭/터치 탭 → 현재 조준점으로 즉시 송구 확정 (PC 완벽 지원)
      // 43차: 조준 진입 0.25초 잠금(AIM_COMMIT_LOCK) 중에는 rttsAimCommit 이 무시 — 연타/더블탭 방지(그래도 이 탭은 소비하고 return)
      if (S.mode === "rtts" && S.rttsAim && typeof rttsAimCommit === "function") { rttsAimCommit(); return; }
      // 13차: RTTS 수비 카메라 수동 드래그 회전 시작 (마우스 왼쪽 버튼·터치·펜 — 조이스틱/버튼은 다른 요소라 여기 오지 않는다)
      if (e && (e.pointerType !== "mouse" || e.button == null || e.button === 0)) {
        if (rttsCamDragStart(e.pointerId != null ? e.pointerId : "mouse", x, y)) {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
          return;
        }
      }
      if (aimDragStart(e, x, y)) return;   // 23차: aim 단계 = 드래그 시작만(탭 점프 없음)
      onFieldTap(x, y);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!e) return;
      if (rttsCamDrag.pid !== null && e.pointerId === rttsCamDrag.pid) {
        if (e.preventDefault) e.preventDefault();
        rttsCamDragMove(e.pointerId, e.clientX, e.clientY);
        return;
      }
      if (aimDragMove(e)) { if (e.preventDefault) e.preventDefault(); return; }
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => canvas.addEventListener(ev, (e) => {
      if (e && rttsCamDrag.pid !== null && e.pointerId === rttsCamDrag.pid) rttsCamDragEnd(e.pointerId);
      aimDragEnd(e);   // 23차: 손을 떼도 조준점은 그 위치에 그대로 유지
    }));
  }
  const bindTap = (el, fn) => {
    if (!el || !el.addEventListener) return;
    el.addEventListener("pointerdown", (e) => { if (e && e.preventDefault) e.preventDefault(); fn(); });
    el.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); });
  };
  if (ui.commToggle) {
    ui.commToggle.addEventListener("pointerdown", (e) => { if (e && e.stopPropagation) e.stopPropagation(); });
    ui.commToggle.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); playSound("ui"); setCommOpen(!commOpen); });
  }
  if (ui.commClose) {
    ui.commClose.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); playSound("ui"); setCommOpen(false); });
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("pointerdown", function (e) {
      if (!commOpen) return;
      const w = ui.commWrap;
      if (w && e && e.target && w.contains && w.contains(e.target)) return;
      setCommOpen(false);
    }, true);
  }
  bindTap(ui.actionBtn, () => { if (S.mode === "bat") onActionBtn(); });
  { const rSkip = document.getElementById("replay-skip"); if (rSkip && rSkip.addEventListener) rSkip.addEventListener("pointerdown", (e) => { if (e && e.preventDefault) e.preventDefault(); if (e && e.stopPropagation) e.stopPropagation(); if (typeof replaySkip === "function") replaySkip(); }); }
  bindTap(ui.pitchActionBtn, () => { if (isPitchCtrl()) onActionBtn(); });
  rttsBindInput();
  if (typeof document !== "undefined" && document.querySelectorAll) {
    document.querySelectorAll(".mode-btn").forEach((b) => {
      if (b && b.addEventListener) b.addEventListener("click", () => { playSound("ui"); startMode(b.dataset && b.dataset.mode); });
    });
    document.querySelectorAll(".seg-btn").forEach((b) => {
      if (b && b.addEventListener) b.addEventListener("pointerdown", (e) => { if (e && e.preventDefault) e.preventDefault(); setSwingTypeUI(b.dataset && b.dataset.st); playSound("tick"); });
    });
  }
  if (ui.retryBtn && ui.retryBtn.addEventListener) ui.retryBtn.addEventListener("click", () => startMode(S.mode));
  if (ui.modalRttsBtn && ui.modalRttsBtn.addEventListener) ui.modalRttsBtn.addEventListener("click", () => startMode("rtts"));
  if (ui.pauseRttsBtn && ui.pauseRttsBtn.addEventListener) ui.pauseRttsBtn.addEventListener("pointerdown", (e) => { if (e && e.preventDefault) e.preventDefault(); setPaused(false); startMode("rtts"); });
  if (ui.modalBatBtn && ui.modalBatBtn.addEventListener) ui.modalBatBtn.addEventListener("click", () => startMode("bat"));
  if (ui.modalPitchBtn && ui.modalPitchBtn.addEventListener) ui.modalPitchBtn.addEventListener("click", () => startMode("pitch"));
  // 일시정지 버튼 · 오버레이(계속하기 / 처음으로 / 타자 / 투수)
  bindTap(ui.pauseBtn, () => togglePause());
  bindTap(ui.pauseResumeBtn, () => setPaused(false));
  bindTap(ui.pauseRestartBtn, () => { const m = S.mode; setPaused(false); startMode(m); });
  bindTap(ui.pauseBatBtn, () => { setPaused(false); startMode("bat"); });
  bindTap(ui.pausePitchBtn, () => { setPaused(false); startMode("pitch"); });
  window.addEventListener("keydown", (e) => {
    if (!e) return;
    if (titleActive) {
      // 14차: 패치노트 모달이 열려 있으면 ESC는 모달부터 닫는다 (42차: 슬롯 관리 모달 먼저)
      if (e.key === "Escape") {
        if (typeof careerSlotsModalOpen === "function" && careerSlotsModalOpen()) { if (e.preventDefault) e.preventDefault(); playSound("ui"); closeCareerSlotsModal(); }
        else if (patchNotesOpen()) { if (e.preventDefault) e.preventDefault(); playSound("ui"); closePatchNotes(); }
        else if (titlePanel) { if (e.preventDefault) e.preventDefault(); closeTitlePanel(); }
      }
      return;
    }
    if (e.key === "Escape" || e.code === "KeyP" || e.key === "p" || e.key === "P") {
      if (e.preventDefault) e.preventDefault();
      if (!e.repeat) togglePause();
      return;
    }
    // 31차: 등장·퇴장 연출 / REPLAY 즉시 스킵 (Space · Enter)
    if (S.walkup && (e.code === "Space" || e.key === " " || e.code === "Enter" || e.key === "Enter")) { if (e.preventDefault) e.preventDefault(); walkupSkip(); return; }
    if (S.replay && (e.code === "Space" || e.key === " " || e.code === "Enter" || e.key === "Enter")) { if (e.preventDefault) e.preventDefault(); replaySkip(); return; }
    if (S.mode === "rtts" && rttsKeydown(e)) return;
    if (e.code === "Space" || e.key === " ") { if (e.preventDefault) e.preventDefault(); onActionBtn(); }
    else if (e.key === "Tab" && !S.careerOn) { if (e.preventDefault) e.preventDefault(); startMode(S.mode === "bat" ? "pitch" : "bat"); }
  });
}

function boot() {
  initEngine();
  resize();
  buildPitchGrid();
  initInput();
  initPerfUI();
  career = loadCareer();
  if (typeof preciseThrowLoad === "function") preciseThrowLoad();   // 20차: 정밀 송구 ON/OFF 설정 복원(기본 ON)
  S.career = career; S.careerOn = false;
  careerResult = (career && career.pending) ? career.pending : null;   // 5차: 클럽 선택 대기 복원
  if (career) setupClub = (career.league === "hs" && careerClub(career.club)) ? career.club : setupClub;
  initTitleUI();
  startMode("bat");
  applyQuality(perf.saved, { silent: true });
  enterTitle();
  let lastT = performance.now();
  let lastNow = lastT;
  // 53차: 첫 실제 렌더가 끝난 뒤에만 #app 공개(그 전까지 인라인 CSS가 #061320 배경만 보여준다 — FOUC/깜빡임 0)
  let bootRevealed = false;
  function revealBoot() {
    if (bootRevealed) return;
    bootRevealed = true;
    if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.add("boot-ready");
  }
  function loop(now) {
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(loop);
    const rafMs = now - lastNow; lastNow = now;
    // refresh-rate probe (first ~48 rAF intervals): 120/144Hz 화면이면 60fps 캡을 켠다 (60Hz는 브라우저 VSync 그대로)
    if (perf.probeN < 48) {
      if (rafMs > 2 && rafMs < 55) perf.rafSamples.push(rafMs);
      perf.probeN++;
      if (perf.probeN >= 48 || (perf.probeN >= 12 && rafMs >= 55)) {
        const srt = perf.rafSamples.slice().sort((a, b) => a - b);
        const med = srt[Math.floor(srt.length / 2)] || 16.7;
        perf.highRefresh = med < 13.5;
        perf.probeN = 999;
      }
    }
    // 48차: 일시정지 중에도 전광판 잠금이 바뀌었으면(더티) 딱 1프레임만 렌더해 텍스처를 화면에 올린다 — 변화 없으면 0회
    if (S.paused) { lastT = now; perf.frameAcc = 0; if (scoreboardDirty) render(now); return; }
    let frameMs = now - lastT;
    if (perf.highRefresh && perf.cap60) {
      // 120/144Hz 모니터: 약 16.7ms마다 한 번만 tick·render (60fps 상한). 게임 속도는 실제 경과 시간 그대로.
      perf.frameAcc += frameMs;
      if (perf.frameAcc < 16.0) return;
      frameMs = perf.frameAcc;
      perf.frameAcc = Math.max(0, perf.frameAcc - 16.667);
    }
    lastT = now;
    if (frameMs > 400) { perf.frames = 0; perf.winDur = 0; return; }   // 탭 전환 복귀 등 긴 공백은 프레임 저하로 세지 않는다
    const dt = Math.min(0.05, Math.max(0.0001, frameMs / 1000));
    if (titleActive) tickTitle(dt); else tick(dt);
    render(now);
    revealBoot();   // 53차: 타이틀 첫 프레임이 실제로 그려진 직후 1회 공개
    // ── FPS 계측 + 60fps 자동 하향(Auto-Governor): rolling ~1.2s < 52fps → 높음→보통→낮음 ──
    perf.frames++; perf.winDur += frameMs;
    if (perf.winDur >= 1200) {
      perf.fps = perf.frames * 1000 / perf.winDur;
      if (perf.showFps) updateFpsChip();
      if (perf.fps < 52 && perf.level !== "low" && now > perf.warmUntil && (now - perf.lastDrop) > 2600) {
        const qi = QUALITY_ORDER.indexOf(perf.level);
        const next = QUALITY_ORDER[Math.min(QUALITY_ORDER.length - 1, qi + 1)];
        perf.auto = true; perf.lastDrop = now;
        applyQuality(next, { auto: true });
        perf.warmUntil = now + 1200;
      } else if (perf.fps < 52 && perf.level === "low" && (perf.dynDpr || 1) > 0.7 && now > perf.warmUntil && (now - perf.lastDrop) > 2600) {
        // '낮음'에서도 52fps 미만이면 해상도만 단계적으로 낮춘다(0.85 → 0.70)
        perf.auto = true; perf.lastDrop = now;
        perf.dynDpr = Math.max(0.7, Math.round(((perf.dynDpr || 1) - 0.15) * 100) / 100);
        applyDynDpr();
        perf.warmUntil = now + 1200;
      }
      perf.frames = 0; perf.winDur = 0;
    }
  }
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(loop);
  else revealBoot();   // 53차: rAF가 없는 환경에서도 화면이 영원히 숨겨지지 않게
}
