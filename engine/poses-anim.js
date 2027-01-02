/**
 * engine/poses-anim.js — 절차적 바이오메커닉 포즈/IK/애니메이션: 타자(마크 3)·투수·포수·야수·주자
 *   · 관절 배치 프리미티브: ik2/placeLimb/poseArm/poseLeg/poseTorso/poseHipsAndLegs/placeGlove/placeBat
 *   · 키프레임 기법: kf·kfS·anchorW·smooth·norm3
 *   · 타자: STANCE·SWING_*_K·batterPoseAt/poseBatter(스윙·회수·배트플립)
 *   · 투수: PITCH_* 키·pitcherArm/posePitcher · 포수: poseCrouch · 야수/주자: evalRunPose/poseFielder
 * · 의존성: engine/rigs.js, engine/core-scene.js, engine/app-shell.js.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Joint placement primitives (all coordinates are rig-root local)
// ─────────────────────────────────────────────────────────────
const _IK1 = { x: 0, y: 0, z: 0 }, _IK2 = { x: 0, y: 0, z: 0 };
function ik2(ax, ay, az, bx, by, bz, l1, l2, hx, hy, hz, out) {
  let dx = bx - ax, dy = by - ay, dz = bz - az;
  const rawD = Math.hypot(dx, dy, dz) || 1e-4;
  dx /= rawD; dy /= rawD; dz /= rawD;
  const dd = Math.max(Math.abs(l1 - l2) * 1.02, Math.min((l1 + l2) * 0.998, rawD));
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const dot = hx * dx + hy * dy + hz * dz;
  let px = hx - dx * dot, py = hy - dy * dot, pz = hz - dz * dot;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-5) { px = 0; py = 0; pz = 1; pl = 1; }
  px /= pl; py /= pl; pz /= pl;
  out.x = ax + dx * a + px * h;
  out.y = ay + dy * a + py * h;
  out.z = az + dz * a + pz * h;
  return out;
}
function placeLimb(mesh, ax, ay, az, bx, by, bz, t0, t1, thick) {
  if (t0 == null) { t0 = 0; t1 = 1; }
  if (thick == null) thick = 1;
  const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, z0 = az + (bz - az) * t0;
  const x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1, z1 = az + (bz - az) * t1;
  mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  _V1.set(x1 - x0, y1 - y0, z1 - z0);
  const len = _V1.length();
  if (len < 1e-5) { mesh.scale.set(0.0001, 0.0001, 0.0001); return; }
  _V1.multiplyScalar(1 / len);
  mesh.quaternion.setFromUnitVectors(UPV, _V1);
  mesh.scale.set(thick, len, thick);
}
function placeBall(mesh, x, y, z, rx, ry, rz) {
  mesh.position.set(x, y, z);
  if (ry != null) mesh.scale.set(rx, ry, rz == null ? rx : rz);
  else mesh.scale.setScalar(rx);
}
function quatYX(eulerQ, yaw, pitch, roll) {
  // rotation order YXZ (yaw, then pitch about X, then roll about Z)
  eulerQ.setFromEuler(new T3.Euler(pitch || 0, yaw || 0, roll || 0, "YXZ"));
  return eulerQ;
}

// pose an arm: shoulder S -> hand H, hint = elbow pole direction; optional (ox,oy,oz) orients the hand mesh (e.g. along the bat grip)
function poseArm(rig, side, sx, sy, sz, hx, hy, hz, hintX, hintY, hintZ, ox, oy, oz) {
  const A = side > 0 ? rig.armR : rig.armL;
  const el = ik2(sx, sy, sz, hx, hy, hz, 0.30, 0.27, hintX, hintY, hintZ, _IK1);
  // short jersey sleeve with a trim cuff, then the dark compression undershirt down to the elbow
  placeLimb(A.sleeve, sx, sy, sz, el.x, el.y, el.z, -0.05, 0.55, 0.062);
  placeLimb(A.cuff, sx, sy, sz, el.x, el.y, el.z, 0.53, 0.60, 0.0635);
  placeLimb(A.under, sx, sy, sz, el.x, el.y, el.z, 0.20, 1.0, 0.050);
  placeBall(A.shJoint, sx, sy, sz, 0.058);
  placeBall(A.elJoint, el.x, el.y, el.z, 0.044);
  placeLimb(A.fore, el.x, el.y, el.z, hx, hy, hz, 0, 1, 0.041);
  // batter gear: wristband on the right wrist, elbow guard on the left (lead) elbow
  if (rig.batGear) {
    if (side > 0) { placeLimb(A.band, el.x, el.y, el.z, hx, hy, hz, 0.70, 0.90, 0.0445); A.band.visible = true; }
    if (side < 0) { placeBall(A.guard, el.x, el.y, el.z + 0.006, 0.050, 0.064, 0.050); A.guard.visible = true; }
  }
  // hand (Y = long axis: along the bat handle while gripping, otherwise along the forearm)
  A.hand.position.set(hx, hy, hz);
  if (ox != null) _V2.set(ox, oy, oz); else _V2.set(hx - el.x, hy - el.y, hz - el.z);
  if (_V2.lengthSq() < 1e-8) _V2.set(0, -1, 0); _V2.normalize();
  _Q1.setFromUnitVectors(UPV, _V2);
  A.hand.quaternion.copy(_Q1);
  A.hand.scale.set(0.040, 0.052, 0.032);
  return el;
}

// pose a leg: hip H -> ankle F
function poseLeg(rig, side, hx, hy, hz, fx, fy, fz, hintX, hintY, hintZ, footYaw, footPitch) {
  const L = side > 0 ? rig.legR : rig.legL;
  const kn = ik2(hx, hy, hz, fx, fy, fz, 0.45, 0.44, hintX, hintY, hintZ, _IK2);
  placeLimb(L.thigh, hx, hy, hz, kn.x, kn.y, kn.z, 0, 1, 0.072);
  // hip joint matches thigh top radius (0.072) so the thigh-to-pelvis transition is a seamless rounded cap
  placeBall(L.hipJoint, hx, hy, hz, 0.072, 0.064, 0.072);
  placeBall(L.kneeJoint, kn.x, kn.y, kn.z, 0.061);
  // pants down to just below the knee, high sock from there to the ankle
  placeLimb(L.shin, kn.x, kn.y, kn.z, fx, fy, fz, 0, 0.56, 0.064);
  placeLimb(L.sock, kn.x, kn.y, kn.z, fx, fy, fz, 0.50, 1.0, 0.050);
  placeBall(L.ankleJoint, fx, fy - 0.01, fz, 0.050);
  if (L.shinGuard) {
    L.shinGuard.position.set((kn.x + fx) * 0.5, (kn.y + fy) * 0.5 + 0.02, (kn.z + fz) * 0.5 + 0.035);
    L.shinGuard.scale.set(0.105, Math.hypot(fx - kn.x, fy - kn.y, fz - kn.z) * 0.95, 0.07);
    L.shinGuard.rotation.y = footYaw || 0;
  }
  // foot
  L.foot.position.set(fx, fy - 0.052, fz);
  L.foot.rotation.set(footPitch || 0, footYaw || 0, 0, "YXZ");
  L.toe.position.copy(L.foot.position); L.toe.rotation.copy(L.foot.rotation);
  if (L.sole) { L.sole.position.copy(L.foot.position); L.sole.rotation.copy(L.foot.rotation); }
  return kn;
}

// ── 92차: 투수 엉덩이↔상체 연동 — hip-shoulder separation 소프트 상한(최대 0.42 rad ≈ 24°)
//   · pelvis(hipMesh)는 골반 yaw 그대로, 벨트(beltGroup)는 골반↔상체 사이를 35%만 따라가 이음새가 찢어져 보이지 않는다.
//   · soft knee: 0.30 rad 까지는 원래 값 그대로(미분 연속) → 초과분만 지수 포화로 0.42 에 점근.
const PITCH_SEP_KNEE = 0.30, PITCH_SEP_MAX = 0.42, PITCH_BELT_BLEND = 0.35;
function pitchSepSoft(d) {
  const s = d < 0 ? -1 : 1, x = Math.abs(d);
  if (x <= PITCH_SEP_KNEE) return d;
  const span = PITCH_SEP_MAX - PITCH_SEP_KNEE;
  return s * (PITCH_SEP_KNEE + span * (1 - Math.exp(-(x - PITCH_SEP_KNEE) / span)));
}

// torso placement with yaw + forward lean; returns world-local shoulder points
function poseTorso(rig, hipX, hipY, hipZ, torsoYaw, lean, roll, hipsYaw, beltBlend) {
  rig.torsoGroup.position.set(hipX, hipY, hipZ);
  quatYX(rig.torsoGroup.quaternion, torsoYaw || 0, lean || 0, roll || 0);
  rig.torsoGroup.scale.set(1, 1, 1);
  // waist piping
  rig.piping.position.set(0, 0.014, 0);
  rig.piping.scale.set(0.142, 0.028, 0.142 * 0.62);
  // pelvis block follows the PELVIS yaw (hipsYaw), NOT the chest twist, so it stays tucked inside the jersey
  // belt / pants seam when the hips lead the shoulders; tightened so no white bump ever peeks out
  const pelvisYaw = hipsYaw == null ? (torsoYaw || 0) : (hipsYaw || 0);
  rig.hipMesh.position.set(hipX, hipY - 0.012, hipZ);
  rig.hipMesh.rotation.set(0, pelvisYaw, 0);
  rig.hipMesh.scale.set(0.116, 0.062, 0.064);
  rig.beltGroup.position.set(hipX, hipY + 0.026, hipZ);
  // 92차: beltBlend(투수 0.35) — 벨트는 골반과 가슴 사이를 부드럽게 이어 받아 허리 이음새가 끊겨 보이지 않는다 (기본 0 = 기존 그대로)
  rig.beltGroup.rotation.y = pelvisYaw + ((torsoYaw || 0) - pelvisYaw) * (beltBlend || 0);
  // shoulder points in root-local space
  _Q2.copy(rig.torsoGroup.quaternion);
  _V3.set(0.170, 0.462, 0.0).applyQuaternion(_Q2);
  rig.shR = { x: hipX + _V3.x, y: hipY + _V3.y, z: hipZ + _V3.z };
  _V3.set(-0.170, 0.462, 0.0).applyQuaternion(_Q2);
  rig.shL = { x: hipX + _V3.x, y: hipY + _V3.y, z: hipZ + _V3.z };
  _V3.set(0, 0.555, 0).applyQuaternion(_Q2);
  rig.neckBase = { x: hipX + _V3.x, y: hipY + _V3.y, z: hipZ + _V3.z };
}

function poseHeadNeck(rig, headX, headY, headZ, headYaw, headPitch, headRoll) {
  // neck from collar base to head (limb tapers 0.86→1.0 so the base is thicker at the yoke)
  placeLimb(rig.neck, rig.neckBase.x, rig.neckBase.y - 0.022, rig.neckBase.z, headX, headY - 0.045, headZ, 0, 1, (rig.mask && rig.mask.visible ? 0.056 : 0.050));
  rig.headGroup.position.set(headX, headY, headZ);
  quatYX(rig.headGroup.quaternion, headYaw || 0, headPitch || 0, headRoll || 0);
}

function poseHipsAndLegs(rig, hipX, hipY, hipZ, hipsYaw, footL, footR, hintLX, hintLY, hintLZ, hintRX, hintRY, hintRZ, footYawL, footYawR, footPitchL, footPitchR, legSpread) {
  const sp = legSpread == null ? 0.086 : legSpread;
  const c = Math.cos(hipsYaw || 0), s = Math.sin(hipsYaw || 0);
  // hip joints offset sideways along hip yaw right-vector (right = +x local rotated)
  const hR = { x: hipX + sp * c, y: hipY, z: hipZ - sp * s };
  const hL = { x: hipX - sp * c, y: hipY, z: hipZ + sp * s };
  poseLeg(rig, 1, hR.x, hR.y, hR.z, footR[0], footR[1], footR[2], hintRX, hintRY, hintRZ, footYawR == null ? (hipsYaw || 0) : footYawR, footPitchR || 0);
  poseLeg(rig, -1, hL.x, hL.y, hL.z, footL[0], footL[1], footL[2], hintLX, hintLY, hintLZ, footYawL == null ? (hipsYaw || 0) : footYawL, footPitchL || 0);
}

function placeGlove(rig, x, y, z, yaw, pitch, roll) {
  if (!rig.glove) return;
  rig.glove.position.set(x, y, z);
  quatYX(rig.glove.quaternion, yaw || 0, pitch || 0, roll || 0);
  rig.glove.visible = true;
}
function hideGlove(rig) { if (rig.glove) rig.glove.visible = false; }
function hideBat(rig) { if (rig.bat) rig.bat.visible = false; }
function placeBat(rig, hx, hy, hz, dx, dy, dz) {
  if (!rig.bat) return;
  rig.bat.visible = true;
  rig.bat.position.set(hx, hy, hz);
  _V4.set(dx, dy, dz).normalize();
  rig.bat.quaternion.setFromUnitVectors(UPV, _V4);
}

// ─────────────────────────────────────────────────────────────
// Procedural biomechanics — every pose computes joint positions from
// the same data the game simulation uses (windup, swing, throw, runs…)
// ─────────────────────────────────────────────────────────────
function smooth(a, b, v) { if (b === a) return v >= b ? 1 : 0; const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
// 63차: 양끝 1·2차 도함수가 모두 0 인 5차 블렌드 — cross-fade 시작/끝 프레임의 가속도·저크 점프를 없앤다(기존 smooth 는 2차 도함수가 0↔6Δ 로 튐)
function smoother(a, b, v) { if (b === a) return v >= b ? 1 : 0; const t = clamp((v - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
// 63차: max(0, x) 의 C2 근사 — |x|<d 구간에서 기울기가 0↔1 로 매끄럽게 넘어간다(기존 max(0,·) 는 x=0 에서 기울기 점프 → 각가속도·저크 스파이크)
function softpos(x, d) {
  if (x <= -d) return 0;
  if (x >= d) return x;
  const t = (x + d) / (2 * d);
  return 2 * d * t * t * t * (1 - 0.5 * t);
}
function lerpArr(a, b, u) { if (typeof a === "number") return a + (b - a) * u; const o = new Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] + (b[i] - a[i]) * u; return o; }
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const a = keys[i - 1], b = keys[i];
      let u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
      u = u * u * (3 - 2 * u);
      return lerpArr(a[1], b[1], u);
    }
  }
  return keys[keys.length - 1][1];
}
function norm3(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
// ── 33차 시그니처 폼 헬퍼: 배트 방향(bd)의 고도만 dRad 만큼 돌린 단위벡터(방위각 유지) — 기본 폼은 호출 0 ──
function sigBdElev(bd, dRad) {
  const e = clamp(Math.asin(clamp(bd[1], -1, 1)) + dRad, -1.15, 1.35);
  const hl = Math.hypot(bd[0], bd[2]) || 1e-6, ch = Math.cos(e);
  return norm3([bd[0] / hl * ch, Math.sin(e), bd[2] / hl * ch]);
}

// ── HOME RUN swagger walk from the box toward 1B (local offset + world yaw) ──
const BAT_WALK_DX = Math.SQRT1_2, BAT_WALK_DZ = Math.SQRT1_2;
function batterWalk(batFlipT) {
  if (batFlipT == null || batFlipT < 0.30) return null;
  const u = clamp((batFlipT - 0.55) / 1.10, 0, 1);
  // 63차: u→1(1.65s) 에서 걷기 속도 3.34m/s 가 한 프레임에 0 으로 끊겨(끝 도함수 ≠ 0) 스웨거가 뚝 멈추고 발이 튀었다(저크 21,871) —
  //   u 0.80~1.00 구간을 Hermite(끝 기울기 0)로 이어 속도가 0 에 부드럽게 안착한다. 총 이동거리 2.45m·도착 시각 1.65s 는 그대로.
  const f = u * u * (3 - 2 * u);
  const dist = 2.45 * f;
  return { x: BAT_WALK_DX * dist, z: BAT_WALK_DZ * dist, dist: dist, yaw: Math.PI / 4 * smooth(0.30, 0.88, batFlipT) };
}

// pick the top-hand (right) elbow pole for the 0.30/0.27 arm so the elbow sits BELOW the shoulder–hand line,
// tucked toward the ribs (never flipped up above the shoulder like a snapped chicken wing)
const _EH_TMP = [0, 0, 0];
function elbowPoleLow(sx, sy, sz, hx, hy, hz, out) {
  let ux = hx - sx, uy = hy - sy, uz = hz - sz;
  const rawD = Math.hypot(ux, uy, uz) || 1e-4;
  ux /= rawD; uy /= rawD; uz /= rawD;
  const dd = Math.max(0.05, Math.min(0.565, rawD));
  const a = (0.09 - 0.0729 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, 0.09 - a * a));
  const mx = sx + ux * a, my = sy + uy * a, mz = sz + uz * a;
  // e1: horizontal axis ⟂ shoulder→hand line (falls back to +x when the line is vertical), e2: completes the circle plane
  let e1x = -uz, e1y = 0, e1z = ux;
  let e1l = Math.hypot(e1x, e1y, e1z);
  if (e1l < 0.15) { e1x = 1; e1y = 0; e1z = 0; e1l = 1; }
  e1x /= e1l; e1y /= e1l; e1z /= e1l;
  const e2x = uy * e1z - uz * e1y, e2y = uz * e1x - ux * e1z, e2z = ux * e1y - uy * e1x;
  let best = -1e9, bx = 0, by = 0, bz = 0;
  for (let i = 0; i < 24; i++) {
    const th = (i / 24) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
    const ex = mx + h * (c * e1x + s * e2x), ey = my + h * (c * e1y + s * e2y), ez = mz + h * (c * e1z + s * e2z);
    let sc = -ey * 2.6;                                           // lower elbow is better (below the shoulder–hand line)
    sc -= Math.max(0, ey - (sy - 0.05)) * 16;                     // never above shoulder height
    sc += clamp(ex - 0.33, 0, 0.12) * 1.8;                        // outward toward the plate, clear of the ribcage
    sc -= Math.max(0, 0.33 - ex) * 3.0;                           // don't cut through the torso
    sc -= Math.abs(ez - 0.10) * 0.9;                              // near the side/front of the ribs
    if (sc > best) { best = sc; bx = ex; by = ey; bz = ez; }
  }
  out[0] = bx - mx; out[1] = by - my; out[2] = bz - mz;
  return out;
}

// ── BATTER: 김도영 스윙 — PCHIP(단조 3차 에르미트) 스플라인으로 부드럽게 이어지는 큰 풀스윙 (아래→위 로우투하이 궤적) ──
//    장전(load, 깊은 코일·배트 랙, 배트를 미리 뒤(포수 쪽)·아래로 눕혀 둠 — 루트 고도 48.9→50.5°, 루트 방위 −123.6°→−131.0°로 로드 중 7.4° 더 감김) → 스트라이드 → 슬롯(0.28 배트 루트 고도 56.7°·방위 −156.6°) → 랙(0.305~0.33 루트 방위 −167°→−190°까지 쉬지 않고 뒤로 감긴 뒤) → 런치(배트 헤드가 손 아래로 확 떨어져 0.33~0.40 −3~−8°로 뒤에서 낮게 끌려 나옴, 0.37 최저) →
//    컨택(0.42: 아래에서 위로 올라가는 중 +7°, AIM_SWEET0) → 익스텐션(0.45 +22° → 0.48 +32° → 0.52 +43.5° → 0.58 +52.5°, 아래→위 쓸어 올림, 양팔 최대 신전 파워 V, 리치 ~0.55m) →
//    와이드 피니시(왼쪽 어깨 위로 감기며 배럴이 바닥을 향해 내려오는 배트 0.64 +45°→0.72 +23°→0.86 −3°→1.00 −29°, 상체 -1.72rad) → 회수(5키 큰 호, ease-out).
//    · 모든 키(몸통·다리·손·배트·팔꿈치 폴)를 kfS 스플라인으로 보간: 키마다 멈추지 않는 C1 연속, 키 사이 오버슈트 없음.
//    · sw 0.42 컨택은 중립 접촉(AIM_SWEET0 [0.727,0.983,0.258] · 루트 hc [0.2419,0.9233,0.2920] · bd [0.9901,0.1219,-0.0692] — 배트만 +7°로 들고 손을 그만큼 낮춰 스위트 스폿은 그대로)과 정확히 일치.
//    · 팔 모양은 어깨→손 거리(팔꿈치 각)와 팔꿈치 폴 방향으로 정한다:
//      장전·슬롯 앞팔 ~117°·뒷팔 ~66°(뒷팔꿈치 아래·몸 앞) → 런치 뒷팔꿈치가 갈비뼈 앞으로 슬롯 인 → 컨택 앞팔 140.1°·뒷팔 99.2°(배트가 들려 손이 내려간 만큼 살짝 굽은 L자) →
//      익스텐션 양팔 148~151.9°(파워 V, 리치 0.551~0.553m · 0.56 클램프 6mm 여유) → 피니시 앞팔 92°·뒷팔 120°로 편안히 접혀 왼어깨 옆.
//    · 배트 스윕(루트 방위, 한 방향으로 끊김 없이 — 반전·훅 없음): −124°(대기) → −131°(장전) → −136°(0.14) → −144°(0.22) → −157°(0.28) → −167°(0.305) → −180°(0.32) → +170°→+146°→+130°→+113°(0.40) → +94°(컨택) → +54°(0.48) → +23°(0.52) → −12°(0.56) → −48°(0.60) → −82°(0.64) → −139°(0.72) → +167°(0.86) → +118°(1.00) = 총 ~471°.
//      0.42→0.64(104°)는 한 대원호 위를 일정 각속도 474°/sw(0.45·0.48·0.52·0.58 slerp), 0.64→0.72(39.5°, 494°/sw), 0.72→1.00(87.7°, 313°/sw, 0.86 slerp 중간)로 꺾임 없이 이어지고, 0.00→0.33은 로컬 방위 132→128→124→120→116→112→106°로 로컬 고도 +38→+39.5→+41→+43→+44→+34→+16°인 채 몸통 회전을 타고 뒤로 감긴다(로컬 방위가 뒤 180°를 향해 거동하지 않아 훅 없음).
//    · 로우투하이: 배트 로컬 고도 −3.5°(0.305) → −6°(0.33) → −8°(0.36~0.37, 최저) → −3°(0.39) → +7.65°(컨택) → +22→+32→+43.5→+52.5°(0.58, 쓸어 올림) → +45°(0.64) → +30→+7→−24°(피니시 — 배럴이 바닥을 향한 채 왼쪽 어깨 위에 얹힘).
//      컨택 직전 진입부는 기존보다 5~8° 더 낮고(배럴 끝 5~9cm 낮게) 팔로스루는 +5~+8° 더 높은 상향 아크 — 0.42 컨택 키와 스위트 스폿은 그대로.
// non-uniform monotone cubic Hermite (PCHIP) — C1 continuous through every key, no overshoot between keys
function _kfSPrep(keys) {
  if (keys._ts) return;
  const n = keys.length, ts = new Float64Array(n), hs = new Float64Array(n - 1);
  for (let i = 0; i < n; i++) ts[i] = keys[i][0];
  for (let i = 0; i < n - 1; i++) hs[i] = Math.max(1e-6, ts[i + 1] - ts[i]);
  const isVec = Array.isArray(keys[0][1]);
  const m = [];
  for (let i = 0; i < n; i++) m.push(isVec ? keys[i][1].map(function () { return 0; }) : 0);
  for (let c = 0; c < (isVec ? keys[0][1].length : 1); c++) {
    const v = keys.map(function (k) { return isVec ? k[1][c] : k[1]; });
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / hs[i]);
    const mm = new Array(n);
    mm[0] = d[0]; mm[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) mm[i] = 0;
      else { const w1 = 2 * hs[i] + hs[i - 1], w2 = hs[i] + 2 * hs[i - 1]; mm[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
    if (isVec) for (let i = 0; i < n; i++) m[i][c] = mm[i]; else for (let i = 0; i < n; i++) m[i] = mm[i];
  }
  keys._ts = ts; keys._hs = hs; keys._m = m;
}
function kfS(t, keys) {
  _kfSPrep(keys);
  const ts = keys._ts, hs = keys._hs, m = keys._m, n = ts.length;
  if (t <= ts[0]) return Array.isArray(keys[0][1]) ? keys[0][1].slice() : keys[0][1];
  if (t >= ts[n - 1]) return Array.isArray(keys[n - 1][1]) ? keys[n - 1][1].slice() : keys[n - 1][1];
  let i = 0; while (i < n - 2 && t > ts[i + 1]) i++;
  const h = hs[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = (u3 - 2 * u2 + u) * h, h01 = -2 * u3 + 3 * u2, h11 = (u3 - u2) * h;
  const a = keys[i][1], b = keys[i + 1][1];
  if (Array.isArray(a)) {
    const o = new Array(a.length);
    for (let c = 0; c < a.length; c++) o[c] = h00 * a[c] + h10 * m[i][c] + h01 * b[c] + h11 * m[i + 1][c];
    return o;
  }
  return h00 * a + h10 * m[i] + h01 * b + h11 * m[i + 1];
}
// first-segment Hermite basis h00(t/t1): 1 at the 0.000 anchor → 0 at the next key (로드/스탠스 보정용)
function anchorW(t, t1) { if (t <= 0) return 1; if (t >= t1) return 0; const u = t / t1; return 2 * u * u * u - 3 * u * u + 1; }
// ── 59차: 송구 전용 보간 엔진 — kf(키마다 기울기 0 인 구간 smoothstep → 키마다 '멈칫') 대신 kfS(PCHIP, 키를 관통하는 C1) 로 흐르게 하되,
//   송구 릴리스 프레임의 손 위치(rig.handLocalR/L → f._handW → releaseThrow 의 dist·tt·발사각)는 기존 kf 와 비트 단위로 같아야
//   판정·물리·송구 속도가 0-diff 로 유지된다(그 프레임의 진행도는 dt 와 윈드업 길이에 따라 0.75~1.0 사이 어디든 온다).
//   → '릴리스 손 위치를 만드는 채널'(골반 hipY·hipZ · 상체 lean · 몸통 torsoYaw · (땅볼)roll · 송구팔 상대좌표)만 가드 보간 kfGw 를 쓴다:
//       p ≤ g0        : kfS (새 C1 흐름)
//       g0 < p < g1   : smooth 가중으로 kfS → kf (양끝 도함수 0 → C1)
//       g1 ≤ p < 1.00 : 기존 kf 와 완전히 같은 값 (릴리스 프레임 0-diff)
//       p ≥ 1.00      : kfS (이미 릴리스된 뒤의 팔로우스루·안정 — 판정·물리 영향 0)
//   g1=0.74: 최악 조건(dt 상한 0.05s × 최단 윈드업 ≈0.202s)에서도 릴리스 직전 프레임 진행도 ≥ 0.753.
//   ※ 속도·힘·키 좌표는 하나도 바꾸지 않는다 — 보간 곡선과 중간 키만 손댄다.
const KF_REL_G0 = 0.50, KF_REL_G1 = 0.74;
function kfGw(t, keys, g0, g1) {
  if (t >= 1.0) return kfS(t, keys);
  if (t >= g1) return kf(t, keys);
  if (t <= g0) return kfS(t, keys);
  const w = smooth(g0, g1, t);
  const a = kfS(t, keys), b = kf(t, keys);
  if (typeof a === "number") return a + (b - a) * w;
  for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * w;
  return a;
}
function kfG(t, keys) { return kfGw(t, keys, KF_REL_G0, KF_REL_G1); }            // throw · ground_throw (gp 기준)
function kfGs(t, keys) { return kfGw(t, keys, 0.47, 0.67); }                     // throw_seated (sp 기준 — 최악 릴리스 sp ≥ 0.68)
function kfGu(t, keys) { return kfGw(t, keys, 0.15, 0.50); }                     // ground toss/flip (u = (gp-0.48)/0.52 기준 — gp 0.56~0.74)
// ── 62차: 투수 팔로우스루·회복(a>0.85) 구간 보간 — kf(키마다 기울기 0 으로 멈칫) 대신 kfS(PCHIP) 를 쓴다.
//   0.00~0.85(셋업·와인드업·릴리스 0.80 포함)는 kf 그대로 — 릴리스 손(pitcherReleaseHand) 과 0.00~0.85 전 격자가 비트 동일.
//   0.85~0.88 구간에서 smooth 가중으로 kf → kfS (양끝 가중 기울기 0 → C1).
const KF_PITCH_G0 = 0.85, KF_PITCH_G1 = 0.88;
function kfP(t, keys) {
  if (t <= KF_PITCH_G0) return kf(t, keys);
  if (t >= KF_PITCH_G1) return kfS(t, keys);
  const w = smooth(KF_PITCH_G0, KF_PITCH_G1, t);
  const a = kf(t, keys), b = kfS(t, keys);
  if (typeof a === "number") return a + (b - a) * w;
  for (let i = 0; i < a.length; i++) {
    const av = Array.isArray(a[i]) ? a[i] : null;
    if (av) { for (let j = 0; j < av.length; j++) av[j] += (b[i][j] - av[j]) * w; }
    else a[i] += (b[i] - a[i]) * w;
  }
  return a;
}
const BAT_REC_FLOOR = 1 - 0.16 * 1.30;   // 0.16초 피니시 홀드(1.0→0.792) 뒤 복귀 시작(홀드 0.16s + 복귀 0.35s)
// 준비(대기) 자세 = 장전 전 스탠스: 손 어깨~턱 높이, 배트는 뒤에서 이미 내려가 있음(루트 +30°) — 스윙 시작(장전 끝)엔 +17.5° (loadAmt로 블렌드)
const TL_READY_HC = [0.1224, 0.5544, 0.2512], TL_READY_BD = norm3([0.5810, 0.2605, -0.7711]);
const TL_READY_HL = norm3([-0.4513, -0.5336, 0.7153]), TL_READY_HR = norm3([0.3120, -0.7389, 0.5972]);
// 컴프야 V26 스탠스: READY(load 0) − LOADED(load 1) 보정값 — 프리로드에서 살짝 앉아 코일하고 손이 뒤·위로 뚜렷하게(약 15.8cm) 당겨지며, 대기 땐 왼발(앞발)이 살짝 들려 있다가 장전하며 내려 디딘다
const STANCE = { torso: -0.1030, hips: -0.0770, lean: 0.0340, roll: 0.0300, hipY: 0.0180, hipZ: 0.0280, knLX: -0.0750, knLZ: -0.0500, headPitch: -0.0350, footLY: 0.0700 };
// ── 몸통·다리 키 (몸통/골반 yaw·lean·roll·hip·발·무릎·머리) ──
const TORSO_YAW_K = [[0.000, 1.7120], [0.140, 1.6500], [0.240, 1.5600], [0.280, 1.4600], [0.310, 1.2400], [0.340, 0.9000], [0.370, 0.5400], [0.400, 0.2800], [0.420, 0.1600], [0.450, 0.0200], [0.480, -0.1400], [0.520, -0.3600], [0.580, -0.7000], [0.640, -0.9700], [0.720, -1.2200], [0.860, -1.5200], [1.000, -1.7200]];
const HIPS_YAW_K = [[0.000, 1.6420], [0.140, 1.5900], [0.240, 1.5000], [0.280, 1.3200], [0.310, 1.0000], [0.340, 0.6400], [0.370, 0.2800], [0.400, 0.0500], [0.420, -0.0200], [0.450, -0.1600], [0.480, -0.3000], [0.520, -0.5000], [0.580, -0.7800], [0.640, -1.0300], [0.720, -1.2800], [0.860, -1.5400], [1.000, -1.6800]];
const LEAN_K = [[0.000, 0.1500], [0.140, 0.1700], [0.240, 0.2000], [0.280, 0.2100], [0.340, 0.2000], [0.370, 0.1700], [0.420, 0.1400], [0.480, 0.0900], [0.520, 0.0800], [0.580, 0.0600], [0.640, 0.0400], [0.720, 0.0200], [0.860, 0.0000], [1.000, -0.0200]];
const ROLL_K = [[0.000, 0.1590], [0.140, 0.2100], [0.240, 0.2000], [0.280, 0.1900], [0.340, 0.1200], [0.370, 0.0700], [0.420, 0.0000], [0.520, -0.0300], [0.580, -0.0500], [0.640, -0.0600], [0.720, -0.0600], [1.000, -0.0500]];
const HIPX_K = [[0.000, 0.0100], [0.240, 0.0000], [0.280, -0.0100], [0.340, -0.0200], [0.420, -0.0300], [0.480, -0.0200], [0.580, 0.0000], [0.720, 0.0200], [1.000, 0.0300]];
const HIPY_K = [[0.000, 0.7200], [0.100, 0.7420], [0.220, 0.7720], [0.280, 0.7780], [0.340, 0.8050], [0.370, 0.8180], [0.420, 0.8050], [0.480, 0.8400], [0.520, 0.8460], [0.580, 0.8500], [0.720, 0.8570], [1.000, 0.8600]];
const HIPZ_K = [[0.000, -0.2100], [0.100, -0.1920], [0.200, -0.1400], [0.280, -0.0900], [0.340, -0.0150], [0.420, 0.0000], [0.480, 0.0300], [0.520, 0.0500], [0.580, 0.0750], [0.720, 0.1150], [1.000, 0.1350]];
const FOOTYAWL_K = [[0.000, 1.5200], [0.280, 1.4500], [0.420, 0.8000], [0.600, 0.4500], [1.000, 0.3000]];
const FOOTYAWR_K = [[0.000, 1.5200], [0.240, 1.4400], [0.280, 1.3800], [0.340, 1.1200], [0.420, 0.7800], [0.500, 0.4200], [0.600, 0.0200], [0.720, -0.4800], [0.860, -0.8200], [1.000, -1.0000]];
const FOOTPITCHR_K = [[0.000, 0.0000], [0.200, 0.0200], [0.280, 0.0800], [0.340, 0.1800], [0.420, 0.3200], [0.500, 0.5200], [0.600, 0.7200], [0.720, 0.8600], [1.000, 0.8600]];
const HEADYAW_K = [[0.000, 0.0800], [0.420, 0.1000], [0.600, 0.0200], [0.800, -0.0500], [1.000, -0.0600]];
const HEADPITCH_K = [[0.000, 0.2600], [0.140, 0.3000], [0.280, 0.2400], [0.420, 0.0800], [0.560, 0.0000], [0.720, -0.0800], [1.000, -0.0800]];
const FOOTL_X_K = [[0.000, 0.0200], [0.280, -0.0100], [0.420, 0.0200], [1.000, 0.0200]];
const FOOTL_Y_K = [[0.000, 0.0850], [0.090, 0.1400], [0.170, 0.0850], [1.000, 0.0850]];
const FOOTL_Z_K = [[0.000, 0.3000], [0.090, 0.4000], [0.180, 0.4350], [0.280, 0.4050], [0.420, 0.3800], [0.550, 0.3900], [1.000, 0.4200]];
const KNLX_K = [[0.000, 1.0000], [0.140, 0.3500], [0.280, -0.1000], [0.420, -0.3000], [1.000, -0.5500]];
const KNLZ_K = [[0.000, 0.1000], [0.140, 0.6000], [0.280, 0.9500], [0.420, 1.0000], [1.000, 1.0000]];
const KNRX_K = [[0.000, 1.0000], [0.420, 0.7500], [1.000, 0.5500]];
const KNRZ_K = [[0.000, 0.1000], [0.420, 0.8500], [1.000, 1.0000]];
// ── 손·배트·팔꿈치 폴 키 (몸통 로컬: +x=타자 오른쪽, +y=위, +z=가슴 앞) — sw 0.42는 중립 컨택과 정확히 일치 ──
const SWING_HC_K = [
  [0.000, [0.1970, 0.5875, 0.2167]],
  [0.140, [0.1760, 0.5900, 0.2200]],
  [0.220, [0.1640, 0.6000, 0.2320]],
  [0.280, [0.1550, 0.6120, 0.2380]],
  [0.305, [0.1209, 0.6109, 0.2467]],
  [0.320, [0.1251, 0.5785, 0.2635]],
  [0.330, [0.1305, 0.5493, 0.2698]],
  [0.360, [0.1712, 0.4106, 0.2893]],
  [0.390, [0.2059, 0.2667, 0.2871]],
  [0.420, [0.2219, 0.1634, 0.3118]],
  [0.450, [0.1271, 0.2383, 0.4541]],
  [0.480, [0.0996, 0.2560, 0.4800]],
  [0.520, [0.0816, 0.2980, 0.5113]],
  [0.580, [0.0634, 0.3511, 0.5317]],
  [0.640, [0.0715, 0.4305, 0.4464]],
  [0.720, [0.0312, 0.5285, 0.3566]],
  [0.860, [-0.0130, 0.6253, 0.2677]],
  [1.000, [-0.1097, 0.7082, 0.2001]]
];
const SWING_BD_K = [
  [0.000, [0.7403, 0.0872, -0.6666]],
  [0.140, [0.7880, 0.0087, -0.6156]],
  [0.220, [0.8286, -0.0314, -0.5589]],
  [0.280, [0.8646, -0.0576, -0.4992]],
  [0.305, [0.8971, -0.0610, -0.4376]],
  [0.320, [0.9250, -0.0544, -0.3760]],
  [0.330, [0.9473, -0.1045, -0.3029]],
  [0.360, [0.9485, -0.1392, -0.2846]],
  [0.390, [0.9809, -0.0523, -0.1875]],
  [0.420, [0.9885, 0.1332, 0.0715]],
  [0.450, [0.8972, 0.3746, 0.2337]],
  [0.480, [0.7596, 0.5299, 0.3771]],
  [0.520, [0.5120, 0.6884, 0.5138]],
  [0.580, [0.0879, 0.7934, 0.6024]],
  [0.640, [-0.5415, 0.7071, 0.4547]],
  [0.720, [-0.8502, 0.5049, -0.1490]],
  [0.860, [-0.7025, 0.1207, -0.7013]],
  [1.000, [-0.3625, -0.4068, -0.8385]]
];
const SWING_HL_K = [
  [0.000, [-0.4841, -0.4773, 0.7333]],
  [0.140, [-0.4925, -0.4874, 0.7210]],
  [0.220, [-0.5117, -0.4961, 0.7015]],
  [0.280, [-0.5057, -0.5084, 0.6970]],
  [0.305, [-0.5814, -0.4882, 0.6508]],
  [0.320, [-0.6257, -0.5370, 0.5658]],
  [0.330, [-0.5924, -0.4992, 0.6323]],
  [0.360, [-0.6679, -0.5226, 0.5299]],
  [0.390, [-0.7715, -0.4369, 0.4625]],
  [0.420, [-0.6606, 0.1216, 0.7408]],
  [0.450, [-0.8042, 0.2748, 0.5271]],
  [0.480, [-0.8383, 0.2120, 0.5023]],
  [0.520, [-0.8526, 0.1492, 0.5008]],
  [0.580, [-0.8779, 0.0595, 0.4752]],
  [0.640, [-0.7108, -0.4862, 0.5084]],
  [0.720, [-0.4331, -0.7309, 0.5275]],
  [0.860, [-0.5325, -0.8283, -0.1740]],
  [1.000, [-0.4153, -0.9095, 0.0173]]
];
const SWING_HR_K = [
  [0.000, [0.3285, -0.7349, 0.5933]],
  [0.140, [0.3579, -0.7210, 0.5933]],
  [0.220, [0.4696, -0.6759, 0.5680]],
  [0.280, [0.5271, -0.6422, 0.5566]],
  [0.305, [0.5537, -0.6688, 0.4961]],
  [0.320, [0.4371, -0.8130, 0.3846]],
  [0.330, [0.4542, -0.8450, 0.2822]],
  [0.360, [0.4773, -0.8739, -0.0919]],
  [0.390, [0.5376, -0.7643, -0.3562]],
  [0.420, [0.5502, -0.5591, -0.6202]],
  [0.450, [0.5562, -0.7660, -0.3222]],
  [0.480, [0.6091, -0.7506, -0.2561]],
  [0.520, [0.7990, -0.5971, -0.0715]],
  [0.580, [0.9460, -0.2983, 0.1267]],
  [0.640, [0.4296, 0.4586, 0.7779]],
  [0.720, [0.8878, 0.4585, 0.0403]],
  [0.860, [0.9520, 0.2994, -0.0636]],
  [1.000, [0.9668, 0.0572, 0.2492]]
];

// 스윙 자세(장전→슬롯→런치→컨택→익스텐션→피니시)를 swProg 하나로 계산한다. 손·배트·폴은 몸통 로컬 값 그대로.
function batterPoseAt(sw, loadAmt, F) {
  const la = clamp(loadAmt, 0, 1);
  const farm = (F && F.active) ? F : null;   // 33차 시그니처 타격폼 델타(기본 폼이면 null → 아래 어떤 값도 더하지 않는다: 마크 3 좌표 0.000)
  // ── 컴프야 V26 스탠스(load 0 = 대기 → load 1 = 프리로드): 양발 착지·무릎 굽힘·힙 힌지 위에서 살짝 앉아 코일하고 손이 뒤·안으로 당겨진다 ──
  //    스탠스 보정(READY − LOADED)은 첫 구간 Hermite basis(h00)로 감쇠시켜 스윙이 시작되면 스플라인에 매끄럽게 합류한다
  const anchor = (1 - la) * anchorW(sw, 0.14);
  // 키네틱 체인(sw 0.00~0.42): 골반(명목)이 먼저 돌고 → 상체 → 손 → 배트가 가볍게 늦게 따라오는 채찍 시차 (양 끝 0·0.42는 명목과 정확히 일치 → 컨택 자세 불변)
  const chW = (sw > 0 && sw < 0.42) ? Math.pow(Math.sin(Math.PI * sw / 0.42), 2) : 0;
  const swTorso = sw - 0.024 * chW, swHand = sw - 0.046 * chW, swBat = sw - 0.066 * chW;
  let torsoYaw = kfS(swTorso, TORSO_YAW_K) + STANCE.torso * anchor;
  let hipsYaw = kfS(sw, HIPS_YAW_K) + STANCE.hips * anchor;
  const lean = kfS(sw, LEAN_K) + STANCE.lean * anchor;
  const roll = kfS(sw, ROLL_K) + STANCE.roll * anchor;
  const hipX = kfS(sw, HIPX_K);
  let hipY = kfS(sw, HIPY_K) + STANCE.hipY * anchor;
  const hipZ = kfS(sw, HIPZ_K) + STANCE.hipZ * anchor;
  // 양발 착지 스탠스 → 스트라이드(0.09)로 앞발만 살짝 들어 0.435에 착지 → 컨택 0.38 고정
  const footL = [kfS(sw, FOOTL_X_K), kfS(sw, FOOTL_Y_K) + STANCE.footLY * anchor, kfS(sw, FOOTL_Z_K)];
  const footR = [0.02, 0.085, -0.32];
  let footYawL = kfS(sw, FOOTYAWL_K);
  const footYawR = kfS(sw, FOOTYAWR_K);
  const footPitchR = kfS(sw, FOOTPITCHR_K);
  const knLX = kfS(sw, KNLX_K) + STANCE.knLX * anchor;
  const knLZ = kfS(sw, KNLZ_K) + STANCE.knLZ * anchor;
  const knRX = kfS(sw, KNRX_K);
  const knRZ = kfS(sw, KNRZ_K);
  const headYaw = kfS(sw, HEADYAW_K);
  const headPitch = kfS(sw, HEADPITCH_K) + STANCE.headPitch * anchor;
  if (farm) {
    // ── 33차 시그니처 타격폼 델타: 스탠스 개폐·폭·크라우치·레그리프트 정점·스트라이드 착지·팔로우스루 회전량 ──
    //    모든 항목이 0.16(셋업→로드) / 0.09(레그리프트 정점) / 0.55~1.0(팔로우스루) 창에서만 작동하고 컨택(0.42) 자세는 건드리지 않는다.
    const wSt = anchorW(sw, 0.16) * (1 - 0.35 * la);
    torsoYaw -= farm.openRad * wSt; hipsYaw -= farm.openRad * wSt; footYawL -= farm.openRad * 0.8 * wSt;   // +오픈 = 몸통·골반·앞발을 투수 쪽으로 연다
    footL[2] += farm.widthHalf; footR[2] -= farm.widthHalf;
    hipY += farm.crouch * anchorW(sw, 0.30);
    footL[1] += farm.liftDelta * Math.exp(-Math.pow((sw - 0.055) / 0.045, 2));   // 레그리프트 정점(0.03~0.06) 가우시안
    if (sw > 0) footL[2] += farm.strideDelta * smooth(0.05, 0.20, sw);
    const wHip = smooth(0.55, 1.0, sw);
    torsoYaw += farm.turnBack * wHip; hipsYaw += farm.turnBack * wHip;
  }
  let hcT, bdT, hlT, hrT;
  if (sw <= 0) {
    hcT = [lerp(TL_READY_HC[0], SWING_HC_K[0][1][0], la), lerp(TL_READY_HC[1], SWING_HC_K[0][1][1], la), lerp(TL_READY_HC[2], SWING_HC_K[0][1][2], la)];
    bdT = norm3([lerp(TL_READY_BD[0], SWING_BD_K[0][1][0], la), lerp(TL_READY_BD[1], SWING_BD_K[0][1][1], la), lerp(TL_READY_BD[2], SWING_BD_K[0][1][2], la)]);
    hlT = norm3([lerp(TL_READY_HL[0], SWING_HL_K[0][1][0], la), lerp(TL_READY_HL[1], SWING_HL_K[0][1][1], la), lerp(TL_READY_HL[2], SWING_HL_K[0][1][2], la)]);
    hrT = norm3([lerp(TL_READY_HR[0], SWING_HR_K[0][1][0], la), lerp(TL_READY_HR[1], SWING_HR_K[0][1][1], la), lerp(TL_READY_HR[2], SWING_HR_K[0][1][2], la)]);
  } else {
    hcT = kfS(swHand, SWING_HC_K); bdT = norm3(kfS(swBat, SWING_BD_K));
    hlT = norm3(kfS(swHand, SWING_HL_K)); hrT = norm3(kfS(swHand, SWING_HR_K));
  }
  if (farm) {
    // 손 높이·배트 틸트(셋업~로드) · 팔로우스루 배트 고도(0.52~1.0) — 컨택(0.42)에선 두 창 모두 0
    const wH = anchorW(sw, 0.20) * (1 - 0.25 * la);
    hcT = [hcT[0], hcT[1] + farm.handDelta * wH, hcT[2]];
    if (wH > 0) bdT = sigBdElev(bdT, farm.tiltRad * wH);
    const wLoft = smooth(0.52, 0.64, sw) * (1 - 0.5 * smooth(0.90, 1.0, sw));
    if (wLoft > 0) bdT = sigBdElev(bdT, farm.followLoftRad * wLoft);
  }
  return { torsoYaw: torsoYaw, hipsYaw: hipsYaw, lean: lean, roll: roll, hipX: hipX, hipY: hipY, hipZ: hipZ,
    footL: footL, footR: footR, footYawL: footYawL, footYawR: footYawR, footPitchR: footPitchR,
    knLX: knLX, knLZ: knLZ, knRX: knRX, knRZ: knRZ, headYaw: headYaw, headPitch: headPitch,
    hc: hcT, bd: bdT, hl: hlT, hr: hrT };
}
const BAT_FIN_POSE = batterPoseAt(1.0, 0.0);   // 피니시 자세(스윙 끝·회수 시작·홈런 배트플립 시작점)
// 루트 좌표 기준 피니시 손·배트 — 홈런 배트플립 시작이 피니시에서 끊김 없이 이어지도록(리치 클램프 포함)
const _finRootPose = (function () {
  if (!T3) return { hc: [-0.298, 1.689, 0.080], bd: [-0.4855, 0.7097, 0.5105] };
  const p = BAT_FIN_POSE;
  const q = new T3.Quaternion().setFromEuler(new T3.Euler(p.lean, p.torsoYaw, p.roll, "YXZ"));
  const v = new T3.Vector3(p.hc[0], p.hc[1], p.hc[2]).applyQuaternion(q);
  let hc = [p.hipX + v.x, p.hipY + v.y, p.hipZ + v.z];
  const d = new T3.Vector3(p.bd[0], p.bd[1], p.bd[2]).applyQuaternion(q).normalize();
  const bd = [d.x, d.y, d.z];
  let hl = [hc[0] - bd[0] * 0.110, hc[1] - bd[1] * 0.110, hc[2] - bd[2] * 0.110];
  let hr = [hc[0] - bd[0] * 0.005, hc[1] - bd[1] * 0.005, hc[2] - bd[2] * 0.005];
  const sl = new T3.Vector3(-0.170, 0.462, 0.0).applyQuaternion(q);
  const sr = new T3.Vector3(0.170, 0.462, 0.0).applyQuaternion(q);
  const shL = { x: p.hipX + sl.x, y: p.hipY + sl.y, z: p.hipZ + sl.z };
  const shR = { x: p.hipX + sr.x, y: p.hipY + sr.y, z: p.hipZ + sr.z };
  for (let it = 0; it < 3; it++) {
    let worst = 0, ux = 0, uy = 0, uz = 0;
    for (let si = 0; si < 2; si++) {
      const hnd = si === 0 ? hl : hr, sh = si === 0 ? shL : shR;
      const dx = hnd[0] - sh.x, dy = hnd[1] - sh.y, dz = hnd[2] - sh.z, dd = Math.hypot(dx, dy, dz) || 1e-6;
      if (dd - 0.56 > worst) { worst = dd - 0.56; ux = dx / dd; uy = dy / dd; uz = dz / dd; }
    }
    if (worst <= 0) break;
    hc = [hc[0] - ux * worst, hc[1] - uy * worst, hc[2] - uz * worst];
    hl = [hl[0] - ux * worst, hl[1] - uy * worst, hl[2] - uz * worst];
    hr = [hr[0] - ux * worst, hr[1] - uy * worst, hr[2] - uz * worst];
  }
  return { hc: hc, bd: bd };
})();
const BAT_FIN_HC = _finRootPose.hc, BAT_FIN_BD = _finRootPose.bd;
const _BV1 = T3 ? new T3.Vector3() : null;
const _WQ = T3 ? new T3.Quaternion() : null;
const _WE = T3 ? new T3.Euler() : null;
const _SQ = T3 ? new T3.Quaternion() : null;
const _SE = T3 ? new T3.Euler() : null;
const _SV = T3 ? new T3.Vector3() : null;

function poseBatter(rig, opts) {
  opts = opts || {};
  const BF = opts.form || null;                       // 33차 시그니처 타격폼(정규화 델타). null/기본이면 마크 3 그대로
  const FIN = (BF && BF.active) ? (BF._finPose || (BF._finPose = batterPoseAt(1.0, 0.0, BF))) : BAT_FIN_POSE;
  const bfT = (S.play && S.play.batFlip) ? S.play.batFlipT : -1;
  const isFlip = bfT >= 0.28;
  const ft = isFlip ? (bfT - 0.28) : 0;
  const FLIP_RELEASE = 0.30; // seconds into the flip when the right hand lets the bat go
  const holdFinish = !isFlip && S.phase === "play" && S.play && S.play.kind === "hit" && !S.play.foulContact;
  const recovering = !isFlip && S.batSwing <= 0 && S.batRecover > 0;
  let raw = 0;
  if (isFlip) raw = 1;
  else if (S.batSwing > 0) raw = 1 - S.batSwing;
  else if (holdFinish) raw = 1;
  // continuous easing through the contact keyframe (raw 0.458 → swProg 0.42): 가속해서 컨택, 그 뒤 감속하며 피니시
  // 컨택(raw 0.458 → swProg 0.42)까지 점점 가속(whip)하고, 컨택 뒤에는 빠르게 빠져나오며 부드럽게 감속해 피니시에 0속도로 안착
  const swProg = raw <= 0 ? 0 : (raw < 0.458 ? 0.42 * Math.pow(raw / 0.458, 1.35) : 0.42 + 0.58 * (1 - Math.pow(1 - (raw - 0.458) / 0.542, 1.7)));

  // ── 장전(load) 리듬: 투수 와인드업(0.5) → 투구 중(1.0)에 레그킥·코일·손 올림이 차오르고, 스윙이 시작되면 빠진다 ──
  let loadTarget = 0;
  if (!isFlip && raw === 0) {
    if (S.phase === "windup") loadTarget = S.mode === "bat" ? smooth(0.12, 0.82, 1 - S.windupT / Math.max(0.001, S.windupDur)) : 0.5;   // 타자 모드: 와인드업 중반~릴리스 직전에 프리로드(0→1) 완료 — 공 오기 전에 타자가 먼저 움직인다
    else if (S.phase === "pitch" && !S.userSwung) loadTarget = S.mode === "bat" ? 1.0 : 0.55;
    else if (S.phase === "pre" && S.mode === "pitch") loadTarget = 0.15;
  }
  rig._load = rig._load == null ? loadTarget : rig._load + (loadTarget - rig._load) * (opts.dt ? Math.min(1, opts.dt * 9) : 0.3);
  const loadAmt = clamp(rig._load, 0, 1);

  // ── 스윙 자세(장전→슬롯→컨택→익스텐션→피니시) / 회수(피니시→준비 직선 smoothstep lerp) ──
  let P;
  if (recovering) {
    const rr = clamp(S.batRecover, 0, 1);
    const rec = clamp((BAT_REC_FLOOR - rr) / (BAT_REC_FLOOR - 0.10), 0, 1);   // 0 = 피니시, 1 = 준비 자세
    // 회수 = 방금 친 스윙을 그대로 역재생: 피니시(sw 1.00) → 컨택(0.42) → 장전·대기(0.00)
    //   몸통·골반·하체·hip·손·배트·엘보 폴 모두 스윙 키를 그대로 되감아 스윙과 한 몸으로 이어진다
    const sw = Math.pow(1 - rec, 2.5);
    P = batterPoseAt(sw, loadAmt, BF);
    // 63차: 회수 끝(rec→1)에서 sw→0⁺ 의 손·배트(로드 스탠스 = SWING 키 0) 와 sw=0 의 준비 자세(TL_READY) 가
    //   손 0.08m·배트 방향 15° 달라, rec 이 1 이 되는 프레임에 팔·배트가 한 번에 튀었다(저크 55,630 · batKnob 19,691)
    //   → 마지막 20% 구간에서 준비 자세 손·배트로 블렌드해 이음새를 지운다(그 앞 구간은 기존 역재생 그대로).
    const wR = smooth(0.80, 1.0, rec);
    if (wR > 0) {
      const RDY = batterPoseAt(0, loadAmt, BF);
      P = Object.assign({}, P);
      P.hc = lerpArr(P.hc, RDY.hc, wR); P.bd = norm3(lerpArr(P.bd, RDY.bd, wR));
      P.hl = norm3(lerpArr(P.hl, RDY.hl, wR)); P.hr = norm3(lerpArr(P.hr, RDY.hr, wR));
    }
  } else {
    P = batterPoseAt(swProg, loadAmt, BF);
  }
  let torsoYaw = P.torsoYaw, hipsYaw = P.hipsYaw, lean = P.lean, roll = P.roll;
  let hipX = P.hipX, hipY = P.hipY, hipZ = P.hipZ;
  let footL = P.footL, footR = P.footR, footYawL = P.footYawL, footYawR = P.footYawR, footPitchR = P.footPitchR;
  const knLX = P.knLX, knLZ = P.knLZ, knRX = P.knRX, knRZ = P.knRZ;

  // ── pitch-aimed bat path: carry the barrel through where THIS pitch actually is at the contact keyframe (swProg ≈ 0.42) ──
  const AIM_SWEET0 = [0.727, 0.983, 0.258]; // neutral-swing sweet spot at swProg 0.42 (rig-root local)
  let aimW = 0, aimDx = 0, aimDy = 0, aimDz = 0, aimTX = 0, aimTZ = 0;
  // 복귀 구간은 준비 자세로 곧장 보간하므로, 여기서는 스윙 중에만 투구 조준을 따른다.
  if (!isFlip && S.swingAim && !recovering) {
    aimW = smooth(0.285, 0.42, swProg) * (1 - smooth(0.425, 0.50, swProg));  // 슬롯(0.28)까지는 중립 자세를 그대로 보이고 그 뒤부터 공으로 조준, 컨택 직후에는 중립 팔로스루로 풀린다
    if (aimW > 0) {
      const TX = clamp(S.swingAim.x - BATTER_BOX.x, 0.40, 1.06);
      const TY = clamp(S.swingAim.y, 0.46, 1.36);
      const TZ = clamp((S.swingAim.z != null ? S.swingAim.z : PLATE_Z + 0.48) - BATTER_BOX.z, -0.02, 1.00);
      aimTX = TX; aimTZ = TZ;
      aimDx = TX - AIM_SWEET0[0]; aimDy = TY - AIM_SWEET0[1]; aimDz = TZ - AIM_SWEET0[2];
    }
  }
  // high pitch (upper zone) contact placement: how strongly this contact is high (aimDy); bodyK = the height/reach answer ramps in a touch sooner
  const highK = aimDy > 0.03 ? smooth(0.03, 0.12, aimDy) * aimW : 0;
  const bodyK = aimDy > 0.03 ? smooth(0.03, 0.07, aimDy) * aimW : 0;
  // body answers the pitch height as the swing nears contact: crouch & bend into low pitches, stand taller for high ones,
  // and for high OUTSIDE pitches shift the hips / close the torso a little so the level bat can still reach the ball
  if (aimW > 0) {
    const lowK = smooth(0, 0.42, -aimDy) * aimW;
    const outK = smooth(0.66, 0.94, aimTX), farK = smooth(0.92, 1.06, aimTX);
    hipY += -0.10 * lowK + 0.075 * bodyK;
    lean += 0.10 * lowK + (-0.085 + 0.16 * outK + 0.06 * farK) * bodyK;
    torsoYaw += (0.40 * outK + 0.15 * farK) * bodyK;
    hipX += (0.17 * outK + 0.06 * farK) * bodyK;
    hipZ += (0.09 * outK + 0.04 * farK) * bodyK;
  }
  // ── HOME RUN bat flip: finish → one-handed upward flick → watch it fly → slow swagger to 1B ──
  let flipStepPhase = 0, flipWBlend = 0, flipSw = 0;
  if (isFlip) {
    const open = smooth(0.0, 0.34, ft);          // chest opens back up toward the field
    const arch = smooth(0.08, 0.34, ft) * (1 - smooth(0.9, 1.6, ft)); // slight arch back watching the ball
    const stepPhase = (batterWalk(bfT) ? batterWalk(bfT).dist : 0) * (Math.PI / 0.62);
    const sw = Math.sin(stepPhase), cw = Math.cos(stepPhase);
    const wBlend = smooth(0.34, 0.70, bfT);
    flipStepPhase = stepPhase; flipWBlend = wBlend; flipSw = sw;
    torsoYaw = lerp(FIN.torsoYaw, 0.12, open) + sw * 0.10 * wBlend + Math.sin(ft * 4.2) * 0.05 * (1 - wBlend) * open;
    hipsYaw = lerp(FIN.hipsYaw, 0.0, open) + sw * 0.10 * wBlend;
    lean = lerp(FIN.lean, -0.03, open) - 0.07 * arch;
    roll = lerp(FIN.roll, 0.0, open) + Math.sin(stepPhase) * 0.045 * wBlend;
    hipX = lerp(FIN.hipX, 0.02, open);
    hipY = lerp(FIN.hipY, 0.885 + Math.abs(sw) * 0.014, wBlend);
    hipZ = lerp(FIN.hipZ, 0.03 * cw * wBlend, open);
    // 63차: 발 들어올림의 max(0,±cw) 꺾임 → softpos(C2) — 스웨거 걸음(위상 16.9rad/s)에서 발 착지·이탈 순간 무릎 저크 21,312 의 원인
    const stepL = [-0.10, 0.085 + softpos(cw, 0.30) * 0.075, 0.17 * sw];
    const stepR = [0.10, 0.085 + softpos(-cw, 0.30) * 0.075, -0.17 * sw];
    footL = [lerp(footL[0], stepL[0], wBlend), lerp(footL[1], stepL[1], wBlend), lerp(footL[2], stepL[2], wBlend)];
    footR = [lerp(footR[0], stepR[0], wBlend), lerp(footR[1], stepR[1], wBlend), lerp(footR[2], stepR[2], wBlend)];
    footYawL = lerp(footYawL, 0.10, open); footYawR = lerp(footYawR, 0.10, open);
    footPitchR = lerp(footPitchR, softpos(-sw, 0.25) * 0.2, wBlend);
  }
  // cap the pelvis-vs-chest twist gap so hip joints stay neatly inside the belt silhouette
  hipsYaw = clamp(hipsYaw, torsoYaw - 0.14, torsoYaw + 0.14);
  poseTorso(rig, hipX, hipY, hipZ, torsoYaw, lean, roll, hipsYaw);
  // head: 고개는 존/투수 쪽 고정, 팔로스루에서 살짝 필드 쪽으로
  const headYaw = P.headYaw, headPitch = P.headPitch;
  const headX = rig.neckBase.x + 0.025 * Math.sin(headYaw) * -1;
  poseHeadNeck(rig, headX, rig.neckBase.y + 0.135, rig.neckBase.z + 0.025, headYaw, headPitch, 0);
  poseHipsAndLegs(rig, hipX, hipY - 0.02, hipZ, hipsYaw, footL, footR,
    knLX, 0.15, knLZ, knRX, 0.15, knRZ,
    footYawL, footYawR, 0, footPitchR, 0.070);

  // ── 손·배트: 몸통 로컬(P.hc/P.bd) → 루트 변환 ──
  _WE.set(lean, torsoYaw, roll, "YXZ"); _WQ.setFromEuler(_WE);
  _BV1.set(P.hc[0], P.hc[1], P.hc[2]).applyQuaternion(_WQ);
  let hc = [hipX + _BV1.x, hipY + _BV1.y, hipZ + _BV1.z];
  _BV1.set(P.bd[0], P.bd[1], P.bd[2]).applyQuaternion(_WQ);
  let bd = norm3([_BV1.x, _BV1.y, _BV1.z]);

  if (aimW > 0) {
    // ── fix5 warp: 조준 자세는 '접촉 키프레임(swProg 0.42)'에서만 계산하고, 중립 경로를 그 차이만큼 aimW로 민다.
    //    (예전에는 스윙 도중의 bat 방향마다 goal을 다시 풀어 손·배트가 튀었다. 0.42에서 aimW=1 → 예전과 완전히 같은 접촉 자세) ──
    const hcN = [hc[0], hc[1], hc[2]], bdN = [bd[0], bd[1], bd[2]];
    // hcC0/bdC0: 현재 몸통 자세에서의 '중립 컨택(swProg 0.42)' 루트 자세 → aimW=1일 때 정확히 hcStar에 닿는다
    const _hcCC = kfS(0.42, SWING_HC_K), _bdCC = norm3(kfS(0.42, SWING_BD_K));
    _BV1.set(_hcCC[0], _hcCC[1], _hcCC[2]).applyQuaternion(_WQ);
    const hcC0 = [hipX + _BV1.x, hipY + _BV1.y, hipZ + _BV1.z];
    _BV1.set(_bdCC[0], _bdCC[1], _bdCC[2]).applyQuaternion(_WQ);
    const bdC0 = norm3([_BV1.x, _BV1.y, _BV1.z]);
    const s0C = [hcC0[0] + bdC0[0] * 0.49, hcC0[1] + bdC0[1] * 0.49, hcC0[2] + bdC0[2] * 0.49];
    const T = [AIM_SWEET0[0] + aimDx, AIM_SWEET0[1] + aimDy, AIM_SWEET0[2] + aimDz];
    // bat tilts to take more of the pitch height (hands stay around chest/shoulder level); hands carry the rest
    let bdT0 = norm3([bdC0[0], bdC0[1] + aimDy * 0.95, bdC0[2] + aimDz * 0.45]);
    let goal = [T[0] - bdT0[0] * 0.49, T[1] - bdT0[1] * 0.49, T[2] - bdT0[2] * 0.49];
    // ── high pitches: LEVEL swing ── 위쪽 공(aimDy>0)에서는 배트를 위로 세우지 않고 가로(고도 ≤ +10°)로 맞힌다.
    //    손은 공 높이까지 들어 올려지고, 양손이 어깨 리치(0.545m) 안에 들도록 배트 방위각을 고르고 수평 고도를 지킨다. ──
    const eCap = 10 * Math.PI / 180;
    if (highK > 0) {
      const eCur = Math.asin(clamp(bdT0[1], -1, 1));
      const azNat = Math.atan2(bdT0[2], bdT0[0]);
      const reachRc = (e, az) => {
        const ce = Math.cos(e), se = Math.sin(e), ca = Math.cos(az), sa = Math.sin(az);
        const bx = ce * ca, by = se, bz = ce * sa;
        const gx = T[0] - bx * 0.49, gy = T[1] - by * 0.49, gz = T[2] - bz * 0.49;
        const dL = Math.hypot(gx - bx * 0.110 - rig.shL.x, gy - by * 0.110 - rig.shL.y, gz - bz * 0.110 - rig.shL.z);
        const dR = Math.hypot(gx - bx * 0.005 - rig.shR.x, gy - by * 0.005 - rig.shR.y, gz - bz * 0.005 - rig.shR.z);
        return Math.max(dL, dR);
      };
      // level-plane azimuth preference (deg): center-deep −50°, inside toward −62°, outside toward −33°, plus 110°/m as the ball moves out front
      const azPref = (-50 + 70 * (aimTX - 0.70) + 110 * clamp(aimTZ + 0.01, 0, 1)) * Math.PI / 180;
      let eF = eCur + (Math.min(eCur, eCap) - eCur) * highK;
      let azF = azNat + (azPref - azNat) * highK;
      if (reachRc(eF, azF) > 0.545) {
        // 팔이 닿지 않으면 가장 가까운 닿는 방위각으로 옮기고, 그래도 안 되면 배트를 더 눕힌다(손이 어깨 쪽으로 올라가 리치가 생김)
        let found = false;
        for (let ei = 0; ei <= 10 && !found; ei++) {
          const eTry = eF - ei * 3 * Math.PI / 180;
          for (let dd = 1; dd <= 60 && !found; dd++) {
            for (let sg = 0; sg < 2; sg++) {
              const azTry = azF + (sg === 0 ? dd : -dd) * 2 * Math.PI / 180;
              if (reachRc(eTry, azTry) <= 0.545) { eF = eTry; azF = azTry; found = true; break; }
            }
          }
        }
      }
      bdT0 = [Math.cos(eF) * Math.cos(azF), Math.sin(eF), Math.cos(eF) * Math.sin(azF)];
      goal = [T[0] - bdT0[0] * 0.49, T[1] - bdT0[1] * 0.49, T[2] - bdT0[2] * 0.49];
    }
    // ── fold guard: a ball at the plate (late contact) makes the naive goal collapse the top hand onto the back
    //    shoulder → the elbow IK flips up above the shoulder (broken chicken-wing arm). When the right arm would fold
    //    too tight, seat the grip on the neutral contact hand slot projected onto the 0.49 m sweet-spot sphere around T,
    //    so the barrel still meets the ball exactly while the arm keeps a natural V. ──
    const hrGx = goal[0] + bdT0[0] * -0.005 - rig.shR.x, hrGy = goal[1] + bdT0[1] * -0.005 - rig.shR.y, hrGz = goal[2] + bdT0[2] * -0.005 - rig.shR.z;
    const ddR0 = Math.hypot(hrGx, hrGy, hrGz);
    const fLo = lerp(0.31, 0.13, highK), fHi = lerp(0.45, 0.24, highK);
    const foldK = 1 - smooth(fLo, fHi, ddR0);
    if (foldK > 0) {
      let vx = hcC0[0] - T[0], vy = hcC0[1] - T[1], vz = hcC0[2] - T[2];
      if (highK > 0) {
        const vh = Math.hypot(vx, vz) || 1e-6;
        const cA = Math.cos(eCap) * 0.49, sA = -Math.sin(eCap) * 0.49;
        vx = lerp(vx, vx / vh * cA, highK); vy = lerp(vy, sA, highK); vz = lerp(vz, vz / vh * cA, highK);
      }
      const vl2 = Math.hypot(vx, vy, vz) || 1e-6;
      const ks = 0.49 / vl2;
      goal = [lerp(goal[0], T[0] + vx * ks, foldK), lerp(goal[1], T[1] + vy * ks, foldK), lerp(goal[2], T[2] + vz * ks, foldK)];
      const gx2 = goal[0] - T[0], gy2 = goal[1] - T[1], gz2 = goal[2] - T[2];
      const gl2 = Math.hypot(gx2, gy2, gz2) || 1e-6, k2 = 0.49 / gl2;
      goal = [T[0] + gx2 * k2, T[1] + gy2 * k2, T[2] + gz2 * k2];
      bdT0 = norm3([T[0] - goal[0], T[1] - goal[1], T[2] - goal[2]]);
    }
    const dG = [goal[0] - hcC0[0], goal[1] - hcC0[1], goal[2] - hcC0[2]];
    const gLen = Math.hypot(dG[0], dG[1], dG[2]) || 1e-6;
    const gDir = [dG[0] / gLen, dG[1] / gLen, dG[2] / gLen];
    // both hands ride the grip (left 0.110 behind the grip centre at the knob, right 0.005 behind it — stacked grip); keep each inside 0.57m arm reach
    const oL = [-gDir[0] * 0.110, -gDir[1] * 0.110, -gDir[2] * 0.110];
    const oR = [-gDir[0] * 0.005, -gDir[1] * 0.005, -gDir[2] * 0.005];
    const a2 = dG[0] * dG[0] + dG[1] * dG[1] + dG[2] * dG[2];
    const REACH2 = 0.545 * 0.545;
    let uMax = 1;
    for (let si = 0; si < 2; si++) {
      const sh = si === 0 ? rig.shL : rig.shR, o = si === 0 ? oL : oR;
      if (highK > 0) {
        // 높은 공: 손 오프셋은 배트 방향(bdT0) 기준이고, 시작점이 리치 밖이어도 dG를 따라 들어가며 닿는다 → 나가는 쪽 근(uExit)을 쓴다
        const kk = si === 0 ? -0.110 : -0.005;
        if (a2 < 1e-8) continue;
        const bx0 = hcC0[0] + bdT0[0] * kk - sh.x, by0 = hcC0[1] + bdT0[1] * kk - sh.y, bz0 = hcC0[2] + bdT0[2] * kk - sh.z;
        const c2 = bx0 * bx0 + by0 * by0 + bz0 * bz0 - REACH2;
        const b2 = 2 * (bx0 * dG[0] + by0 * dG[1] + bz0 * dG[2]);
        const r2 = b2 * b2 - 4 * a2 * c2;
        const uExit = r2 > 0 ? (-b2 + Math.sqrt(r2)) / (2 * a2) : 0;
        const uSide = clamp(uExit, 0, 1);
        if (uSide < uMax) uMax = uSide;
      } else {
        const bx0 = hcC0[0] + o[0] - sh.x, by0 = hcC0[1] + o[1] - sh.y, bz0 = hcC0[2] + o[2] - sh.z;
        const c2 = bx0 * bx0 + by0 * by0 + bz0 * bz0 - REACH2;
        if (c2 > 0 || a2 < 1e-8) { if (c2 > 0) uMax = 0; continue; }
        const b2 = 2 * (bx0 * dG[0] + by0 * dG[1] + bz0 * dG[2]);
        const r2 = b2 * b2 - 4 * a2 * c2;
        if (r2 <= 0) { uMax = 0; continue; }
        const uRoot = (-b2 + Math.sqrt(r2)) / (2 * a2);
        if (uRoot < uMax) uMax = Math.max(0, uRoot);
      }
    }
    const u = Math.max(0, Math.min(1, uMax));
    const hcStar = [hcC0[0] + dG[0] * u, hcC0[1] + dG[1] * u, hcC0[2] + dG[2] * u];
    const swT = highK > 0 ? T : [s0C[0] + aimDx, s0C[1] + aimDy, s0C[2] + aimDz];
    const bdStar = norm3([swT[0] - hcStar[0], swT[1] - hcStar[1], swT[2] - hcStar[2]]);
    // 중립 경로 + (조준된 접촉 자세 − 중립 접촉 자세) * aimW
    hc = [hcN[0] + (hcStar[0] - hcC0[0]) * aimW, hcN[1] + (hcStar[1] - hcC0[1]) * aimW, hcN[2] + (hcStar[2] - hcC0[2]) * aimW];
    bd = norm3([bdN[0] + (bdStar[0] - bdC0[0]) * aimW, bdN[1] + (bdStar[1] - bdC0[1]) * aimW, bdN[2] + (bdStar[2] - bdC0[2]) * aimW]);
  }
  if (isFlip) {
    // right hand whips the bat cleanly up from the high finish and flicks it skyward
    const up = smooth(0.0, FLIP_RELEASE, ft);
    // 63차: 정점 [0.34,1.94,0.32] 은 어깨→손 0.70m 로 팔 길이(0.57m) 밖 — 위로 차는 동안 클램프 경계(0.56)를 넘나들어
    //   팔꿈치가 174° 로 고정됐다 급변(저크 29,620) → 방향은 그대로 두고 어깨에서 0.50m 지점으로 잡는다
    const udn = norm3([0.34 - rig.shR.x, 1.94 - rig.shR.y, 0.32 - rig.shR.z]);
    const ucx = rig.shR.x + udn[0] * 0.50, ucy = rig.shR.y + udn[1] * 0.50, ucz = rig.shR.z + udn[2] * 0.50;
    hc = [lerp(BAT_FIN_HC[0], ucx, up), lerp(BAT_FIN_HC[1], ucy, up), lerp(BAT_FIN_HC[2], ucz, up)];
    bd = norm3([lerp(BAT_FIN_BD[0], 0.14, up), lerp(BAT_FIN_BD[1], 0.96, up), lerp(BAT_FIN_BD[2], 0.24, up)]);
  }
  // hands on the grip for a RIGHT-handed batter: bottom (lead) hand = left at the knob, top (power) hand = right stacked right above it
  let hl = [hc[0] - bd[0] * 0.110, hc[1] - bd[1] * 0.110, hc[2] - bd[2] * 0.110];
  let hr = [hc[0] - bd[0] * 0.005, hc[1] - bd[1] * 0.005, hc[2] - bd[2] * 0.005];
  // 안전 리치 클램프: 어떤 코스·타이밍에서도 양손이 어깨에서 0.56m 안쪽 (배트·양손을 통째로 당겨 손-배트 오차 0.000m 유지)
  for (let it = 0; it < 3; it++) {
    let worst = 0, ux = 0, uy = 0, uz = 0;
    for (let si = 0; si < 2; si++) {
      const hnd = si === 0 ? hl : hr, sh = si === 0 ? rig.shL : rig.shR;
      const dx = hnd[0] - sh.x, dy = hnd[1] - sh.y, dz = hnd[2] - sh.z, dd = Math.hypot(dx, dy, dz) || 1e-6;
      if (dd - 0.56 > worst) { worst = dd - 0.56; ux = dx / dd; uy = dy / dd; uz = dz / dd; }
    }
    if (worst <= 0) break;
    hc = [hc[0] - ux * worst, hc[1] - uy * worst, hc[2] - uz * worst];
    hl = [hl[0] - ux * worst, hl[1] - uy * worst, hl[2] - uz * worst];
    hr = [hr[0] - ux * worst, hr[1] - uy * worst, hr[2] - uz * worst];
  }
  const knob = [hc[0] - bd[0] * 0.13, hc[1] - bd[1] * 0.13, hc[2] - bd[2] * 0.13];
  const batReleased = isFlip && ft >= FLIP_RELEASE;
  if (!batReleased) {
    placeBat(rig, knob[0], knob[1], knob[2], bd[0], bd[1], bd[2]);
  } else hideBat(rig);
  rig.batKnob = knob; rig.batDir = bd; rig.batReleased = batReleased;
  // elbow poles (몸통 로컬 P.hl/P.hr → 루트): 팔꿈치 폴이 몸통과 함께 돈다
  _BV1.set(P.hl[0], P.hl[1], P.hl[2]).applyQuaternion(_WQ);
  let eHintL = [_BV1.x, _BV1.y, _BV1.z];
  _BV1.set(P.hr[0], P.hr[1], P.hr[2]).applyQuaternion(_WQ);
  let eHintR = [_BV1.x, _BV1.y, _BV1.z];

  if (isFlip) {
    const walkSwing = Math.sin((batterWalk(bfT) ? batterWalk(bfT).dist : 0) * (Math.PI / 0.62));
    // left hand lets go right away and swings loose at the side while walking
    const drop = smooth(0.0, 0.30, ft);
    hl = [lerp(hl[0], -0.29, drop), lerp(hl[1], 0.92, drop), lerp(hl[2], 0.06 + walkSwing * 0.17, drop)];
    if (batReleased) {
      // right arm stays up pointing at the ball, then eases down into a relaxed walk
      const holdT = smooth(FLIP_RELEASE, FLIP_RELEASE + 0.14, ft);
      const lower = smooth(0.60, 1.30, ft);
      // 63차: 가리키는 정점 손을 오른 어깨에서 0.50m 로 잡는다 — 기존 [0.34,1.88,0.30] 은 어깨→손 0.66m 로 팔 길이(0.57m)를 넘어
      //   손·전완이 늘어난 채 팔꿈치가 174° 에 고정됐고, 내리는 순간(elbowR 60,360 @ft 0.77) 각도가 무너지며 1프레임 17° 씩 튀었다
      const pdn = norm3([0.34 - rig.shR.x, 1.88 - rig.shR.y, 0.30 - rig.shR.z]);
      const pointHand = [rig.shR.x + pdn[0] * 0.50, rig.shR.y + pdn[1] * 0.50, rig.shR.z + pdn[2] * 0.50];
      const restHand = [0.30, 1.02, 0.08 - walkSwing * 0.15];
      const upHand = [lerp(hr[0], pointHand[0], holdT), lerp(hr[1], pointHand[1], holdT), lerp(hr[2], pointHand[2], holdT)];
      hr = [lerp(upHand[0], restHand[0], lower), lerp(upHand[1], restHand[1], lower), lerp(upHand[2], restHand[2], lower)];
      eHintR = [0.85, 0.18 - 0.55 * lower, -0.35];
    }
  }
  if (!isFlip && aimW > 0.02) {
    // contact window: lower the top-hand elbow toward the ribs — pick the IK-circle elbow below the shoulder–hand line
    const ep = elbowPoleLow(rig.shR.x, rig.shR.y, rig.shR.z, hr[0], hr[1], hr[2], _EH_TMP);
    eHintR = [lerp(eHintR[0], ep[0], aimW), lerp(eHintR[1], ep[1], aimW), lerp(eHintR[2], ep[2], aimW)];
  }
  poseArm(rig, -1, rig.shL.x, rig.shL.y, rig.shL.z, hl[0], hl[1], hl[2], eHintL[0], eHintL[1], eHintL[2], bd[0], bd[1], bd[2]);
  poseArm(rig, 1, rig.shR.x, rig.shR.y, rig.shR.z, hr[0], hr[1], hr[2], eHintR[0], eHintR[1], eHintR[2], bd[0], bd[1], bd[2]);
  rig.handLocalL = hl; rig.handLocalR = hr;
  // 33차: 검증용 로컬 포즈 스냅샷(렌더·판정 영향 0)
  rig._batFormId = BF ? BF.id : "default";
  rig._batPose = { sw: swProg, load: loadAmt, hipY: hipY, hipZ: hipZ, torsoYaw: torsoYaw, hipsYaw: hipsYaw, lean: lean, roll: roll,
    footL: footL.slice(), footR: footR.slice(), footYawL: footYawL, footYawR: footYawR, handL: hl.slice(), handR: hr.slice(), batKnob: knob.slice(), batDir: bd.slice() };
}

// ── PITCHER: side-on set → leg lift → stride → cock → whip → release (0.80) → follow-through → recover (2.20 ≡ 0.00) ──
// ONE integrated delivery, rebuilt from scratch (body + legs + head + arms together):
//   · RHP side-on set (a 0.00–0.12): pelvis & chest face the 3B side (yaw ≈ +86°), the head looks to the 3B side too (~+60°),
//     BOTH feet and knees are turned to the 3B side — front (left) foot yaw 82.5° like the pivot foot, knee pole ≈75° (not home!),
//     then turns to home plate (0–3°) through the leg lift/stride (0.14–0.50) and locks on through release
//   · torque chain: pelvis yaw LEADS → chest yaw FOLLOWS (hip–shoulder separation peaks ≈72° at front-foot plant (pelvis squares up ~0.12 s before the chest))
//   · body channels (hip x/y/z, hips yaw, torso yaw/lean/roll, head yaw/pitch, feet, knee hints, foot yaw/pitch, glove)
//     are keyed in root-local space; every 2.20 key equals its 0.00 key (loop closes with zero pop)
//   · both arms are keyed in the TORSO frame as joint positions: one arm key = [Ex,Ey,Ez, Hx,Hy,Hz] (elbow, hand — torso-local).
//     The two points are interpolated as positions and the limbs derived (upper arm 0.30 m, forearm 0.27 m, pole = -(F + cos(phi)·U)),
//     so the elbow can never snap 180° across the shoulder–hand line and the torso rotation carries both arms for free.
//   0.00–0.12  set          side-on, ball in glove at the chest, feet shoulder-width+, eyes to the 3B side (~+60°), front foot & knee turned to 3B (foot yaw 82.5°, knee pole 75°)
//   0.12–0.38  leg lift     front foot stays turned to the 3B side (82.5°→72°, toe droops 0.42 rad) while the knee pole swings 3B→home (75°→4°) and the knee lifts high (~1.00 m);
//                           weight shifts back/side over the pivot leg (hip x 0.030→0.080, z 0.055→−0.030), pelvis+chest coil further to 3B (hips 97°, chest 100°)
//   0.38–0.64  stride+plant front leg rotates to face home (foot yaw 63°→2°, knee pole −12.5°) as the foot reaches ~0.73 m from the rubber to home, landing knee ≈49° (braced, never locked);
//                           pelvis drives forward/low (hip z 0.300 at plant → 0.418 at release, y 0.80→0.774) and OPENS FIRST while the chest stays closed (separation)
//   0.64–0.80  drive+release hips drive forward/low, chest fires open (≈1090°/s peak), arm whips over the top → RELEASE at a=0.80 (release arm key re-solved for the new release torso; hand stays on the contract point)
//   0.80–1.32  follow-through chest folds deeper over the front knee (lean max 57°) and turns to the 1B side (torso yaw −57°), throwing arm sweeps across, trail leg kicks up; head drifts ~−13° with the fold
//   1.32–2.20  recover      straighten up, trail foot steps back on the rubber, body turns back side-on, front foot & knee turn back to 3B (foot yaw 2°→82.5°, knee pole →75°) and step in, hands meet (2.20 = 0.00)
const PITCH_ARM_R = [[0.00, [0.19016, 0.20214, 0.14854, -0.03276, 0.33069, 0.23029]], [0.12, [0.18245, 0.20542, 0.15496, -0.03897, 0.33954, 0.2317]], [0.22, [0.17569, 0.17808, 0.09672, -0.04086, 0.12399, 0.24864]], [0.32, [0.15617, 0.16278, 0.01668, -0.03442, 0.03438, 0.15842]], [0.42, [0.19397, 0.16343, 0.01671, 0.13184, -0.01977, 0.20507]], [0.52, [0.28927, 0.18673, -0.00074, 0.33607, 0.23571, 0.26062]], [0.60, [0.44474, 0.36821, -0.07563, 0.50711, 0.51968, 0.13901]], [0.68, [0.41618, 0.4693, -0.1713, 0.52243, 0.70738, -0.2415]], [0.74, [0.31949, 0.68725, -0.13005, 0.23351, 0.87661, -0.30226]], [0.80, [0.24308, 0.70971, -0.15264, 0.25542, 0.97942, -0.15038]], [0.86, [0.39058, 0.51612, 0.19601, 0.33151, 0.76637, 0.11363]], [0.94, [0.39816, 0.38411, 0.17853, 0.2299, 0.47715, 0.36808]], [1.04, [0.06449, 0.257, 0.19195, 0.19265, 0.36641, 0.40291]], [1.14, [0.2558, 0.21859, 0.15294, 0.1141, 0.31606, 0.36107]], [1.26, [0.26158, 0.20024, 0.11445, 0.0597, 0.24198, 0.28881]], [1.40, [0.28958, 0.20242, 0.0912, 0.06461, 0.20751, 0.24041]], [1.56, [0.28648, 0.19646, 0.07694, 0.07696, 0.20385, 0.24708]], [1.72, [0.23065, 0.19263, 0.11731, 0.03338, 0.20833, 0.30099]], [1.86, [0.11469, 0.21577, 0.1622, -0.09112, 0.204, 0.33657]], [2.00, [0.07555, 0.21348, 0.13898, -0.15933, 0.25817, 0.26443]], [2.10, [0.13761, 0.19618, 0.13524, -0.08982, 0.30138, 0.23579]], [2.20, [0.19016, 0.20214, 0.14854, -0.03276, 0.33069, 0.23029]]];
const PITCH_ARM_L = [[0.00, [-0.20574, 0.1749, 0.07934, -0.00354, 0.2852, 0.22023]], [0.12, [-0.21012, 0.17677, 0.08386, -0.00969, 0.2941, 0.22156]], [0.22, [-0.31619, 0.20318, 0.0405, -0.1649, 0.30109, 0.24156]], [0.32, [-0.21296, 0.18571, 0.10872, -0.364, 0.39536, 0.18705]], [0.42, [-0.35516, 0.30799, 0.17888, -0.5523, 0.45775, 0.07114]], [0.52, [-0.40215, 0.36608, 0.16403, -0.53377, 0.52751, -0.00777]], [0.60, [-0.38657, 0.35886, 0.18016, -0.46855, 0.53118, -0.01085]], [0.68, [-0.30445, 0.22135, 0.11837, -0.34884, 0.47449, 0.20114]], [0.74, [-0.23074, 0.20491, 0.14218, -0.11875, 0.39725, 0.29503]], [0.80, [-0.17049, 0.17503, 0.08745, 0.04502, 0.29102, 0.20147]], [0.86, [-0.25602, 0.17525, 0.01932, -0.09, 0.27, 0.21]], [0.94, [-0.26904, 0.17882, 0.00001, -0.12, 0.26, 0.21]], [1.04, [-0.2646, 0.17732, -0.00249, -0.13, 0.25, 0.22]], [1.14, [-0.27006, 0.17918, 0.0003, -0.13, 0.25, 0.22]], [1.26, [-0.26801, 0.17852, 0.00579, -0.12, 0.25, 0.22]], [1.40, [-0.25825, 0.17577, 0.0169, -0.11, 0.25, 0.23]], [1.56, [-0.27513, 0.18241, -0.02785, -0.10165, 0.16019, 0.17785]], [1.72, [-0.278, 0.18675, -0.05073, -0.11418, 0.18531, 0.16389]], [1.86, [-0.24523, 0.17766, -0.05908, -0.1531, 0.21537, 0.1919]], [2.00, [-0.23688, 0.17501, -0.05622, -0.13643, 0.25402, 0.18161]], [2.10, [-0.23447, 0.17031, 0.02761, -0.06334, 0.27508, 0.20827]], [2.20, [-0.20574, 0.1749, 0.07934, -0.00354, 0.2852, 0.22023]]];
const PITCH_HIP_X = [[0.00, 0.030], [0.12, 0.030], [0.20, 0.058], [0.28, 0.072], [0.34, 0.080], [0.42, 0.064], [0.50, 0.030], [0.58, -0.006], [0.64, -0.020], [0.72, -0.021], [0.80, -0.015], [0.90, -0.007], [1.00, 0], [1.10, 0.005], [1.25, 0.005], [1.40, 0.002], [1.58, 0], [1.76, 0], [1.95, 0.012], [2.08, 0.025], [2.20, 0.030]];
const PITCH_HIP_Y = [[0.00, 0.915], [0.12, 0.905], [0.24, 0.930], [0.34, 0.950], [0.42, 0.936], [0.50, 0.878], [0.58, 0.818], [0.64, 0.800], [0.72, 0.785], [0.80, 0.774], [0.88, 0.730], [0.98, 0.702], [1.08, 0.722], [1.20, 0.782], [1.32, 0.828], [1.44, 0.855], [1.56, 0.885], [1.68, 0.915], [1.80, 0.938], [1.92, 0.935], [2.04, 0.922], [2.20, 0.915]];
const PITCH_HIP_Z = [[0.00, 0.055], [0.12, 0.050], [0.24, 0.008], [0.34, -0.030], [0.42, 0.012], [0.50, 0.112], [0.58, 0.232], [0.64, 0.300], [0.72, 0.385], [0.80, 0.418], [0.88, 0.452], [0.98, 0.476], [1.08, 0.472], [1.20, 0.436], [1.32, 0.393], [1.44, 0.345], [1.56, 0.276], [1.68, 0.202], [1.80, 0.132], [1.92, 0.082], [2.04, 0.061], [2.20, 0.055]];
const PITCH_HIPS_YAW = [[0.00, 1.5], [0.12, 1.5], [0.24, 1.61], [0.34, 1.70], [0.42, 1.66], [0.50, 1.32], [0.56, 0.84], [0.62, 0.28], [0.68, -0.17], [0.74, -0.42], [0.80, -0.50], [0.90, -0.56], [1.02, -0.56], [1.14, -0.48], [1.28, -0.36], [1.44, -0.20], [1.62, 0], [1.78, 0.42], [1.94, 0.98], [2.06, 1.36], [2.14, 1.48], [2.20, 1.5]];
const PITCH_TORSO_YAW = [[0.00, 1.5], [0.12, 1.505], [0.24, 1.64], [0.34, 1.74], [0.44, 1.72], [0.52, 1.68], [0.58, 1.58], [0.64, 1.30], [0.70, 0.90], [0.75, 0.24], [0.80, -0.485], [0.86, -0.79], [0.94, -0.99], [1.04, -0.97], [1.14, -0.86], [1.26, -0.64], [1.40, -0.44], [1.56, -0.20], [1.72, 0.18], [1.86, 0.70], [2.00, 1.22], [2.10, 1.44], [2.20, 1.5]];
const PITCH_LEAN = [[0.00, 0.045], [0.12, 0.04], [0.24, 0.005], [0.34, -0.025], [0.42, 0.05], [0.50, 0.15], [0.58, 0.24], [0.64, 0.28], [0.70, 0.325], [0.75, 0.355], [0.80, 0.395], [0.86, 0.62], [0.94, 0.88], [1.00, 1.00], [1.08, 0.96], [1.16, 0.80], [1.26, 0.58], [1.38, 0.36], [1.52, 0.20], [1.68, 0.10], [1.85, 0.06], [2.00, 0.05], [2.10, 0.046], [2.20, 0.045]];
const PITCH_ROLL = [[0.00, 0], [0.12, 0], [0.24, -0.035], [0.34, -0.070], [0.44, -0.030], [0.54, 0.035], [0.64, 0.075], [0.72, 0.030], [0.80, -0.033], [0.90, -0.02], [1.00, -0.01], [1.12, -0.05], [1.26, -0.035], [1.42, -0.01], [1.60, 0], [2.20, 0]];
const PITCH_HEAD_YAW = [[0.00, 1.05], [0.12, 1.05], [0.16, 1.03], [0.24, 0.88], [0.32, 0.60], [0.40, 0.29], [0.46, 0.08], [0.50, 0.045], [0.58, 0.045], [0.68, 0.04], [0.76, 0.042], [0.80, 0.045], [0.86, 0.03], [0.94, -0.13], [1.02, -0.23], [1.12, -0.20], [1.24, -0.07], [1.32, 0.02], [1.36, 0.05], [1.50, 0.26], [1.64, 0.52], [1.78, 0.76], [1.92, 0.93], [2.06, 1.02], [2.20, 1.05]];
const PITCH_HEAD_PITCH = [[0.00, 0.045], [0.12, 0.045], [0.24, 0.035], [0.34, 0.03], [0.44, 0.04], [0.56, 0.045], [0.64, 0.04], [0.72, 0.035], [0.80, 0.05], [0.88, 0.14], [0.98, 0.3], [1.08, 0.28], [1.20, 0.18], [1.34, 0.1], [1.50, 0.06], [1.70, 0.045], [1.90, 0.04], [2.06, 0.044], [2.20, 0.045]];
const PITCH_FOOT_L = [[0.00, [-0.070, 0.085, 0.230]], [0.12, [-0.070, 0.085, 0.230]], [0.18, [-0.071, 0.135, 0.248]], [0.24, [-0.073, 0.315, 0.278]], [0.30, [-0.075, 0.525, 0.325]], [0.36, [-0.077, 0.595, 0.372]], [0.42, [-0.079, 0.520, 0.440]], [0.48, [-0.085, 0.378, 0.532]], [0.52, [-0.090, 0.262, 0.608]], [0.56, [-0.094, 0.172, 0.668]], [0.60, [-0.098, 0.113, 0.712]], [0.62, [-0.099, 0.100, 0.727]], [0.64, [-0.100, 0.085, 0.730]], [1.32, [-0.100, 0.085, 0.730]], [1.37, [-0.100, 0.102, 0.728]], [1.42, [-0.099, 0.130, 0.700]], [1.48, [-0.097, 0.168, 0.625]], [1.56, [-0.092, 0.192, 0.495]], [1.66, [-0.085, 0.175, 0.355]], [1.78, [-0.076, 0.135, 0.268]], [1.84, [-0.072, 0.105, 0.240]], [1.88, [-0.071, 0.095, 0.234]], [1.92, [-0.070, 0.086, 0.231]], [1.96, [-0.070, 0.085, 0.230]], [2.20, [-0.070, 0.085, 0.230]]];
const PITCH_FOOT_R = [[0.00, [0.140, 0.085, -0.045]], [0.12, [0.140, 0.085, -0.045]], [0.34, [0.140, 0.085, -0.045]], [0.42, [0.140, 0.085, -0.045]], [0.52, [0.142, 0.088, -0.048]], [0.60, [0.146, 0.115, -0.058]], [0.66, [0.149, 0.180, -0.074]], [0.72, [0.153, 0.270, -0.092]], [0.80, [0.157, 0.360, -0.108]], [0.88, [0.160, 0.430, -0.095]], [0.98, [0.160, 0.470, -0.055]], [1.08, [0.159, 0.420, -0.005]], [1.18, [0.157, 0.285, 0.050]], [1.28, [0.155, 0.145, 0.088]], [1.36, [0.154, 0.085, 0.096]], [1.44, [0.154, 0.085, 0.094]], [1.47, [0.154, 0.105, 0.090]], [1.54, [0.152, 0.148, 0.045]], [1.64, [0.149, 0.140, -0.015]], [1.74, [0.143, 0.092, -0.048]], [1.82, [0.140, 0.085, -0.045]], [2.20, [0.140, 0.085, -0.045]]];
const PITCH_HINT_L = [[0.00, [0.9625, -0.0844, 0.2579]], [0.12, [0.9625, -0.0838, 0.2579]], [0.20, [0.9349, -0.1004, 0.3403]], [0.28, [0.8885, -0.0746, 0.4527]], [0.36, [0.8360, 0.0792, 0.5429]], [0.44, [0.7542, 0.2413, 0.6107]], [0.56, [0.6313, 0.3783, 0.6770]], [0.64, [0.5553, 0.4318, 0.7108]], [1.38, [0.5707, 0.3749, 0.7305]], [1.50, [0.6084, 0.3226, 0.7251]], [1.60, [0.7185, 0.1869, 0.6700]], [1.70, [0.8152, 0.0987, 0.5708]], [1.80, [0.8973, 0.0569, 0.4377]], [1.90, [0.9659, -0.0030, 0.2588]], [2.20, [0.9625, -0.0844, 0.2579]]];
const PITCH_HINT_R = [[0.00, [0.86, 0.26, 0.44]], [0.12, [0.86, 0.26, 0.44]], [0.34, [0.86, 0.3, 0.42]], [0.50, [0.75, 0.35, 0.56]], [0.62, [0.55, 0.4, 0.74]], [0.72, [0.4, 0.2, 0.9]], [0.84, [0.3, -0.35, 0.89]], [0.98, [0.3, -0.6, 0.74]], [1.10, [0.35, -0.5, 0.79]], [1.22, [0.42, 0.12, 0.9]], [1.34, [0.36, 0.42, 0.83]], [1.46, [0.42, 0.4, 0.81]], [1.60, [0.62, 0.4, 0.68]], [1.76, [0.8, 0.3, 0.5]], [2.20, [0.86, 0.26, 0.44]]];
const PITCH_FOOT_YAW_L = [[0.00, 1.440], [0.14, 1.440], [0.20, 1.431], [0.42, 1.134], [0.64, 0.698], [1.38, 0.698], [1.50, 0.750], [1.60, 0.855], [1.70, 0.995], [1.80, 1.152], [1.92, 1.440], [2.20, 1.440]];
const PITCH_FOOT_YAW_R = [[0.00, 1.44], [0.34, 1.44], [0.50, 1.44], [0.58, 1.36], [0.64, 1.22], [0.80, 0.96], [0.98, 0.64], [1.20, 0.50], [1.36, 0.46], [1.47, 0.47], [1.56, 0.60], [1.63, 0.98], [1.68, 1.26], [1.74, 1.42], [1.80, 1.44], [2.20, 1.44]];
const PITCH_FOOT_PITCH_L = [[0.00, 0], [0.12, 0], [0.20, 0.22], [0.30, 0.42], [0.38, 0.28], [0.48, 0.10], [0.56, 0.04], [0.62, 0], [1.36, 0], [1.46, 0.26], [1.58, 0.24], [1.74, 0.13], [1.88, 0], [2.20, 0]];
const PITCH_FOOT_PITCH_R = [[0.00, 0], [0.50, 0.02], [0.58, 0.25], [0.66, 0.6], [0.74, 0.95], [0.84, 1.15], [0.98, 1.2], [1.08, 1], [1.18, 0.6], [1.28, 0.25], [1.36, 0.02], [1.46, 0.05], [1.56, 0.25], [1.66, 0.2], [1.76, 0.02], [2.20, 0]];
const PITCH_GLOVE = [[0.00, [-0.2, 0.15, 0.1]], [0.30, [-0.1, 0.05, 0.05]], [0.56, [-0.05, 0, 0]], [0.72, [-0.1, 0.05, 0]], [0.80, [-0.25, 0.1, 0.05]], [1.00, [-0.35, 0.15, 0.05]], [1.30, [-0.3, 0.15, 0.1]], [1.60, [-0.25, 0.15, 0.1]], [2.20, [-0.2, 0.15, 0.1]]];

const _PIT_ARM = [0, 0, 0, 0, 0, 0];
function pitcherArm(k, sx, sy, sz) {
  // k = [Ex,Ey,Ez, Hx,Hy,Hz] (elbow + hand, torso-local), (sx,sy,sz) = shoulder (torso-local)
  // → _PIT_ARM = [hand offset from shoulder (3), elbow pole (3)]
  const ul = Math.hypot(k[0] - sx, k[1] - sy, k[2] - sz) || 1e-6;
  const ux = (k[0] - sx) / ul, uy = (k[1] - sy) / ul, uz = (k[2] - sz) / ul;   // upper-arm direction (shoulder → elbow)
  const fl = Math.hypot(k[3] - k[0], k[4] - k[1], k[5] - k[2]) || 1e-6;
  const fx = (k[3] - k[0]) / fl, fy = (k[4] - k[1]) / fl, fz = (k[5] - k[2]) / fl;   // forearm direction (elbow → hand)
  _PIT_ARM[0] = 0.30 * ux + 0.27 * fx;
  _PIT_ARM[1] = 0.30 * uy + 0.27 * fy;
  _PIT_ARM[2] = 0.30 * uz + 0.27 * fz;
  // elbow pole: opposite the bend direction, perpendicular to the upper arm (cos(phi) = -U·F, phi = elbow interior angle)
  const cf = -(ux * fx + uy * fy + uz * fz);
  const px = -(fx + cf * ux), py = -(fy + cf * uy), pz = -(fz + cf * uz);
  const pl = Math.hypot(px, py, pz) || 1e-6;
  _PIT_ARM[3] = px / pl; _PIT_ARM[4] = py / pl; _PIT_ARM[5] = pz / pl;
}

// ── 33차 시그니처 투구폼: 어깨→손 고도(몸통 로컬)를 farm.armAngleDeg 로 돌리고 reach·좌우 이동을 적용한 [E,H] 키 ──
const _SIG_ARM0K = (function () { for (let i = 0; i < PITCH_ARM_R.length; i++) if (Math.abs(PITCH_ARM_R[i][0] - 0.80) < 1e-6) return PITCH_ARM_R[i][1]; return PITCH_ARM_R[0][1]; })();
const _SIG_ARM0HX = (_SIG_ARM0K[3] - 0.170) / Math.hypot(_SIG_ARM0K[3] - 0.170, _SIG_ARM0K[5]);
const _SIG_ARM0HZ = _SIG_ARM0K[5] / Math.hypot(_SIG_ARM0K[3] - 0.170, _SIG_ARM0K[5]);
function sigPitchShapeArm(k, sx, sy, sz, farm, w) {
  const dx = k[3] - sx, dy = k[4] - sy, dz = k[5] - sz;
  const L = Math.hypot(dx, dy, dz) || 1e-6;
  const e0 = Math.atan2(dy, Math.hypot(dx, dz));
  const az = Math.atan2(dz, dx);
  const e1 = e0 + (farm.armAngleDeg - SIG_ARM0_ELEV_DEG) * SIG_DEG * w;
  const hl = Math.hypot(dx, dz) || 1e-6, ux = dx / hl, uz = dz / hl;
  const d1 = [Math.cos(e1) * ux, Math.sin(e1), Math.cos(e1) * uz];
  const d0 = [dx / L, dy / L, dz / L];
  // 회전축 = d0 × d1, 회전각 = atan2(|cross|, dot) — 막대 회전(Rodrigues)으로 팔꿈치 벡터까지 통째로 돌린다
  const cx = d0[1] * d1[2] - d0[2] * d1[1], cy = d0[2] * d1[0] - d0[0] * d1[2], cz = d0[0] * d1[1] - d0[1] * d1[0];
  const sn = Math.hypot(cx, cy, cz);
  const ang = Math.atan2(sn, clamp(d0[0] * d1[0] + d0[1] * d1[1] + d0[2] * d1[2], -1, 1));
  const ev = [k[0] - sx, k[1] - sy, k[2] - sz];
  let er = ev;
  if (sn > 1e-8) {
    const kx = cx / sn, ky = cy / sn, kz = cz / sn, s = Math.sin(ang), omc = 1 - Math.cos(ang), cs = Math.cos(ang);
    const dot = kx * ev[0] + ky * ev[1] + kz * ev[2];
    const vx = ky * ev[2] - kz * ev[1], vy = kz * ev[0] - kx * ev[2], vz = kx * ev[1] - ky * ev[0];
    er = [ev[0] * cs + vx * s + kx * dot * omc, ev[1] * cs + vy * s + ky * dot * omc, ev[2] * cs + vz * s + kz * dot * omc];
  }
  const len = L * (1 + (farm.reachScale - 1) * w);
  const side = (farm.sideShiftM || 0) * w;
  return [sx + er[0] + side, sy + er[1], sz + er[2], sx + d1[0] * len + side, sy + d1[1] * len, sz + d1[2] * len];
}

function posePitcher(rig, a, opts) {
  opts = opts || {};
  a = clamp(a == null ? 0 : a, 0, PITCH_RECOVER_END);
  const PF = opts.form || null;                 // 33차 시그니처 투구폼 델타(정규화). null/기본이면 704b38e 그대로
  const farm = (PF && PF.active) ? PF : null;

  // ── pelvis + trunk: hips lead the turn, chest follows (coil to 3B → fire open through home to the 1B side) ──
  const hipX = kfP(a, PITCH_HIP_X);
  let hipY = kfP(a, PITCH_HIP_Y);
  const hipZ = kfP(a, PITCH_HIP_Z);
  const hipsYaw = kfP(a, PITCH_HIPS_YAW);
  let torsoYaw = kfP(a, PITCH_TORSO_YAW);
  // 92차: 골반이 먼저 열리고 상체가 뒤따르는 키네틱 체인은 유지하되, 분리각이 0.42 rad 을 넘지 않도록 소프트 클램프
  //   (77차 전신 후면 카메라에서 엉덩이와 상체가 따로 노는 것처럼 보이던 것 수정 — 뒤에서 봐도 한 몸으로 회전)
  torsoYaw = hipsYaw + pitchSepSoft(torsoYaw - hipsYaw);
  let lean = kfP(a, PITCH_LEAN);
  const roll = kfP(a, PITCH_ROLL);
  let armKeyR = null;
  if (farm) {
    // ── 33차 시그니처 투구폼 델타: 상체 기울기·hip 높이·팔 슬롯(어깨→손 고도)·릴리스 높이 보정 ──
    const wBody = smooth(0.30, 0.62, a) * (1 - smooth(0.90, 1.18, a));
    const wRel = smooth(0.72, 0.78, a) * (1 - smooth(0.80, 0.84, a));   // 릴리스 직전~직후(0.80 정점)에만: 팔 슬롯이 거의 다 돌아간 뒤 높이 보정·상체 기울기 — 팔로우스루(0.84~)에서 hip 이 떠오르지 않게
    const wArm = smooth(0.46, 0.72, a) * (1 - smooth(0.88, 1.06, a));
    hipY += farm.hipDeltaM * wBody;
    lean += farm.leanDeltaRad * wRel;
    if (wArm > 0) {
      armKeyR = sigPitchShapeArm(kfP(a, PITCH_ARM_R), 0.170, 0.462, 0.0, farm, wArm);
      if (wRel > 0.001) {
        // 실측 릴리스 높이 보정: 지금 상체 기울기·팔 슬롯으로 실제 렌더될 손 높이를 미리 계산 → 남는 차이만 hip 을 올리고 내린다
        pitcherArm(armKeyR, 0.170, 0.462, 0);
        _SE.set(lean, torsoYaw, roll, "YXZ"); _SQ.setFromEuler(_SE);
        _SV.set(0.170 + _PIT_ARM[0], 0.462 + _PIT_ARM[1], _PIT_ARM[2]).applyQuaternion(_SQ);
        hipY += (farm.targetReleaseY - (hipY + _SV.y)) * wRel;
      }
    }
  }
  poseTorso(rig, hipX, hipY, hipZ, torsoYaw, lean, roll, hipsYaw, PITCH_BELT_BLEND);

  // ── head: looks to the 3B side (~+60°) in the set → turns to home plate by 0.50 and stares 0–3° through release → slight drift (−13°) with the fold → returns to the 3B side (2.20 ≡ 0.00) ──
  const headYaw = kfP(a, PITCH_HEAD_YAW);
  const headPitch = kfP(a, PITCH_HEAD_PITCH);
  poseHeadNeck(rig, rig.neckBase.x + 0.03 * Math.sin(headYaw), rig.neckBase.y + 0.135, rig.neckBase.z + 0.03, headYaw, headPitch, 0);

  // ── legs: front (left) foot lifts, strides and plants; back (right) foot pivots off the rubber, kicks up, lands, steps back ──
  const footL = kfP(a, PITCH_FOOT_L), footR = kfP(a, PITCH_FOOT_R);
  if (farm) {
    // 33차: 레그리프트 정점(0.28~0.40) · 스트라이드 앞발 거리(0.40~0.64 착지) — 기본 폼은 적용 0
    footL[1] += farm.liftDeltaM * smooth(0.14, 0.28, a) * (1 - smooth(0.40, 0.58, a));
    footL[2] += farm.strideDeltaM * smooth(0.40, 0.64, a) * (1 - smooth(1.38, 1.90, a));
  }
  const hintL = kfP(a, PITCH_HINT_L), hintR = kfP(a, PITCH_HINT_R);
  const footYawL = kfP(a, PITCH_FOOT_YAW_L), footYawR = kfP(a, PITCH_FOOT_YAW_R);
  const footPitchL = kfP(a, PITCH_FOOT_PITCH_L), footPitchR = kfP(a, PITCH_FOOT_PITCH_R);
  poseHipsAndLegs(rig, hipX, hipY - 0.018, hipZ, hipsYaw, footL, footR,
    hintL[0], hintL[1], hintL[2], hintR[0], hintR[1], hintR[2],
    footYawL, footYawR, footPitchL, footPitchR, 0.092);

  // ── arms: forward kinematics in the torso frame (hand offsets + elbow poles rotated by the torso quaternion) ──
  const tq = rig.torsoGroup.quaternion;
  pitcherArm(armKeyR || kfP(a, PITCH_ARM_R), 0.170, 0.462, 0);
  const armElevDeg = Math.atan2(_PIT_ARM[1], Math.hypot(_PIT_ARM[0], _PIT_ARM[2])) * 180 / Math.PI;   // 접힌 고도(0~90°)
  const armSlotDeg = Math.atan2(_PIT_ARM[1], _PIT_ARM[0] * _SIG_ARM0HX + _PIT_ARM[2] * _SIG_ARM0HZ) * 180 / Math.PI;   // 부호 있는 팔 각도(실측 팔 각도와 같은 정의 — 90° 넘으면 탑)
  _BV1.set(_PIT_ARM[0], _PIT_ARM[1], _PIT_ARM[2]).applyQuaternion(tq);
  const handRx = rig.shR.x + _BV1.x, handRy = rig.shR.y + _BV1.y, handRz = rig.shR.z + _BV1.z;
  _BV1.set(_PIT_ARM[3], _PIT_ARM[4], _PIT_ARM[5]).applyQuaternion(tq);
  const eHintRx = _BV1.x, eHintRy = _BV1.y, eHintRz = _BV1.z;
  pitcherArm(kfP(a, PITCH_ARM_L), -0.170, 0.462, 0);
  _BV1.set(_PIT_ARM[0], _PIT_ARM[1], _PIT_ARM[2]).applyQuaternion(tq);
  const handLx = rig.shL.x + _BV1.x, handLy = rig.shL.y + _BV1.y, handLz = rig.shL.z + _BV1.z;
  _BV1.set(_PIT_ARM[3], _PIT_ARM[4], _PIT_ARM[5]).applyQuaternion(tq);
  const eHintLx = _BV1.x, eHintLy = _BV1.y, eHintLz = _BV1.z;
  poseArm(rig, 1, rig.shR.x, rig.shR.y, rig.shR.z, handRx, handRy, handRz, eHintRx, eHintRy, eHintRz);
  poseArm(rig, -1, rig.shL.x, rig.shL.y, rig.shL.z, handLx, handLy, handLz, eHintLx, eHintLy, eHintLz);
  const gloveRot = kfP(a, PITCH_GLOVE);
  if (rig.glove) placeGlove(rig, handLx, handLy - 0.01, handLz + 0.03, gloveRot[0] + torsoYaw, gloveRot[1], gloveRot[2]);
  rig.pitchHand = { x: handRx, y: handRy, z: handRz };
  rig.handLocalL = [handLx, handLy, handLz]; rig.handLocalR = [handRx, handRy, handRz];
  // 33차: 검증용 투구 포즈 스냅샷(렌더·판정 영향 0) — releaseY 는 마운드(0.265) 포함 실제 공 시작 높이
  rig._pitchFormId = farm ? farm.id : "default";
  rig._pitchPose = { a: a, form: rig._pitchFormId, hipY: hipY, hipZ: hipZ, torsoYaw: torsoYaw, hipsYaw: hipsYaw, lean: lean, roll: roll,
    armElevDeg: armElevDeg, armSlotDeg: armSlotDeg, handR: [handRx, handRy, handRz], handL: [handLx, handLy, handLz], releaseY: 0.265 + handRy };
}

// ── 34차: 릴리스(a = PITCH_RELEASE_A) 순간 던지는 손의 몸통-로컬 좌표 — 순수 계산(리그 노드를 건드리지 않는다) ──
//   posePitcher 와 같은 키·시그니처 델타·순서로 계산만 한다. 33차에는 공 시작점 계산(pitcherReleasePoint)이
//   라이브 RIGS.pitcher 를 posePitcher(rig, PITCH_RELEASE_A) 로 덮어써서, 렌더 중 불리는 투구 미리보기
//   (syncOverlays·drawFxOverlay)가 매 프레임 투수 자세를 릴리스 자세로 고정 → 투구 모션이 멈춰 보였다.
function pitcherReleaseHand(form) {
  const a = PITCH_RELEASE_A;
  const farm = (form && form.active) ? form : null;
  const hipX = kf(a, PITCH_HIP_X);
  let hipY = kf(a, PITCH_HIP_Y);
  const hipZ = kf(a, PITCH_HIP_Z);
  const hipsYaw = kf(a, PITCH_HIPS_YAW);
  const torsoYaw = hipsYaw + pitchSepSoft(kf(a, PITCH_TORSO_YAW) - hipsYaw);   // 92차: posePitcher 와 같은 분리각 소프트 클램프(릴리스 a=0.80 은 분리각 0.015 → 값 동일)
  let lean = kf(a, PITCH_LEAN);
  const roll = kf(a, PITCH_ROLL);
  let armKeyR = null;
  if (farm) {
    const wBody = smooth(0.30, 0.62, a) * (1 - smooth(0.90, 1.18, a));
    const wRel = smooth(0.72, 0.78, a) * (1 - smooth(0.80, 0.84, a));
    const wArm = smooth(0.46, 0.72, a) * (1 - smooth(0.88, 1.06, a));
    hipY += farm.hipDeltaM * wBody;
    lean += farm.leanDeltaRad * wRel;
    if (wArm > 0) {
      armKeyR = sigPitchShapeArm(kf(a, PITCH_ARM_R), 0.170, 0.462, 0.0, farm, wArm);
      if (wRel > 0.001) {
        pitcherArm(armKeyR, 0.170, 0.462, 0);
        _SE.set(lean, torsoYaw, roll, "YXZ"); _SQ.setFromEuler(_SE);
        _SV.set(0.170 + _PIT_ARM[0], 0.462 + _PIT_ARM[1], _PIT_ARM[2]).applyQuaternion(_SQ);
        hipY += (farm.targetReleaseY - (hipY + _SV.y)) * wRel;
      }
    }
  }
  // torso 쿼터니언 = Euler(lean, torsoYaw, roll · YXZ), 어깨(0.170, 0.462, 0) + 팔 벡터를 여기에 회전 — poseTorso·posePitcher 와 동일
  _SE.set(lean, torsoYaw, roll, "YXZ"); _SQ.setFromEuler(_SE);
  _SV.set(0.170, 0.462, 0).applyQuaternion(_SQ);
  const sx = hipX + _SV.x, sy = hipY + _SV.y, sz = hipZ + _SV.z;
  pitcherArm(armKeyR || kf(a, PITCH_ARM_R), 0.170, 0.462, 0);
  _SV.set(_PIT_ARM[0], _PIT_ARM[1], _PIT_ARM[2]).applyQuaternion(_SQ);
  return { x: sx + _SV.x, y: sy + _SV.y, z: sz + _SV.z };
}

// ── CATCHER / UMPIRE crouch ──
function poseCrouch(rig, kind, opts) {
  opts = opts || {};
  const T = (opts.now || 0) * 0.001;
  const isUmp = kind === "ump";
  if (isUmp) {
    const hipY = 0.70, hipZ = -0.06, lean = 0.52, torsoYaw = 0.06;
    poseTorso(rig, 0.0, hipY, hipZ, torsoYaw, lean, 0, 0.0);
    const headY = 1.30 + Math.sin(T * 1.6) * 0.005;
    const headZ = hipZ + 0.235;
    poseHeadNeck(rig, 0.0, headY, headZ, 0.0, -0.16, 0);
    const fw = 0.27, fz = 0.16;
    poseHipsAndLegs(rig, 0.0, hipY - 0.02, hipZ, 0.0,
      [-fw, 0.085, fz], [fw, 0.085, fz],
      -0.9, 0.35, 0.5, 0.9, 0.35, 0.5,
      -0.25, 0.25, 0, 0, 0.10);
    // hands resting on knees
    poseArm(rig, -1, rig.shL.x, rig.shL.y, rig.shL.z, -0.21, 0.86, 0.20, -0.8, -0.3, -0.5);
    poseArm(rig, 1, rig.shR.x, rig.shR.y, rig.shR.z, 0.21, 0.86, 0.20, 0.8, -0.3, -0.5);
    return;
  }
  // ── CATCHER: deep squat; the mitt presents the target, reaches to the pitch location and receives it ──
  // glove target in rig-root local space (catcher root sits at z = CATCHER_Z with yaw 0 → local x = sim x)
  const restX = -0.04, restY = 0.84, restZ = 0.475;
  let gx = restX, gy = restY + Math.sin(T * 2.1) * 0.012, gz = restZ;
  let recoil = 0, pullK = 0, relax = 0;
  const m = opts.mitt;
  if (m) {
    if (m.state === "fly") {
      // glide from the presented target to the real arrival point as the ball comes in
      const u = smooth(0, 1, clamp(m.t / Math.max(0.14, m.dur * 0.92), 0, 1));
      gx = lerp(m.sx, m.tx, u); gy = lerp(m.sy, m.ty, u);
    } else {
      // caught: pocket gives back a touch (recoil), then the glove holds the ball and frames it toward the zone
      const e = m.ct;
      const rp = e < 0.11 ? Math.sin(Math.min(1, e / 0.11) * Math.PI * 0.5) : 1;
      recoil = rp * Math.exp(-Math.max(0, e - 0.11) * 8.5);
      pullK = smooth(0.05, 0.24, e);   // 0.19초 동안 존 쪽으로 당기고(e 0.05→0.24) 그 자리에 멈춰 선다(프레이밍 스틱)
      gx = m.tx; gy = m.ty;
      if (m.state === "done") relax = smooth(0.64, 0.88, e);   // 62차: 선형 램프(기울기 점프) → smooth(같은 양끝 0/1)
    }
    if (m.state !== "fly") {
      // framing pull: ease the glove (and the ball held in it) toward the middle of the strike zone
      const fx = m.tx * 0.74, fy = m.ty + (0.90 - m.ty) * 0.22;   // 코너존 쪽으로 약 26% 안쪽·존 중앙 높이 쪽으로 22% 당긴다
      gx = lerp(gx, fx, pullK); gy = lerp(gy, fy, pullK);
      // recoil: driven back & slightly down into the pocket for a beat
      gz -= recoil * 0.055; gy -= recoil * 0.045;
    }
    if (relax > 0) {
      gx = lerp(gx, restX, relax); gy = lerp(gy, restY, relax); gz = lerp(gz, restZ, relax);
    }
  } else if (opts.aim) {
    // presenting the target where the pitcher aims
    gx = clamp(opts.aim.x, -0.52, 0.52); gy = clamp(opts.aim.y, 0.34, 1.58);
  }
  gx = clamp(gx, -0.66, 0.66); gy = clamp(gy, 0.24, 1.70);
  // ── 파울/파울팁 반응: 타구가 방망이를 맞고 튄 순간 미트가 살짝 튕기고 고개·상체가 타구(뒤/위) 쪽으로 젖혀진다 ──
  //   opts.foulT: 타구 순간으로부터 경과(초), opts.foulSide: 타구 방향 좌우(-1..1). 0.07초에 최대로 젖혀져 0.46초에 복귀
  let foulK = 0, foulSide = 0;
  if (opts.foulT != null && opts.foulT >= 0 && opts.foulT < 0.46) {
    foulK = Math.min(smooth(0, 0.07, opts.foulT), 1 - smooth(0.10, 0.46, opts.foulT));
    foulSide = opts.foulSide || 0;
    gy += 0.15 * foulK; gx += 0.05 * foulSide * foulK;   // 미트가 위로 살짝 튀어 오르고 타구 쪽으로 조금 따라간다
  }
  // body shifts & rises/drops with the target: the hips lead less and both feet shuffle toward the glove
  // (compact squat side-step instead of a wide lunge that stretches the trailing leg)
  const sh = clamp(gx * 0.34, -0.20, 0.20);
  const step = clamp(gx * 0.20, -0.12, 0.12);
  // 62차: hiP·loP 를 smooth 램프로 — clamp 경계(gy 0.96 · 0.70)를 미트 목표가 지날 때 생기던 기울기 점프 제거.
  //   값 범위(양끝 0/1)는 기존 clamp 와 같다.
  const hiP = smooth(0.96, 1.56, gy);
  const loP = 1 - smooth(0.30, 0.70, gy);
  let cHipY = 0.50 + hiP * 0.30 - loP * 0.05 - Math.min(0.045, Math.abs(sh) * 0.20);
  let cLean = 0.58 - hiP * 0.36 + loP * 0.06 - recoil * 0.04;
  cHipY += 0.05 * foulK; cLean -= 0.12 * foulK;   // 파울 반응: 상체가 살짝 일어서며 뒤로 젖혀진다
  // strikeout return toss: rise a little and take the ball out of the mitt with the right hand for an underhand flip
  let tossArm = null;
  if (opts.toss != null) {
    const tk = clamp(opts.toss, 0, 1.15);
    const rise = smooth(0, 0.55, tk) * (1 - smooth(0.88, 1.12, tk) * 0.75);
    cHipY += 0.14 * rise; cLean -= 0.10 * rise;
    tossArm = kfS(tk, [   // 62차: kf(키마다 멈칫) → kfS(PCHIP). 키 값·끝점은 그대로
      [0.00, [sh + 0.25, cHipY + 0.06, 0.02]],
      [0.22, [gx + 0.07, gy - 0.03, gz - 0.07]],
      [0.38, [sh + 0.27, cHipY + 0.02, 0.12]],
      [0.55, [sh + 0.23, cHipY + 0.10, 0.34]],
      [0.70, [sh + 0.20, cHipY + 0.24, 0.46]],
      [0.82, [sh + 0.16, cHipY + 0.44, 0.42]],
      [1.15, [sh + 0.25, cHipY + 0.06, 0.02]]
    ]);
  }
  const cHipZ = -0.12 + hiP * 0.02;
  const cRoll = clamp(-gx * 0.40, -0.30, 0.30);
  const cYaw = 0.06 + clamp(-gx * 0.20, -0.16, 0.16);
  poseTorso(rig, sh, cHipY, cHipZ, cYaw, cLean, cRoll, sh * 0.4);
  const headY = cHipY + 0.55 - hiP * 0.05 + Math.sin(T * 1.6) * 0.005;
  const headZ = cHipZ + 0.185 + hiP * 0.03;
  // 파울 타구 추적 시선: 날아가는 공 쪽으로 고개를 돌린다 (시각 전용)
  const watchYaw = clamp(opts.watchYaw || 0, -1.15, 1.15);
  // 공 되돌려주기 시선(toss): 미트에서 공을 빼는 동안은 오른손 쪽(아래·오른쪽)을 흘긋 보고,
  // 릴리스 무렵에는 투수 쪽(정면·살짝 위)으로 시선을 든다 (시각 전용)
  let tossHY = 0, tossHP = 0;
  if (opts.toss != null) {
    const tkG = clamp(opts.toss, 0, 1.15);
    const lookDown = smooth(0.08, 0.40, tkG) * (1 - smooth(0.66, 0.90, tkG));
    const lookOut = smooth(0.62, 0.92, tkG);
    tossHY = lookDown * 0.16 * (tossArm ? clamp(tossArm[0] - sh * 0.6, -0.3, 0.45) : 0.2) + lookOut * (-(sh * 0.8));
    tossHP = lookDown * 0.17 + lookOut * (-0.06);
  }
  poseHeadNeck(rig, sh * 0.8 + gx * 0.12, headY, headZ, clamp(gx * 0.25, -0.2, 0.2) + foulSide * 0.24 * foulK + watchYaw + tossHY, -0.10 + hiP * 0.26 - 0.40 * foulK + tossHP, 0);
  // deep squat: feet shuffle with the hips and the knee on the glove side drops toward the target
  const fw = 0.33, fz = 0.24;
  const kDrop = Math.min(0.14, Math.abs(step) * 1.1);
  const hintLY = 0.35 - (gx > 0.08 ? kDrop : 0), hintRY = 0.35 - (gx < -0.08 ? kDrop : 0);
  const fYaw = step * 0.6;
  poseHipsAndLegs(rig, sh, cHipY - 0.02, cHipZ, 0.0,
    [-fw + step, 0.085, fz], [fw + step, 0.085, fz],
    -0.9, hintLY, 0.5, 0.9, hintRY, 0.5,
    -0.25 + fYaw, 0.25 + fYaw, 0, 0, 0.10);
  // glove hand reaches out to the ball; throwing hand tucks in at the side
  poseArm(rig, -1, rig.shL.x, rig.shL.y, rig.shL.z, gx, gy, gz, -0.95, -0.28 + hiP * 0.55 - loP * 0.2, -0.12);
  if (tossArm) {
    poseArm(rig, 1, rig.shR.x, rig.shR.y, rig.shR.z, tossArm[0], tossArm[1], tossArm[2], 0.9, 0.15, -0.2);
  } else {
    poseArm(rig, 1, rig.shR.x, rig.shR.y, rig.shR.z, sh + 0.25, cHipY + 0.06 + 0.10 * foulK, 0.02, 0.9, -0.2, -0.6);
  }
  if (rig.glove) placeGlove(rig, gx, gy - 0.01, gz + 0.03, -0.25 + clamp(gx * 0.35, -0.25, 0.25), 0.25 - (gy - 0.85) * 0.45, -0.15 + gx * 0.4);
  rig.handLocalL = [gx, gy, gz]; rig.handLocalR = tossArm || [sh + 0.25, cHipY + 0.06, 0.02];
}

// ── FIELDER / RUNNER: idle, ready, ready_field, wait_catch, run, throw, dive ──
// 달리기(전력질주 포함) 자세 파라미터 — run 포즈와 슬라이딩 진입 블렌드가 같은 계산을 공유한다.
// (손·발·힙 목표를 모두 담은 평범한 객체로 돌려준다. 블렌드용으로 슬라이딩 시작 순간의 스냅샷을 떠 둔다)
function evalRunPose(ph, strideAmp, sprintK) {
  const sinP = Math.sin(ph);
  const bounce = 0.5 - 0.5 * Math.cos(2 * ph);
  // 63차: 다리가 최대한 벌어지는 순간(앞 착지·뒤 이탈) 엉덩이를 살짝 낮춰 — 앞으로 뻗은 발의 엉덩이→발 요구거리가
  //   최대신전(0.888m)을 넘지 않게 한다. 필요한 만큼만(보폭·전력질주에 따라 0~6cm) — 보통 걸음(walkup)은 거의 0.
  //   (기존엔 앞 착지 순간 0.90~0.91m 로 클램프에 걸려 무릎이 172° 고정 → 풀리며 1프레임 25° 점프)
  const split = sinP * sinP;
  const aZ = (0.18 + 0.16 * strideAmp) * (1 + 0.14 * sprintK);
  const hipSplit = lerp(0.92, 0.895, strideAmp) + (0.014 + 0.028 * strideAmp);
  // 63차: 앞으로 내딛는 발은 보폭의 80%만 앞에 착지(스프린트의 착지점은 몸 아래 가까이 — 뒤로 차는 발만 크게)
  //   → 앞 착지 순간 요구거리가 줄어 엉덩이 상하 바운스(최대 4.2cm)를 대부분 살린다. 뒤쪽 heel bump 와 짝.
  const dzS = aZ * 0.80 - 0.02 * strideAmp;
  const splitDip = softpos(hipSplit - 0.105 - Math.sqrt(Math.max(0, 0.735 - dzS * dzS)), 0.012);   // 0.857m 예산(클램프 0.888 에 3.5% 여유)
  const hipY = lerp(0.92, 0.895, strideAmp) + bounce * (0.014 + 0.028 * strideAmp) - split * splitDip;
  const hipZ = 0.02 * strideAmp;
  const lean = lerp(0.10, 0.34, strideAmp) + 0.13 * sprintK;
  const torsoYaw = -sinP * (0.10 + 0.14 * strideAmp);
  const hipsYaw = sinP * (0.06 + 0.10 * strideAmp);
  const roll = (0.012 + 0.016 * strideAmp) * Math.cos(ph + 0.4);
  // 63차: 뒤로 밀린 발이 최대신전 클램프(0.888m)에 걸려 무릎이 173° 로 고정됐다 풀리며 1프레임에 29°씩 꺾이던 것(저크 11만) —
  //   ① 후반 지지기(~toe-off)부터 뒤꿈치를 들어올리는 종 모양 heel bump 로 엉덩이→발 요구거리를 0.888 → 0.78m 안으로
  //   ② lift·back 의 max(0,·) 꺾임은 softpos(C2) 로 — 발 착지·이탈 순간의 각가속도 점프 제거
  const legTarget = (theta) => {
    const s = Math.sin(theta), c = Math.cos(theta);
    const lift = softpos(c, 0.22);
    const back = softpos(-s, 0.22);
    const psi = theta - 4.71238898038469;                       // 0 = toe-off(발이 가장 뒤) · π = touchdown(앞 착지)
    const heel = Math.exp(3.0 * (Math.cos(psi - 0.12) - 1));      // toe-off 전후에만 솟는 뒤꿈치 들기(멀어지면 0)
    const z = (0.18 + 0.16 * strideAmp) * s * (1 + 0.14 * sprintK) * (1 - 0.20 * smooth(0.08, 0.55, s));
    const y = 0.085 + lift * ((0.06 + 0.06 * strideAmp) + (0.08 + 0.16 * strideAmp) * back) + heel * (0.085 + 0.055 * strideAmp + 0.030 * sprintK);
    const pitch = lift * ((0.14 + 0.16 * strideAmp) + (0.18 + 0.32 * strideAmp) * back) + heel * (0.30 + 0.20 * strideAmp);
    return [y, z, pitch];
  };
  const Lg = legTarget(ph), Rg = legTarget(ph + Math.PI);
  const armSwing = 0.40 + 0.55 * strideAmp + 0.10 * sprintK;
  const armPose = (side, u) => {
    const phi = lerp(-armSwing, armSwing, u);
    const shx = side * 0.175, shy = hipY + 0.44, shz = hipZ + 0.14;
    const ex = side * 0.215, ey = shy - 0.30 * Math.cos(phi), ez = shz + 0.30 * Math.sin(phi);
    const fa = phi + (0.95 + 0.70 * strideAmp);
    const hx = ex - side * 0.02, hy = ey - 0.27 * Math.cos(fa), hz = ez + 0.27 * Math.sin(fa);
    return {
      hand: [hx, hy, hz],
      hint: [ex - (shx + hx) * 0.5, ey - (shy + hy) * 0.5, ez - (shz + hz) * 0.5]
    };
  };
  const fL = -sinP, fR = sinP;                   // left arm forward when the right leg leads
  const uL = (fL + 1) * 0.5, uR = (fR + 1) * 0.5;
  const AL = armPose(-1, uL), AR = armPose(1, uR);
  return {
    hipY: hipY, hipZ: hipZ, lean: lean, torsoYaw: torsoYaw, hipsYaw: hipsYaw, roll: roll,
    footL: [-0.095, Lg[0], Lg[1]], footR: [0.095, Rg[0], Rg[1]],
    footPitchL: Lg[2], footPitchR: Rg[2], footYawL: 0.08, footYawR: -0.08,
    hintL: [-0.22, 0.15, 1.0], hintR: [0.22, 0.15, 1.0],
    handL: AL.hand, handR: AR.hand, eHintL: AL.hint, eHintR: AR.hint,
    headYaw: 0, headPitch: -0.10, gloveRot: [-0.3, 0.0, 0.2]
  };
}
// ═══════════════════════════════════════════════════════════════════
// 32차: 상황별 송구 포즈 파라미터 (리서치 /workspace/tmp/baseball-throwing-research.md 3·4장)
//   · 하이 쓰리쿼터(기본 내야) = 기존 INF 테이블 그대로 · 오버핸드(외야) = 기존 외야 테이블 그대로 → 기존 동작 100% 보존
//   · 사이드암 · 숏암 · 러닝 · 점프 = 기존 포즈 위에 관절 파라미터만 덮어쓰기
//   · 언더핸드 토스 · 글러브 플립 = 전용 저자세 포즈(throwSpecialPose)
//   좌표: 오른손잡이 로컬(+z=목표 · +x=오른쪽 · y=위). kf(prog) — prog 1.00 = 릴리스 · 1.00~1.35 = 팔로스루.
// ═══════════════════════════════════════════════════════════════════
// 사이드암/로우 쓰리쿼터 — 어꺠 기준 상대 좌표: 팔을 옆으로 빼 어꺠~허리 높이에서 던지고 몸 앞을 낮게 가로지른다
const THROW_SIDE_RELR = [
  [0.00, [-0.055, -0.255, 0.205]], [0.16, [-0.010, -0.240, 0.225]], [0.23, [0.193, -0.204, 0.154]], [0.30, [0.300, -0.080, 0.020]],
  [0.46, [0.440, 0.010, -0.156]], [0.62, [0.460, 0.050, -0.060]], [0.78, [0.400, 0.080, 0.140]],
  [0.92, [0.320, 0.070, 0.330]], [1.00, [0.240, 0.000, 0.420]], [1.10, [0.040, -0.070, 0.440]],
  [1.22, [-0.180, -0.200, 0.330]], [1.35, [-0.040, -0.280, 0.200]]
];
const THROW_SIDE_EHINTR = [
  [0.00, [0.8, -0.2, 0.1]], [0.30, [0.95, 0.05, -0.2]], [0.46, [0.98, 0.10, -0.25]],
  [0.78, [0.85, 0.20, -0.10]], [1.00, [0.75, 0.20, 0.05]], [1.14, [0.60, -0.05, 0.30]], [1.35, [0.65, -0.15, 0.30]]
];
// 숏암 퀵 — 백스윙을 줄여 공을 오른쪽 갈비~귀 옆에 짧게(작은 원), 릴리스 지점은 정석과 같다
const THROW_SHORT_RELR = [
  [0.00, [-0.055, -0.255, 0.205]], [0.16, [-0.040, -0.250, 0.215]], [0.24, [-0.030, -0.240, 0.210]], [0.30, [0.216, -0.099, 0.139]],
  [0.36, [0.230, 0.094, -0.030]], [0.52, [0.210, 0.230, -0.110]], [0.68, [0.180, 0.340, -0.070]],
  [0.82, [0.140, 0.380, 0.120]], [0.92, [0.100, 0.330, 0.310]], [1.00, [0.060, 0.250, 0.420]],
  [1.10, [-0.060, 0.030, 0.420]], [1.22, [-0.170, -0.170, 0.300]], [1.35, [-0.020, -0.280, 0.200]]
];
const THROW_SHORT_EHINTR = [
  [0.00, [0.8, -0.2, 0.1]], [0.30, [0.85, 0.05, -0.2]], [0.52, [0.90, 0.30, -0.35]],
  [0.78, [0.82, 0.35, -0.20]], [1.00, [0.75, 0.28, 0.00]], [1.14, [0.68, 0.05, 0.30]], [1.35, [0.65, -0.15, 0.30]]
];

// 언더핸드 토스 · 글러브 플립 전용 포즈 — 절대 로컬 좌표(throw_seated 와 같은 표기). 반환 배열은 반드시 복사본.
function throwSpecialPose(id, sp) {
  let P;
  if (id === "flip") {
    // ── 글러브 플립 — 낮게 얼드린 자세에서 왼손(글러브)을 손목 뒤로 졌혔다가 앞→위로 채어 올려 글러브 끝에서 공을 떨어뜨린다 ──
    const torso = kfS(sp, [[0.00, 0.08], [0.22, 0.22], [0.45, 0.28], [0.62, 0.20], [0.78, -0.04], [0.92, -0.20], [1.06, -0.26], [1.35, -0.08]]);
    P = {
      hipY: kfS(sp, [[0.00, 0.82], [0.18, 0.72], [0.40, 0.68], [0.62, 0.68], [0.80, 0.72], [0.96, 0.78], [1.20, 0.80], [1.35, 0.84]]),
      hipZ: kfS(sp, [[0.00, 0.04], [0.30, 0.07], [0.60, 0.08], [0.82, 0.11], [1.00, 0.12], [1.35, 0.05]]),
      lean: kfS(sp, [[0.00, 0.52], [0.20, 0.64], [0.42, 0.70], [0.62, 0.66], [0.80, 0.54], [0.95, 0.46], [1.15, 0.52], [1.35, 0.34]]),
      roll: kfS(sp, [[0.00, 0.0], [0.30, 0.06], [0.62, 0.04], [0.86, -0.05], [1.10, -0.08], [1.35, 0.0]]),
      torsoYaw: torso, hipsYaw: torso * 0.5,
      footL: kfS(sp, [[0.00, [-0.13, 0.085, 0.06]], [0.18, [-0.14, 0.10, 0.12]], [0.36, [-0.15, 0.12, 0.22]], [0.52, [-0.15, 0.085, 0.30]], [0.90, [-0.15, 0.085, 0.32]], [1.12, [-0.14, 0.10, 0.24]], [1.35, [-0.13, 0.085, 0.10]]]),
      footR: kfS(sp, [[0.00, [0.13, 0.085, -0.08]], [0.20, [0.13, 0.085, -0.10]], [0.40, [0.14, 0.09, -0.08]], [0.60, [0.14, 0.11, -0.02]], [0.80, [0.14, 0.085, 0.08]], [1.00, [0.14, 0.085, 0.14]], [1.35, [0.13, 0.085, 0.0]]]),
      footPitchL: kfS(sp, [[0.00, 0.0], [0.30, 0.15], [0.52, 0.0], [1.35, 0.0]]),
      footPitchR: kfS(sp, [[0.00, 0.0], [0.40, 0.15], [0.60, 0.25], [0.80, 0.0], [1.00, 0.30], [1.35, 0.0]]),
      footYawL: 0.12, footYawR: -0.12,
      hintL: [-0.45, 0.10, 1.0], hintR: [0.45, 0.10, 1.0],
      // 왼손(글러브)이 공을 채어 올린다 — 글러브 속에 공이 낀 채
      handL: kfG(sp, [[0.00, [-0.06, 0.52, 0.42]], [0.18, [-0.10, 0.46, 0.30]], [0.27, [-0.158, 0.392, 0.077]], [0.36, [-0.22, 0.40, -0.16]], [0.54, [-0.20, 0.40, -0.20]],
        [0.68, [-0.10, 0.48, 0.10]], [0.80, [0.00, 0.64, 0.42]], [0.92, [0.04, 0.78, 0.48]], [1.00, [0.02, 0.86, 0.46]], [1.10, [-0.06, 0.80, 0.34]], [1.35, [-0.18, 0.80, 0.18]]]),
      handR: kfS(sp, [[0.00, [0.26, 0.58, 0.16]], [0.40, [0.30, 0.48, 0.06]], [0.80, [0.28, 0.50, 0.02]], [1.35, [0.26, 0.72, 0.10]]]),
      eHintL: kfS(sp, [[0.00, [-0.8, -0.3, -0.1]], [0.36, [-0.9, 0.1, 0.1]], [0.80, [-0.7, 0.25, -0.1]], [1.35, [-0.7, -0.2, 0.0]]]),
      eHintR: kfS(sp, [[0.00, [0.8, -0.2, 0.1]], [0.40, [0.85, 0.1, 0.1]], [1.35, [0.8, -0.2, 0.2]]]),
      gloveRot: kfS(sp, [[0.00, [-0.50, 0.20, 0.10]], [0.36, [-0.90, 0.30, 0.00]], [0.80, [-0.20, 0.10, 0.10]], [1.35, [-0.35, 0.15, 0.10]]]),
      headYaw: kfS(sp, [[0.00, 0.05], [0.36, 0.14], [0.70, 0.02], [0.92, -0.10], [1.35, -0.05]]),
      headPitch: kfS(sp, [[0.00, 0.32], [0.36, 0.38], [0.62, 0.14], [0.84, -0.02], [1.00, -0.05], [1.35, -0.04]])
    };
  } else {
    // ── 언더핸드 토스 — 글러브에서 잡은 자리에서 바로 빼(오른 엉덩이 뒤 낮게) 어꺠 힌지 → 아래→앞→위(로우→하이)로 릴리스, 글러브는 왼쪽 뒤로 빼 공을 보여 준다 ──
    const torsoT = kfS(sp, [[0.00, 0.06], [0.20, 0.20], [0.42, 0.34], [0.58, 0.30], [0.72, 0.08], [0.86, -0.16], [1.00, -0.26], [1.12, -0.30], [1.35, -0.10]]);
    P = {
      hipY: kfS(sp, [[0.00, 0.86], [0.16, 0.80], [0.36, 0.76], [0.58, 0.76], [0.78, 0.81], [0.92, 0.85], [1.10, 0.84], [1.35, 0.88]]),
      hipZ: kfS(sp, [[0.00, 0.03], [0.30, 0.05], [0.60, 0.07], [0.80, 0.10], [1.00, 0.12], [1.35, 0.04]]),
      lean: kfS(sp, [[0.00, 0.46], [0.18, 0.56], [0.42, 0.60], [0.58, 0.56], [0.76, 0.42], [0.90, 0.36], [1.10, 0.42], [1.35, 0.30]]),
      roll: kfS(sp, [[0.00, 0.0], [0.30, 0.05], [0.62, 0.04], [0.86, -0.04], [1.10, -0.08], [1.35, 0.0]]),
      torsoYaw: torsoT,
      hipsYaw: kfS(sp, [[0.00, 0.02], [0.30, 0.12], [0.52, 0.20], [0.70, 0.06], [0.86, -0.12], [1.00, -0.20], [1.35, -0.08]]),
      footL: kfS(sp, [[0.00, [-0.125, 0.085, 0.04]], [0.16, [-0.13, 0.11, 0.10]], [0.30, [-0.14, 0.13, 0.20]], [0.44, [-0.15, 0.085, 0.28]], [0.90, [-0.15, 0.085, 0.30]], [1.10, [-0.14, 0.11, 0.24]], [1.35, [-0.125, 0.085, 0.08]]]),
      footR: kfS(sp, [[0.00, [0.125, 0.085, -0.06]], [0.16, [0.125, 0.085, -0.08]], [0.36, [0.13, 0.09, -0.06]], [0.56, [0.13, 0.12, 0.00]], [0.74, [0.13, 0.09, 0.10]], [0.90, [0.13, 0.085, 0.16]], [1.10, [0.13, 0.085, 0.14]], [1.35, [0.125, 0.085, 0.02]]]),
      footPitchL: kfS(sp, [[0.00, 0.0], [0.30, 0.20], [0.44, 0.0], [1.35, 0.0]]),
      footPitchR: kfS(sp, [[0.00, 0.0], [0.36, 0.15], [0.56, 0.30], [0.74, 0.0], [0.90, 0.35], [1.10, 0.15], [1.35, 0.0]]),
      footYawL: 0.12, footYawR: -0.12,
      hintL: [-0.45, 0.10, 1.0], hintR: [0.45, 0.10, 1.0],
      // 오른손: 글러브 앞 → 오른 엉덩이 뒤로 낮게 → 아래→앞→위로 직선 통과(로우→하이)
      handR: kfG(sp, [[0.00, [-0.02, 0.62, 0.42]], [0.14, [0.06, 0.56, 0.46]], [0.28, [0.26, 0.50, -0.10]], [0.46, [0.26, 0.48, -0.16]],
        [0.62, [0.24, 0.42, 0.08]], [0.76, [0.18, 0.50, 0.36]], [0.86, [0.12, 0.66, 0.52]], [1.00, [0.08, 0.78, 0.56]], [1.10, [0.06, 0.84, 0.48]], [1.35, [0.10, 0.84, 0.30]]]),
      // 왼손(글러브): 공을 꺼내는 동안 왼쪽/등 뒤로 빼 받는 사람 시야를 연다
      handL: kfS(sp, [[0.00, [-0.10, 0.62, 0.40]], [0.14, [-0.14, 0.58, 0.42]], [0.23, [-0.224, 0.583, 0.287]], [0.32, [-0.294, 0.617, 0.162]], [0.41, [-0.346, 0.679, 0.051]], [0.50, [-0.38, 0.76, -0.04]],
        [0.70, [-0.32, 0.72, 0.06]], [0.90, [-0.26, 0.70, 0.16]], [1.35, [-0.22, 0.78, 0.14]]]),
      eHintL: kfS(sp, [[0.00, [-0.8, -0.2, -0.1]], [0.30, [-0.9, 0.0, 0.1]], [1.35, [-0.8, -0.2, -0.1]]]),
      eHintR: kfS(sp, [[0.00, [0.8, -0.2, 0.1]], [0.28, [0.9, 0.1, 0.1]], [0.46, [0.9, 0.15, 0.15]], [0.76, [0.75, 0.2, -0.2]], [0.90, [0.7, 0.15, -0.3]], [1.35, [0.65, -0.1, 0.2]]]),
      gloveRot: kfS(sp, [[0.00, [-0.40, 0.15, 0.10]], [0.30, [-0.90, 0.25, 0.05]], [0.70, [-0.70, 0.20, 0.10]], [1.35, [-0.35, 0.15, 0.10]]]),
      headYaw: kfS(sp, [[0.00, 0.05], [0.30, 0.15], [0.60, 0.05], [0.84, -0.10], [1.00, -0.14], [1.35, -0.06]]),
      headPitch: kfS(sp, [[0.00, 0.30], [0.28, 0.34], [0.50, 0.14], [0.72, -0.02], [1.00, -0.05], [1.35, -0.03]])
    };
  }
  // kf 는 키프레임 경계에서 원본 배열 참조를 돌려줄 수 있다 — 이 투자 포즈는 자리에서 변이되므로 반드시 복사
  const arr = ["footL", "footR", "hintL", "hintR", "handL", "handR", "eHintL", "eHintR", "gloveRot"];
  for (let i = 0; i < arr.length; i++) P[arr[i]] = P[arr[i]].slice();
  return P;
}


// ═══════════════════════════════════════════════════════════════════
// 62차: dive 포즈 kfS 키 테이블 (0.03 dp 격자 — 구간별 smoothstep kf 는 키마다 기울기 0 으로 멈칫했고, 손·발 목표가
//   IK 최대신전(어깨→손 0.5676m · 엉덩이→발 0.888m) 밖이라 팔꿈치·무릎이 174° 로 고정됐다 풀리며 튀었다).
//   · 모든 손·발 목표는 도달거리 안(어깨→손 ≤0.53m · 엉덩이→발 ≤0.84m) → ik2 클램프에 닿지 않는다.
//   · 무릎 힌트는 축을 관통하지 않고 바깥(-x)으로 돌아 올라간다(0.74→0.95 좌무릎 스윙스루).
//   · 1.35(dive-catch 후 wait_catch 와 같은 자세) · 1.55(태그업 송구 = throw arm 0 gather) 키 값은 기존과 비트 동일 —
//     자세 인계 지점(dive→wait_catch · dive→throw)의 좌표는 바뀌지 않는다.
//     (0.00~1.22 손·발·무릎 힌트는 도달거리 안으로 다시 썼다: 예전 0.56 스키드 발 뒤 z=-0.72(1.5m 리치 필요) → -0.55,
//      손뻗기 0.78m → 0.53m. dive-stop 이 throw_seated sp 0 으로 넘어가는 0.74 경계는 0.10초 cross-fade 가 잇는다.)
// ═══════════════════════════════════════════════════════════════════
const DIVE_HIPY = [
  [0.000, 0.740], [0.030, 0.670], [0.060, 0.594], [0.090, 0.531], [0.120, 0.500], [0.150, 0.493], [0.180, 0.489], [0.210, 0.486],
  [0.240, 0.484], [0.270, 0.482], [0.300, 0.480], [0.330, 0.476], [0.360, 0.470], [0.390, 0.453], [0.420, 0.421], [0.450, 0.382],
  [0.480, 0.343], [0.510, 0.309], [0.540, 0.272], [0.570, 0.235], [0.600, 0.208], [0.630, 0.199], [0.660, 0.195], [0.690, 0.192],
  [0.720, 0.190], [0.750, 0.193], [0.780, 0.225], [0.810, 0.262], [0.840, 0.301], [0.870, 0.339], [0.900, 0.369], [0.930, 0.394],
  [0.960, 0.418], [0.990, 0.442], [1.020, 0.467], [1.050, 0.491], [1.080, 0.518], [1.110, 0.553], [1.140, 0.606], [1.170, 0.666],
  [1.200, 0.720], [1.230, 0.765], [1.260, 0.806], [1.290, 0.842], [1.320, 0.881], [1.350, 0.900], [1.380, 0.900], [1.410, 0.900],
  [1.440, 0.900], [1.470, 0.900], [1.500, 0.900], [1.530, 0.900], [1.550, 0.900]
];
const DIVE_HIPZ = [
  [0.000, 0.040], [0.030, 0.055], [0.060, 0.070], [0.090, 0.085], [0.120, 0.100], [0.150, 0.116], [0.180, 0.132], [0.210, 0.149],
  [0.240, 0.166], [0.270, 0.182], [0.300, 0.197], [0.330, 0.210], [0.360, 0.220], [0.390, 0.228], [0.420, 0.236], [0.450, 0.242],
  [0.480, 0.247], [0.510, 0.251], [0.540, 0.255], [0.570, 0.258], [0.600, 0.260], [0.630, 0.260], [0.660, 0.259], [0.690, 0.256],
  [0.720, 0.253], [0.750, 0.246], [0.780, 0.213], [0.810, 0.164], [0.840, 0.118], [0.870, 0.095], [0.900, 0.079], [0.930, 0.067],
  [0.960, 0.057], [0.990, 0.051], [1.020, 0.049], [1.050, 0.047], [1.080, 0.046], [1.110, 0.045], [1.140, 0.044], [1.170, 0.043],
  [1.200, 0.041], [1.230, 0.039], [1.260, 0.034], [1.290, 0.028], [1.320, 0.022], [1.350, 0.020], [1.380, 0.020], [1.410, 0.020],
  [1.440, 0.020], [1.470, 0.020], [1.500, 0.020], [1.530, 0.020], [1.550, 0.020]
];
const DIVE_LEAN = [
  [0.000, 0.450], [0.030, 0.546], [0.060, 0.644], [0.090, 0.738], [0.120, 0.820], [0.150, 0.893], [0.180, 0.964], [0.210, 1.032],
  [0.240, 1.096], [0.270, 1.155], [0.300, 1.209], [0.330, 1.258], [0.360, 1.300], [0.390, 1.339], [0.420, 1.376], [0.450, 1.408],
  [0.480, 1.431], [0.510, 1.443], [0.540, 1.450], [0.570, 1.456], [0.600, 1.459], [0.630, 1.459], [0.660, 1.450], [0.690, 1.430],
  [0.720, 1.402], [0.750, 1.362], [0.780, 1.248], [0.810, 1.083], [0.840, 0.921], [0.870, 0.808], [0.900, 0.717], [0.930, 0.635],
  [0.960, 0.565], [0.990, 0.513], [1.020, 0.479], [1.050, 0.456], [1.080, 0.436], [1.110, 0.411], [1.140, 0.384], [1.170, 0.356],
  [1.200, 0.324], [1.230, 0.286], [1.260, 0.226], [1.290, 0.159], [1.320, 0.103], [1.350, 0.080], [1.380, 0.081], [1.410, 0.083],
  [1.440, 0.086], [1.470, 0.090], [1.500, 0.094], [1.530, 0.098], [1.550, 0.100]
];
const DIVE_ROLL = [
  [0.000, 0.000], [0.030, -0.015], [0.060, -0.031], [0.090, -0.046], [0.120, -0.060], [0.150, -0.073], [0.180, -0.086], [0.210, -0.100],
  [0.240, -0.112], [0.270, -0.124], [0.300, -0.134], [0.330, -0.143], [0.360, -0.150], [0.390, -0.156], [0.420, -0.162], [0.450, -0.167],
  [0.480, -0.169], [0.510, -0.170], [0.540, -0.170], [0.570, -0.170], [0.600, -0.170], [0.630, -0.170], [0.660, -0.163], [0.690, -0.152],
  [0.720, -0.139], [0.750, -0.126], [0.780, -0.111], [0.810, -0.095], [0.840, -0.079], [0.870, -0.064], [0.900, -0.051], [0.930, -0.038],
  [0.960, -0.027], [0.990, -0.021], [1.020, -0.021], [1.050, -0.025], [1.080, -0.029], [1.110, -0.030], [1.140, -0.026], [1.170, -0.019],
  [1.200, -0.013], [1.230, -0.009], [1.260, -0.006], [1.290, -0.003], [1.320, -0.001], [1.350, 0.000], [1.380, 0.000], [1.410, 0.000],
  [1.440, 0.000], [1.470, 0.000], [1.500, 0.000], [1.530, 0.000], [1.550, 0.000]
];
const DIVE_TORSO_YAW = [
  [0.000, 0.000], [0.030, -0.010], [0.060, -0.021], [0.090, -0.031], [0.120, -0.040], [0.150, -0.048], [0.180, -0.056], [0.210, -0.064],
  [0.240, -0.071], [0.270, -0.078], [0.300, -0.085], [0.330, -0.092], [0.360, -0.100], [0.390, -0.110], [0.420, -0.121], [0.450, -0.131],
  [0.480, -0.138], [0.510, -0.140], [0.540, -0.140], [0.570, -0.140], [0.600, -0.140], [0.630, -0.140], [0.660, -0.139], [0.690, -0.136],
  [0.720, -0.133], [0.750, -0.128], [0.780, -0.115], [0.810, -0.096], [0.840, -0.074], [0.870, -0.055], [0.900, -0.040], [0.930, -0.023],
  [0.960, -0.009], [0.990, -0.001], [1.020, 0.000], [1.050, 0.000], [1.080, 0.000], [1.110, 0.000], [1.140, 0.000], [1.170, 0.000],
  [1.200, 0.000], [1.230, 0.000], [1.260, 0.000], [1.290, 0.000], [1.320, 0.000], [1.350, 0.000], [1.380, 0.001], [1.410, 0.003],
  [1.440, 0.006], [1.470, 0.010], [1.500, 0.014], [1.530, 0.018], [1.550, 0.020]
];
const DIVE_HEAD_PITCH = [
  [0.000, -0.350], [0.030, -0.389], [0.060, -0.428], [0.090, -0.465], [0.120, -0.500], [0.150, -0.534], [0.180, -0.571], [0.210, -0.607],
  [0.240, -0.642], [0.270, -0.673], [0.300, -0.698], [0.330, -0.714], [0.360, -0.720], [0.390, -0.713], [0.420, -0.694], [0.450, -0.666],
  [0.480, -0.633], [0.510, -0.598], [0.540, -0.564], [0.570, -0.533], [0.600, -0.510], [0.630, -0.497], [0.660, -0.489], [0.690, -0.484],
  [0.720, -0.477], [0.750, -0.465], [0.780, -0.435], [0.810, -0.393], [0.840, -0.348], [0.870, -0.310], [0.900, -0.284], [0.930, -0.261],
  [0.960, -0.242], [0.990, -0.225], [1.020, -0.209], [1.050, -0.194], [1.080, -0.183], [1.110, -0.180], [1.140, -0.180], [1.170, -0.180],
  [1.200, -0.180], [1.230, -0.186], [1.260, -0.264], [1.290, -0.386], [1.320, -0.500], [1.350, -0.550], [1.380, -0.530], [1.410, -0.475],
  [1.440, -0.396], [1.470, -0.303], [1.500, -0.205], [1.530, -0.113], [1.550, -0.060]
];
const DIVE_HEAD_YAW = [
  [0.000, 0.000], [0.030, -0.007], [0.060, -0.015], [0.090, -0.024], [0.120, -0.033], [0.150, -0.041], [0.180, -0.050], [0.210, -0.058],
  [0.240, -0.065], [0.270, -0.071], [0.300, -0.076], [0.330, -0.079], [0.360, -0.080], [0.390, -0.080], [0.420, -0.079], [0.450, -0.079],
  [0.480, -0.077], [0.510, -0.076], [0.540, -0.074], [0.570, -0.073], [0.600, -0.071], [0.630, -0.069], [0.660, -0.066], [0.690, -0.064],
  [0.720, -0.062], [0.750, -0.059], [0.780, -0.056], [0.810, -0.052], [0.840, -0.047], [0.870, -0.042], [0.900, -0.034], [0.930, -0.021],
  [0.960, -0.009], [0.990, -0.001], [1.020, 0.000], [1.050, 0.000], [1.080, 0.000], [1.110, 0.000], [1.140, 0.000], [1.170, 0.000],
  [1.200, 0.000], [1.230, 0.000], [1.260, 0.000], [1.290, 0.000], [1.320, 0.000], [1.350, 0.000], [1.380, -0.001], [1.410, -0.002],
  [1.440, -0.005], [1.470, -0.008], [1.500, -0.011], [1.530, -0.013], [1.550, -0.015]
];
const DIVE_GLOVE_ROT = [
  [0.000, [-0.950, 0.120, 0.000]], [0.030, [-0.950, 0.120, 0.000]], [0.060, [-0.950, 0.120, 0.000]], [0.090, [-0.950, 0.120, 0.000]], [0.120, [-0.950, 0.120, 0.000]],
  [0.150, [-0.950, 0.120, 0.000]], [0.180, [-0.950, 0.120, 0.000]], [0.210, [-0.950, 0.120, 0.000]], [0.240, [-0.950, 0.120, 0.000]], [0.270, [-0.950, 0.120, 0.000]],
  [0.300, [-0.950, 0.120, 0.000]], [0.330, [-0.950, 0.120, 0.000]], [0.360, [-0.950, 0.120, 0.000]], [0.390, [-0.950, 0.120, 0.000]], [0.420, [-0.950, 0.120, 0.000]],
  [0.450, [-0.950, 0.120, 0.000]], [0.480, [-0.950, 0.120, 0.000]], [0.510, [-0.950, 0.120, 0.000]], [0.540, [-0.950, 0.120, 0.000]], [0.570, [-0.950, 0.120, 0.000]],
  [0.600, [-0.950, 0.120, 0.000]], [0.630, [-0.950, 0.120, 0.000]], [0.660, [-0.950, 0.120, 0.000]], [0.690, [-0.950, 0.120, 0.000]], [0.720, [-0.950, 0.120, 0.000]],
  [0.750, [-0.950, 0.120, 0.000]], [0.780, [-0.950, 0.120, 0.000]], [0.810, [-0.950, 0.120, 0.000]], [0.840, [-0.950, 0.120, 0.000]], [0.870, [-0.950, 0.120, 0.000]],
  [0.900, [-0.950, 0.120, 0.000]], [0.930, [-0.950, 0.120, 0.000]], [0.960, [-0.950, 0.120, 0.000]], [0.990, [-0.950, 0.120, 0.000]], [1.020, [-0.943, 0.119, 0.001]],
  [1.050, [-0.911, 0.117, 0.004]], [1.080, [-0.858, 0.112, 0.010]], [1.110, [-0.790, 0.106, 0.017]], [1.140, [-0.711, 0.099, 0.025]], [1.170, [-0.629, 0.091, 0.035]],
  [1.200, [-0.549, 0.084, 0.044]], [1.230, [-0.474, 0.078, 0.053]], [1.260, [-0.376, 0.069, 0.067]], [1.290, [-0.270, 0.060, 0.082]], [1.320, [-0.185, 0.053, 0.095]],
  [1.350, [-0.150, 0.050, 0.100]], [1.380, [-0.158, 0.054, 0.100]], [1.410, [-0.181, 0.065, 0.100]], [1.440, [-0.213, 0.081, 0.100]], [1.470, [-0.251, 0.100, 0.100]],
  [1.500, [-0.291, 0.120, 0.100]], [1.530, [-0.328, 0.139, 0.100]], [1.550, [-0.350, 0.150, 0.100]]
];
const DIVE_FOOT_PITCH_L = [
  [0.000, 0.000], [0.030, 0.086], [0.060, 0.171], [0.090, 0.258], [0.120, 0.350], [0.150, 0.461], [0.180, 0.594], [0.210, 0.738],
  [0.240, 0.881], [0.270, 1.012], [0.300, 1.120], [0.330, 1.193], [0.360, 1.220], [0.390, 1.220], [0.420, 1.220], [0.450, 1.220],
  [0.480, 1.220], [0.510, 1.221], [0.540, 1.236], [0.570, 1.260], [0.600, 1.307], [0.630, 1.347], [0.660, 1.343], [0.690, 1.313],
  [0.720, 1.254], [0.750, 1.131], [0.780, 0.920], [0.810, 0.651], [0.840, 0.287], [0.870, 0.034], [0.900, 0.000], [0.930, 0.000],
  [0.960, 0.000], [0.990, 0.000], [1.020, 0.000], [1.050, 0.000], [1.080, 0.000], [1.110, 0.000], [1.140, 0.000], [1.170, 0.000],
  [1.200, 0.000], [1.230, 0.000], [1.260, 0.000], [1.290, 0.000], [1.320, 0.000], [1.350, 0.000], [1.380, 0.000], [1.410, 0.000],
  [1.440, 0.000], [1.470, 0.000], [1.500, 0.000], [1.530, 0.000], [1.550, 0.000]
];
const DIVE_FOOT_PITCH_R = [
  [0.000, 0.350], [0.030, 0.517], [0.060, 0.695], [0.090, 0.851], [0.120, 0.950], [0.150, 1.005], [0.180, 1.051], [0.210, 1.089],
  [0.240, 1.122], [0.270, 1.150], [0.300, 1.175], [0.330, 1.198], [0.360, 1.220], [0.390, 1.243], [0.420, 1.266], [0.450, 1.285],
  [0.480, 1.297], [0.510, 1.300], [0.540, 1.300], [0.570, 1.303], [0.600, 1.340], [0.630, 1.377], [0.660, 1.370], [0.690, 1.333],
  [0.720, 1.289], [0.750, 1.249], [0.780, 1.216], [0.810, 1.186], [0.840, 1.163], [0.870, 1.151], [0.900, 1.150], [0.930, 1.150],
  [0.960, 1.150], [0.990, 1.150], [1.020, 1.141], [1.050, 1.102], [1.080, 1.043], [1.110, 0.975], [1.140, 0.867], [1.170, 0.730],
  [1.200, 0.587], [1.230, 0.458], [1.260, 0.310], [1.290, 0.162], [1.320, 0.046], [1.350, 0.000], [1.380, 0.000], [1.410, 0.000],
  [1.440, 0.000], [1.470, 0.000], [1.500, 0.000], [1.530, 0.000], [1.550, 0.000]
];
const DIVE_FOOT_YAW_L = [
  [0.000, 0.100], [0.030, 0.100], [0.060, 0.100], [0.090, 0.100], [0.120, 0.100], [0.150, 0.100], [0.180, 0.100], [0.210, 0.100],
  [0.240, 0.100], [0.270, 0.100], [0.300, 0.100], [0.330, 0.100], [0.360, 0.100], [0.390, 0.100], [0.420, 0.100], [0.450, 0.100],
  [0.480, 0.100], [0.510, 0.100], [0.540, 0.100], [0.570, 0.100], [0.600, 0.100], [0.630, 0.100], [0.660, 0.100], [0.690, 0.100],
  [0.720, 0.100], [0.750, 0.100], [0.780, 0.100], [0.810, 0.100], [0.840, 0.100], [0.870, 0.100], [0.900, 0.100], [0.930, 0.100],
  [0.960, 0.100], [0.990, 0.100], [1.020, 0.100], [1.050, 0.100], [1.080, 0.100], [1.110, 0.100], [1.140, 0.100], [1.170, 0.100],
  [1.200, 0.100], [1.230, 0.100], [1.260, 0.100], [1.290, 0.100], [1.320, 0.100], [1.350, 0.100], [1.380, 0.101], [1.410, 0.103],
  [1.440, 0.106], [1.470, 0.110], [1.500, 0.114], [1.530, 0.118], [1.550, 0.120]
];
const DIVE_FOOT_YAW_R = [
  [0.000, -0.050], [0.030, -0.050], [0.060, -0.050], [0.090, -0.050], [0.120, -0.050], [0.150, -0.050], [0.180, -0.050], [0.210, -0.050],
  [0.240, -0.050], [0.270, -0.050], [0.300, -0.050], [0.330, -0.050], [0.360, -0.050], [0.390, -0.050], [0.420, -0.050], [0.450, -0.050],
  [0.480, -0.050], [0.510, -0.050], [0.540, -0.050], [0.570, -0.050], [0.600, -0.050], [0.630, -0.050], [0.660, -0.050], [0.690, -0.050],
  [0.720, -0.050], [0.750, -0.050], [0.780, -0.050], [0.810, -0.050], [0.840, -0.050], [0.870, -0.050], [0.900, -0.050], [0.930, -0.050],
  [0.960, -0.050], [0.990, -0.050], [1.020, -0.050], [1.050, -0.050], [1.080, -0.050], [1.110, -0.050], [1.140, -0.050], [1.170, -0.050],
  [1.200, -0.050], [1.230, -0.050], [1.260, -0.050], [1.290, -0.050], [1.320, -0.050], [1.350, -0.050], [1.380, -0.053], [1.410, -0.061],
  [1.440, -0.072], [1.470, -0.085], [1.500, -0.099], [1.530, -0.112], [1.550, -0.120]
];
const DIVE_FOOT_L = [
  [0.000, [-0.150, 0.085, 0.120]], [0.030, [-0.147, 0.100, 0.156]], [0.060, [-0.145, 0.114, 0.195]], [0.090, [-0.142, 0.130, 0.227]], [0.120, [-0.140, 0.150, 0.240]],
  [0.150, [-0.138, 0.182, 0.210]], [0.180, [-0.137, 0.230, 0.130]], [0.210, [-0.135, 0.287, 0.016]], [0.240, [-0.133, 0.347, -0.115]], [0.270, [-0.132, 0.405, -0.249]],
  [0.300, [-0.131, 0.454, -0.368]], [0.330, [-0.130, 0.487, -0.457]], [0.360, [-0.130, 0.500, -0.500]], [0.390, [-0.131, 0.463, -0.513]], [0.420, [-0.134, 0.378, -0.522]],
  [0.450, [-0.137, 0.280, -0.530]], [0.480, [-0.139, 0.207, -0.536]], [0.510, [-0.140, 0.191, -0.542]], [0.540, [-0.140, 0.205, -0.548]], [0.570, [-0.140, 0.235, -0.546]],
  [0.600, [-0.140, 0.328, -0.505]], [0.630, [-0.140, 0.412, -0.464]], [0.660, [-0.140, 0.405, -0.466]], [0.690, [-0.140, 0.344, -0.490]], [0.720, [-0.140, 0.228, -0.545]],
  [0.750, [-0.142, 0.161, -0.575]], [0.780, [-0.169, 0.167, -0.519]], [0.810, [-0.200, 0.169, -0.445]], [0.840, [-0.233, 0.152, -0.351]], [0.870, [-0.257, 0.135, -0.241]],
  [0.900, [-0.275, 0.120, -0.110]], [0.930, [-0.270, 0.104, 0.026]], [0.960, [-0.200, 0.090, 0.160]], [0.990, [-0.155, 0.085, 0.268]], [1.020, [-0.150, 0.085, 0.279]],
  [1.050, [-0.150, 0.085, 0.274]], [1.080, [-0.150, 0.085, 0.266]], [1.110, [-0.150, 0.085, 0.256]], [1.140, [-0.152, 0.085, 0.240]], [1.170, [-0.155, 0.085, 0.217]],
  [1.200, [-0.158, 0.085, 0.194]], [1.230, [-0.161, 0.085, 0.173]], [1.260, [-0.164, 0.085, 0.153]], [1.290, [-0.167, 0.085, 0.133]], [1.320, [-0.169, 0.085, 0.115]],
  [1.350, [-0.170, 0.085, 0.100]], [1.380, [-0.168, 0.085, 0.088]], [1.410, [-0.163, 0.085, 0.079]], [1.440, [-0.156, 0.085, 0.070]], [1.470, [-0.147, 0.085, 0.062]],
  [1.500, [-0.138, 0.085, 0.054]], [1.530, [-0.130, 0.085, 0.046]], [1.550, [-0.125, 0.085, 0.040]]
];
const DIVE_FOOT_R = [
  [0.000, [0.160, 0.085, -0.080]], [0.030, [0.160, 0.088, -0.171]], [0.060, [0.160, 0.091, -0.270]], [0.090, [0.160, 0.095, -0.354]], [0.120, [0.160, 0.100, -0.400]],
  [0.150, [0.159, 0.120, -0.417]], [0.180, [0.157, 0.163, -0.430]], [0.210, [0.154, 0.221, -0.440]], [0.240, [0.150, 0.286, -0.448]], [0.270, [0.146, 0.350, -0.455]],
  [0.300, [0.143, 0.406, -0.462]], [0.330, [0.141, 0.445, -0.470]], [0.360, [0.140, 0.460, -0.480]], [0.390, [0.142, 0.422, -0.493]], [0.420, [0.148, 0.334, -0.508]],
  [0.450, [0.154, 0.233, -0.522]], [0.480, [0.159, 0.158, -0.534]], [0.510, [0.160, 0.141, -0.542]], [0.540, [0.160, 0.150, -0.548]], [0.570, [0.160, 0.171, -0.547]],
  [0.600, [0.160, 0.245, -0.515]], [0.630, [0.160, 0.314, -0.483]], [0.660, [0.160, 0.311, -0.484]], [0.690, [0.160, 0.275, -0.503]], [0.720, [0.160, 0.191, -0.535]],
  [0.750, [0.160, 0.132, -0.567]], [0.780, [0.160, 0.124, -0.584]], [0.810, [0.160, 0.119, -0.598]], [0.840, [0.160, 0.116, -0.609]], [0.870, [0.160, 0.115, -0.618]],
  [0.900, [0.160, 0.115, -0.625]], [0.930, [0.160, 0.115, -0.632]], [0.960, [0.160, 0.115, -0.637]], [0.990, [0.160, 0.115, -0.640]], [1.020, [0.160, 0.115, -0.632]],
  [1.050, [0.160, 0.115, -0.599]], [1.080, [0.160, 0.115, -0.551]], [1.110, [0.160, 0.115, -0.504]], [1.140, [0.160, 0.112, -0.449]], [1.170, [0.160, 0.108, -0.386]],
  [1.200, [0.160, 0.103, -0.321]], [1.230, [0.160, 0.099, -0.259]], [1.260, [0.162, 0.094, -0.183]], [1.290, [0.166, 0.090, -0.105]], [1.320, [0.169, 0.086, -0.044]],
  [1.350, [0.170, 0.085, -0.020]], [1.380, [0.168, 0.085, -0.022]], [1.410, [0.163, 0.085, -0.026]], [1.440, [0.156, 0.085, -0.033]], [1.470, [0.147, 0.085, -0.040]],
  [1.500, [0.138, 0.085, -0.048]], [1.530, [0.130, 0.085, -0.056]], [1.550, [0.125, 0.085, -0.060]]
];
const DIVE_HINT_L = [
  [0.000, [-0.150, 0.450, 0.850]], [0.030, [-0.157, 0.439, 0.838]], [0.060, [-0.165, 0.430, 0.827]], [0.090, [-0.172, 0.418, 0.815]], [0.120, [-0.180, 0.400, 0.800]],
  [0.150, [-0.191, 0.328, 0.782]], [0.180, [-0.204, 0.190, 0.760]], [0.210, [-0.215, 0.032, 0.734]], [0.240, [-0.220, -0.100, 0.700]], [0.270, [-0.220, -0.202, 0.642]],
  [0.300, [-0.220, -0.297, 0.559]], [0.330, [-0.220, -0.382, 0.471]], [0.360, [-0.220, -0.450, 0.400]], [0.390, [-0.222, -0.506, 0.347]], [0.420, [-0.228, -0.557, 0.299]],
  [0.450, [-0.234, -0.601, 0.256]], [0.480, [-0.239, -0.634, 0.220]], [0.510, [-0.240, -0.656, 0.191]], [0.540, [-0.240, -0.674, 0.163]], [0.570, [-0.240, -0.689, 0.139]],
  [0.600, [-0.240, -0.698, 0.123]], [0.630, [-0.240, -0.700, 0.120]], [0.660, [-0.242, -0.698, 0.125]], [0.690, [-0.246, -0.693, 0.133]], [0.720, [-0.254, -0.686, 0.139]],
  [0.750, [-0.274, -0.676, 0.140]], [0.780, [-0.400, -0.649, 0.140]], [0.810, [-0.553, -0.595, 0.142]], [0.840, [-0.742, -0.442, 0.169]], [0.870, [-0.788, -0.203, 0.238]],
  [0.900, [-0.658, 0.198, 0.476]], [0.930, [-0.382, 0.466, 0.693]], [0.960, [-0.180, 0.550, 0.787]], [0.990, [-0.143, 0.550, 0.799]], [1.020, [-0.140, 0.547, 0.790]],
  [1.050, [-0.140, 0.534, 0.750]], [1.080, [-0.140, 0.515, 0.710]], [1.110, [-0.142, 0.491, 0.703]], [1.140, [-0.171, 0.449, 0.742]], [1.170, [-0.219, 0.393, 0.807]],
  [1.200, [-0.271, 0.335, 0.871]], [1.230, [-0.313, 0.283, 0.911]], [1.260, [-0.358, 0.224, 0.943]], [1.290, [-0.402, 0.165, 0.972]], [1.320, [-0.436, 0.118, 0.992]],
  [1.350, [-0.450, 0.100, 1.000]], [1.380, [-0.440, 0.100, 1.000]], [1.410, [-0.412, 0.100, 1.000]], [1.440, [-0.371, 0.100, 1.000]], [1.470, [-0.324, 0.100, 1.000]],
  [1.500, [-0.274, 0.100, 1.000]], [1.530, [-0.227, 0.100, 1.000]], [1.550, [-0.200, 0.100, 1.000]]
];
const DIVE_HINT_R = [
  [0.000, [0.150, 0.350, 0.750]], [0.030, [0.180, 0.290, 0.750]], [0.060, [0.212, 0.232, 0.750]], [0.090, [0.239, 0.171, 0.750]], [0.120, [0.250, 0.100, 0.750]],
  [0.150, [0.249, 0.007, 0.735]], [0.180, [0.247, -0.105, 0.698]], [0.210, [0.243, -0.214, 0.650]], [0.240, [0.240, -0.300, 0.600]], [0.270, [0.235, -0.361, 0.543]],
  [0.300, [0.228, -0.414, 0.473]], [0.330, [0.223, -0.459, 0.404]], [0.360, [0.220, -0.500, 0.350]], [0.390, [0.224, -0.537, 0.310]], [0.420, [0.232, -0.571, 0.277]],
  [0.450, [0.241, -0.602, 0.246]], [0.480, [0.248, -0.631, 0.218]], [0.510, [0.250, -0.660, 0.190]], [0.540, [0.250, -0.691, 0.159]], [0.570, [0.250, -0.700, 0.150]],
  [0.600, [0.250, -0.700, 0.150]], [0.630, [0.250, -0.700, 0.150]], [0.660, [0.250, -0.695, 0.156]], [0.690, [0.250, -0.672, 0.183]], [0.720, [0.250, -0.640, 0.223]],
  [0.750, [0.250, -0.610, 0.265]], [0.780, [0.249, -0.576, 0.329]], [0.810, [0.247, -0.538, 0.408]], [0.840, [0.245, -0.499, 0.483]], [0.870, [0.241, -0.462, 0.539]],
  [0.900, [0.234, -0.428, 0.566]], [0.930, [0.215, -0.396, 0.584]], [0.960, [0.194, -0.364, 0.598]], [0.990, [0.181, -0.331, 0.614]], [1.020, [0.180, -0.296, 0.634]],
  [1.050, [0.180, -0.258, 0.656]], [1.080, [0.180, -0.222, 0.681]], [1.110, [0.181, -0.191, 0.710]], [1.140, [0.202, -0.166, 0.745]], [1.170, [0.237, -0.144, 0.785]],
  [1.200, [0.276, -0.120, 0.825]], [1.230, [0.312, -0.087, 0.863]], [1.260, [0.354, -0.034, 0.907]], [1.290, [0.400, 0.028, 0.952]], [1.320, [0.435, 0.079, 0.986]],
  [1.350, [0.450, 0.100, 1.000]], [1.380, [0.440, 0.100, 1.000]], [1.410, [0.412, 0.100, 1.000]], [1.440, [0.371, 0.100, 1.000]], [1.470, [0.324, 0.100, 1.000]],
  [1.500, [0.274, 0.100, 1.000]], [1.530, [0.227, 0.100, 1.000]], [1.550, [0.200, 0.100, 1.000]]
];
const DIVE_HAND_L = [
  [0.000, [-0.170, 0.680, 0.440]], [0.030, [-0.164, 0.597, 0.501]], [0.060, [-0.158, 0.505, 0.562]], [0.090, [-0.152, 0.431, 0.622]], [0.120, [-0.150, 0.400, 0.680]],
  [0.150, [-0.150, 0.400, 0.739]], [0.180, [-0.152, 0.400, 0.802]], [0.210, [-0.153, 0.400, 0.865]], [0.240, [-0.155, 0.400, 0.927]], [0.270, [-0.157, 0.400, 0.984]],
  [0.300, [-0.158, 0.400, 1.034]], [0.330, [-0.160, 0.400, 1.073]], [0.360, [-0.160, 0.400, 1.100]], [0.390, [-0.160, 0.380, 1.119]], [0.420, [-0.160, 0.333, 1.136]],
  [0.450, [-0.160, 0.274, 1.150]], [0.480, [-0.160, 0.223, 1.158]], [0.510, [-0.160, 0.192, 1.160]], [0.540, [-0.157, 0.169, 1.154]], [0.570, [-0.154, 0.150, 1.143]],
  [0.600, [-0.151, 0.138, 1.129]], [0.630, [-0.150, 0.135, 1.116]], [0.660, [-0.150, 0.139, 1.102]], [0.690, [-0.150, 0.146, 1.085]], [0.720, [-0.150, 0.156, 1.061]],
  [0.750, [-0.150, 0.173, 1.021]], [0.780, [-0.150, 0.223, 0.915]], [0.810, [-0.150, 0.279, 0.807]], [0.840, [-0.150, 0.347, 0.700]], [0.870, [-0.150, 0.396, 0.616]],
  [0.900, [-0.150, 0.400, 0.578]], [0.930, [-0.152, 0.400, 0.550]], [0.960, [-0.155, 0.400, 0.531]], [0.990, [-0.159, 0.400, 0.521]], [1.020, [-0.164, 0.421, 0.529]],
  [1.050, [-0.173, 0.504, 0.561]], [1.080, [-0.180, 0.600, 0.580]], [1.110, [-0.184, 0.688, 0.571]], [1.140, [-0.188, 0.787, 0.552]], [1.170, [-0.191, 0.900, 0.535]],
  [1.200, [-0.196, 1.040, 0.523]], [1.230, [-0.200, 1.190, 0.507]], [1.260, [-0.200, 1.355, 0.467]], [1.290, [-0.200, 1.555, 0.376]], [1.320, [-0.200, 1.727, 0.283]],
  [1.350, [-0.200, 1.800, 0.240]], [1.380, [-0.189, 1.770, 0.243]], [1.410, [-0.160, 1.689, 0.252]], [1.440, [-0.119, 1.572, 0.265]], [1.470, [-0.070, 1.434, 0.280]],
  [1.500, [-0.018, 1.290, 0.296]], [1.530, [0.031, 1.153, 0.311]], [1.550, [0.059, 1.074, 0.320]]
];
const DIVE_HAND_R = [
  [0.000, [0.220, 0.660, 0.360]], [0.030, [0.244, 0.605, 0.342]], [0.060, [0.270, 0.546, 0.323]], [0.090, [0.291, 0.494, 0.307]], [0.120, [0.300, 0.460, 0.300]],
  [0.150, [0.299, 0.442, 0.330]], [0.180, [0.297, 0.428, 0.409]], [0.210, [0.294, 0.417, 0.521]], [0.240, [0.290, 0.408, 0.650]], [0.270, [0.286, 0.400, 0.778]],
  [0.300, [0.283, 0.390, 0.891]], [0.330, [0.281, 0.377, 0.970]], [0.360, [0.280, 0.360, 1.000]], [0.390, [0.287, 0.331, 0.941]], [0.420, [0.302, 0.292, 0.814]],
  [0.450, [0.317, 0.252, 0.689]], [0.480, [0.326, 0.216, 0.613]], [0.510, [0.333, 0.179, 0.546]], [0.540, [0.339, 0.150, 0.497]], [0.570, [0.340, 0.138, 0.476]],
  [0.600, [0.339, 0.132, 0.467]], [0.630, [0.338, 0.128, 0.461]], [0.660, [0.336, 0.124, 0.457]], [0.690, [0.334, 0.122, 0.453]], [0.720, [0.332, 0.120, 0.446]],
  [0.750, [0.329, 0.123, 0.435]], [0.780, [0.324, 0.154, 0.415]], [0.810, [0.318, 0.193, 0.392]], [0.840, [0.311, 0.241, 0.363]], [0.870, [0.303, 0.288, 0.342]],
  [0.900, [0.291, 0.319, 0.342]], [0.930, [0.272, 0.341, 0.347]], [0.960, [0.253, 0.362, 0.355]], [0.990, [0.241, 0.389, 0.360]], [1.020, [0.241, 0.431, 0.357]],
  [1.050, [0.244, 0.495, 0.343]], [1.080, [0.248, 0.570, 0.327]], [1.110, [0.251, 0.646, 0.318]], [1.140, [0.254, 0.739, 0.313]], [1.170, [0.256, 0.835, 0.310]],
  [1.200, [0.258, 0.912, 0.305]], [1.230, [0.261, 0.947, 0.295]], [1.260, [0.264, 0.965, 0.258]], [1.290, [0.267, 0.977, 0.206]], [1.320, [0.269, 0.988, 0.160]],
  [1.350, [0.270, 1.000, 0.140]], [1.380, [0.263, 1.014, 0.145]], [1.410, [0.243, 1.029, 0.157]], [1.440, [0.214, 1.044, 0.175]], [1.470, [0.180, 1.060, 0.197]],
  [1.500, [0.144, 1.075, 0.220]], [1.530, [0.111, 1.090, 0.241]], [1.550, [0.091, 1.100, 0.253]]
];
const DIVE_EHINT_L = [
  [0.000, [-0.850, -0.250, -0.200]], [0.030, [-0.749, -0.119, -0.081]], [0.060, [-0.638, 0.025, 0.050]], [0.090, [-0.545, 0.143, 0.156]], [0.120, [-0.500, 0.200, 0.200]],
  [0.150, [-0.488, 0.212, 0.198]], [0.180, [-0.478, 0.223, 0.192]], [0.210, [-0.469, 0.231, 0.184]], [0.240, [-0.462, 0.238, 0.175]], [0.270, [-0.457, 0.243, 0.166]],
  [0.300, [-0.453, 0.247, 0.158]], [0.330, [-0.451, 0.249, 0.152]], [0.360, [-0.450, 0.250, 0.150]], [0.390, [-0.452, 0.244, 0.154]], [0.420, [-0.459, 0.226, 0.164]],
  [0.450, [-0.468, 0.201, 0.178]], [0.480, [-0.480, 0.171, 0.194]], [0.510, [-0.494, 0.138, 0.211]], [0.540, [-0.510, 0.107, 0.227]], [0.570, [-0.525, 0.079, 0.240]],
  [0.600, [-0.540, 0.059, 0.248]], [0.630, [-0.555, 0.047, 0.249]], [0.660, [-0.569, 0.040, 0.233]], [0.690, [-0.584, 0.034, 0.201]], [0.720, [-0.601, 0.030, 0.158]],
  [0.750, [-0.617, 0.026, 0.107]], [0.780, [-0.635, 0.022, 0.053]], [0.810, [-0.653, 0.017, -0.000]], [0.840, [-0.673, 0.011, -0.049]], [0.870, [-0.693, 0.003, -0.089]],
  [0.900, [-0.717, -0.012, -0.121]], [0.930, [-0.750, -0.043, -0.155]], [0.960, [-0.780, -0.077, -0.183]], [0.990, [-0.799, -0.098, -0.199]], [1.020, [-0.800, -0.100, -0.200]],
  [1.050, [-0.800, -0.100, -0.200]], [1.080, [-0.800, -0.100, -0.200]], [1.110, [-0.801, -0.100, -0.197]], [1.140, [-0.819, -0.100, -0.164]], [1.170, [-0.849, -0.100, -0.106]],
  [1.200, [-0.881, -0.100, -0.040]], [1.230, [-0.908, -0.100, 0.019]], [1.260, [-0.938, -0.100, 0.091]], [1.290, [-0.968, -0.100, 0.166]], [1.320, [-0.991, -0.100, 0.226]],
  [1.350, [-1.000, -0.100, 0.250]], [1.380, [-0.992, -0.110, 0.235]], [1.410, [-0.969, -0.138, 0.197]], [1.440, [-0.937, -0.178, 0.140]], [1.470, [-0.899, -0.226, 0.074]],
  [1.500, [-0.859, -0.276, 0.004]], [1.530, [-0.822, -0.323, -0.062]], [1.550, [-0.800, -0.350, -0.100]]
];
const DIVE_EHINT_R = [
  [0.000, [0.850, -0.250, -0.200]], [0.030, [0.850, -0.102, -0.230]], [0.060, [0.850, 0.062, -0.263]], [0.090, [0.850, 0.195, -0.289]], [0.120, [0.850, 0.250, -0.300]],
  [0.150, [0.850, 0.250, -0.299]], [0.180, [0.850, 0.250, -0.295]], [0.210, [0.850, 0.250, -0.290]], [0.240, [0.850, 0.250, -0.283]], [0.270, [0.850, 0.250, -0.275]],
  [0.300, [0.850, 0.250, -0.267]], [0.330, [0.850, 0.250, -0.258]], [0.360, [0.850, 0.250, -0.250]], [0.390, [0.852, 0.253, -0.240]], [0.420, [0.857, 0.261, -0.227]],
  [0.450, [0.864, 0.272, -0.212]], [0.480, [0.872, 0.287, -0.196]], [0.510, [0.881, 0.302, -0.181]], [0.540, [0.889, 0.318, -0.168]], [0.570, [0.895, 0.332, -0.158]],
  [0.600, [0.899, 0.344, -0.151]], [0.630, [0.900, 0.353, -0.150]], [0.660, [0.900, 0.360, -0.151]], [0.690, [0.900, 0.368, -0.154]], [0.720, [0.900, 0.376, -0.159]],
  [0.750, [0.900, 0.383, -0.164]], [0.780, [0.900, 0.390, -0.171]], [0.810, [0.900, 0.395, -0.178]], [0.840, [0.900, 0.398, -0.187]], [0.870, [0.900, 0.400, -0.197]],
  [0.900, [0.900, 0.385, -0.212]], [0.930, [0.900, 0.325, -0.243]], [0.960, [0.900, 0.252, -0.277]], [0.990, [0.900, 0.204, -0.298]], [1.020, [0.900, 0.200, -0.300]],
  [1.050, [0.900, 0.200, -0.300]], [1.080, [0.900, 0.200, -0.300]], [1.110, [0.900, 0.196, -0.301]], [1.140, [0.900, 0.144, -0.309]], [1.170, [0.900, 0.054, -0.324]],
  [1.200, [0.900, -0.044, -0.341]], [1.230, [0.900, -0.126, -0.354]], [1.260, [0.900, -0.214, -0.369]], [1.290, [0.900, -0.303, -0.384]], [1.320, [0.900, -0.372, -0.395]],
  [1.350, [0.900, -0.400, -0.400]], [1.380, [0.896, -0.392, -0.379]], [1.410, [0.885, -0.369, -0.324]], [1.440, [0.869, -0.337, -0.243]], [1.470, [0.850, -0.299, -0.148]],
  [1.500, [0.830, -0.259, -0.048]], [1.530, [0.811, -0.222, 0.045]], [1.550, [0.800, -0.200, 0.100]]
];

// ── 62차: dive 태그업(air-dive catch → 태그업 송구) 전용 경로 — 1.55 끝 = throw arm 0 gather(가슴 모음)와 같은 키 ──
//   첫 키(1.10)는 기본 dive 곡선의 1.10 값 → 기본 곡선에서 전용 경로로 w=smooth(1.10,1.20,dp) 블렌드(양끝 기울기 0 → C1).
const DIVE_TAGUP_HL = [[1.10, [-0.1829, 0.6584, 0.5751]], [1.24, [-0.08, 0.95, 0.40]], [1.40, [0.00, 1.06, 0.35]], [1.55, [0.059, 1.074, 0.32]]];
const DIVE_TAGUP_HR = [[1.10, [0.2499, 0.6195, 0.3203]], [1.24, [0.22, 0.80, 0.30]], [1.40, [0.15, 1.00, 0.27]], [1.55, [0.091, 1.100, 0.253]]];
const DIVE_TAGUP_GR = [[1.10, [-0.8139, 0.1079, 0.0144]], [1.30, [-0.45, 0.12, 0.05]], [1.55, [-0.35, 0.15, 0.1]]];
const DIVE_TAGUP_HP = [[1.10, -0.1804], [1.30, -0.20], [1.55, -0.06]];
const DIVE_TAGUP_HY = [[1.10, 0.0000], [1.55, -0.015]];

// ── 62차: tag_slide(슬라이딩 태그) kfS 키 — 0.03 sp 격자. 글러브가 0.88m 를 0.09초에 내리찍던 것을 0.44 sp(0.19초)로 나누고,
//   손 목표를 어깨 도달거리 안(≤0.545m)으로 당겨 최대신전 클램프(0.5676m)에서 팔꿈치가 174° 로 고정되던 것을 없앴다.
//   오른손은 어깨에 겹치던(0.10m) 자리에서 몸 앞으로 0.22~0.32m 유지 — 팔꿈치 힌트가 퇴화하지 않는다.
const TAGSL_HIPY = [
  [0.000, 0.900], [0.030, 0.873], [0.060, 0.845], [0.090, 0.818], [0.120, 0.790], [0.150, 0.763], [0.180, 0.737], [0.210, 0.712],
  [0.240, 0.685], [0.270, 0.658], [0.300, 0.634], [0.330, 0.615], [0.360, 0.601], [0.390, 0.587], [0.420, 0.576], [0.450, 0.570],
  [0.480, 0.570], [0.510, 0.570], [0.540, 0.570], [0.570, 0.570], [0.600, 0.570], [0.630, 0.571], [0.660, 0.577], [0.690, 0.590],
  [0.720, 0.610], [0.750, 0.634], [0.780, 0.662], [0.810, 0.694], [0.840, 0.727], [0.870, 0.762], [0.900, 0.796], [0.930, 0.830],
  [0.960, 0.862], [0.990, 0.891], [1.000, 0.900]
];
const TAGSL_HIPZ = [
  [0.000, 0.040], [0.030, 0.043], [0.060, 0.047], [0.090, 0.051], [0.120, 0.055], [0.150, 0.059], [0.180, 0.062], [0.210, 0.065],
  [0.240, 0.068], [0.270, 0.069], [0.300, 0.070], [0.330, 0.070], [0.360, 0.070], [0.390, 0.070], [0.420, 0.070], [0.450, 0.070],
  [0.480, 0.070], [0.510, 0.070], [0.540, 0.070], [0.570, 0.070], [0.600, 0.070], [0.630, 0.070], [0.660, 0.069], [0.690, 0.068],
  [0.720, 0.066], [0.750, 0.064], [0.780, 0.062], [0.810, 0.059], [0.840, 0.056], [0.870, 0.053], [0.900, 0.049], [0.930, 0.046],
  [0.960, 0.043], [0.990, 0.041], [1.000, 0.040]
];
const TAGSL_LEAN = [
  [0.000, 0.140], [0.030, 0.203], [0.060, 0.269], [0.090, 0.334], [0.120, 0.399], [0.150, 0.460], [0.180, 0.516], [0.210, 0.566],
  [0.240, 0.615], [0.270, 0.661], [0.300, 0.701], [0.330, 0.732], [0.360, 0.754], [0.390, 0.775], [0.420, 0.791], [0.450, 0.799],
  [0.480, 0.799], [0.510, 0.795], [0.540, 0.788], [0.570, 0.779], [0.600, 0.768], [0.630, 0.755], [0.660, 0.734], [0.690, 0.703],
  [0.720, 0.664], [0.750, 0.618], [0.780, 0.565], [0.810, 0.509], [0.840, 0.449], [0.870, 0.388], [0.900, 0.327], [0.930, 0.267],
  [0.960, 0.210], [0.990, 0.157], [1.000, 0.140]
];
const TAGSL_ROLL = [
  [0.000, 0.000], [0.030, -0.005], [0.060, -0.012], [0.090, -0.018], [0.120, -0.025], [0.150, -0.031], [0.180, -0.037], [0.210, -0.042],
  [0.240, -0.046], [0.270, -0.049], [0.300, -0.050], [0.330, -0.050], [0.360, -0.050], [0.390, -0.050], [0.420, -0.050], [0.450, -0.050],
  [0.480, -0.050], [0.510, -0.050], [0.540, -0.050], [0.570, -0.050], [0.600, -0.050], [0.630, -0.050], [0.660, -0.049], [0.690, -0.047],
  [0.720, -0.044], [0.750, -0.040], [0.780, -0.036], [0.810, -0.031], [0.840, -0.026], [0.870, -0.021], [0.900, -0.016], [0.930, -0.011],
  [0.960, -0.006], [0.990, -0.001], [1.000, 0.000]
];
const TAGSL_TORSO_YAW = [
  [0.000, -0.180], [0.030, -0.199], [0.060, -0.218], [0.090, -0.239], [0.120, -0.259], [0.150, -0.278], [0.180, -0.295], [0.210, -0.309],
  [0.240, -0.320], [0.270, -0.329], [0.300, -0.337], [0.330, -0.345], [0.360, -0.352], [0.390, -0.356], [0.420, -0.359], [0.450, -0.360],
  [0.480, -0.360], [0.510, -0.360], [0.540, -0.360], [0.570, -0.360], [0.600, -0.360], [0.630, -0.360], [0.660, -0.356], [0.690, -0.349],
  [0.720, -0.338], [0.750, -0.325], [0.780, -0.310], [0.810, -0.292], [0.840, -0.274], [0.870, -0.255], [0.900, -0.237], [0.930, -0.218],
  [0.960, -0.201], [0.990, -0.185], [1.000, -0.180]
];
const TAGSL_HIPS_YAW = [
  [0.000, -0.080], [0.030, -0.089], [0.060, -0.099], [0.090, -0.109], [0.120, -0.119], [0.150, -0.129], [0.180, -0.137], [0.210, -0.145],
  [0.240, -0.150], [0.270, -0.154], [0.300, -0.159], [0.330, -0.163], [0.360, -0.166], [0.390, -0.168], [0.420, -0.170], [0.450, -0.170],
  [0.480, -0.170], [0.510, -0.170], [0.540, -0.170], [0.570, -0.170], [0.600, -0.170], [0.630, -0.170], [0.660, -0.168], [0.690, -0.165],
  [0.720, -0.159], [0.750, -0.152], [0.780, -0.145], [0.810, -0.136], [0.840, -0.127], [0.870, -0.118], [0.900, -0.108], [0.930, -0.099],
  [0.960, -0.090], [0.990, -0.082], [1.000, -0.080]
];
const TAGSL_HEAD_PITCH = [
  [0.000, -0.120], [0.030, -0.065], [0.060, -0.006], [0.090, 0.054], [0.120, 0.113], [0.150, 0.169], [0.180, 0.221], [0.210, 0.265],
  [0.240, 0.300], [0.270, 0.330], [0.300, 0.359], [0.330, 0.386], [0.360, 0.410], [0.390, 0.427], [0.420, 0.438], [0.450, 0.440],
  [0.480, 0.437], [0.510, 0.432], [0.540, 0.425], [0.570, 0.417], [0.600, 0.407], [0.630, 0.396], [0.660, 0.378], [0.690, 0.352],
  [0.720, 0.318], [0.750, 0.279], [0.780, 0.236], [0.810, 0.188], [0.840, 0.139], [0.870, 0.088], [0.900, 0.036], [0.930, -0.013],
  [0.960, -0.061], [0.990, -0.106], [1.000, -0.120]
];
const TAGSL_HEAD_YAW = [
  [0.000, 0.080], [0.030, 0.065], [0.060, 0.047], [0.090, 0.029], [0.120, 0.011], [0.150, -0.006], [0.180, -0.021], [0.210, -0.032],
  [0.240, -0.039], [0.270, -0.040], [0.300, -0.039], [0.330, -0.038], [0.360, -0.036], [0.390, -0.033], [0.420, -0.030], [0.450, -0.026],
  [0.480, -0.022], [0.510, -0.017], [0.540, -0.012], [0.570, -0.007], [0.600, -0.001], [0.630, 0.005], [0.660, 0.011], [0.690, 0.018],
  [0.720, 0.024], [0.750, 0.030], [0.780, 0.037], [0.810, 0.043], [0.840, 0.050], [0.870, 0.056], [0.900, 0.062], [0.930, 0.068],
  [0.960, 0.073], [0.990, 0.078], [1.000, 0.080]
];
const TAGSL_GLOVE_ROT = [
  [0.000, [-0.080, 0.080, 0.120]], [0.030, [-0.186, 0.088, 0.108]], [0.060, [-0.306, 0.096, 0.094]], [0.090, [-0.433, 0.105, 0.080]], [0.120, [-0.559, 0.115, 0.065]],
  [0.150, [-0.677, 0.123, 0.052]], [0.180, [-0.779, 0.130, 0.040]], [0.210, [-0.858, 0.136, 0.030]], [0.240, [-0.907, 0.139, 0.023]], [0.270, [-0.922, 0.140, 0.019]],
  [0.300, [-0.926, 0.140, 0.016]], [0.330, [-0.931, 0.140, 0.013]], [0.360, [-0.935, 0.140, 0.011]], [0.390, [-0.938, 0.140, 0.009]], [0.420, [-0.941, 0.140, 0.007]],
  [0.450, [-0.944, 0.140, 0.005]], [0.480, [-0.946, 0.140, 0.003]], [0.510, [-0.947, 0.140, 0.002]], [0.540, [-0.949, 0.140, 0.001]], [0.570, [-0.949, 0.140, 0.000]],
  [0.600, [-0.950, 0.140, 0.000]], [0.630, [-0.949, 0.140, 0.000]], [0.660, [-0.932, 0.139, 0.003]], [0.690, [-0.896, 0.136, 0.007]], [0.720, [-0.845, 0.133, 0.014]],
  [0.750, [-0.781, 0.128, 0.023]], [0.780, [-0.707, 0.123, 0.034]], [0.810, [-0.624, 0.117, 0.045]], [0.840, [-0.536, 0.111, 0.057]], [0.870, [-0.445, 0.105, 0.070]],
  [0.900, [-0.353, 0.099, 0.082]], [0.930, [-0.264, 0.093, 0.095]], [0.960, [-0.180, 0.087, 0.106]], [0.990, [-0.103, 0.082, 0.117]], [1.000, [-0.080, 0.080, 0.120]]
];
const TAGSL_FOOT_L = [
  [0.000, [-0.160, 0.085, 0.220]], [0.030, [-0.161, 0.085, 0.230]], [0.060, [-0.162, 0.085, 0.241]], [0.090, [-0.164, 0.085, 0.253]], [0.120, [-0.165, 0.085, 0.265]],
  [0.150, [-0.166, 0.085, 0.276]], [0.180, [-0.167, 0.085, 0.287]], [0.210, [-0.169, 0.085, 0.296]], [0.240, [-0.169, 0.085, 0.303]], [0.270, [-0.170, 0.085, 0.308]],
  [0.300, [-0.170, 0.085, 0.310]], [0.330, [-0.170, 0.085, 0.310]], [0.360, [-0.170, 0.085, 0.310]], [0.390, [-0.170, 0.085, 0.310]], [0.420, [-0.170, 0.085, 0.310]],
  [0.450, [-0.170, 0.085, 0.310]], [0.480, [-0.170, 0.085, 0.310]], [0.510, [-0.170, 0.085, 0.310]], [0.540, [-0.170, 0.085, 0.310]], [0.570, [-0.170, 0.085, 0.310]],
  [0.600, [-0.170, 0.085, 0.310]], [0.630, [-0.170, 0.085, 0.310]], [0.660, [-0.170, 0.085, 0.308]], [0.690, [-0.169, 0.085, 0.304]], [0.720, [-0.169, 0.085, 0.299]],
  [0.750, [-0.168, 0.085, 0.292]], [0.780, [-0.167, 0.085, 0.285]], [0.810, [-0.166, 0.085, 0.276]], [0.840, [-0.165, 0.085, 0.267]], [0.870, [-0.164, 0.085, 0.258]],
  [0.900, [-0.163, 0.085, 0.248]], [0.930, [-0.162, 0.085, 0.239]], [0.960, [-0.161, 0.085, 0.230]], [0.990, [-0.160, 0.085, 0.222]], [1.000, [-0.160, 0.085, 0.220]]
];
const TAGSL_FOOT_R = [
  [0.000, [0.160, 0.085, -0.120]], [0.030, [0.161, 0.085, -0.129]], [0.060, [0.162, 0.085, -0.139]], [0.090, [0.164, 0.085, -0.149]], [0.120, [0.165, 0.085, -0.160]],
  [0.150, [0.166, 0.085, -0.170]], [0.180, [0.167, 0.085, -0.179]], [0.210, [0.169, 0.085, -0.188]], [0.240, [0.169, 0.085, -0.194]], [0.270, [0.170, 0.085, -0.199]],
  [0.300, [0.170, 0.085, -0.200]], [0.330, [0.170, 0.085, -0.200]], [0.360, [0.170, 0.085, -0.200]], [0.390, [0.170, 0.085, -0.200]], [0.420, [0.170, 0.085, -0.200]],
  [0.450, [0.170, 0.085, -0.200]], [0.480, [0.170, 0.085, -0.200]], [0.510, [0.170, 0.085, -0.200]], [0.540, [0.170, 0.085, -0.200]], [0.570, [0.170, 0.085, -0.200]],
  [0.600, [0.170, 0.085, -0.200]], [0.630, [0.170, 0.085, -0.200]], [0.660, [0.170, 0.085, -0.198]], [0.690, [0.169, 0.085, -0.195]], [0.720, [0.169, 0.085, -0.190]],
  [0.750, [0.168, 0.085, -0.184]], [0.780, [0.167, 0.085, -0.178]], [0.810, [0.166, 0.085, -0.170]], [0.840, [0.165, 0.085, -0.162]], [0.870, [0.164, 0.085, -0.153]],
  [0.900, [0.163, 0.085, -0.145]], [0.930, [0.162, 0.085, -0.137]], [0.960, [0.161, 0.085, -0.129]], [0.990, [0.160, 0.085, -0.122]], [1.000, [0.160, 0.085, -0.120]]
];
const TAGSL_HINT_L = [
  [0.000, [-0.450, 0.100, 1.000]], [0.030, [-0.441, 0.124, 1.000]], [0.060, [-0.430, 0.151, 1.000]], [0.090, [-0.419, 0.180, 1.000]], [0.120, [-0.408, 0.208, 1.000]],
  [0.150, [-0.398, 0.234, 1.000]], [0.180, [-0.389, 0.256, 1.000]], [0.210, [-0.383, 0.272, 1.000]], [0.240, [-0.380, 0.279, 1.000]], [0.270, [-0.380, 0.280, 1.000]],
  [0.300, [-0.380, 0.280, 1.000]], [0.330, [-0.380, 0.280, 1.000]], [0.360, [-0.380, 0.280, 1.000]], [0.390, [-0.380, 0.280, 1.000]], [0.420, [-0.380, 0.280, 1.000]],
  [0.450, [-0.380, 0.280, 1.000]], [0.480, [-0.380, 0.280, 1.000]], [0.510, [-0.380, 0.280, 1.000]], [0.540, [-0.380, 0.280, 1.000]], [0.570, [-0.380, 0.280, 1.000]],
  [0.600, [-0.380, 0.280, 1.000]], [0.630, [-0.380, 0.280, 1.000]], [0.660, [-0.382, 0.276, 1.000]], [0.690, [-0.384, 0.269, 1.000]], [0.720, [-0.388, 0.258, 1.000]],
  [0.750, [-0.394, 0.245, 1.000]], [0.780, [-0.400, 0.230, 1.000]], [0.810, [-0.406, 0.212, 1.000]], [0.840, [-0.413, 0.194, 1.000]], [0.870, [-0.421, 0.175, 1.000]],
  [0.900, [-0.428, 0.157, 1.000]], [0.930, [-0.435, 0.138, 1.000]], [0.960, [-0.442, 0.121, 1.000]], [0.990, [-0.448, 0.105, 1.000]], [1.000, [-0.450, 0.100, 1.000]]
];
const TAGSL_HINT_R = [
  [0.000, [0.450, 0.100, 1.000]], [0.030, [0.446, 0.116, 1.000]], [0.060, [0.442, 0.134, 1.000]], [0.090, [0.437, 0.153, 1.000]], [0.120, [0.432, 0.172, 1.000]],
  [0.150, [0.428, 0.189, 1.000]], [0.180, [0.424, 0.204, 1.000]], [0.210, [0.421, 0.214, 1.000]], [0.240, [0.420, 0.220, 1.000]], [0.270, [0.420, 0.220, 1.000]],
  [0.300, [0.420, 0.220, 1.000]], [0.330, [0.420, 0.220, 1.000]], [0.360, [0.420, 0.220, 1.000]], [0.390, [0.420, 0.220, 1.000]], [0.420, [0.420, 0.220, 1.000]],
  [0.450, [0.420, 0.220, 1.000]], [0.480, [0.420, 0.220, 1.000]], [0.510, [0.420, 0.220, 1.000]], [0.540, [0.420, 0.220, 1.000]], [0.570, [0.420, 0.220, 1.000]],
  [0.600, [0.420, 0.220, 1.000]], [0.630, [0.420, 0.220, 1.000]], [0.660, [0.421, 0.217, 1.000]], [0.690, [0.422, 0.213, 1.000]], [0.720, [0.424, 0.206, 1.000]],
  [0.750, [0.426, 0.197, 1.000]], [0.780, [0.428, 0.186, 1.000]], [0.810, [0.431, 0.175, 1.000]], [0.840, [0.434, 0.163, 1.000]], [0.870, [0.437, 0.150, 1.000]],
  [0.900, [0.441, 0.138, 1.000]], [0.930, [0.444, 0.125, 1.000]], [0.960, [0.447, 0.114, 1.000]], [0.990, [0.449, 0.103, 1.000]], [1.000, [0.450, 0.100, 1.000]]
];
const TAGSL_HAND_L = [
  [0.000, [-0.180, 1.440, 0.480]], [0.030, [-0.178, 1.342, 0.516]], [0.060, [-0.176, 1.241, 0.553]], [0.090, [-0.174, 1.143, 0.590]], [0.120, [-0.172, 1.053, 0.622]],
  [0.150, [-0.169, 0.976, 0.648]], [0.180, [-0.166, 0.903, 0.674]], [0.210, [-0.161, 0.834, 0.699]], [0.240, [-0.157, 0.772, 0.720]], [0.270, [-0.153, 0.720, 0.735]],
  [0.300, [-0.150, 0.680, 0.740]], [0.330, [-0.147, 0.648, 0.738]], [0.360, [-0.145, 0.618, 0.732]], [0.390, [-0.143, 0.593, 0.724]], [0.420, [-0.141, 0.573, 0.717]],
  [0.450, [-0.140, 0.562, 0.711]], [0.480, [-0.140, 0.558, 0.708]], [0.510, [-0.140, 0.555, 0.707]], [0.540, [-0.140, 0.553, 0.705]], [0.570, [-0.140, 0.551, 0.704]],
  [0.600, [-0.140, 0.550, 0.702]], [0.630, [-0.140, 0.552, 0.699]], [0.660, [-0.141, 0.574, 0.691]], [0.690, [-0.144, 0.618, 0.678]], [0.720, [-0.147, 0.678, 0.662]],
  [0.750, [-0.151, 0.749, 0.643]], [0.780, [-0.155, 0.824, 0.624]], [0.810, [-0.159, 0.897, 0.606]], [0.840, [-0.162, 0.968, 0.588]], [0.870, [-0.165, 1.048, 0.569]],
  [0.900, [-0.169, 1.136, 0.549]], [0.930, [-0.172, 1.227, 0.528]], [0.960, [-0.175, 1.320, 0.507]], [0.990, [-0.179, 1.411, 0.487]], [1.000, [-0.180, 1.440, 0.480]]
];
const TAGSL_HAND_R = [
  [0.000, [0.180, 1.300, 0.320]], [0.030, [0.203, 1.267, 0.361]], [0.060, [0.229, 1.235, 0.405]], [0.090, [0.253, 1.202, 0.447]], [0.120, [0.272, 1.166, 0.482]],
  [0.150, [0.283, 1.126, 0.507]], [0.180, [0.291, 1.074, 0.527]], [0.210, [0.297, 1.016, 0.545]], [0.240, [0.302, 0.958, 0.560]], [0.270, [0.307, 0.907, 0.572]],
  [0.300, [0.310, 0.870, 0.580]], [0.330, [0.313, 0.842, 0.586]], [0.360, [0.316, 0.817, 0.592]], [0.390, [0.318, 0.796, 0.597]], [0.420, [0.320, 0.783, 0.599]],
  [0.450, [0.320, 0.780, 0.600]], [0.480, [0.320, 0.780, 0.599]], [0.510, [0.320, 0.782, 0.598]], [0.540, [0.320, 0.783, 0.597]], [0.570, [0.320, 0.785, 0.594]],
  [0.600, [0.320, 0.788, 0.592]], [0.630, [0.320, 0.792, 0.589]], [0.660, [0.316, 0.808, 0.582]], [0.690, [0.309, 0.837, 0.572]], [0.720, [0.299, 0.875, 0.558]],
  [0.750, [0.287, 0.918, 0.542]], [0.780, [0.275, 0.963, 0.525]], [0.810, [0.264, 1.006, 0.506]], [0.840, [0.253, 1.048, 0.486]], [0.870, [0.240, 1.092, 0.460]],
  [0.900, [0.227, 1.139, 0.429]], [0.930, [0.212, 1.187, 0.396]], [0.960, [0.198, 1.236, 0.363]], [0.990, [0.184, 1.284, 0.330]], [1.000, [0.180, 1.300, 0.320]]
];
const TAGSL_EHINT_L = [
  [0.000, [-0.720, -0.180, 0.300]], [0.030, [-0.702, -0.152, 0.305]], [0.060, [-0.682, -0.120, 0.311]], [0.090, [-0.661, -0.087, 0.317]], [0.120, [-0.639, -0.053, 0.323]],
  [0.150, [-0.620, -0.022, 0.329]], [0.180, [-0.602, 0.005, 0.334]], [0.210, [-0.589, 0.025, 0.337]], [0.240, [-0.582, 0.037, 0.340]], [0.270, [-0.580, 0.040, 0.340]],
  [0.300, [-0.580, 0.040, 0.340]], [0.330, [-0.580, 0.040, 0.340]], [0.360, [-0.580, 0.040, 0.340]], [0.390, [-0.580, 0.040, 0.340]], [0.420, [-0.580, 0.040, 0.340]],
  [0.450, [-0.580, 0.040, 0.340]], [0.480, [-0.580, 0.040, 0.340]], [0.510, [-0.580, 0.040, 0.340]], [0.540, [-0.580, 0.040, 0.340]], [0.570, [-0.580, 0.040, 0.340]],
  [0.600, [-0.580, 0.040, 0.340]], [0.630, [-0.580, 0.040, 0.340]], [0.660, [-0.583, 0.035, 0.339]], [0.690, [-0.589, 0.026, 0.338]], [0.720, [-0.597, 0.013, 0.335]],
  [0.750, [-0.607, -0.003, 0.332]], [0.780, [-0.619, -0.022, 0.329]], [0.810, [-0.632, -0.043, 0.325]], [0.840, [-0.647, -0.065, 0.321]], [0.870, [-0.661, -0.088, 0.317]],
  [0.900, [-0.676, -0.111, 0.313]], [0.930, [-0.690, -0.133, 0.308]], [0.960, [-0.704, -0.155, 0.305]], [0.990, [-0.716, -0.174, 0.301]], [1.000, [-0.720, -0.180, 0.300]]
];
const TAGSL_EHINT_R = [
  [0.000, [0.700, -0.250, -0.100]], [0.030, [0.708, -0.241, -0.105]], [0.060, [0.716, -0.231, -0.111]], [0.090, [0.726, -0.220, -0.117]], [0.120, [0.735, -0.210, -0.123]],
  [0.150, [0.743, -0.200, -0.129]], [0.180, [0.750, -0.191, -0.134]], [0.210, [0.756, -0.185, -0.137]], [0.240, [0.759, -0.181, -0.140]], [0.270, [0.760, -0.180, -0.140]],
  [0.300, [0.760, -0.180, -0.140]], [0.330, [0.760, -0.180, -0.140]], [0.360, [0.760, -0.180, -0.140]], [0.390, [0.760, -0.180, -0.140]], [0.420, [0.760, -0.180, -0.140]],
  [0.450, [0.760, -0.180, -0.140]], [0.480, [0.760, -0.180, -0.140]], [0.510, [0.760, -0.180, -0.140]], [0.540, [0.760, -0.180, -0.140]], [0.570, [0.760, -0.180, -0.140]],
  [0.600, [0.760, -0.180, -0.140]], [0.630, [0.760, -0.180, -0.140]], [0.660, [0.759, -0.181, -0.139]], [0.690, [0.756, -0.184, -0.138]], [0.720, [0.753, -0.188, -0.135]],
  [0.750, [0.748, -0.194, -0.132]], [0.780, [0.743, -0.200, -0.129]], [0.810, [0.738, -0.206, -0.125]], [0.840, [0.731, -0.213, -0.121]], [0.870, [0.725, -0.221, -0.117]],
  [0.900, [0.719, -0.228, -0.113]], [0.930, [0.713, -0.235, -0.108]], [0.960, [0.707, -0.242, -0.105]], [0.990, [0.702, -0.248, -0.101]], [1.000, [0.700, -0.250, -0.100]]
];

function poseFielder(rig, pose, opts) {
  opts = opts || {};
  rig._poseName = pose;   // 14차: 현재 자세 이름(검증용 · 렌더/로직 영향 0)
  const T = (opts.now || 0) * 0.001;
  const seed = opts.seed || 0;
  let hipY = 0.94, hipZ = 0, lean = 0.10, torsoYaw = 0, hipsYaw = 0, roll = 0;
  let footL = [-0.125, 0.085, 0.03], footR = [0.125, 0.085, 0.03];
  let hintL = [-0.45, 0.1, 1.0], hintR = [0.45, 0.1, 1.0];
  let footYawL = 0.12, footYawR = -0.12, footPitchL = 0, footPitchR = 0;
  let handL = [-0.28, 0.87, 0.10], handR = [0.28, 0.87, 0.10];
  let eHintL = [-0.8, -0.4, -0.5], eHintR = [0.8, -0.4, -0.5];
  let headYaw = 0, headPitch = -0.04;
  let gloveRot = [-0.3, 0.1, 0.2];
  let hipSepLim = 0.20;   // 힙-숄더 분리 한도(ground_throw만 0.85로 키운다 — 기존 포즈는 0.20 그대로)

  // ── 92차: 관성 기울기 (Momentum Lean) — 루트의 실제 이동(로컬 전진·횡)과 회전(턴)에서 가속도를 구해
  //   출발·가속·감속·턴할 때 상체가 진행 방향으로 살짝 쏠렸다가 스프링처럼 되돌아온다. 비용 ~0.004ms/frame.
  //   opts.dt 를 넘기는 렌더 경로에서만 계산한다(정지 프레임 · 테스트 훅의 now 고정 레퍼런스 0-diff).
  let momLean = 0, momRoll = 0;
  if (opts.dt != null && rig.root) {
    const dtM = clamp(opts.dt, 0.001, 0.05);
    const rx = rig.root.position.x, rz = rig.root.position.z, ryaw = rig.root.rotation.y;
    if (rig._momX != null) {
      const sx = rx - rig._momX, sz = rz - rig._momZ;
      const cf = Math.cos(ryaw), sf = Math.sin(ryaw);
      const vf = (sx * sf + sz * cf) / dtM;                       // 로컬 전진 속도 (m/s)
      const vr = (sx * cf - sz * sf) / dtM;                       // 로컬 오른쪽 속도 (m/s)
      const yr = Math.atan2(Math.sin(ryaw - rig._momYaw), Math.cos(ryaw - rig._momYaw)) / dtM;   // 요 레이트 (rad/s)
      if (rig._momVF != null && Math.hypot(sx, sz) / dtM < 25) {   // 순간이동(배치 전환·리셋, 25 m/s 초과) 프레임은 관성을 0 으로 리셋
        const af = clamp((vf - rig._momVF) / dtM, -60, 60);
        const ar = clamp((vr - rig._momVR) / dtM, -60, 60) + clamp(vf, -12, 14) * clamp(yr, -6, 6);   // 직선 가감속 + 구심(턴)
        const kA = 1 - Math.exp(-dtM * 7);
        rig._momAf = (rig._momAf || 0) + (af - (rig._momAf || 0)) * kA;
        rig._momAr = (rig._momAr || 0) + (ar - (rig._momAr || 0)) * kA;
        rig._momVF = vf; rig._momVR = vr;
      } else if (rig._momVF != null) {
        rig._momVF = 0; rig._momVR = 0; rig._momAf = 0; rig._momAr = 0;
      } else { rig._momVF = 0; rig._momVR = 0; }
    } else { rig._momVF = 0; rig._momVR = 0; rig._momAf = 0; rig._momAr = 0; }
    rig._momX = rx; rig._momZ = rz; rig._momYaw = ryaw;
    const tl = clamp((rig._momAf || 0) * 0.0075, -0.080, 0.105);      // 가속 → 앞으로 쏠림 · 감속 → 살짝 젖힘
    const tr = clamp(-(rig._momAr || 0) * 0.0035, -0.055, 0.055);     // 턴·횡가속 → 안쪽으로 기울기
    const kS = 1 - Math.exp(-dtM * 6.0);
    rig._momLean = (rig._momLean || 0) + (tl - (rig._momLean || 0)) * kS;
    rig._momRoll = (rig._momRoll || 0) + (tr - (rig._momRoll || 0)) * kS;
    if (pose === "run" || pose === "idle" || pose === "ready" || pose === "ready_field" || pose === "wait_catch") { momLean = rig._momLean; momRoll = rig._momRoll; }
  }

  if (pose === "idle") {
    // 92차: 대기 생동감(Idle Life) — 선수마다(seed) 호흡 속도·위상·느린 무게 중심 이동·시야 훑기가 조금씩 달라 같은 박자로 서 있지 않는다.
    //   T=0 · seed=0 에서 모든 항이 0 → 기존 포즈 레퍼런스 0-diff.
    const hr = 1.55 + seed * 0.055;
    const br = Math.sin(T * hr + seed) * 0.007;
    const ws = Math.sin(T * (0.51 + seed * 0.023) + seed * 2.1);
    hipY = 0.94 + br; lean = 0.09 + br; hipZ = 0.014 * ws; roll = 0.020 * ws;
    handL = [-0.27 + 0.012 * ws, 0.86 + Math.sin(T * hr + seed * 1.3) * 0.008, 0.09];
    handR = [0.27 + 0.012 * ws, 0.86 + Math.sin(T * hr + seed * 1.7) * 0.008, 0.11];
    torsoYaw = 0.08 * Math.sin(T * (0.82 + seed * 0.04) + seed);
    headYaw = 0.07 * Math.sin(T * (0.37 + seed * 0.031) + seed * 1.4);
    headPitch = -0.04 + 0.02 * Math.sin(T * (0.29 + seed * 0.027) + seed * 2.6);
  } else if (pose === "ready") {
    // pre-pitch set position: knees bent, weight on the balls of the feet, glove ready
    // 92차: 선수마다 호흡 주기·위상이 다르게 + 느린 무게 중심 이동 (T=0 · seed=0 0-diff)
    const rr = 1.85 + seed * 0.06;
    hipY = 0.85 + Math.sin(T * rr + seed) * 0.006; lean = 0.30 + Math.sin(T * rr + seed * 1.2) * 0.005;
    hipZ = 0.02 + 0.010 * Math.sin(T * (0.62 + seed * 0.021) + seed * 2.3);
    footL = [-0.16, 0.085, 0.08]; footR = [0.16, 0.085, 0.0];
    handL = [-0.17, 0.86, 0.36]; handR = [0.20, 0.90, 0.26];
    eHintL = [-0.9, -0.2, -0.5]; eHintR = [0.9, -0.2, -0.5];
    gloveRot = [-0.45, 0.15, 0.1];
    if (opts.gaze != null) headYaw = clamp(opts.gaze, -(opts.gazeLim || 1.05), (opts.gazeLim || 1.05));
    if (opts.gazePitch != null) headPitch = clamp(opts.gazePitch, -0.55, 0.55);
  } else if (pose === "ready_field") {
    // athletic low crouch — glove low at the dirt, chest over the ball
    hipY = 0.72; lean = 0.56; hipZ = 0.06;
    footL = [-0.20, 0.085, 0.14]; footR = [0.20, 0.085, -0.06];
    handL = [-0.13, 0.40, 0.56]; handR = [0.21, 0.44, 0.36];
    eHintL = [-0.9, 0.0, -0.4]; eHintR = [0.9, 0.0, -0.4];
    footYawL = 0.28; footYawR = -0.28;
    headPitch = -0.22;
    gloveRot = [-0.95, 0.25, 0.0];
  } else if (pose === "wait_catch") {
    // tracking a fly ball: glove hand up above the shoulder, eyes in the sky.
    // 14차: 이 자세는 '완전히 멈췄을 때'만 켜진다(syncFielders 가 실제 이동 속도 < 0.10 m/s 검사).
    //   혹시라도 발밑이 조금이라도 움직이면(runPhase 전달) 발·무릎 잔발(shuffle)이 보이게 스텝을 밟는다 — 다리 고정 상태 이동 0프레임.
    const sway = Math.sin(T * 2.6 + seed) * 0.03;
    const wp = opts.runPhase != null ? opts.runPhase * 0.68 : null;   // 64차: 잔발 위상 7.6rad/s → 5.17rad/s (발놀림이 덜 다급하고 무릎 저크↓)
    const ws = wp != null ? Math.sin(wp) : 0;
    const wc = wp != null ? Math.cos(wp) : 0;
    const wk = wp != null ? 1 : 0;
    // 63차: 잔발 스텝의 max(0,±wc)·|ws| 꺾임 → softpos(C2) 로 (7.6rad/s 잔발에서 knee 저크 15,022 → 6천대)
    const wcp = softpos(wc, 0.25), wcn = softpos(-wc, 0.25);
    const wsa = Math.sqrt(ws * ws + 0.0324) - 0.18;
    hipY = 0.90 + (wp != null ? wsa * 0.024 : 0); lean = 0.08; hipZ = sway * 0.5;
    footL = [-0.17, 0.085 + wk * wcp * 0.11, 0.10 + wk * ws * 0.17];
    footR = [0.17, 0.085 + wk * wcn * 0.11, -0.02 - wk * ws * 0.17];
    handL = [-0.20, 1.80, 0.24]; handR = [0.27, 1.00, 0.14];
    eHintL = [-1.0, -0.1, 0.25]; eHintR = [0.9, -0.4, -0.4];
    headPitch = -0.55;
    gloveRot = [-0.15, 0.05, 0.1];
  } else if (pose === "run") {
    // athletic walk / jog / sprint scaled by real speed (no ice-skating or frantic slow-speed sprinting)
    const ph = (opts.runPhase != null ? opts.runPhase : (T * 12.5 + seed));
    const strideAmp = opts.stride != null ? clamp(opts.stride, 0.35, 1.0) : 1.0;
    const sprintK = opts.sprint ? clamp(opts.sprint, 0, 1) : 0;   // 2루 도전 전력질주: 몸을 더 앞으로 기울이고 보폭·팔스윙을 키운다
    const R = evalRunPose(ph, strideAmp, sprintK);
    hipY = R.hipY; hipZ = R.hipZ; lean = R.lean; torsoYaw = R.torsoYaw; hipsYaw = R.hipsYaw; roll = R.roll;
    footL = R.footL; footR = R.footR; footPitchL = R.footPitchL; footPitchR = R.footPitchR;
    footYawL = R.footYawL; footYawR = R.footYawR; hintL = R.hintL; hintR = R.hintR;
    handL = R.handL; handR = R.handR; eHintL = R.eHintL; eHintR = R.eHintR;
    headYaw = R.headYaw; headPitch = R.headPitch; gloveRot = R.gloveRot;
    if (opts.gaze != null) headYaw = clamp(opts.gaze, -(opts.gazeLim || 1.05), (opts.gazeLim || 1.05));   // 횡이동 추격 중 시선은 공에 고정
    if (opts.gazePitch != null) headPitch = clamp(opts.gazePitch, -0.55, 0.55);   // 담장 반동구 추적: 공 높낮이에 맞춰 고개를 들거나 숙인다
    // 13차: 뜬공 추격 러닝 — 달리면서 글러브(왼손)를 살짝 어깨 위로 들어 공을 겨냥한다 (팔 스윙 위에 가중 합성, 달리기 동작은 유지)
    const guR = clamp(opts.gloveUp || 0, 0, 1);
    if (guR > 0) {
      const gw = guR * 0.62;
      handL[0] = lerp(handL[0], -0.22, gw); handL[1] = lerp(handL[1], 1.22, gw); handL[2] = lerp(handL[2], 0.34, gw);
      eHintL[0] = lerp(eHintL[0], -0.85, guR * 0.55); eHintL[1] = lerp(eHintL[1], -0.05, guR * 0.55); eHintL[2] = lerp(eHintL[2], 0.15, guR * 0.55);
      gloveRot[0] = lerp(gloveRot[0], -0.15, guR * 0.6); gloveRot[1] = lerp(gloveRot[1], 0.05, guR * 0.6); gloveRot[2] = lerp(gloveRot[2], 0.1, guR * 0.6);
    }
    // 45차: 타자 입장(carryBat) — 오른손에 배트 그립을 쥐고 오른 어깨 앞에 세워 든 자세.
    //   오른팔은 걸음에 맞춰 아주 작게만 흔들리고(배트가 손을 따라 안정적으로 이동), 왼팔만 자연스럽게 스윙한다.
    //   야수 달리기(opts.carryBat 없음)는 위 evalRunPose 결과 그대로 → 0-diff.
    if (opts.carryBat) {
      const cs = Math.sin(ph), cb = Math.cos(2 * ph);
      handR[0] = 0.225 + 0.010 * cs;
      handR[1] = 1.035 + 0.014 * cb + 0.010 * cs;
      handR[2] = 0.135 + 0.045 * cs;
      eHintR[0] = 0.85; eHintR[1] = -0.40; eHintR[2] = -0.45;
      handL[1] = lerp(0.92, handL[1], 0.72);
      handL[2] = lerp(0.08, handL[2], 0.72);
    }
  } else if (pose === "ground_throw") {
    // ── 인필드 땅볼 줍기→송구 연속 동작 (오른손잡이) ──
    //  0.00–attach  approach & drop: 무릎·골반을 낮추고 글러브를 공으로 뻗는다
    //  attach–carry  scoop: 글러브가 바닥의 공을 쓸어 담고 맨 오른손이 글러브 바로 위에서 덮는다
    //  carry–xferB   gather: 허리를 일으키며 가슴 앞으로 모아 글러브→오른손 전환 (공은 글러브/손에 붙어 있음)
    //  [fast] xferB–plant  원스텝 plant(뒤축 오른발 단단히 딛기) → stride(왼발 크게 내디딤) → whip → 릴리스
    //  [slow] xferB–shuffle gather hold + 공 실밥 보는 시선(headPitch) → 리셋 셔플 → plant → stride(크로우홉) → 힘 뺀 릴리스
    //  릴리스 후 1.00–1.35: 뒷발 따라 나옴(follow-through step) + 팔 스윙이 앞무릎을 스친다
    const gp = clamp(opts.arm != null ? opts.arm : 0.5, 0, 1.4);
    const TL = opts.scoopTl || GS_TL.fast;
    const SLOW = !!TL.relaxed;
    const gsP = S.play && S.play.groundScoop;
    const scoopY = gsP && gsP.scoopY != null ? gsP.scoopY : 0.14;
    const lowK = clamp((0.88 - scoopY) / 0.72, 0, 1);
    // 외야수(4..6)가 잔디에서 굴러오는 땅볼을 주울 때는 내야수처럼 깊이 앉지 않는다:
    // 무릎은 덜 굽히고(최저 hipY 0.72-0.30*0.74=0.50 vs 내야 0.42) 허리를 더 숙여(lean 최대 0.55+0.49*1.54=1.30 vs 1.04)
    // 글러브는 그대로 공에 닿는다(어깨→공 리치 ≤0.57m, gnd_lf attach dG 0.000 확인). 내야(0..3,7) scoop는 기존 그대로.
    const ofScoop = !!(gsP && gsP.owner >= 4 && gsP.owner <= 6);
    const lowY = ofScoop ? lowK * 0.74 : lowK;
    const lowL = ofScoop ? lowK * 1.54 : lowK;
    // 담장 반동구처럼 가슴 높이(>0.88m)에서 주워 올리는 포구: 덜 움츠리고 서서 글러브를 앞으로 내민다
    const highK = clamp((scoopY - 0.88) / 0.40, 0, 1);
    const sb = opts.scoopBall || { x: 0, y: scoopY, z: 0.44 };
    const bxL = clamp(sb.x, -0.40, 0.40), byL = clamp(sb.y, 0.12, 1.36), bzL = clamp(sb.z, 0.22, 0.72);

    if (!SLOW) {
      hipY = kfG(gp, [[0.00, 0.84 - 0.24 * lowY], [0.20, 0.72 - 0.30 * lowY], [0.26, 0.72 - 0.29 * lowY], [0.42, 0.85], [0.58, 0.87], [0.76, 0.87], [0.88, 0.85], [1.00, 0.83], [1.12, 0.80], [1.35, 0.85]]);
      lean = kfG(gp, [[0.00, 0.40 + 0.15 * lowL], [0.20, 0.55 + 0.49 * lowL], [0.26, 0.55 + 0.47 * lowL], [0.42, 0.30], [0.58, 0.20], [0.76, 0.20], [0.88, 0.27], [1.00, 0.36], [1.12, 0.48], [1.35, 0.30]]);
      hipZ = kfG(gp, [[0.00, 0.03], [0.20, 0.03 + 0.04 * lowK], [0.42, 0.04], [0.58, 0.05], [0.76, 0.07], [1.00, 0.10], [1.12, 0.12], [1.35, 0.03]]);
      roll = kfG(gp, [[0.00, 0.0], [0.20, 0.05 * lowK], [0.42, 0.0], [0.76, 0.03], [1.00, -0.03], [1.12, -0.09], [1.35, 0.0]]);
      torsoYaw = kfG(gp, [[0.00, 0.0], [0.20, 0.02], [0.42, 0.16], [0.58, 0.40], [0.74, 0.36], [0.84, 0.04], [0.92, -0.20], [1.00, -0.30], [1.10, -0.38], [1.22, -0.33], [1.35, -0.12]]);
      hipsYaw = kfS(gp, [[0.00, 0.0], [0.20, 0.0], [0.42, -0.06], [0.50, -0.22], [0.58, -0.34], [0.68, -0.42], [0.78, -0.40], [0.88, -0.30], [1.00, -0.20], [1.10, -0.26], [1.35, -0.10]]);
      footL = kfS(gp, [[0.00, [-0.17, 0.11, 0.20]], [0.10, [-0.19, 0.10, 0.26]], [0.20, [-0.20, 0.085, 0.30]], [0.42, [-0.20, 0.085, 0.30]], [0.50, [-0.19, 0.14, 0.28]], [0.58, [-0.18, 0.24, 0.32]], [0.66, [-0.17, 0.255, 0.39]], [0.73, [-0.165, 0.215, 0.44]], [0.77, [-0.16, 0.145, 0.47]], [0.81, [-0.16, 0.095, 0.488]], [0.86, [-0.16, 0.085, 0.49]], [1.00, [-0.16, 0.085, 0.37]], [1.12, [-0.16, 0.085, 0.31]], [1.30, [-0.16, 0.085, 0.24]], [1.35, [-0.16, 0.085, 0.24]]]);
      footR = kfS(gp, [[0.00, [0.17, 0.10, -0.10]], [0.10, [0.19, 0.085, -0.14]], [0.20, [0.20, 0.085, -0.16]], [0.42, [0.20, 0.085, -0.16]], [0.46, [0.196, 0.115, -0.105]], [0.50, [0.186, 0.135, -0.035]], [0.54, [0.172, 0.12, 0.03]], [0.58, [0.16, 0.085, 0.06]], [0.80, [0.15, 0.105, 0.04]], [1.00, [0.14, 0.13, -0.02]], [1.10, [0.14, 0.19, 0.08]], [1.22, [0.14, 0.15, 0.22]], [1.32, [0.15, 0.085, 0.30]], [1.35, [0.15, 0.085, 0.30]]]);
      footPitchL = kfS(gp, [[0.00, 0.05], [0.20, 0.0], [0.50, 0.20], [0.58, 0.45], [0.70, 0.35], [0.78, 0.18], [0.86, 0.0], [1.35, 0.0]]);
      footPitchR = kfS(gp, [[0.00, 0.0], [0.20, 0.0], [0.48, 0.10], [0.56, 0.0], [0.80, 0.45], [1.00, 0.90], [1.14, 0.85], [1.22, 0.45], [1.32, 0.0], [1.35, 0.0]]);
      footYawL = kfS(gp, [[0.00, 0.12], [0.20, 0.28], [0.42, 0.28], [0.58, 0.18], [0.80, 0.06], [1.35, 0.06]]);
      footYawR = kfS(gp, [[0.00, -0.12], [0.20, -0.30], [0.42, -0.30], [0.56, -0.55], [1.00, -0.45], [1.35, -0.25]]);
      hintL = kfS(gp, [[0.00, [-0.42, 0.15, 0.95]], [0.20, [-0.50 - 0.05 * lowK, 0.30, 0.85]], [0.58, [-0.35, 0.30, 0.90]], [0.72, [-0.31, 0.22, 0.97]], [0.86, [-0.28, 0.10, 1.0]], [1.35, [-0.28, 0.10, 1.0]]]);
      hintR = kfS(gp, [[0.00, [0.42, 0.15, 0.95]], [0.20, [0.50 + 0.05 * lowK, 0.30, 0.85]], [0.56, [0.45, 0.15, 0.90]], [0.80, [0.35, 0.10, 0.95]], [1.35, [0.35, 0.10, 0.95]]]);
      gloveRot = kfS(gp, [[0.00, [-0.85, 0.2, 0.05]], [0.20, [-0.98, 0.22, 0.0]], [0.32, [-0.6, 0.18, 0.08]], [0.42, [-0.35, 0.15, 0.1]], [1.35, [-0.3, 0.15, 0.1]]]);
      eHintL = kfS(gp, [[0.00, [-0.8, -0.05, -0.3]], [0.20, [-0.85, 0.20, -0.25]], [0.42, [-0.8, -0.3, -0.1]], [0.58, [-0.8, -0.2, 0.15]], [0.80, [-0.75, -0.3, 0.0]], [1.00, [-0.7, -0.4, -0.2]], [1.35, [-0.7, -0.4, -0.1]]]);
      eHintR = kfS(gp, [[0.00, [0.8, -0.15, 0.1]], [0.20, [0.85, 0.25, 0.05]], [0.42, [0.8, -0.2, 0.1]], [0.58, [0.85, 0.15, -0.3]], [0.76, [0.85, 0.35, -0.25]], [0.92, [0.78, 0.3, 0.0]], [1.00, [0.75, 0.25, 0.05]], [1.10, [0.7, 0.05, 0.3]], [1.35, [0.65, -0.15, 0.3]]]);
      headPitch = kfS(gp, [[0.00, 0.20], [0.10, 0.42], [0.20, 0.52 + 0.12 * lowK], [0.26, 0.56 + 0.10 * lowK], [0.36, 0.28], [0.42, 0.12], [0.58, 0.02], [0.80, -0.02], [1.00, -0.02], [1.10, -0.08], [1.35, -0.04]]);
    } else {
      // ── 여유 있는 송구(slow): gather hold + 실밥 확인 시선 + 리셋 셔플 → plant → 크로우홉 stride → 힘 뺀 릴리스 ──
      hipY = kfG(gp, [[0.00, 0.84 - 0.24 * lowY], [0.17, 0.72 - 0.30 * lowY], [0.25, 0.72 - 0.29 * lowY], [0.40, 0.85], [0.52, 0.86], [0.64, 0.87], [0.76, 0.87], [0.88, 0.86], [1.00, 0.83], [1.12, 0.80], [1.35, 0.85]]);
      lean = kfG(gp, [[0.00, 0.40 + 0.15 * lowL], [0.17, 0.55 + 0.49 * lowL], [0.25, 0.55 + 0.47 * lowL], [0.40, 0.26], [0.52, 0.22], [0.64, 0.18], [0.86, 0.20], [1.00, 0.36], [1.12, 0.47], [1.35, 0.30]]);
      hipZ = kfG(gp, [[0.00, 0.03], [0.17, 0.03 + 0.04 * lowK], [0.40, 0.04], [0.52, 0.05], [0.64, 0.05], [0.86, 0.08], [1.00, 0.10], [1.12, 0.12], [1.35, 0.03]]);
      roll = kfG(gp, [[0.00, 0.0], [0.17, 0.05 * lowK], [0.40, 0.0], [0.86, 0.03], [1.00, -0.03], [1.12, -0.08], [1.35, 0.0]]);
      torsoYaw = kfG(gp, [[0.00, 0.0], [0.17, 0.02], [0.40, 0.14], [0.52, 0.26], [0.64, 0.42], [0.80, 0.34], [0.90, 0.04], [0.96, -0.20], [1.00, -0.28], [1.10, -0.36], [1.22, -0.32], [1.35, -0.12]]);
      hipsYaw = kfS(gp, [[0.00, 0.0], [0.17, 0.0], [0.40, -0.04], [0.52, -0.12], [0.64, -0.30], [0.74, -0.40], [0.86, -0.42], [0.94, -0.32], [1.00, -0.22], [1.10, -0.26], [1.35, -0.10]]);
      footL = kfS(gp, [[0.00, [-0.17, 0.11, 0.20]], [0.09, [-0.19, 0.10, 0.26]], [0.17, [-0.20, 0.085, 0.30]], [0.44, [-0.20, 0.085, 0.30]], [0.48, [-0.20, 0.13, 0.32]], [0.52, [-0.19, 0.085, 0.34]], [0.66, [-0.19, 0.085, 0.34]], [0.71, [-0.18, 0.19, 0.375]], [0.77, [-0.17, 0.245, 0.43]], [0.83, [-0.165, 0.175, 0.47]], [0.88, [-0.16, 0.095, 0.488]], [0.93, [-0.16, 0.085, 0.49]], [1.00, [-0.16, 0.085, 0.37]], [1.12, [-0.16, 0.085, 0.31]], [1.30, [-0.16, 0.085, 0.24]], [1.35, [-0.16, 0.085, 0.24]]]);
      footR = kfS(gp, [[0.00, [0.17, 0.10, -0.10]], [0.09, [0.19, 0.085, -0.14]], [0.17, [0.20, 0.085, -0.16]], [0.46, [0.20, 0.085, -0.16]], [0.54, [0.19, 0.14, -0.06]], [0.64, [0.16, 0.085, 0.06]], [0.86, [0.15, 0.105, 0.04]], [1.00, [0.14, 0.13, -0.02]], [1.10, [0.14, 0.19, 0.08]], [1.22, [0.14, 0.15, 0.22]], [1.32, [0.15, 0.085, 0.30]], [1.35, [0.15, 0.085, 0.30]]]);
      footPitchL = kfS(gp, [[0.00, 0.05], [0.17, 0.0], [0.48, 0.15], [0.52, 0.0], [0.70, 0.10], [0.78, 0.40], [0.86, 0.20], [0.94, 0.0], [1.35, 0.0]]);
      footPitchR = kfS(gp, [[0.00, 0.0], [0.17, 0.0], [0.54, 0.10], [0.64, 0.0], [0.86, 0.45], [1.00, 0.90], [1.14, 0.85], [1.22, 0.45], [1.32, 0.0], [1.35, 0.0]]);
      footYawL = kfS(gp, [[0.00, 0.12], [0.17, 0.28], [0.40, 0.28], [0.52, 0.24], [0.64, 0.20], [0.86, 0.06], [1.35, 0.06]]);
      footYawR = kfS(gp, [[0.00, -0.12], [0.17, -0.30], [0.40, -0.30], [0.64, -0.55], [1.00, -0.45], [1.35, -0.25]]);
      hintL = kfS(gp, [[0.00, [-0.42, 0.15, 0.95]], [0.17, [-0.50 - 0.05 * lowK, 0.30, 0.85]], [0.48, [-0.40, 0.30, 0.90]], [0.64, [-0.35, 0.25, 0.90]], [0.86, [-0.28, 0.10, 1.0]], [1.35, [-0.28, 0.10, 1.0]]]);
      hintR = kfS(gp, [[0.00, [0.42, 0.15, 0.95]], [0.17, [0.50 + 0.05 * lowK, 0.30, 0.85]], [0.54, [0.45, 0.15, 0.90]], [0.64, [0.45, 0.15, 0.90]], [0.86, [0.35, 0.10, 0.95]], [1.35, [0.35, 0.10, 0.95]]]);
      gloveRot = kfS(gp, [[0.00, [-0.85, 0.2, 0.05]], [0.17, [-0.98, 0.22, 0.0]], [0.30, [-0.6, 0.18, 0.08]], [0.40, [-0.35, 0.15, 0.1]], [1.35, [-0.3, 0.15, 0.1]]]);
      eHintL = kfS(gp, [[0.00, [-0.8, -0.05, -0.3]], [0.17, [-0.85, 0.20, -0.25]], [0.40, [-0.8, -0.3, -0.1]], [0.64, [-0.8, -0.2, 0.15]], [0.86, [-0.75, -0.3, 0.0]], [1.00, [-0.7, -0.4, -0.2]], [1.35, [-0.7, -0.4, -0.1]]]);
      eHintR = kfS(gp, [[0.00, [0.8, -0.15, 0.1]], [0.17, [0.85, 0.25, 0.05]], [0.40, [0.8, -0.2, 0.1]], [0.64, [0.85, 0.15, -0.3]], [0.86, [0.85, 0.35, -0.25]], [0.94, [0.78, 0.3, 0.0]], [1.00, [0.75, 0.25, 0.05]], [1.10, [0.7, 0.05, 0.3]], [1.35, [0.65, -0.15, 0.3]]]);
      // 공 실밥(포심 그립) 확인: 셔플/gather 동안 고개를 살짝 숙여 공을 잠깐 본다(~0.16초) → 목표로 시선을 확 든다
      headPitch = kfS(gp, [[0.00, 0.20], [0.09, 0.42], [0.17, 0.52 + 0.12 * lowK], [0.25, 0.56 + 0.10 * lowK], [0.30, 0.30], [0.36, 0.38], [0.44, 0.42], [0.50, 0.36], [0.56, 0.10], [0.64, -0.03], [0.86, -0.02], [1.00, -0.02], [1.10, -0.08], [1.35, -0.04]]);
    }
    footL = footL.slice(); footR = footR.slice(); hintL = hintL.slice(); hintR = hintR.slice();
    if (highK > 0 && gp <= 0.42) {
      const hw = 1 - clamp(gp / 0.42, 0, 1);
      hipY += 0.10 * highK * hw; lean -= 0.20 * highK * hw;
    }
    gloveRot = gloveRot.slice(); eHintL = eHintL.slice(); eHintR = eHintR.slice();

    // ── 글러브(왼손)·맨손(오른손) 경로: 공 로컬 좌표(scoopBall)로 정확히 내려가 덮고 → 가슴 gather → 릴리스 ──
    let hLx, hLy, hLz, hRx, hRy, hRz;
    const APX = bxL - 0.04, APY = byL + 0.06 + 0.42 * lowK + 0.32 * (1 - lowK) * (1 - highK), APZ = bzL + 0.10;
    const GX = -0.06, GY = 0.92, GZ = 0.34;      // 가슴 앞 gather 지점
    if (gp <= TL.attach) {
      const u = smooth(0.02, TL.attach, gp);
      hLx = lerp(APX, bxL, u); hLy = lerp(APY, byL, u); hLz = lerp(APZ, bzL, u);
      hRx = lerp(0.20, bxL + 0.09, u); hRy = lerp(0.58, byL + 0.15, u); hRz = lerp(0.28, bzL + 0.00, u);
    } else if (gp <= TL.carryEnd) {
      const u = (gp - TL.attach) / (TL.carryEnd - TL.attach);
      hLx = bxL; hLy = byL + 0.06 * u; hLz = bzL - 0.05 * u;
      hRx = lerp(bxL + 0.09, bxL + 0.045, u); hRy = lerp(byL + 0.15, byL + 0.055, u); hRz = lerp(bzL, bzL - 0.03, u);
    } else if (gp <= TL.xferB) {
      const u = smooth(TL.carryEnd, TL.xferB, gp);
      hLx = lerp(bxL, GX, u); hLy = lerp(byL + 0.06, GY, u); hLz = lerp(bzL - 0.05, GZ, u);
      hRx = hLx + lerp(0.045, 0.05, u); hRy = hLy + 0.01; hRz = hLz + lerp(-0.03, -0.02, u);
    } else if (!SLOW) {
      // fast: gather → plant/stride → cock → whip → release → follow-through
      if (gp <= 0.58) {
        const u = smooth(0.42, 0.58, gp);
        hLx = lerp(GX, -0.18, u); hLy = lerp(GY, 0.98, u); hLz = lerp(GZ, 0.44, u);
        hRx = lerp(0.00, 0.22, u); hRy = lerp(0.93, 1.08, u); hRz = lerp(0.32, -0.06, u);
      } else if (gp <= 0.76) {
        const u = smooth(0.58, 0.76, gp);
        hLx = lerp(-0.18, -0.08, u); hLy = lerp(0.98, 0.90, u); hLz = lerp(0.44, 0.26, u);
        hRx = lerp(0.22, 0.24, u); hRy = lerp(1.08, 1.46, u); hRz = lerp(-0.06, -0.14, u);
      } else if (gp <= 1.00) {
        const u = (gp - 0.76) / 0.24;
        const gu = Math.min(1, u * 1.4);
        hLx = lerp(-0.08, -0.26, gu); hLy = lerp(0.90, 0.84, gu); hLz = lerp(0.26, 0.04, gu);
        const r = kf(u, [[0.00, [0.24, 1.46, -0.14]], [0.33, [0.26, 1.50, 0.06]], [0.67, [0.21, 1.52, 0.44]], [1.00, [0.14, 1.44, 0.74]]]);
        hRx = r[0]; hRy = r[1]; hRz = r[2];
      } else {
        const u = clamp((gp - 1.00) / 0.35, 0, 1);
        hLx = lerp(-0.26, -0.30, u); hLy = lerp(0.84, 0.80, u); hLz = lerp(0.04, -0.06, u);
        const r = kfS(u, [[0.00, [0.14, 1.44, 0.74]], [0.23, [0.06, 1.24, 0.60]], [0.46, [-0.04, 1.00, 0.48]], [0.74, [-0.12, 0.80, 0.34]], [1.00, [-0.14, 0.70, 0.26]]]);
        hRx = r[0]; hRy = r[1]; hRz = r[2];
      }
    } else {
      // slow(여유): gather hold(공을 가슴에 쥐고 실밥 확인) → plant cock → 크로우홉 cock → 릴리스 → 팔로스루
      if (gp <= 0.52) {
        const u = smooth(0.40, 0.52, gp);
        hLx = lerp(GX, -0.10, u); hLy = lerp(GY, 0.94, u); hLz = lerp(GZ, 0.34, u);
        hRx = lerp(0.00, 0.02, u); hRy = lerp(0.93, 0.95, u); hRz = lerp(0.32, 0.32, u);
      } else if (gp <= 0.64) {
        const u = smooth(0.52, 0.64, gp);
        hLx = lerp(-0.10, -0.16, u); hLy = lerp(0.94, 0.96, u); hLz = lerp(0.34, 0.42, u);
        hRx = lerp(0.02, 0.20, u); hRy = lerp(0.95, 1.06, u); hRz = lerp(0.32, -0.05, u);
      } else if (gp <= 0.86) {
        const u = smooth(0.64, 0.86, gp);
        hLx = lerp(-0.16, -0.08, u); hLy = lerp(0.96, 0.90, u); hLz = lerp(0.42, 0.26, u);
        hRx = lerp(0.20, 0.24, u); hRy = lerp(1.06, 1.46, u); hRz = lerp(-0.05, -0.14, u);
      } else if (gp <= 1.00) {
        const u = (gp - 0.86) / 0.14;
        const gu = Math.min(1, u * 1.5);
        hLx = lerp(-0.08, -0.26, gu); hLy = lerp(0.90, 0.84, gu); hLz = lerp(0.26, 0.04, gu);
        const r = kf(u, [[0.00, [0.24, 1.46, -0.14]], [0.30, [0.26, 1.50, 0.08]], [0.65, [0.21, 1.52, 0.44]], [1.00, [0.14, 1.44, 0.74]]]);
        hRx = r[0]; hRy = r[1]; hRz = r[2];
      } else {
        const u = clamp((gp - 1.00) / 0.35, 0, 1);
        hLx = lerp(-0.26, -0.30, u); hLy = lerp(0.84, 0.80, u); hLz = lerp(0.04, -0.06, u);
        const r = kfS(u, [[0.00, [0.14, 1.44, 0.74]], [0.23, [0.06, 1.24, 0.60]], [0.46, [-0.04, 1.00, 0.48]], [0.74, [-0.12, 0.80, 0.34]], [1.00, [-0.14, 0.70, 0.26]]]);
        hRx = r[0]; hRy = r[1]; hRz = r[2];
      }
    }
    handL = [hLx, hLy, hLz];
    handR = [hRx, hRy, hRz];

    // 어깨→손 리치 가드(0.552m) — 블렌드 전 순수 포즈 기준. IK가 팔 길이 0.57m 안쪽이라 자연스러움
    const qGt = _Q2.setFromEuler(_WE.set(lean, torsoYaw, roll, "YXZ"));
    const sLg = _V5.set(-0.170, 0.462, 0).applyQuaternion(qGt);
    const sRg = _V6.set(0.170, 0.462, 0).applyQuaternion(qGt);
    const sLx = sLg.x, sLy = hipY + sLg.y, sLz = hipZ + sLg.z;
    const sRx = sRg.x, sRy = hipY + sRg.y, sRz = hipZ + sRg.z;
    const reachClamp = (h, sx, sy, sz) => {
      const ddx2 = h[0] - sx, ddy2 = h[1] - sy, ddz2 = h[2] - sz; const d2 = Math.hypot(ddx2, ddy2, ddz2);
      if (d2 > 0.552) { const kk = 0.552 / d2; h[0] = sx + ddx2 * kk; h[1] = sy + ddy2 * kk; h[2] = sz + ddz2 * kk; }
    };
    reachClamp(handL, sLx, sLy, sLz);
    reachClamp(handR, sRx, sRy, sRz);

    // ── 32차: 땅볼 scoop 뒤 상황별 송구 변형 (사이드암/러닝/숏암/점프/토스/글러브 플립) ──
    //   기본(threequarter)은 기존 경로 그대로. 시각 전용 — 타이밍·판정 불변.
    const _tsG = opts.throwStyle || null;
    if (_tsG) {
      const TID = _tsG.id;
      if (TID === "toss" || TID === "flip") {
        // gather(xferB) 이후 경로를 낮은 토스 궤적으로 덮어쓴다 — 오른손 토스 / 왼손 글러브 플립
        //   (낮게 앉아 hipY 0.76·lean 0.52 로 어깨 높이를 낮춰야 손이 앞목 0.552m 안에 들어온다 — reachClamp 에 눌리지 않게)
        const tw = smooth(TL.xferB, TL.xferB + 0.10, gp);
        const u = clamp((gp - (TL.xferB + 0.06)) / Math.max(0.05, 1.0 - (TL.xferB + 0.06)), 0, 1.4);
        if (tw > 0) {
          const sw = Math.sin(Math.min(1, u) * Math.PI);
          hipY = lerp(hipY, 0.76 + 0.02 * sw, tw);
          lean = lerp(lean, 0.52 + 0.06 * sw, tw);
          if (TID === "toss") {
            const thR = kfGu(u, [[0.00, [-0.02, 0.72, 0.42]], [0.22, [0.24, 0.68, 0.06]], [0.46, [0.26, 0.66, 0.02]], [0.64, [0.24, 0.66, 0.22]], [0.80, [0.16, 0.76, 0.44]], [1.00, [0.10, 0.90, 0.58]], [1.15, [0.06, 1.00, 0.50]], [1.40, [0.10, 1.00, 0.34]]]);
            handR[0] = lerp(handR[0], thR[0], tw); handR[1] = lerp(handR[1], thR[1], tw); handR[2] = lerp(handR[2], thR[2], tw);
            const thL = kfGu(u, [[0.00, [-0.10, 0.72, 0.40]], [0.30, [-0.30, 0.80, 0.16]], [0.60, [-0.34, 0.84, 0.02]], [0.85, [-0.26, 0.84, 0.12]], [1.40, [-0.22, 0.86, 0.16]]]);
            handL[0] = lerp(handL[0], thL[0], tw); handL[1] = lerp(handL[1], thL[1], tw); handL[2] = lerp(handL[2], thL[2], tw);
          } else {
            const fhL = kfGu(u, [[0.00, [-0.06, 0.74, 0.42]], [0.24, [-0.18, 0.66, 0.06]], [0.46, [-0.20, 0.64, 0.00]], [0.66, [-0.10, 0.72, 0.22]], [0.82, [0.02, 0.84, 0.46]], [1.00, [0.06, 0.94, 0.56]], [1.15, [0.00, 1.00, 0.46]], [1.40, [-0.12, 0.96, 0.28]]]);
            handL[0] = lerp(handL[0], fhL[0], tw); handL[1] = lerp(handL[1], fhL[1], tw); handL[2] = lerp(handL[2], fhL[2], tw);
            const fhR = kfGu(u, [[0.00, [0.20, 0.74, 0.30]], [0.30, [0.26, 0.68, 0.10]], [0.80, [0.26, 0.70, 0.06]], [1.40, [0.24, 0.84, 0.14]]]);
            handR[0] = lerp(handR[0], fhR[0], tw); handR[1] = lerp(handR[1], fhR[1], tw); handR[2] = lerp(handR[2], fhR[2], tw);
          }
        }
      } else {
        const kS = smooth(0.40, 0.60, gp) * (1 - smooth(1.06, 1.30, gp));
        if (kS > 0) {
          if (TID === "sidearm" || TID === "running") {
            // 로우 슬롯: 손 높이를 어깨 높이 쪽으로 압축하고 팔을 바깥(오른쪽)으로 벌려 던진다
            handR[1] = lerp(handR[1], sRy + (handR[1] - sRy) * 0.30, kS);
            handR[0] += 0.22 * kS * (1 - 0.45 * smooth(0.82, 1.00, gp));
            if (TID === "running") { lean += 0.10 * kS; hipZ += 0.04 * kS; }
          } else if (TID === "shortarm") {
            // 백스윙 축소: 뒤로 빼는 z 를 앞으로 당기고 귀 옆으로 빨리 올린다
            handR[2] += 0.16 * kS * (1 - smooth(0.80, 0.98, gp));
            handR[1] += 0.05 * kS;
          } else if (TID === "jump") {
            // 공중 릴리스: 0.42~0.62 뜨고 1.02~1.24 착지
            const jk = smooth(0.42, 0.62, gp) * (1 - smooth(1.02, 1.24, gp));
            hipY += 0.28 * jk; handL[1] += 0.28 * jk;
            footL[1] += 0.31 * jk; footR[1] += 0.31 * jk;   // 60차: 0.26 → 0.31 (점프 중 왼무릎이 172° 완전 신전 경계를 넘나들며 8만 저크 → 더 접어 경계 아래로)
            footPitchL += 0.40 * jk; footPitchR += 0.48 * jk;
          }
        }
      }
      reachClamp(handL, sLx, sLy, sLz);
      reachClamp(handR, sRx, sRy, sRz);
      // ── 33차 긴급 수정: 땅볼 점프 스로우(ground_throw) 투구 팔 — 사용자 "팔이 부러진거 같은데" ──
      //   공중에서 hip 이 +0.28m 올라간 어깨 기준으로 손을 다시 잡는다. 기존에는 손이 어깨보다 아래(어깨→손 0.15m)라
      //   팔꿈치가 30°로 접힌 채 옆으로 튀어나와 부러진 팔처럼 보였다 → 전용 오버핸드 코킹→릴리스 궤적으로 덮어쓴다.
      //   어깨→손 거리 0.34~0.535m 클램프로 모든 프레임 팔꿈치 내각 약 73°~140° 유지(접힘·역꺾임 0).
      if (_tsG.id === "jump" && gp >= 0.42) {
        const wj = smooth(0.42, 0.62, gp) * (1 - smooth(1.02, 1.24, gp));
        const qJt = _Q2.setFromEuler(_WE.set(lean, torsoYaw, roll, "YXZ"));
        const sJg = _V6.set(0.170, 0.462, 0).applyQuaternion(qJt);
        const sJx = sJg.x, sJy = hipY + sJg.y, sJz = hipZ + sJg.z;
        let jRel = [handR[0] - sJx, handR[1] - sJy, handR[2] - sJz];
        if (wj > 0.001) {
          const jR = kfG(gp, [[0.42, [-0.020, -0.180, 0.300]], [0.52, [0.212, 0.159, -0.212]], [0.62, [0.140, 0.320, -0.150]], [0.74, [0.120, 0.340, -0.050]], [0.84, [0.160, 0.340, 0.160]], [0.92, [0.140, 0.300, 0.340]], [1.00, [0.080, 0.240, 0.460]], [1.08, [-0.020, 0.100, 0.470]], [1.18, [-0.160, -0.120, 0.360]], [1.30, [-0.060, -0.260, 0.240]], [1.35, [-0.030, -0.280, 0.200]]]);
          jRel = [lerp(jRel[0], jR[0], wj), lerp(jRel[1], jR[1], wj), lerp(jRel[2], jR[2], wj)];
          const jh = kfS(gp, [[0.42, [0.80, -0.20, 0.10]], [0.52, [0.70, -0.25, -0.45]], [0.62, [0.55, -0.35, -0.55]], [0.74, [0.55, -0.35, -0.55]], [0.86, [0.70, -0.05, -0.25]], [1.00, [0.85, 0.15, -0.10]], [1.18, [0.80, 0.05, 0.05]], [1.35, [0.70, -0.15, 0.20]]]);
          eHintR = [lerp(eHintR[0], jh[0], wj), lerp(eHintR[1], jh[1], wj), lerp(eHintR[2], jh[2], wj)];
        }
        const jd = Math.hypot(jRel[0], jRel[1], jRel[2]) || 1e-6;
        const jc = clamp(jd, 0.34, 0.535) / jd;   // 점프 스타일 전 구간 팔꿈치 내각 73°~140° 보장
        handR = [sJx + jRel[0] * jc, sJy + jRel[1] * jc, sJz + jRel[2] * jc];
      }
    }

    // 시선: 포구 순간엔 공을 내려다보고(0), 목표 베이스로 시선이 옮겨간다(고개가 몸 회전을 먼저 리드)
    const gzA = SLOW ? 0.50 : 0.26, gzB = SLOW ? 0.64 : 0.55;
    headYaw = clamp(opts.gaze || 0, -1.05, 1.05) * smooth(gzA, gzB, gp);
    if (SLOW) {
      // 실밥 확인 동안 공(오른손) 쪽으로 아주 살짝 고개만 돌린다
      const seamK = smooth(0.26, 0.40, gp) * (1 - smooth(0.50, 0.62, gp));
      headYaw += -0.06 * seamK;
    }

    // 진입 블렌드: 포구 직전 달리기/ready_field 자세에서 scoop 자세로 1~4프레임에 걸쳐 부드럽게 내려앉는다 (스냅 방지)
    if (opts.entry > 0 && opts.prevPose) {
      const w = smooth(0, 1, clamp(opts.entry, 0, 1));
      const P = opts.prevPose;
      hipY = lerp(hipY, P.hipY, w); hipZ = lerp(hipZ, P.hipZ, w); lean = lerp(lean, P.lean, w);
      torsoYaw = lerp(torsoYaw, P.torsoYaw, w); hipsYaw = lerp(hipsYaw, P.hipsYaw, w); roll = lerp(roll, P.roll, w);
      for (let k = 0; k < 3; k++) {
        footL[k] = lerp(footL[k], P.footL[k], w); footR[k] = lerp(footR[k], P.footR[k], w);
        handL[k] = lerp(handL[k], P.handL[k], w); handR[k] = lerp(handR[k], P.handR[k], w);
        hintL[k] = lerp(hintL[k], P.hintL[k], w); hintR[k] = lerp(hintR[k], P.hintR[k], w);
        eHintL[k] = lerp(eHintL[k], P.eHintL[k], w); eHintR[k] = lerp(eHintR[k], P.eHintR[k], w);
        gloveRot[k] = lerp(gloveRot[k], P.gloveRot[k], w);
      }
      footPitchL = lerp(footPitchL, P.footPitchL, w); footPitchR = lerp(footPitchR, P.footPitchR, w);
      footYawL = lerp(footYawL, P.footYawL, w); footYawR = lerp(footYawR, P.footYawR, w);
      headYaw = lerp(headYaw, P.headYaw, w); headPitch = lerp(headPitch, P.headPitch, w);
    }
    hipSepLim = 0.85;   // 골반이 먼저 열리고 상체가 뒤따라 도는 힙-숄더 분리(최대 ~0.8rad)
  } else if (pose === "throw") {
    // Outfield (default): overhand crow-hop throw matched to KBO outfield laser-throw frames (ref-vid4 18.1–18.9s).
    // Infield (opts.infield): compact low quick-step — front foot only lifts ~4cm and steps ~0.25m, torso coil
    //   stays shallow (0.34 rad), arm cocks behind the ear and releases from a low 3/4 slot (~1.55m) instead of
    //   the waist-high knee load / over-the-helmet release of the outfield crow-hop.
    //   0.00–0.14 gather — hands meet at the chest, knees flex
    //   0.14–0.44 high front-knee load — left thigh lifts to waist height, glove arm points at the target, throwing arm cocks behind the shoulder
    //   0.44–0.66 stride — left foot plants ahead, torso coils, throwing hand climbs above the helmet
    //   0.66–1.00 overhand whip — high 3/4 release out front, glove arm tucks to the ribs
    //   1.00–1.35 follow-through — torso pitches over the front leg, arm sweeps down across the body, back leg kicks up, then settles
    const INF = !!opts.infield;   // quick low-stride infield throw (ground outs, DP feeds, relays, tag-ups)
    const _ts = opts.throwStyle || null;   // 32차: 상황별 송구 스타일 { id: overhand/threequarter/shortarm/sidearm/running/jump/toss/flip }
    if (_ts && (_ts.id === "toss" || _ts.id === "flip")) {
      // ── 32차: 언더핸드 토스 · 글러브 플립 전용 저자세 포즈 ──
      const P = throwSpecialPose(_ts.id, clamp(opts.arm != null ? opts.arm : 0.5, 0, 1.4));
      hipY = P.hipY; hipZ = P.hipZ; lean = P.lean; roll = P.roll; torsoYaw = P.torsoYaw; hipsYaw = P.hipsYaw;
      footL = P.footL; footR = P.footR; footPitchL = P.footPitchL; footPitchR = P.footPitchR;
      footYawL = P.footYawL; footYawR = P.footYawR; hintL = P.hintL; hintR = P.hintR;
      handL = P.handL; handR = P.handR; eHintL = P.eHintL; eHintR = P.eHintR;
      gloveRot = P.gloveRot; headYaw = P.headYaw; headPitch = P.headPitch;
    } else {
    const TSID = _ts ? _ts.id : (INF ? "threequarter" : "overhand");
    let prog = clamp(opts.arm != null ? opts.arm : 0.5, 0, 1.4);
    // 외야 fly 포구(catchHold): 포구 후 0.115초까지는 가슴 gather 자세에 머무르며 글러브를 내리고,
    // 남은 시간에 cock→stride→release를 진행한다 (전체 윈드업 시간 0.42초는 그대로).
    if (opts.catchRetime) prog = catchRetimeProg(prog, opts.windupDur || 0.42, opts.catchEl0 || 0);
    else if (opts.recvRetime) prog = recvWarpPose(clamp(prog, 0, 1));
    hipY = INF ? kfG(prog, [[0.00, 0.89], [0.14, 0.86], [0.36, 0.875], [0.60, 0.87], [0.86, 0.85], [1.00, 0.84], [1.10, 0.82], [1.22, 0.84], [1.35, 0.87]]) : kfG(prog, [[0.00, 0.90], [0.14, 0.86], [0.34, 0.90], [0.52, 0.92], [0.72, 0.93], [1.00, 0.88], [1.15, 0.84], [1.35, 0.85]]);
    hipZ = INF ? kfG(prog, [[0.00, 0.02], [0.14, 0.01], [0.36, 0.04], [0.60, 0.07], [1.00, 0.10], [1.10, 0.12], [1.35, 0.02]]) : kfG(prog, [[0.00, 0.02], [0.14, 0.00], [0.34, -0.05], [0.52, 0.02], [0.72, 0.06], [1.00, 0.12], [1.15, 0.14], [1.35, 0.10]]);
    lean = INF ? kfG(prog, [[0.00, 0.18], [0.14, 0.20], [0.36, 0.16], [0.60, 0.20], [0.86, 0.26], [1.00, 0.30], [1.10, 0.36], [1.22, 0.32], [1.35, 0.24]]) : kfG(prog, [[0.00, 0.10], [0.14, 0.16], [0.34, 0.00], [0.52, 0.08], [0.72, 0.18], [1.00, 0.36], [1.15, 0.56], [1.35, 0.44]]);
    roll = INF ? kfS(prog, [[0.00, 0.0], [0.34, 0.03], [0.60, 0.04], [1.00, -0.03], [1.10, -0.08], [1.35, 0.0]]) : kfS(prog, [[0.00, 0.0], [0.34, 0.04], [0.72, 0.05], [1.00, -0.04], [1.15, -0.10], [1.35, -0.05]]);
    torsoYaw = INF ? kfG(prog, [[0.00, 0.04], [0.14, 0.10], [0.30, 0.30], [0.46, 0.34], [0.60, 0.16], [0.72, -0.02], [0.86, -0.18], [1.00, -0.28], [1.10, -0.36], [1.22, -0.32], [1.35, -0.10]]) : kfG(prog, [[0.00, 0.02], [0.14, 0.08], [0.34, 0.42], [0.52, 0.56], [0.72, 0.30], [0.88, -0.08], [1.00, -0.34], [1.15, -0.42], [1.35, -0.28]]);
    hipsYaw = torsoYaw * 0.5;
    // stride: the left knee drives up to waist height and hangs, then the foot plants ahead;
    // the back-right foot pivots on its toes, drags, and kicks up behind during the follow-through
    footL = INF ? kfS(prog, [[0.00, [-0.125, 0.085, 0.04]], [0.14, [-0.13, 0.09, 0.10]], [0.24, [-0.14, 0.125, 0.17]], [0.36, [-0.15, 0.105, 0.24]], [0.46, [-0.15, 0.085, 0.27]], [1.00, [-0.15, 0.085, 0.29]], [1.10, [-0.15, 0.085, 0.29]], [1.22, [-0.15, 0.13, 0.19]], [1.35, [-0.125, 0.085, 0.08]]]) : kfS(prog, [[0.00, [-0.125, 0.085, 0.04]], [0.14, [-0.13, 0.11, 0.10]], [0.26, [-0.14, 0.32, 0.14]], [0.34, [-0.145, 0.44, 0.18]], [0.44, [-0.15, 0.42, 0.22]], [0.54, [-0.15, 0.24, 0.36]], [0.62, [-0.15, 0.085, 0.44]], [0.78, [-0.15, 0.085, 0.46]], [1.00, [-0.15, 0.085, 0.48]], [1.35, [-0.15, 0.085, 0.48]]]);
    footR = INF ? kfS(prog, [[0.00, [0.125, 0.085, -0.06]], [0.14, [0.125, 0.085, -0.08]], [0.34, [0.13, 0.085, -0.10]], [0.46, [0.13, 0.095, -0.10]], [0.60, [0.13, 0.13, -0.12]], [0.72, [0.13, 0.16, -0.10]], [0.86, [0.13, 0.15, -0.02]], [1.00, [0.13, 0.12, 0.04]], [1.10, [0.13, 0.10, 0.04]], [1.35, [0.125, 0.085, 0.0]]]) : kfS(prog, [[0.00, [0.125, 0.085, -0.06]], [0.14, [0.125, 0.085, -0.10]], [0.34, [0.125, 0.085, -0.14]], [0.54, [0.13, 0.095, -0.20]], [0.72, [0.13, 0.13, -0.24]], [0.88, [0.13, 0.20, -0.28]], [1.00, [0.13, 0.30, -0.30]], [1.15, [0.13, 0.36, -0.28]], [1.35, [0.125, 0.085, -0.22]]]);
    footPitchL = INF ? kfS(prog, [[0.00, 0.0], [0.14, 0.15], [0.24, 0.30], [0.36, 0.05], [0.46, 0.0], [1.35, 0.0]]) : kfS(prog, [[0.00, 0.0], [0.14, 0.25], [0.34, 0.55], [0.44, 0.45], [0.54, 0.2], [0.62, 0.0], [1.35, 0.0]]);
    footPitchR = INF ? kfS(prog, [[0.00, 0.0], [0.14, 0.15], [0.34, 0.35], [0.60, 0.60], [0.86, 0.55], [1.00, 0.35], [1.10, 0.15], [1.35, 0.0]]) : kfS(prog, [[0.00, 0.0], [0.14, 0.3], [0.34, 0.5], [0.54, 0.6], [0.72, 0.75], [1.00, 0.95], [1.15, 1.0], [1.35, 0.1]]);
    hintL = INF ? kfS(prog, [[0.00, [-0.2, 0.1, 1.0]], [0.14, [-0.2, 0.2, 0.9]], [0.36, [-0.2, 0.25, 0.9]], [0.60, [-0.15, 0.1, 1.0]], [1.35, [-0.15, 0.1, 1.0]]]) : kfS(prog, [[0.00, [-0.2, 0.1, 1.0]], [0.14, [-0.2, 0.2, 0.9]], [0.34, [-0.2, 0.6, 0.65]], [0.46, [-0.18, 0.5, 0.75]], [0.62, [-0.15, 0.1, 1.0]], [1.35, [-0.15, 0.1, 1.0]]]);
    hintR = INF ? kfS(prog, [[0.00, [0.2, 0.1, 1.0]], [0.46, [0.25, 0.0, 1.0]], [0.72, [0.25, -0.15, 0.85]], [1.00, [0.25, -0.2, 0.7]], [1.10, [0.25, 0.0, 0.85]], [1.35, [0.2, 0.1, 1.0]]]) : kfS(prog, [[0.00, [0.2, 0.1, 1.0]], [0.54, [0.25, 0.0, 1.0]], [0.72, [0.25, -0.2, 0.8]], [1.00, [0.25, -0.25, 0.6]], [1.15, [0.25, 0.0, 0.8]], [1.35, [0.2, 0.1, 1.0]]]);
    if (opts.runPhase != null) {
      const shf = Math.sin(opts.runPhase), shc = Math.cos(opts.runPhase);
      footL[1] += Math.max(0, shc) * 0.08; footL[2] += shf * 0.09;
      footR[1] += Math.max(0, -shc) * 0.08; footR[2] -= shf * 0.09;
    }
    // ── 32차: 상황별 송구 모션 변형 — 기본 포즈(정석·오버핸드)는 그대로 두고 관절 파라미터만 상황에 맞게 ──
    if (TSID === "sidearm" || TSID === "running") {
      // 사이드암/러닝: 몸통 코일을 줄이고 어깨를 먼저 열어 준다(로우 슬롯)
      torsoYaw *= 0.84; hipsYaw = torsoYaw * 0.5; roll *= 0.7;
    } else if (TSID === "shortarm") {
      // 숏암: 작은 원 — 상체 코일 축소
      torsoYaw *= 0.86; hipsYaw = torsoYaw * 0.5;
    }
    if (TSID === "running") {
      // 러닝 스로우: 상체를 더 앞으로 기울여 달리는 모멘텀 그대로 (발은 옵션 runPhase 스텝)
      lean += 0.11 * (0.35 + 0.65 * smooth(0.05, 0.45, prog));
      hipZ += 0.05; roll += 0.03;
    }
    if (TSID === "jump") {
      // 점프 스로우: 0.30~0.55 공중으로 뜨고 → 릴리스(prog 1.00)까지 체공 → 1.04~1.24 왼발 착지
      const jk = smooth(0.30, 0.55, prog) * (1 - smooth(1.04, 1.24, prog));
      hipY += 0.30 * jk; hipZ += 0.04 * jk; lean += 0.05 * jk; roll += 0.04 * jk;
      footL = [footL[0], footL[1] + 0.16 * jk, footL[2] - 0.05 * jk];
      footR = [footR[0], footR[1] + 0.24 * jk, footR[2] - 0.12 * jk];
      footPitchL += 0.42 * jk; footPitchR += 0.50 * jk;
    }
    // arm targets are expressed RELATIVE to the posed shoulders (they follow the torso coil/lean automatically)
    const qT1 = _Q2.setFromEuler(_WE.set(lean, torsoYaw, 0, "YXZ"));
    const sR1 = _V5.set(0.170, 0.462, 0).applyQuaternion(qT1), sL1 = _V6.set(-0.170, 0.462, 0).applyQuaternion(qT1);
    // glove arm: chest gather → points at the target during the knee load → tucks into the left ribs through release
    const relL = INF ? kfS(prog, [[0.00, [0.205, -0.280, 0.215]], [0.16, [0.190, -0.285, 0.215]], [0.24, [0.170, -0.270, 0.230]], [0.34, [-0.020, -0.160, 0.300]], [0.46, [0.000, -0.120, 0.300]], [0.60, [0.030, -0.200, 0.220]], [0.72, [0.040, -0.260, 0.140]], [0.86, [0.020, -0.280, 0.080]], [1.00, [-0.020, -0.240, -0.060]], [1.10, [-0.040, -0.200, -0.160]], [1.35, [-0.050, -0.260, 0.200]]]) : kfS(prog, [[0.00, [0.228, -0.286, 0.250]], [0.14, [0.200, -0.300, 0.260]], [0.30, [0.063, -0.065, 0.459]], [0.44, [0.036, -0.099, 0.412]], [0.56, [0.090, -0.200, 0.300]], [0.70, [0.089, -0.271, 0.138]], [0.88, [0.047, -0.290, 0.069]], [1.00, [-0.003, -0.245, -0.123]], [1.15, [-0.019, -0.193, -0.250]], [1.35, [-0.010, -0.270, -0.200]]]);
    // throwing arm: chest → behind the shoulder → above the helmet (cock) → high 3/4 release → sweeps down across the body
    const relR = (TSID === "sidearm" || TSID === "running") ? kfG(prog, THROW_SIDE_RELR)
      : (TSID === "shortarm") ? kfG(prog, THROW_SHORT_RELR)
      : INF ? kfG(prog, [[0.00, [-0.055, -0.255, 0.205]], [0.10, [-0.043, -0.252, 0.214]], [0.16, [-0.040, -0.250, 0.215]], [0.22, [0.168, -0.232, 0.105]], [0.28, [0.257, -0.100, -0.041]], [0.34, [0.200, 0.060, -0.140]], [0.46, [0.180, 0.240, -0.180]], [0.60, [0.140, 0.340, -0.100]], [0.72, [0.100, 0.360, 0.040]], [0.86, [0.070, 0.320, 0.260]], [1.00, [0.040, 0.240, 0.420]], [1.10, [-0.080, 0.020, 0.420]], [1.22, [-0.180, -0.180, 0.300]], [1.35, [-0.020, -0.280, 0.200]]]) : kfG(prog, [[0.00, [-0.080, -0.260, 0.190]], [0.14, [-0.060, -0.290, 0.180]], [0.193, [0.090, -0.292, 0.023]], [0.247, [0.169, -0.177, -0.107]], [0.30, [0.160, -0.020, -0.160]], [0.42, [0.200, 0.060, -0.190]], [0.56, [0.180, 0.260, -0.200]], [0.70, [0.130, 0.460, -0.220]], [0.82, [0.100, 0.550, -0.140]], [0.92, [0.100, 0.540, 0.100]], [1.00, [0.080, 0.440, 0.330]], [1.10, [0.000, 0.220, 0.420]], [1.20, [-0.140, -0.120, 0.360]], [1.35, [-0.250, -0.320, 0.220]]]);
    handL = [sL1.x + relL[0], hipY + sL1.y + relL[1], hipZ + sL1.z + relL[2]];
    handR = [sR1.x + relR[0], hipY + sR1.y + relR[1], hipZ + sR1.z + relR[2]];
    eHintL = INF ? kfS(prog, [[0.00, [-0.8, -0.35, -0.05]], [0.30, [-0.8, -0.2, 0.15]], [0.60, [-0.8, -0.3, 0.0]], [0.86, [-0.7, -0.4, -0.2]], [1.35, [-0.7, -0.4, -0.1]]]) : kfS(prog, [[0.00, [-0.8, -0.35, -0.1]], [0.30, [-0.8, -0.2, 0.15]], [0.56, [-0.8, -0.3, 0.0]], [0.88, [-0.7, -0.4, -0.2]], [1.35, [-0.7, -0.4, -0.2]]]);
    eHintR = (TSID === "sidearm" || TSID === "running") ? kfS(prog, THROW_SIDE_EHINTR).slice()
      : (TSID === "shortarm") ? kfS(prog, THROW_SHORT_EHINTR).slice()
      : INF ? kfS(prog, [[0.00, [0.8, -0.2, 0.1]], [0.12, [0.8, -0.05, -0.15]], [0.20, [0.55, -0.30, -0.45]], [0.27, [0.20, -0.55, -0.60]], [0.36, [0.30, -0.78, -0.30]], [0.48, [0.40, -0.62, -0.35]], [0.60, [0.80, 0.05, -0.32]], [0.72, [0.8, 0.35, -0.2]], [0.86, [0.78, 0.3, 0.0]], [1.00, [0.75, 0.25, 0.05]], [1.10, [0.7, 0.05, 0.3]], [1.35, [0.65, -0.15, 0.3]]]) : kfS(prog, [[0.00, [0.80, -0.19, 0.09]], [0.30, [0.51, 0.71, 0.42]], [0.56, [0.90, -0.39, 0.30]], [0.82, [0.90, -0.18, -0.08]], [1.00, [0.78, 0.03, -0.23]], [1.15, [0.77, 0.03, 0.13]], [1.35, [0.62, -0.19, 0.43]]]);


    // ── 33차 긴급 수정: 점프 스로우 전용 투구 팔 궤적 ──
    //   사용자 "팔이 부러진거 같은데": 공중에서 어깨→손 거리가 0.16~0.25m 로 접히거나(팔꿈치 32~50°) 0.57m 로 최대 신전(173°)되고,
    //   팔꿈치 힌트(+y)가 어깨 높이 옆으로 날개처럼 들려 부러진 팔처럼 보이던 문제를 전용 오버핸드 코킹→릴리스 키로 교체.
    //   · 어깨→손 거리 0.34~0.535m 로 클램프 → 팔꿈치 내각이 모든 프레임에서 약 73°~140° (접힘·역꺾임 0)
    //   · 팔꿈치 폴: 코킹 구간 아래·뒤(어깨 아래로 접힌 자연스러운 팔) → 릴리스에서 위·앞(하이 쓰리쿼터)
    if (TSID === "jump") {
      let jr = kfG(prog, [[0.00, [-0.050, -0.260, 0.200]], [0.22, [-0.040, -0.240, 0.210]], [0.29, [0.257, -0.194, -0.030]], [0.36, [0.190, 0.130, -0.230]], [0.50, [0.170, 0.280, -0.200]], [0.62, [0.140, 0.320, -0.150]], [0.74, [0.110, 0.320, -0.030]], [0.86, [0.140, 0.340, 0.200]], [0.95, [0.110, 0.300, 0.380]], [1.00, [0.080, 0.240, 0.460]], [1.08, [-0.020, 0.100, 0.470]], [1.18, [-0.170, -0.130, 0.360]], [1.35, [-0.030, -0.280, 0.200]]]);
      const jd = Math.hypot(jr[0], jr[1], jr[2]) || 1e-6;
      const jc = clamp(jd, 0.34, 0.535) / jd;   // 팔꿈치 내각 73°~140° 보장
      jr = [jr[0] * jc, jr[1] * jc, jr[2] * jc];
      handR = [sR1.x + jr[0], hipY + sR1.y + jr[1], hipZ + sR1.z + jr[2]];
      eHintR = kfS(prog, [[0.00, [0.80, -0.20, 0.10]], [0.36, [0.70, -0.25, -0.45]], [0.62, [0.55, -0.35, -0.55]], [0.86, [0.70, -0.05, -0.25]], [1.00, [0.85, 0.15, -0.10]], [1.18, [0.80, 0.05, 0.05]], [1.35, [0.70, -0.15, 0.20]]]);
    }
    gloveRot = INF ? kfS(prog, [[0.00, [-0.35, 0.15, 0.1]], [0.34, [-0.35, 0.1, 0.1]], [0.72, [-0.3, 0.15, 0.1]], [1.35, [-0.3, 0.15, 0.1]]]) : kfS(prog, [[0.00, [-0.35, 0.15, 0.1]], [0.30, [-0.35, 0.1, 0.1]], [0.72, [-0.3, 0.15, 0.1]], [1.35, [-0.3, 0.15, 0.1]]]);
    headYaw = -torsoYaw * 0.75;
    // infield quick throw: the head leads the body turn toward the throw target (clamped to a natural neck turn) so the
    // eyes stay on the bag during the gather instead of sweeping with the slow body pivot; eyes level with the target
    if (INF && opts.gaze != null) headYaw = clamp(opts.gaze, -1.0, 1.0);
    headPitch = INF ? kfS(prog, [[0.00, 0.06], [0.18, 0.03], [0.46, 0.02], [0.86, 0.02], [1.00, 0.01], [1.10, -0.07], [1.35, -0.01]]) : kfS(prog, [[0.00, -0.06], [0.34, -0.10], [0.72, -0.12], [1.00, -0.10], [1.15, -0.22], [1.35, -0.16]]);
    // hold → throw blend: start the windup from the exact pose the fielder was holding at the catch
    // (wait_catch glove-up, or receive_glove for a relay reception) and bring the hands down to the chest
    // gather so the first windup frame never snaps the glove 0.78m (or the arms 0.4m) in one frame
    if (opts.holdBlend > 0) {
      const w = clamp(opts.holdBlend, 0, 1);
      const hp = (opts.holdPose === "receive_glove")
        ? { hipY: 0.90, hipZ: 0.04, lean: 0.14, torsoYaw: -0.18, hipsYaw: -0.08, roll: 0,
            footL: [-0.16, 0.085, 0.22], footR: [0.16, 0.085, -0.12],
            handL: [-0.18, 1.44, 0.48], handR: [0.18, 1.30, 0.32],
            eHintL: [-0.72, -0.18, 0.30], eHintR: [0.70, -0.25, -0.10],
            gloveRot: [-0.08, 0.08, 0.12], headPitch: -0.12, headYaw: 0.08 }
        : (opts.holdPose === "ready")
          // 13차: 땅볼 다이빙 포구 기상이 끝난 ready 자세 — 여기서 가슴 gather로 자연스럽게 이어 송구한다
          ? { hipY: 0.85, hipZ: 0.02, lean: 0.30, torsoYaw: 0, hipsYaw: 0, roll: 0,
              footL: [-0.16, 0.085, 0.08], footR: [0.16, 0.085, 0.0],
              handL: [-0.17, 0.86, 0.36], handR: [0.20, 0.90, 0.26],
              eHintL: [-0.9, -0.2, -0.5], eHintR: [0.9, -0.2, -0.5],
              gloveRot: [-0.45, 0.15, 0.1], headPitch: -0.04, headYaw: 0 }
          : { hipY: 0.90, hipZ: 0, lean: 0.08, torsoYaw: 0, hipsYaw: 0, roll: 0,
              footL: [-0.17, 0.085, 0.10], footR: [0.17, 0.085, -0.02],
              handL: [-0.20, 1.80, 0.24], handR: [0.27, 1.00, 0.14],
              eHintL: [-1.0, -0.1, 0.25], eHintR: [0.9, -0.4, -0.4],
              gloveRot: [-0.15, 0.05, 0.1], headPitch: -0.55, headYaw: 0 };
      hipY = lerp(hipY, hp.hipY, w); hipZ = lerp(hipZ, hp.hipZ, w); lean = lerp(lean, hp.lean, w);
      torsoYaw = lerp(torsoYaw, hp.torsoYaw, w); hipsYaw = lerp(hipsYaw, hp.hipsYaw, w); roll = lerp(roll, hp.roll, w);
      footPitchL = lerp(footPitchL, 0, w); footPitchR = lerp(footPitchR, 0, w);
      for (let k = 0; k < 3; k++) {
        footL[k] = lerp(footL[k], hp.footL[k], w); footR[k] = lerp(footR[k], hp.footR[k], w);
        handL[k] = lerp(handL[k], hp.handL[k], w); handR[k] = lerp(handR[k], hp.handR[k], w);
        eHintL[k] = lerp(eHintL[k], hp.eHintL[k], w); eHintR[k] = lerp(eHintR[k], hp.eHintR[k], w);
        gloveRot[k] = lerp(gloveRot[k], hp.gloveRot[k], w);
        hintL[k] = lerp(hintL[k], k === 0 ? -0.45 : (k === 1 ? 0.1 : 1.0), w);
        hintR[k] = lerp(hintR[k], k === 0 ? 0.45 : (k === 1 ? 0.1 : 1.0), w);
      }
      headPitch = lerp(headPitch, hp.headPitch, w); headYaw = lerp(headYaw, hp.headYaw, w);
    }
    }   // 32차: toss/flip 전용 포즈 else 끝
  } else if (pose === "receive_glove") {
    // clearly raise the LEFT glove UP at chest/face height to give a big target and catch incoming throws
    hipY = 0.90; hipZ = 0.04; lean = 0.14; torsoYaw = -0.18; hipsYaw = -0.08;
    footL = [-0.16, 0.085, 0.22]; footR = [0.16, 0.085, -0.12];
    handL = [-0.18, 1.44, 0.48]; handR = [0.18, 1.30, 0.32];
    eHintL = [-0.72, -0.18, 0.30]; eHintR = [0.70, -0.25, -0.10];
    gloveRot = [-0.08, 0.08, 0.12];
    headPitch = -0.12; headYaw = 0.08;
    // 3차: 스트레치 수신 — 내 선수의 송구를 받을 때 베이스(공 쪽)로 앞발과 글러브를 길게 뻗는다 (시각 전용)
    const stR = clamp(opts.stretch || 0, 0, 1);
    if (stR > 0) {
      hipY = lerp(hipY, 0.80, stR); hipZ = lerp(hipZ, 0.12, stR); lean = lerp(lean, 0.32, stR);
      footL = [lerp(-0.16, -0.15, stR), 0.085, lerp(0.22, 0.56, stR)];
      footR = [lerp(0.16, 0.15, stR), 0.085, lerp(-0.12, -0.36, stR)];
      handL = [lerp(-0.18, -0.15, stR), lerp(1.44, 1.28, stR), lerp(0.48, 0.84, stR)];
      handR = [lerp(0.18, 0.20, stR), lerp(1.30, 1.04, stR), lerp(0.32, 0.44, stR)];
      eHintL = [lerp(-0.72, -0.55, stR), lerp(-0.18, 0.02, stR), lerp(0.30, 0.42, stR)];
      gloveRot = [lerp(-0.08, -0.34, stR), 0.08, 0.12];
      headPitch = lerp(-0.12, -0.02, stR);
      hintL = [lerp(-0.45, -0.40, stR), lerp(0.1, 0.25, stR), 1.0];
    }
    if (opts.gaze != null) headYaw = clamp(opts.gaze, -1.05, 1.05);   // 컷오프 오픈 스탠스: 고개만 뒤 흥미로 공을 본다
  } else if (pose === "tag_slide") {
    // 62차: 전 채널 kf → kfS + 0.03 격자 키(TAGSL_*). 스윙을 0.44sp 로 늘리고 손 목표를 도달거리 안으로 당겨 IK 클램프·팔꿈치 174° 고정 제거.
    // 슬라이딩 태그: 송구를 받은 수비수(receive_glove)가 글러브를 낮게 주자 쪽으로 찍어 내렸다 돌아온다 (0.42s)
    //   0.00 receive_glove와 같은 자세 → 0.14~0.30 글러브 강하·힙 0.90→0.72→0.61·상체 0.14→0.55→0.74 숙임 →
    //   0.46 낮게 밀어(handL y 0.56·z 0.71, 힙 0.57, lean 0.80) → 0.62 잠시 유지 → 1.00 receive_glove 복귀
    //   (62차: 내려찍기 정점 0.42→0.46 · 강하 구간 0.00→0.14→0.30 네 키로 나눠 글러브 0.88m 강하를 0.09초→0.19초로)
    const sp = clamp(opts.tag != null ? opts.tag : 0, 0, 1);
    hipY = kfS(sp, TAGSL_HIPY);
    hipZ = kfS(sp, TAGSL_HIPZ);
    lean = kfS(sp, TAGSL_LEAN);
    torsoYaw = kfS(sp, TAGSL_TORSO_YAW);
    hipsYaw = kfS(sp, TAGSL_HIPS_YAW);
    roll = kfS(sp, TAGSL_ROLL);
    footL = kfS(sp, TAGSL_FOOT_L);
    footR = kfS(sp, TAGSL_FOOT_R);
    hintL = kfS(sp, TAGSL_HINT_L);
    hintR = kfS(sp, TAGSL_HINT_R);
    handL = kfS(sp, TAGSL_HAND_L);
    handR = kfS(sp, TAGSL_HAND_R);
    eHintL = kfS(sp, TAGSL_EHINT_L);
    eHintR = kfS(sp, TAGSL_EHINT_R);
    gloveRot = kfS(sp, TAGSL_GLOVE_ROT);
    headPitch = kfS(sp, TAGSL_HEAD_PITCH);
    headYaw = kfS(sp, TAGSL_HEAD_YAW);
    footPitchL = 0; footPitchR = 0; footYawL = 0.12; footYawR = -0.12;
  } else if (pose === "throw_seated") {
    // Iconic infield seated/kneeling throw after a diving knock-down stop (right-handed).
    // sp: 0.00 = end of grass skid → 0.15 gather on knee/hip → 0.45 coil/load → 0.78 arm over the top
    //     → 1.00 3/4-slot release → 1.35 follow-through settle.
    const sp = clamp(opts.arm != null ? opts.arm : 0.5, 0, 1.4);
    // body: pushes up off the dirt onto the right knee with the left foot planted ahead, stands tall to
    // coil, then drives forward over the front leg through the throw
    hipY = kfS(sp, [[0.00, 0.19], [0.10, 0.29], [0.20, 0.37], [0.32, 0.415], [0.45, 0.43], [0.78, 0.42], [1.00, 0.40], [1.35, 0.39]]);
    hipZ = kfS(sp, [[0.00, 0.25], [0.15, 0.10], [0.45, 0.05], [0.78, 0.08], [1.00, 0.10], [1.35, 0.11]]);
    lean = kfS(sp, [[0.00, 1.38], [0.08, 1.05], [0.17, 0.74], [0.30, 0.44], [0.45, 0.24], [0.78, 0.36], [1.00, 0.58], [1.35, 0.62]]);
    roll = kfS(sp, [[0.00, -0.13], [0.15, -0.05], [0.45, -0.12], [0.78, 0.04], [1.00, 0.12], [1.35, 0.14]]);
    torsoYaw = kfS(sp, [[0.00, -0.13], [0.15, -0.05], [0.45, 0.56], [0.78, 0.10], [1.00, -0.40], [1.35, -0.44]]);
    hipsYaw = kfS(sp, [[0.00, -0.05], [0.15, -0.02], [0.45, 0.22], [0.78, 0.04], [1.00, -0.18], [1.35, -0.20]]);
    // legs: right knee down on the dirt (shin back, toes tucked under), left foot swings through and plants flat ahead
    footL = kfS(sp, [[0.0000, [-0.140, 0.140, -0.720]], [0.0271, [-0.140, 0.144, -0.715]], [0.0527, [-0.140, 0.160, -0.685]], [0.0783, [-0.141, 0.192, -0.619]], [0.1039, [-0.142, 0.231, -0.514]], [0.1295, [-0.143, 0.264, -0.380]], [0.1551, [-0.145, 0.273, -0.230]], [0.1807, [-0.147, 0.248, -0.080]], [0.2063, [-0.148, 0.199, 0.054]], [0.2320, [-0.149, 0.148, 0.159]], [0.2576, [-0.150, 0.109, 0.225]], [0.2832, [-0.150, 0.089, 0.255]], [0.3088, [-0.150, 0.085, 0.260]], [0.4500, [-0.150, 0.085, 0.280]], [0.7800, [-0.150, 0.085, 0.300]], [1.0000, [-0.150, 0.085, 0.320]], [1.3500, [-0.150, 0.085, 0.320]]]);
    footR = kfS(sp, [[0.00, [0.16, 0.135, -0.65]], [0.15, [0.17, 0.140, -0.64]], [0.45, [0.17, 0.140, -0.64]], [0.78, [0.17, 0.143, -0.62]], [1.00, [0.17, 0.150, -0.60]], [1.35, [0.17, 0.150, -0.59]]]);
    footPitchL = kfS(sp, [[0.00, 1.18], [0.14, 0.30], [0.24, 0.0], [1.35, 0.0]]);
    footPitchR = kfS(sp, [[0.00, 1.26], [0.15, 1.15], [0.78, 1.2], [1.00, 1.35], [1.35, 1.38]]);
    hintL = kfS(sp, [[0.00, [-0.10, -0.42, 0.25]], [0.15, [-0.14, 0.55, 0.80]], [1.35, [-0.14, 0.55, 0.80]]]);
    hintR = kfS(sp, [[0.00, [0.25, -0.45, 0.35]], [0.15, [0.18, -0.32, 0.62]], [1.35, [0.18, -0.32, 0.62]]]);
    // glove arm: smothers the ball on the dirt → brings it to the belly → points at the target for balance → tucks into the ribs
    handL = kfS(sp, [
      [0.00, [-0.15, 0.165, 1.04]],
      [0.10, [-0.15, 0.20, 0.72]],
      [0.22, [-0.06, 0.40, 0.46]],
      [0.32, [0.00, 0.48, 0.46]],
      [0.45, [-0.24, 0.68, 0.48]],
      [0.78, [-0.28, 0.56, 0.10]],
      [1.00, [-0.34, 0.50, -0.06]],
      [1.35, [-0.36, 0.50, -0.10]]
    ]);
    // throwing arm: pushes off the dirt → takes the ball at the belly → cocks behind the right shoulder
    // → over the top → 3/4-slot release → follow-through across the body
    handR = kfGs(sp, [
      [0.00, [0.33, 0.12, 0.44]],
      [0.08, [0.30, 0.10, 0.36]],
      [0.12, [0.28, 0.19, 0.38]],
      [0.16, [0.23, 0.24, 0.39]],
      [0.26, [0.10, 0.40, 0.44]],
      [0.34, [0.06, 0.52, 0.42]],
      // 60차: 가슴 앞 → 오른 어깨 뒤로 넘어가는 코크 궤적이 어깨 바로 옆을 직선으로 지르며 팔꿈치가 32°까지 접혔다 펴지던 것(저크 8.9만) →
      //   어깨를 축으로 몸 오른쪽 옆을 돌아 올라가는 호(slerp)로 바꿔 팔꿈치가 0.38~0.52m 반경을 유지하게 한다
      [0.360, [0.071, 0.505, 0.407]],
      [0.380, [0.131, 0.435, 0.330]],
      [0.400, [0.254, 0.373, 0.152]],
      [0.420, [0.390, 0.437, -0.079]],
      [0.440, [0.460, 0.622, -0.239]],
      [0.460, [0.460, 0.798, -0.285]],
      [0.480, [0.444, 0.885, -0.282]],
      [0.500, [0.440, 0.900, -0.280]],
      [0.66, [0.40, 1.14, 0.02]],
      [0.90, [0.24, 0.84, 0.72]],
      [1.00, [0.14, 0.72, 0.70]],
      [1.35, [-0.02, 0.54, 0.56]]
    ]);
    eHintL = kfS(sp, [[0.00, [-0.4, 0.3, 0.2]], [0.15, [-0.55, 0.15, -0.05]], [0.45, [-0.8, -0.05, 0.15]], [0.78, [-0.75, -0.2, -0.3]], [1.00, [-0.6, -0.3, -0.5]], [1.35, [-0.6, -0.3, -0.5]]]);
    eHintR = kfS(sp, [[0.00, [0.9, 0.35, -0.15]], [0.15, [0.9, 0.35, -0.2]], [0.45, [0.95, 0.1, -0.45]], [0.78, [0.95, 0.3, -0.25]], [1.00, [0.9, 0.25, -0.25]], [1.35, [0.9, 0.2, -0.3]]]);
    gloveRot = kfS(sp, [[0.00, [-0.95, 0.12, 0.0]], [0.15, [-0.9, 0.15, 0.05]], [0.45, [-0.5, 0.15, 0.1]], [1.00, [-0.35, 0.15, 0.1]], [1.35, [-0.35, 0.15, 0.1]]]);
    headYaw = kfS(sp, [[0.00, -0.06], [0.15, 0.0], [0.45, -0.30], [0.78, 0.0], [1.00, 0.10], [1.35, 0.12]]);
    headPitch = kfS(sp, [[0.00, -0.47], [0.15, -0.30], [0.45, -0.12], [0.78, -0.14], [1.00, -0.18], [1.35, -0.20]]);
    footYawL = 0.10; footYawR = -0.05;
  } else if (pose === "dive") {
    // Realistic 4-phase baseball diving stop matched to KBO full-layout dive frames (ref-vid5 7.4–10.8s):
    // push-off lunge → airborne Superman layout → belly slide with legs kicking up → right-hand push-up → kneel/set.
    // keyframes: 0.00 set → 0.12 push-off → 0.36 airborne → 0.50 touchdown → 0.62 belly slide → 0.64–0.70 legs kick up
    //            → 0.74 skid end → 0.80–0.96 left knee swings through and plants → 1.00 kneel/set
    //            → 1.00–1.35 push up off the knee and stand into the wait_catch glove-up hold with the ball
    //            → 1.55 (dive-catch tag-up only) gather at the chest — identical to throw arm 0 so the tag-up windup starts without a pose snap.
    // 62차: 전 채널 kf → kfS + 0.03 격자 키(위 DIVE_* 테이블). 손·발 목표를 도달거리 안으로 당기고 무릎 힌트를
    //   바깥으로 도는 경로로 다시 써서, 최대신전 클램프에 붙었던 팔꿈치·무릎의 IK 플립(174°→36°, 0.4~0.6m/frame)을 없앴다.
    const dp = clamp(opts.dive != null ? opts.dive : 0.4, 0, 1.55);
    hipY = kfS(dp, DIVE_HIPY);
    hipZ = kfS(dp, DIVE_HIPZ);
    lean = kfS(dp, DIVE_LEAN);
    roll = kfS(dp, DIVE_ROLL);
    torsoYaw = kfS(dp, DIVE_TORSO_YAW);
    hipsYaw = torsoYaw * 0.35;
    footL = kfS(dp, DIVE_FOOT_L);
    footR = kfS(dp, DIVE_FOOT_R);
    footPitchL = kfS(dp, DIVE_FOOT_PITCH_L);
    footPitchR = kfS(dp, DIVE_FOOT_PITCH_R);
    hintL = kfS(dp, DIVE_HINT_L);
    hintR = kfS(dp, DIVE_HINT_R);
    handL = kfS(dp, DIVE_HAND_L);
    handR = kfS(dp, DIVE_HAND_R);
    eHintL = kfS(dp, DIVE_EHINT_L);
    eHintR = kfS(dp, DIVE_EHINT_R);
    headPitch = kfS(dp, DIVE_HEAD_PITCH);
    headYaw = kfS(dp, DIVE_HEAD_YAW);
    gloveRot = kfS(dp, DIVE_GLOVE_ROT);
    footYawL = kfS(dp, DIVE_FOOT_YAW_L);
    footYawR = kfS(dp, DIVE_FOOT_YAW_R);
    if (opts.tagUp && dp > 1.10) {
      // tag-up throw coming: rise straight from the push-up into the chest gather (1.55) instead of raising the
      // glove over the head for the wait_catch hold first — no hump, and the pose still lands exactly on throw arm 0
      // 62차: 하드코딩 lerp 대신 — 1.10→1.20 은 기본 곡선, 그 뒤는 태그업 전용 kfS 경로(DIVE_TAGUP_*), 블렌드 가중 smooth(1.10,1.20) 양끝 기울기 0 → C1.
      const wT = smooth(1.10, 1.20, dp);
      if (wT > 0) {
        const tL = kfS(dp, DIVE_TAGUP_HL), tR = kfS(dp, DIVE_TAGUP_HR), tG = kfS(dp, DIVE_TAGUP_GR);
        const tHP = kfS(dp, DIVE_TAGUP_HP), tHY = kfS(dp, DIVE_TAGUP_HY);
        handL = [lerp(handL[0], tL[0], wT), lerp(handL[1], tL[1], wT), lerp(handL[2], tL[2], wT)];
        handR = [lerp(handR[0], tR[0], wT), lerp(handR[1], tR[1], wT), lerp(handR[2], tR[2], wT)];
        gloveRot = [lerp(gloveRot[0], tG[0], wT), lerp(gloveRot[1], tG[1], wT), lerp(gloveRot[2], tG[2], wT)];
        headPitch = lerp(headPitch, tHP, wT);
        headYaw = lerp(headYaw, tHY, wT);
      }
    } else if (opts.diveReady && dp > 1.00) {
      // RTTS 땅볼 다이빙 포구·미처리 기상: 글러브를 하늘로 올리는 1.35 대신 가슴 높이 ready 자세로 마무리해
      // 기상이 끝나는 순간 hold/ready·송구 윈드업 자세로 자연스럽게 이어진다 (튀는 팝 없음)
      // 62차: 손·글러브·머리도 1.00 고정값이 아니라 현재 dp 값에서 블렌드(양끝 기울기 0 → C1)
      const rr = smooth(1.02, 1.35, dp);
      const readyH = [-0.17, 0.86, 0.36], readyR = [0.20, 0.90, 0.26], readyG = [-0.45, 0.15, 0.1];
      handL = [lerp(handL[0], readyH[0], rr), lerp(handL[1], readyH[1], rr), lerp(handL[2], readyH[2], rr)];
      handR = [lerp(handR[0], readyR[0], rr), lerp(handR[1], readyR[1], rr), lerp(handR[2], readyR[2], rr)];
      gloveRot = [lerp(gloveRot[0], readyG[0], rr), lerp(gloveRot[1], readyG[1], rr), lerp(gloveRot[2], readyG[2], rr)];
      headPitch = lerp(headPitch, -0.04, rr);
      hipY = lerp(hipY, 0.85, rr); lean = lerp(lean, 0.30, rr); hipZ = lerp(hipZ, 0.02, rr);
      footL = lerpArr(footL, [-0.16, 0.085, 0.08], rr); footR = lerpArr(footR, [0.16, 0.085, 0.0], rr);
      eHintL = lerpArr(eHintL, [-0.9, -0.2, -0.5], rr); eHintR = lerpArr(eHintR, [0.9, -0.2, -0.5], rr);
    }
  } else if (pose === "slide") {
    // 클래식 피트퍼스트 4자(figure-4) 슬라이딩 (2루 슬라이딩):
    //   0.00 전력질주 끝 진입 → 0.28 착지/낮은 힙 → 0.72 베이스 향해 쭉 미끄러짐 → 1.00 베이스 터치 정지
    // 몸은 힙을 원점에 두고 만든 뒤 `shift`로 뒤로 밀어, 루트(주자 좌표)가 2루에 닿을 때 리드 레그 발이 베이스에 닿게 한다.
    // 63차: 전 채널 kf(키마다 기울기 0 → 멈칫) → kfS(PCHIP) + 중간 키. 실제 2루 슬라이딩은 베이스 3.8m 를 0.31~0.36초에 지나가
    //   한 키 구간이 2~3프레임이라 kf 의 '키마다 정지'가 프레임 저크로 드러났다(0.5초 26,533 · 실속도 0.31초 39,896).
    const sp = clamp(opts.slide != null ? opts.slide : 0.6, 0, 1.0);
    hipY = kfS(sp, [[0.00, 0.70], [0.08, 0.575], [0.16, 0.445], [0.24, 0.34], [0.32, 0.29], [0.42, 0.268], [0.55, 0.257], [0.72, 0.25], [1.00, 0.24]]);
    hipZ = kfS(sp, [[0.00, 0.02], [0.28, 0.02], [0.72, 0.03], [1.00, 0.02]]);
    lean = kfS(sp, [[0.00, 0.28], [0.14, 0.10], [0.28, -0.30], [0.45, -0.56], [0.72, -0.71], [1.00, -0.78]]);
    torsoYaw = kfS(sp, [[0.00, 0.10], [0.28, -0.08], [1.00, -0.14]]);
    roll = kfS(sp, [[0.00, 0.0], [0.28, -0.06], [1.00, -0.10]]);
    // 왼다리(리드 레그): 베이스를 향해 앞으로 쭉 뻗고 발끝을 위로 든다
    footL = kfS(sp, [
      [0.00, [-0.10, 0.22, 0.30]],
      [0.14, [-0.10, 0.17, 0.46]],
      [0.28, [-0.10, 0.145, 0.58]],
      [0.72, [-0.10, 0.14, 0.71]],
      [1.00, [-0.10, 0.145, 0.72]]
    ]);
    // 오른다리(트레일 레그): 왼 허벅지 아래로 접고 무릎을 바깥으로 벌린 4자 형태
    footR = kfS(sp, [
      [0.00, [0.12, 0.16, -0.26]],
      [0.14, [0.14, 0.16, -0.12]],
      [0.28, [0.18, 0.15, 0.00]],
      [0.72, [0.18, 0.155, 0.02]],
      [1.00, [0.18, 0.155, 0.02]]
    ]);
    footPitchL = kfS(sp, [[0.00, 0.25], [0.14, -0.05], [0.28, -0.30], [1.00, -0.36]]);
    footPitchR = kfS(sp, [[0.00, 0.30], [0.28, 0.26], [1.00, 0.22]]);
    footYawL = kfS(sp, [[0.00, 0.06], [1.00, -0.10]]);
    footYawR = kfS(sp, [[0.00, -0.06], [1.00, -0.45]]);
    // 63차: 무릎 힌트(폴)는 단위벡터로 정규화해 보간 후 다시 정규화 — 키 길이 차이(1.035 vs 0.888)가 방향을 휘게 하지 않게.
    //   방향 회전량을 0.00→0.18→0.36→0.72 로 고르게 나눠 트레일 무릎이 바깥으로 도는 각속도가 한 구간에 몰리지 않게 한다
    hintL = norm3(kfS(sp, [[0.00, [-0.215, 0.147, 0.965]], [0.20, [-0.20, 0.53, 0.824]], [0.40, [-0.17, 0.80, 0.575]], [1.00, [-0.14, 0.85, 0.507]]]));
    hintR = norm3(kfS(sp, [[0.00, [0.213, 0.145, 0.966]], [0.18, [0.60, 0.14, 0.787]], [0.36, [0.925, 0.10, 0.366]], [0.60, [1.0, 0.04, 0.21]], [1.00, [1.0, 0.02, 0.199]]]));
    // 양팔: 어깨에서 바깥·아래·뒤로 뻗은 V자(뒤로 젖힌) 슬라이딩 균형 자세 (글러브는 showGlove:false로 숨김)
    //   기존엔 손을 어깨 가까이에 두고 팔꿈치 힌트를 옆으로 크게 벌려, 팔꿈치가 꺾인 채
    //   전완이 아래로 축 늘어진 막대처럼 보였다. 어깨 기준 방향으로 목표를 잡아 팔을 거의 펴고
    //   (도달거리 0.53~0.545m / 팔 길이 0.30+0.27m), 팔꿈치는 뒤쪽으로 살짝 굽힌다.
    //   손은 바닥에 닿기 직전(손 중심 y≈0.08~0.24m)까지 낮게 내려가고, 시작 순간엔 옆으로 벌려 균형을 잡는다.
    const slLat = kfS(sp, [[0.00, 0.46], [0.14, 0.46], [0.28, 0.44], [0.72, 0.42], [1.00, 0.43]]);
    const slDown = kfS(sp, [[0.00, 0.86], [0.14, 0.85], [0.28, 0.85], [0.72, 0.87], [1.00, 0.86]]);
    const slBack = kfS(sp, [[0.00, 0.00], [0.14, -0.18], [0.28, -0.28], [0.72, -0.25], [1.00, -0.22]]);
    const slReach = kfS(sp, [[0.00, 0.545], [0.14, 0.535], [0.28, 0.530], [0.72, 0.535], [1.00, 0.535]]);
    const slDir = norm3([slLat, -slDown, slBack]);
    eHintL = norm3([-0.32, -0.18, -0.93]);
    eHintR = norm3([0.32, -0.18, -0.93]);
    headYaw = 0;
    headPitch = kfS(sp, [[0.00, -0.06], [0.28, 0.14], [0.72, 0.34], [1.00, 0.30]]);
    hipsYaw = torsoYaw * 0.45;
    const shift = kfS(sp, [[0.00, 0.0], [0.14, -0.14], [0.28, -0.30], [0.72, -0.56], [1.00, -0.62]]);
    hipZ += shift;
    footL = [footL[0], footL[1], footL[2] + shift];
    footR = [footR[0], footR[1], footR[2] + shift];
    hintL = hintL.slice(); hintR = hintR.slice();
    // 베이스 터치 후 잠시 유지했다가 0.25초에 걸쳐 서 있는 idle 자세로 부드럽게 기립(rw)
    // 63차: ① 몸통·다리를 먼저 섞고(eR = 5차 smoother) ② 진입(run 스냅샷) 블렌드도 몸통에 먼저 적용한 뒤
    //   ③ 어깨는 그 최종 몸통에서 계산하고 ④ 팔은 '어깨 기준 상대 벡터'를 방향·길이로 나눠 블렌드한다.
    //   (기존: 기립 전 어깨로 계산한 슬라이드 손을 idle 손과 직선 lerp → 중간 프레임에서 어깨→손이 0.568m 를 넘어
    //    팔꿈치가 172.7° 로 클램프됐다 풀리는 스파이크 — 저크 24,486. 진입도 직선 보간이라 손이 어깨 앞을 지나며
    //    팔꿈치가 51°까지 접혔다 다시 펴지는 접힘 한 번 — 저크 37,458)
    const rw = clamp(opts.rise != null ? opts.rise : 0, 0, 1);
    const eR = smoother(0, 1, rw);
    const iFL = [-0.125, 0.085, 0.03], iFR = [0.125, 0.085, 0.03];
    const iHL = [-0.27, 0.86, 0.09], iHR = [0.27, 0.86, 0.11];
    const iEL = [-0.8, -0.4, -0.5], iER = [0.8, -0.4, -0.5], iHLn = [-0.45, 0.1, 1.0], iHRn = [0.45, 0.1, 1.0];
    // idle 자세의 어깨 좌표(poseTorso 유도 그대로의 상수: hipY 0.94 · lean 0.09 · roll·torsoYaw·hipsYaw 0)
    const sIL = [-0.170, 1.40014, 0.04150], sIR = [0.170, 1.40014, 0.04150];
    const hasRun = !!(opts.slideRun && opts.slideEntry != null && opts.slideEntry < 1);
    const wRun = hasRun ? 1 - smooth(0, 1, clamp(opts.slideEntry, 0, 1)) : 0;   // 1 = 달리기 자세 · 0 = 순수 슬라이딩
    if (rw > 0) {
      hipY = lerp(hipY, 0.94, eR); hipZ = lerp(hipZ, 0, eR); lean = lerp(lean, 0.09, eR);
      torsoYaw = lerp(torsoYaw, 0, eR); hipsYaw = torsoYaw * 0.45; roll = lerp(roll, 0, eR);
      for (let k = 0; k < 3; k++) {
        footL[k] = lerp(footL[k], iFL[k], eR); footR[k] = lerp(footR[k], iFR[k], eR);
        eHintL[k] = lerp(eHintL[k], iEL[k], eR); eHintR[k] = lerp(eHintR[k], iER[k], eR);
        hintL[k] = lerp(hintL[k], iHLn[k], eR); hintR[k] = lerp(hintR[k], iHRn[k], eR);
      }
      footPitchL = lerp(footPitchL, 0, eR); footPitchR = lerp(footPitchR, 0, eR);
      footYawL = lerp(footYawL, 0.12, eR); footYawR = lerp(footYawR, -0.12, eR);
      headPitch = lerp(headPitch, -0.04, eR);
    }
    if (wRun > 0) {
      const R = opts.slideRun;
      hipY = lerp(hipY, R.hipY, wRun); hipZ = lerp(hipZ, R.hipZ, wRun); lean = lerp(lean, R.lean, wRun);
      torsoYaw = lerp(torsoYaw, R.torsoYaw, wRun); hipsYaw = lerp(hipsYaw, R.hipsYaw, wRun); roll = lerp(roll, R.roll, wRun);
      for (let k = 0; k < 3; k++) {
        footL[k] = lerp(footL[k], R.footL[k], wRun); footR[k] = lerp(footR[k], R.footR[k], wRun);
        hintL[k] = lerp(hintL[k], R.hintL[k], wRun); hintR[k] = lerp(hintR[k], R.hintR[k], wRun);
        eHintL[k] = lerp(eHintL[k], R.eHintL[k], wRun); eHintR[k] = lerp(eHintR[k], R.eHintR[k], wRun);
      }
      footPitchL = lerp(footPitchL, R.footPitchL, wRun); footPitchR = lerp(footPitchR, R.footPitchR, wRun);
      footYawL = lerp(footYawL, R.footYawL, wRun); footYawR = lerp(footYawR, R.footYawR, wRun);
      headYaw = lerp(headYaw, R.headYaw, wRun); headPitch = lerp(headPitch, R.headPitch, wRun);
    }
    // 현재(블렌드 후) 슬라이드 자세의 어깨 위치 — 양손은 이 어깨 기준 상대 벡터로 배치한다
    poseTorso(rig, 0, hipY, hipZ, torsoYaw, lean, roll, hipsYaw);
    let relL = [-slDir[0] * slReach, slDir[1] * slReach, slDir[2] * slReach];
    let relR = [slDir[0] * slReach, slDir[1] * slReach, slDir[2] * slReach];
    if (rw > 0) {
      // 어깨 기준 상대 벡터를 선형 블렌드 — 두 끝(슬라이드 0.535m · idle 0.551m)의 볼록 결합이라
      //   도달거리가 최대신전(0.5688)을 넘지 않는다
      relL = [lerp(relL[0], iHL[0] - sIL[0], eR), lerp(relL[1], iHL[1] - sIL[1], eR), lerp(relL[2], iHL[2] - sIL[2], eR)];
      relR = [lerp(relR[0], iHR[0] - sIR[0], eR), lerp(relR[1], iHR[1] - sIR[1], eR), lerp(relR[2], iHR[2] - sIR[2], eR)];
    }
    if (wRun > 0) {
      // 달리기 스냅샷의 어깨(별도 poseTorso 계산)에서 본 손까지의 상대 벡터 — 방향은 lerp+정규화, 길이는 lerp
      //   (직선 보간은 두 손 사이 현이 어깨 쪽으로 들어와 팔꿈치가 접혔다 펴지는 '접힘'을 만든다)
      const R = opts.slideRun;
      poseTorso(rig, 0, R.hipY, R.hipZ, R.torsoYaw, R.lean, R.roll, R.hipsYaw);
      const rl = [R.handL[0] - rig.shL.x, R.handL[1] - rig.shL.y, R.handL[2] - rig.shL.z];
      const rr = [R.handR[0] - rig.shR.x, R.handR[1] - rig.shR.y, R.handR[2] - rig.shR.z];
      poseTorso(rig, 0, hipY, hipZ, torsoYaw, lean, roll, hipsYaw);
      for (let si = 0; si < 2; si++) {
        const a = si === 0 ? rl : rr, b = si === 0 ? relL : relR;
        const la = Math.hypot(a[0], a[1], a[2]) || 1e-6, lb = Math.hypot(b[0], b[1], b[2]) || 1e-6;
        const dx = a[0] / la * wRun + b[0] / lb * (1 - wRun), dy = a[1] / la * wRun + b[1] / lb * (1 - wRun), dz = a[2] / la * wRun + b[2] / lb * (1 - wRun);
        const dl = Math.hypot(dx, dy, dz) || 1e-6, ln = la * wRun + lb * (1 - wRun);
        const out = [dx / dl * ln, dy / dl * ln, dz / dl * ln];
        if (si === 0) relL = out; else relR = out;
      }
    }
    handL = [rig.shL.x + relL[0], rig.shL.y + relL[1], rig.shL.z + relL[2]];
    handR = [rig.shR.x + relR[0], rig.shR.y + relR[1], rig.shR.z + relR[2]];
  }

  // ── 92차: 관성 기울기 적용 — fade 전에 더해 자세 전환 블렌드가 관성까지 함께 섞는다 ──
  if (momLean !== 0 || momRoll !== 0) { lean += momLean; roll += momRoll; }

  // 팔로스루 종료 후 다음 자세로의 cross-fade (opts.fadeFrom = 직전 팔로스루 로컬 포즈 스냅샷, opts.fadeW 0→1)
  if (opts.fadeFrom && opts.fadeW < 1) {
    const w = 1 - smooth(0, 1, clamp(opts.fadeW, 0, 1));
    const P = opts.fadeFrom;
    hipY = lerp(hipY, P.hipY, w); hipZ = lerp(hipZ, P.hipZ, w); lean = lerp(lean, P.lean, w);
    torsoYaw = lerp(torsoYaw, P.torsoYaw, w); hipsYaw = lerp(hipsYaw, P.hipsYaw, w); roll = lerp(roll, P.roll, w);
    for (let k = 0; k < 3; k++) {
      handL[k] = lerp(handL[k], P.handL[k], w); handR[k] = lerp(handR[k], P.handR[k], w);
      eHintL[k] = lerp(eHintL[k], P.eHintL[k], w); eHintR[k] = lerp(eHintR[k], P.eHintR[k], w);
      gloveRot[k] = lerp(gloveRot[k], P.gloveRot[k], w);
    }
    // 17차: 달리기 중(run) cross-fade에서는 하체(발·무릎힌트)를 스냅샷에 붙잡지 않는다 — 상체·팔만 부드럽게 이어 주고
    //   다리는 새 달리기 사이클을 그대로 돌린다(fadeLegs === false). → 다리가 얼어붙은 채 미끄러지는 프레임 0
    if (opts.fadeLegs !== false) {
      for (let k = 0; k < 3; k++) {
        footL[k] = lerp(footL[k], P.footL[k], w); footR[k] = lerp(footR[k], P.footR[k], w);
        hintL[k] = lerp(hintL[k], P.hintL[k], w); hintR[k] = lerp(hintR[k], P.hintR[k], w);
      }
      footPitchL = lerp(footPitchL, P.footPitchL, w); footPitchR = lerp(footPitchR, P.footPitchR, w);
      footYawL = lerp(footYawL, P.footYawL, w); footYawR = lerp(footYawR, P.footYawR, w);
    }
    headYaw = lerp(headYaw, P.headYaw, w); headPitch = lerp(headPitch, P.headPitch, w);
  }
  hipsYaw = clamp(hipsYaw, torsoYaw - hipSepLim, torsoYaw + hipSepLim);
  // 로컬 포즈 스냅샷(다음 프레임 ground_throw 진입 블렌드용) — run/ready_field → scoop 스냅 방지
  rig._localPose = { hipY: hipY, hipZ: hipZ, lean: lean, torsoYaw: torsoYaw, hipsYaw: hipsYaw, roll: roll,
    footL: footL.slice(), footR: footR.slice(), footPitchL: footPitchL, footPitchR: footPitchR, footYawL: footYawL, footYawR: footYawR,
    hintL: hintL.slice(), hintR: hintR.slice(), handL: handL.slice(), handR: handR.slice(),
    eHintL: eHintL.slice(), eHintR: eHintR.slice(), gloveRot: gloveRot.slice(), headYaw: headYaw, headPitch: headPitch };
  poseTorso(rig, 0, hipY, hipZ, torsoYaw, lean, roll, hipsYaw);
  poseHeadNeck(rig, rig.neckBase.x + 0.02 * Math.sin(headYaw), rig.neckBase.y + 0.135, rig.neckBase.z + 0.035, headYaw, headPitch, 0);
  poseHipsAndLegs(rig, 0, hipY - 0.02, hipZ, hipsYaw, footL, footR, hintL[0], hintL[1], hintL[2], hintR[0], hintR[1], hintR[2], footYawL, footYawR, footPitchL, footPitchR, 0.088);
  poseArm(rig, -1, rig.shL.x, rig.shL.y, rig.shL.z, handL[0], handL[1], handL[2], eHintL[0], eHintL[1], eHintL[2]);
  poseArm(rig, 1, rig.shR.x, rig.shR.y, rig.shR.z, handR[0], handR[1], handR[2], eHintR[0], eHintR[1], eHintR[2]);
  if (rig.glove) {
    if (opts.showGlove === false) hideGlove(rig);
    else placeGlove(rig, handL[0], handL[1] - 0.01, handL[2] + 0.03, gloveRot[0] + torsoYaw, gloveRot[1], gloveRot[2]);
    // 글러브를 낀 왼손은 글러브 뒤쪽으로 살색 손이 뚫고 나와 '공이 글러브에 붙어 있는' 것처럼 보인다 — 글러브 표시 중엔 왼손 메쉬를 숨긴다
    if (rig.armL && rig.armL.hand) rig.armL.hand.visible = (opts.showGlove === false);
  }
  rig.handLocalL = handL; rig.handLocalR = handR;
}
