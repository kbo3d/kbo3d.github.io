/**
 * engine/rigs.js — 선수 모델(휴먼 리그): 공유 지오메트리/머티리얼, 유니폼·등번호 텍스처, 머티리얼 공유 캐시·인스턴싱 풀, makeRig
 *   · 주요 진입점: initSharedGeo/initSharedMats · getTeamMatSet/dressRig · rigPoolReset/rigPoolRegister/bakeRigs · makeRig
 * · 의존성: engine/core-scene.js (T3, toTexture, paint*), engine/app-shell.js.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Human rig — articulated athlete built from real 3D meshes
// local frame: +z forward (chest facing), +y up, +x = athlete's right, -x = left
// ─────────────────────────────────────────────────────────────
const SHG = {};
const SKIN_TONES = [0xdfae83, 0xd19c6d, 0xbf8859, 0xac774c, 0x98673f];
const UMP_TEAM = { key: "ump", main: "#1f2937", dark: "#0b1220", pants: "#151b26", cap: "#0f172a", trim: "#94a3b8" };

function initSharedGeo() {
  SHG.limb = new T3.CylinderGeometry(0.86, 1.0, 1, 12, 1);
  SHG.sphere = new T3.SphereGeometry(1, 16, 12);
  SHG.sphereLo = new T3.SphereGeometry(1, 10, 8);
  SHG.box = new T3.BoxGeometry(1, 1, 1);
  // torso lathe (origin at hip line, height 0.55m, shoulder half-width 0.205)
  const pts = [
    new T3.Vector2(0.0001, 0.0), new T3.Vector2(0.136, 0.0), new T3.Vector2(0.142, 0.06),
    new T3.Vector2(0.150, 0.16), new T3.Vector2(0.164, 0.28), new T3.Vector2(0.180, 0.38),
    new T3.Vector2(0.192, 0.44), new T3.Vector2(0.186, 0.485), new T3.Vector2(0.150, 0.522),
    new T3.Vector2(0.072, 0.546), new T3.Vector2(0.0001, 0.556)
  ];
  SHG.torso = new T3.LatheGeometry(pts, 24);
  SHG.torsoProfile = pts;
  // cap dome
  SHG.dome = new T3.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  // cap brim (projects +z)
  const bs = new T3.Shape();
  bs.moveTo(-0.088, 0); bs.quadraticCurveTo(-0.11, -0.068, 0, -0.104); bs.quadraticCurveTo(0.11, -0.068, 0.088, 0); bs.closePath();
  SHG.brim = new T3.ExtrudeGeometry(bs, { depth: 0.012, bevelEnabled: false, curveSegments: 10 });
  SHG.brim.rotateX(-Math.PI / 2);
  // cleat (heel at z≈-0.09, toe at z≈+0.21): rounded athletic upper + toe box + white midsole
  SHG.cleat = (function () {
    const g = new T3.SphereGeometry(1, 14, 10);
    g.scale(0.053, 0.041, 0.122); g.translate(0, 0.015, 0.032);
    return g;
  })();
  SHG.cleatToe = (function () {
    const g = new T3.SphereGeometry(1, 12, 8);
    g.scale(0.049, 0.031, 0.064); g.translate(0, 0.000, 0.148);
    return g;
  })();
  // white midsole band wrapping the bottom edge of the upper
  SHG.sole = (function () {
    const g = new T3.SphereGeometry(1, 14, 8);
    g.scale(0.057, 0.015, 0.154); g.translate(0, -0.022, 0.050);
    return g;
  })();
  // wood bat (knob at y=0, barrel tip at y=0.86)
  const batPts = [];
  batPts.push(new T3.Vector2(0.0001, 0.0)); batPts.push(new T3.Vector2(0.024, 0.0)); batPts.push(new T3.Vector2(0.026, 0.006));
  batPts.push(new T3.Vector2(0.014, 0.018)); batPts.push(new T3.Vector2(0.0135, 0.30)); batPts.push(new T3.Vector2(0.016, 0.34));
  batPts.push(new T3.Vector2(0.024, 0.50)); batPts.push(new T3.Vector2(0.031, 0.62)); batPts.push(new T3.Vector2(0.033, 0.72));
  batPts.push(new T3.Vector2(0.033, 0.84)); batPts.push(new T3.Vector2(0.030, 0.856)); batPts.push(new T3.Vector2(0.0001, 0.86));
  SHG.bat = new T3.LatheGeometry(batPts, 14);
  // 리그 공유 지오메트리(인스턴싱 풀 대상): 벨트·칼라·파이핑 원통도 리그마다 새로 만들지 않고 1개만 생성
  SHG.beltCyl = new T3.CylinderGeometry(1, 1, 1, 20);
  SHG.collarCyl = new T3.CylinderGeometry(0.072, 0.082, 0.032, 18, 1, true);
  SHG.pipingCyl = new T3.CylinderGeometry(1, 1, 1, 18, 1, true);
  SHG.poolable = new Set([SHG.limb, SHG.sphere, SHG.sphereLo, SHG.box, SHG.cleat, SHG.cleatToe, SHG.sole, SHG.bat, SHG.torso, SHG.dome, SHG.brim, SHG.beltCyl, SHG.collarCyl, SHG.pipingCyl]);
}

let BAT_TEX = null, BALL_TEX = null, FABRIC_TEX = null;
function initSharedMats() {
  BAT_TEX = toTexture(paintWoodBat());
  BALL_TEX = toTexture(paintBallTexture());
  // subtle woven fabric noise (multiplied into jersey / pants colors)
  const fc = mkCanvas(128, 128), fg = fc.getContext("2d"), frnd = mulberry32(3141);
  fg.fillStyle = "#f4f4f4"; fg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    const x = frnd() * 128, y = frnd() * 128;
    fg.fillStyle = frnd() < 0.5 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.07)";
    fg.fillRect(x, y, 1.6, 1.6);
  }
  for (let y = 0; y < 128; y += 3) { fg.fillStyle = "rgba(0,0,0,0.035)"; fg.fillRect(0, y, 128, 1); }
  FABRIC_TEX = toTexture(fc);
  FABRIC_TEX.wrapS = FABRIC_TEX.wrapT = T3.RepeatWrapping; FABRIC_TEX.repeat.set(3, 3);
}

// ── jersey art: KBO-style back nameplate + number, and chest wordmark / button placket ──
function paintBackPlate(name, num, trim) {
  const W = 256, H = 320, c = mkCanvas(W, H), g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  if (name) drawFit(g, String(name), W / 2, 38, W - 24, 46, { weight: 800, fill: "#f4f7fa", stroke: "rgba(6,10,16,0.6)", strokeW: 6 });
  drawFit(g, String(num), W / 2, 190, W - 28, 190, { weight: 800, fill: "#f4f7fa", stroke: trim || "rgba(8,12,18,0.55)", strokeW: 10 });
  return c;
}
function paintJerseyFront(team) {
  // Canvas aspect matches the curved chest patch on the torso (≈0.235 m wide × 0.26 m tall),
  // so the letters render with true 1:1 proportions instead of being squished sideways.
  const W = 256, H = 288, c = mkCanvas(W, H), g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  // button placket down the middle
  g.fillStyle = "rgba(255,255,255,0.15)"; g.fillRect(W / 2 - 7, 0, 14, H);
  g.fillStyle = "rgba(0,0,0,0.30)"; g.fillRect(W / 2 - 8.6, 0, 1.8, H); g.fillRect(W / 2 + 6.8, 0, 1.8, H);
  for (let i = 0; i < 5; i++) {
    const by = 28 + i * 58;
    g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.arc(W / 2 + 1, by + 1.2, 4.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#eef3f8"; g.beginPath(); g.arc(W / 2, by, 3.6, 0, Math.PI * 2); g.fill();
  }
  // chest wordmark in trim colour — crisp, balanced lettering centred on the chest
  if (team.name) drawFit(g, team.name, W * 0.45, H * 0.42, W * 0.62, 50, { weight: 800, fill: team.trim || "#ffffff", stroke: "rgba(0,0,0,0.38)", strokeW: 5 });
  // small chest crest patch (wearer's left chest → canvas x≈0.86 before the mirror flip)
  const cx0 = W * 0.86, cs = 28;
  g.fillStyle = "rgba(255,255,255,0.16)"; g.fillRect(cx0 - cs / 2, H * 0.25, cs, cs);
  g.strokeStyle = "rgba(255,255,255,0.40)"; g.lineWidth = 2.2; g.strokeRect(cx0 - cs / 2, H * 0.25, cs, cs);
  g.fillStyle = team.trim || "#ffffff"; g.font = "800 17px " + FONT_STACK; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("K", cx0, H * 0.25 + cs / 2 + 1);
  return c;
}
function getFrontTex(team) {
  const key = team.key;
  if (!RIGS.frontTex[key]) {
    const t = toTexture(paintJerseyFront(team));
    // the whole park lives under worldGroup.scale.x = -1 (mirrored), so garment text is flipped back
    t.wrapS = T3.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1;
    RIGS.frontTex[key] = t;
  }
  return RIGS.frontTex[key];
}
function getBackTex(name, num) {
  const key = (name || "") + "|" + num;
  if (!RIGS.backTex[key]) {
    const t = toTexture(paintBackPlate(name || "", num, "rgba(8,12,18,0.55)"));
    t.wrapS = T3.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1;
    RIGS.backTex[key] = t;
  }
  return RIGS.backTex[key];
}

// ─────────────────────────────────────────────────────────────
// 리그 머티리얼 공유 캐시 + 인스턴싱 풀 (드로우콜 절감 핵심)
//  · 같은 팀(홈/원정/심판)·피부톤의 머티리얼을 모든 리그가 공유한다.
//  · 리그 파츠(팔·다리·관절·유니폼 조각)의 원본 메시는 포즈 계산을 위해 계층에 그대로 남기되
//    layer 1(렌더 제외)로 두고, render() 직전 bakeRigs()가 (지오메트리·머티리얼·그림자)별
//    InstancedMesh 1개의 인스턴스 행렬로 matrixWorld를 복사한다.
//    → 포즈·판정·물리 코드 0줄 변경, 드로우콜만 리그당 ~68개 → 전체 공유 풀 ~60개로 합쳐진다.
// ─────────────────────────────────────────────────────────────
let RIG_MAT_CACHE = {};
let TEAM_MAT_CACHE = {};
function rigMat(key, make) {
  let m = RIG_MAT_CACHE[key];
  if (!m) { m = make(); RIG_MAT_CACHE[key] = m; }
  return m;
}
function getTeamMatSet(team) {
  const k = team.key;
  if (TEAM_MAT_CACHE[k]) return TEAM_MAT_CACHE[k];
  const s = {
    jersey: new T3.MeshStandardMaterial({ color: new T3.Color(team.main), map: FABRIC_TEX, roughness: 0.9 }),
    trim: new T3.MeshStandardMaterial({ color: new T3.Color(team.trim || "#ffffff"), roughness: 0.82 }),
    pants: new T3.MeshStandardMaterial({ color: new T3.Color(team.pants), map: FABRIC_TEX, roughness: 0.92 }),
    sock: new T3.MeshStandardMaterial({ color: new T3.Color(team.main), roughness: 0.92 }),
    cap: new T3.MeshStandardMaterial({ color: new T3.Color(team.cap), roughness: 0.5, metalness: 0.04 }),
    helmet: new T3.MeshStandardMaterial({ color: new T3.Color(team.cap), roughness: 0.24, metalness: 0.12 }),
    catchTrim: new T3.MeshStandardMaterial({ color: new T3.Color(team.trim || "#ffd166"), roughness: 0.62 })
  };
  s.trim.side = T3.DoubleSide;      // 기존 jerseyTrimMat.side = DoubleSide
  s.helmet.side = T3.DoubleSide;    // 기존 helmetMat.side = DoubleSide
  TEAM_MAT_CACHE[k] = s;
  return s;
}

const RIG_POOL = { src: [], pools: new Map(), cap: 96 };
let _poolMat = null, _poolInv = null;
function rigPoolReset() { RIG_POOL.src = []; RIG_POOL.pools = new Map(); }
function rigPoolRegister(m) { m.layers.set(1); RIG_POOL.src.push(m); }
function bakeRigs() {
  const pools = RIG_POOL.pools, src = RIG_POOL.src;
  if (!src.length || !worldGroup) return;
  if (!_poolMat) { _poolMat = new T3.Matrix4(); _poolInv = new T3.Matrix4(); }
  _poolInv.copy(worldGroup.matrixWorld).invert();   // 월드 미러(worldGroup.scale.x=-1) 제거 → worldGroup 로컬 좌표
  pools.forEach(function (p) { p.n = 0; });
  for (let i = 0; i < src.length; i++) {
    const m = src[i];
    if (!m.visible) continue;
    let o = m.parent, vis = true;
    while (o) { if (!o.visible) { vis = false; break; } o = o.parent; }
    if (!vis) continue;
    const mat = m.material;
    if (!mat) continue;
    const cast = m.castShadow ? 1 : 0, recv = m.receiveShadow ? 1 : 0;
    const key = m.geometry.uuid + "|" + mat.uuid + "|" + cast + recv;
    let p = pools.get(key);
    if (!p) {
      const im = new T3.InstancedMesh(m.geometry, mat, RIG_POOL.cap);
      im.frustumCulled = false; im.castShadow = !!cast; im.receiveShadow = !!recv;
      im.matrixAutoUpdate = false; im.visible = false;
      if (mat === ENG.blobMat) im.renderOrder = 2;
      mat.shadowSide = T3.DoubleSide;
      im.instanceMatrix.setUsage(T3.DynamicDrawUsage);
      worldGroup.add(im);
      im.matrixWorld.copy(worldGroup.matrixWorld);   // 새 풀이 처음 등장하는 그 프레임부터 월드 미러 적용(scene.autoUpdate=false라 직접 채운다)
      p = { mesh: im, arr: im.instanceMatrix.array, n: 0 };
      pools.set(key, p);
    }
    if (p.n >= RIG_POOL.cap) continue;
    _poolMat.multiplyMatrices(_poolInv, m.matrixWorld);
    const e = _poolMat.elements, dst = p.arr, off = p.n * 16;
    for (let k = 0; k < 16; k++) dst[off + k] = e[k];
    p.n++;
  }
  pools.forEach(function (p) {
    if (p.n > 0) {
      p.mesh.visible = true; p.mesh.count = p.n;
      p.mesh.instanceMatrix.updateRange.offset = 0; p.mesh.instanceMatrix.updateRange.count = p.n * 16;
      p.mesh.instanceMatrix.needsUpdate = true;
    } else if (p.mesh.visible) p.mesh.visible = false;
  });
}

function makeRig(team, opts) {
  opts = opts || {};
  const g = new T3.Group();
  const skinHex = opts.skin != null ? opts.skin : SKIN_TONES[(opts.seed || 0) % SKIN_TONES.length];
  // 팀·피부톤별 머티리얼은 캐시에서 공유(모든 리그가 같은 머티리얼 객체 → 인스턴싱 풀 1드로우콜)
  const tm = getTeamMatSet(team);
  const skinMat = rigMat("skin|" + skinHex, function () { return new T3.MeshStandardMaterial({ color: skinHex, roughness: 0.72 }); });
  const skinShade = rigMat("skinShade|" + skinHex, function () { return new T3.MeshStandardMaterial({ color: new T3.Color(skinHex).multiplyScalar(0.86), roughness: 0.8 }); });
  const jerseyMat = tm.jersey, jerseyTrimMat = tm.trim, pantsMat = tm.pants, sockMat = tm.sock, capMat = tm.cap, helmetMat = tm.helmet;
  const shoeMat = rigMat("shoe", function () { return new T3.MeshStandardMaterial({ color: 0x171b22, roughness: 0.6 }); });
  const soleMat = rigMat("sole", function () { return new T3.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.55 }); });
  const beltMat = rigMat("belt", function () { return new T3.MeshStandardMaterial({ color: 0x0e131b, roughness: 0.6 }); });
  const buckleMat = rigMat("buckle", function () { return new T3.MeshStandardMaterial({ color: 0xb9c4cf, roughness: 0.35, metalness: 0.6 }); });
  const leatherMat = rigMat("leather", function () { return new T3.MeshStandardMaterial({ color: 0x7d4d22, roughness: 0.78 }); });
  const leatherDark = rigMat("leatherDark", function () { return new T3.MeshStandardMaterial({ color: 0x5a3315, roughness: 0.8 }); });
  const hairMat = rigMat("hair", function () { return new T3.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.9 }); });
  // dark compression undershirt sleeves worn under the short jersey sleeves
  const underMat = rigMat("under|" + (team.key === "ump" ? "ump" : "team"), function () { return new T3.MeshStandardMaterial({ color: new T3.Color(team.key === "ump" ? "#0c1220" : "#131c2b"), roughness: 0.64 }); });
  const visorShadeMat = rigMat("visorShade", function () { return new T3.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.10, depthWrite: false }); });

  // 팀 컬러에 따라 바뀌는 파츠(드레싱 스왑용) 추적: role → 메시 목록
  const matRoles = { jersey: [], trim: [], pants: [], sock: [], cap: [], helmet: [], catchTrim: [] };
  function addMesh(geo, mat, parent, role) {
    const m = new T3.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = false;
    if (role) matRoles[role].push(m);
    if (SHG.poolable && SHG.poolable.has(geo)) rigPoolRegister(m);
    (parent || g).add(m);
    return m;
  }

  // ── hips / belt with buckle + loops ──
  const hipMesh = addMesh(SHG.sphere, pantsMat, null, "pants");
  const beltGroup = new T3.Group(); g.add(beltGroup);
  const beltMesh = addMesh(SHG.beltCyl, beltMat, beltGroup);
  beltMesh.scale.set(0.150, 0.042, 0.097);
  const buckle = addMesh(SHG.box, buckleMat, beltGroup);
  buckle.scale.set(0.050, 0.030, 0.014); buckle.position.set(0, 0, 0.095); buckle.castShadow = false;
  for (let i = 0; i < 5; i++) {
    const ang = -0.98 + i * 0.49;
    const lp = addMesh(SHG.box, pantsMat, beltGroup, "pants");
    lp.scale.set(0.012, 0.046, 0.009);
    lp.position.set(Math.sin(ang) * 0.149, 0, Math.cos(ang) * 0.096);
    lp.rotation.y = ang; lp.castShadow = false;
  }

  // ── torso group (jersey + trapezius yoke + collar + chest patch + back plate) ──
  const torsoGroup = new T3.Group();
  g.add(torsoGroup);
  const torsoMesh = addMesh(SHG.torso, jerseyMat, torsoGroup, "jersey");
  torsoMesh.scale.set(1, 1, 0.62);
  // trapezius yoke + rounded shoulder caps so the neck flows into the shoulders naturally
  const trap = addMesh(SHG.sphere, jerseyMat, torsoGroup, "jersey");
  trap.scale.set(0.136, 0.046, 0.070); trap.position.set(0, 0.512, -0.004);
  const shCapL = addMesh(SHG.sphere, jerseyMat, torsoGroup, "jersey");
  shCapL.scale.set(0.062, 0.052, 0.062); shCapL.position.set(-0.142, 0.470, 0.0);
  const shCapR = addMesh(SHG.sphere, jerseyMat, torsoGroup, "jersey");
  shCapR.scale.set(0.062, 0.052, 0.062); shCapR.position.set(0.142, 0.470, 0.0);
  // collar band around the neck opening
  jerseyTrimMat.side = T3.DoubleSide;
  const collar = addMesh(SHG.collarCyl, jerseyTrimMat, torsoGroup, "trim");
  collar.scale.set(1, 1, 0.74); collar.position.set(0, 0.532, 0.002); collar.castShadow = false;
  // waist piping
  const piping = addMesh(SHG.pipingCyl, jerseyTrimMat, torsoGroup, "trim");
  piping.castShadow = false;
  // chest wordmark + button placket patch (curved band hugging the front of the torso)
  let frontPatch = null, frontMat = null;
  if (team.key !== "ump") {
    const pg = new T3.CylinderGeometry(0.190, 0.158, 0.26, 16, 1, true, -0.70, 1.40);
    frontMat = new T3.MeshStandardMaterial({ map: getFrontTex(team), transparent: true, alphaTest: 0.08, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    frontPatch = addMesh(pg, frontMat, torsoGroup);
    frontPatch.scale.set(1, 1, 0.66); frontPatch.position.set(0, 0.335, 0.0); frontPatch.castShadow = false;
  }
  // back name + number plate — curved shell hugging the back profile so no Korean glyph
  // is ever clipped by the torso mesh at any camera angle (was a flat plane that dipped inside)
  let numPlate = null, frontNum = null;
  if (opts.num != null) {
    const nt = getBackTex(opts.name || "", opts.num);
    const tp = SHG.torsoProfile || [];
    function backTorsoR(y) {
      for (let ii = 1; ii < tp.length; ii++) {
        if (y <= tp[ii].y) {
          const a = tp[ii - 1], b2 = tp[ii];
          const u = (y - a.y) / Math.max(1e-6, b2.y - a.y);
          return a.x + (b2.x - a.x) * u;
        }
      }
      return tp.length ? tp[tp.length - 1].x : 0.15;
    }
    const bprof = [];
    for (let y = 0.145; y <= 0.5051; y += 0.03) {
      const yy = Math.min(0.505, y);
      bprof.push(new T3.Vector2(backTorsoR(yy) + 0.010, yy));
    }
    const phiLen = 1.56, phiStart = Math.PI - phiLen / 2;
    const bgeo = new T3.LatheGeometry(bprof, 20, phiStart, phiLen);
    numPlate = new T3.Mesh(bgeo, new T3.MeshStandardMaterial({ map: nt, transparent: true, alphaTest: 0.06, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    numPlate.scale.set(1, 1, 0.62);
    numPlate.castShadow = false;
    torsoGroup.add(numPlate);
  }
  // chest protector for catchers — curved, ribbed padding hugging the chest + shoulder straps
  let protector = null, catcherTrimMat = null, catcherStrapMat = null;
  if (opts.catcher) {
    const pMat = rigMat("catchP", function () { return new T3.MeshStandardMaterial({ color: 0x1b2634, roughness: 0.70, metalness: 0.03 }); });
    const ribMat = rigMat("catchRib", function () { return new T3.MeshStandardMaterial({ color: 0x36485f, roughness: 0.62, metalness: 0.04 }); });
    catcherTrimMat = tm.catchTrim;
    catcherStrapMat = catcherTrimMat;
    const tpP = SHG.torsoProfile || [];
    function chestTorsoR(y) {
      for (let ii = 1; ii < tpP.length; ii++) {
        if (y <= tpP[ii].y) {
          const a = tpP[ii - 1], b2 = tpP[ii];
          const u = (y - a.y) / Math.max(1e-6, b2.y - a.y);
          return a.x + (b2.x - a.x) * u;
        }
      }
      return tpP.length ? tpP[tpP.length - 1].x : 0.15;
    }
    function chestShell(y0, y1, rAdd, mat, phiHalf) {
      const ptsC = [];
      const nSeg = Math.max(2, Math.round((y1 - y0) / 0.032));
      for (let i = 0; i <= nSeg; i++) {
        const y = y0 + (y1 - y0) * i / nSeg;
        ptsC.push(new T3.Vector2(chestTorsoR(y) + rAdd, y));
      }
      const m = new T3.Mesh(new T3.LatheGeometry(ptsC, 18, -phiHalf, phiHalf * 2), mat);
      if (mat === catcherTrimMat) matRoles.catchTrim.push(m);
      m.scale.set(1, 1, 0.62);
      m.castShadow = false; m.receiveShadow = false;
      torsoGroup.add(m);
      return m;
    }
    // base padded shell, four raised horizontal ribs, team-colour edge piping
    protector = chestShell(0.150, 0.480, 0.020, pMat, 0.80);
    const ribYs = [0.205, 0.275, 0.345, 0.415];
    for (let i = 0; i < ribYs.length; i++) chestShell(ribYs[i] - 0.021, ribYs[i] + 0.021, 0.031, ribMat, 0.74);
    chestShell(0.452, 0.480, 0.027, catcherTrimMat, 0.78);
    chestShell(0.150, 0.172, 0.027, catcherTrimMat, 0.78);
    // shoulder straps arching over the trapezius from chest to back
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      const strap = addMesh(new T3.TorusGeometry(0.082, 0.021, 8, 18, Math.PI * 0.96), catcherStrapMat, torsoGroup, "catchTrim");
      strap.position.set(sgn * 0.120, 0.470, 0.006);
      strap.rotation.y = Math.PI / 2;
      strap.castShadow = false;
    }
  }

  // ── neck & head (clean athlete head: brow ridge, nose bridge, chin — no doll dot eyes) ──
  const neck = addMesh(SHG.limb, skinMat);
  const headGroup = new T3.Group(); g.add(headGroup);
  // one continuous lathed head (crown → cheekbone → jaw → chin) so no sphere-intersection seam crosses the face
  const headPts = [
    new T3.Vector2(0.0001, -0.112), new T3.Vector2(0.030, -0.110), new T3.Vector2(0.048, -0.100),
    new T3.Vector2(0.061, -0.085), new T3.Vector2(0.072, -0.062), new T3.Vector2(0.082, -0.032),
    new T3.Vector2(0.086, 0.000), new T3.Vector2(0.087, 0.030), new T3.Vector2(0.083, 0.060),
    new T3.Vector2(0.072, 0.085), new T3.Vector2(0.050, 0.102), new T3.Vector2(0.024, 0.111),
    new T3.Vector2(0.0001, 0.114)
  ];
  const skull = addMesh(new T3.LatheGeometry(headPts, 22), skinMat, headGroup);
  skull.scale.set(1, 1, 1.04); skull.position.set(0, 0, 0.002);
  const chin = addMesh(SHG.sphereLo, skinMat, headGroup); chin.scale.set(0.034, 0.022, 0.022); chin.position.set(0, -0.092, 0.040);    const noseBridge = addMesh(SHG.sphereLo, skinMat, headGroup); noseBridge.scale.set(0.013, 0.030, 0.014); noseBridge.position.set(0, 0.002, 0.088);
  const nose = addMesh(SHG.sphereLo, skinMat, headGroup); nose.scale.set(0.015, 0.011, 0.012); nose.position.set(0, -0.021, 0.096);
  const earL = addMesh(SHG.sphereLo, skinMat, headGroup); earL.scale.set(0.012, 0.027, 0.018); earL.position.set(-0.088, 0.002, 0.0);
  const earR = addMesh(SHG.sphereLo, skinMat, headGroup); earR.scale.set(0.012, 0.027, 0.018); earR.position.set(0.088, 0.002, 0.0);
  // recessed eye sockets + brow ridge (natural shadowed eyes under the visor)
  const socketL = addMesh(SHG.sphereLo, skinShade, headGroup); socketL.scale.set(0.016, 0.007, 0.007); socketL.position.set(-0.030, 0.016, 0.079);
  const socketR = addMesh(SHG.sphereLo, skinShade, headGroup); socketR.scale.set(0.016, 0.007, 0.007); socketR.position.set(0.030, 0.016, 0.079);
  const browRidge = addMesh(SHG.sphereLo, skinMat, headGroup); browRidge.scale.set(0.056, 0.009, 0.013); browRidge.position.set(0, 0.031, 0.080);
  const mouth = addMesh(SHG.box, skinShade, headGroup); mouth.scale.set(0.024, 0.0035, 0.005); mouth.position.set(0, -0.056, 0.0795);
  // 77차: 모자(캡) 뒤통수 관통 제거 — hair 구체 뒤쪽(z=-0.116)이 dome 뒤쪽(z=-0.108)을 8mm 뚫고 나왔다.
  //   z 반지름 0.090→0.078 · 중심 z -0.026→-0.024 로 줄여 뒤통수를 dome 안쪽(z=-0.102, dome rim -0.106)에 맞춘다. (옆·아래 머리카락 실루엣·헬멧은 그대로)
  const hair = addMesh(SHG.sphere, hairMat, headGroup); hair.scale.set(0.090, 0.082, 0.078); hair.position.set(0, 0.034, -0.024);
  // 78차: 뒤통수에 묶은 머리(당고/똥머리)처럼 튀어나와 보이던 hairBack 완전 제거 — 메시는 그대로 두고 항상 숨김(헬멧·모자 전원).
  const hairBack = addMesh(SHG.sphereLo, hairMat, headGroup); hairBack.scale.set(0.064, 0.030, 0.034); hairBack.position.set(0, -0.024, -0.068); hairBack.visible = false;
  // soft visor shadow band over the eyes
  const visorShade = addMesh(SHG.sphereLo, visorShadeMat, headGroup); visorShade.scale.set(0.070, 0.015, 0.030); visorShade.position.set(0, 0.029, 0.070);

  // cap (dome + brim)
  const capGroup = new T3.Group(); headGroup.add(capGroup);
  const dome = addMesh(SHG.dome, capMat, capGroup, "cap"); dome.scale.set(0.094, 0.076, 0.098); dome.position.set(0, 0.050, -0.010);
  const brim = addMesh(SHG.brim, capMat, capGroup, "cap"); brim.position.set(0, 0.054, 0.050); brim.rotation.x = 0.10;
  const capLogo = addMesh(SHG.box, jerseyTrimMat, capGroup, "trim"); capLogo.scale.set(0.022, 0.014, 0.004); capLogo.position.set(0, 0.082, 0.086);
  // batting helmet (ear flap on LEFT side facing the pitcher + brim + rear neck guard)
  const helmetGroup = new T3.Group(); headGroup.add(helmetGroup);
  const shell = addMesh(SHG.sphere, helmetMat, helmetGroup, "helmet"); shell.scale.set(0.112, 0.108, 0.104); shell.position.set(0, 0.040, -0.030);
  // forehead plate hugging the brow line: gives the helmet a clean open face instead of a sphere slicing across the cheeks
  helmetMat.side = T3.DoubleSide;
  const hpd = [
    new T3.Vector2(0.079, 0.036), new T3.Vector2(0.086, 0.048), new T3.Vector2(0.086, 0.064),
    new T3.Vector2(0.078, 0.084), new T3.Vector2(0.062, 0.102), new T3.Vector2(0.040, 0.112), new T3.Vector2(0.016, 0.116)
  ];
  const helmetFront = addMesh(new T3.LatheGeometry(hpd.map(function (q) { return new T3.Vector2(q.x + 0.012, q.y); }), 18, -1.25, 2.50), helmetMat, helmetGroup, "helmet");
  helmetFront.scale.set(1, 1, 1.04); helmetFront.position.set(0, 0, 0.002); helmetFront.castShadow = false;
  const helmetBrim = addMesh(SHG.brim, helmetMat, helmetGroup, "helmet"); helmetBrim.position.set(0, 0.056, 0.082); helmetBrim.scale.set(1.04, 1.12, 1.04); helmetBrim.rotation.x = 0.08;
  const flap = addMesh(SHG.sphereLo, helmetMat, helmetGroup, "helmet"); flap.scale.set(0.024, 0.066, 0.052); flap.position.set(-0.102, -0.026, 0.006);
  const flapPad = addMesh(SHG.sphereLo, rigMat("flapPad", function () { return new T3.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }); }), helmetGroup);
  flapPad.scale.set(0.014, 0.038, 0.030); flapPad.position.set(-0.104, -0.040, 0.006);
  const neckGuard = addMesh(SHG.sphereLo, helmetMat, helmetGroup, "helmet"); neckGuard.scale.set(0.072, 0.030, 0.030); neckGuard.position.set(0, -0.030, -0.092);
  // catcher / umpire mask
  let mask = null;
  if (opts.mask) {
    mask = new T3.Group(); headGroup.add(mask);
    const frame = addMesh(new T3.TorusGeometry(0.095, 0.012, 8, 20), rigMat("maskFrame", function () { return new T3.MeshStandardMaterial({ color: 0x20262e, roughness: 0.5 }); }), mask);
    frame.position.set(0, -0.012, 0.072); frame.scale.set(1, 1.14, 1);
    const barM = rigMat("maskBar", function () { return new T3.MeshStandardMaterial({ color: 0x2b323c, roughness: 0.5, metalness: 0.4 }); });
    for (let i = 0; i < 5; i++) {
      const b = addMesh(new T3.CylinderGeometry(0.0045, 0.0045, 0.20, 6), barM, mask);
      b.position.set(-0.062 + i * 0.031, -0.012, 0.082); b.rotation.z = 0;
    }
    const b2 = addMesh(new T3.CylinderGeometry(0.0045, 0.0045, 0.19, 6), barM, mask);
    b2.position.set(0, -0.012, 0.088); b2.rotation.z = Math.PI / 2;
    // throat guard: dark padded collar under the chin closing the neck gap down to the chest
    const throatMat = rigMat("maskThroat", function () { return new T3.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.72 }); });
    const throat = addMesh(SHG.sphereLo, throatMat, mask);
    throat.scale.set(0.078, 0.058, 0.052); throat.position.set(0, -0.150, 0.040); throat.castShadow = false;
    const throatRim = addMesh(new T3.TorusGeometry(0.068, 0.012, 6, 16, Math.PI), throatMat, mask);
    throatRim.position.set(0, -0.176, 0.052); throatRim.rotation.set(Math.PI / 2, 0, 0); throatRim.castShadow = false;
  }
  if (opts.helmet) { helmetGroup.visible = true; capGroup.visible = false; hair.visible = false; hairBack.visible = false; }
  else { helmetGroup.visible = false; capGroup.visible = true; hairBack.visible = false; }
  if (opts.mask) { mask.visible = true; } else if (mask) mask.visible = false;

  // ── arms: short jersey sleeve + trim cuff + dark compression undershirt + skin forearm ──
  const guardMat = rigMat("guard", function () { return new T3.MeshStandardMaterial({ color: 0x151c28, roughness: 0.55 }); });
  function armSet() {
    return {
      sleeve: addMesh(SHG.limb, jerseyMat, null, "jersey"), cuff: addMesh(SHG.limb, jerseyTrimMat, null, "trim"),
      under: addMesh(SHG.limb, underMat), fore: addMesh(SHG.limb, skinMat), hand: addMesh(SHG.sphere, skinMat),
      shJoint: addMesh(SHG.sphere, jerseyMat, null, "jersey"), elJoint: addMesh(SHG.sphere, underMat),
      band: addMesh(SHG.limb, jerseyTrimMat, null, "trim"), guard: addMesh(SHG.sphere, guardMat)
    };
  }
  const armR = armSet(), armL = armSet();
  const gloveHandMat = rigMat("gloveHand", function () { return new T3.MeshStandardMaterial({ color: 0xf1f4f8, roughness: 0.8 }); });
  armR.hand.material = (opts.batGloves) ? gloveHandMat : skinMat;
  armL.hand.material = (opts.batGloves) ? gloveHandMat : skinMat;
  [noseBridge, nose, earL, earR, socketL, socketR, browRidge, mouth, chin, capLogo, flapPad, piping, collar, visorShade, buckle, trap, shCapL, shCapR, neckGuard, hairBack].forEach(function (m) { m.castShadow = false; });
  [armR.band, armL.band, armR.guard, armL.guard].forEach(function (m) { m.castShadow = false; m.visible = false; });
  if (opts.batGloves) { armR.band.visible = true; armL.guard.visible = true; }

  // fielder's glove (attached to left hand in fielding poses)
  let glove = null;
  if (opts.glove) {
    glove = new T3.Group(); g.add(glove);
    const mitt = addMesh(SHG.sphere, leatherMat, glove); mitt.scale.set(0.088, 0.125, 0.042);
    const pocket = addMesh(SHG.sphere, leatherDark, glove); pocket.scale.set(0.058, 0.085, 0.03); pocket.position.set(0.01, 0.005, 0.022);
    const thumb = addMesh(SHG.sphere, leatherMat, glove); thumb.scale.set(0.03, 0.075, 0.03); thumb.position.set(-0.07, 0.035, 0.012); thumb.rotation.z = -0.5;
    const webT = addMesh(SHG.box, leatherDark, glove); webT.scale.set(0.02, 0.09, 0.02); webT.position.set(-0.055, 0.06, -0.002); webT.rotation.z = -0.35;
  }

  // ── legs ──
  function legSet() {
    return {
      thigh: addMesh(SHG.limb, pantsMat, null, "pants"), shin: addMesh(SHG.limb, pantsMat, null, "pants"), sock: addMesh(SHG.limb, sockMat, null, "sock"),
      foot: addMesh(SHG.cleat, shoeMat), toe: addMesh(SHG.cleatToe, shoeMat), sole: addMesh(SHG.sole, soleMat),
      hipJoint: addMesh(SHG.sphere, pantsMat, null, "pants"), kneeJoint: addMesh(SHG.sphere, pantsMat, null, "pants"), ankleJoint: addMesh(SHG.sphere, sockMat, null, "sock"),
      shinGuard: null
    };
  }
  const legR = legSet(), legL = legSet();
  if (opts.catcher) {
    const sgMat = rigMat("shinGuard", function () { return new T3.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.65 }); });
    [legL, legR].forEach(function (L) { L.shinGuard = addMesh(SHG.box, sgMat); });
  }

  // ── bat ──
  let bat = null;
  if (opts.bat) {
    bat = addMesh(SHG.bat, rigMat("bat", function () { return new T3.MeshStandardMaterial({ map: BAT_TEX, roughness: 0.55, metalness: 0.0 }); }));
  }

  const rig = {
    root: g, team: team,
    hipMesh: hipMesh, beltGroup: beltGroup, beltMesh: beltMesh,
    torsoGroup: torsoGroup, torsoMesh: torsoMesh, piping: piping, numPlate: numPlate, frontNum: frontNum,
    frontPatch: frontPatch, frontMat: frontMat, catcherTrimMat: catcherTrimMat, catcherStrapMat: catcherStrapMat,
    neck: neck, headGroup: headGroup, skull: skull, hair: hair, earL: earL, earR: earR,
    capGroup: capGroup, helmetGroup: helmetGroup, mask: mask,
    armL: armL, armR: armR, glove: glove,
    legL: legL, legR: legR, bat: bat,
    batGear: !!opts.batGloves,
    handWorldL: new T3.Vector3(), handWorldR: new T3.Vector3(),
    batTip: new T3.Vector3(), batHandle: new T3.Vector3(),
    matRoles: matRoles, teamMatKey: team.key
  };
  // low-quality fake circular ground shadow (only shown when shadow maps are off)
  if (!opts.noBlob) {
    if (!ENG.blobMat) {
      const bc = mkCanvas(64, 64), bx2 = bc.getContext("2d");
      const gr = bx2.createRadialGradient(32, 32, 2, 32, 32, 31);
      gr.addColorStop(0, "rgba(0,0,0,0.58)"); gr.addColorStop(0.55, "rgba(0,0,0,0.30)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      bx2.fillStyle = gr; bx2.fillRect(0, 0, 64, 64);
      ENG.blobMat = new T3.MeshBasicMaterial({ map: toTexture(bc), transparent: true, depthWrite: false, fog: false });
      ENG.blobGeo = new T3.PlaneGeometry(1.25, 1.25);
    }
    const blob = new T3.Mesh(ENG.blobGeo, ENG.blobMat);
    blob.rotation.x = -Math.PI / 2; blob.position.set(0, 0.035, 0); blob.renderOrder = 2; blob.visible = false;
    rigPoolRegister(blob);
    g.add(blob);
    if (!ENG.blobs) ENG.blobs = [];
    ENG.blobs.push(blob);
  }
  worldGroup.add(g);
  return rig;
}
