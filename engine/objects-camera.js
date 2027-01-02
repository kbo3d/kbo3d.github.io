/**
 * engine/objects-camera.js — 엔진 오브젝트(공·궤적 리본·존 오버레이·조준선·링), 방송 카메라 리그와 감쇠 추적, RIGS 풀·팀 유니폼 입히기
 *   · 주요 진입점: buildBallAndFx/buildZoneGroup · computeCameraGoal/updateCamera/applyCameraNow/debugCam ·
 *     projectToScreen/setAimFromScreen · RIGS/getTeamMatSet 사용처·dressRig/makeDressedRig/createRigs (93차: teamDressKey 홈/원정 키트·엠블럼 패치)
 * · 의존성: engine/core-scene.js, engine/rigs.js, engine/poses-anim.js, engine/app-shell.js.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Engine objects: ball, trail ribbon, particles, zone overlay, aim path, rings
// ─────────────────────────────────────────────────────────────
const ENG = {
  ball: null, trail: null, trailGeo: null, trailPos: null, trailCol: null, trailCount: 0,
  pSmall: null, pBig: null, pSmallPos: null, pSmallCol: null, pBigPos: null, pBigCol: null,
  zoneBat: null, zonePitch: null, aimDots: [], rings: [], flipBat: null, flipState: null,
  swingTrail: null, swingGeo: null, swingPos: null, swingCol: null, swingPts: [],
  flash: null, flashState: null,
  sparks: null, sparkGeo: null, sparkPos: null, sparkCol: null, sparkList: [], camPunch: null,
  lastBall: new T3.Vector3(0, 1, 0),
  glowTex: null, ballMat: null, fovKick: 0
};
const TRAIL_MAX = 42;
const _colCache = {};

function buildBallAndFx() {
  // ball
  ENG.ballMat = new T3.MeshStandardMaterial({ map: BALL_TEX, roughness: 0.46, metalness: 0.0, emissive: 0x1a1a1a });
  ENG.ball = new T3.Mesh(new T3.SphereGeometry(1, 20, 14), ENG.ballMat);
  ENG.ball.castShadow = true; ENG.ball.visible = false;
  worldGroup.add(ENG.ball);

  // trail ribbon
  const tg = new T3.BufferGeometry();
  const pos = new Float32Array(TRAIL_MAX * 2 * 3), col = new Float32Array(TRAIL_MAX * 2 * 3);
  const idx = [];
  for (let i = 0; i < TRAIL_MAX - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  tg.setAttribute("position", new T3.BufferAttribute(pos, 3).setUsage(T3.DynamicDrawUsage));
  tg.setAttribute("color", new T3.BufferAttribute(col, 3).setUsage(T3.DynamicDrawUsage));
  tg.setIndex(idx);
  tg.setDrawRange(0, 0);
  const trail = new T3.Mesh(tg, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide, fog: false }));
  trail.frustumCulled = false; trail.renderOrder = 6;
  worldGroup.add(trail);
  ENG.trail = trail; ENG.trailGeo = tg; ENG.trailPos = pos; ENG.trailCol = col;

  // particles (two size classes)
  ENG.glowTex = toTexture(paintGlow());
  function mkPoints(max, size, alpha) {
    const g = new T3.BufferGeometry();
    g.setAttribute("position", new T3.BufferAttribute(new Float32Array(max * 3), 3).setUsage(T3.DynamicDrawUsage));
    g.setAttribute("color", new T3.BufferAttribute(new Float32Array(max * 3), 3).setUsage(T3.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const pm = new T3.PointsMaterial({ size: size, map: ENG.glowTex, vertexColors: true, transparent: true, opacity: alpha == null ? 0.95 : alpha, depthWrite: false, blending: T3.AdditiveBlending, sizeAttenuation: true, fog: false });
    const pts = new T3.Points(g, pm);
    pts.frustumCulled = false; pts.renderOrder = 7;
    worldGroup.add(pts);
    return pts;
  }
  // smaller, softer glow sprites — contact sparkles were rendering as huge 30px bokeh blobs at the near batting camera
  ENG.pSmall = mkPoints(900, 0.030, 0.85);
  ENG.pBig = mkPoints(600, 0.30, 0.78);
  // 슬라이딩 흙먼지 전용 퍼프: 비가산(NormalBlending) 무광 흙 텍스처 — Additive 발광이던 이전 퍼프는 밝은 주간
  //   내야 흙에서 반짝이는 흰 점처럼 떠 보였다. RGBA 버퍼(4성분)로 RGB는 따뜻한 베이지 틴트, A는 수명 페이드를 담고
  //   (three r128 vertexAlphas), depthWrite:false + NormalBlending으로 흙 위에 부드럽게 얹히며 사라진다.
  ENG.dustTex = toTexture(paintDust());
  {
    const dg = new T3.BufferGeometry();
    dg.setAttribute("position", new T3.BufferAttribute(new Float32Array(240 * 3), 3).setUsage(T3.DynamicDrawUsage));
    dg.setAttribute("color", new T3.BufferAttribute(new Float32Array(240 * 4), 4).setUsage(T3.DynamicDrawUsage));
    dg.setDrawRange(0, 0);
    const dmat = new T3.PointsMaterial({ size: 0.68, map: ENG.dustTex, vertexColors: true, transparent: true, opacity: 1.0, depthWrite: false, blending: T3.NormalBlending, sizeAttenuation: true, fog: false });
    const dpts = new T3.Points(dg, dmat);
    dpts.frustumCulled = false; dpts.renderOrder = 5;
    worldGroup.add(dpts);
    ENG.pDust = dpts;
  }

  // contact spark streaks: additive line segments racing along the batted-ball vector
  const SKMAX = 64;
  const skg = new T3.BufferGeometry();
  const skpos = new Float32Array(SKMAX * 2 * 3), skcol = new Float32Array(SKMAX * 2 * 3);
  skg.setAttribute("position", new T3.BufferAttribute(skpos, 3).setUsage(T3.DynamicDrawUsage));
  skg.setAttribute("color", new T3.BufferAttribute(skcol, 3).setUsage(T3.DynamicDrawUsage));
  skg.setDrawRange(0, 0);
  const sparksMesh = new T3.LineSegments(skg, new T3.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1.0, blending: T3.AdditiveBlending, depthWrite: false, fog: false }));
  sparksMesh.frustumCulled = false; sparksMesh.renderOrder = 8; sparksMesh.visible = false;
  worldGroup.add(sparksMesh);
  ENG.sparks = sparksMesh; ENG.sparkGeo = skg; ENG.sparkPos = skpos; ENG.sparkCol = skcol;

  // bat-swing arc ribbon (golden/white additive trail following the barrel through the zone)
  const SWING_MAX = 80;
  const swg = new T3.BufferGeometry();
  const swpos = new Float32Array(SWING_MAX * 2 * 3), swcol = new Float32Array(SWING_MAX * 2 * 3);
  const swidx = [];
  for (let i = 0; i < SWING_MAX - 1; i++) { const a = i * 2; swidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  swg.setAttribute("position", new T3.BufferAttribute(swpos, 3).setUsage(T3.DynamicDrawUsage));
  swg.setAttribute("color", new T3.BufferAttribute(swcol, 3).setUsage(T3.DynamicDrawUsage));
  swg.setIndex(swidx); swg.setDrawRange(0, 0);
  const swingTrail = new T3.Mesh(swg, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide, fog: false }));
  swingTrail.frustumCulled = false; swingTrail.renderOrder = 7; swingTrail.visible = false;
  worldGroup.add(swingTrail);
  ENG.swingTrail = swingTrail; ENG.swingGeo = swg; ENG.swingPos = swpos; ENG.swingCol = swcol;

  // barrel-contact flash: additive billboard glow that blooms and fades in ~0.2s
  const flash = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial({ map: ENG.glowTex, transparent: true, opacity: 0, blending: T3.AdditiveBlending, depthWrite: false, depthTest: false, side: T3.DoubleSide, fog: false, color: 0xffffff }));
  flash.renderOrder = 9; flash.visible = false;
  worldGroup.add(flash);
  ENG.flash = flash; ENG.flashState = null;

  // strike-zone overlays (batting lens uses thin lines, CF telephoto uses thicker lines)
  ENG.zoneBat = buildZoneGroup(0.014, 0.008);
  ENG.zonePitch = buildZoneGroup(0.034, 0.020);
  worldGroup.add(ENG.zoneBat); worldGroup.add(ENG.zonePitch);

  // pitch break-preview dots
  const dotGeo = new T3.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 17; i++) {
    const m = new T3.Mesh(dotGeo, new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    m.scale.setScalar(0.05); m.visible = false; m.renderOrder = 5;
    worldGroup.add(m); ENG.aimDots.push(m);
  }

  // runner highlight rings
  const ringGeo = new T3.RingGeometry(0.48, 0.64, 30);
  for (let i = 0; i < 4; i++) {
    const m = new T3.Mesh(ringGeo, new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, side: T3.DoubleSide, fog: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4;
    worldGroup.add(m); ENG.rings.push(m);
  }

  // flying bat (home-run bat flip)
  ENG.flipBat = new T3.Mesh(SHG.bat, new T3.MeshStandardMaterial({ map: BAT_TEX, roughness: 0.55 }));
  ENG.flipBat.castShadow = true; ENG.flipBat.visible = false;
  worldGroup.add(ENG.flipBat);

  // RTTS 착지/이동 가이드 — 공유 원형 링 1메시(수비 모드에서만 표시, 드로우콜 +1)
  ENG.rttsMarker = new T3.Mesh(new T3.RingGeometry(0.82, 1.02, 40), new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false, side: T3.DoubleSide, fog: false }));
  ENG.rttsMarker.rotation.x = -Math.PI / 2; ENG.rttsMarker.visible = false; ENG.rttsMarker.renderOrder = 4;
  worldGroup.add(ENG.rttsMarker);
  // RTTS 3차: 동적 타겟 링 바깥 원 — rttsMarker와 같은 RingGeometry(공유) + MeshBasicMaterial 1개(메시 +1, 드로우콜 +1)
  //   공이 내려올수록 바깥 원이 안쪽으로 조여 들며 색/불투명도가 선명해진다
  ENG.rttsRingOuter = new T3.Mesh(ENG.rttsMarker.geometry, new T3.MeshBasicMaterial({ color: 0x9ee7ff, transparent: true, opacity: 0.4, depthWrite: false, side: T3.DoubleSide, fog: false }));
  ENG.rttsRingOuter.rotation.x = -Math.PI / 2; ENG.rttsRingOuter.visible = false; ENG.rttsRingOuter.renderOrder = 3;
  worldGroup.add(ENG.rttsRingOuter);
  // RTTS 내 선수 발밑 식별 링 — 얇은 골드 링 1메시(수비 모드에서만 표시, 드로우콜 +1)
  ENG.rttsSelfRing = new T3.Mesh(new T3.RingGeometry(0.44, 0.50, 36), new T3.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.5, depthWrite: false, side: T3.DoubleSide, fog: false }));
  ENG.rttsSelfRing.rotation.x = -Math.PI / 2; ENG.rttsSelfRing.visible = false; ENG.rttsSelfRing.renderOrder = 4;
  worldGroup.add(ENG.rttsSelfRing);
  buildAimZone3D();   // 31차: 캐주얼 3D 정밀 송구 타깃 존(저폴리 링·원판·앵커 빔 — 조준 중에만 표시)
}

// ═════════════════════════════════════════════════════════════
// 31차: 캐주얼 3D 정밀 송구 타깃 존 — 타겟 베이스 위(가슴 높이)에 실제로 떠 있는 반투명 3D 원판 + 중앙 스윗스팟 + 앵커 빛기둥
//   · 38차: 구간별 색상 구분(더쇼 스타일) — PERFECT 초록 · GOOD 노랑 · OK 주황 · MISS 빨강
//     단위 반경(1) 메시를 두고 scene-sync 의 syncAimZone 이 리그별 T.perfect / T.good / T.ok 로 스케일한다.
//   · 채움(원판·도넛 띠)은 NormalBlending 반투명(가산 눈부심 제거 · 뒤 잔디·야수 비침), 경계 링은 불투명에 가깝게.
//   · 39차(v0.37): 채움·받침 불투명도를 대폭 낮춰(받침 0.08 · 채움 0.13~0.27) 뒤 야수·베이스·잔디가 선명하게 비치게 하고, 경계 테두리 링(0.86~0.92)이 구간 색을 담당한다.
//   · 전부 저폴리 MeshBasicMaterial(depthWrite/depthTest off) — 조준 중에만 visible, 평시 드로우콜 0
//   · 좌표·회전·크기·구간 스케일·색은 scene-sync 의 syncAimZone 이 매 프레임 갱신
// ═════════════════════════════════════════════════════════════
function buildAimZone3D() {
  if (!T3 || !worldGroup) return;
  // 38차: 레거시 컬러 관리(r128 · outputEncoding=sRGBEncoding)에서 의도한 sRGB 색이 그대로 보이게 생성 시 선형 변환
  const lin = (m) => { if (m.color && m.color.convertSRGBToLinear) m.color.convertSRGBToLinear(); return m; };
  const mkMat = (hex, op) => { const m = new T3.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, depthWrite: false, depthTest: false, blending: T3.NormalBlending, side: T3.DoubleSide, fog: false }); return lin(m); };
  const mkGlow = (hex, op) => { const m = new T3.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, depthWrite: false, depthTest: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, fog: false }); return lin(m); };
  const g = new T3.Group(); g.visible = false;
  worldGroup.add(g);
  const z = { grp: g, shapeKey: "" };
  // 받침(어두운 반투명) — 39차: 거의 투명(0.08)으로 낮춰 뒤 잔디·베이스가 그대로 비친다
  z.backing = new T3.Mesh(new T3.CircleGeometry(1, 40), mkMat(0x06121f, 0.08)); z.backing.renderOrder = 10; g.add(z.backing);
  // 구간 채움(단위 반경 1 → scale = T.perfect / T.good / T.ok) — 39차: 기본 0.13~0.16(활성 0.24~0.27)
  z.perfDisc = new T3.Mesh(new T3.CircleGeometry(1, 36), mkMat(0x22c55e, 0.16)); z.perfDisc.renderOrder = 11; g.add(z.perfDisc);
  z.goodBand = new T3.Mesh(new T3.RingGeometry(0.5, 1, 48), mkMat(0xfacc15, 0.16)); z.goodBand.renderOrder = 11; g.add(z.goodBand);
  z.okBand = new T3.Mesh(new T3.RingGeometry(0.7, 1, 48), mkMat(0xf97316, 0.16)); z.okBand.renderOrder = 11; g.add(z.okBand);
  // 경계 테두리 링(선명하게 — 구간 색 구분은 이 링이 담당 · 0.86~0.92)
  z.perfRing = new T3.Mesh(new T3.RingGeometry(0.86, 1, 44), mkMat(0x15803d, 0.88)); z.perfRing.renderOrder = 14; g.add(z.perfRing);
  z.goodRing = new T3.Mesh(new T3.RingGeometry(0.92, 1, 44), mkMat(0xfacc15, 0.90)); z.goodRing.renderOrder = 14; g.add(z.goodRing);
  z.okRing = new T3.Mesh(new T3.RingGeometry(0.94, 1, 48), mkMat(0xf97316, 0.90)); z.okRing.renderOrder = 14; g.add(z.okRing);
  z.beam = new T3.Mesh(new T3.CylinderGeometry(0.012, 0.16, 1, 10, 1, true), mkGlow(0xffd166, 0.22)); z.beam.renderOrder = 9; z.beam.visible = false; worldGroup.add(z.beam);
  z.groundRing = new T3.Mesh(new T3.RingGeometry(0.62, 0.74, 28), mkGlow(0xffd166, 0.5)); z.groundRing.rotation.x = -Math.PI / 2; z.groundRing.renderOrder = 9; z.groundRing.visible = false; worldGroup.add(z.groundRing);
  z.dot = new T3.Mesh(new T3.SphereGeometry(1, 12, 8), mkMat(0x4ade80, 1.0)); z.dot.renderOrder = 16; z.dot.visible = false; worldGroup.add(z.dot);
  z.dotRing = new T3.Mesh(new T3.RingGeometry(1.25, 1.55, 26), mkMat(0xffffff, 0.95)); z.dotRing.renderOrder = 17; z.dotRing.visible = false; worldGroup.add(z.dotRing);
  ENG.aimZone = z;
}

function buildZoneGroup(thick, thin) {
  const grp = new T3.Group();
  grp.position.set(0, 0, PLATE_Z);
  const frameMat = new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, depthWrite: false, side: T3.DoubleSide, fog: false });
  const gridMat = new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.26, depthWrite: false, side: T3.DoubleSide, fog: false });
  const fillMat = new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.045, depthWrite: false, side: T3.DoubleSide, fog: false });
  const xL = ZONE.xL, xR = ZONE.xR, yB = ZONE.yB, yT = ZONE.yT;
  function strip(x1, y1, x2, y2, t, mat) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const m = new T3.Mesh(new T3.PlaneGeometry(len + t, t), mat);
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0);
    m.rotation.z = Math.atan2(dy, dx);
    m.renderOrder = 12;
    grp.add(m); return m;
  }
  strip(xL, yB, xR, yB, thick, frameMat); strip(xL, yT, xR, yT, thick, frameMat);
  strip(xL, yB, xL, yT, thick, frameMat); strip(xR, yB, xR, yT, thick, frameMat);
  for (let k = 1; k <= 2; k++) {
    const x = xL + (xR - xL) * k / 3, y = yB + (yT - yB) * k / 3;
    strip(x, yB, x, yT, thin, gridMat); strip(xL, y, xR, y, thin, gridMat);
  }
  const fill = new T3.Mesh(new T3.PlaneGeometry(xR - xL, yT - yB), fillMat);
  fill.position.set((xL + xR) / 2, (yB + yT) / 2, 0); fill.renderOrder = 11;
  grp.add(fill);
  grp.visible = false;
  return grp;
}

// ─────────────────────────────────────────────────────────────
// Camera rigs (broadcast style) + smooth damping
// ─────────────────────────────────────────────────────────────
let camCat = "";
function setCameraView(snap) {
  if (snap) { camSnapNext = true; }
}
function snapPlayCamera() { camSnapNext = true; }
// ── 79차: 투수 시점 타격 임팩트 홀드 — 배트에 맞는 순간(S.play.t = 0)부터 0.24초(약 14프레임) 동안 마운드 투수 시점을 그대로 유지해
//   맞는 순간·팔로스루를 보여 주고, 홀드가 끝나는 첫 프레임(t >= 0.24)에 인플레이/파울 추적 카메라로 한 번에 컷한다.
//   (투수 모드 pitch · RTTS 투수 isRttsP 전용 — 타자 모드 bat · 야수 RTTS 는 무변경)
const PITCH_CONTACT_HOLD = 0.24;
let _pitchHoldOn = false;
function pitchHoldNow() {
  const pc = (S.mode === "pitch") || (typeof isRttsP === "function" && isRttsP());
  return !!(pc && S.phase === "play" && S.play && S.play.stage !== "caught" && S.play.t < PITCH_CONTACT_HOLD);
}
// ── 22차: 투수 시점 카메라 — 마운드 뒤 센터에서 ABS 존을 담고, 투구가 날아가는 동안(pr 0→1) 가까워지며 존·궤적을 따라간다 (뷰포트 비율별 화각 보정)
// ── 72차: 초망원(z0 45.6m · FOV 6.9°/8.4°)은 Z축 깊이 속도를 눌러 150km/h 포심이 슬라이더보다 느려 보였다 →
//   카메라를 당기고 화각을 넓혀 앞뒤 원근감을 살리고, 고속 직구(포심·투심 142km/h+)는 비행 중 화각을 가속해 넓히는 FOV 펀치
//   (공의 겉보기 지름이 미트까지 2배 이상 급감)를 준다. 변화구는 가까워지며 화각이 살짝 넓어진다.
// ── 77차: 투수 전신 프레이밍 — 기존엔 투수 머리(y≈1.95m)를 화면 56%에 앉혀(마운드 뒤 35m) 허리 아래가 하단 투수 도크에 가렸다.
//   이제 화면 상단 앵커(타자 배트 끝, 콜아웃 바로 아래)와 하단 앵커(투수 발끝, 도크 바로 위)를 px 로 고정하고,
//   화각(fov0)은 기준 카메라(z0 42m · 높이 4.4m)에서 두 앵커 px 에 맞도록 역산, 매 프레임 카메라 높이(cy)와 시선(lookY)을
//   (배트 끝 → 발끝) 각도차 = u·(ndcTop − ndcFeet) 으로 푼다 — 전 해상도에서 투수 발끝~모자 끝이 도크 위에 온전히 들어오고
//   그 위로 스트라이크존·타자·포수가 가려지지 않는다. FOV 펀치/변화구 화각 폭(가로 1.45°/1.0° · 세로 1.6°)은 72차 그대로다.
const PITCH_FAST_KMH = 142;        // 72차: 총알 체감 직구 하한(포심·투심)
const PITCH_FAST_FOV_D = 1.45;      // 72차 펀치 폭(9.15→10.6) 그대로 — 고속 직구 미트 도달 시 화각 = fov0 + 1.45
const PITCH_FAST_FOV_D_PORT = 1.6;  // 72차 세로 펀치 폭(10.9→12.5) 그대로
const PITCH_SLOW_FOV_D = 1.0;       // 72차 변화구 화각 확장 폭(9.15→10.15) 그대로
const PITCH_Z0 = 42.0;              // 77차: 마운드 뒤 카메라 거리 (72차 35.0 → 42.0)
const PITCH_Z0_CY = 4.4;            // 77차: 기준 카메라 높이 — fov0 를 화면 앵커에 맞춰 역산
const PITCH_Z0_PUSH = 2.2;          // 77차: 변화구 비행 중 다가가는 거리 (72차 4.9 → 2.2, 전신 프레이밍 유지)
const PITCH_FEET_Y = 0.265;         // 마운드 위 투수 발끝 높이 (syncPitcher gy)
const PITCH_BATTOP_Y = 1.654, PITCH_BATTOP_Z = 0.26;   // 타자 배트 끝(타석) — 상단 앵커 월드점
let _pitchAnchor = { key: "", top: 0, feet: 0 };
let _pitchCy = PITCH_Z0_CY;
function pitchAnchors() {
  // 화면 앵커 px — top: 상단 HUD 아래 콜아웃(1줄) 바로 밑, feet: 투수 도크 top − 여백. 뷰포트·모드별 1회 실측 후 캐시
  const hh = (typeof H === "number" && H) ? H : 640;
  const asp = (typeof W === "number" && W && H) ? (W / Math.max(1, H)) : 1.6;
  const key = (typeof W === "number" ? W : 0) + "x" + hh + ((typeof S !== "undefined" && S.mode === "rtts") ? "r" : "p");
  if (_pitchAnchor.key === key) return _pitchAnchor;
  const margin = Math.max(12, hh * 0.03);
  let top = 0, dock = 0, dockShown = false;
  try {
    dockShown = (typeof ui !== "undefined" && ui.dockPitch && ui.dockPitch.classList) ? !ui.dockPitch.classList.contains("hidden") : false;
    if (dockShown) {
      const cs = getComputedStyle(document.documentElement);
      const ct = parseFloat(cs.getPropertyValue("--callout-top"));      // 상단 HUD 하단 + 6px
      const mb = parseFloat(cs.getPropertyValue("--metrics-bottom"));   // 화면 맨 아래 → 보이는 투수 도크 top + 6px
      if (isFinite(ct) && ct > 0) top = ct + 22;
      if (isFinite(mb) && mb > 0 && mb < hh) dock = hh - mb + 6;
    }
  } catch (e) {}
  // 시작 직후(HUD 실측 전 8px 기본값 등)의 값은 캐시하지 않고, 실제 투수 도크가 보이며 값이 정상 범위일 때만 고정한다
  if (dockShown && top > hh * 0.04 && top < hh * 0.35 && dock > top + hh * 0.25 && dock < hh * 0.95) {
    _pitchAnchor = { key: key, top: top, feet: dock - margin };
    camSnapNext = true;   // 앵커가 처음 잡힌 프레임에 새 구도로 바로 스냅(시작 직후 1~2초 글라이드 방지)
    return _pitchAnchor;
  }
  const fbTop = hh <= 500 ? 68 : (asp < 0.8 ? Math.round(hh * 0.15) : 128);
  const fbFeet = hh <= 500 ? 225 : (asp < 0.8 ? Math.round(hh * 0.76) : Math.round(hh * 0.727));
  return { key: "", top: top > 0 ? top : fbTop, feet: dock > top + hh * 0.25 ? dock - margin : fbFeet };
}
function pitchCamGoal(pr) {
  pr = clamp(pr || 0, 0, 1);
  const aspect = (typeof W === "number" && W && H) ? (W / Math.max(1, H)) : 1.6;
  const isPort = aspect < 0.8;
  const hh = (typeof H === "number" && H) ? H : 640;
  const an = pitchAnchors();
  const ndcTop = 1 - 2 * an.top / hh, ndcFeet = 1 - 2 * an.feet / hh;
  // 기준 화각 fov0: 기준 카메라(z0, 4.4m)에서 (배트 끝 → 발끝) 각도차가 두 앵커 px 차이에 그대로 앉도록 역산
  const u0 = (Math.atan2(PITCH_BATTOP_Y - PITCH_Z0_CY, PITCH_Z0 - PITCH_BATTOP_Z) - Math.atan2(PITCH_FEET_Y - PITCH_Z0_CY, PITCH_Z0 - MOUND_Z)) / (ndcTop - ndcFeet);
  const fov0 = (isFinite(u0) && u0 > 0.05) ? clamp(2 * Math.atan(u0) * 180 / Math.PI, 6, 24) : (isPort ? 10.9 : 9.15);
  const info = (typeof S !== "undefined" && (S.phase === "pitch" || pitchHoldNow())) ? S.pitchInfo : null;   // 79차: 홀드 중에도 직전 투구의 fast/slow 화각 펀치를 그대로 이어 간다
  const fast = !!(info && (info.key === "four" || info.key === "two") && (info.kmh || 0) >= PITCH_FAST_KMH);
  const camZ = fast ? lerp(PITCH_Z0, PITCH_Z0 - 0.3, pr) : lerp(PITCH_Z0, PITCH_Z0 - PITCH_Z0_PUSH, pr);
  const fov = fast ? lerp(fov0, fov0 + (isPort ? PITCH_FAST_FOV_D_PORT : PITCH_FAST_FOV_D), Math.pow(pr, 1.5)) : lerp(fov0, fov0 + PITCH_SLOW_FOV_D, pr);
  // 카메라 높이 cy: (배트 끝 고도 − 발끝 고도) 각도차가 u·(ndcTop − ndcFeet) 가 되는 높이 — cy 에 단조 증가 → 뉴턴 5회
  const dT = camZ - PITCH_BATTOP_Z, dP = camZ - MOUND_Z, u = Math.tan(fov * Math.PI / 360);
  const target = u * (ndcTop - ndcFeet);
  let cy = _pitchCy;
  for (let i = 0; i < 5; i++) {
    const dtY = PITCH_BATTOP_Y - cy, dpY = PITCH_FEET_Y - cy;
    const g = Math.atan2(dtY, dT) - Math.atan2(dpY, dP) - target;
    const dg = -dT / (dT * dT + dtY * dtY) + dP / (dP * dP + dpY * dpY);
    if (!isFinite(dg) || Math.abs(dg) < 1e-9) break;
    cy = clamp(cy - g / dg, 2.2, 6.4);
  }
  _pitchCy = cy;
  const lookY = cy + (camZ - PLATE_Z) * Math.tan(Math.atan2(PITCH_BATTOP_Y - cy, dT) - u * ndcTop);
  camGoal.px = 0; camGoal.py = cy; camGoal.pz = camZ;
  camGoal.tx = 0.0; camGoal.ty = lookY; camGoal.tz = PLATE_Z;
  camGoal.fov = fov;
}
// 31차: 홈런 공이 담장을 넘어 시야에서 사라졌는지 — 넘어간 뒤(또는 공이 화면 밖으로 사라지거나 낮게 떨어지면) 공 추적을 멈추고 베이스 트롯 카메라로
function hrTrotNow(p) {
  if (!p) return false;
  if (p.hr && p.stage === "hr" && (p.stageT > 0.55 || !S.ball.visible || S.ball.y < 8)) return true;
  if (p.hr && p.stage !== "hr") return true;
  return false;
}
function computeCameraGoal() {
  if (titleActive) {
    // ── 4차: 타이틀 배경 카메라 — 챔피언스 필드를 천천히 좌우로 패닝(±34°, 약 45초 주기), 높낮이도 미세하게 숨 쉰다 ──
    camCat = "title";
    const a = Math.sin(titleT * 0.13) * 0.40;             // ±23° — 백네트 뒤 조명타워(±38,-27)를 피하는 각도
    const R = 74 + Math.sin(titleT * 0.08) * 4;
    camGoal.px = Math.sin(a) * R;
    camGoal.py = 22 + Math.sin(titleT * 0.065) * 2.2;
    camGoal.pz = 30 - Math.cos(a) * R;
    camGoal.tx = Math.sin(a * 0.5) * 4;
    camGoal.ty = 4.5;
    camGoal.tz = 40;
    camGoal.fov = 52;
    return;
  }
  if (S.replay) {
    // ── 31차: TV 중계 스타일 REPLAY — 포커스(플레이 지점) 주위를 천천히 도는 슬로우 텔레포토 앵글(시작 시 컷) ──
    const r = S.replay;
    if (camCat !== "replay") camSnapNext = true;
    camCat = "replay";
    const u = clamp(r.t / r.dur, 0, 1);
    if (r.kind === "hr") {
      // 홈런 리플레이: 하이-홈 중계 앵글 — 구장 전체·담장·공 궤적이 한 화면에
      camGoal.px = clamp(r.focus.x * 0.1, -3, 3) + (u - 0.5) * 2.4;
      camGoal.py = 13.5;
      camGoal.pz = -11.0;
      camGoal.fov = 46;
    } else {
      const ang = r.a0 + (u - 0.5) * 0.55;
      camGoal.px = clamp(r.focus.x + Math.sin(ang) * r.dist, -36, 36);
      camGoal.py = r.h;
      camGoal.pz = clamp(r.focus.z - Math.cos(ang) * r.dist, -18, 70);
    }
    // 재생 중인 공(REPLAY 프레임 보간)을 렌더 루프처럼 따라가며 프레이밍 — 공이 없으면 포커스 고정
    const rb = (typeof replayBallNow === "function") ? replayBallNow() : null;
    if (rb && rb.vis) {
      camGoal.tx = rb.x; camGoal.tz = rb.z;
      // 홈런 리플레이는 공만 쫓아 하늘만 보이지 않게 시선을 낮춰 중계 구도(구장 하단 2/3 + 공 상단)로 프레이밍
      camGoal.ty = (r.kind === "hr") ? clamp(2.2 + rb.y * 0.36, 2.2, 17) : clamp(rb.y, 0.6, 44);
    }
    else { camGoal.tx = r.focus.x; camGoal.ty = r.focus.y; camGoal.tz = r.focus.z; }
    if (r.kind !== "hr") camGoal.fov = r.fov;
    return;
  }
  // 79차: 투수 시점 타격 임팩트 홀드 — 홀드가 막 끝난 첫 프레임(t >= 0.24)에 추적 카메라로 깔끔하게 컷
  //   (RTTS 분기로 일찍 빠지는 rttsP 도 여기서 함께 처리)
  const pitchHold = pitchHoldNow();
  if (_pitchHoldOn && !pitchHold) camSnapNext = true;
  _pitchHoldOn = pitchHold;
  if (S.mode === "rtts") {
    camCat = "rtts";
    rttsComputeCameraGoal();
    rttsCamArc();   // 13차: 수동 드래그 오프셋(좌우 yaw·상하 pitch)을 자동 추적 카메라 위에 공전으로 얹는다 (오프셋 0이면 무변화)
    return;
  }
  const b = S.ball, p = S.play;
  const inPlay = S.phase === "play" && p && p.kind === "hit";
  // 파울 타구 카메라: 포구되지 않은 파울 타구가 날아가는 동안 + 파울 콜(dead) 구간에 공 자체를 따라간다
  const foulCam = !!(p && p.kind === "hit" && !p.caught && (p.foulContact || p.foul) && (S.phase === "play" || S.phase === "dead"));
  // 92차: 투수 시점(pitch 모드 · RTTS 투수) 뜬공/팝플라이 카메라 앙각 상한 — 높은 공을 따라 하늘로 치솟아
  //   그라운드·수비수가 화면 아래로 사라지던 것 수정. 프레이밍용 공 높이는 16m 상한(→ 앙각 사실상 수평, 최대 12.6°),
  //   화각은 실제 공 높이까지 담되 50° 를 넘기지 않게 안정화. (타자 모드 bat · 야수 RTTS 는 기존 그대로 0-diff)
  const PITCH_FLY_FRAME_Y = 16.0, PITCH_FLY_MIDA = 0.22, PITCH_FLY_FOV_MAX = 50;
  const pitcherPov = (S.mode === "pitch") || (typeof isRttsP === "function" && isRttsP());
  const frameY = pitcherPov ? Math.min(b.y, PITCH_FLY_FRAME_Y) : b.y;
  let cat = "";
  if (pitchHold) {
    // 79차: 투수 시점 타격 임팩트 홀드 — 맞는 순간부터 0.24초까지 마운드 투수 시점 그대로(임팩트·팔로스루 노출)
    cat = "pitchmode";
    pitchCamGoal(1.0);
  } else if (inPlay && (p.willHR || p.hr) && p.batFlip && p.batFlipT < 1.55 && p.t >= 0.22) {
    // ── home-run bat-flip cut (after the 0.22s contact hold): low, tight, 1.55s ──
    cat = "hrflip";
    const bw = batterWalk(p.batFlipT) || { x: 0, z: 0 };
    const bx = BATTER_BOX.x + bw.x, bz = BATTER_BOX.z + bw.z;
    const push = clamp(p.batFlipT / 1.55, 0, 1);
    // low camera off the third-base side: batter turns to 1B in 3/4 profile, bat spinning up in frame
    camGoal.px = lerp(-2.95, -2.35, push); camGoal.py = lerp(0.76, 0.92, push); camGoal.pz = lerp(3.45, 2.80, push);
    camGoal.tx = bx + 0.10; camGoal.ty = lerp(1.52, 1.44, push); camGoal.tz = bz + 0.16;
    camGoal.fov = lerp(57, 50, push);
  } else if (inPlay && p.stage === "caught") {
    cat = "caught";
    const cf = (p.caughtBy != null && p.caughtBy >= 0) ? getDefender(p.caughtBy) : null;
    const fx = cf ? cf.x : b.x, fz = cf ? cf.z : b.z;
    const dl = Math.hypot(fx, fz) || 1;
    const ux = fx / dl, uz = fz / dl;
    const back = clamp(dl * 0.34, 4.5, 9.5);
    camGoal.px = fx - ux * back + 1.4; camGoal.py = 2.9 + Math.min(3.3, dl * 0.05); camGoal.pz = fz - uz * back - 1.2;
    // a diving catch finishes on the grass: hold the framing lower while he is still prone and ease back up to chest height as he rises
    const diveLow = p.diveCatch ? (1 - clamp((cf && cf._diveRecover) || 0, 0, 1)) : 0;
    camGoal.tx = fx; camGoal.ty = 1.15 - diveLow * 0.50; camGoal.tz = fz;
    camGoal.fov = clamp(36 - dl * 0.09, 19, 36);
  } else if (inPlay && (p.stage === "windup" || p.stage === "throw" || p.stage === "after")) {
    // ── throw / relay: smoothly tracks both the ball and the target bag with wider FOV so it never loses the ball ──
    cat = "throw";
    const tp = throwDestPos(p);
    const lead = p.stage === "throw" ? 0.35 : 0.12;
    const fx = tp ? lerp(b.x, tp.x, lead) : b.x;
    const fz = tp ? lerp(b.z, tp.z, lead) : b.z;
    const distTB = tp ? Math.hypot(tp.x - b.x, tp.z - b.z) : 12;
    camGoal.px = clamp(fx * 0.22, -10, 18);
    camGoal.py = 7.6 + clamp(distTB * 0.06, 0, 4.0);
    camGoal.pz = clamp(fz * 0.25 - 11.5, -14, 24);
    camGoal.tx = fx;
    camGoal.ty = Math.max(1.0, b.y * 0.55);
    camGoal.tz = fz;
    camGoal.fov = clamp(28 + distTB * 0.38, 28, 48);
  } else if (inPlay && (p.hr || p.willHR) && p.batFlip && p.batFlipT >= 1.55 && !hrTrotNow(p)) {
    // ── follow the ball out over the fence (stadium + fireworks in frame) — 31차: 공이 담장을 넘어 시야를 벗어나면(아래 hrTrotNow) 즉시 베이스 트롯 카메라로 전환 ──
    cat = "hr";
    const lb = ENG.lastBall;
    camGoal.px = clamp(lb.x * 0.16, -10, 10); camGoal.py = 5.2 + clamp(lb.y * 0.10, 0, 2.2); camGoal.pz = clamp(lb.z * 0.30, 4, 30);
    camGoal.tx = lb.x * 0.85; camGoal.ty = Math.max(2.0, lb.y * 0.80); camGoal.tz = lb.z;
    const dhr = Math.hypot(camGoal.tx - camGoal.px, camGoal.tz - camGoal.pz);
    const topHr = Math.atan2((lb.y + 3.5) - camGoal.py, dhr), botHr = Math.atan2(2.0 - camGoal.py, dhr);
    camGoal.ty = camGoal.py + Math.tan(topHr * 0.76 + botHr * 0.24) * dhr;
    camGoal.fov = clamp(((topHr - botHr) * 180 / Math.PI) / 0.78, 16, 54);
  } else if (p && p.kind === "hit" && p.hr && (S.phase === "play" || S.phase === "dead")) {
    // ── 31차: 홈런 베이스 트롯 팔로우 — 하늘·빈 관중석 대신 홈플레이트 뒤 높은 중계 앵글에서 타자주자를 부드럽게 팬하며 지켜본다 ──
    cat = "hrtrot";
    let rx = 0, rz = 0, track = null;
    for (let i = 0; i < S.runners.length; i++) {
      const r0 = S.runners[i];
      if (r0.isBatter && r0.state !== "out") { track = r0; break; }
      if (!track && r0.state !== "out" && r0.state !== "score") track = r0;
    }
    if (track) {
      if (track.state === "score") { rx = HOME_POS.x; rz = HOME_POS.z; }
      else { rx = track.x; rz = track.z; }
    }
    const dT = Math.hypot(rx * 0.42 - rx, rz * 0.42 - rz - 13.4);
    camGoal.px = clamp(rx * 0.42, -9, 9);
    camGoal.py = 7.8;
    camGoal.pz = -13.4 + clamp(rz * 0.06, 0, 3.0);
    camGoal.tx = rx * 0.94; camGoal.ty = 1.15; camGoal.tz = rz * 0.94;
    camGoal.fov = clamp(30 + dT * 0.42, 32, 52);
  } else if (foulCam && p.t >= 0.05) {
    // ── foul-ball tracking camera: follows the ball itself out of play (no chaser blend — fielders can't reach a foul ball) ──
    cat = "foul";
    const dist = Math.hypot(b.x, b.z);
    const tt = clamp(dist / 92, 0, 1);
    // stay on the home side of the play: slide a little with the ball, rise, and never back up past the backstop
    camGoal.px = clamp(b.x * 0.18, -8, 8);
    camGoal.py = 7.1 + clamp(frameY * 0.12, 0, 2.6) + tt * 1.4;
    camGoal.pz = clamp(-13.6 + tt * 5.2, -13.6, -6.0);
    // home-stands / backstop fouls: keep the look point in front of the plate bowl so the camera never swings behind the backstop
    const fx = b.x;
    const fz = Math.max(b.z, -3.5);
    const d3 = Math.max(10, Math.hypot(fx - camGoal.px, fz - camGoal.pz));
    // auto-frame: ball near the top of the frame, foul ground & the fielder reaction at the bottom
    const topA = Math.atan2((frameY + 3.2) - camGoal.py, d3);
    const botA = Math.atan2(0.0 - camGoal.py, d3);
    let midA = topA * 0.52 + botA * 0.48;
    if (pitcherPov) midA = Math.min(midA, PITCH_FLY_MIDA);
    camGoal.tx = fx;
    camGoal.ty = camGoal.py + Math.tan(midA) * d3;
    camGoal.tz = fz;
    camGoal.fov = pitcherPov
      ? clamp(((Math.max(topA, Math.min(Math.atan2((b.y + 3.2) - camGoal.py, d3), midA + 0.46)) - botA) * 180 / Math.PI) / 0.68, 30, PITCH_FLY_FOV_MAX)
      : clamp(((topA - botA) * 180 / Math.PI) / 0.68, 30, 54);
  } else if (inPlay && p.t >= 0.22) {
    // ── live ball tracking broadcast camera (after a crisp glimpse of contact & swing!) ──
    cat = "track";
    const ch = (p.chaserIdx != null && p.chaserIdx >= 0) ? getDefender(p.chaserIdx) : null;
    const dist = Math.hypot(b.x, b.z);
    const t = clamp(dist / 92, 0, 1);
    const gk = p.stage === "ground" ? 0.48 : 0.30;
    const focusX = ch ? lerp(b.x, ch.x, gk) : b.x;
    const focusZ = ch ? lerp(b.z, ch.z, gk) : b.z;
    camGoal.px = clamp(focusX * 0.11, -5, 5);
    camGoal.py = 7.3 + clamp(frameY * 0.13, 0, 2.8) + t * 1.5;
    camGoal.pz = -13.6 + t * 5.2;
    camGoal.tz = focusZ;
    const d3 = Math.max(10, Math.hypot(focusX - camGoal.px, focusZ - camGoal.pz));
    // auto-frame: ball height on top, the play on the ground at the bottom (kept from over-zooming)
    const topA = Math.atan2((frameY + 4.2) - camGoal.py, d3);
    const botA = Math.atan2(0.0 - camGoal.py, d3);
    let midA = topA * 0.50 + botA * 0.50;
    if (pitcherPov) midA = Math.min(midA, PITCH_FLY_MIDA);
    camGoal.tx = focusX;
    camGoal.ty = camGoal.py + Math.tan(midA) * d3;
    camGoal.fov = pitcherPov
      ? clamp(((Math.max(topA, Math.min(Math.atan2((b.y + 4.2) - camGoal.py, d3), midA + 0.46)) - botA) * 180 / Math.PI) / 0.66, 30, PITCH_FLY_FOV_MAX)
      : clamp(((topA - botA) * 180 / Math.PI) / 0.66, 30, 54);
  } else if (S.mode === "bat") {
    // ── batting broadcast lens: closer & centered on the strike zone, pulls back on contact to show the full swing ──
    cat = "mode";
    const breathe = Math.sin(S.t * 1.1) * 0.012;
    camGoal.px = -0.12; camGoal.py = 1.40 + breathe; camGoal.pz = -2.50;
    camGoal.tx = 0.0; camGoal.ty = 0.72; camGoal.tz = 5.0;
    camGoal.fov = 57;
    // 스윙 팔로스루 프레이밍: 커진 피니시(왼어깨·등 뒤까지 감기는 배트) 실루엣과 손·양팔꿈치·노브(피니시엔 배트 끝까지)가 왼쪽 화면 밖으로 나가지 않게, 컨택 직후~피니시 동안만
    // 카메라를 왼쪽(px 62cm)·화각 +12°·시선 -12cm로 민다(투구 중 조준 화면은 그대로 — 스윙 전 swFollow=0).
    let swFollow = 0;
    if (S.batSwing > 0) {
      const rawS = 1 - S.batSwing;
      const swS = rawS < 0.458 ? 0.42 * Math.pow(rawS / 0.458, 1.35) : 0.42 + 0.58 * (1 - Math.pow(1 - (rawS - 0.458) / 0.542, 1.7));
      swFollow = smooth(0.42, 0.56, swS);
    } else if (S.batRecover > 0) {
      swFollow = smooth(0.30, 0.62, S.batRecover);
    }
    camGoal.px -= 0.62 * swFollow; camGoal.fov += 12.0 * swFollow; camGoal.tx -= 0.12 * swFollow;
    if (inPlay && p.t < 0.22) {
      // brief crisp glimpse of contact & follow-through before tracking the ball
      const ft = clamp(p.t / 0.22, 0, 1);
      const e = ft * ft * (3 - 2 * ft);
      camGoal.pz = -2.50 - e * 0.70;
      camGoal.py = 1.40 + e * 0.22;
      camGoal.tx = 0.0 + clamp(b.x * 0.04, -0.8, 0.8) * e;
      camGoal.ty = 0.72 + clamp((b.y - 1.0) * 0.14, -0.1, 0.6) * e;
      camGoal.fov = 57 + e * 9;
    } else if (S.phase === "pitch" && S.pitchInfo) {
      const pr = clamp((MOUND_Z - b.z) / (MOUND_Z - PLATE_Z), 0, 1);
      camGoal.py += pr * 0.03; camGoal.ty -= pr * 0.05; camGoal.fov = 57 - pr * 4.0; camGoal.pz += pr * 0.12;
    } else if (S.phase === "windup") {
      const w = clamp((S.pitchAnim || 0) / PITCH_RELEASE_A, 0, 1);
      camGoal.fov = 57 - w * 1.0;
    }
  } else {
    // ── 22차 pitching mode: 마운드 뒤 센터에서 ABS 존을 화면 42% 높이에 크게 담는 텔레포토 구도 ──
    // (pitchCamGoal 공용 — RTTS 투수 카메라도 같은 함수를 쓴다) · 투구 중에는 홈 쪽으로 살짝 밀고 들어간다.
    cat = "pitchmode";
    const pr = (S.phase === "pitch" && S.pitchInfo) ? clamp((MOUND_Z - b.z) / (MOUND_Z - PLATE_Z), 0, 1) : 0;
    pitchCamGoal(pr);
  }
  if (cat !== camCat) {
    const prevCat = camCat;
    camCat = cat;
    // Smooth continuous blend on live play transitions (especially CF catch / pickup -> throw)
    const smoothLive =
      (prevCat === "track" && (cat === "caught" || cat === "throw")) ||
      (prevCat === "caught" && cat === "throw") ||
      (prevCat === "throw" && cat === "caught") ||
      (prevCat === "mode" && cat === "track") ||
      (prevCat === "mode" && cat === "foul") ||
      (prevCat === "pitchmode" && cat === "track") ||
      // 71차: 투수 시점 복귀 — 타구 추적/파울/포구/송구/배트플립 뒤 투구 카메라로 돌아올 때 1프레임 스냅(180° 홱 돎)을 없앤다.
      //   (전진 컷은 위 smoothLive + 타격 순간 startBattedBall 의 snapPlayCamera() 그대로 — 타자가 칠 때만 빠른 컷 유지)
      (prevCat === "track" && cat === "pitchmode") ||
      (prevCat === "foul" && cat === "pitchmode") ||
      (prevCat === "caught" && cat === "pitchmode") ||
      (prevCat === "throw" && cat === "pitchmode") ||
      (prevCat === "hrflip" && cat === "pitchmode") ||
      (prevCat === "hr" && cat === "pitchmode") ||
      // 31차: 홈런 시퀀스 — 빠던 앵글 → 외야 공 추적 → 베이스 트롯 → 다음 타석으로 끊김 없이 보간
      (prevCat === "hrflip" && cat === "hr") ||
      (prevCat === "hr" && cat === "hrtrot") ||
      (prevCat === "hrflip" && cat === "hrtrot") ||
      (prevCat === "hrtrot" && cat === "mode") ||
      (prevCat === "hrtrot" && cat === "pitchmode");
    if (!smoothLive) camSnapNext = true;
  }
}
let debugCamOn = false;
function debugCam(px, py, pz, tx, ty, tz, fov) {
  if (px == null) { debugCamOn = false; return; }
  debugCamOn = true;
  camGoal.px = px; camGoal.py = py; camGoal.pz = pz; camGoal.tx = tx; camGoal.ty = ty; camGoal.tz = tz; camGoal.fov = fov || 55;
  camSnapNext = true;
}
function updateCamera(dt) {
  if (!debugCamOn) computeCameraGoal();
  // 71차: 투수 시점(pitch 모드 · RTTS 투수) 카메라 전환 — 타자가 친 인플레이/파울 추적(phase 'play')과 실제 투구 비행(phase 'pitch')만
  //   기존 추종 속도를 그대로 유지하고, 그 외(마운드 복귀 · dead/aim/walkup 전환 · 마운드 진입)는 감쇠를 낮춰 홱 돌지 않고 부드럽게 수렴시킨다.
  //   (타격 순간의 컷은 startBattedBall 의 snapPlayCamera() 그대로 — 투수 모드는 타격~추적만 빠르게)
  const pitcherCam = (S.mode === "pitch") || (typeof isRttsP === "function" && isRttsP());
  const pitchSmooth = pitcherCam && S.phase !== "play" && S.phase !== "pitch";
  const rttsDragHeld = (typeof rttsCamDrag !== "undefined" && rttsCamDrag && rttsCamDrag.active);   // 수동 드래그 중에는 기존 즉각 추종 유지
  const PITCH_CAM_SPD = 1.8;   // 투수 비타격 전환 감쇠 (1/s) — 기존 5.5(pitch) / 3.4(rtts) 대비 부드럽게
  const dampSpd = S.mode === "rtts"
    ? ((S.phase === "play" && S.play) ? (S.play.stage === "caught" ? 5.0 : ((S.play.stage === "air" && S.play.launch >= 12 && (S.rttsPos === "LF" || S.rttsPos === "CF" || S.rttsPos === "RF")) ? 8.0 : 4.6)) : (pitchSmooth ? (rttsDragHeld ? 3.4 : PITCH_CAM_SPD) : 3.4))
    : (camCat === "foul"
      ? ((S.play && S.play.t < 0.42) ? 20.0 : 13.0)
      : (S.phase === "play" && S.play)
        ? (camCat === "caught" ? 5.0
          : (S.play.stage === "throw" || S.play.stage === "windup") ? 7.5
          : 8.0)
        : (pitchSmooth ? PITCH_CAM_SPD : 5.5));
  // 스윙 팔로스루 팬(swFollow)이 빠른 스윙 박자 안에서도 제때 따라가도록, 타격 중(bat 모드 mode 카메라)에는 응답을 11/s로 살짝 올린다
  // (스윙 전에는 목표가 그대로라 화면 변화 0 — 컨택 뒤 커진 아크를 따라가는 후반 팬에만 영향)
  // 22차: 정밀 송구 조준 중에는 실시간 18/s 로 빠르게 타겟 베이스 시선으로 회전(0.14~0.20초 수렴 — tick 이 실시간 rawDt 를 넘김)
  const followSpd = S.rttsAim ? 18.0 : ((S.mode === "bat" && camCat === "mode" && (S.batSwing > 0 || S.batRecover > 0)) ? 11.0 : dampSpd);
  let k = camSnapNext ? 1 : (1 - Math.exp(-Math.max(0, dt) * followSpd));
  camSnapNext = false;
  if (pitchSmooth && !rttsDragHeld && k < 1) {
    // 76차: 먼 외야 플라이 아웃 뒤 마운드 복귀 — 현재 카메라 ↔ 목표 마운드 카메라의 거리 차가 크거나(>14m)
    //   시선 방향 차가 크면(dot < 0.3 ≈ 72° 초과 · 외야/타구 추적 → 마운드) 71차의 3초 느린 slerp(땅을 보며 도는 현상) 대신 즉시 컷한다.
    //   (실제 야구 중계·MLB The Show처럼 외야 아웃 → 마운드 컷 · dead→aim→walkup 같은 작은 전환은 기존 부드러운 slerp 유지)
    const pdx = camGoal.px - cam.px, pdy = camGoal.py - cam.py, pdz = camGoal.pz - cam.pz;
    const cdx = cam.tx - cam.px, cdy = cam.ty - cam.py, cdz = cam.tz - cam.pz;
    const gdx = camGoal.tx - camGoal.px, gdy = camGoal.ty - camGoal.py, gdz = camGoal.tz - camGoal.pz;
    const cl = Math.hypot(cdx, cdy, cdz) || 1, gl = Math.hypot(gdx, gdy, gdz) || 1;
    const cdot = clamp((cdx * gdx + cdy * gdy + cdz * gdz) / (cl * gl), -1, 1);
    if (Math.hypot(pdx, pdy, pdz) > 14 || cdot < 0.3) k = 1;
  }
  if (pitchSmooth && !rttsDragHeld && k < 1) {
    // 71차: 투수 시점 복귀 — 위치는 같은 감쇠로 이동하되, 시선은 목표 시선으로 구면 선형 보간(일정 각속도)한다.
    //   (마운드 시점↔타구 추적 시점은 정반대(≈180°)라 위치·시선 목표를 그대로 선형 보간하면 시선 목표를 지날 때
    //    각속도가 순간 폭주(플립)한다 — 시선 방향 자체를 같은 감쇠율로 회전시켜 홱 돌지 않게)
    const fx0 = cam.tx - cam.px, fy0 = cam.ty - cam.py, fz0 = cam.tz - cam.pz;
    const gx0 = camGoal.tx - camGoal.px, gy0 = camGoal.ty - camGoal.py, gz0 = camGoal.tz - camGoal.pz;
    const d0 = Math.hypot(fx0, fy0, fz0) || 1, d1 = Math.hypot(gx0, gy0, gz0) || 1;
    const ax = fx0 / d0, ay = fy0 / d0, az = fz0 / d0;
    const bx = gx0 / d1, by = gy0 / d1, bz = gz0 / d1;
    const dot = clamp(ax * bx + ay * by + az * bz, -1, 1);
    const th = Math.acos(dot);
    let rx, ry, rz;
    if (th > 0.0005) {
      const sn = Math.sin(th) || 1;
      const w0 = Math.sin((1 - k) * th) / sn, w1 = Math.sin(k * th) / sn;
      rx = ax * w0 + bx * w1; ry = ay * w0 + by * w1; rz = az * w0 + bz * w1;
    } else {
      rx = ax + (bx - ax) * k; ry = ay + (by - ay) * k; rz = az + (bz - az) * k;
    }
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const dist = d0 + (d1 - d0) * k;
    cam.px += (camGoal.px - cam.px) * k; cam.py += (camGoal.py - cam.py) * k; cam.pz += (camGoal.pz - cam.pz) * k;
    cam.tx = cam.px + rx * dist; cam.ty = cam.py + ry * dist; cam.tz = cam.pz + rz * dist;
    cam.fov += (camGoal.fov - cam.fov) * k;
  } else {
    cam.px += (camGoal.px - cam.px) * k; cam.py += (camGoal.py - cam.py) * k; cam.pz += (camGoal.pz - cam.pz) * k;
    cam.tx += (camGoal.tx - cam.tx) * k; cam.ty += (camGoal.ty - cam.ty) * k; cam.tz += (camGoal.tz - cam.tz) * k;
    cam.fov += (camGoal.fov - cam.fov) * k;
  }
  applyCameraNow();
}
function applyCameraNow() {
  if (!camera3) return;
  let sx = 0, sy = 0;
  if (S.shake > 0.01) { sx = (Math.random() - 0.5) * S.shake * 0.013; sy = (Math.random() - 0.5) * S.shake * 0.013; }
  // contact camera punch: short decaying micro-shake (horizontal / vertical / small push-in) scaled by exit velo & grade
  let sz = 0, rollOff = 0;
  if (ENG.camPunch) {
    const cp = ENG.camPunch;
    if (cp.t >= cp.dur) ENG.camPunch = null;
    else {
      const k = 1 - cp.t / cp.dur;
      const amp = cp.amp * Math.pow(k, 2.1);
      const w = cp.seed || 0;
      sx += Math.sin(cp.t * 86 + w) * 0.070 * amp;
      sy += Math.cos(cp.t * 71 + w * 1.7) * 0.055 * amp;
      sz += Math.sin(cp.t * 39 + w * 0.6) * 0.10 * amp * (cp.amp > 0.5 ? 1.0 : 0.45);
      rollOff = Math.sin(cp.t * 58 + w * 2.3) * 0.013 * amp;
    }
  }
  // simulation X is mirrored into the right-handed Three.js world (scene geometry lives in worldGroup with scale.x = -1)
  camera3.position.set(-cam.px + sx, cam.py + sy, cam.pz + sz);
  camera3.fov = clamp(cam.fov + (ENG.fovKick || 0) - 1.8 * (S.aimCamK || 0), 4, 120);   // 21차: 정밀 송구 조준 중 1.8° 미세 포커스 줌
  camera3.up.set(0, 1, 0);
  camera3.lookAt(-(cam.tx + sx * 0.6), cam.ty + sy * 0.6, cam.tz);
  if (rollOff) camera3.rotateZ(rollOff);
  camera3.updateProjectionMatrix();
  camera3.updateMatrixWorld();
}
function projectToScreen(x, y, z, out) {
  if (!camera3) return null;
  _V5.set(-x, y, z).project(camera3);
  if (_V5.z > 1) return null;
  out.x = (_V5.x * 0.5 + 0.5) * W; out.y = (-_V5.y * 0.5 + 0.5) * H;
  return out;
}
const _scr1 = { x: 0, y: 0 };
function setAimFromScreen(sx, sy) {
  if (!camera3) return;
  camera3.updateMatrixWorld();
  const ndcX = (sx / W) * 2 - 1, ndcY = -(sy / H) * 2 + 1;
  _V6.set(ndcX, ndcY, 0.5).unproject(camera3);
  _V1.set(_V6.x - camera3.position.x, _V6.y - camera3.position.y, _V6.z - camera3.position.z).normalize();
  if (Math.abs(_V1.z) < 1e-4) return;
  const t = (PLATE_Z - camera3.position.z) / _V1.z;
  if (t <= 0) return;
  let wx = -(camera3.position.x + _V1.x * t), wy = camera3.position.y + _V1.y * t;
  wx = clamp(wx, -0.62, 0.62); wy = clamp(wy, 0.10, 1.70);
  S.aim.x = wx; S.aim.y = wy;
  playSound("tick");
  updateHUD();
}

// ─────────────────────────────────────────────────────────────
// 23차: 투구 조준 — 화면 드래그(스크린 터치패드) 상대 이동
//   · 캔버스를 누른 지점으로 조준점이 튀지 않는다. 누른 뒤 끌어온 이동량(Δx, Δy)만큼만 조준점이 따라 움직인다.
//   · 손을 떼도 그 자리에 유지되고, 단순 탭(이동량 0)은 조준점을 바꾸지 않는다.
//   · 이동량(px) → 조준점 이동은 현재 카메라에서 ABS 존 평면(PLATE_Z)의 화면 배율(px/m)로 환산해
//     '화면에서 조준점이 손가락을 1:1로 따라오는' 터치패드 감각을 모바일 세로·가로·데스크톱 모두에 똑같이 맞춥니다.
//     (세로 390×844·데스크톱 1280×720 ≈ 126~131 px/m · 가로 844×390 ≈ 71 px/m → 존 중앙→유인구 바깥 ≈ 한 번의 짧은 스와이프)
// ─────────────────────────────────────────────────────────────
const AIM_DRAG = { pid: null, active: false, lastX: 0, lastY: 0, startX: 0, startY: 0, moved: 0, totalPx: 0, lastTickT: 0, born: 0 };
const AIM_DRAG_GAIN = 1.0;   // 끌어온 화면 픽셀 = 조준점의 화면 이동 픽셀 (1.0 = 1:1 터치패드)
function aimScreenScale() {
  // 현재 조준점 위치에서 ABS 존 평면의 월드 1m당 화면 픽셀 (x·y 각각) — 카메라·뷰포트가 달라도 1:1 추적 보장
  if (!camera3) return null;
  const p0 = projectToScreen(S.aim.x, S.aim.y, PLATE_Z, { x: 0, y: 0 });
  const pX = projectToScreen(S.aim.x + 0.02, S.aim.y, PLATE_Z, { x: 0, y: 0 });
  const pY = projectToScreen(S.aim.x, S.aim.y + 0.02, PLATE_Z, { x: 0, y: 0 });
  if (!p0 || !pX || !pY) return null;
  const pxX = (pX.x - p0.x) / 0.02, pxY = (pY.y - p0.y) / 0.02;
  if (!isFinite(pxX) || !isFinite(pxY) || Math.abs(pxX) < 1 || Math.abs(pxY) < 1) return null;
  return { pxX: pxX, pxY: pxY, pxPerM: Math.abs(pxX) };
}
function setAimByDrag(dxPx, dyPx) {
  if (!camera3 || !isPitchCtrl() || S.phase !== "aim" || S.paused) return false;
  if (!isFinite(dxPx) || !isFinite(dyPx) || (dxPx === 0 && dyPx === 0)) return false;
  const k = aimScreenScale();
  if (!k) return false;
  const nx = clamp(S.aim.x + (dxPx * AIM_DRAG_GAIN) / k.pxX, -0.62, 0.62);
  const ny = clamp(S.aim.y + (dyPx * AIM_DRAG_GAIN) / k.pxY, 0.10, 1.70);
  if (nx === S.aim.x && ny === S.aim.y) return false;
  S.aim.x = nx; S.aim.y = ny;
  S.aimDragT = (typeof S.t === "number") ? S.t : 0;   // 마지막으로 조준을 움직인 시각(안내 힌트 페이드용)
  // 이동 중 틱 사운드는 70ms 간격으로 제한(연속 이벤트 폭주 방지)
  const nowMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  if (nowMs - AIM_DRAG.lastTickT > 70) { AIM_DRAG.lastTickT = nowMs; playSound("tick"); }
  return true;
}

// ─────────────────────────────────────────────────────────────
// Rig pools & team dressing
// ─────────────────────────────────────────────────────────────
const RIGS = { fielders: [], pitcher: null, catcher: null, ump: null, batter: null, runners: [], numTex: {}, backTex: {}, frontTex: {} };
function dressRig(rig, team, num, name) {
  // 팀이 바뀌면 공유 머티리얼 세트로 파츠 머티리얼을 스왑(색 재지정 대신 → 리그 간 머티리얼 공유 유지, 베이크가 새 풀로 자동 배정)
  // 93차: 팀 동일 키트(홈/원정)까지 구분하는 teamDressKey — 같은 구단이라도 홈·원정 유니폼이 다르면 다시 입힌다
  const dk = teamDressKey(team);
  if (rig.teamMatKey !== dk) {
    const tm = getTeamMatSet(team), roles = rig.matRoles;
    for (const role in tm) {
      const list = roles && roles[role];
      if (!list || !list.length) continue;
      for (let i = 0; i < list.length; i++) list[i].material = tm[role];
    }
    const kitOn = !!(tm.capLogo && uniformSpecOf(team));
    if (rig.capPatch) {
      rig.capPatch.visible = kitOn; rig.helmetLogo.visible = kitOn; rig.capLogo.visible = !kitOn;
      if (kitOn) { rig.capPatch.material = tm.capLogo; rig.helmetLogo.material = tm.capLogo; }
    }
    rig.mats = tm;
    rig.teamMatKey = dk;
  }
  if (rig.numPlate && num != null) {
    rig.numPlate.material.map = getBackTex(team, name || "", num);
    rig.numPlate.material.needsUpdate = true;
  }
  if (rig.frontMat) { rig.frontMat.map = getFrontTex(team, num); rig.frontMat.needsUpdate = true; }
  rig.teamKey = dk + ":" + (num || "") + ":" + (name || "");
}
function makeDressedRig(team, opts) {
  opts = opts || {};
  if (!opts.mask && opts.catcher) opts.mask = true;
  const rig = makeRig(team, opts);
  rig.mats = getTeamMatSet(team);
  rig.teamMatKey = "";   // 93차: 첫 dressRig 에서 키트(홈/원정)·엠블럼 패치까지 확실히 적용되도록 1회 강제
  rig.seed = opts.seed || 0;
  return rig;
}
const FIELDER_POS_NAMES = ["1루수", "2루수", "유격수", "3루수", "좌익수", "중견수", "우익수"];
function lineupEntry(team, posName) {
  for (let i = 0; i < team.lineup.length; i++) if (team.lineup[i].pos === posName) return team.lineup[i];
  return team.lineup[0];
}

function createRigs() {
  for (let i = 0; i < 7; i++) {
    const e = lineupEntry(TEAMS.home, FIELDER_POS_NAMES[i]);
    RIGS.fielders.push(makeDressedRig(TEAMS.home, { num: e.num, name: e.name, glove: true, seed: i * 3 + 1, skin: SKIN_TONES[(i * 2 + 1) % SKIN_TONES.length] }));
  }
  const hp = TEAMS.home.pitchers[0];
  RIGS.pitcher = makeDressedRig(TEAMS.home, { num: hp.num, name: hp.name, glove: true, seed: 7, skin: SKIN_TONES[0], gloveBig: true });
  RIGS.catcher = makeDressedRig(TEAMS.home, { num: TEAMS.home.lineup[8].num, name: TEAMS.home.lineup[8].name, glove: true, catcher: true, mask: true, seed: 5, skin: SKIN_TONES[2] });
  RIGS.ump = makeDressedRig(UMP_TEAM, { mask: true, seed: 4, skin: SKIN_TONES[3], noNum: true });
  RIGS.batter = makeDressedRig(TEAMS.home, { num: TEAMS.home.lineup[0].num, name: TEAMS.home.lineup[0].name, helmet: true, bat: true, batGloves: true, seed: 2, skin: SKIN_TONES[1] });
  for (let i = 0; i < 4; i++) {
    const e = TEAMS.home.lineup[(i + 2) % 9];
    RIGS.runners.push(makeDressedRig(TEAMS.home, { num: e.num, name: e.name, seed: 6 + i, skin: SKIN_TONES[(i + 2) % SKIN_TONES.length] }));
  }
}
