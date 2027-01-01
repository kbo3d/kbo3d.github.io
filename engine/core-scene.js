/**
 * engine/core-scene.js — Three.js 씬 기반: 파티클, 렌더러/씬/카메라 상태(T3·renderer·scene·camera3),
 *   캔버스 절차 텍스처(잔디·담장·관중석·스코어보드 등), 구장(광주-기아 챔피언스 필드 + 19차 KBO 10개 홈구장 프리셋) 지오메트리·펜스·조명
 *   · 주요 진입점: setupScene/initEngine(→ quality-boot.js) · buildSkyAndLights/buildFieldAndStadium/setStadium/setQuickStadium ·
 *     updateScoreboard3D · spawnParticles/spawnHitSparks/spawnSlideDust/spawnWallDust
 * · 의존성: vendor/three.min.js(window.THREE → T3), engine/app-shell.js, data/kbo-stadiums.js(KBO_STADIUMS).
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Particles
// ─────────────────────────────────────────────────────────────
let hitStop = 0;
const particles = [];
// 32차: 호출부에서 스파크/화이트 글로우 파티클을 쓰지 않도록 인자 방어(흙·잔디 먼지 등 무광 파티클은 기존 그대로)
function spawnParticles(x, y, z, color, count) {
  count = Math.max(1, Math.round(count * ((typeof perf !== "undefined" && perf.particleK) || 1)));
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, sp = 2 + Math.random() * 7;
    particles.push({ x: x, y: y, z: z, vx: Math.cos(a) * sp, vy: 2 + Math.random() * 6, vz: Math.sin(a) * sp, life: 1, color: color, grav: 0.5, size: 0.06 });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
}
// ── 슬라이딩 흙먼지: 흙 위에 낮게 깔려 퍼지다가 사라지는 먼지 퍼프 ──
//   기존 spawnParticles(vy 2~8m/s·grav 0.5)는 슬라이딩 때 최고 6.5m까지 공중으로 튀어 올라
//   슬라이딩과 어울리지 않았다. 위로는 0.25~1.0m/s만, 수평은 진행 방향 + 좌우로 퍼지고 drag로 멈추며,
//   바닥(0.03m)에 깔려 0.4~0.5초 동안 옅어지며 사라진다. 시각 전용 결정적 난수(slideDustRng)를 써서
//   게임플레이의 Math.random 흐름을 건드리지 않는다.
const slideDustRng = mulberry32(9137);
// 무광 흙먼지 퍼프의 per-particle 베이지 틴트(텍스처의 황토/베이지 톤에 곱해지는 밝기 배율 — 흰색에 가까울수록 텍스처 색 그대로)
const SLIDE_DUST_TINTS = ["#ffffff", "#fff7ea", "#f9eedb", "#f3e3ca"];
function spawnSlideDust(x, z, dirX, dirZ, count) {
  count = Math.max(2, Math.round(count * ((typeof perf !== "undefined" && perf.particleK) || 1)));
  for (let i = 0; i < count; i++) {
    const a = slideDustRng() * TAU, sp = 0.5 + slideDustRng() * 1.5;
    const along = 0.35 + slideDustRng() * 0.95;
    particles.push({
      x: x + (slideDustRng() - 0.5) * 0.6, y: 0.05 + slideDustRng() * 0.09, z: z + (slideDustRng() - 0.5) * 0.6,
      vx: Math.cos(a) * sp + dirX * along, vz: Math.sin(a) * sp + dirZ * along,
      vy: 0.22 + slideDustRng() * 0.62,
      life: 1, decay: 1.55 + slideDustRng() * 0.45, grav: 0.22, drag: 2.4, floor: 0.03,
      color: SLIDE_DUST_TINTS[Math.floor(slideDustRng() * SLIDE_DUST_TINTS.length)], size: 0.09, dust: true
    });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
}
// ── 담장 직격 임팩트: 펜스에 맞은 지점에서 무광 먼지 퍼프(기존 dust 파티클 재사용)가 튕겨 나오는 방향으로 퍼진다 ──
//   시각 전용 결정적 난수(wallDustRng)를 써서 게임플레이 Math.random 흐름을 건드리지 않는다(기존 골드 스파크 spawnParticles는 그대로).
const wallDustRng = mulberry32(4517);
const WALL_DUST_TINTS = ["#ffffff", "#f4efe6", "#e7dfd1", "#d9d0c0"];
function spawnWallDust(x, y, z, nx, nz, count) {
  // 펜스 반동: 에어 직격 6cm / 원바운드 4.5cm — 결정적 시간 함수(난수 소비 0)
  fenceShake = { t: 0, ang: Math.atan2(x, z), amp: count >= 12 ? 0.06 : 0.045 };
  count = Math.max(3, Math.round(count * ((typeof perf !== "undefined" && perf.particleK) || 1)));
  for (let i = 0; i < count; i++) {
    const a = wallDustRng() * TAU, sp = 0.45 + wallDustRng() * 1.7;
    const along = 0.45 + wallDustRng() * 1.5;     // 반동 방향(-법선)으로 퍼지는 속도
    const off = 0.06 + wallDustRng() * 0.22;      // 벽면 안쪽(필드 쪽)에서 시작
    particles.push({
      x: x - nx * off, y: Math.max(0.16, y + (wallDustRng() - 0.5) * 0.42), z: z - nz * off,
      vx: Math.cos(a) * sp - nx * along, vz: Math.sin(a) * sp - nz * along,
      vy: -0.12 + wallDustRng() * 0.9,
      life: 1, decay: 1.5 + wallDustRng() * 0.55, grav: 0.26, drag: 2.3, floor: 0.05,
      color: WALL_DUST_TINTS[Math.floor(wallDustRng() * WALL_DUST_TINTS.length)], size: 0.085, dust: true
    });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy += GRAV * (p.grav || 0.5) * dt;
    if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; }
    if (p.y < (p.floor || 0.05)) p.y = p.floor || 0.05;
    p.life -= dt * (p.decay || 1.05);
    if (p.life <= 0) particles.splice(i, 1);
  }
}
// ── contact spark streaks: 32차 제거 — 사용자 "스파크 같은거 없애" ──
//   타격 임팩트·포구 순간 튀던 흰 스파크 선(LineSegments)을 더 이상 만들지 않는다. 함수는 호환용으로 남기고 항상 빈 목록.
function spawnHitSparks(b, params, tier) {
  if (ENG.sparkList && ENG.sparkList.length) ENG.sparkList.length = 0;   // 나머지가 있어도 즉시 비운다
}
function updateHitSparks(dt) {
  const list = ENG.sparkList; if (list && list.length) list.length = 0;   // 스파크 0 — 남은 조각도 즉시 제거
}

// ═════════════════════════════════════════════════════════════════
//  WEBGL 3D ENGINE — Three.js r128 (bundled locally at three.min.js → 100% offline)
//  World axes match the physics: +x = 1루 쪽(우익수), +y = 위, +z = 홈플레이트 → 중견수
// ═════════════════════════════════════════════════════════════════
const T3 = window.THREE || null;
let renderer = null, scene = null, camera3 = null, sunLight = null, maxAniso = 4;
let engineOK = false;
const _V1 = T3 ? new T3.Vector3() : null, _V2 = T3 ? new T3.Vector3() : null;
const _V3 = T3 ? new T3.Vector3() : null, _V4 = T3 ? new T3.Vector3() : null;
const _V5 = T3 ? new T3.Vector3() : null, _V6 = T3 ? new T3.Vector3() : null, _V7 = T3 ? new T3.Vector3() : null;
const _Q1 = T3 ? new T3.Quaternion() : null, _Q2 = T3 ? new T3.Quaternion() : null;
const _bSpinQ = T3 ? new T3.Quaternion() : null, _bSpinAxis = T3 ? new T3.Vector3() : null;   // 타구 스핀: 공 메시 회전(쿼터니언 누적)용
const UPV = T3 ? new T3.Vector3(0, 1, 0) : null;
let worldGroup = null; // mirrored X group: real right-handed ballpark (1B on the right from home view)

// ── 19차: KBO 10개 홈구장 프리셋 전환 상태 ─────────────────────────
//   stadiumRoot = 현재 구장(필드+스탠드+전광판+조명) 전용 하위 그룹. 교체 시 통째로 remove + GPU 리소스 dispose 후 재건한다.
//   currentStadiumId = 지금 화면에 적용된 구장 / quickStadiumId = '바로 한 판'·설정에서 고른 구장(기본 광주-기아 챔피언스 필드)
const STADIUM_LS_KEY = "baseball3d_v26_stadium";
let stadiumRoot = null;
let currentStadiumId = "gwangju-kia";
let quickStadiumId = "gwangju-kia";
let stadiumTexPool = null;        // 구장 빌드 중 toTexture 로 만든 텍스처 목록(원본 dirtTile 처럼 재질에 직접 안 붙은 것까지 dispose)
let scoreboardGeneralPreset = null;   // null = KIA 원본 전광판 페인터 / preset = 19차 범용 전광판 페인터
(function () {
  try {
    const s0 = localStorage.getItem(STADIUM_LS_KEY);
    if (s0 && typeof KBO_STADIUM_BY_ID !== "undefined" && KBO_STADIUM_BY_ID[s0]) { quickStadiumId = s0; currentStadiumId = s0; }
  } catch (e) {}
})();
function hexColorOf(hex, fallback) {
  // "#rrggbb" → [r,g,b] 0..255 (형식이 어긋나면 fallback)
  const m = /^#?([0-9a-fA-F]{6})$/.exec(String(hex || ""));
  if (!m) return fallback || [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hexToCss(rgb) {
  function h(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }
  return "#" + h(rgb[0]) + h(rgb[1]) + h(rgb[2]);
}
function hexMix(a, b, t) {
  const A = hexColorOf(a), B = hexColorOf(b);
  return hexToCss([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}
function hexShade(hex, k) {   // k<0 어둡게, k>0 밝게
  return k < 0 ? hexMix(hex, "#000000", -k) : hexMix(hex, "#ffffff", k);
}

// ── small deterministic RNG so procedural textures are stable ──
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mkCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
// System stack that exists offline on phones/desktop (no webfonts). Condensed look comes from
// drawing text through a measured horizontal scale so it NEVER overflows its box.
const FONT_STACK = "'Arial Narrow', 'Liberation Sans Narrow', 'Helvetica Neue', 'Liberation Sans', Arial, 'Noto Sans CJK KR', sans-serif";
function fitFontPx(text, weight, size, fontStack) { return weight + " " + size + "px " + (fontStack || FONT_STACK); }
// Draw text centred in a box of max width `maxW` (canvas px). Shrinks horizontally (or vertically
// when size is auto) so the rendered glyphs always stay inside the box — no bleed into neighbours.
function drawFit(g, text, cx, cy, maxW, size, opts) {
  opts = opts || {};
  const weight = opts.weight || 800;
  const condense = opts.condense == null ? 1 : opts.condense;
  g.save();
  g.font = fitFontPx(text, weight, size);
  g.textAlign = opts.align || "center"; g.textBaseline = opts.baseline || "middle";
  const m = Math.max(1, g.measureText(text).width);
  const avail = maxW / Math.max(0.05, condense);
  let sx = Math.min(1.0, avail / m);
  let sy = 1;
  if (opts.fit === "both" && m > avail) { sy = sx; sx = 1; }
  g.translate(cx, cy);
  g.scale(sx * condense, sy);
  if (opts.shadow) { g.shadowColor = opts.shadow; g.shadowBlur = opts.shadowBlur || 6; g.shadowOffsetY = opts.shadowY || 2; }
  if (opts.stroke) { g.lineJoin = "round"; g.lineWidth = opts.strokeW || 5; g.strokeStyle = opts.stroke; g.strokeText(text, 0, 0); }
  g.fillStyle = opts.fill || "#ffffff";
  g.fillText(text, 0, 0);
  g.restore();
  return m * sx * condense;
}
function toTexture(canvas, opts) {
  opts = opts || {};
  const t = new T3.CanvasTexture(canvas);
  t.encoding = T3.sRGBEncoding;
  t.anisotropy = Math.min(8, maxAniso);
  if (opts.repeat) {
    t.wrapS = T3.RepeatWrapping; t.wrapT = T3.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  t.needsUpdate = true;
  if (stadiumTexPool) stadiumTexPool.push(t);   // 19차: 구장 교체 시 텍스처 누수 0 — 빌드 중 생성분 전부 추적
  return t;
}

// ─────────────────────────────────────────────────────────────
// Procedural textures (all painted on canvas → no network needed)
// ─────────────────────────────────────────────────────────────
const FT = { x0: -80, x1: 80, z0: -30, z1: 130, S: 2048 }; // field texture world rect

function paintFieldTexture(preset) {
  const _kia = !preset || preset.id === "gwangju-kia";
  const _pc = preset ? preset.colors : null;
  // 19차: 구장별 잔디·흙·워닝트랙 팔레트 (KIA 는 기존 값 그대로 100% 보존)
  const TURF_A = _kia ? "#0f4522" : hexShade(_pc.grass, -0.30);
  const TURF_B = _kia ? "#1e6b37" : hexShade(_pc.grass, 0.06);
  const TRACK = _kia ? "#7a5532" : hexMix(_pc.dirt, "#23150a", 0.48);
  const LOGO_TXT = _kia ? "LIONS" : (preset.wordmark || "KBO");
  const S = FT.S, c = mkCanvas(S, S), g = c.getContext("2d");
  const wx = (x) => (x - FT.x0) / (FT.x1 - FT.x0) * S;
  const wz = (z) => (z - FT.z0) / (FT.z1 - FT.z0) * S;
  const k = S / (FT.x1 - FT.x0); // px per metre (12.8)
  const rnd = mulberry32(7731);
  // base turf
  g.fillStyle = TURF_A; g.fillRect(0, 0, S, S);
  // mowed checkerboard (7m squares rotated 45°, classic manicured KBO outfield)
  g.save();
  g.translate(wx(0), wz(0));
  g.rotate(Math.PI / 4);
  const cw = 7 * k;
  for (let i = -24; i < 24; i++) {
    for (let j = -24; j < 24; j++) {
      if (((i + j) & 1) === 0) continue;
      g.fillStyle = TURF_B;
      g.fillRect(i * cw, j * cw, cw + 0.5, cw + 0.5);
    }
  }
  g.restore();
  // grass grain
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * S, y = rnd() * S, a = 0.035 + rnd() * 0.045;
    g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255," + a + ")" : "rgba(0,0,0," + (a + 0.02) + ")";
    g.fillRect(x, y, 2, 2);
  }
  // outfield logo (subtle mowed pattern in centre field)
  g.save();
  g.translate(wx(0), wz(74));
  g.font = "900 " + Math.round(15 * k) + "px Jua, Pretendard, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "rgba(255,255,255,0.10)";
  g.fillText(LOGO_TXT, 0, 0);
  g.restore();
  // warning track (brown ring just inside the fence, -45°..+45°) + dirt warning strip in foul ground
  const cx = wx(0), cy = wz(0);
  g.save();
  g.strokeStyle = TRACK;
  g.lineWidth = 5.4 * k;
  g.beginPath(); g.arc(cx, cy, 89.4 * k, Math.PI * 0.25, Math.PI * 0.75); g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.12)";
  g.lineWidth = 0.18 * k;
  g.beginPath(); g.arc(cx, cy, 86.7 * k, Math.PI * 0.25, Math.PI * 0.75); g.stroke();
  g.restore();
  // darkness beyond the outfield wall
  g.save();
  g.strokeStyle = "#081410";
  g.lineWidth = 48 * k;
  g.beginPath(); g.arc(cx, cy, 92 * k + 24 * k, Math.PI * 0.25, Math.PI * 0.75); g.stroke();
  g.restore();
  // far background outside the park (behind the stands) — dark neutral so no bright seams peek through
  g.fillStyle = "#0a1522";
  g.beginPath(); g.rect(0, 0, S, S); g.arc(cx, cy, 126 * k, 0, Math.PI * 2, true); g.fill("evenodd");
  // ── 파울 구역 재구성: 사이드 스탠드 벽·코너·백스톱을 따라 끊김 없이 이어지는 워닝트랙(흙) ──
  //   + 스탠드 바깥 지면은 어둡게 칠해 구장 밖으로 밝은 잔디가 비쳐 보이지 않게 한다 (드로우콜 0)
  (function foulGroundPaint() {
    const d = { x: 0.69704, z: 0.71704 }, nn = { x: 0.71704, z: -0.69704 };
    const A = { x: 15.669, z: -4.493 };   // addWing()의 사이드 스탠드 벽 시작점(홈 보울 앞 끝 r16.3·θ106°) → 파울 라인 쪽으로 당겨 파울 구역을 좌석으로 채운다
    const aCross = 84.99, aStart = 0;
    const trk = TRACK, trkHi = "rgba(255,255,255,0.10)";
    g.save();
    g.strokeStyle = trk; g.lineCap = "butt";
    // 1) 백스톱 홈 보울 앞 링 (r 12.6~16.3, 보울과 같은 106°~254° 구간)
    g.lineWidth = 3.7 * k;
    g.beginPath(); g.arc(cx, cy, 14.45 * k, -16 * Math.PI / 180, -164 * Math.PI / 180, true); g.stroke();
    // 1b) 보울 끝(106°)에서 사이드 스탠드 벽 스트립 시작까지 이어지는 전이 쐐기
    [1, -1].forEach(function (sd) {
      var t = 106 * Math.PI / 180;
      var o = [sd * 16.3 * Math.sin(t), 16.3 * Math.cos(t)], i2 = [sd * 12.6 * Math.sin(t), 12.6 * Math.cos(t)];
      var wO = [sd * (A.x + d.x * aStart), A.z + d.z * aStart];
      var wI = [sd * (A.x + d.x * aStart + nn.x * (-4.2)), A.z + d.z * aStart + nn.z * (-4.2)];
      g.fillStyle = trk;
      g.beginPath(); g.moveTo(wx(i2[0]), wz(i2[1])); g.lineTo(wx(wI[0]), wz(wI[1])); g.lineTo(wx(wO[0]), wz(wO[1])); g.lineTo(wx(o[0]), wz(o[1])); g.closePath(); g.fill();
    });
    // 2) 코너 링: 외야 워닝트랙(r 86.7~92)을 코너 벽(r 93.8)까지 이어 파울 쪽 트랙과 접합
    [1, -1].forEach(function (sd) {
      var a1 = sd > 0 ? 33.5 : 127.5, a2 = sd > 0 ? 52.5 : 146.5;
      g.beginPath(); g.arc(cx, cy, 90.15 * k, a1 * Math.PI / 180, a2 * Math.PI / 180, false); g.stroke();
    });
    // 3) 사이드 스탠드 벽 앞 4.2m 폭 스트립 (a=0~코너 교차점, b=-4.2~0)
    [1, -1].forEach(function (sd) {
      function wp(a, b) { return [sd * (A.x + d.x * a + nn.x * b), A.z + d.z * a + nn.z * b]; }
      var q0 = wp(aStart, 0), q1 = wp(aCross, 0), q2 = wp(aCross, -4.2), q3 = wp(aStart, -4.2);
      g.fillStyle = trk;
      g.beginPath(); g.moveTo(wx(q0[0]), wz(q0[1])); g.lineTo(wx(q1[0]), wz(q1[1])); g.lineTo(wx(q2[0]), wz(q2[1])); g.lineTo(wx(q3[0]), wz(q3[1])); g.closePath(); g.fill();
      g.strokeStyle = trkHi; g.lineWidth = 0.16 * k;
      g.beginPath(); g.moveTo(wx(q3[0]), wz(q3[1])); g.lineTo(wx(q2[0]), wz(q2[1])); g.stroke();
    });
    g.restore();
    // 4) 스탠드·잔디광장 외곽 실루엣 바깥은 어두운 지면(#0a1522)으로: 외야 잔디광장 r112.4 아크 → 사이드 윙 뒤 바깥선 → 홈 보울 r41.5
    //    (12-26 광주-기아 챔피언스 필드 재건축: 외야 스탠드 삭제·보울/윙 2단화 → 새 실루엣에 맞춰 밝은 잔디 비침 제거)
    var fp = [];
    for (var i = 0; i <= 26; i++) { var th = (46 - 92 * i / 26) * Math.PI / 180; fp.push([112.4 * Math.sin(th), 112.4 * Math.cos(th)]); }
    fp.push([-92.8, 39.0]);    // 왼쪽 윙 코너 바깥 모서리(a=85·b=25)
    fp.push([-33.6, -21.9]);   // 왼쪽 윙 뒤 바깥 모서리(a=0·b=25)
    fp.push([41.5 * Math.sin(-123.3 * Math.PI / 180), 41.5 * Math.cos(-123.3 * Math.PI / 180)]);
    for (var j = 1; j <= 24; j++) { var t2 = (-123.3 - 113.4 * j / 24) * Math.PI / 180; fp.push([41.5 * Math.sin(t2), 41.5 * Math.cos(t2)]); }
    fp.push([33.6, -21.9]);
    fp.push([92.8, 39.0]);
    g.save();
    g.fillStyle = "#0a1522";
    g.beginPath(); g.rect(0, 0, S, S);
    g.moveTo(wx(fp[0][0]), wz(fp[0][1]));
    for (var m = 1; m < fp.length; m++) g.lineTo(wx(fp[m][0]), wz(fp[m][1]));
    g.closePath(); g.fill("evenodd");
    g.restore();
  })();
  // foul lines
  const FL = FENCE_DIST * Math.SQRT1_2;
  g.strokeStyle = "rgba(248,250,252,0.92)"; g.lineWidth = 0.16 * k; g.lineCap = "butt";
  g.beginPath(); g.moveTo(wx(0), wz(0)); g.lineTo(wx(-FL), wz(FL)); g.stroke();
  g.beginPath(); g.moveTo(wx(0), wz(0)); g.lineTo(wx(FL), wz(FL)); g.stroke();
  // coaches boxes + on-deck circles (faint painted lines)
  g.strokeStyle = "rgba(248,250,252,0.5)"; g.lineWidth = 0.07 * k;
  [[-1, -26], [1, -26]].forEach(function (sd) {
    // first / third base coach's box
    const s = sd[0], zA = 20.2, zB = 28.2, o1 = 4.4, o2 = 6.6;
    const xa = s * (zA + o1), xb = s * (zB + o1), xc = s * (zB + o2), xd = s * (zA + o2);
    g.beginPath(); g.moveTo(wx(xa), wz(zA)); g.lineTo(wx(xb), wz(zB)); g.lineTo(wx(xc), wz(zB)); g.lineTo(wx(xd), wz(zA)); g.closePath(); g.stroke();
  });
  return c;
}

function paintDirtTile(preset) {
  const S = 256, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(4421);
  const base = (!preset || preset.id === "gwangju-kia") ? "#8d5f39" : preset.colors.dirt;
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.6 + rnd() * 1.8;
    const v = rnd();
    g.fillStyle = v < 0.5 ? "rgba(88,56,30," + (0.10 + rnd() * 0.18) + ")" : "rgba(205,165,120," + (0.06 + rnd() * 0.14) + ")";
    g.fillRect(x, y, r, r);
  }
  // subtle raked ridges
  for (let i = 0; i < 14; i++) {
    const y = rnd() * S;
    g.strokeStyle = "rgba(0,0,0,0.05)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + 4); g.stroke();
  }
  return c;
}

function paintHomeDirt(preset) {
  const S = 512, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(90210);
  const cx = S / 2, cy = S / 2, R = S / 2; // circle covers radius 4.6m
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = (!preset || preset.id === "gwangju-kia") ? "#94663e" : hexMix(preset.colors.dirt, "#ffffff", 0.10); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 3600; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    g.fillStyle = rnd() < 0.5 ? "rgba(70,44,22," + (0.10 + rnd() * 0.15) + ")" : "rgba(210,170,125," + (0.06 + rnd() * 0.12) + ")";
    g.fillRect(x, y, 2, 2);
  }
  // raked rings
  for (let rr = R * 0.22; rr < R; rr += 13) {
    g.strokeStyle = "rgba(255,235,205," + (0.035 + rnd() * 0.03) + ")"; g.lineWidth = 2.2;
    g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = "rgba(40,22,8,0.05)"; g.lineWidth = 1.4;
    g.beginPath(); g.arc(cx, cy, rr + 5, 0, Math.PI * 2); g.stroke();
  }
  // darker damp edge of the circle
  const eg = g.createRadialGradient(cx, cy, R * 0.78, cx, cy, R);
  eg.addColorStop(0, "rgba(0,0,0,0)"); eg.addColorStop(1, "rgba(30,18,8,0.35)");
  g.fillStyle = eg; g.fillRect(0, 0, S, S);
  g.restore();
  return c;
}

// Outfield wall: 4096×128 over a 144.5m × 3.2m arc. Pixel density is anisotropic
// (28.35 px/m horizontally vs 40 px/m vertically) so wall text is pre-condensed by 0.709 and
// measured to fit inside its own panel — neighbouring ads never bleed into each other.
function paintWallTexture() {
  // Outfield wall: 4096×128 over a 144.5m × 3.2m arc — 광주-기아 챔피언스 필드의 MLB 남색 패딩 펜스.
  // 차분한 남색 퀼팅 패널 + 흰 글자(KIA · TIGERS · GWANGJU · CHAMPIONS) + 좌우 92M 거리 표시. 원색 광고판 도배 제거.
  const Wd = 4096, Hd = 128, c = mkCanvas(Wd, Hd), g = c.getContext("2d");
  const N = 24, pw = Wd / N;
  const COND = (Wd / 144.5) / (Hd / 3.2); // ≈0.709 → true letter proportions on the 3D wall
  const NAVY = "#152b45", NAVY2 = "#12263d", CRIM = "#8a1826", GOLD = "#c9a23c";
  g.fillStyle = "#101f33"; g.fillRect(0, 0, Wd, Hd);
  const P = [
    ["92M", "#10233a", GOLD], ["", NAVY, ""], ["KIA", CRIM, "#ffffff"], ["TIGERS", CRIM, "#ffffff"],
    ["", NAVY2, ""], ["GWANGJU", NAVY, "#d7e0ea"], ["", NAVY2, ""], ["KIA TIGERS", CRIM, "#ffffff"],
    ["", NAVY, ""], ["CHAMPIONS", NAVY2, "#e6edf5"], ["", NAVY, ""], ["KBO", "#0f2036", GOLD],
    ["KIA TIGERS", CRIM, "#ffffff"], ["", NAVY, ""], ["GWANGJU", NAVY2, "#d7e0ea"], ["", NAVY, ""],
    ["TIGERS", CRIM, "#ffffff"], ["KIA", CRIM, "#ffffff"], ["", NAVY2, ""], ["CHAMPIONS", NAVY, "#e6edf5"],
    ["", NAVY2, ""], ["KBO", "#0f2036", GOLD], ["", NAVY, ""], ["92M", "#10233a", GOLD]
  ];
  for (let i = 0; i < N; i++) {
    const a = P[i], x = i * pw;
    g.fillStyle = a[1]; g.fillRect(x, 0, pw + 0.5, Hd);
    // padded panel sheen: edge shadows + soft top light + bottom weight
    const gr = g.createLinearGradient(x, 0, x + pw, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.30)"); gr.addColorStop(0.14, "rgba(255,255,255,0.07)");
    gr.addColorStop(0.84, "rgba(255,255,255,0.035)"); gr.addColorStop(1, "rgba(0,0,0,0.32)");
    g.fillStyle = gr; g.fillRect(x, 0, pw + 0.5, Hd);
    const vg = g.createLinearGradient(0, 0, 0, Hd);
    vg.addColorStop(0, "rgba(255,255,255,0.09)"); vg.addColorStop(0.45, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.30)");
    g.fillStyle = vg; g.fillRect(x, 0, pw + 0.5, Hd);
    if (a[0] !== "") {
      const fsz = a[0].length > 6 ? 34 : 46;
      drawFit(g, a[0], x + pw / 2, Hd * 0.50, pw * 0.80, fsz, { weight: 800, fill: a[2], condense: COND, shadow: "rgba(0,0,0,0.40)", shadowBlur: 3, shadowY: 1 });
    }
    g.fillStyle = "rgba(0,0,0,0.45)"; g.fillRect(x - 1, 14, 2, Hd - 28);
  }
  // centre-field panel spanning panels 12–13 (dead centre of the park) — clean wordmark, no billboard clutter
  const cx0 = 12 * pw, cx1 = 14 * pw;
  g.fillStyle = "#0e1e33"; g.fillRect(cx0, 0, cx1 - cx0, Hd);
  const cg = g.createLinearGradient(cx0, 0, cx1, 0);
  cg.addColorStop(0, "rgba(0,0,0,0.34)"); cg.addColorStop(0.2, "rgba(255,255,255,0.05)");
  cg.addColorStop(0.8, "rgba(255,255,255,0.035)"); cg.addColorStop(1, "rgba(0,0,0,0.34)");
  g.fillStyle = cg; g.fillRect(cx0, 0, cx1 - cx0, Hd);
  drawFit(g, "CHAMPIONS FIELD", (cx0 + cx1) / 2, Hd * 0.42, (cx1 - cx0) * 0.86, 40, { weight: 800, fill: "#eef3f9", condense: COND });
  drawFit(g, "GWANGJU  ·  KIA TIGERS", (cx0 + cx1) / 2, Hd * 0.74, (cx1 - cx0) * 0.66, 22, { weight: 700, fill: "#b9c8d8", condense: COND });
  // quilted horizontal ribs
  for (let y = 24; y < Hd - 16; y += 16) {
    g.fillStyle = "rgba(0,0,0,0.08)"; g.fillRect(0, y, Wd, 1.4);
    g.fillStyle = "rgba(255,255,255,0.04)"; g.fillRect(0, y + 1.4, Wd, 1);
  }
  // thin home-run line at the top of the padding, dark baseboard at the bottom
  g.fillStyle = "rgba(201,162,60,0.85)"; g.fillRect(0, 0, Wd, 6);
  g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, 6, Wd, 3);
  g.fillStyle = "#0a1728"; g.fillRect(0, Hd - 14, Wd, 14);
  g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(0, Hd - 14, Wd, 1.6);
  return c;
}

function paintBattersEye() {
  const S = 256, c = mkCanvas(S, S), g = c.getContext("2d");
  g.fillStyle = "#0b3a22"; g.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 32) { g.fillStyle = "rgba(0,0,0,0.30)"; g.fillRect(x, 0, 3, S); g.fillStyle = "rgba(255,255,255,0.045)"; g.fillRect(x + 3, 0, 2, S); }
  for (let y = 0; y < S; y += 22) { g.fillStyle = "rgba(0,0,0,0.14)"; g.fillRect(0, y, S, 2); }
  // soft top-down lighting like a padded wall under floodlights
  const vg = g.createLinearGradient(0, 0, 0, S);
  vg.addColorStop(0, "rgba(255,255,255,0.10)"); vg.addColorStop(0.5, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.28)");
  g.fillStyle = vg; g.fillRect(0, 0, S, S);
  return c;
}


function paintCrowdDense() {
  // 빈 관중석(좌석 줄) 텍스처 — 6.5m 타일(512px)에 8줄 × 13석. 1줄 피치 0.8125m(64px), 1석 폭 ≈0.47m(37px)로 실제 야구장 좌석 비율.
  // 사람 점 0개: 광주-기아 챔피언스 필드처럼 기아 레드 좌석 + 차콜 콘크리트 계단·6.5m마다 얇은 통로, 일부 차콜·네이비 구역.
  const S = 512, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(7741);
  const ROWS = 8, P = S / ROWS;                    // 64px = 0.8125m 계단 1줄
  const AISLE = 30;                                // 타일 경계(6.5m마다) 통로 폭 30px ≈ 0.38m — 좌우 반씩 그려 랩 어라운드
  const COLS = 13, PX = (S - AISLE) / COLS;        // 좌석 1열 폭 37.1px ≈ 0.47m
  const REDS = ["#a3212e", "#b02431", "#981d29", "#aa2330", "#8f1b27", "#b62835", "#a0212d", "#9a1e2a", "#b32432", "#8b1925"];
  const GREY = ["#4b545f", "#535c68", "#454e59", "#3d4650"];
  const NAVY = ["#1c3350", "#22395a", "#1d3555"];
  // 1) 콘크리트 계단 바탕: 줄마다 디딤판 그림자 + 앞단 코 하이라이트
  g.fillStyle = "#262d36"; g.fillRect(0, 0, S, S);
  for (let r = 0; r < ROWS; r++) {
    const y0 = r * P;
    const tg = g.createLinearGradient(0, y0 + P * 0.56, 0, y0 + P);
    tg.addColorStop(0, "rgba(4,7,12,0.80)"); tg.addColorStop(0.68, "rgba(10,14,20,0.52)"); tg.addColorStop(0.93, "rgba(16,21,28,0.40)"); tg.addColorStop(1, "rgba(176,190,208,0.26)");
    g.fillStyle = tg; g.fillRect(0, y0 + P * 0.56, S, P * 0.44);
    g.fillStyle = "rgba(150,166,186,0.12)"; g.fillRect(0, y0, S, 2.6);
  }
  // 2) 좌석 줄 (뒤→앞): 둥근 등받이 + 앞코 하이라이트, 좌석 사이 어두운 틈
  for (let r = 0; r < ROWS; r++) {
    const y0 = r * P, top = y0 + P * 0.05, h = P * 0.62;
    for (let i = 0; i < COLS; i++) {
      const cx = AISLE * 0.5 + (i + 0.5) * PX;
      const sw = PX * 0.86, x0 = cx - sw / 2, rr = sw * 0.5;
      const pick = rnd();
      const base = pick < 0.08 ? GREY[(rnd() * GREY.length) | 0] : (pick < 0.12 ? NAVY[(rnd() * NAVY.length) | 0] : REDS[(rnd() * REDS.length) | 0]);
      function seatPath() {
        g.beginPath();
        g.moveTo(x0, top + h);
        g.lineTo(x0, top + rr);
        g.quadraticCurveTo(x0, top, x0 + rr, top);
        g.lineTo(x0 + sw - rr, top);
        g.quadraticCurveTo(x0 + sw, top, x0 + sw, top + rr);
        g.lineTo(x0 + sw, top + h);
        g.closePath();
      }
      g.fillStyle = base; seatPath(); g.fill();
      // 위(등받이 윗부분)는 조명 받아 살짝 밝게, 아래(좌판 쪽)는 어둡게
      const sg = g.createLinearGradient(0, top, 0, top + h);
      sg.addColorStop(0, "rgba(255,224,224,0.16)"); sg.addColorStop(0.30, "rgba(255,200,200,0.03)"); sg.addColorStop(0.62, "rgba(0,0,0,0.20)"); sg.addColorStop(1, "rgba(0,0,0,0.50)");
      g.fillStyle = sg; seatPath(); g.fill();
      g.fillStyle = "rgba(255,220,220,0.20)"; g.fillRect(x0 + rr * 0.7, top + 1.2, sw - rr * 1.4, 1.8);   // 등받이 윗 테두리
      g.fillStyle = "rgba(255,226,226,0.30)"; g.fillRect(x0 + 2.5, top + h - 3.2, sw - 5, 2.4);             // 좌판 앞코
      g.fillStyle = "rgba(2,4,8,0.55)"; g.fillRect(x0 - 2.2, top + 2, 2.2, h - 2);                           // 좌석 사이 틈 그림자
    }
  }
  // 3) 통로(타일 경계 = 좌우 랩 어라운드): 얇은 콘크리트 스트립 + 계단 줄 + 양쪽 가장자리 선
  for (const ax of [0, S]) {
    const ag = g.createLinearGradient(ax - AISLE / 2, 0, ax + AISLE / 2, 0);
    ag.addColorStop(0, "rgba(52,58,68,0.95)"); ag.addColorStop(0.5, "rgba(74,82,94,0.97)"); ag.addColorStop(1, "rgba(52,58,68,0.95)");
    g.fillStyle = ag; g.fillRect(ax - AISLE / 2, 0, AISLE, S);
    g.fillStyle = "rgba(190,200,214,0.26)";
    g.fillRect(ax - AISLE / 2, 0, 1.6, S); g.fillRect(ax + AISLE / 2 - 1.6, 0, 1.6, S);
    for (let r = 0; r <= ROWS; r++) {
      const y = r * P;
      g.fillStyle = "rgba(4,7,12,0.55)"; g.fillRect(ax - AISLE / 2 + 2, y - 2.2, AISLE - 4, 3.2);
      g.fillStyle = "rgba(190,200,214,0.28)"; g.fillRect(ax - AISLE / 2 + 2, y + 1.0, AISLE - 4, 1.8);
    }
  }
  // 4) 은은한 야간 조명 그라데이션(위·아래 끝 값을 같게 해 타일 이음매 없음)
  const lg = g.createLinearGradient(0, 0, 0, S);
  lg.addColorStop(0, "rgba(4,8,14,0.30)"); lg.addColorStop(0.30, "rgba(255,236,220,0.05)"); lg.addColorStop(0.58, "rgba(255,236,220,0.02)"); lg.addColorStop(0.82, "rgba(4,8,14,0.10)"); lg.addColorStop(1, "rgba(4,8,14,0.30)");
  g.fillStyle = lg; g.fillRect(0, 0, S, S);
  return c;
}

// ═════════════════════════════════════════════════════════════════
// 19차: KBO 10개 홈구장 프리셋 공용 페인터 (KIA 원본 페인터는 위에 그대로 보존 — 기본·커리어 광주 경기 100% 동일)
// ═════════════════════════════════════════════════════════════════
function paintCrowdSeatsDome(preset, zone) {
  // 56차: 고척 스카이돔(실내 돔) 전용 좌석 페인터 — 다른 9개 구장은 기존 paintCrowdSeats 그대로(0-diff).
  //   · 기존 8줄×13석 도트/칸 격자 반복(환공포증·모아레 유발)을 완전히 제거.
  //   · 512px(6.5m) 타일 = 8줄 연속 가로 티어(벤치/계단식 줄) 스트라이프 — 세로 좌석 구분선 0.
  //   · 줄마다 위 밝고 아래 어두운 부드러운 음영 + 타일 경계(6.5m 간격)에만 넓은 세로 계단 통로 1줄.
  //   · 색은 preset.seats 팔레트(딥 슬레이트 블루/다크 네이비 3톤)를 2줄 단위 저대비 밴드로만 사용.
  const S = 512, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(zone === "outfield" ? 7771 : 7769);
  const ROWS = 8, P = S / ROWS;          // 64px = 0.8125m 계단 1줄
  const AISLE = 44;                      // 타일 경계(6.5m마다) 계단 통로 폭 44px ≈ 0.56m
  const pal = (preset.seats && (preset.seats[zone] || preset.seats.infield)) || [[preset.colors.seat || "#2d455e", 100]];
  const cols = pal.map(function (p) { return p[0]; });
  const wts = pal.map(function (p) { return p[1]; });
  let wsum = 0; for (let i = 0; i < wts.length; i++) wsum += wts[i];
  function pickTone() {
    let r = rnd() * wsum;
    for (let i = 0; i < cols.length; i++) { r -= wts[i]; if (r <= 0) return cols[i]; }
    return cols[0];
  }
  // 1) 콘크리트 바탕(짙은 슬레이트)
  g.fillStyle = "#17212d"; g.fillRect(0, 0, S, S);
  // 톤은 2줄 묶음(1.6m) 단위로만 고른다 — 줄마다 색이 튀지 않게 넓은 저대비 밴드
  const groupTone = [];
  for (let i = 0; i < ROWS / 2; i++) groupTone.push(pickTone());
  // 2) 연속 가로 티어 8줄 — 줄 전체가 끊김 없는 벤치 밴드(세로 점/칸 구분 없음)
  for (let r = 0; r < ROWS; r++) {
    const y0 = r * P, top = y0 + P * 0.045, h = P * 0.66;
    const tone = groupTone[r >> 1];
    const bg = g.createLinearGradient(0, top, 0, top + h);
    bg.addColorStop(0, hexShade(tone, 0.09));     // 등받이 윗면 — 조명 받아 살짝 밝게
    bg.addColorStop(0.34, tone);
    bg.addColorStop(0.72, hexShade(tone, -0.10));
    bg.addColorStop(1, hexShade(tone, -0.24));    // 좌판 앞쪽 — 은은하게 어둡게
    g.fillStyle = bg; g.fillRect(0, top, S, h);
    // 줄 윗단 아주 옅은 하이라이트(1.6px) + 아래 단(디딤판) 그림자 — 저대비라 모아레 없음
    g.fillStyle = "rgba(214,230,246,0.07)"; g.fillRect(0, top, S, 1.6);
    const rg = g.createLinearGradient(0, top + h, 0, y0 + P);
    rg.addColorStop(0, "rgba(4,8,14,0.48)"); rg.addColorStop(0.55, "rgba(4,8,14,0.30)"); rg.addColorStop(1, "rgba(120,142,168,0.14)");
    g.fillStyle = rg; g.fillRect(0, top + h, S, P - (top - y0) - h);
  }
  // 3) 세로 계단 통로(타일 경계 = 6.5m마다 1줄, 좌우 절반씩 랩 어라운드) — 넓고 차분하게
  for (const ax of [0, S]) {
    const ag = g.createLinearGradient(ax - AISLE / 2, 0, ax + AISLE / 2, 0);
    ag.addColorStop(0, "rgba(20,27,37,0.96)"); ag.addColorStop(0.5, "rgba(44,56,72,0.98)"); ag.addColorStop(1, "rgba(20,27,37,0.96)");
    g.fillStyle = ag; g.fillRect(ax - AISLE / 2, 0, AISLE, S);
    g.fillStyle = "rgba(150,170,196,0.14)";
    g.fillRect(ax - AISLE / 2, 0, 1.6, S); g.fillRect(ax + AISLE / 2 - 1.6, 0, 1.6, S);
    for (let r = 0; r <= ROWS; r++) {
      const y = r * P;
      g.fillStyle = "rgba(4,7,12,0.50)"; g.fillRect(ax - AISLE / 2 + 3, y - 2.4, AISLE - 6, 3.4);
      g.fillStyle = "rgba(160,180,206,0.16)"; g.fillRect(ax - AISLE / 2 + 3, y + 1.0, AISLE - 6, 1.6);
    }
  }
  // 4) 실내 조명 그라데이션(위·아래 끝 값 동일 → 타일 이음매 없음) — 천장 반사는 은은하게만
  const lg = g.createLinearGradient(0, 0, 0, S);
  lg.addColorStop(0, "rgba(6,10,16,0.16)"); lg.addColorStop(0.30, "rgba(180,200,224,0.07)"); lg.addColorStop(0.58, "rgba(180,200,224,0.03)"); lg.addColorStop(0.82, "rgba(6,10,16,0.06)"); lg.addColorStop(1, "rgba(6,10,16,0.16)");
  g.fillStyle = lg; g.fillRect(0, 0, S, S);
  return c;
}

function paintCrowdSeats(preset, zone) {
  // 56차: 실내 돔(고척)은 전용 티어 스트라이프 페인터 사용 — 나머지 구장은 아래 기존 페인터 그대로.
  if (preset.id === "gocheok-kiwoom" || (preset.render && preset.render.dome)) return paintCrowdSeatsDome(preset, zone);
  // 구장별 좌석 팔레트(seats.infield / seats.outfield, [[hex, weight]...])로 빈 관중석 타일을 그린다.
  const S = 512, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(zone === "outfield" ? 7751 : 7743);
  const ROWS = 8, P = S / ROWS, AISLE = 30, COLS = 13, PX = (S - AISLE) / COLS;
  const pal = (preset.seats && (preset.seats[zone] || preset.seats.infield)) || [[preset.colors.seat || "#888888", 100]];
  const cols = pal.map(function (p) { return p[0]; });
  const wts = pal.map(function (p) { return p[1]; });
  let wsum = 0; for (let i = 0; i < wts.length; i++) wsum += wts[i];
  function pickSeat() {
    let r = rnd() * wsum;
    for (let i = 0; i < cols.length; i++) { r -= wts[i]; if (r <= 0) return cols[i]; }
    return cols[0];
  }
  // 1) 콘크리트 계단 바탕
  g.fillStyle = "#20262d"; g.fillRect(0, 0, S, S);
  for (let r = 0; r < ROWS; r++) {
    const y0 = r * P;
    const tg = g.createLinearGradient(0, y0 + P * 0.56, 0, y0 + P);
    tg.addColorStop(0, "rgba(4,7,12,0.80)"); tg.addColorStop(0.68, "rgba(10,14,20,0.52)"); tg.addColorStop(0.93, "rgba(16,21,28,0.40)"); tg.addColorStop(1, "rgba(176,190,208,0.26)");
    g.fillStyle = tg; g.fillRect(0, y0 + P * 0.56, S, P * 0.44);
    g.fillStyle = "rgba(150,166,186,0.12)"; g.fillRect(0, y0, S, 2.6);
  }
  // 2) 좌석 줄 (뒤→앞)
  for (let r = 0; r < ROWS; r++) {
    const y0 = r * P, top = y0 + P * 0.05, h = P * 0.62;
    for (let i = 0; i < COLS; i++) {
      const cx = AISLE * 0.5 + (i + 0.5) * PX;
      const sw = PX * 0.86, x0 = cx - sw / 2, rr = sw * 0.5;
      const base = pickSeat();
      function seatPath() {
        g.beginPath();
        g.moveTo(x0, top + h);
        g.lineTo(x0, top + rr);
        g.quadraticCurveTo(x0, top, x0 + rr, top);
        g.lineTo(x0 + sw - rr, top);
        g.quadraticCurveTo(x0 + sw, top, x0 + sw, top + rr);
        g.lineTo(x0 + sw, top + h);
        g.closePath();
      }
      g.fillStyle = base; seatPath(); g.fill();
      const sg = g.createLinearGradient(0, top, 0, top + h);
      sg.addColorStop(0, "rgba(255,255,255,0.16)"); sg.addColorStop(0.30, "rgba(255,255,255,0.03)"); sg.addColorStop(0.62, "rgba(0,0,0,0.20)"); sg.addColorStop(1, "rgba(0,0,0,0.50)");
      g.fillStyle = sg; seatPath(); g.fill();
      g.fillStyle = "rgba(255,255,255,0.20)"; g.fillRect(x0 + rr * 0.7, top + 1.2, sw - rr * 1.4, 1.8);
      g.fillStyle = "rgba(255,255,255,0.28)"; g.fillRect(x0 + 2.5, top + h - 3.2, sw - 5, 2.4);
      g.fillStyle = "rgba(2,4,8,0.55)"; g.fillRect(x0 - 2.2, top + 2, 2.2, h - 2);
    }
  }
  // 3) 통로
  for (const ax of [0, S]) {
    const ag = g.createLinearGradient(ax - AISLE / 2, 0, ax + AISLE / 2, 0);
    ag.addColorStop(0, "rgba(52,58,68,0.95)"); ag.addColorStop(0.5, "rgba(74,82,94,0.97)"); ag.addColorStop(1, "rgba(52,58,68,0.95)");
    g.fillStyle = ag; g.fillRect(ax - AISLE / 2, 0, AISLE, S);
    g.fillStyle = "rgba(190,200,214,0.26)";
    g.fillRect(ax - AISLE / 2, 0, 1.6, S); g.fillRect(ax + AISLE / 2 - 1.6, 0, 1.6, S);
    for (let r = 0; r <= ROWS; r++) {
      const y = r * P;
      g.fillStyle = "rgba(4,7,12,0.55)"; g.fillRect(ax - AISLE / 2 + 2, y - 2.2, AISLE - 4, 3.2);
      g.fillStyle = "rgba(190,200,214,0.28)"; g.fillRect(ax - AISLE / 2 + 2, y + 1.0, AISLE - 4, 1.8);
    }
  }
  // 4) 은은한 조명 그라데이션(타일 이음매 없음)
  const lg = g.createLinearGradient(0, 0, 0, S);
  lg.addColorStop(0, "rgba(4,8,14,0.30)"); lg.addColorStop(0.30, "rgba(255,255,255,0.05)"); lg.addColorStop(0.58, "rgba(255,255,255,0.02)"); lg.addColorStop(0.82, "rgba(4,8,14,0.10)"); lg.addColorStop(1, "rgba(4,8,14,0.30)");
  g.fillStyle = lg; g.fillRect(0, 0, S, S);
  return c;
}

function paintWallTexturePreset(preset) {
  // 외야 펜스: 4096×128, 144.5m 아크. 구장 펜스 색 + 팀 컬러 워드마크 패널 + 좌우 95~101M 거리 표시.
  const Wd = 4096, Hd = 128, c = mkCanvas(Wd, Hd), g = c.getContext("2d");
  const N = 24, pw = Wd / N;
  const FH = preset.fenceH || 3.2;
  const COND = (Wd / 144.5) / (Hd / FH);
  const C = preset.colors, accent = C.bannerAccent || "#c9a23c";
  const base = C.fence, pad = C.fencePad, word = preset.wallWord || preset.team || "KBO";
  const city = preset.cityEn || "KBO", wm = preset.wordmark || "KBO";
  const dL = String(preset.dim.lf).replace(/\.0$/, "") + "M", dR = String(preset.dim.rf).replace(/\.0$/, "") + "M";
  g.fillStyle = base; g.fillRect(0, 0, Wd, Hd);
  const P = [];
  for (let i = 0; i < N; i++) {
    const r = i % 8;
    if (i === 0) P.push([dL, pad, "#e8eef4"]);
    else if (i === N - 1) P.push([dR, pad, "#e8eef4"]);
    else if (r === 2 || r === 6) P.push([word, accent, "#ffffff"]);
    else if (r === 4) P.push([city, base, "#d7e0ea"]);
    else if (r === 0 || r === 7) P.push(["", pad, ""]);
    else if (r === 5) P.push(["KBO", hexShade(base, -0.25), accent]);
    else P.push(["", base, ""]);
  }
  for (let i = 0; i < N; i++) {
    const a = P[i], x = i * pw;
    g.fillStyle = a[1]; g.fillRect(x, 0, pw + 0.5, Hd);
    const gr = g.createLinearGradient(x, 0, x + pw, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.30)"); gr.addColorStop(0.14, "rgba(255,255,255,0.07)");
    gr.addColorStop(0.84, "rgba(255,255,255,0.035)"); gr.addColorStop(1, "rgba(0,0,0,0.32)");
    g.fillStyle = gr; g.fillRect(x, 0, pw + 0.5, Hd);
    const vg = g.createLinearGradient(0, 0, 0, Hd);
    vg.addColorStop(0, "rgba(255,255,255,0.09)"); vg.addColorStop(0.45, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.30)");
    g.fillStyle = vg; g.fillRect(x, 0, pw + 0.5, Hd);
    if (a[0] !== "") {
      const fsz = a[0].length > 8 ? 30 : (a[0].length > 5 ? 36 : 46);
      drawFit(g, a[0], x + pw / 2, Hd * 0.50, pw * 0.80, fsz, { weight: 800, fill: a[2], condense: COND, shadow: "rgba(0,0,0,0.40)", shadowBlur: 3, shadowY: 1 });
    }
    g.fillStyle = "rgba(0,0,0,0.45)"; g.fillRect(x - 1, 14, 2, Hd - 28);
  }
  // 중앙(패널 12~13) — 클린 팀 워드마크
  const cx0 = 12 * pw, cx1 = 14 * pw;
  g.fillStyle = hexShade(pad, -0.2); g.fillRect(cx0, 0, cx1 - cx0, Hd);
  const cg = g.createLinearGradient(cx0, 0, cx1, 0);
  cg.addColorStop(0, "rgba(0,0,0,0.34)"); cg.addColorStop(0.2, "rgba(255,255,255,0.05)");
  cg.addColorStop(0.8, "rgba(255,255,255,0.035)"); cg.addColorStop(1, "rgba(0,0,0,0.34)");
  g.fillStyle = cg; g.fillRect(cx0, 0, cx1 - cx0, Hd);
  drawFit(g, wm, (cx0 + cx1) / 2, Hd * 0.42, (cx1 - cx0) * 0.86, 42, { weight: 800, fill: "#eef3f9", condense: COND });
  drawFit(g, preset.shortName + "  ·  " + city, (cx0 + cx1) / 2, Hd * 0.74, (cx1 - cx0) * 0.66, 22, { weight: 700, fill: "#b9c8d8", condense: COND });
  // 퀼팅 리브
  for (let y = 24; y < Hd - 16; y += 16) {
    g.fillStyle = "rgba(0,0,0,0.08)"; g.fillRect(0, y, Wd, 1.4);
    g.fillStyle = "rgba(255,255,255,0.04)"; g.fillRect(0, y + 1.4, Wd, 1);
  }
  // 홈런 라인(맨 위) + 베이스보드(맨 아래)
  g.fillStyle = accent; g.globalAlpha = 0.85; g.fillRect(0, 0, Wd, 6); g.globalAlpha = 1;
  g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, 6, Wd, 3);
  g.fillStyle = hexShade(base, -0.4); g.fillRect(0, Hd - 14, Wd, 14);
  g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(0, Hd - 14, Wd, 1.6);
  return c;
}

function paintRibbonBoardPreset(preset) {
  // 띠 전광판(리본보드) — 22m × 1.29m 타일. 구장 팀 컬러 포인트.
  const W = 1024, H = 64, c = mkCanvas(W, H), g = c.getContext("2d");
  const C = preset.colors, accent = C.bannerAccent || "#b8922f", dark = C.scoreboardBg || "#0c1827";
  g.fillStyle = dark; g.fillRect(0, 0, W, H);
  function seg(x0, x1, bg, txt, fg, fs) {
    g.fillStyle = bg; g.fillRect(x0, 0, x1 - x0, H);
    if (txt) drawFit(g, txt, (x0 + x1) / 2, H / 2 + 1, (x1 - x0) * 0.84, fs, { weight: 800, fill: fg, condense: 0.86 });
  }
  seg(0, 300, accent, preset.wallWord || preset.team, "#f3f6fa", 32);
  seg(300, 352, "#0e1622", "KBO", "#ffd166", 22);
  seg(352, 692, hexShade(dark, 0.06), preset.name, "#e9eff6", 24);
  seg(692, 744, accent, "KBO", "#ffffff", 22);
  seg(744, 1024, accent, preset.wallWord || preset.team, "#f3f6fa", 32);
  g.fillStyle = "rgba(0,0,0,0.45)";
  [0, 300, 352, 692, 744].forEach(function (x) { g.fillRect(x - 1.5, 0, 3, H); });
  g.fillStyle = "rgba(255,255,255,0.55)"; g.fillRect(0, 0, W, 3); g.fillRect(0, H - 3, W, 3);
  g.fillStyle = "rgba(2,6,12,0.30)";
  for (let y = 0; y < H; y += 4) for (let x = (y / 4 % 2) * 2; x < W; x += 4) g.fillRect(x, y, 1.5, 1.5);
  return c;
}

function paintBackstopWallPreset(preset) {
  // 홈 플레이트 뒤 패딩 벽 — 구장 펜스 색 + 팀 컬러 상단 띠 + 팀 워드마크
  const Wd = 1024, Hd = 160, c = mkCanvas(Wd, Hd), g = c.getContext("2d");
  const C = preset.colors, accent = C.bannerAccent || "#8f1b28";
  g.fillStyle = C.fence; g.fillRect(0, 0, Wd, Hd);
  for (let x = 0; x < Wd; x += 64) {
    const gr = g.createLinearGradient(x, 0, x + 64, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.30)"); gr.addColorStop(0.16, "rgba(255,255,255,0.05)");
    gr.addColorStop(0.85, "rgba(255,255,255,0.02)"); gr.addColorStop(1, "rgba(0,0,0,0.34)");
    g.fillStyle = gr; g.fillRect(x, 0, 64, Hd);
    g.fillStyle = "rgba(0,0,0,0.38)"; g.fillRect(x, 0, 2.5, Hd);
    for (let y = 22; y < Hd; y += 20) { g.fillStyle = "rgba(0,0,0,0.10)"; g.fillRect(x, y, 64, 1.6); }
    g.fillStyle = "rgba(255,255,255,0.035)"; g.fillRect(x + 2.5, 0, 1.2, Hd);
  }
  const vg = g.createLinearGradient(0, 0, 0, Hd);
  vg.addColorStop(0, "rgba(255,255,255,0.09)"); vg.addColorStop(0.5, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.38)");
  g.fillStyle = vg; g.fillRect(0, 0, Wd, Hd);
  g.fillStyle = accent; g.fillRect(0, 0, Wd, 12);
  g.fillStyle = "rgba(255,255,255,0.16)"; g.fillRect(0, 12, Wd, 2.5);
  drawFit(g, preset.wallWord || preset.team, Wd / 2, Hd * 0.46, 300, 34, { weight: 800, fill: "rgba(238,244,250,0.86)", condense: 0.9 });
  drawFit(g, preset.shortName + " · " + (preset.cityEn || ""), Wd / 2, Hd * 0.74, 280, 17, { weight: 700, fill: "rgba(190,206,222,0.70)", condense: 0.9 });
  return c;
}

function paintFoulWallPreset(preset) {
  // 8m × 1.5m 반복 패딩 벽 타일: 구장 펜스 색 퀼팅 + 8m마다 팀 컬러 밴드(세로 핀스트라이프)
  const W = 512, H = 96, c = mkCanvas(W, H), g = c.getContext("2d");
  const C = preset.colors, accent = C.bannerAccent || "#8a1826";
  g.fillStyle = C.fence; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) {
    const x = i * 32;
    const gr = g.createLinearGradient(x, 0, x + 32, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.30)"); gr.addColorStop(0.12, "rgba(255,255,255,0.09)");
    gr.addColorStop(0.55, "rgba(255,255,255,0.02)"); gr.addColorStop(0.88, "rgba(0,0,0,0.08)"); gr.addColorStop(1, "rgba(0,0,0,0.34)");
    g.fillStyle = gr; g.fillRect(x, 0, 32, H);
    g.fillStyle = "rgba(0,0,0,0.42)"; g.fillRect(x, 0, 2, H);
    g.fillStyle = "rgba(255,255,255,0.09)"; g.fillRect(x + 2, 0, 1, H);
  }
  g.fillStyle = "rgba(0,0,0,0.34)"; g.fillRect(0, H / 2 - 1, W, 2.4);
  g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(0, H / 2 + 1.4, W, 1.2);
  const bw = Math.round(1.1 / 8 * W);
  g.fillStyle = accent; g.fillRect(0, 0, bw, H);
  const bg = g.createLinearGradient(0, 0, bw, 0);
  bg.addColorStop(0, "rgba(0,0,0,0.28)"); bg.addColorStop(0.5, "rgba(255,255,255,0.08)"); bg.addColorStop(1, "rgba(0,0,0,0.32)");
  g.fillStyle = bg; g.fillRect(0, 0, bw, H);
  g.fillStyle = "rgba(240,244,248,0.86)"; g.fillRect(bw * 0.30, 0, 4, H); g.fillRect(bw * 0.62, 0, 4, H);
  g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(bw - 4, 0, 4, H);
  g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(bw - 6, 0, 2, H);
  return c;
}

function paintSkyline(kind) {
  // 19차: 개방형 구장 외야 뒤 도시 스카이라인 + 산 실루엣 (2048×128, 위쪽 알파). city / hill / cityhill
  const W = 2048, H = 128, c = mkCanvas(W, H), g = c.getContext("2d");
  const rnd = mulberry32(kind === "city" ? 5208 : (kind === "hill" ? 5209 : 5210));
  g.clearRect(0, 0, W, H);
  const hasHill = kind !== "city", hasCity = kind !== "hill";
  if (hasHill) {
    for (let i = 0; i < 9; i++) {
      const x = (i + 0.5) / 9 * W + (rnd() - 0.5) * 140, rw = 200 + rnd() * 200, rh = 34 + rnd() * 44;
      const gr = g.createLinearGradient(0, H - rh, 0, H);
      gr.addColorStop(0, "#13261f"); gr.addColorStop(1, "#0a1713");
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(x, H - 6, rw, rh, 0, Math.PI, Math.PI * 2); g.fill();
    }
    // 능선 위 수림 텍스처
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W, rw2 = 14 + rnd() * 24, rh2 = 12 + rnd() * 16;
      g.fillStyle = rnd() < 0.5 ? "rgba(10,26,20,0.75)" : "rgba(16,36,28,0.72)";
      g.beginPath(); g.ellipse(x, H - 22 - rnd() * 40, rw2, rh2, 0, 0, Math.PI * 2); g.fill();
    }
  }
  g.fillStyle = "#08120f"; g.fillRect(0, H - 16, W, 16);
  if (hasCity) {
    let x = 8;
    while (x < W - 24) {
      const bw = 22 + rnd() * 30, isTall = rnd() < 0.18;
      const bh = isTall ? 66 + rnd() * 28 : 24 + rnd() * 44;
      const sh = 11 + Math.floor(rnd() * 10);
      g.fillStyle = "rgb(" + sh + "," + (sh + 9) + "," + (sh + 20) + ")";
      g.fillRect(x, H - 10 - bh, bw, bh + 10);
      g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(x, H - 10 - bh, 3, bh);
      if (isTall) { g.fillStyle = "#0a111c"; g.fillRect(x + bw / 2 - 1, H - 18 - bh, 2, 8); }
      for (let wy = H - 6 - bh; wy < H - 15; wy += 7) {
        for (let wx = x + 4; wx < x + bw - 4; wx += 6) {
          if (rnd() < 0.30) { g.fillStyle = rnd() < 0.55 ? "rgba(255,214,130,0.68)" : "rgba(186,220,255,0.58)"; g.fillRect(wx, wy, 3, 3.2); }
        }
      }
      g.fillStyle = "rgba(0,0,0,0.32)"; g.fillRect(x + bw - 2, H - 10 - bh, 2, bh + 10);
      x += bw + 3 + rnd() * 16;
    }
  }
  return c;
}

function paintDomeInterior(preset) {
  // 19차: 고척 스카이돔 내부 지붕(철골 트러스트 + 테프론막 + 내장 조명) — 구면 내부 텍스처(위=천장 중앙, 아래=지붕 하단 림)
  const W = 1024, H = 512, c = mkCanvas(W, H), g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#d6d9df"); gr.addColorStop(0.35, "#c4c8d1"); gr.addColorStop(0.72, "#a7adb9"); gr.addColorStop(1, "#87909e");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 32) {
    g.fillStyle = "rgba(70,78,92,0.30)"; g.fillRect(x, 0, 2.6, H);
    g.fillStyle = "rgba(255,255,255,0.20)"; g.fillRect(x + 2.6, 0, 1.6, H);
  }
  for (let y = 24; y < H; y += 46) {
    g.fillStyle = "rgba(60,68,82,0.34)"; g.fillRect(0, y, W, 4);
    g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(0, y + 4, W, 2);
  }
  for (let y = 24; y < H - 46; y += 46) {
    for (let x = 0; x < W; x += 32) {
      g.strokeStyle = "rgba(70,78,92,0.16)"; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 32, y + 46); g.stroke();
      g.beginPath(); g.moveTo(x + 32, y); g.lineTo(x, y + 46); g.stroke();
    }
  }
  function lightsAt(rowY, count, off) {
    for (let k = 0; k < count; k++) {
      const x = off + k * (W / count);
      const rg = g.createRadialGradient(x, rowY, 0, x, rowY, 46);
      rg.addColorStop(0, "rgba(255,252,240,0.98)"); rg.addColorStop(0.28, "rgba(255,248,225,0.70)"); rg.addColorStop(1, "rgba(255,248,225,0)");
      g.fillStyle = rg; g.fillRect(x - 46, rowY - 46, 92, 92);
      g.fillStyle = "rgba(255,255,250,0.95)"; g.fillRect(x - 12, rowY - 5, 24, 10);
    }
  }
  lightsAt(H * 0.38, 8, 64);
  lightsAt(H * 0.54, 12, 42);
  g.fillStyle = "#2b323c"; g.fillRect(0, H * 0.86, W, H * 0.14);
  g.fillStyle = "#1b2028"; g.fillRect(0, H * 0.86, W, 6);
  g.fillStyle = (preset && preset.colors && preset.colors.bannerAccent) || "#570514"; g.fillRect(0, H * 0.90, W, 10);
  for (let x = 16; x < W; x += 48) { g.fillStyle = "rgba(210,225,240,0.5)"; g.fillRect(x, H * 0.945, 26, 8); }
  return c;
}

function paintMonsterWall() {
  // 19차: 대전 한화생명 볼파크 우익수 8m 몬스터월(미디어 글라스) — 33.7m × 5.6m (비율 6:1)
  const W = 1024, H = 176, c = mkCanvas(W, H), g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#16222f"); gr.addColorStop(0.45, "#0c141e"); gr.addColorStop(1, "#070b11");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 64) {
    g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(x, 0, 3, H);
    g.fillStyle = "rgba(160,200,235,0.10)"; g.fillRect(x + 3, 0, 2, H);
  }
  g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, H * 0.5, W, 3);
  for (let i = 0; i < 6; i++) {
    g.fillStyle = "rgba(170,210,245,0.045)";
    g.beginPath(); g.moveTo(80 + i * 150, 0); g.lineTo(150 + i * 150, 0); g.lineTo(60 + i * 150, H); g.lineTo(-10 + i * 150, H); g.closePath(); g.fill();
  }
  g.fillStyle = "#fc4e00"; g.fillRect(0, 0, W, 7);
  g.fillStyle = "rgba(255,255,255,0.20)"; g.fillRect(0, 7, W, 2);
  drawFit(g, "MONSTER WALL", W * 0.42, H * 0.38, W * 0.56, 60, { weight: 900, fill: "rgba(232,240,248,0.90)", condense: 0.86, shadow: "rgba(0,0,0,0.6)", shadowBlur: 4 });
  drawFit(g, "HOME RUN ZONE", W * 0.84, H * 0.60, W * 0.24, 24, { weight: 800, fill: "#fc4e00", condense: 0.9 });
  drawFit(g, "DAEJEON HANWHA LIFE BALLPARK", W * 0.42, H * 0.66, W * 0.52, 20, { weight: 700, fill: "rgba(180,205,230,0.72)", condense: 0.9 });
  return c;
}

function paintSideBoard(b) {
  // 19차: 보조·배너 정적 전광판 (팀 컬러 · 텍스트)
  const W = 512, H = Math.max(128, Math.round(512 * ((b.h || 4) / (b.w || 12))));
  const c = mkCanvas(W, H), g = c.getContext("2d");
  g.fillStyle = b.bg || "#0c1420"; g.fillRect(0, 0, W, H);
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, "rgba(255,255,255,0.12)"); gr.addColorStop(0.5, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,0.30)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 5; g.strokeRect(5, 5, W - 10, H - 10);
  g.fillStyle = b.fg || "#ffffff"; g.globalAlpha = 0.14;
  g.beginPath(); g.moveTo(0, H * 0.78); g.lineTo(W, H * 0.42); g.lineTo(W, H * 0.55); g.lineTo(0, H * 0.94); g.closePath(); g.fill(); g.globalAlpha = 1;
  const fs1 = Math.round(Math.min(H * 0.30, W * 0.16));
  drawFit(g, b.text || "", W / 2, H * 0.42, W * 0.86, fs1, { weight: 900, fill: b.fg || "#ffffff", condense: 0.86, shadow: "rgba(0,0,0,0.45)", shadowBlur: 4 });
  if (b.sub) drawFit(g, b.sub, W / 2, H * 0.68, W * 0.76, Math.round(fs1 * 0.46), { weight: 800, fill: b.fg || "#ffffff", condense: 0.9 });
  g.fillStyle = "rgba(2,6,12,0.26)";
  for (let y = 0; y < H; y += 5) for (let x = (y / 5 % 2) * 2.5; x < W; x += 5) g.fillRect(x, y, 1.8, 1.8);
  return c;
}

function paintBallTexture() {
  const Wd = 512, Hd = 256, c = mkCanvas(Wd, Hd), g = c.getContext("2d");
  const bg = g.createLinearGradient(0, 0, 0, Hd);
  bg.addColorStop(0, "#e9e6dc"); bg.addColorStop(0.5, "#faf8f2"); bg.addColorStop(1, "#e4e0d6");
  g.fillStyle = bg; g.fillRect(0, 0, Wd, Hd);
  for (const phase of [0, Math.PI]) {
    g.strokeStyle = "#b3262b"; g.lineWidth = 4.5; g.lineCap = "round";
    g.beginPath();
    for (let x = 0; x <= Wd; x += 4) {
      const y = 128 + Math.sin((x / Wd) * Math.PI * 4 + phase) * 58;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    // stitches
    g.lineWidth = 2.4;
    for (let x = 3; x <= Wd; x += 11) {
      const y = 128 + Math.sin((x / Wd) * Math.PI * 4 + phase) * 58;
      const dy = Math.cos((x / Wd) * Math.PI * 4 + phase) * 1.42;
      const len = 9;
      g.beginPath(); g.moveTo(x - dy * 0.35, y - len); g.lineTo(x + dy * 0.35, y + len); g.stroke();
    }
  }
  return c;
}

function paintBackstopWall() {
  // padded MLB-navy wall behind home plate — discreet lettering only, clean at telephoto zoom
  const Wd = 1024, Hd = 160, c = mkCanvas(Wd, Hd), g = c.getContext("2d");
  g.fillStyle = "#152c47"; g.fillRect(0, 0, Wd, Hd);
  for (let x = 0; x < Wd; x += 64) {
    const gr = g.createLinearGradient(x, 0, x + 64, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.30)"); gr.addColorStop(0.16, "rgba(255,255,255,0.05)");
    gr.addColorStop(0.85, "rgba(255,255,255,0.02)"); gr.addColorStop(1, "rgba(0,0,0,0.34)");
    g.fillStyle = gr; g.fillRect(x, 0, 64, Hd);
    g.fillStyle = "rgba(0,0,0,0.38)"; g.fillRect(x, 0, 2.5, Hd);
    for (let y = 22; y < Hd; y += 20) { g.fillStyle = "rgba(0,0,0,0.10)"; g.fillRect(x, y, 64, 1.6); }
    g.fillStyle = "rgba(255,255,255,0.035)"; g.fillRect(x + 2.5, 0, 1.2, Hd);
  }
  const vg = g.createLinearGradient(0, 0, 0, Hd);
  vg.addColorStop(0, "rgba(255,255,255,0.09)"); vg.addColorStop(0.5, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.38)");
  g.fillStyle = vg; g.fillRect(0, 0, Wd, Hd);
  // thin crimson LED accent strip along the top edge (field-level ribbon at Champions Field)
  g.fillStyle = "#8f1b28"; g.fillRect(0, 0, Wd, 12);
  g.fillStyle = "rgba(255,255,255,0.16)"; g.fillRect(0, 12, Wd, 2.5);
  // small crest well away from the tile seam so repeats never collide
  drawFit(g, "KIA TIGERS", Wd / 2, Hd * 0.46, 190, 34, { weight: 800, fill: "rgba(238,244,250,0.86)", condense: 0.9 });
  drawFit(g, "CHAMPIONS FIELD", Wd / 2, Hd * 0.74, 200, 17, { weight: 700, fill: "rgba(190,206,222,0.70)", condense: 0.9 });
  return c;
}
// ── 파울 구역 재구성용 텍스처 3종 (캔버스 1장씩 → 재질/메시 병합으로 드로우콜 절약) ──
function paintConcreteWall() {
  // 상부 데크 뒤벽·스탠드 끝 파사드용 콘크리트 패널 타일(6.5m × 6.5m, 256px) — 세로 기둥줄무늬 1.6m + 가로 층 띠 1.32m
  const S = 256, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(8842);
  g.fillStyle = "#434b56"; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 52) {
    g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(0, y, S, 3);
    g.fillStyle = "rgba(255,255,255,0.07)"; g.fillRect(0, y + 3, S, 2);
  }
  for (let x = 0; x < S; x += 64) {
    g.fillStyle = "rgba(0,0,0,0.20)"; g.fillRect(x, 0, 2.5, S);
    g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(x + 2.5, 0, 1.5, S);
  }
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * S, y = rnd() * S, a = 0.03 + rnd() * 0.04;
    g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255," + a + ")" : "rgba(0,0,0," + a + ")";
    g.fillRect(x, y, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  const vg = g.createLinearGradient(0, 0, 0, S);
  vg.addColorStop(0, "rgba(255,255,255,0.06)"); vg.addColorStop(0.5, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.16)");
  g.fillStyle = vg; g.fillRect(0, 0, S, S);
  return c;
}
function paintFoulWall() {
  // 8m × 1.5m 반복 패딩 벽 타일: MLB 남색 퀼팅 패널 + 8m마다 기아 레드 밴드(세로 핀스트라이프)
  const W = 512, H = 96, c = mkCanvas(W, H), g = c.getContext("2d");
  g.fillStyle = "#152c47"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) {
    const x = i * 32;
    const gr = g.createLinearGradient(x, 0, x + 32, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.30)"); gr.addColorStop(0.12, "rgba(255,255,255,0.09)");
    gr.addColorStop(0.55, "rgba(255,255,255,0.02)"); gr.addColorStop(0.88, "rgba(0,0,0,0.08)"); gr.addColorStop(1, "rgba(0,0,0,0.34)");
    g.fillStyle = gr; g.fillRect(x, 0, 32, H);
    g.fillStyle = "rgba(0,0,0,0.42)"; g.fillRect(x, 0, 2, H);
    g.fillStyle = "rgba(255,255,255,0.09)"; g.fillRect(x + 2, 0, 1, H);
  }
  g.fillStyle = "rgba(0,0,0,0.34)"; g.fillRect(0, H / 2 - 1, W, 2.4);
  g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(0, H / 2 + 1.4, W, 1.2);
  const bw = Math.round(1.1 / 8 * W);
  g.fillStyle = "#8a1826"; g.fillRect(0, 0, bw, H);
  const bg = g.createLinearGradient(0, 0, bw, 0);
  bg.addColorStop(0, "rgba(0,0,0,0.28)"); bg.addColorStop(0.5, "rgba(255,255,255,0.08)"); bg.addColorStop(1, "rgba(0,0,0,0.32)");
  g.fillStyle = bg; g.fillRect(0, 0, bw, H);
  // 붉은 띠 안 흰 세로 핀스트라이프 2줄 (팀 컬러 밴드)
  g.fillStyle = "rgba(240,244,248,0.86)"; g.fillRect(bw * 0.30, 0, 4, H); g.fillRect(bw * 0.62, 0, 4, H);
  g.fillStyle = "rgba(201,162,60,0.90)"; g.fillRect(bw - 4, 0, 4, H);
  g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(bw - 6, 0, 2, H);
  return c;
}
// ── 광주-기아 챔피언스 필드 재건축용 신규 텍스처 3종 (띠 전광판 · 외야 잔디광장 · 수림 실루엣) ──
function paintRibbonBoard() {
  // 띠 전광판(리본보드) — 22m × 1.29m 타일. 어두운 크림슨 패널 + 흰 글씨 + 금색 포인트 (하부·상부 데크 사이 띠 전광판)
  const W = 1024, H = 64, c = mkCanvas(W, H), g = c.getContext("2d");
  g.fillStyle = "#0c1827"; g.fillRect(0, 0, W, H);
  function seg(x0, x1, bg, txt, fg, fs) {
    g.fillStyle = bg; g.fillRect(x0, 0, x1 - x0, H);
    if (txt) drawFit(g, txt, (x0 + x1) / 2, H / 2 + 1, (x1 - x0) * 0.84, fs, { weight: 800, fill: fg, condense: 0.86 });
  }
  seg(0, 300, "#7e1622", "KIA TIGERS", "#f3f6fa", 34);
  seg(300, 352, "#b8922f", "KIA", "#1a1305", 24);
  seg(352, 692, "#0e1d31", "GWANGJU CHAMPIONS FIELD", "#e9eff6", 26);
  seg(692, 744, "#b8922f", "KBO", "#1a1305", 22);
  seg(744, 1024, "#7e1622", "KIA TIGERS", "#f3f6fa", 34);
  g.fillStyle = "rgba(0,0,0,0.45)";
  [0, 300, 352, 692, 744].forEach(function (x) { g.fillRect(x - 1.5, 0, 3, H); });
  g.fillStyle = "rgba(201,162,60,0.85)"; g.fillRect(0, 0, W, 3); g.fillRect(0, H - 3, W, 3);
  g.fillStyle = "rgba(2,6,12,0.30)";
  for (let y = 0; y < H; y += 4) for (let x = (y / 4 % 2) * 2; x < W; x += 4) g.fillRect(x, y, 1.5, 1.5);
  return c;
}
function paintLawn() {
  // 외야 잔디광장(잔디석) — 7m 타일. 깊은 야간 잔디 톤 + 잔디 결 + 은은한 줄무늬
  const S = 256, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(6113);
  g.fillStyle = "#1a4a2b"; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 64) { g.fillStyle = "rgba(255,255,255,0.028)"; g.fillRect(0, y, S, 32); }
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * S, y = rnd() * S, a = 0.035 + rnd() * 0.05;
    g.fillStyle = rnd() < 0.5 ? "rgba(160,220,160," + a + ")" : "rgba(0,10,4," + a + ")";
    g.fillRect(x, y, 1.6 + rnd() * 1.4, 1.6 + rnd() * 1.4);
  }
  return c;
}
function paintTreeline() {
  // 외야 뒤 어두운 수림 실루엣(개방형 구장 지평선) — 2048×128, 위쪽은 알파(밤하늘)
  const W = 2048, H = 128, c = mkCanvas(W, H), g = c.getContext("2d"), rnd = mulberry32(3301);
  g.clearRect(0, 0, W, H);
  g.fillStyle = "#08130f"; g.fillRect(0, H - 30, W, 30);
  for (let i = 0; i < 150; i++) {
    const x = rnd() * W, rw = 16 + rnd() * 30, rh = 22 + rnd() * 34;
    const cy = H - 26 - rnd() * 24;
    const tone = rnd();
    g.fillStyle = tone < 0.4 ? "#0a1a15" : (tone < 0.8 ? "#0c211a" : "#0e261d");
    g.beginPath(); g.ellipse(x, cy, rw, rh, 0, 0, Math.PI * 2); g.fill();
    if (x < 60) { g.beginPath(); g.ellipse(x + W, cy, rw, rh, 0, 0, Math.PI * 2); g.fill(); }
    if (x > W - 60) { g.beginPath(); g.ellipse(x - W, cy, rw, rh, 0, 0, Math.PI * 2); g.fill(); }
  }
  for (let i = 0; i < 16; i++) {
    const x = rnd() * W, rw = 10 + rnd() * 12, rh = 40 + rnd() * 26;
    g.fillStyle = "#0b1d17";
    g.beginPath(); g.ellipse(x, H - 18 - rh * 0.5, rw, rh, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = "#08130f"; g.fillRect(0, H - 22, W, 22);
  return c;
}
// Ragged dusty wear patch (transparent PNG canvas) for batters' boxes, mound landing & basepaths
function paintWornPatch(seed) {
  const S = 256, c = mkCanvas(S, S), g = c.getContext("2d"), rnd = mulberry32(seed || 77);
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 460; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.pow(rnd(), 0.7) * S * 0.47;
    const x = S / 2 + Math.cos(a) * rr, y = S / 2 + Math.sin(a) * rr * (0.74 + rnd() * 0.26);
    const rad = 7 + rnd() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const dark = rnd() < 0.55;
    const col = dark ? "88,58,32" : "178,138,98";
    const al = (dark ? 0.12 : 0.10) * Math.max(0, 1 - rr / (S * 0.5));
    gr.addColorStop(0, "rgba(" + col + "," + al.toFixed(3) + ")"); gr.addColorStop(1, "rgba(" + col + ",0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  return c;
}

function paintGlow() {
  const S = 128, c = mkCanvas(S, S), g = c.getContext("2d");
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.22, "rgba(255,255,255,0.62)");
  gr.addColorStop(0.55, "rgba(255,255,255,0.18)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return c;
}

// ── 슬라이딩 흙먼지용 무광 흙 텍스처 ──
//   흰 발광(glowTex) 대신 따뜻한 황토/베이지 톤의 불규칙한 먼지 덩어리: 부드러운 원형 그라데이션 여러 겹으로
//   가장자리 알파가 0까지 페더되고, 미세한 입자 얼룩(어두운 황토·밝은 베이지)을 섞어 밝은 주간 내야에서도
//   반짝이지 않는 무광 먼지로 보이게 한다 (NormalBlending + vertex alpha로 수명 페이드).
function paintDust() {
  const S = 96, c = mkCanvas(S, S), g = c.getContext("2d");
  const rnd = mulberry32(4517);
  const puff = (x, y, r, a, rgb) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(" + rgb + "," + a.toFixed(3) + ")");
    gr.addColorStop(0.55, "rgba(" + rgb + "," + (a * 0.52).toFixed(3) + ")");
    gr.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  // 중심 구름(따뜻한 베이지) + 가장자리로 퍼지는 황토 기운 덩어리들
  puff(S / 2, S / 2, S * 0.40, 0.46, "222,199,163");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.7, rd = 7 + rnd() * 10;
    puff(S / 2 + Math.cos(a) * rd, S / 2 + Math.sin(a) * rd, 13 + rnd() * 10, 0.16 + rnd() * 0.12, (i % 2) ? "206,177,137" : "231,210,176");
  }
  // 무광 흙 알갱이 얼룩 (가까이서 봐도 발광·반짝임 없이 거친 흙먼지 결)
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, rd = Math.sqrt(rnd()) * S * 0.33;
    puff(S / 2 + Math.cos(a) * rd, S / 2 + Math.sin(a) * rd, 1.6 + rnd() * 3.0, 0.07 + rnd() * 0.09, rnd() < 0.55 ? "178,147,109" : "240,223,194");
  }
  return c;
}

function paintWoodBat() {
  const Wd = 64, Hd = 256, c = mkCanvas(Wd, Hd), g = c.getContext("2d");
  // barrel wood (top part of canvas = barrel end)
  const gr = g.createLinearGradient(0, 0, 0, Hd);
  gr.addColorStop(0, "#e1ad63"); gr.addColorStop(0.35, "#d29a52"); gr.addColorStop(0.6, "#c8914c"); gr.addColorStop(1, "#b8843f");
  g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd);
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = "rgba(90,52,20," + (0.08 + Math.random() * 0.12) + ")"; g.lineWidth = 1;
    const x = Math.random() * Wd;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (Math.random() - 0.5) * 8, Hd * 0.58); g.stroke();
  }
  // black grip tape on handle (bottom 46% of bat; canvas bottom = v=0 = knob)
  const gt = Hd * 0.52;
  g.fillStyle = "#141518"; g.fillRect(0, Hd - gt, Wd, gt);
  for (let y = Hd - gt; y < Hd; y += 9) {
    g.fillStyle = "rgba(255,255,255,0.055)"; g.fillRect(0, y, Wd, 2.5);
    g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0, y + 4.5, Wd, 1.5);
  }
  // brand band near taper
  g.fillStyle = "#2a1a0c"; g.fillRect(0, Hd * 0.415, Wd, 9);
  return c;
}

function paintNumber(num, trim) {
  const S = 128, c = mkCanvas(S, S), g = c.getContext("2d");
  g.clearRect(0, 0, S, S);
  g.font = "700 96px 'Barlow Condensed', Pretendard, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 7; g.strokeStyle = trim || "rgba(0,0,0,0.45)"; g.strokeText(String(num), S / 2, S / 2 + 4);
  g.fillStyle = "#f4f7fa"; g.fillText(String(num), S / 2, S / 2 + 4);
  return c;
}


// ── scoreboard (LED, refreshed whenever the score bug updates) ──
let scoreboardCanvas = null, scoreboardTex = null, lastScoreKey = "";
// 48차: 전광판 더티 플래그 — ① 재그리기 횟수(검증용) ② 캔버스가 바뀌어 GPU 업로드(렌더 1회)가 필요한 상태
let scoreboardPaintCount = 0, scoreboardDirty = false;
function paintScoreboard() {
  if (!scoreboardCanvas) return;
  scoreboardPaintCount++;
  if (scoreboardGeneralPreset) { paintScoreboardGeneral(); return; }   // 19차: KBO 다른 9곳 구장 — 범용 전광판 페인터
  // 광주-기아 챔피언스 필드 중앙 전광판 — 35m × 15m 비율(캔버스 1024×440 = 2.33:1). 깔끔한 점수판 유지.
  const Wd = 1024, Hd = 440, g = scoreboardCanvas.getContext("2d");
  g.fillStyle = "#04101c"; g.fillRect(0, 0, Wd, Hd);
  // bezel
  g.strokeStyle = "#22415f"; g.lineWidth = 8; g.strokeRect(8, 8, Wd - 16, Hd - 16);
  g.strokeStyle = "rgba(255,255,255,0.07)"; g.lineWidth = 2; g.strokeRect(18, 18, Wd - 36, Hd - 36);
  // ── top band: inning ──
  g.fillStyle = "rgba(255,209,102,0.10)"; g.fillRect(30, 26, Wd - 60, 56);
  g.fillStyle = "rgba(255,209,102,0.50)"; g.fillRect(30, 26, Wd - 60, 3);
  const innTxt = (S.inning >= 100 ? "" : S.inning + "회") + (S.half === "bottom" ? " 말" : " 초");
  drawFit(g, innTxt, Wd / 2, 56, 300, 44, { weight: 800, fill: "#ffd166" });
  drawFit(g, "KBO", 74, 56, 70, 22, { weight: 700, fill: "#7da6c9", align: "left" });
  drawFit(g, "NIGHT GAME", Wd - 44, 56, 178, 22, { weight: 700, fill: "#7da6c9", align: "right" });

  // ── team blocks ──
  function teamBlock(x0, name, color, score, alignSide) {
    const bw = 300, top = 96;
    const barX = alignSide === "left" ? x0 : x0 + bw - 12;
    g.fillStyle = color; g.fillRect(barX, top, 12, 214);
    g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(barX, top, 12, 4);
    const nameX = alignSide === "left" ? x0 + 24 : x0 + bw - 24;
    drawFit(g, name, nameX, top + 20, 212, 46, { weight: 800, fill: color, align: alignSide === "left" ? "left" : "right" });
    const bx = x0 + 6, by = top + 46, bwid = bw - 12, bh = 168;
    g.fillStyle = "rgba(255,255,255,0.055)"; g.fillRect(bx, by, bwid, bh);
    g.strokeStyle = "rgba(140,180,220,0.42)"; g.lineWidth = 3; g.strokeRect(bx, by, bwid, bh);
    drawFit(g, String(score), x0 + bw / 2, by + bh / 2 + 6, bwid - 40, 158, { weight: 800, fill: "#ffffff" });
  }
  teamBlock(38, TEAMS.home.name || "LIONS", TEAMS.home.sb || "#ff6b6b", S.runs.home, "left");    // 6차: 팀 테마 반영 (기본 LIONS/EAGLES 동일)
  teamBlock(Wd - 338, TEAMS.away.name || "EAGLES", TEAMS.away.sb || "#6fb1ff", S.runs.away, "right");
  drawFit(g, ":", Wd / 2, 230, 56, 132, { weight: 800, fill: "#ffd166" });
  drawFit(g, "vs", Wd / 2, 158, 56, 24, { weight: 700, fill: "#6f8fae" });

  // ── footer ──
  g.fillStyle = "rgba(140,180,220,0.25)"; g.fillRect(56, 336, Wd - 112, 2);
  drawFit(g, "KBO LEAGUE  ·  NIGHT GAME", Wd / 2, 382, 660, 30, { weight: 700, fill: "#9bb8d2" });

  // ── LED dot matrix / scanline overlay so it reads as a stadium video board ──
  g.fillStyle = "rgba(2,6,12,0.34)";
  for (let y = 0; y < Hd; y += 6) for (let x = (y / 6 % 2) * 3; x < Wd; x += 6) g.fillRect(x, y, 2.2, 2.2);
  const sc = g.createLinearGradient(0, 0, 0, Hd);
  sc.addColorStop(0, "rgba(255,255,255,0.05)"); sc.addColorStop(0.5, "rgba(0,0,0,0)"); sc.addColorStop(1, "rgba(0,0,0,0.18)");
  g.fillStyle = sc; g.fillRect(0, 0, Wd, Hd);
  if (scoreboardTex) scoreboardTex.needsUpdate = true;
}
// 19차: KBO 9곳 구장 범용 전광판 페인터 — scoreboardCanvas 비율(비보드 63.4×18 → 3.52:1 등)에 맞춰 비례 배치
function paintScoreboardGeneral() {
  const preset = scoreboardGeneralPreset; if (!preset || !scoreboardCanvas) return;
  const c = scoreboardCanvas, Wd = c.width, Hd = c.height, g = c.getContext("2d");
  const C = preset.colors, accent = C.bannerAccent || "#ffd166";
  g.fillStyle = C.scoreboardBg || "#07162e"; g.fillRect(0, 0, Wd, Hd);
  // bezel
  g.strokeStyle = accent; g.lineWidth = 6; g.globalAlpha = 0.8; g.strokeRect(6, 6, Wd - 12, Hd - 12); g.globalAlpha = 1;
  g.strokeStyle = "rgba(255,255,255,0.08)"; g.lineWidth = 2; g.strokeRect(14, 14, Wd - 28, Hd - 28);
  // top band: inning
  const topH = Hd * 0.14;
  g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(Wd * 0.03, topH * 0.22, Wd * 0.94, topH * 0.72);
  const innTxt = (S.inning >= 100 ? "" : S.inning + "회") + (S.half === "bottom" ? " 말" : " 초");
  drawFit(g, innTxt, Wd * 0.5, topH * 0.60, Wd * 0.24, Math.round(topH * 0.62), { weight: 800, fill: "#ffd166" });
  drawFit(g, "KBO", Wd * 0.05, topH * 0.60, Wd * 0.09, Math.round(topH * 0.40), { weight: 700, fill: "#9bb8d2", align: "left" });
  drawFit(g, preset.shortName + " · NIGHT GAME", Wd * 0.95, topH * 0.60, Wd * 0.28, Math.round(topH * 0.36), { weight: 700, fill: "#9bb8d2", align: "right" });
  // team blocks
  const top = Hd * 0.185, bh = Hd * 0.60, bw = Wd * 0.37;
  function block(x0, name, color, score, side) {
    const barX = side === "left" ? x0 : x0 + bw - 10;
    g.fillStyle = color; g.fillRect(barX, top, 10, bh * 0.34);
    g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(barX, top, 10, 3);
    const nameX = side === "left" ? x0 + 20 : x0 + bw - 20;
    drawFit(g, name, nameX, top + bh * 0.085, bw - 44, Math.round(bh * 0.20), { weight: 800, fill: color, align: side === "left" ? "left" : "right" });
    const bx = x0 + 4, by = top + bh * 0.18, bwid = bw - 8, bh2 = bh * 0.82;
    g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(bx, by, bwid, bh2);
    g.strokeStyle = "rgba(160,190,220,0.40)"; g.lineWidth = 2.5; g.strokeRect(bx, by, bwid, bh2);
    drawFit(g, String(score), x0 + bw / 2, by + bh2 / 2 + 4, bwid - 44, Math.round(bh2 * 0.72), { weight: 800, fill: "#ffffff" });
  }
  block(Wd * 0.045, TEAMS.home.name || "HOME", TEAMS.home.sb || TEAMS.home.main || "#ff6b6b", S.runs.home, "left");
  block(Wd - Wd * 0.045 - bw, TEAMS.away.name || "AWAY", TEAMS.away.sb || TEAMS.away.main || "#6fb1ff", S.runs.away, "right");
  drawFit(g, ":", Wd * 0.5, top + bh * 0.56, Wd * 0.05, Math.round(bh * 0.56), { weight: 800, fill: "#ffd166" });
  drawFit(g, "VS", Wd * 0.5, top + bh * 0.12, Wd * 0.05, Math.round(bh * 0.14), { weight: 700, fill: "#7f9bb8" });
  // footer
  g.fillStyle = "rgba(160,190,220,0.22)"; g.fillRect(Wd * 0.05, Hd * 0.845, Wd * 0.9, 2);
  drawFit(g, "KBO LEAGUE  ·  " + preset.name, Wd * 0.5, Hd * 0.915, Wd * 0.86, Math.round(Hd * 0.078), { weight: 700, fill: "#9bb8d2" });
  // LED dot matrix / scanline overlay
  g.fillStyle = "rgba(2,6,12,0.32)";
  for (let y = 0; y < Hd; y += 6) for (let x = (y / 6 % 2) * 3; x < Wd; x += 6) g.fillRect(x, y, 2.2, 2.2);
  const sc = g.createLinearGradient(0, 0, 0, Hd);
  sc.addColorStop(0, "rgba(255,255,255,0.05)"); sc.addColorStop(0.5, "rgba(0,0,0,0)"); sc.addColorStop(1, "rgba(0,0,0,0.18)");
  g.fillStyle = sc; g.fillRect(0, 0, Wd, Hd);
  if (scoreboardTex) scoreboardTex.needsUpdate = true;
}
function paintScoreboardBase() {
  // 전광판 아래 어두운 구조 패널 + 은은한 KIA 오벌 마크 (실제 챔피언스 필드 중앙 전광판)
  const Wd = 512, Hd = 80, c = mkCanvas(Wd, Hd), g = c.getContext("2d");
  g.fillStyle = "#0a1829"; g.fillRect(0, 0, Wd, Hd);
  g.fillStyle = "rgba(0,0,0,0.35)"; for (let x = 32; x < Wd; x += 64) g.fillRect(x, 0, 2, Hd);
  g.fillStyle = "rgba(255,255,255,0.05)"; for (let x = 34; x < Wd; x += 64) g.fillRect(x, 0, 1, Hd);
  g.strokeStyle = "#b02233"; g.lineWidth = 4;
  g.beginPath(); g.ellipse(Wd / 2, Hd / 2, 76, 28, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(176,34,51,0.18)"; g.fill(); g.stroke();
  drawFit(g, "KIA", Wd / 2, Hd / 2 + 1, 110, 36, { weight: 900, fill: "#e8eef4" });
  return c;
}
// 48차: 전광판에 실제로 그려지는 값만 키에 넣는다 — 이닝·초/말·양 팀 점수 + 팀 이름/색 + 구장(범용 페인터 문구).
//   값이 하나라도 바뀔 때만 캔버스를 다시 그리고(더티) GPU 텍스처를 갱신한다 — 변화 없는 프레임 재그리기 0회.
function scoreboardKey() {
  const h = TEAMS.home || {}, a = TEAMS.away || {};
  return S.runs.home + ":" + S.runs.away + ":" + S.inning + ":" + S.half + ":" +
    (h.name || "") + "|" + (a.name || "") + "|" + (h.sb || h.main || "") + "|" + (a.sb || a.main || "") + "|" + currentStadiumId;
}
function updateScoreboard3D() {
  if (!scoreboardCanvas) return;
  const key = scoreboardKey();
  if (key === lastScoreKey) return;
  lastScoreKey = key;
  paintScoreboard();
  scoreboardDirty = true;   // 48차: 캔버스가 바뀌었으니 다음 렌더에서 텍스처가 올라가게 표시(일시정지 중에도 1회 렌더)
}

// ─────────────────────────────────────────────────────────────
// Field & stadium geometry
// ─────────────────────────────────────────────────────────────
function buildSkyAndLights() {
  // gradient night-sky dome
  const geo = new T3.SphereGeometry(650, 24, 14);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const cTop = new T3.Color(0x02070f), cMid = new T3.Color(0x081d33), cHor = new T3.Color(0x14375a);
  const tmp = new T3.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / 650));
    if (t < 0.22) tmp.copy(cHor).lerp(cMid, t / 0.22);
    else tmp.copy(cMid).lerp(cTop, Math.min(1, (t - 0.22) / 0.55));
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new T3.BufferAttribute(cols, 3));
  const sky = new T3.Mesh(geo, new T3.MeshBasicMaterial({ vertexColors: true, side: T3.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  scene.add(sky);
  // stars
  const rnd = mulberry32(99), sp = [];
  for (let i = 0; i < 110; i++) {
    const a = rnd() * Math.PI * 2, e = 0.50 + rnd() * 0.95, R = 600; // high sky only — keeps the low horizon clean
    sp.push(Math.cos(e) * Math.sin(a) * R, Math.sin(e) * R, Math.cos(e) * Math.cos(a) * R);
  }
  const sg = new T3.BufferGeometry();
  sg.setAttribute("position", new T3.Float32BufferAttribute(sp, 3));
  const stars = new T3.Points(sg, new T3.PointsMaterial({ color: 0xbfd8ff, size: 0.9, sizeAttenuation: false, transparent: true, opacity: 0.28, fog: false, depthWrite: false }));
  scene.add(stars);

  // large park ground beyond the walls
  const outer = new T3.Mesh(new T3.CircleGeometry(430, 48), new T3.MeshLambertMaterial({ color: 0x0a1522 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.08;
  worldGroup.add(outer);
}

function addFlatShape(pts, mat, y) {
  // pts: [[x,z], ...] world; shape built in XY with y = -z so that rotating -90° about X lands on (x, z)
  const sh = new T3.Shape();
  sh.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], -pts[i][1]);
  sh.closePath();
  const geo = new T3.ShapeGeometry(sh);
  const m = new T3.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}
function addGroundStrip(x1, z1, x2, z2, width, mat, y) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
  const m = new T3.Mesh(new T3.PlaneGeometry(width, len), mat);
  m.rotation.order = "YXZ";
  m.rotation.y = Math.atan2(dx, dz);
  m.rotation.x = -Math.PI / 2;
  m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  m.receiveShadow = true;
  return m;
}

function buildField(preset) {
  const half = Math.PI / 4;
  const FL = FENCE_DIST * Math.SQRT1_2;
  // main field textured plane
  const fieldTex = toTexture(paintFieldTexture(preset));
  const fw = FT.x1 - FT.x0, fd = FT.z1 - FT.z0;
  const plane = new T3.Mesh(new T3.PlaneGeometry(fw, fd, 1, 1), new T3.MeshStandardMaterial({ map: fieldTex, roughness: 0.97, metalness: 0 }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.set((FT.x0 + FT.x1) / 2, 0, (FT.z0 + FT.z1) / 2);
  plane.receiveShadow = true;
  stadiumRoot.add(plane);

  // ── infield layers (crisp high-res dirt) ──
  const dirtTile = toTexture(paintDirtTile(preset), { repeat: [1, 1] });
  function dirtMat(scale) {
    const t = dirtTile.clone(); t.needsUpdate = true;
    t.wrapS = T3.RepeatWrapping; t.wrapT = T3.RepeatWrapping; t.repeat.set(1 / scale, 1 / scale);
    return new T3.MeshStandardMaterial({ map: t, roughness: 1.0, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  }
  const mDirtIn = dirtMat(2.6);
  const dirtDiamond = addFlatShape([[0, -2.0], [23.2, 19.4], [0, 41.6], [-23.2, 19.4]], mDirtIn, 0.008);
  stadiumRoot.add(dirtDiamond);

  // grass inside the diamond (mown grass texture)
  const iGrassC = mkCanvas(256, 256), ig = iGrassC.getContext("2d"), rnd = mulberry32(2121);
  ig.fillStyle = (!preset || preset.id === "gwangju-kia") ? "#1a5a2c" : hexShade(preset.colors.grass, -0.18); ig.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) { ig.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.05)"; ig.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
  const igTex = toTexture(iGrassC, { repeat: [1 / 3.5, 1 / 3.5] });
  const mGrassIn = new T3.MeshStandardMaterial({ map: igTex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const grassDiamond = addFlatShape([[0, 5.8], [16.4, 19.4], [0, 33.4], [-16.4, 19.4]], mGrassIn, 0.016);
  stadiumRoot.add(grassDiamond);

  // dirt cut-outs around bases + mound circle
  const mDirtDisk = dirtMat(2.2);
  function addDirtDisk(x, z, r, y, mat) {
    const m = new T3.Mesh(new T3.CircleGeometry(r, 28), mat || mDirtDisk);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; stadiumRoot.add(m); return m;
  }
  for (let i = 1; i <= 3; i++) addDirtDisk(BASE_POS[i].x, BASE_POS[i].z, 2.7, 0.024);
  addDirtDisk(0, MOUND_Z, 2.85, 0.024);

  // home plate dirt circle (high-res, 512px over 9.2m)
  const homeTex = toTexture(paintHomeDirt(preset));
  const hc = new T3.Mesh(new T3.CircleGeometry(4.6, 40), new T3.MeshStandardMaterial({ map: homeTex, roughness: 1.0, transparent: true }));
  hc.rotation.x = -Math.PI / 2; hc.position.set(0, 0.028, 0.2); hc.receiveShadow = true; stadiumRoot.add(hc);

  // ── weathered wear: batter's boxes, plate area, mound landing, base cutouts, running lanes ──
  const wornTex = toTexture(paintWornPatch(4711));
  function addWear(x, z, w, d, rot, y, opacity) {
    // 15개 마모 패치 모두 같은 텍스처(반복·회전 동일) → clone 없이 wornTex 1개 공유 (GPU 텍스처 15개 → 1개)
    const m = new T3.Mesh(new T3.PlaneGeometry(w, d), new T3.MeshStandardMaterial({ map: wornTex, transparent: true, opacity: opacity == null ? 0.9 : opacity, roughness: 1.0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    m.rotation.order = "YXZ"; m.rotation.y = rot || 0; m.rotation.x = -Math.PI / 2;
    m.position.set(x, y == null ? 0.031 : y, z); m.receiveShadow = true; stadiumRoot.add(m); return m;
  }
  addWear(-0.90, 0.55, 4.4, 3.6, 0, 0.032, 0.95);   // home plate / right-handed box
  addWear(0.86, 0.55, 3.2, 3.2, 0, 0.032, 0.55);    // left-handed box (lighter wear)
  addWear(0.0, -0.95, 3.4, 2.4, 0, 0.032, 0.55);    // dirt behind the plate
  addWear(0, MOUND_Z - 0.75, 1.7, 2.5, 0, 0.286, 0.85); // mound landing strip in front of the rubber
  addWear(0, MOUND_Z + 0.25, 2.2, 1.3, 0, 0.286, 0.45);  // scuffed dirt around the rubber
  for (let i = 1; i <= 3; i++) addWear(BASE_POS[i].x, BASE_POS[i].z, 3.6, 3.6, 0, 0.033, 0.55);
  const lanes = [[0, 0.2, BASE_POS[1].x, BASE_POS[1].z], [BASE_POS[1].x, BASE_POS[1].z, BASE_POS[2].x, BASE_POS[2].z], [BASE_POS[2].x, BASE_POS[2].z, BASE_POS[3].x, BASE_POS[3].z], [BASE_POS[3].x, BASE_POS[3].z, 0, 0.2]];
  lanes.forEach(function (L) {
    const dx = L[2] - L[0], dz = L[3] - L[1], len = Math.hypot(dx, dz);
    addWear((L[0] + L[2]) / 2, (L[1] + L[3]) / 2, 1.3, len, Math.atan2(dx, dz), 0.029, 0.42);
  });

  // ── lines & plates ──
  const whiteLine = new T3.MeshStandardMaterial({ color: 0xf3f6fa, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const lineY = 0.042;
  // foul lines
  stadiumRoot.add(addGroundStrip(0, 0.0, -FL, FL, 0.14, whiteLine, lineY));
  stadiumRoot.add(addGroundStrip(0, 0.0, FL, FL, 0.14, whiteLine, lineY));
  // batter's boxes
  [-1, 1].forEach(function (sd) {
    const xa = sd * 0.42, xb = sd * 1.42, z0 = -0.15, z1 = 1.75, w = 0.055;
    stadiumRoot.add(addGroundStrip(xa, z0, xb, z0, w, whiteLine, lineY));
    stadiumRoot.add(addGroundStrip(xa, z1, xb, z1, w, whiteLine, lineY));
    stadiumRoot.add(addGroundStrip(xa + sd * w * 0.5, z0, xa + sd * w * 0.5, z1, w, whiteLine, lineY));
    stadiumRoot.add(addGroundStrip(xb + sd * w * 0.5, z0, xb + sd * w * 0.5, z1, w, whiteLine, lineY));
  });
  // catcher's box faint lines
  const dimLine = new T3.MeshStandardMaterial({ color: 0xdfe7ee, roughness: 0.8, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  stadiumRoot.add(addGroundStrip(-0.6, -1.8, 0.6, -1.8, 0.05, dimLine, lineY));
  stadiumRoot.add(addGroundStrip(-0.6, -1.8, -0.6, -0.1, 0.05, dimLine, lineY));
  stadiumRoot.add(addGroundStrip(0.6, -1.8, 0.6, -0.1, 0.05, dimLine, lineY));

  // home plate (pentagon, slightly raised)
  const hpShape = new T3.Shape();
  hpShape.moveTo(-0.22, -0.22); hpShape.lineTo(0.22, -0.22); hpShape.lineTo(0.22, -0.02); hpShape.lineTo(0, 0.20); hpShape.lineTo(-0.22, -0.02); hpShape.closePath();
  const hpGeo = new T3.ExtrudeGeometry(hpShape, { depth: 0.035, bevelEnabled: false });
  const hpMesh = new T3.Mesh(hpGeo, new T3.MeshStandardMaterial({ color: 0xf7f9fb, roughness: 0.55 }));
  hpMesh.rotation.x = -Math.PI / 2; hpMesh.position.set(0, 0.042, 0.0); hpMesh.receiveShadow = true; hpMesh.castShadow = true;
  stadiumRoot.add(hpMesh);

  // bases
  const baseMat = new T3.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  for (let i = 1; i <= 3; i++) {
    const b = new T3.Mesh(new T3.BoxGeometry(0.44, 0.09, 0.44), baseMat);
    b.position.set(BASE_POS[i].x, 0.065, BASE_POS[i].z); b.rotation.y = Math.PI / 4;
    b.castShadow = true; b.receiveShadow = true; stadiumRoot.add(b);
  }

  // ── pitcher's mound ──
  const moundTex = dirtTile.clone(); moundTex.needsUpdate = true; moundTex.wrapS = moundTex.wrapT = T3.RepeatWrapping; moundTex.repeat.set(3, 3);
  const mound = new T3.Mesh(new T3.CylinderGeometry(1.85, 2.85, 0.27, 36, 1), new T3.MeshStandardMaterial({ map: moundTex, roughness: 1.0 }));
  mound.position.set(0, 0.135, MOUND_Z); mound.receiveShadow = true; mound.castShadow = false; stadiumRoot.add(mound);
  const rubber = new T3.Mesh(new T3.BoxGeometry(0.62, 0.035, 0.16), new T3.MeshStandardMaterial({ color: 0xf5f7fa, roughness: 0.6 }));
  rubber.position.set(0, 0.288, MOUND_Z); rubber.castShadow = true; rubber.receiveShadow = true; stadiumRoot.add(rubber);
  // mound top flat disk to hide cylinder cap seam
  const mt = new T3.Mesh(new T3.CircleGeometry(1.85, 36), new T3.MeshStandardMaterial({ map: moundTex, roughness: 1.0 }));
  mt.rotation.x = -Math.PI / 2; mt.position.set(0, 0.271, MOUND_Z); mt.receiveShadow = true; stadiumRoot.add(mt);
}

function makeArcWall(r, y0, y1, a1Deg, a2Deg, segs, mat, inward) {
  const thetaStart = a1Deg * Math.PI / 180, thetaLen = (a2Deg - a1Deg) * Math.PI / 180;
  const geo = new T3.CylinderGeometry(r, r, y1 - y0, segs, 1, true, thetaStart, thetaLen);
  const m = new T3.Mesh(geo, mat);
  m.position.y = (y0 + y1) / 2;
  return m;
}
// ── 담장 직격 펜스 미세 반동(시각 전용): 공이 맞은 각도 주변 섹션만 0.22초 동안 바깥으로 살짝 튕겼다 복귀(감쇠 사인) ──
let fenceShake = null;
const fenceDeform = [];
const FENCE_SHAKE_DUR = 0.22, FENCE_SHAKE_SPAN = 0.085;   // 좌우 약 ±4.9°(약 8m) 섹션
function registerFenceMesh(m) {
  const pa = m.geometry && m.geometry.attributes && m.geometry.attributes.position;
  if (pa) fenceDeform.push({ arr: pa, base: new Float32Array(pa.array) });
}
function updateFenceShake(dt) {
  if (!fenceShake || !fenceDeform.length) return;
  const fs = fenceShake;
  fs.t += dt;
  const u = fs.t / FENCE_SHAKE_DUR;
  const off = u >= 1 ? 0 : fs.amp * Math.sin(Math.PI * u) * (1 - 0.30 * u);
  for (let d = 0; d < fenceDeform.length; d++) {
    const f = fenceDeform[d], a = f.arr.array, b = f.base;
    for (let i = 0; i < a.length; i += 3) {
      const bx = b[i], bz = b[i + 2];
      const r = Math.hypot(bx, bz) || 1;
      let da = Math.atan2(bx, bz) - fs.ang;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      let w = 0;
      if (Math.abs(da) < FENCE_SHAKE_SPAN) { const c = Math.cos(da / FENCE_SHAKE_SPAN * Math.PI * 0.5); w = c * c; }
      const k = off * w / r;
      a[i] = bx + bx * k; a[i + 2] = bz + bz * k;
    }
    f.arr.needsUpdate = true;
  }
  if (u >= 1) fenceShake = null;
}

// ── 경량 병합 지오메트리 빌더 (파울 구역 재구성: 재질별 1메시로 합쳐 드로우콜 최소화) ──
function mergeBuilder() {
  const pos = [], uv = [], idx = [];
  return {
    quad: function (a, b, c, d, ua, ub, uc, ud) {
      const n = pos.length / 3;
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1], ud[0], ud[1]);
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    },
    tri: function (a, b, c, ua, ub, uc) {
      const n = pos.length / 3;
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
      idx.push(n, n + 1, n + 2);
    },
    build: function (mat) {
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new T3.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new T3.Mesh(g, mat); m.receiveShadow = false; m.castShadow = false;
      return m;
    }
  };
}
function buildStadiumKIA() {
  const half = Math.PI / 4;
  const FL = FENCE_DIST * Math.SQRT1_2;
  const D2R = Math.PI / 180;
  // ═════════════════════════════════════════════════════════════════
  // 광주-기아 챔피언스 필드(Gwangju-KIA Champions Field) 기준 재건축
  //  · 외야: MLB 남색 패딩 펜스(게임 펜스 3.2m 유지) + 완만한 잔디광장(잔디석) + 중앙 대형 전광판(35m×15m 비율) + 탁 트인 밤하늘 + 어두운 수림
  //  · 내야: 파울 폴~파울 폴 연속 2단 그랜드스탠드(하부 16°·상부 32°) + 데크 사이 띠 전광판(리본보드) + 얇은 캔틸레버 지붕
  //  · 사람 점 0 · 알록달록 광고 0 · 잔디 위로 튀어나온 건물 0 (기존 높은 원형 외야 스탠드·파울 상부 페시아 삭제)
  // ═════════════════════════════════════════════════════════════════

  // ── 1) outfield wall: MLB navy padded fence (3.2m) + slim cap + foul poles ──
  const wallTex = toTexture(paintWallTexture());
  const wallMat = new T3.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0, side: T3.BackSide });
  const wall = makeArcWall(FENCE_DIST, 0, FENCE_H, -45, 45, 64, wallMat);
  wall.receiveShadow = true;
  worldGroup.add(wall);
  registerFenceMesh(wall);
  const wallCapMat = new T3.MeshLambertMaterial({ color: 0x1b3554, side: T3.DoubleSide });
  const railMesh = makeArcWall(FENCE_DIST + 0.03, FENCE_H, FENCE_H + 0.10, -45, 45, 64, wallCapMat);
  worldGroup.add(railMesh);
  registerFenceMesh(railMesh);
  // back side of the wall (seen from the lawn / high camera)
  worldGroup.add(makeArcWall(FENCE_DIST + 0.35, 0, FENCE_H + 0.12, -45, 45, 48, new T3.MeshLambertMaterial({ color: 0x0b1a2c })));
  const poleMat = new T3.MeshStandardMaterial({ color: 0xffd21f, roughness: 0.45, emissive: 0x4a3600 });
  [-1, 1].forEach(function (s) {
    const p = new T3.Mesh(new T3.CylinderGeometry(0.12, 0.12, 16, 8), poleMat);
    p.position.set(s * FL, 8, FL); worldGroup.add(p);
  });

  // ── 2) batter's eye (dark green screen in dead centre — 3.4m) ──
  const beTex = toTexture(paintBattersEye(), { repeat: [2, 1] });
  const beMat = new T3.MeshStandardMaterial({ map: beTex, roughness: 0.92 });
  const be = new T3.Mesh(new T3.BoxGeometry(21, 3.4, 1.2), new T3.MeshLambertMaterial({ color: 0x0b3a22 }));
  be.position.set(0, FENCE_H + 1.7, 93.6);
  be.castShadow = false; be.receiveShadow = false;
  worldGroup.add(be);
  const beFace = new T3.Mesh(new T3.PlaneGeometry(21, 3.4), beMat);
  beFace.position.set(0, FENCE_H + 1.7, 92.98); beFace.rotation.y = Math.PI;
  worldGroup.add(beFace);

  // ── 3) centre-field LED scoreboard — 35m × 15m 비율 (화면 32.6m × 14.0m) ──
  scoreboardCanvas = mkCanvas(1024, 440);
  scoreboardTex = toTexture(scoreboardCanvas);
  scoreboardTex.wrapS = T3.RepeatWrapping; scoreboardTex.repeat.x = -1; scoreboardTex.offset.x = 1;
  paintScoreboard();
  const sbFrameMat = new T3.MeshLambertMaterial({ color: 0x0a1829 });
  const sbBack = new T3.Mesh(new T3.BoxGeometry(34.2, 17.0, 1.3), sbFrameMat);
  sbBack.position.set(0, 14.1, 101.2); worldGroup.add(sbBack);
  const sbFace = new T3.Mesh(new T3.PlaneGeometry(32.6, 14.0), new T3.MeshBasicMaterial({ map: scoreboardTex, fog: false }));
  sbFace.position.set(0, 14.95, 100.53); sbFace.rotation.y = Math.PI; worldGroup.add(sbFace);
  // dark lower panel under the screen with a discreet KIA oval
  const sbBaseTex = toTexture(paintScoreboardBase());
  sbBaseTex.wrapS = T3.RepeatWrapping; sbBaseTex.repeat.x = -1; sbBaseTex.offset.x = 1;   // 월드 미러 보정 → KIA 마크가 좌→우로 읽힘
  const sbBaseFace = new T3.Mesh(new T3.PlaneGeometry(16.0, 2.3), new T3.MeshBasicMaterial({ map: sbBaseTex, fog: false }));
  sbBaseFace.position.set(0, 6.75, 100.52); sbBaseFace.rotation.y = Math.PI; worldGroup.add(sbBaseFace);
  [-10.5, 10.5].forEach(function (x) { const s = new T3.Mesh(new T3.BoxGeometry(1.2, 6.2, 1.2), sbFrameMat); s.position.set(x, 3.1, 101.4); worldGroup.add(s); });

  // ── 4) outfield lawn plaza (잔디광장 · 잔디석) — old tall outfield stands completely removed ──
  const lawnB = mergeBuilder();
  (function buildLawn() {
    const prof = [[FENCE_DIST + 0.35, 2.55], [99.5, 4.05], [106, 5.55], [110, 6.2], [113.5, 6.2], [116.5, 0.0]];
    const a1 = -46 * D2R, a2 = 46 * D2R, segs = 40;
    const cum = [0];
    for (var k = 1; k < prof.length; k++) cum.push(cum[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
    for (var i = 0; i < segs; i++) {
      var t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
      var s0 = Math.sin(t0), c0 = Math.cos(t0), s1 = Math.sin(t1), c1 = Math.cos(t1);
      var u0 = i * 0.56, u1 = (i + 1) * 0.56;   // ≈98m 반지름 기준 호 길이 / 7m
      for (var k = 1; k < prof.length; k++) {
        var rA = prof[k - 1][0], yA = prof[k - 1][1], rB = prof[k][0], yB = prof[k][1];
        lawnB.quad([s0 * rA, yA, c0 * rA], [s1 * rA, yA, c1 * rA], [s1 * rB, yB, c1 * rB], [s0 * rB, yB, c0 * rB],
          [u0, cum[k - 1] / 7], [u1, cum[k - 1] / 7], [u1, cum[k] / 7], [u0, cum[k] / 7]);
      }
    }
  })();
  const lawnTex = toTexture(paintLawn(), { repeat: [1, 1] });
  lawnTex.wrapS = lawnTex.wrapT = T3.RepeatWrapping;
  worldGroup.add(lawnB.build(new T3.MeshLambertMaterial({ map: lawnTex, side: T3.DoubleSide })));

  // ── 5) distant dark tree line behind the lawn (open-air outfield horizon) ──
  const treeTex = toTexture(paintTreeline());
  const treeMat = new T3.MeshBasicMaterial({ map: treeTex, transparent: true, alphaTest: 0.35, side: T3.DoubleSide });
  const treeWall = new T3.Mesh(new T3.CylinderGeometry(123, 123, 13, 48, 1, true, -72 * D2R, 144 * D2R), treeMat);
  treeWall.position.y = 6.5; worldGroup.add(treeWall);

  // ── 6) backstop wall + rail (home plate) ──
  const bsTex = toTexture(paintBackstopWall()); bsTex.wrapS = T3.RepeatWrapping; bsTex.repeat.set(3, 1);
  worldGroup.add(makeArcWall(15.6, 0, 1.32, 106, 254, 48, new T3.MeshLambertMaterial({ map: bsTex, side: T3.BackSide })));
  worldGroup.add(makeArcWall(15.55, 1.32, 1.44, 106, 254, 48, new T3.MeshStandardMaterial({ color: 0x33455a, roughness: 0.5, side: T3.DoubleSide })));

  // ── 7) infield grandstand: continuous two-tier bowl from foul pole to foul pole ──
  //  프로필(b: 앞 벽에서 바깥쪽 거리, y: 높이) — 실제 챔피언스 필드 하부 16° · 상부 32° 경사
  const PR_LOWER = [[0, 1.44], [12.0, 4.88]];      // 하부 데크(약 15줄)
  const PR_WALK  = [[12.0, 4.88], [13.3, 4.90]];   // 중간 통로(콘코스)
  const PR_RIB   = [[13.3, 4.98], [13.3, 6.25]];   // 띠 전광판(리본보드) 벽면
  const PR_UPPER = [[13.3, 6.25], [24.3, 13.12]];  // 상부 데크(약 16줄)
  const PR_BACK  = [[24.3, 13.12], [24.3, 14.60]]; // 상부 뒤벽
  const PR_RIM   = [[24.3, 14.60], [25.1, 14.60]]; // 뒤벽 상단 캡

  const ST = [];   // { x, z, nx, nz } — 앞 벽 선(3루 코너 → 홈 보울 → 1루 코너) 스테이션
  (function buildStandStations() {
    const q0x = 15.669, q0z = -4.493, dx0 = 0.69672, dz0 = 0.71662;   // 사이드 스탠드 벽 선(파울 라인과 나란히 — 수직 약 14.26→13.05m)
    const aCross = 85.0;   // 벽 선이 코너(r=93.8)와 만나는 거리(파울 폴 앞)
    const NW = 28, NB = 56;
    for (let i = 0; i <= NW; i++) { const a = aCross * (1 - i / NW); ST.push({ x: -(q0x + dx0 * a), z: q0z + dz0 * a, nx: -dz0, nz: -dx0 }); }
    for (let i = 1; i < NB; i++) { const th = (254 - 148 * i / NB) * D2R; ST.push({ x: 16.3 * Math.sin(th), z: 16.3 * Math.cos(th), nx: Math.sin(th), nz: Math.cos(th) }); }
    for (let i = 0; i <= NW; i++) { const a = aCross * i / NW; ST.push({ x: q0x + dx0 * a, z: q0z + dz0 * a, nx: dz0, nz: -dx0 }); }
  })();
  const SL = [0];
  for (let i = 1; i < ST.length; i++) SL.push(SL[i - 1] + Math.hypot(ST[i].x - ST[i - 1].x, ST[i].z - ST[i - 1].z));

  const crowdDenseTex = toTexture(paintCrowdDense(), { repeat: [1, 1] });
  crowdDenseTex.wrapS = crowdDenseTex.wrapT = T3.RepeatWrapping;
  const ribbonTex = toTexture(paintRibbonBoard(), { repeat: [1, 1] });
  ribbonTex.wrapS = T3.RepeatWrapping;
  ribbonTex.repeat.x = -1; ribbonTex.offset.x = 1;   // worldGroup.scale.x=-1 미러 → 글자가 좌→우로 읽히게 UV 반전
  const seatsMat = new T3.MeshLambertMaterial({ map: crowdDenseTex, side: T3.DoubleSide });
  const concMat = new T3.MeshLambertMaterial({ color: 0x252d37, side: T3.DoubleSide });
  const concLightTex = toTexture(paintConcreteWall(), { repeat: [1, 1] });
  concLightTex.wrapS = concLightTex.wrapT = T3.RepeatWrapping;
  const concLightMat = new T3.MeshLambertMaterial({ map: concLightTex, side: T3.DoubleSide });
  const ribbonMat = new T3.MeshBasicMaterial({ map: ribbonTex, side: T3.DoubleSide });
  const steelMat = new T3.MeshLambertMaterial({ color: 0x8a95a2, side: T3.DoubleSide });

  const Bseat = mergeBuilder(), Bconc = mergeBuilder(), Bwall = mergeBuilder(), Brib = mergeBuilder(), Bsteel = mergeBuilder();
  function stripInto(B, seg, uDiv, vDiv, v0) {
    // seg: [[b0,y0],[b1,y1]] — 스테이션 경로를 따라 연속 띠(관중석 데크 · 통로 · 리본보드 · 지붕판)를 만든다
    const b0 = seg[0][0], y0 = seg[0][1], b1 = seg[1][0], y1 = seg[1][1];
    const slope = Math.hypot(b1 - b0, y1 - y0) / vDiv;
    function pt(st, b, y) { return [st.x + st.nx * b, y, st.z + st.nz * b]; }
    let u = 0;
    for (let i = 0; i < ST.length - 1; i++) {
      const a0 = pt(ST[i], b0, y0), a1 = pt(ST[i + 1], b0, y0);
      const c1 = pt(ST[i + 1], b1, y1), c0 = pt(ST[i], b1, y1);
      const du = Math.hypot(a1[0] - a0[0], a1[2] - a0[2]) / uDiv;
      B.quad(a0, a1, c1, c0, [u, v0], [u + du, v0], [u + du, v0 + slope], [u, v0 + slope]);
      u += du;
    }
  }
  stripInto(Bseat, PR_LOWER, 6.5, 6.5, 0);
  stripInto(Bseat, PR_UPPER, 6.5, 6.5, 0);
  stripInto(Bconc, PR_WALK, 6.5, 6.5, 0);
  stripInto(Brib, PR_RIB, 22.0, PR_RIB[1][1] - PR_RIB[0][1], 0);
  stripInto(Bwall, PR_BACK, 6.5, 6.5, 0);
  stripInto(Bwall, PR_RIM, 6.5, 6.5, 0);

  // ── 얇은 캔틸레버 지붕(상부 데크 상단만 덮음) + 뒤 트러스(상현재·기둥·서까래) ──
  stripInto(Bsteel, [[25.9, 16.42], [15.8, 15.65]], 6.5, 6.5, 0);   // 지붕 상면(바깥→안쪽)
  stripInto(Bsteel, [[25.9, 16.16], [15.8, 15.39]], 6.5, 6.5, 0);   // 지붕 하면
  stripInto(Bsteel, [[15.8, 15.07], [15.8, 15.74]], 6.5, 0.8, 0);   // 앞 페시아 빔
  stripInto(Bsteel, [[25.9, 16.16], [25.9, 16.42]], 6.5, 0.26, 0);  // 뒤쪽 마감
  stripInto(Bsteel, [[24.31, 17.55], [24.31, 18.05]], 6.5, 0.5, 0); // 상현재 앞면
  stripInto(Bsteel, [[24.31, 18.05], [24.79, 18.05]], 6.5, 0.5, 0); // 상현재 윗면
  stripInto(Bsteel, [[24.79, 18.05], [24.79, 17.55]], 6.5, 0.5, 0); // 상현재 뒷면
  stripInto(Bsteel, [[24.31, 17.55], [24.79, 17.55]], 6.5, 0.5, 0); // 상현재 아랫면

  const colStations = [];
  (function pickColumns() {
    let next = 4.0;
    for (let i = 1; i < ST.length - 1; i++) {
      if (SL[i] >= next) { colStations.push(i); next += 10.5; }
    }
    colStations.push(0); colStations.push(ST.length - 1);
  })();
  function tvec(st) { return [st.nz, -st.nx]; }   // 스테이션 접선 방향(단위)
  function boxPost(st, b, y0, y1, hw, B) {        // 스테이션 프레임에 정렬된 수직 기둥
    const t = tvec(st), n = [st.nx, st.nz];
    function P(db, dt, y) { return [st.x + n[0] * (b + db) + t[0] * dt, y, st.z + n[1] * (b + db) + t[1] * dt]; }
    B.quad(P(-hw, -hw, y0), P(-hw, hw, y0), P(-hw, hw, y1), P(-hw, -hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(hw, hw, y0), P(hw, -hw, y0), P(hw, -hw, y1), P(hw, hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(hw, -hw, y0), P(-hw, -hw, y0), P(-hw, -hw, y1), P(hw, -hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(-hw, hw, y0), P(hw, hw, y0), P(hw, hw, y1), P(-hw, hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  function rafter(st, b0, y0, b1, y1, hw, th, B) {   // 지붕 위 경사 서까래(상현재→지붕 앞쪽)
    const t = tvec(st), n = [st.nx, st.nz];
    function P(b, y, dt, dy) { return [st.x + n[0] * b + t[0] * dt, y + (dy || 0), st.z + n[1] * b + t[1] * dt]; }
    B.quad(P(b0, y0, -hw), P(b0, y0, hw), P(b1, y1, hw), P(b1, y1, -hw), [0, 0], [1, 0], [1, 1], [0, 1]);           // 밑면
    B.quad(P(b0, y0, -hw), P(b1, y1, -hw), P(b1, y1, -hw, th), P(b0, y0, -hw, th), [0, 0], [1, 0], [1, 1], [0, 1]); // 측면
    B.quad(P(b1, y1, hw), P(b0, y0, hw), P(b0, y0, hw, th), P(b1, y1, hw, th), [0, 0], [1, 0], [1, 1], [0, 1]);     // 측면
    B.quad(P(b0, y0, hw, th), P(b1, y1, hw, th), P(b1, y1, -hw, th), P(b0, y0, -hw, th), [0, 0], [1, 0], [1, 1], [0, 1]); // 윗면
  }
  colStations.forEach(function (ci) {
    const st = ST[ci];
    boxPost(st, 24.55, 14.5, 17.6, 0.24, Bsteel);
    rafter(st, 24.31, 17.62, 15.95, 15.82, 0.15, 0.22, Bsteel);
  });
  // 양 끝(파울 폴 코너) 마감 파사드 + 지붕 단면
  [0, ST.length - 1].forEach(function (ci) {
    const st = ST[ci];
    function pe(b, y) { return [st.x + st.nx * b, y, st.z + st.nz * b]; }
    Bwall.quad(pe(0, 0), pe(25.1, 0), pe(25.1, 14.6), pe(0, 14.6), [0, 0], [4, 0], [4, 2.2], [0, 2.2]);
    Bsteel.quad(pe(25.9, 16.42), pe(15.8, 15.65), pe(15.8, 15.39), pe(25.9, 16.16), [0, 0], [2, 0], [2, 0.3], [0, 0.3]);
  });
  worldGroup.add(Bseat.build(seatsMat));
  worldGroup.add(Bconc.build(concMat));
  worldGroup.add(Brib.build(ribbonMat));
  worldGroup.add(Bwall.build(concLightMat));
  worldGroup.add(Bsteel.build(steelMat));

  // ── 8) foul territory finish: padded side walls · corner · foul-pole bases (merged, 3 meshes) ──
  //  · 윙 스탠드(파울 라인 수직 약 13~14m 지점 시작, 2단 그랜드스탠드와 같은 앞 벽선)·홈 보울 반지름·백스톱 벽과 같은 수치를 써서
  //    foulStandsSurf() 좌표와 100% 일치시킨다. 재질별 1메시로 병합(총 +3 드로우콜), Lambert만 사용·그림자 없음.
  //  · 12-26 사용자 "파울 지역에 이상한 건물 치우고" — 파울 잔디로 튀어나온 더그아웃·불펜 박스 없음.
  (function buildFoulRecon() {
    const foulWallTex = toTexture(paintFoulWall());
    foulWallTex.wrapS = foulWallTex.wrapT = T3.RepeatWrapping;
    const padMat = new T3.MeshLambertMaterial({ map: foulWallTex, side: T3.DoubleSide });
    const capRailMat = new T3.MeshLambertMaterial({ color: 0x8d99a6, side: T3.DoubleSide });
    const concMat2 = new T3.MeshLambertMaterial({ color: 0x091625, side: T3.DoubleSide });
    const polePadMat = new T3.MeshLambertMaterial({ color: 0xf5c542, side: T3.DoubleSide });
    const Bpad = mergeBuilder(), Brail = mergeBuilder(), Bconc2 = mergeBuilder(), Bpole = mergeBuilder();

    // 병합 헬퍼: 원호 패딩 벽 / 원호 캡 난간 / 수평 원호 띠 / n각 기둥
    function arcWallQ(B, r, y0, y1, th1, th2, segs, tu, tv, u0) {
      var a1 = th1 * D2R, a2 = th2 * D2R, u = u0 || 0;
      for (var i = 0; i < segs; i++) {
        var t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
        var s0 = Math.sin(t0), c0 = Math.cos(t0), s1 = Math.sin(t1), c1 = Math.cos(t1);
        var du = Math.abs(t1 - t0) * r / tu;
        B.quad([s0 * r, y0, c0 * r], [s1 * r, y0, c1 * r], [s1 * r, y1, c1 * r], [s0 * r, y1, c0 * r],
          [u, 0], [u + du, 0], [u + du, (y1 - y0) / tv], [u, (y1 - y0) / tv]);
        u += du;
      }
      return u;
    }
    function arcRailQ(B, r, y, th1, th2, segs, w, h) {
      var a1 = th1 * D2R, a2 = th2 * D2R, ri = r - w / 2, ro = r + w / 2;
      for (var i = 0; i < segs; i++) {
        var t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
        var s0 = Math.sin(t0), c0 = Math.cos(t0), s1 = Math.sin(t1), c1 = Math.cos(t1);
        B.quad([ri * s0, y + h, ri * c0], [ri * s1, y + h, ri * c1], [ro * s1, y + h, ro * c1], [ro * s0, y + h, ro * c0], [0, 0], [1, 0], [1, 1], [0, 1]);
        B.quad([ri * s0, y, ri * c0], [ri * s1, y, ri * c1], [ri * s1, y + h, ri * c1], [ri * s0, y + h, ri * c0], [0, 0], [1, 0], [1, 1], [0, 1]);
        B.quad([ro * s1, y, ro * c1], [ro * s0, y, ro * c0], [ro * s0, y + h, ro * c0], [ro * s1, y + h, ro * c1], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
    function annulusQ(B, r1, r2, y, th1, th2, segs) {
      var a1 = th1 * D2R, a2 = th2 * D2R;
      for (var i = 0; i < segs; i++) {
        var t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
        B.quad([Math.sin(t0) * r1, y, Math.cos(t0) * r1], [Math.sin(t0) * r2, y, Math.cos(t0) * r2],
               [Math.sin(t1) * r2, y, Math.cos(t1) * r2], [Math.sin(t1) * r1, y, Math.cos(t1) * r1], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
    function ngonQ(B, x, z, r, y0, y1, n) {
      for (var i = 0; i < n; i++) {
        var t0 = i / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2;
        var p0 = [x + Math.sin(t0) * r, z + Math.cos(t0) * r], p1 = [x + Math.sin(t1) * r, z + Math.cos(t1) * r];
        B.quad([p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
        B.tri([x, y1, z], [p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [0, 0], [1, 0], [1, 1]);
      }
    }

    // ── 홈 보울: 백스톱 벽 뒤 0.75m 틈(스탠드 밑 들뜬 틈)을 덮는 상판 링 ──
    annulusQ(Bconc2, 15.56, 16.34, 1.45, 106, 254, 28);

    [1, -1].forEach(function (side) {
      // 사이드 스탠드 벽 선: 홈 보울 앞 끝(θ106°·r16.3) → 코너(r93.8·θ53°) — 그랜드스탠드 스테이션과 같은 선
      const q0 = { x: side * 15.669, z: -4.493 }, qc = { x: side * 74.912, z: 56.45 };
      const ldx = qc.x - q0.x, ldz = qc.z - q0.z, len = Math.hypot(ldx, ldz);
      const eD = [ldx / len, ldz / len];
      const eN = [side * ldz / len, -side * ldx / len];   // 바깥쪽 법선 (파울 라인 반대 방향)
      const O = [q0.x, q0.z];
      function W(a, b, y) { return [O[0] + eD[0] * a + eN[0] * b, y, O[1] + eD[1] * a + eN[1] * b]; }
      const c0x = O[0], c0z = O[1];
      const cd = c0x * eD[0] + c0z * eD[1];
      const aCross = -cd + Math.sqrt(cd * cd - (c0x * c0x + c0z * c0z - 93.8 * 93.8));
      const aC0 = 0;                          // 보울 앞 끝에서 바로 시작 — 파울 지역까지 좌석이 끊김 없이 이어진다
      const aRamp = 72;                       // 여기서부터 벽 높이 1.5→3.5m로 올라가 코너 벽과 만난다
      const hAt = function (a) { return a <= aRamp ? 1.5 : 1.5 + (a - aRamp) / (aCross - aRamp) * 2.0; };
      const aSeg = [aC0, 8, 28, 48, aRamp, aCross];
      // 패딩 벽면 (8m×1.5m 타일)
      for (var i = 0; i < aSeg.length - 1; i++) {
        var aa = aSeg[i], ab = aSeg[i + 1], ha = hAt(aa), hb = hAt(ab);
        Bpad.quad(W(aa, 0, 0), W(ab, 0, 0), W(ab, 0, hb), W(aa, 0, ha),
          [(aa - aC0) / 8, 0], [(ab - aC0) / 8, 0], [(ab - aC0) / 8, hb / 1.5], [(aa - aC0) / 8, ha / 1.5]);
      }
      // 상단 슬림 캡 난간 (벽 높이를 따라감)
      for (var j = 0; j < aSeg.length - 1; j++) {
        var ja = aSeg[j], jb = aSeg[j + 1], ya = hAt(ja), yb = hAt(jb);
        var rh = 0.12, rw0 = -0.13, rw1 = 0.13;
        Brail.quad(W(ja, rw0, ya + rh), W(jb, rw0, yb + rh), W(jb, rw1, yb + rh), W(ja, rw1, ya + rh), [0, 0], [1, 0], [1, 1], [0, 1]);
        Brail.quad(W(ja, rw0, ya), W(jb, rw0, yb), W(jb, rw0, yb + rh), W(ja, rw0, ya + rh), [0, 0], [1, 0], [1, 1], [0, 1]);
        Brail.quad(W(jb, rw1, yb), W(ja, rw1, ya), W(ja, rw1, ya + rh), W(jb, rw1, yb + rh), [0, 0], [1, 0], [1, 1], [0, 1]);
      }
      // 코너: 벽 끝(r=93.8)에서 외야 펜스 뒤(r=92.0)까지 원호 벽(0~3.5m) + 캡 + θ45° 되돌림 벽
      var pc = W(aCross, 0, 0);
      var thC = Math.atan2(pc[0], pc[2]) / D2R;
      var th45 = side > 0 ? 45 : -45;
      arcWallQ(Bpad, 93.8, 0, 3.5, th45, thC, 6, 8, 1.5, 3.0);
      arcRailQ(Brail, 93.8, 3.5, th45, thC, 6, 0.26, 0.12);
      var s45 = Math.SQRT1_2, p92 = [side * 92.0 * s45, 92.0 * s45], p938 = [side * 93.8 * s45, 93.8 * s45];
      Bpad.quad([p92[0], 0, p92[1]], [p938[0], 0, p938[1]], [p938[0], 3.5, p938[1]], [p92[0], 3.5, p92[1]], [0, 0], [0.22, 0], [0.22, 2.33], [0, 2.33]);
      Brail.quad([p92[0], 3.5, p92[1]], [p938[0], 3.5, p938[1]], [p938[0], 3.62, p938[1]], [p92[0], 3.62, p92[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
    });

    // ── 파울 폴 기단: 콘크리트 받침 + 노랑 폴대 패드 ──
    [-1, 1].forEach(function (sd) {
      ngonQ(Bconc2, sd * FL, FL, 0.62, 0, 0.20, 8);
      ngonQ(Bpole, sd * FL, FL, 0.36, 0.20, 2.25, 8);
    });

    worldGroup.add(Bpad.build(padMat));
    worldGroup.add(Brail.build(capRailMat));
    worldGroup.add(Bpole.build(polePadMat));
    worldGroup.add(Bconc2.build(concMat2));
  })();

  // ── 9) light towers: slim masts · lamp banks instanced (24 lamps each) · softer glow/beams ──
  const TOWERS = [{ x: -38, z: -27, h: 24 }, { x: 38, z: -27, h: 24 }, { x: -70, z: 100, h: 26 }, { x: 70, z: 100, h: 26 }];
  const glowTex = toTexture(paintGlow());
  const lampMat = new T3.MeshBasicMaterial({ color: 0xfff6dc, fog: false });
  const headMat = new T3.MeshLambertMaterial({ color: 0x12263a });
  const towerPoleMat = new T3.MeshLambertMaterial({ color: 0x1c3145 });
  let lampGeo = null;
  // soft volumetric beam texture (bright at the lamp, fading down toward the grass)
  const beamC = mkCanvas(16, 128), bg2 = beamC.getContext("2d");
  const bgr = bg2.createLinearGradient(0, 0, 0, 128);
  bgr.addColorStop(0, "rgba(255,246,220,0.60)"); bgr.addColorStop(0.35, "rgba(255,246,220,0.20)"); bgr.addColorStop(1, "rgba(255,246,220,0)");
  bg2.fillStyle = bgr; bg2.fillRect(0, 0, 16, 128);
  const beamTex = toTexture(beamC);
  const beamMat = new T3.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.28, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide, fog: false });
  const beamGeo = new T3.CylinderGeometry(0.8, 14.0, 1, 14, 1, true);
  TOWERS.forEach(function (t, ti) {
    const h = t.h;
    const pole = new T3.Mesh(new T3.CylinderGeometry(0.36, 0.62, h, 8), towerPoleMat);
    pole.position.set(t.x, h / 2, t.z); worldGroup.add(pole);
    const head = new T3.Mesh(new T3.BoxGeometry(10.4, 3.3, 0.8), headMat);
    head.position.set(t.x, h + 1.2, t.z); head.lookAt(0, 2, 16); worldGroup.add(head);
    // lamp bank (emissive plane + glow sprite): 24개 전구를 InstancedMesh 1개로
    if (!lampGeo) lampGeo = new T3.BoxGeometry(0.82, 0.54, 0.22);
    const lampInst = new T3.InstancedMesh(lampGeo, lampMat, 24);
    const lampM = new T3.Matrix4();
    let lampI = 0;
    for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 8; c2++) {
      lampM.makeTranslation((c2 - 3.5) * 1.21, 0.90 - r * 0.82, 0.46);
      lampInst.setMatrixAt(lampI++, lampM);
    }
    lampInst.instanceMatrix.needsUpdate = true; lampInst.frustumCulled = false;
    head.add(lampInst);
    // glow core + wide halo
    const sp = new T3.Sprite(new T3.SpriteMaterial({ map: glowTex, color: 0xfff2c8, transparent: true, opacity: 0.90, blending: T3.AdditiveBlending, depthWrite: false, fog: false }));
    sp.position.set(t.x, h + 1.2, t.z); sp.scale.set(23, 13, 1); worldGroup.add(sp);
    const halo = new T3.Sprite(new T3.SpriteMaterial({ map: glowTex, color: 0xffe9b8, transparent: true, opacity: 0.26, blending: T3.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.set(t.x, h + 1.2, t.z); halo.scale.set(42, 24, 1); worldGroup.add(halo);
    // light beam pouring down onto the field
    const target = new T3.Vector3(t.x * 0.22, 0.4, 26 + (ti % 2) * 8);
    const from = new T3.Vector3(t.x, h + 1.2, t.z);
    const dir = from.clone().sub(target);
    const len = dir.length();
    const beam = new T3.Mesh(beamGeo, beamMat);
    beam.position.copy(target).addScaledVector(dir, 0.5);
    beam.quaternion.setFromUnitVectors(UPV, dir.clone().normalize());
    beam.scale.set(1, len, 1);
    beam.renderOrder = 2;
    worldGroup.add(beam);
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// 19차: KBO 10개 홈구장 프리셋 전환 — 빌드/교체/해제 (기본·광주-기아 챔피언스 필드는 위 buildStadiumKIA 100% 보존)
// ═══════════════════════════════════════════════════════════════════════════════
function stadiumPresetOf(id) {
  return (typeof kboStadiumById === "function") ? kboStadiumById(id) : null;
}
function stadiumDisposeRoot() {
  const root = stadiumRoot; stadiumRoot = null;
  if (root && root.parent) root.parent.remove(root);
  fenceDeform.length = 0; fenceShake = null;
  scoreboardCanvas = null; scoreboardTex = null; lastScoreKey = ""; scoreboardGeneralPreset = null;
  scoreboardDirty = false;
  if (!root) return;
  const mats = new Set(), geos = new Set(), texs = new Set();
  root.traverse(function (o) {
    if (o.geometry && !geos.has(o.geometry)) geos.add(o.geometry);
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (let i = 0; i < ms.length; i++) if (ms[i] && !mats.has(ms[i])) mats.add(ms[i]);
  });
  mats.forEach(function (m) {
    for (const k in m) { const v = m[k]; if (v && v.isTexture && !texs.has(v)) texs.add(v); }
  });
  const pool = root.__texPool || [];
  for (let i = 0; i < pool.length; i++) if (pool[i] && !texs.has(pool[i])) texs.add(pool[i]);
  texs.forEach(function (t) { try { t.dispose(); } catch (e) {} });
  mats.forEach(function (m) { try { m.dispose(); } catch (e) {} });
  geos.forEach(function (g) { try { g.dispose(); } catch (e) {} });
}

// 현재 구장(필드 + 스타디움)을 통째로 재건 — 구장 전환의 유일한 진입점
function buildFieldAndStadium(id) {
  const preset = stadiumPresetOf(id);
  const pid = preset ? preset.id : "gwangju-kia";
  if (stadiumRoot) {
    if (stadiumRoot.parent === worldGroup) stadiumDisposeRoot();
    else { stadiumRoot = null; fenceDeform.length = 0; fenceShake = null; scoreboardCanvas = null; scoreboardTex = null; lastScoreKey = ""; scoreboardGeneralPreset = null; scoreboardDirty = false; }
  }
  currentStadiumId = pid;
  if (typeof setStadiumPhysics === "function") setStadiumPhysics(preset);
  stadiumRoot = new T3.Group();
  stadiumRoot.name = "stadium:" + pid;
  worldGroup.add(stadiumRoot);
  stadiumTexPool = [];
  try {
    buildField(preset);
    if (pid === "gwangju-kia") {
      scoreboardGeneralPreset = null;
      const wg0 = worldGroup; worldGroup = stadiumRoot;   // KIA 원본 빌더는 worldGroup.add 를 사용 → 임시 치환
      try { buildStadiumKIA(); } finally { worldGroup = wg0; }
    } else {
      scoreboardGeneralPreset = preset;
      buildStadiumGeneral(preset);
    }
  } finally {
    stadiumRoot.__texPool = stadiumTexPool;
    stadiumTexPool = null;
  }
  // 정적 메시 행렬 1회 계산 후 matrixAutoUpdate 끔 + 미러 월드 양면 그림자 (setupScene 과 같은 규칙)
  stadiumRoot.traverse(function (o) {
    if (o !== stadiumRoot && o.matrixAutoUpdate) { o.updateMatrix(); o.matrixAutoUpdate = false; }
    if (o.isMesh && o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) { ms[i].shadowSide = T3.DoubleSide; ms[i].needsUpdate = true; }
    }
  });
  lastScoreKey = "";
  updateScoreboard3D();
  return pid;
}

function setStadium(id, opts) {
  opts = opts || {};
  const preset = stadiumPresetOf(id);
  const pid = preset ? preset.id : "gwangju-kia";
  if (engineOK && worldGroup && T3) {
    if (pid === currentStadiumId && stadiumRoot) { if (typeof syncStadiumUI === "function") syncStadiumUI(); return currentStadiumId; }
    buildFieldAndStadium(pid);
  } else {
    currentStadiumId = pid;
  }
  if (!opts.noSave) { try { localStorage.setItem(STADIUM_LS_KEY, pid); } catch (e) {} }
  if (typeof syncStadiumUI === "function") syncStadiumUI();
  return currentStadiumId;
}
// '바로 한 판'·설정에서 고른 구장 (기본값: 광주-기아 챔피언스 필드). 커리어 경기 중에는 커리어 홈구장이 우선.
function setQuickStadium(id, opts) {
  opts = opts || {};
  const preset = stadiumPresetOf(id);
  quickStadiumId = preset ? preset.id : "gwangju-kia";
  try { localStorage.setItem(STADIUM_LS_KEY, quickStadiumId); } catch (e) {}
  if (!(S && S.careerOn && S.career)) setStadium(quickStadiumId, { noSave: true });
  if (typeof syncStadiumUI === "function") syncStadiumUI();
  return quickStadiumId;
}
function careerStadiumIdFor(c) {
  if (c && c.league === "kbo" && typeof kboStadiumOfClub === "function") {
    // 72차: 홈/원정 실제 구장 — 홈은 내 구단 홈구장, 원정은 상대 구단 홈구장(키움 원정 → 잠실·광주·사직·대구 …)
    const ha = (typeof careerMatchHomeAway === "function") ? careerMatchHomeAway(c) : null;
    if (ha && ha.home === false && ha.venueClub) return kboStadiumOfClub(ha.venueClub).id;
    return kboStadiumOfClub(c.club).id;
  }
  return KBO_STADIUM_DEFAULT;
}
// 커리어 경기(홈=내 구단 구장 · 원정=상대 구단 구장) / 바로 한 판(선택 구장) 진입 시 자동 적용 — careerApplyTeamsForMatch·exitToTitle 에서 호출
function applyMatchStadium() {
  const id = (S && S.careerOn && S.career) ? careerStadiumIdFor(S.career) : quickStadiumId;
  return setStadium(id, { noSave: true });
}
function currentStadiumInfo() {
  const p = stadiumPresetOf(currentStadiumId) || stadiumPresetOf(KBO_STADIUM_DEFAULT);
  return { id: p.id, name: p.name, shortName: p.shortName, city: p.city, team: p.team, fenceH: p.fenceH, shape: p.shape, quickId: quickStadiumId };
}
function buildStadium(preset) {
  if (!preset || preset.id === "gwangju-kia") buildStadiumKIA();
  else buildStadiumGeneral(preset);
}

// ── 19차: 구장 공용 지오메트리 헬퍼 ──
function stadiumArcStations(a1Deg, a2Deg, r0, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const th = (a1Deg + (a2Deg - a1Deg) * i / n) * Math.PI / 180;
    out.push({ x: r0 * Math.sin(th), z: r0 * Math.cos(th), nx: Math.sin(th), nz: Math.cos(th) });
  }
  return out;
}
function stadiumStripInto(B, ST, seg, uDiv, vDiv, v0) {
  const b0 = seg[0][0], y0 = seg[0][1], b1 = seg[1][0], y1 = seg[1][1];
  const slope = Math.hypot(b1 - b0, y1 - y0) / vDiv;
  function pt(st, b, y) { return [st.x + st.nx * b, y, st.z + st.nz * b]; }
  let u = 0;
  for (let i = 0; i < ST.length - 1; i++) {
    const a0 = pt(ST[i], b0, y0), a1 = pt(ST[i + 1], b0, y0);
    const c1 = pt(ST[i + 1], b1, y1), c0 = pt(ST[i], b1, y1);
    const du = Math.hypot(a1[0] - a0[0], a1[2] - a0[2]) / uDiv;
    B.quad(a0, a1, c1, c0, [u, v0], [u + du, v0], [u + du, v0 + slope], [u, v0 + slope]);
    u += du;
  }
  return u;
}

// ── 19차: KBO 9곳 구장 범용 빌더 (실제 사진 기반 — 펜스 색/높이·좌석 색·전광판 배치·지붕·외야 스탠드·돔·몬스터월·배경) ──
function buildStadiumGeneral(preset) {
  const D2R = Math.PI / 180;
  const FL = FENCE_DIST * Math.SQRT1_2;
  const FH = preset.fenceH;
  const C = preset.colors;
  const R = preset.render || {};
  const root = stadiumRoot;
  const roofColCss = (C.roof && C.roof !== "none") ? C.roof : "#8a95a2";
  const roofColHex = new T3.Color(roofColCss).getHex();
  const poleColHex = new T3.Color(R.poleColor || "#ffd21f").getHex();

  // ── 1) 외야 펜스 (구장별 높이·색) + 캡 + 뒤판 + 파울 폴 + 몬스터월 ──
  const wallTex = toTexture(paintWallTexturePreset(preset));
  const wallMat = new T3.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0, side: T3.DoubleSide });
  if (R.octagon) {
    // 대구 라팍: 팔각형 직선 펜스 (물리 판정은 92m 원호 유지 — 꼭짓점 92m, 현 중앙 최대 0.8m 안쪽이라 변경 없음)
    const angs = [-45, -30, -15, 0, 15, 30, 45];
    const Bs = mergeBuilder(), Bc = mergeBuilder();
    for (let i = 0; i < angs.length - 1; i++) {
      const a0 = angs[i] * D2R, a1 = angs[i + 1] * D2R;
      const p0 = [Math.sin(a0) * FENCE_DIST, Math.cos(a0) * FENCE_DIST], p1 = [Math.sin(a1) * FENCE_DIST, Math.cos(a1) * FENCE_DIST];
      const u0 = (angs[i] + 45) / 90, u1 = (angs[i + 1] + 45) / 90;
      Bs.quad([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], FH, p1[1]], [p0[0], FH, p0[1]], [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
      Bc.quad([p0[0], FH, p0[1]], [p1[0], FH, p1[1]], [p1[0], FH + 0.10, p1[1]], [p0[0], FH + 0.10, p0[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
    }
    const wall = Bs.build(wallMat); wall.receiveShadow = true; root.add(wall); registerFenceMesh(wall);
    root.add(Bc.build(new T3.MeshLambertMaterial({ color: new T3.Color(C.fencePad).getHex(), side: T3.DoubleSide })));
  } else {
    const wall = makeArcWall(FENCE_DIST, 0, FH, -45, 45, 64, wallMat);
    wall.receiveShadow = true; root.add(wall); registerFenceMesh(wall);
    const capMat = new T3.MeshLambertMaterial({ color: new T3.Color(C.fencePad).getHex(), side: T3.DoubleSide });
    const railMesh = makeArcWall(FENCE_DIST + 0.03, FH, FH + 0.10, -45, 45, 64, capMat);
    root.add(railMesh); registerFenceMesh(railMesh);
  }
  root.add(makeArcWall(FENCE_DIST + 0.35, 0, FH + 0.12, -45, 45, 48, new T3.MeshLambertMaterial({ color: 0x0b1a2c })));
  const isOrangePole = String(R.poleColor).toLowerCase() === "#fc4e00";
  const poleMat = new T3.MeshStandardMaterial({ color: poleColHex, roughness: 0.45, emissive: isOrangePole ? 0x4a1400 : 0x4a3600 });
  [-1, 1].forEach(function (s) {
    const p = new T3.Mesh(new T3.CylinderGeometry(0.12, 0.12, 16, 8), poleMat);
    p.position.set(s * FL, 8, FL); root.add(p);
  });
  if (R.monster) {
    // 대전 한화생명 볼파크: 우익수 쪽 8m 몬스터월(미디어 글라스) — 기본 펜스 2.4m 위로 8m까지
    const mw = R.monster;
    const Bm = mergeBuilder(), Bmc = mergeBuilder();
    const a1 = mw.a1 * D2R, a2 = mw.a2 * D2R, segs = 10;
    for (let i = 0; i < segs; i++) {
      const t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
      const p0 = [Math.sin(t0) * FENCE_DIST, Math.cos(t0) * FENCE_DIST], p1 = [Math.sin(t1) * FENCE_DIST, Math.cos(t1) * FENCE_DIST];
      const q0 = [Math.sin(t0) * (FENCE_DIST + 1.1), Math.cos(t0) * (FENCE_DIST + 1.1)], q1 = [Math.sin(t1) * (FENCE_DIST + 1.1), Math.cos(t1) * (FENCE_DIST + 1.1)];
      Bm.quad([p0[0], FH, p0[1]], [p1[0], FH, p1[1]], [p1[0], mw.h, p1[1]], [p0[0], mw.h, p0[1]], [i / segs, 0], [(i + 1) / segs, 0], [(i + 1) / segs, 1], [i / segs, 1]);
      Bmc.quad([p0[0], mw.h, p0[1]], [p1[0], mw.h, p1[1]], [q1[0], mw.h, q1[1]], [q0[0], mw.h, q0[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
      Bmc.quad([q0[0], FH, q0[1]], [q1[0], FH, q1[1]], [q1[0], mw.h, q1[1]], [q0[0], mw.h, q0[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
    }
    const mwMesh = Bm.build(new T3.MeshStandardMaterial({ map: toTexture(paintMonsterWall()), roughness: 0.35, metalness: 0.2, side: T3.DoubleSide }));
    root.add(mwMesh); registerFenceMesh(mwMesh);
    root.add(Bmc.build(new T3.MeshLambertMaterial({ color: 0x0d1014, side: T3.DoubleSide })));
  }

  // ── 1b) 백스톱 패딩 벽 + 상단 레일 (홈 플레이트 뒤 — KIA 와 같은 수치, 구장 색상만 반영) ──
  const bsTex = toTexture(paintBackstopWallPreset(preset)); bsTex.wrapS = T3.RepeatWrapping; bsTex.repeat.set(3, 1);
  root.add(makeArcWall(15.6, 0, 1.32, 106, 254, 48, new T3.MeshLambertMaterial({ map: bsTex, side: T3.BackSide })));
  root.add(makeArcWall(15.55, 1.32, 1.44, 106, 254, 48, new T3.MeshStandardMaterial({ color: 0x33455a, roughness: 0.5, side: T3.DoubleSide })));

  // ── 2) 배터스 아이 (중앙 어두운 스크린) ──
  if (R.be) {
    const beTex = toTexture(paintBattersEye(), { repeat: [2, 1] });
    const beMat = new T3.MeshStandardMaterial({ map: beTex, roughness: 0.92 });
    const be = new T3.Mesh(new T3.BoxGeometry(21, 3.4, 1.2), new T3.MeshLambertMaterial({ color: 0x0b3a22 }));
    be.position.set(0, FH + 1.7, 93.6); root.add(be);
    const beFace = new T3.Mesh(new T3.PlaneGeometry(21, 3.4), beMat);
    beFace.position.set(0, FH + 1.7, 92.98); beFace.rotation.y = Math.PI; root.add(beFace);
  }

  // ── 3) 전광판 (실시간 점수판 1장 + 정적 보조/배너) ──
  const boards = preset.boards || [];
  const liveB = boards.filter(function (b) { return b.live; })[0] || null;
  if (liveB) {
    const Wc = 1024, Hc = Math.round(1024 / liveB.ratio);
    scoreboardCanvas = mkCanvas(Wc, Hc);
    scoreboardTex = toTexture(scoreboardCanvas);
    scoreboardTex.wrapS = T3.RepeatWrapping; scoreboardTex.repeat.x = -1; scoreboardTex.offset.x = 1;
    paintScoreboard();
  }
  const Bframe = mergeBuilder();   // 전광판 프레임·기둥을 1메시로 병합(드로우콜 절약)
  function boxQuads(B, cx, cy, cz, hx, hy, hz, rotY) {
    const rx = Math.cos(rotY), rz = -Math.sin(rotY), fx = Math.sin(rotY), fz = Math.cos(rotY);
    function P(sx, sy, sz) { return [cx + rx * hx * sx + fx * hz * sz, cy + hy * sy, cz + rz * hx * sx + fz * hz * sz]; }
    const c0 = P(-1, -1, -1), c1 = P(1, -1, -1), c2 = P(1, 1, -1), c3 = P(-1, 1, -1), c4 = P(-1, -1, 1), c5 = P(1, -1, 1), c6 = P(1, 1, 1), c7 = P(-1, 1, 1);
    B.quad(c1, c0, c3, c2, [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(c4, c5, c6, c7, [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(c0, c4, c7, c3, [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(c5, c1, c2, c6, [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(c3, c7, c6, c2, [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(c0, c1, c5, c4, [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  boards.forEach(function (b) {
    const a = b.angle * D2R, dx = Math.sin(a), dz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
    const w = b.w, h = b.live ? (w / b.ratio) : b.h, yc = b.yc, dist = b.dist;
    const rotY = Math.PI + a;
    const faceMat = b.live
      ? new T3.MeshBasicMaterial({ map: scoreboardTex, fog: false })
      : (function () {
          const st = toTexture(paintSideBoard(b));
          st.wrapS = T3.RepeatWrapping; st.repeat.x = -1; st.offset.x = 1;   // 월드 미러 보정 — 글자가 좌→우로 읽히게
          return new T3.MeshBasicMaterial({ map: st, fog: false });
        })();
    const face = new T3.Mesh(new T3.PlaneGeometry(w, h), faceMat);
    face.position.set(dx * (dist - 0.66), yc, dz * (dist - 0.66)); face.rotation.y = rotY; root.add(face);
    boxQuads(Bframe, dx * dist, yc, dz * dist, (w + 1.2) / 2, (h + 1.2) / 2, 0.55, rotY);
    const postH = Math.max(2.5, yc - h / 2 - 2.0);
    for (const sd of [-1, 1]) {
      const px = dx * (dist + 0.2) + tx * sd * w * 0.30, pz = dz * (dist + 0.2) + tz * sd * w * 0.30;
      boxQuads(Bframe, px, 2.0 + postH / 2, pz, 0.5, postH / 2, 0.5, rotY);
    }
  });
  if (boards.length) root.add(Bframe.build(new T3.MeshLambertMaterial({ color: 0x0a0f18 })));

  // ── 4) 외야 스탠드 링 (펜스 뒤 2단 — 대전은 중앙 개방(splitGap)) ──
  if (R.outfield === "stands" || R.outfield === "split") {
    const seatOutTex = toTexture(paintCrowdSeats(preset, "outfield"), { repeat: [1, 1] });
    seatOutTex.wrapS = seatOutTex.wrapT = T3.RepeatWrapping;
    const seatsOutMat = new T3.MeshLambertMaterial({ map: seatOutTex, side: T3.DoubleSide });
    const concOutMat = new T3.MeshLambertMaterial({ color: 0x252d37, side: T3.DoubleSide });
    const concTexO = toTexture(paintConcreteWall(), { repeat: [1, 1] });
    concTexO.wrapS = concTexO.wrapT = T3.RepeatWrapping;
    const wallOutMat = new T3.MeshLambertMaterial({ map: concTexO, side: T3.DoubleSide });
    const steelOutMat = new T3.MeshLambertMaterial({ color: roofColHex, side: T3.DoubleSide });
    const BsO = mergeBuilder(), BcO = mergeBuilder(), BwO = mergeBuilder(), BstO = mergeBuilder();
    const PR_O_LOW = [[0, 0.4], [9.6, 4.3]];
    const PR_O_WALK = [[9.6, 4.3], [10.6, 4.32]];
    const PR_O_UP = [[10.6, 4.32], [19.0, 10.8]];
    const PR_O_BACK = [[19.0, 10.8], [19.0, 12.0]];
    const PR_O_RIM = [[19.0, 12.0], [19.7, 12.0]];
    const gap = R.splitGap || 0;
    const spans = gap > 0 ? [[-45, -gap], [gap, 45]] : [[-45, 45]];
    spans.forEach(function (sp) {
      const STn = stadiumArcStations(sp[0], sp[1], FENCE_DIST + 2.8, Math.max(8, Math.round((sp[1] - sp[0]) / 2.2)));
      stadiumStripInto(BsO, STn, PR_O_LOW, 6.5, 6.5, 0);
      stadiumStripInto(BsO, STn, PR_O_UP, 6.5, 6.5, 0);
      stadiumStripInto(BcO, STn, PR_O_WALK, 6.5, 6.5, 0);
      stadiumStripInto(BwO, STn, PR_O_BACK, 6.5, 6.5, 0);
      stadiumStripInto(BwO, STn, PR_O_RIM, 6.5, 6.5, 0);
      if (R.roof && !R.dome) {
        stadiumStripInto(BstO, STn, [[20.4, 13.6], [11.2, 12.95]], 6.5, 6.5, 0);
        stadiumStripInto(BstO, STn, [[20.4, 13.34], [11.2, 12.69]], 6.5, 6.5, 0);
        stadiumStripInto(BstO, STn, [[11.2, 12.4], [11.2, 13.03]], 6.5, 0.63, 0);
        stadiumStripInto(BstO, STn, [[20.4, 13.34], [20.4, 13.6]], 6.5, 0.26, 0);
      }
      [0, STn.length - 1].forEach(function (ci) {
        const st = STn[ci];
        function pe(b, y) { return [st.x + st.nx * b, y, st.z + st.nz * b]; }
        BwO.quad(pe(0, 0), pe(19.7, 0), pe(19.7, 12.0), pe(0, 12.0), [0, 0], [3, 0], [3, 1.8], [0, 1.8]);
      });
    });
    root.add(BsO.build(seatsOutMat));
    root.add(BcO.build(concOutMat));
    root.add(BwO.build(wallOutMat));
    if (R.roof && !R.dome) root.add(BstO.build(steelOutMat));
  }

  // ── 5) 내야 그랜드스탠드 (챔피언스 필드와 같은 2단 16°/32° 곡면 — 구장별 좌석·리본보드·지붕 색) ──
  const ST = [];
  (function buildStandStations() {
    const q0x = 15.669, q0z = -4.493, dx0 = 0.69672, dz0 = 0.71662;
    const aCross = 85.0, NW = 28, NB = 56;
    for (let i = 0; i <= NW; i++) { const a = aCross * (1 - i / NW); ST.push({ x: -(q0x + dx0 * a), z: q0z + dz0 * a, nx: -dz0, nz: -dx0 }); }
    for (let i = 1; i < NB; i++) { const th = (254 - 148 * i / NB) * D2R; ST.push({ x: 16.3 * Math.sin(th), z: 16.3 * Math.cos(th), nx: Math.sin(th), nz: Math.cos(th) }); }
    for (let i = 0; i <= NW; i++) { const a = aCross * i / NW; ST.push({ x: q0x + dx0 * a, z: q0z + dz0 * a, nx: dz0, nz: -dx0 }); }
  })();
  const SL = [0];
  for (let i = 1; i < ST.length; i++) SL.push(SL[i - 1] + Math.hypot(ST[i].x - ST[i - 1].x, ST[i].z - ST[i - 1].z));
  const PR_LOWER = [[0, 1.44], [12.0, 4.88]];
  const PR_WALK  = [[12.0, 4.88], [13.3, 4.90]];
  const PR_RIB   = [[13.3, 4.98], [13.3, 6.25]];
  const PR_UPPER = [[13.3, 6.25], [24.3, 13.12]];
  const PR_BACK  = [[24.3, 13.12], [24.3, 14.60]];
  const PR_RIM   = [[24.3, 14.60], [25.1, 14.60]];
  const crowdTex = toTexture(paintCrowdSeats(preset, "infield"), { repeat: [1, 1] });
  crowdTex.wrapS = crowdTex.wrapT = T3.RepeatWrapping;
  const ribbonTex = toTexture(paintRibbonBoardPreset(preset), { repeat: [1, 1] });
  ribbonTex.wrapS = T3.RepeatWrapping; ribbonTex.repeat.x = -1; ribbonTex.offset.x = 1;
  const seatsMat = new T3.MeshLambertMaterial({ map: crowdTex, side: T3.DoubleSide });
  const concMat = new T3.MeshLambertMaterial({ color: 0x252d37, side: T3.DoubleSide });
  const concLightTex = toTexture(paintConcreteWall(), { repeat: [1, 1] });
  concLightTex.wrapS = concLightTex.wrapT = T3.RepeatWrapping;
  const concLightMat = new T3.MeshLambertMaterial({ map: concLightTex, side: T3.DoubleSide });
  const ribbonMat = new T3.MeshBasicMaterial({ map: ribbonTex, side: T3.DoubleSide });
  const roofOn = !!R.roof && !R.dome;
  const steelMat = new T3.MeshLambertMaterial({ color: roofColHex, side: T3.DoubleSide });
  const Bseat = mergeBuilder(), Bconc = mergeBuilder(), Bwall = mergeBuilder(), Brib = mergeBuilder(), Bsteel = mergeBuilder();
  stadiumStripInto(Bseat, ST, PR_LOWER, 6.5, 6.5, 0);
  stadiumStripInto(Bseat, ST, PR_UPPER, 6.5, 6.5, 0);
  stadiumStripInto(Bconc, ST, PR_WALK, 6.5, 6.5, 0);
  stadiumStripInto(Brib, ST, PR_RIB, 22.0, PR_RIB[1][1] - PR_RIB[0][1], 0);
  stadiumStripInto(Bwall, ST, PR_BACK, 6.5, 6.5, 0);
  stadiumStripInto(Bwall, ST, PR_RIM, 6.5, 6.5, 0);
  function tvec(st) { return [st.nz, -st.nx]; }
  function boxPost(st, b, y0, y1, hw, B) {
    const t = tvec(st), n = [st.nx, st.nz];
    function P(db, dt, y) { return [st.x + n[0] * (b + db) + t[0] * dt, y, st.z + n[1] * (b + db) + t[1] * dt]; }
    B.quad(P(-hw, -hw, y0), P(-hw, hw, y0), P(-hw, hw, y1), P(-hw, -hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(hw, hw, y0), P(hw, -hw, y0), P(hw, -hw, y1), P(hw, hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(hw, -hw, y0), P(-hw, -hw, y0), P(-hw, -hw, y1), P(hw, -hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(-hw, hw, y0), P(hw, hw, y0), P(hw, hw, y1), P(-hw, hw, y1), [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  function rafter(st, b0, y0, b1, y1, hw, th, B) {
    const t = tvec(st), n = [st.nx, st.nz];
    function P(b, y, dt, dy) { return [st.x + n[0] * b + t[0] * dt, y + (dy || 0), st.z + n[1] * b + t[1] * dt]; }
    B.quad(P(b0, y0, -hw), P(b0, y0, hw), P(b1, y1, hw), P(b1, y1, -hw), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(b0, y0, -hw), P(b1, y1, -hw), P(b1, y1, -hw, th), P(b0, y0, -hw, th), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(b1, y1, hw), P(b0, y0, hw), P(b0, y0, hw, th), P(b1, y1, hw, th), [0, 0], [1, 0], [1, 1], [0, 1]);
    B.quad(P(b0, y0, hw, th), P(b1, y1, hw, th), P(b1, y1, -hw, th), P(b0, y0, -hw, th), [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  if (roofOn) {
    stadiumStripInto(Bsteel, ST, [[25.9, 16.42], [15.8, 15.65]], 6.5, 6.5, 0);
    stadiumStripInto(Bsteel, ST, [[25.9, 16.16], [15.8, 15.39]], 6.5, 6.5, 0);
    stadiumStripInto(Bsteel, ST, [[15.8, 15.07], [15.8, 15.74]], 6.5, 0.8, 0);
    stadiumStripInto(Bsteel, ST, [[25.9, 16.16], [25.9, 16.42]], 6.5, 0.26, 0);
    stadiumStripInto(Bsteel, ST, [[24.31, 17.55], [24.31, 18.05]], 6.5, 0.5, 0);
    stadiumStripInto(Bsteel, ST, [[24.31, 18.05], [24.79, 18.05]], 6.5, 0.5, 0);
    stadiumStripInto(Bsteel, ST, [[24.79, 18.05], [24.79, 17.55]], 6.5, 0.5, 0);
    stadiumStripInto(Bsteel, ST, [[24.31, 17.55], [24.79, 17.55]], 6.5, 0.5, 0);
    const colStations = [];
    let nextC = 4.0;
    for (let i = 1; i < ST.length - 1; i++) { if (SL[i] >= nextC) { colStations.push(i); nextC += 10.5; } }
    colStations.push(0); colStations.push(ST.length - 1);
    colStations.forEach(function (ci) {
      const st = ST[ci];
      boxPost(st, 24.55, 14.5, 17.6, 0.24, Bsteel);
      rafter(st, 24.31, 17.62, 15.95, 15.82, 0.15, 0.22, Bsteel);
    });
  }
  [0, ST.length - 1].forEach(function (ci) {
    const st = ST[ci];
    function pe(b, y) { return [st.x + st.nx * b, y, st.z + st.nz * b]; }
    Bwall.quad(pe(0, 0), pe(25.1, 0), pe(25.1, 14.6), pe(0, 14.6), [0, 0], [4, 0], [4, 2.2], [0, 2.2]);
    if (roofOn) Bsteel.quad(pe(25.9, 16.42), pe(15.8, 15.65), pe(15.8, 15.39), pe(25.9, 16.16), [0, 0], [2, 0], [2, 0.3], [0, 0.3]);
  });
  root.add(Bseat.build(seatsMat));
  root.add(Bconc.build(concMat));
  root.add(Brib.build(ribbonMat));
  root.add(Bwall.build(concLightMat));
  if (roofOn) root.add(Bsteel.build(steelMat));

  // ── 6) 파울 구역: 패딩 사이드 벽 · 코너 · 파울 폴 기단 (KIA 와 같은 좌표, 구장 색상만 반영) ──
  (function buildFoulReconGeneric() {
    const foulWallTex = toTexture(paintFoulWallPreset(preset));
    foulWallTex.wrapS = foulWallTex.wrapT = T3.RepeatWrapping;
    const padMat = new T3.MeshLambertMaterial({ map: foulWallTex, side: T3.DoubleSide });
    const capRailMat = new T3.MeshLambertMaterial({ color: 0x8d99a6, side: T3.DoubleSide });
    const concMat2 = new T3.MeshLambertMaterial({ color: 0x091625, side: T3.DoubleSide });
    const polePadMat = new T3.MeshLambertMaterial({ color: poleColHex, side: T3.DoubleSide });
    const Bpad = mergeBuilder(), Brail = mergeBuilder(), Bconc2 = mergeBuilder(), Bpole = mergeBuilder();
    function arcWallQ(B, r, y0, y1, th1, th2, segs, tu, tv, u0) {
      var a1 = th1 * D2R, a2 = th2 * D2R, u = u0 || 0;
      for (var i = 0; i < segs; i++) {
        var t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
        var s0 = Math.sin(t0), c0 = Math.cos(t0), s1 = Math.sin(t1), c1 = Math.cos(t1);
        var du = Math.abs(t1 - t0) * r / tu;
        B.quad([s0 * r, y0, c0 * r], [s1 * r, y0, c1 * r], [s1 * r, y1, c1 * r], [s0 * r, y1, c0 * r],
          [u, 0], [u + du, 0], [u + du, (y1 - y0) / tv], [u, (y1 - y0) / tv]);
        u += du;
      }
      return u;
    }
    function arcRailQ(B, r, y, th1, th2, segs, w, h) {
      var a1 = th1 * D2R, a2 = th2 * D2R, ri = r - w / 2, ro = r + w / 2;
      for (var i = 0; i < segs; i++) {
        var t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
        var s0 = Math.sin(t0), c0 = Math.cos(t0), s1 = Math.sin(t1), c1 = Math.cos(t1);
        B.quad([ri * s0, y + h, ri * c0], [ri * s1, y + h, ri * c1], [ro * s1, y + h, ro * c1], [ro * s0, y + h, ro * c0], [0, 0], [1, 0], [1, 1], [0, 1]);
        B.quad([ri * s0, y, ri * c0], [ri * s1, y, ri * c1], [ri * s1, y + h, ri * c1], [ri * s0, y + h, ri * c0], [0, 0], [1, 0], [1, 1], [0, 1]);
        B.quad([ro * s1, y, ro * c1], [ro * s0, y, ro * c0], [ro * s0, y + h, ro * c0], [ro * s1, y + h, ro * c1], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
    function annulusQ(B, r1, r2, y, th1, th2, segs) {
      var a1 = th1 * D2R, a2 = th2 * D2R;
      for (var i = 0; i < segs; i++) {
        var t0 = a1 + (a2 - a1) * i / segs, t1 = a1 + (a2 - a1) * (i + 1) / segs;
        B.quad([Math.sin(t0) * r1, y, Math.cos(t0) * r1], [Math.sin(t0) * r2, y, Math.cos(t0) * r2],
               [Math.sin(t1) * r2, y, Math.cos(t1) * r2], [Math.sin(t1) * r1, y, Math.cos(t1) * r1], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
    function ngonQ(B, x, z, r, y0, y1, n) {
      for (var i = 0; i < n; i++) {
        var t0 = i / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2;
        var p0 = [x + Math.sin(t0) * r, z + Math.cos(t0) * r], p1 = [x + Math.sin(t1) * r, z + Math.cos(t1) * r];
        B.quad([p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
        B.tri([x, y1, z], [p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [0, 0], [1, 0], [1, 1]);
      }
    }
    annulusQ(Bconc2, 15.56, 16.34, 1.45, 106, 254, 28);
    [1, -1].forEach(function (side) {
      const q0 = { x: side * 15.669, z: -4.493 }, qc = { x: side * 74.912, z: 56.45 };
      const ldx = qc.x - q0.x, ldz = qc.z - q0.z, len = Math.hypot(ldx, ldz);
      const eD = [ldx / len, ldz / len];
      const eN = [side * ldz / len, -side * ldx / len];
      const O = [q0.x, q0.z];
      function W(a, b, y) { return [O[0] + eD[0] * a + eN[0] * b, y, O[1] + eD[1] * a + eN[1] * b]; }
      const c0x = O[0], c0z = O[1];
      const cd = c0x * eD[0] + c0z * eD[1];
      const aCross2 = -cd + Math.sqrt(cd * cd - (c0x * c0x + c0z * c0z - 93.8 * 93.8));
      const aC0 = 0, aRamp = 72;
      const hAt = function (a) { return a <= aRamp ? 1.5 : 1.5 + (a - aRamp) / (aCross2 - aRamp) * 2.0; };
      const aSeg = [aC0, 8, 28, 48, aRamp, aCross2];
      for (var i = 0; i < aSeg.length - 1; i++) {
        var aa = aSeg[i], ab = aSeg[i + 1], ha = hAt(aa), hb = hAt(ab);
        Bpad.quad(W(aa, 0, 0), W(ab, 0, 0), W(ab, 0, hb), W(aa, 0, ha),
          [(aa - aC0) / 8, 0], [(ab - aC0) / 8, 0], [(ab - aC0) / 8, hb / 1.5], [(aa - aC0) / 8, ha / 1.5]);
      }
      for (var j = 0; j < aSeg.length - 1; j++) {
        var ja = aSeg[j], jb = aSeg[j + 1], ya = hAt(ja), yb = hAt(jb);
        var rh = 0.12, rw0 = -0.13, rw1 = 0.13;
        Brail.quad(W(ja, rw0, ya + rh), W(jb, rw0, yb + rh), W(jb, rw1, yb + rh), W(ja, rw1, ya + rh), [0, 0], [1, 0], [1, 1], [0, 1]);
        Brail.quad(W(ja, rw0, ya), W(jb, rw0, yb), W(jb, rw0, yb + rh), W(ja, rw0, ya + rh), [0, 0], [1, 0], [1, 1], [0, 1]);
        Brail.quad(W(jb, rw1, yb), W(ja, rw1, ya), W(ja, rw1, ya + rh), W(jb, rw1, yb + rh), [0, 0], [1, 0], [1, 1], [0, 1]);
      }
      var pc = W(aCross2, 0, 0);
      var thC = Math.atan2(pc[0], pc[2]) / D2R;
      var th45 = side > 0 ? 45 : -45;
      arcWallQ(Bpad, 93.8, 0, 3.5, th45, thC, 6, 8, 1.5, 3.0);
      arcRailQ(Brail, 93.8, 3.5, th45, thC, 6, 0.26, 0.12);
      var s45 = Math.SQRT1_2, p92 = [side * 92.0 * s45, 92.0 * s45], p938 = [side * 93.8 * s45, 93.8 * s45];
      Bpad.quad([p92[0], 0, p92[1]], [p938[0], 0, p938[1]], [p938[0], 3.5, p938[1]], [p92[0], 3.5, p92[1]], [0, 0], [0.22, 0], [0.22, 2.33], [0, 2.33]);
      Brail.quad([p92[0], 3.5, p92[1]], [p938[0], 3.5, p938[1]], [p938[0], 3.62, p938[1]], [p92[0], 3.62, p92[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
    });
    [-1, 1].forEach(function (sd) {
      ngonQ(Bconc2, sd * FL, FL, 0.62, 0, 0.20, 8);
      ngonQ(Bpole, sd * FL, FL, 0.36, 0.20, 2.25, 8);
    });
    root.add(Bpad.build(padMat));
    root.add(Brail.build(capRailMat));
    root.add(Bpole.build(polePadMat));
    root.add(Bconc2.build(concMat2));
  })();

  // ── 7) 조명타워 (고척 돔은 천장 조명 텍스처로 대체 → 0기) · 기둥·헤드·램프는 병합 1메시씩(드로우콜 절약) ──
  if (R.towers > 0) {
    const TOWERS = [{ x: -38, z: -27, h: 24 }, { x: 38, z: -27, h: 24 }, { x: -70, z: 100, h: 26 }, { x: 70, z: 100, h: 26 }];
    const glowTex = toTexture(paintGlow());
    const towerHex = new T3.Color(R.towerColor || "#1c3145").getHex();
    const headMat = new T3.MeshLambertMaterial({ color: new T3.Color(R.towerColor || "#12263a").multiplyScalar(0.55).getHex() });
    const lampMat = new T3.MeshBasicMaterial({ color: 0xfff6dc, fog: false });
    const Btower = mergeBuilder(), Bhead = mergeBuilder(), Blamp = mergeBuilder();
    function towerBox(B, cx, cy, cz, hx, hy, hz, rotY) {
      const rx = Math.cos(rotY), rz = -Math.sin(rotY), fx = Math.sin(rotY), fz = Math.cos(rotY);
      function P(sx, sy, sz) { return [cx + rx * hx * sx + fx * hz * sz, cy + hy * sy, cz + rz * hx * sx + fz * hz * sz]; }
      const c0 = P(-1, -1, -1), c1 = P(1, -1, -1), c2 = P(1, 1, -1), c3 = P(-1, 1, -1), c4 = P(-1, -1, 1), c5 = P(1, -1, 1), c6 = P(1, 1, 1), c7 = P(-1, 1, 1);
      B.quad(c1, c0, c3, c2, [0, 0], [1, 0], [1, 1], [0, 1]); B.quad(c4, c5, c6, c7, [0, 0], [1, 0], [1, 1], [0, 1]);
      B.quad(c0, c4, c7, c3, [0, 0], [1, 0], [1, 1], [0, 1]); B.quad(c5, c1, c2, c6, [0, 0], [1, 0], [1, 1], [0, 1]);
      B.quad(c3, c7, c6, c2, [0, 0], [1, 0], [1, 1], [0, 1]); B.quad(c0, c1, c5, c4, [0, 0], [1, 0], [1, 1], [0, 1]);
    }
    const beamC = mkCanvas(16, 128), bg2 = beamC.getContext("2d");
    const bgr = bg2.createLinearGradient(0, 0, 0, 128);
    bgr.addColorStop(0, "rgba(255,246,220,0.60)"); bgr.addColorStop(0.35, "rgba(255,246,220,0.20)"); bgr.addColorStop(1, "rgba(255,246,220,0)");
    bg2.fillStyle = bgr; bg2.fillRect(0, 0, 16, 128);
    const beamTex = toTexture(beamC);
    const beamMat = new T3.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.28, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide, fog: false });
    const beamGeo = new T3.CylinderGeometry(0.8, 14.0, 1, 14, 1, true);
    TOWERS.slice(0, Math.min(4, R.towers)).forEach(function (t, ti) {
      const h = t.h;
      towerBox(Btower, t.x, h / 2, t.z, 0.45, h / 2, 0.45, 0);
      // 헤드: 필드 쪽을 바라보도록 회전(lookAt(0,2,16) 과 같은 방향)
      const dirX = 0 - t.x, dirZ = 16 - t.z, dl = Math.hypot(dirX, dirZ) || 1;
      const ux = dirX / dl, uz = dirZ / dl;
      const rotY = Math.atan2(ux, uz);
      const rx = Math.cos(rotY), rz = -Math.sin(rotY), fx = Math.sin(rotY), fz = Math.cos(rotY);
      const hcx = t.x + ux * 0.5, hcy = h + 1.2, hcz = t.z + uz * 0.5;
      towerBox(Bhead, hcx, hcy, hcz, 5.2, 1.65, 0.4, rotY);
      // 램프 24개 (앞면 3줄×8열) — 병합 쿼드
      for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 8; c2++) {
        const cu = (c2 - 3.5) * 1.21, cv = 0.90 - r * 0.82;
        function LP(du, dv) { const u2 = cu + du, v2 = cv + dv; return [hcx + rx * u2 + fx * 0.42, hcy + v2, hcz + rz * u2 + fz * 0.42]; }
        Blamp.quad(LP(-0.41, -0.27), LP(0.41, -0.27), LP(0.41, 0.27), LP(-0.41, 0.27), [0, 0], [1, 0], [1, 1], [0, 1]);
      }
      const sp = new T3.Sprite(new T3.SpriteMaterial({ map: glowTex, color: 0xfff2c8, transparent: true, opacity: 0.90, blending: T3.AdditiveBlending, depthWrite: false, fog: false }));
      sp.position.set(t.x, h + 1.2, t.z); sp.scale.set(23, 13, 1); root.add(sp);
      const halo = new T3.Sprite(new T3.SpriteMaterial({ map: glowTex, color: 0xffe9b8, transparent: true, opacity: 0.26, blending: T3.AdditiveBlending, depthWrite: false, fog: false }));
      halo.position.set(t.x, h + 1.2, t.z); halo.scale.set(42, 24, 1); root.add(halo);
      const target = new T3.Vector3(t.x * 0.22, 0.4, 26 + (ti % 2) * 8);
      const from = new T3.Vector3(t.x, h + 1.2, t.z);
      const dir = from.clone().sub(target);
      const len = dir.length();
      const beam = new T3.Mesh(beamGeo, beamMat);
      beam.position.copy(target).addScaledVector(dir, 0.5);
      beam.quaternion.setFromUnitVectors(UPV, dir.clone().normalize());
      beam.scale.set(1, len, 1);
      beam.renderOrder = 2;
      root.add(beam);
    });
    root.add(Btower.build(new T3.MeshLambertMaterial({ color: towerHex })));
    root.add(Bhead.build(headMat));
    root.add(Blamp.build(lampMat));
  }

  // ── 8) 외야 배경 — 도시 스카이라인/산 실루엣 (KIA 수림과 다른 개방형 구장) ──
  if (R.bg === "city" || R.bg === "hill" || R.bg === "cityhill") {
    const skyTex = toTexture(paintSkyline(R.bg));
    const skyMat = new T3.MeshBasicMaterial({ map: skyTex, transparent: true, alphaTest: 0.35, side: T3.DoubleSide });
    const wallB = new T3.Mesh(new T3.CylinderGeometry(127, 127, 22, 56, 1, true, -72 * D2R, 144 * D2R), skyMat);
    wallB.position.y = 10.5; root.add(wallB);
  }

  // ── 9) 고척 스카이돔: 철골 트러스 + 테프론 지붕 내부 셸 (실내 돔 — 하늘/스카이라인/조명타워 없음) ──
  if (R.dome) {
    const domeTex = toTexture(paintDomeInterior(preset));
    const domeGeo = new T3.SphereGeometry(129, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const dome = new T3.Mesh(domeGeo, new T3.MeshBasicMaterial({ map: domeTex, side: T3.BackSide, fog: false }));
    dome.position.y = -1.5; dome.scale.y = 0.55; root.add(dome);
  }
}

