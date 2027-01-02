/**
 * engine/rigs.js — 선수 모델(휴먼 리그): 공유 지오메트리/머티리얼, 유니폼·등번호 텍스처, 머티리얼 공유 캐시·인스턴싱 풀, makeRig
 *   · 93차(v0.90): KBO 10구단+국가대표 22세트 실제 유니폼 절차 텍스처(KIT_UNIFORMS·paintKit*) · 얼굴 텍스처(눈·눈썹·입술) · 모자/헬멧 엠블럼 · 장비 디테일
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

// ─────────────────────────────────────────────────────────────
// 93차(v0.90): KBO 10구단 + 🇰🇷 국가대표 실제 유니폼 — 검증 스펙(색·패턴·워드마크·모자·등번호)
//   · 레퍼런스: /workspace/tmp/uniform-ref/kbo-uniforms.json (조사 완료 HEX·패턴만 사용, 이미지 파일 복사 0장)
//   · 모든 그래픽은 Canvas 절차적 텍스처(kitKey 당 1회 캐시) → 저사양 60fps · 텍스처 누수 0
//   · team.uni = "home" | "away" (career-sim 이 경기 홈/원정에 맞춰 지정) · 스펙 없는 팀(고교·MLB·심판·기본)은 기존 경로 그대로
// ─────────────────────────────────────────────────────────────
const KIT_UNIFORMS = {
  "kbo-kia": {
    home: { base: "#FFFFFF", vblock: { c: "#EA0029", d: "#B3001F", top: 0.56, mid: 0.045 }, backV: { c: "#06141F" },
      wm: { text: "TIGERS", style: "arch", fill: "#06141F", outline: "#EA0029", sw: 9, size: 64 },
      crest: { text: "KIA", fill: "#06141F" }, frontNum: { fill: "#06141F" },
      trim: { base: "#FFFFFF", lines: [] }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF" }, sock: "#EA0029", belt: "#06141F",
      back: { num: "#06141F", numOut: "#EA0029", name: "#06141F" },
      cap: { crown: "#EA0029", brim: "#EA0029", logo: "KIA", logoColor: "#FFFFFF" } },
    away: { base: "#06141F", vblock: { c: "#EA0029", d: "#B3001F", top: 0.56, mid: 0.045 }, backV: { c: "#FFFFFF", c2: "#EA0029" },
      wm: { text: "TIGERS", style: "arch", fill: "#FFFFFF", outline: "#EA0029", sw: 9, size: 64 },
      crest: { text: "KIA", fill: "#FFFFFF", outline: "#EA0029" }, frontNum: { fill: "#FFFFFF", outline: "#EA0029" },
      trim: { base: "#06141F", lines: [] }, btn: "#1B2530",
      pants: { base: "#06141F" }, sock: "#EA0029", belt: "#06141F",
      back: { num: "#FFFFFF", numOut: "#EA0029", name: "#FFFFFF" },
      cap: { crown: "#EA0029", brim: "#EA0029", logo: "KIA", logoColor: "#FFFFFF" } }
  },
  "kbo-samsung": {
    home: { base: "#FFFFFF", wm: { text: "Lions", style: "script", fill: "#074CA1", outline: "#FFFFFF", outline2: "#1B3A7A", sw: 8, shear: 0.22, size: 96 },
      crest: { text: "SAMSUNG", fill: "#074CA1" }, trim: { base: "#FFFFFF", lines: ["#074CA1"] }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF" }, sock: "#074CA1", belt: "#074CA1",
      back: { num: "#074CA1", numOut: "#FFFFFF", name: "#074CA1" },
      cap: { crown: "#074CA1", brim: "#074CA1", logo: "SL", logoColor: "#FFFFFF" } },
    away: { base: "#074CA1", wm: { text: "Lions", style: "script", fill: "#FFFFFF", outline: "#074CA1", sw: 7, shear: 0.22, size: 96 },
      crest: { text: "SAMSUNG", fill: "#FFFFFF" }, trim: { base: "#074CA1", lines: [] }, btn: "#0B4E9E",
      pants: { base: "#FFFFFF" }, sock: "#074CA1", belt: "#074CA1",
      back: { num: "#FFFFFF", numOut: "#074CA1", name: "#FFFFFF" },
      cap: { crown: "#074CA1", brim: "#074CA1", logo: "SL", logoColor: "#FFFFFF" } }
  },
  "kbo-lg": {
    home: { base: "#FFFFFF", pin: { c: "#101418", a: 0.85, step: 15 }, sleeve: { base: "#FFFFFF", lines: ["#101418", "#101418"] },
      trim: { base: "#FFFFFF", lines: ["#101418"] }, wm: { text: "TWINS", style: "arch", fill: "#C40037", outline: "#000000", sw: 9, size: 62 },
      crest: { text: "LG", fill: "#C40037" }, btn: "#F5F7FA",
      pants: { base: "#FFFFFF", pin: { c: "#101418", a: 0.7, step: 12 } }, sock: "#000000", belt: "#000000",
      back: { num: "#C40037", numOut: "#B0B4BA", name: "#C40037" },
      cap: { crown: "#000000", brim: "#C40037", logo: "LG", logoColor: "#FFFFFF" } },
    away: { base: "#000000", sleeve: { base: "#000000", lines: ["#FFFFFF", "#FFFFFF"] },
      trim: { base: "#000000", lines: ["#FFFFFF"] }, wm: { text: "TWINS", style: "arch", fill: "#C40037", outline: "#FFFFFF", sw: 8, size: 62 },
      crest: { text: "LG", fill: "#C40037", outline: "#FFFFFF" }, btn: "#24282E",
      pants: { base: "#000000" }, sock: "#000000", belt: "#000000",
      back: { num: "#C40037", numOut: "#C0C0C0", name: "#C40037" },
      cap: { crown: "#000000", brim: "#C40037", logo: "LG", logoColor: "#FFFFFF" } }
  },
  "kbo-doosan": {
    home: { base: "#FFFFFF", side3: { c: "#1A1748", top: 0.64 },
      wm: { text: "Bears", style: "script", fill: "#EB1D25", outline: "#1A1748", sw: 9, shear: 0.18, size: 98 },
      crest: { text: "DOOSAN", fill: "#1A1748" }, trim: { base: "#FFFFFF", lines: [] }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF", side3: { c: "#1A1748" } }, sock: "#1A1748", belt: "#1A1748",
      back: { num: "#1A1748", numOut: "#EB1D25", name: "#1A1748" },
      cap: { crown: "#1A1748", brim: "#EB1D25", logo: "D", logoColor: "#FFFFFF" } },
    away: { base: "#1A1748", side3: { c: "#34307A", top: 0.64 },
      wm: { text: "BEARS", style: "block", fill: "#FFFFFF", outline: "#1A1748", sw: 7, size: 76 },
      crest: { text: "DOOSAN", fill: "#FFFFFF" }, trim: { base: "#1A1748", lines: [] }, btn: "#26235C",
      pants: { base: "#FFFFFF", side3: { c: "#1A1748" } }, sock: "#1A1748", belt: "#1A1748",
      back: { num: "#FFFFFF", name: "#FFFFFF" },
      cap: { crown: "#1A1748", brim: "#EB1D25", logo: "D", logoColor: "#FFFFFF" } }
  },
  "kbo-kt": {
    home: { base: "#FFFFFF", trim: { base: "#000000", lines: [] },
      wm: { text: "kt wiz", style: "gothic", fill: "#000000", star: { fill: "#ED2024", dx: 0.20, dy: 0.10, r: 17 }, size: 88 },
      crest: { text: "KT", fill: "#ED2024" }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF" }, sock: "#000000", belt: "#000000",
      back: { num: "#000000", name: "#000000" },
      cap: { crown: "#000000", brim: "#000000", logo: "W", logoColor: "#FFFFFF", logoStar: { fill: "#ED2024", dx: 0.30, dy: -0.28, r: 0.24 } } },
    away: { base: "#000000", trim: { base: "#000000", lines: ["#FFFFFF", "#ED2024"] },
      wm: { text: "kt wiz", style: "gothic", fill: "#FFFFFF", star: { fill: "#ED2024", dx: 0.20, dy: 0.10, r: 17 }, size: 88 },
      crest: { text: "KT", fill: "#ED2024" }, btn: "#26282E",
      pants: { base: "#FFFFFF" }, sock: "#000000", belt: "#000000",
      back: { num: "#FFFFFF", numOut: "#ED2024", name: "#FFFFFF" },
      cap: { crown: "#000000", brim: "#000000", logo: "W", logoColor: "#FFFFFF", logoStar: { fill: "#ED2024", dx: 0.30, dy: -0.28, r: 0.24 } } }
  },
  "kbo-ssg": {
    home: { base: "#FFFFFF", trim: { base: "#FFFFFF", lines: ["#CE0E2D"] },
      wm: { text: "Landers", style: "script", fill: "#CE0E2D", outline: "#FFFFFF", sw: 7, shear: 0.24, size: 92, swoosh: ["#CE0E2D", "#FFB81C"], star: { fill: "#FFB81C", outline: "#101418", dx: 0.37, dy: -0.02, r: 16 } },
      crest: { text: "SSG", fill: "#CE0E2D" }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF", side: { c: "#CE0E2D", w: 6 } }, sock: "#CE0E2D", belt: "#101418",
      back: { num: "#CE0E2D", numOut: "#FFFFFF", name: "#CE0E2D" },
      cap: { crown: "#CE0E2D", brim: "#CE0E2D", logo: "SSG", logoColor: "#FFFFFF" } },
    away: { base: "#CE0E2D", trim: { base: "#CE0E2D", lines: ["#FFFFFF"] },
      wm: { text: "Landers", style: "script", fill: "#FFFFFF", outline: "#CE0E2D", sw: 7, shear: 0.24, size: 92, swoosh: ["#FFFFFF", "#FFB81C"], star: { fill: "#FFB81C", outline: "#1B2A4A", dx: 0.37, dy: -0.02, r: 16 } },
      crest: { text: "SSG", fill: "#FFFFFF" }, btn: "#E3E8EE",
      pants: { base: "#FFFFFF", side: { c: "#CE0E2D", w: 6 } }, sock: "#CE0E2D", belt: "#101418",
      back: { num: "#FFFFFF", numOut: "#CE0E2D", name: "#FFFFFF" },
      cap: { crown: "#CE0E2D", brim: "#CE0E2D", logo: "SSG", logoColor: "#FFFFFF" } }
  },
  "kbo-lotte": {
    home: { base: "#EBE6DA", sleeve: { base: "#EBE6DA", diagL: "#041E42" }, trim: { base: "#EBE6DA", lines: [] },
      wm: { text: "Giants", style: "block", fill: "#D00F31", outline: "#041E42", outline2: "#7A0B1E", sw: 8, size: 82 },
      crest: { text: "G", fill: "#D00F31", outline: "#041E42" }, btn: "#EBE6DA",
      pants: { base: "#EBE6DA" }, sock: "#041E42", belt: "#041E42",
      back: { num: "#D00F31", numOut: "#041E42", name: "#041E42" },
      cap: { crown: "#041E42", brim: "#041E42", logo: "G", logoColor: "#FFFFFF" } },
    away: { base: "#041E42", sleeve: { base: "#041E42", diagL: "#2A4A7E" }, trim: { base: "#041E42", lines: [] },
      wm: { text: "Giants", style: "block", fill: "#D00F31", outline: "#3A0008", sw: 8, size: 82 },
      crest: { text: "G", fill: "#D00F31", outline: "#FFFFFF" }, btn: "#1A3558",
      pants: { base: "#041E42" }, sock: "#041E42", belt: "#041E42",
      back: { num: "#D00F31", numOut: "#FFFFFF", name: "#FFFFFF" },
      cap: { crown: "#041E42", brim: "#041E42", logo: "G", logoColor: "#FFFFFF" } }
  },
  "kbo-hanwha": {
    home: { base: "#FFFFFF", trim: { base: "#FFFFFF", lines: [] },
      wm: { text: "Eagles", style: "script", fill: "#FC4E00", sw: 0, shear: 0.20, size: 98 },
      crest: { text: "E", fill: "#FC4E00" }, frontNum: { fill: "#07111F" }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF", side: { c: "#FC4E00", w: 8 } }, sock: "#FC4E00", belt: "#07111F",
      back: { num: "#07111F", numOut: "#FC4E00", name: "#07111F" },
      cap: { crown: "#07111F", brim: "#07111F", logo: "E", logoColor: "#FC4E00" } },
    away: { base: "#A0A7B8", pin: { c: "#07111F", a: 0.75, step: 14 }, trim: { base: "#A0A7B8", lines: ["#07111F"] },
      wm: { text: "EAGLES", style: "block", fill: "#07111F", size: 76 },
      crest: { text: "E", fill: "#FC4E00" }, frontNum: { fill: "#FC4E00" }, btn: "#C9CFDA",
      pants: { base: "#A0A7B8", side: { c: "#07111F", w: 6 } }, sock: "#07111F", belt: "#07111F",
      back: { num: "#07111F", numOut: "#FC4E00", name: "#07111F" },
      cap: { crown: "#07111F", brim: "#07111F", logo: "E", logoColor: "#FC4E00" } }
  },
  "kbo-nc": {
    home: { base: "#FFFFFF", sidePanel: { c: "#0E2A5C", line: "#C59F7B", top: 0.62 }, trim: { base: "#FFFFFF", lines: ["#C59F7B"] },
      wm: { text: "Dinos", style: "block", fill: "#0E2A5C", outline: "#C59F7B", outline2: "#3E8ED0", sw: 7, shear: 0.20, size: 90 },
      crest: { text: "NC", fill: "#0E2A5C" }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF" }, sock: "#071E3B", belt: "#071E3B",
      back: { num: "#0E2A5C", numOut: "#C59F7B", name: "#0E2A5C" },
      cap: { crown: "#071E3B", brim: "#071E3B", logo: "NC", logoColor: "#C59F7B" } },
    away: { base: "#071E3B", sidePanel: { c: "#0D2B52", line: "#C59F7B", top: 0.62 }, trim: { base: "#071E3B", lines: ["#C59F7B"] },
      wm: { text: "Dinos", style: "block", fill: "#C59F7B", outline: "#3E8ED0", sw: 7, shear: 0.20, size: 90 },
      crest: { text: "NC", fill: "#C59F7B" }, btn: "#17335C",
      pants: { base: "#071E3B", side: { c: "#C59F7B", w: 5 } }, sock: "#071E3B", belt: "#071E3B",
      back: { num: "#C59F7B", numOut: "#FFFFFF", name: "#C59F7B" },
      cap: { crown: "#071E3B", brim: "#071E3B", logo: "NC", logoColor: "#C59F7B" } }
  },
  "kbo-kiwoom": {
    home: { base: "#FFFFFF", trim: { base: "#FFFFFF", lines: ["#570514", "#C54285"] }, btn: "#F2F5F8", btn1: "#570514",
      wm: { text: "KIWOOM", style: "block", fill: "#570514", outline: "#C54285", sw: 8, shear: 0.24, size: 74 },
      crest: { text: "K", fill: "#570514", outline: "#C54285" },
      pants: { base: "#FFFFFF" }, sock: "#570514", belt: "#570514",
      back: { num: "#570514", numOut: "#C54285", name: "#570514" },
      cap: { crown: "#570514", brim: "#570514", logo: "K", logoColor: "#FFFFFF" } },
    away: { base: "#570514", trim: { base: "#570514", lines: ["#FFFFFF", "#C54285"] }, btn: "#6B1626",
      wm: { text: "KIWOOM", style: "block", fill: "#FFFFFF", outline: "#C54285", sw: 8, shear: 0.24, size: 74 },
      crest: { text: "K", fill: "#FFFFFF", outline: "#C54285" },
      pants: { base: "#FFFFFF" }, sock: "#570514", belt: "#570514",
      back: { num: "#FFFFFF", numOut: "#C54285", name: "#FFFFFF" },
      cap: { crown: "#570514", brim: "#570514", logo: "K", logoColor: "#FFFFFF" } }
  },
  "kor": {
    home: { base: "#FFFFFF", shoulderPanel: { c: "#022558", pipe: "#C72433", low: 0.68, high: 0.94, grid: true },
      sidePanel: { c: "#022558", line: "#C72433", top: 0.62 },
      sleeve: { base: "#FFFFFF", shoulder: "#022558", shoulderPipe: "#C72433", grid: true },
      trim: { base: "#FFFFFF", lines: ["#C72433"] },
      wm: { text: "Korea", style: "script", fill: "#022558", outline: "#C72433", sw: 8, shear: 0.22, size: 98, swoosh: ["#022558", "#C72433"] },
      crest: { kind: "flag" }, btn: "#F2F5F8",
      pants: { base: "#FFFFFF", side: { c: "#022558", w: 8 } }, sock: "#022558", belt: "#022558",
      back: { num: "#022558", numOut: "#C72433", name: "#022558" },
      cap: { crown: "#022558", brim: "#C72433", logo: "K", logoColor: "#FFFFFF" } },
    away: { base: "#022558", sidePanel: { c: "#FFFFFF", line: null, top: 0.62 },
      sleeve: { base: "#FFFFFF", cuffLines: ["#022558", "#022558"] },
      trim: { base: "#022558", lines: ["#FFFFFF"] },
      wm: { text: "Korea", style: "script", fill: "#FFFFFF", outline: null, sw: 0, shear: 0.22, size: 98, swoosh: ["#FFFFFF", "#C72433"] },
      crest: { kind: "flag" }, btn: "#1A3A6B",
      pants: { base: "#FFFFFF", side: { c: "#022558", w: 8 } }, sock: "#FFFFFF", belt: "#022558",
      back: { num: "#FFFFFF", numOut: "#022558", name: "#FFFFFF" },
      cap: { crown: "#022558", brim: "#C72433", logo: "K", logoColor: "#FFFFFF" } }
  }
};

let KIT_TEX = {}, KIT_MATS = {}, FACE_TEX = {}, LEATHER_TEX = null, SOLE_TEX = null;

function kitRGBA(hex, a) { const v = hexColorOf(hex); return "rgba(" + v[0] + "," + v[1] + "," + v[2] + "," + a + ")"; }
function kitLum(hex) { const v = hexColorOf(hex); return (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255; }
// sRGB 텍스처(캔버스)와 색이 맞도록 평면 머티리얼 색을 선형으로 변환(three r128: color 는 선형 취급 · outputEncoding=sRGB)
function kitColor(hex) { return new T3.Color(hex).convertSRGBToLinear(); }
// 반대 방향: 기존 평면 피부 머티리얼(선형 취급 → 화면에서 밝게)과 얼굴 텍스처 색을 맞춘다
function kitSrgbHex(hex) {
  const v = hexColorOf(hex);
  return hexToCss(v.map(function (c) { const x = c / 255; return 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055); }));
}
function kitFont(weight, size, italic) { return (italic ? "italic " : "") + weight + " " + size + "px " + FONT_STACK; }
function uniformSpecOf(team) {
  if (!team || !team.key) return null;
  const k = KIT_UNIFORMS[team.key] || KIT_UNIFORMS[String(team.key).toLowerCase()];
  if (!k) return null;
  return k[team.uni === "away" ? "away" : "home"] || k.home;
}
function uniformKeyOf(team) {
  if (!team || !team.key) return null;
  const lk = String(team.key).toLowerCase();
  if (!KIT_UNIFORMS[lk]) return null;
  return lk + "|" + (team.uni === "away" ? "away" : "home");
}
function teamDressKey(team) { return uniformKeyOf(team) || String((team && team.key) || ""); }
// 키트 팀 오브젝트(검증·미리보기·향후 3D 국가대표용) — 실제 로스터는 호출자가 붙인다
function uniformKitTeam(key, uni) {
  const lk = String(key).toLowerCase();
  const k = KIT_UNIFORMS[lk]; if (!k) return null;
  const side = uni === "away" ? "away" : "home";
  const s = k[side], short = lk === "kor" ? "KOREA" : lk.replace("kbo-", "").toUpperCase();
  return { key: lk, name: short, kor: lk === "kor" ? "한국" : short, uni: side,
    main: s.base, dark: s.base, light: s.wm.fill, pants: s.pants.base, cap: s.cap.crown, trim: s.wm.fill, sb: s.wm.fill, lineup: [], pitchers: [] };
}
function kitFlipX(t) { t.wrapS = T3.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t; }   // 월드 미러(scale.x=-1) 보정
function kitToTex(canvas, repeat) {
  const t = new T3.CanvasTexture(canvas);
  t.encoding = T3.sRGBEncoding;
  t.anisotropy = Math.min(8, maxAniso);
  t.needsUpdate = true;
  if (repeat) { t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// ── text / emblem helpers (canvas 2D) ──
function kitText(g, text, cx, cy, maxW, size, o) {
  o = o || {};
  g.save();
  g.font = kitFont(o.weight || 900, size, o.italic);
  g.textAlign = "center"; g.textBaseline = "middle";
  const m = Math.max(1, g.measureText(text).width);
  const sx = Math.min(1, maxW / m), sy = o.fit === "both" ? sx : 1;
  g.translate(cx, cy);
  if (o.shear) g.transform(1, 0, -o.shear, 1, 0, 0);
  g.scale(sx, sy);
  g.lineJoin = "round"; g.lineCap = "round";
  const sw = o.sw == null ? 8 : o.sw;
  if (sw > 0) {
    if (o.outline2) { g.strokeStyle = o.outline2; g.lineWidth = sw * 2.1; g.strokeText(text, 0, 0); }
    if (o.outline) { g.strokeStyle = o.outline; g.lineWidth = sw; g.strokeText(text, 0, 0); }
  }
  g.fillStyle = o.fill || "#ffffff"; g.fillText(text, 0, 0);
  g.restore();
  return m * sx;
}
function kitArcText(g, text, cx, cyTop, size, maxW, o) {
  o = o || {};
  g.save();
  let fs = size;
  function total(f) {
    g.font = kitFont(o.weight || 900, f, o.italic);
    let t = 0; for (let i = 0; i < text.length; i++) t += g.measureText(text[i]).width + f * 0.07;
    return t;
  }
  let tot = total(fs);
  if (tot > maxW) { fs *= maxW / tot; tot = total(fs); }
  g.font = kitFont(o.weight || 900, fs, o.italic);
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineCap = "round";
  const R = fs * 3.1, cyC = cyTop + R;
  let s = -tot / 2;
  const sw = o.sw == null ? 8 : o.sw;
  for (let i = 0; i < text.length; i++) {
    const w = g.measureText(text[i]).width + fs * 0.07;
    const mid = s + w / 2; s += w;
    const a = mid / R;
    g.save();
    g.translate(cx + Math.sin(a) * R, cyC - Math.cos(a) * R);
    g.rotate(a);
    if (sw > 0) {
      if (o.outline2) { g.strokeStyle = o.outline2; g.lineWidth = sw * 2.1; g.strokeText(text[i], 0, 0); }
      if (o.outline) { g.strokeStyle = o.outline; g.lineWidth = sw; g.strokeText(text[i], 0, 0); }
    }
    g.fillStyle = o.fill || "#ffffff"; g.fillText(text[i], 0, 0);
    g.restore();
  }
  g.restore();
}
function kitStar(g, cx, cy, r, fill, outline) {
  g.save(); g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 4, rr = (i % 2 === 0) ? r : r * 0.36;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  if (outline) { g.strokeStyle = outline; g.lineWidth = Math.max(1.5, r * 0.24); g.lineJoin = "round"; g.stroke(); }
  g.fillStyle = fill; g.fill(); g.restore();
}
function kitSwoosh(g, cx, cy, w, c1, c2) {
  const gr = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.save(); g.strokeStyle = gr; g.lineCap = "round";
  g.lineWidth = Math.max(3, w * 0.055); g.beginPath();
  g.moveTo(cx - w * 0.48, cy + w * 0.015);
  g.quadraticCurveTo(cx, cy + w * 0.13, cx + w * 0.48, cy - w * 0.03);
  g.stroke();
  g.lineWidth = Math.max(2, w * 0.028); g.beginPath();
  g.moveTo(cx - w * 0.33, cy + w * 0.075);
  g.quadraticCurveTo(cx + w * 0.03, cy + w * 0.155, cx + w * 0.41, cy + w * 0.03);
  g.stroke();
  g.restore();
}
function kitFlag(g, cx, cy, w, h) {
  g.save();
  g.fillStyle = "#f7f7f7"; g.fillRect(cx - w / 2, cy - h / 2, w, h);
  g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1.2; g.strokeRect(cx - w / 2, cy - h / 2, w, h);
  const r = h * 0.25;
  g.fillStyle = "#CD2E3A"; g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.fill();
  g.fillStyle = "#0047A0"; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI); g.fill();
  g.fillStyle = "#CD2E3A"; g.beginPath(); g.arc(cx - r / 2, cy, r / 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#0047A0"; g.beginPath(); g.arc(cx + r / 2, cy, r / 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#111111";
  function bar(bx, by, ang, gap) {
    g.save(); g.translate(bx, by); g.rotate(ang);
    for (let k = -1; k <= 1; k++) {
      if (gap && k === 0) { g.fillRect(-r * 0.95, k * 2.3 - 0.8, r * 0.78, 1.6); g.fillRect(r * 0.17, k * 2.3 - 0.8, r * 0.78, 1.6); }
      else g.fillRect(-r * 0.95, k * 2.3 - 0.8, r * 1.9, 1.6);
    }
    g.restore();
  }
  bar(cx - w * 0.31, cy - h * 0.27, -0.55, 0); bar(cx + w * 0.31, cy - h * 0.27, 0.55, 1);
  bar(cx - w * 0.31, cy + h * 0.27, 0.55, 1); bar(cx + w * 0.31, cy + h * 0.27, -0.55, 0);
  g.restore();
}

// ── ① 몸판 텍스처 (512×256) — u: 0 앞중심 → 0.25 오른옆 → 0.5 등중심 → 0.75 왼옆 / v: 0 밑단 → 1 목 ──
function paintKitBody(spec, seed) {
  const W = 512, H = 256, c = mkCanvas(W, H), g = c.getContext("2d");
  g.fillStyle = spec.base; g.fillRect(0, 0, W, H);
  const lum = kitLum(spec.base);
  const ink = lum > 0.55 ? "#000000" : "#FFFFFF";
  // 니트 세로 골 + 원단 노이즈 (저비용 절차 패턴)
  const rnd = mulberry32(seed || 9301);
  g.globalAlpha = 0.04;
  for (let x = 0; x < W; x += 4) { g.fillStyle = (x % 8 === 0) ? ink : spec.base; g.fillRect(x, 0, 1.5, H); }
  g.globalAlpha = 0.035;
  for (let i = 0; i < 700; i++) { g.fillStyle = rnd() < 0.5 ? "#000000" : "#FFFFFF"; g.fillRect(rnd() * W, rnd() * H, 2.2, 1.2); }
  g.globalAlpha = 1;
  // 핀스트라이프 (LG 홈 · 한화 원정)
  if (spec.pin) {
    g.fillStyle = kitRGBA(spec.pin.c, spec.pin.a == null ? 0.85 : spec.pin.a);
    for (let x = 0; x < W; x += spec.pin.step) g.fillRect(x, 0, 1.7, H);
  }
  // KIA V 컬러 블록 (앞·뒤 옆구리→밑단, 아래로 갈수록 진하게)
  if (spec.vblock) {
    const vb = spec.vblock;
    g.save(); g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 2) {
      const u = x / W;
      const t = Math.min(1, Math.min(u, 1 - u, Math.abs(u - 0.5)) / 0.25);
      const vlim = vb.mid + (vb.top - vb.mid) * t;
      g.lineTo(x, (1 - vlim) * H);
    }
    g.lineTo(W, H); g.closePath(); g.fillStyle = vb.c; g.fill();
    g.clip();
    const gr = g.createLinearGradient(0, H, 0, (1 - vb.top) * H);
    gr.addColorStop(0, kitRGBA(vb.d, 0.95)); gr.addColorStop(0.55, kitRGBA(vb.d, 0.45)); gr.addColorStop(1, kitRGBA(vb.d, 0));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.restore();
  }
  // 두산 아디다스 삼선 (옆구리 세로 3줄)
  if (spec.side3) {
    const s3 = spec.side3, y0 = (1 - (s3.top || 0.62)) * H;
    for (const cx of [0.25 * W, 0.75 * W]) {
      for (let k = -1; k <= 1; k++) { g.fillStyle = s3.c; g.fillRect(cx + k * 9 - 2.5, y0, 5, H - y0); }
    }
  }
  // NC·국대 옆구리 패널 + 파이핑
  if (spec.sidePanel) {
    const sp = spec.sidePanel, y1 = (1 - (sp.top || 0.62)) * H;
    for (const cx of [0.25 * W, 0.75 * W]) {
      g.fillStyle = sp.c; g.fillRect(cx - 15, y1, 30, H - y1);
      if (sp.line) { g.fillStyle = sp.line; g.fillRect(cx - 16, y1, 3, H - y1); g.fillRect(cx + 13, y1, 3, H - y1); }
    }
  }
  // 국대 홈 어깨 패널(네이비 삼각형) + 빨간 파이핑 + 세살문 격자 — 앞·뒤 대칭
  if (spec.shoulderPanel) {
    const sh = spec.shoulderPanel;
    for (let q = 0; q < 4; q++) {
      const u0 = q * 0.25, u1 = u0 + 0.25;
      g.save();
      g.beginPath();
      g.moveTo(u0 * W, (1 - sh.high) * H);
      for (let x = u0 * W; x <= u1 * W; x += 2) {
        const du = (x / W - u0) / 0.25;   // 0 = 앞/뒤 중심(목) → 1 = 옆구리
        g.lineTo(x, (1 - (sh.high - (sh.high - sh.low) * du)) * H);
      }
      g.lineTo(u1 * W, 0); g.lineTo(u0 * W, 0); g.closePath();
      g.clip();
      g.fillStyle = sh.c; g.fillRect(u0 * W, 0, (u1 - u0) * W, H);
      if (sh.grid) {
        g.strokeStyle = "rgba(255,255,255,0.16)"; g.lineWidth = 1.2;
        for (let x = u0 * W; x <= u1 * W; x += 9) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
        for (let y = 0; y < H; y += 9) { g.beginPath(); g.moveTo(u0 * W, y); g.lineTo(u1 * W, y); g.stroke(); }
      }
      g.restore();
      if (sh.pipe) {
        g.save(); g.strokeStyle = sh.pipe; g.lineWidth = 4.4; g.lineCap = "round"; g.beginPath();
        for (let x = u0 * W; x <= u1 * W; x += 2) {
          const du = (x / W - u0) / 0.25;
          const yy = (1 - (sh.high - (sh.high - sh.low) * du)) * H;
          if (x === u0 * W) g.moveTo(x, yy); else g.lineTo(x, yy);
        }
        g.stroke(); g.restore();
      }
    }
  }
  // KIA 등 뒤 V 라인 (목→어깨)
  if (spec.backV) {
    const bv = spec.backV, cx = 0.5 * W, yTop = (1 - 0.94) * H, yLow = (1 - 0.72) * H, dx = 0.17 * W;
    g.save(); g.lineCap = "round"; g.lineJoin = "round";
    if (bv.c2) { g.strokeStyle = bv.c2; g.lineWidth = 10; g.beginPath(); g.moveTo(cx - dx, yLow); g.lineTo(cx, yTop); g.lineTo(cx + dx, yLow); g.stroke(); }
    g.strokeStyle = bv.c; g.lineWidth = bv.c2 ? 4.5 : 7; g.beginPath(); g.moveTo(cx - dx, yLow); g.lineTo(cx, yTop); g.lineTo(cx + dx, yLow); g.stroke();
    g.restore();
  }
  // 은은한 입체 음영 — 옆구리(겨드랑이)·밑단
  for (const cx of [0.25 * W, 0.75 * W]) {
    const gr = g.createLinearGradient(cx - 34, 0, cx + 34, 0);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(0,0,0,0.13)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(cx - 34, 0, 68, H);
  }
  const gb = g.createLinearGradient(0, H, 0, H * 0.72);
  gb.addColorStop(0, "rgba(0,0,0,0.16)"); gb.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gb; g.fillRect(0, 0, W, H);
  return c;
}

// ── ② 앞판 텍스처 (384×432) — 투명 배경 위 플라켓·단추·워드마크·크레스트·전면 번호 ──
function paintKitFront(spec, num) {
  const W = 384, H = 432, c = mkCanvas(W, H), g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  const lum = kitLum(spec.base);
  const ink = lum > 0.55 ? "#000000" : "#FFFFFF";
  // 플라켓(단추 여밈) — 은은한 명암 + 스티치
  g.fillStyle = kitRGBA(ink, 0.06); g.fillRect(W / 2 - 13, 0, 26, H);
  g.fillStyle = kitRGBA(ink, 0.24); g.fillRect(W / 2 - 14, 0, 2, H); g.fillRect(W / 2 + 12, 0, 2, H);
  g.strokeStyle = kitRGBA(ink, 0.20); g.lineWidth = 1.3; g.setLineDash([5, 4]);
  g.beginPath(); g.moveTo(W / 2 - 21, 0); g.lineTo(W / 2 - 21, H); g.moveTo(W / 2 + 21, 0); g.lineTo(W / 2 + 21, H); g.stroke();
  g.setLineDash([]);
  // 단추 5개 (키움은 첫 단추만 버건디)
  for (let i = 0; i < 5; i++) {
    const by = H * (0.09 + i * 0.195);
    g.beginPath(); g.arc(W / 2, by + 1.4, 6.6, 0, Math.PI * 2); g.fillStyle = "rgba(0,0,0,0.42)"; g.fill();
    g.beginPath(); g.arc(W / 2, by, 5.6, 0, Math.PI * 2);
    g.fillStyle = (i === 0 && spec.btn1) ? spec.btn1 : (spec.btn || "#eef3f8"); g.fill();
    g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1.1; g.stroke();
    g.beginPath(); g.arc(W / 2 - 1.7, by - 1.9, 1.5, 0, Math.PI * 2); g.fillStyle = "rgba(255,255,255,0.55)"; g.fill();
  }
  // 워드마크
  const wm = spec.wm;
  const cx = W * 0.455, cy = H * 0.345, maxW = W * 0.76;
  const to = { weight: 900, fill: wm.fill, outline: wm.outline, outline2: wm.outline2, sw: wm.sw == null ? 8 : wm.sw };
  if (wm.style === "arch") {
    kitArcText(g, wm.text, cx, cy, wm.size, maxW, to);
  } else {
    kitText(g, wm.text, cx, cy, maxW, wm.size, Object.assign({ shear: wm.shear || 0 }, to));
  }
  if (wm.swoosh) kitSwoosh(g, cx, cy + wm.size * 0.50, maxW * 0.88, wm.swoosh[0], wm.swoosh[1]);
  if (wm.star) kitStar(g, cx + maxW * wm.star.dx, cy + (wm.star.dy >= 0 ? wm.size * wm.star.dy : wm.size * wm.star.dy), wm.star.r || 15, wm.star.fill, wm.star.outline);
  // 왼쪽 가슴 크레스트 (월드 미러 보정 전 캔버스 x≈0.845)
  if (spec.crest) {
    if (spec.crest.kind === "flag") kitFlag(g, W * 0.845, H * 0.225, 54, 36);
    else {
      const csw = kitLum(spec.crest.fill) > 0.5 ? "rgba(0,0,0,0.45)" : null;
      kitText(g, spec.crest.text, W * 0.845, H * 0.225, W * 0.24, 30, { weight: 900, fill: spec.crest.fill, outline: spec.crest.outline || csw, sw: 5 });
    }
  }
  // 전면 등번호 (KIA·한화) — 가슴 좌하단
  if (spec.frontNum && num != null) {
    kitText(g, String(num), W * 0.845, H * 0.695, W * 0.25, 108, { weight: 900, fill: spec.frontNum.fill, outline: spec.frontNum.outline, sw: 8 });
  }
  return c;
}

// ── ③ 뒷판 텍스처 (256×320) — 외곽선 선명한 등번호 + 이름표 + 소매 패치 느낌 ──
function paintKitBack(spec, name, num) {
  const W = 256, H = 320, c = mkCanvas(W, H), g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  const bk = spec.back;
  if (name) {
    const nsw = bk.nameOut ? 6 : (kitLum(bk.name) > 0.5 ? 5 : 0);
    kitText(g, String(name), W / 2, 34, W - 24, 46, { weight: 800, fill: bk.name, outline: bk.nameOut || (nsw ? "rgba(0,0,0,0.45)" : null), sw: nsw || 5 });
  }
  const s = String(num == null ? "" : num);
  g.save();
  g.font = kitFont(900, 192);
  g.textAlign = "center"; g.textBaseline = "middle";
  const m = Math.max(1, g.measureText(s).width);
  const sx = Math.min(1, (W - 26) / m);
  g.translate(W / 2, 178); g.scale(sx, 1);
  g.lineJoin = "round"; g.lineCap = "round";
  const gr = g.createLinearGradient(0, -92, 0, 96);
  gr.addColorStop(0, hexShade(bk.num, 0.16)); gr.addColorStop(0.5, bk.num); gr.addColorStop(1, hexShade(bk.num, -0.18));
  g.shadowColor = "rgba(0,0,0,0.35)"; g.shadowBlur = 5; g.shadowOffsetY = 3;
  if (bk.numOut) { g.strokeStyle = bk.numOut; g.lineWidth = 14; g.strokeText(s, 0, 0); }
  else { g.strokeStyle = kitLum(bk.num) > 0.5 ? "rgba(0,0,0,0.42)" : "rgba(255,255,255,0.30)"; g.lineWidth = 9; g.strokeText(s, 0, 0); }
  g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.fillStyle = gr; g.fillText(s, 0, 0);
  g.restore();
  // 소매 패치 느낌 — 어깨쪽 작은 팀 엠블럼 배지
  const lg = spec.cap.logo || "";
  g.save();
  g.beginPath(); g.arc(W * 0.86, 26, 15, 0, Math.PI * 2); g.fillStyle = spec.cap.crown; g.fill();
  g.strokeStyle = spec.cap.logoColor; g.lineWidth = 2; g.stroke();
  kitText(g, lg, W * 0.86, 27, 24, lg.length >= 3 ? 12 : 17, { weight: 900, fill: spec.cap.logoColor, sw: 0 });
  g.restore();
  return c;
}

// ── ④ 바지 텍스처 (256×256) — 핀스트라이프 · 옆줄 · 삼선 ──
function paintKitPants(spec) {
  const W = 256, H = 256, c = mkCanvas(W, H), g = c.getContext("2d");
  const p = spec.pants;
  g.fillStyle = p.base; g.fillRect(0, 0, W, H);
  const ink = kitLum(p.base) > 0.55 ? "#000000" : "#FFFFFF";
  const rnd = mulberry32(9402);
  g.globalAlpha = 0.035;
  for (let x = 0; x < W; x += 4) { g.fillStyle = (x % 8 === 0) ? ink : p.base; g.fillRect(x, 0, 1.5, H); }
  for (let i = 0; i < 420; i++) { g.fillStyle = rnd() < 0.5 ? "#000000" : "#FFFFFF"; g.fillRect(rnd() * W, rnd() * H, 2, 1.2); }
  g.globalAlpha = 1;
  if (p.pin) {
    g.fillStyle = kitRGBA(p.pin.c, p.pin.a == null ? 0.75 : p.pin.a);
    for (let x = 0; x < W; x += p.pin.step) g.fillRect(x, 0, 1.6, H);
  }
  if (p.side) {
    g.fillStyle = p.side.c;
    for (const cx of [0.25 * W, 0.75 * W]) g.fillRect(cx - (p.side.w || 6) / 2, 0, p.side.w || 6, H);
  }
  if (p.side3) {
    for (const cx of [0.25 * W, 0.75 * W]) for (let k = -1; k <= 1; k++) { g.fillStyle = p.side3.c; g.fillRect(cx + k * 9 - 2.5, 0, 5, H); }
  }
  return c;
}

// ── ⑤ 트리밍(목·소매 끝·허리 파이핑) 64×32 — 깃털처럼 가는 줄무늬 ──
function paintKitTrim(spec) {
  const W = 64, H = 32, c = mkCanvas(W, H), g = c.getContext("2d");
  g.fillStyle = spec.trim.base; g.fillRect(0, 0, W, H);
  const ls = spec.trim.lines || [];
  if (ls.length === 1) { g.fillStyle = ls[0]; g.fillRect(0, 10, W, 12); }
  else if (ls.length >= 2) { g.fillStyle = ls[0]; g.fillRect(0, 5, W, 8); g.fillStyle = ls[1]; g.fillRect(0, 19, W, 8); }
  return c;
}

// ── ⑥ 소매 텍스처 (128×128) — LG 어깨줄 2개 · 롯데 왼소매 사선 · 국대 어깨패널 ──
//    캔버스 위 = 소매 끝(팔꿈치 쪽) · 아래 = 어깨 쪽
function paintKitSleeve(spec, sideKind) {
  const s = spec.sleeve; if (!s) return null;
  const W = 128, H = 128, c = mkCanvas(W, H), g = c.getContext("2d");
  g.fillStyle = s.base || spec.base; g.fillRect(0, 0, W, H);
  if (s.lines) {
    g.fillStyle = s.lines[0];
    g.fillRect(W * 0.24, 0, 10, H);
    if (s.lines[1]) { g.fillStyle = s.lines[1]; g.fillRect(W * 0.40, 0, 10, H); }
  }
  if (s.diagL && sideKind === "L") {
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.62);
    g.fillStyle = s.diagL;
    for (let k = -2; k <= 2; k++) g.fillRect(k * 27 - 6, -H, 12, H * 2);
    g.restore();
  }
  if (s.shoulder) {
    const y0 = H * 0.60;
    g.fillStyle = s.shoulder; g.fillRect(0, y0, W, H - y0);
    if (s.grid) {
      g.strokeStyle = "rgba(255,255,255,0.16)"; g.lineWidth = 1.2;
      for (let x = 0; x <= W; x += 10) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, H); g.stroke(); }
      for (let y = y0; y <= H; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    }
    if (s.shoulderPipe) { g.fillStyle = s.shoulderPipe; g.fillRect(0, y0 - 3, W, 5); }
  }
  if (s.cuffLines) {
    s.cuffLines.forEach(function (col, i) { g.fillStyle = col; g.fillRect(0, 7 + i * 14, W, 7); });
  }
  return c;
}

// ── ⑦ 모자 엠블럼 (128×128 · 투명) ──
function paintKitCapLogo(spec) {
  const S = 128, c = mkCanvas(S, S), g = c.getContext("2d");
  g.clearRect(0, 0, S, S);
  const lg = spec.cap.logo || "";
  const outline = kitLum(spec.cap.logoColor) > 0.55 ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.75)";
  const size = lg.length >= 3 ? 46 : (lg.length === 2 ? 66 : 84);
  kitText(g, lg, S / 2, S / 2 + 1, S - 16, size, { weight: 900, fill: spec.cap.logoColor, outline: outline, sw: 5 });
  if (spec.cap.logoStar) {
    const st = spec.cap.logoStar;
    kitStar(g, S / 2 + S * st.dx, S / 2 + S * st.dy, S * st.r, st.fill, "#FFFFFF");
  }
  return c;
}

// ── ⑨ 얼굴 텍스처 (512×256 · 피부톤 5종) — 피부 그라데이션 + 눈(흰자·홍채·동공·하이라이트·눈꺼풀) + 입술 ──
function paintFaceTexture(skinRaw) {
  const skinHex = kitSrgbHex(skinRaw);   // 기존 평면 피부(목·팔)와 같은 밝기로 맞춘 피부톤
  const W = 512, H = 256, c = mkCanvas(W, H), g = c.getContext("2d");
  const yOfY = function (y) { return (1 - ((y + 0.112) / 0.226)) * H; };
  // 세로 피부 그라데이션: 이마 밝게 → 눈·볼 → 턱 아래 어둡게
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0.00, hexShade(skinHex, 0.07));
  gr.addColorStop(0.30, hexShade(skinHex, 0.03));
  gr.addColorStop(0.55, skinHex);
  gr.addColorStop(0.80, hexShade(skinHex, -0.05));
  gr.addColorStop(1.00, hexShade(skinHex, -0.13));
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // 볼·관자 은은한 혈색
  for (const cx of [0.055 * W, (1 - 0.055) * W]) {
    const cg = g.createRadialGradient(cx, yOfY(-0.012), 2, cx, yOfY(-0.012), 30);
    cg.addColorStop(0, "rgba(214,116,96,0.20)"); cg.addColorStop(1, "rgba(214,116,96,0)");
    g.fillStyle = cg; g.fillRect(cx - 32, yOfY(-0.012) - 32, 64, 64);
  }
  // 옆머리·귀 주변 어두운 기
  const sideG = g.createLinearGradient(0, 0, 44, 0);
  sideG.addColorStop(0, "rgba(40,20,10,0.18)"); sideG.addColorStop(1, "rgba(40,20,10,0)");
  g.fillStyle = sideG; g.fillRect(0, 0, 44, H);
  g.save(); g.translate(W, 0); g.scale(-1, 1); g.fillStyle = sideG; g.fillRect(0, 0, 44, H); g.restore();

  function drawEye(cx, cy, dir) {
    g.save();
    // 눈두덩 은은한 그림자
    let eg = g.createRadialGradient(cx, cy - 1, 2, cx, cy, 23);
    eg.addColorStop(0, "rgba(60,30,20,0.15)"); eg.addColorStop(1, "rgba(60,30,20,0)");
    g.fillStyle = eg; g.fillRect(cx - 25, cy - 21, 50, 42);
    // 흰자(아몬드형) — dir=+1 이면 내안각이 −x(코 쪽)
    g.beginPath();
    g.moveTo(cx - dir * 12.5, cy + 1.0);
    g.quadraticCurveTo(cx - dir * 4, cy - 7.6, cx + dir * 10.8, cy - 0.9);
    g.quadraticCurveTo(cx + dir * 3.2, cy + 6.3, cx - dir * 12.5, cy + 1.0);
    g.closePath(); g.fillStyle = "#f3ece3"; g.fill();
    g.save(); g.clip();
    const ix = cx - dir * 0.5, iy = cy - 0.2;
    const ig = g.createRadialGradient(ix - 1.2, iy - 1.2, 0.5, ix, iy, 5.6);
    ig.addColorStop(0, "#84522a"); ig.addColorStop(0.55, "#3a2412"); ig.addColorStop(1, "#1a0f08");
    g.fillStyle = ig; g.beginPath(); g.arc(ix, iy, 5.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#0b0705"; g.beginPath(); g.arc(ix, iy, 2.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,0.92)"; g.beginPath(); g.arc(ix - 1.8, iy - 2.0, 1.25, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(30,16,10,0.30)"; g.fillRect(cx - 16, cy - 9, 32, 3.2);   // 윗눈꺼풀 그림자
    g.restore();
    // 윗눈꺼풀 라인
    g.strokeStyle = "rgba(38,22,14,0.90)"; g.lineCap = "round"; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(cx - dir * 12.5, cy + 1.0); g.quadraticCurveTo(cx - dir * 4, cy - 7.8, cx + dir * 11, cy - 1.0); g.stroke();
    // 아랫눈꺼풀
    g.strokeStyle = "rgba(70,40,26,0.36)"; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(cx - dir * 11.4, cy + 1.6); g.quadraticCurveTo(cx + dir * 2, cy + 6.2, cx + dir * 9.6, cy + 0.2); g.stroke();
    g.restore();
  }
  const eyeY = yOfY(0.0165);
  const eyeU = 0.0562 * W;   // x=0.030 · r(y)≈0.0865 → phi=asin(0.030/0.0865)
  drawEye(eyeU, eyeY, 1);
  drawEye(W - eyeU, eyeY, -1);

  function drawMouth(cx) {
    const my = yOfY(-0.056);
    // 윗입술
    g.fillStyle = "rgba(150,74,62,0.52)";
    g.beginPath(); g.moveTo(cx - 25, my);
    g.quadraticCurveTo(cx - 10, my - 6.8, cx, my - 2.8);
    g.quadraticCurveTo(cx + 10, my - 6.8, cx + 25, my);
    g.quadraticCurveTo(cx, my + 2.2, cx - 25, my); g.closePath(); g.fill();
    // 아랫입술
    g.fillStyle = "rgba(180,100,86,0.50)";
    g.beginPath(); g.moveTo(cx - 20, my + 1.8);
    g.quadraticCurveTo(cx, my + 12.2, cx + 20, my + 1.8);
    g.quadraticCurveTo(cx, my + 3.4, cx - 20, my + 1.8); g.closePath(); g.fill();
    // 입 오므린 선
    g.strokeStyle = "rgba(52,24,18,0.86)"; g.lineWidth = 2.1; g.lineCap = "round";
    g.beginPath(); g.moveTo(cx - 25, my + 0.5); g.quadraticCurveTo(cx, my - 3.6, cx + 25, my + 0.5); g.stroke();
    // 입꼬리
    g.fillStyle = "rgba(52,24,18,0.55)";
    g.beginPath(); g.arc(cx - 25, my + 0.7, 1.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + 25, my + 0.7, 1.6, 0, Math.PI * 2); g.fill();
    // 아랫입술 하이라이트
    g.strokeStyle = "rgba(255,225,215,0.34)"; g.lineWidth = 1.7;
    g.beginPath(); g.moveTo(cx - 9, my + 5.8); g.quadraticCurveTo(cx, my + 8.2, cx + 10, my + 5.6); g.stroke();
    // 입 아래 그림자
    const cg = g.createRadialGradient(cx, my + 20, 1, cx, my + 20, 24);
    cg.addColorStop(0, "rgba(30,14,8,0.14)"); cg.addColorStop(1, "rgba(30,14,8,0)");
    g.fillStyle = cg; g.fillRect(cx - 26, my + 6, 52, 32);
  }
  drawMouth(0); drawMouth(W);   // u=0/1 경계(앞 중심)에 걸쳐 그린다
  return c;
}

// ── ⑩ 장비 텍스처: 가죽 글러브 그레인/스티치 · 클리트 바닥창 스터드 ──
function paintLeatherTexture() {
  const S = 128, c = mkCanvas(S, S), g = c.getContext("2d");
  g.fillStyle = "#d9d2c6"; g.fillRect(0, 0, S, S);
  const rnd = mulberry32(9501);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.10)";
    g.fillRect(rnd() * S, rnd() * S, 2.4, 1.4);
  }
  // 가죽 스티치(밝은 실) — 두 줄
  g.strokeStyle = "rgba(255,248,232,0.85)"; g.lineWidth = 2.2; g.setLineDash([6, 5]); g.lineCap = "round";
  g.beginPath(); g.moveTo(4, 26); g.quadraticCurveTo(S / 2, 12, S - 4, 26); g.stroke();
  g.beginPath(); g.moveTo(4, 102); g.quadraticCurveTo(S / 2, 116, S - 4, 102); g.stroke();
  g.setLineDash([]);
  return c;
}
function paintSoleTexture() {
  const S = 128, c = mkCanvas(S, S), g = c.getContext("2d");
  g.fillStyle = "#eef2f6"; g.fillRect(0, 0, S, S);
  g.fillStyle = "#3a4350";
  for (let y = 16; y < S; y += 26) for (let x = 16; x < S; x += 26) { g.beginPath(); g.arc(x, y, 5.4, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = "rgba(0,0,0,0.08)"; g.fillRect(0, 0, S, 10);
  return c;
}

// ── 텍스처 캐시 접근 ──
function kitTexSet(spec, ukey) {
  // 키트당 1회: 몸판·앞판(텍스처 재료는 rig 별 map 교체) · 트리밍 · 바지 · 소매(특수 시) · 모자 엠블럼
  if (!KIT_TEX[ukey]) {
    const seed = 9300 + ukey.length * 17;
    const ts = {
      body: kitToTex(paintKitBody(spec, seed)),
      trim: kitToTex(paintKitTrim(spec)),
      pants: kitToTex(paintKitPants(spec)),
      capLogo: kitFlipX(kitToTex(paintKitCapLogo(spec))),
      sleeve: spec.sleeve ? kitToTex(paintKitSleeve(spec, "R")) : null,
      sleeveL: spec.sleeve ? kitToTex(paintKitSleeve(spec, "L")) : null
    };
    KIT_TEX[ukey] = ts;
  }
  return KIT_TEX[ukey];
}
function getFaceTex(skinHex) {
  const k = String(skinHex);
  if (!FACE_TEX[k]) FACE_TEX[k] = kitToTex(paintFaceTexture(typeof skinHex === "number" ? "#" + ("000000" + skinHex.toString(16)).slice(-6) : skinHex));
  return FACE_TEX[k];
}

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
  // 93차: 모자·헬멧 엠블럼 원형 패치 — 지오메트리는 리그 공용 1개(전면 등번호는 앞판 텍스처에 함께 그린다)
  SHG.capPatch = new T3.CircleGeometry(0.026, 20);
  SHG.poolable = new Set([SHG.limb, SHG.sphere, SHG.sphereLo, SHG.box, SHG.cleat, SHG.cleatToe, SHG.sole, SHG.bat, SHG.torso, SHG.dome, SHG.brim, SHG.beltCyl, SHG.collarCyl, SHG.pipingCyl, SHG.capPatch]);
}

let BAT_TEX = null, BALL_TEX = null, FABRIC_TEX = null;
function initSharedMats() {
  KIT_TEX = {}; KIT_MATS = {}; FACE_TEX = {};   // 93차: 씬 재건 시 유니폼·얼굴 텍스처 캐시 초기화(누수 0)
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
  // 93차: 가죽 글러브 그레인/스티치 · 클리트 바닥창 스터드
  LEATHER_TEX = kitToTex(paintLeatherTexture());
  SOLE_TEX = kitToTex(paintSoleTexture());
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
function getFrontTex(team, num) {
  // 93차: 키트 팀은 kitKey 당 1장(전면 번호가 있는 KIA·한화만 kitKey|등번호) · 레거시 팀은 기존 team.key 그대로
  const ukey = uniformKeyOf(team), spec = uniformSpecOf(team);
  const key = ukey ? (spec.frontNum && num != null ? ukey + "|" + num : ukey) : team.key;
  if (!RIGS.frontTex[key]) {
    const t = kitToTex(spec ? paintKitFront(spec, num) : paintJerseyFront(team));
    // the whole park lives under worldGroup.scale.x = -1 (mirrored), so garment text is flipped back
    t.wrapS = T3.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1;
    RIGS.frontTex[key] = t;
  }
  return RIGS.frontTex[key];
}
function getBackTex(team, name, num) {
  const ukey = uniformKeyOf(team), spec = uniformSpecOf(team);
  const key = (ukey || team.key) + "|" + (name || "") + "|" + num;
  if (!RIGS.backTex[key]) {
    const t = kitToTex(spec ? paintKitBack(spec, name || "", num) : paintBackPlate(name || "", num, "rgba(8,12,18,0.55)"));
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
  const ukey = uniformKeyOf(team), ck = ukey || team.key;
  if (TEAM_MAT_CACHE[ck]) return TEAM_MAT_CACHE[ck];
  const spec = uniformSpecOf(team);
  let s;
  if (spec) {
    // 93차: KBO 10구단 + 국가대표 실제 유니폼 머티리얼 세트(키트당 1회 캐시)
    const T = kitTexSet(spec, ukey), sleeveBase = spec.sleeve ? (spec.sleeve.base || spec.base) : spec.base;
    s = {
      jerseyBody: new T3.MeshStandardMaterial({ map: T.body, roughness: 0.88 }),
      jersey: new T3.MeshStandardMaterial({ color: kitColor(spec.base), map: FABRIC_TEX, roughness: 0.9 }),
      trim: new T3.MeshStandardMaterial({ map: T.trim, roughness: 0.82 }),
      pants: new T3.MeshStandardMaterial({ map: T.pants, roughness: 0.92 }),
      sock: new T3.MeshStandardMaterial({ color: kitColor(spec.sock), roughness: 0.92 }),
      sockBand: new T3.MeshStandardMaterial({ color: kitColor(hexShade(spec.sock, -0.30)), roughness: 0.9 }),
      cap: new T3.MeshStandardMaterial({ color: kitColor(spec.cap.crown), roughness: 0.5, metalness: 0.04 }),
      capBrim: new T3.MeshStandardMaterial({ color: kitColor(spec.cap.brim), roughness: 0.45, metalness: 0.05 }),
      capLogo: new T3.MeshStandardMaterial({ map: T.capLogo, transparent: true, alphaTest: 0.12, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      helmet: new T3.MeshStandardMaterial({ color: kitColor(spec.cap.crown), roughness: 0.24, metalness: 0.12 }),
      belt: new T3.MeshStandardMaterial({ color: kitColor(spec.belt || "#0e131b"), roughness: 0.55 }),
      catchTrim: new T3.MeshStandardMaterial({ color: kitColor(spec.catchTrim || spec.cap.crown), roughness: 0.62 })
    };
    s.sleeveR = T.sleeve ? new T3.MeshStandardMaterial({ map: T.sleeve, roughness: 0.9 })
      : new T3.MeshStandardMaterial({ color: kitColor(sleeveBase), map: FABRIC_TEX, roughness: 0.9 });
    s.sleeveL = T.sleeveL ? new T3.MeshStandardMaterial({ map: T.sleeveL, roughness: 0.9 }) : s.sleeveR;
  } else {
    s = {
      jersey: new T3.MeshStandardMaterial({ color: new T3.Color(team.main), map: FABRIC_TEX, roughness: 0.9 }),
      trim: new T3.MeshStandardMaterial({ color: new T3.Color(team.trim || "#ffffff"), roughness: 0.82 }),
      pants: new T3.MeshStandardMaterial({ color: new T3.Color(team.pants), map: FABRIC_TEX, roughness: 0.92 }),
      sock: new T3.MeshStandardMaterial({ color: new T3.Color(team.main), roughness: 0.92 }),
      cap: new T3.MeshStandardMaterial({ color: new T3.Color(team.cap), roughness: 0.5, metalness: 0.04 }),
      helmet: new T3.MeshStandardMaterial({ color: new T3.Color(team.cap), roughness: 0.24, metalness: 0.12 }),
      catchTrim: new T3.MeshStandardMaterial({ color: new T3.Color(team.trim || "#ffd166"), roughness: 0.62 })
    };
    s.jerseyBody = s.jersey; s.sleeveL = s.jersey; s.sleeveR = s.jersey; s.capBrim = s.cap; s.sockBand = s.sock;
    s.belt = rigMat("belt", function () { return new T3.MeshStandardMaterial({ color: 0x0e131b, roughness: 0.6 }); });
  }
  s.trim.side = T3.DoubleSide;      // 기존 jerseyTrimMat.side = DoubleSide
  s.helmet.side = T3.DoubleSide;    // 기존 helmetMat.side = DoubleSide
  TEAM_MAT_CACHE[ck] = s;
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
  // 93차: 얼굴은 피부톤별 얼굴 텍스처(그라데이션·눈·입술) — 목·팔·귀 등은 기존 단색 피부 머티리얼
  const skinFaceMat = rigMat("skinFace|" + skinHex, function () { return new T3.MeshStandardMaterial({ map: getFaceTex(skinHex), roughness: 0.70 }); });
  const jerseyMat = tm.jersey, jerseyBodyMat = tm.jerseyBody || tm.jersey, jerseyTrimMat = tm.trim, pantsMat = tm.pants, sockMat = tm.sock, sockBandMat = tm.sockBand || tm.sock, capMat = tm.cap, capBrimMat = tm.capBrim || tm.cap, helmetMat = tm.helmet;
  const shoeMat = rigMat("shoe", function () { return new T3.MeshStandardMaterial({ color: 0x171b22, roughness: 0.6 }); });
  const toeMat = rigMat("shoeToe", function () { return new T3.MeshStandardMaterial({ color: 0x2b3342, roughness: 0.5 }); });
  const soleMat = rigMat("sole", function () { return new T3.MeshStandardMaterial({ color: 0xe6ebf0, map: SOLE_TEX, roughness: 0.55 }); });
  const beltMat = tm.belt || rigMat("belt", function () { return new T3.MeshStandardMaterial({ color: 0x0e131b, roughness: 0.6 }); });
  const buckleMat = rigMat("buckle", function () { return new T3.MeshStandardMaterial({ color: 0xb9c4cf, roughness: 0.35, metalness: 0.6 }); });
  const leatherMat = rigMat("leather", function () { return new T3.MeshStandardMaterial({ color: 0x7d4d22, map: LEATHER_TEX, roughness: 0.78 }); });
  const leatherDark = rigMat("leatherDark", function () { return new T3.MeshStandardMaterial({ color: 0x5a3315, map: LEATHER_TEX, roughness: 0.8 }); });
  const hairMat = rigMat("hair", function () { return new T3.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.9 }); });
  // dark compression undershirt sleeves worn under the short jersey sleeves
  const underMat = rigMat("under|" + (team.key === "ump" ? "ump" : "team"), function () { return new T3.MeshStandardMaterial({ color: new T3.Color(team.key === "ump" ? "#0c1220" : "#131c2b"), roughness: 0.64 }); });
  const visorShadeMat = rigMat("visorShade", function () { return new T3.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.10, depthWrite: false }); });

  // 팀 컬러에 따라 바뀌는 파츠(드레싱 스왑용) 추적: role → 메시 목록
  const matRoles = { jersey: [], jerseyBody: [], sleeveL: [], sleeveR: [], trim: [], pants: [], sock: [], sockBand: [], cap: [], capBrim: [], helmet: [], belt: [], catchTrim: [] };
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
  const beltMesh = addMesh(SHG.beltCyl, beltMat, beltGroup, "belt");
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
  const torsoMesh = addMesh(SHG.torso, jerseyBodyMat, torsoGroup, "jerseyBody");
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
    frontMat = new T3.MeshStandardMaterial({ map: getFrontTex(team, opts.num), transparent: true, alphaTest: 0.08, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    frontPatch = addMesh(pg, frontMat, torsoGroup);
    frontPatch.scale.set(1, 1, 0.66); frontPatch.position.set(0, 0.335, 0.0); frontPatch.castShadow = false;
  }
  // back name + number plate — curved shell hugging the back profile so no Korean glyph
  // is ever clipped by the torso mesh at any camera angle (was a flat plane that dipped inside)
  let numPlate = null, frontNum = null;
  if (opts.num != null) {
    const nt = getBackTex(team, opts.name || "", opts.num);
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
  const skull = addMesh(new T3.LatheGeometry(headPts, 22), skinFaceMat, headGroup);
  skull.scale.set(1, 1, 1.04); skull.position.set(0, 0, 0.002);
  const chin = addMesh(SHG.sphereLo, skinMat, headGroup); chin.scale.set(0.034, 0.022, 0.022); chin.position.set(0, -0.092, 0.040);    const noseBridge = addMesh(SHG.sphereLo, skinMat, headGroup); noseBridge.scale.set(0.013, 0.030, 0.014); noseBridge.position.set(0, 0.002, 0.088);
  const nose = addMesh(SHG.sphereLo, skinMat, headGroup); nose.scale.set(0.015, 0.011, 0.012); nose.position.set(0, -0.021, 0.096);
  const earL = addMesh(SHG.sphereLo, skinMat, headGroup); earL.scale.set(0.012, 0.027, 0.018); earL.position.set(-0.088, 0.002, 0.0);
  const earR = addMesh(SHG.sphereLo, skinMat, headGroup); earR.scale.set(0.012, 0.027, 0.018); earR.position.set(0.088, 0.002, 0.0);
  // 93차: 눈(흰자·홍채·동공·하이라이트)·눈꺼풀·입술은 얼굴 텍스처(paintFaceTexture)로 — 3D 는 두 눈썹만 남겨 입체감
  const browL = addMesh(SHG.sphereLo, hairMat, headGroup); browL.scale.set(0.021, 0.0042, 0.009); browL.position.set(-0.030, 0.0325, 0.0835); browL.rotation.z = -0.11;
  const browR = addMesh(SHG.sphereLo, hairMat, headGroup); browR.scale.set(0.021, 0.0042, 0.009); browR.position.set(0.030, 0.0325, 0.0835); browR.rotation.z = 0.11;
  // 77차: 모자(캡) 뒤통수 관통 제거 — hair 구체 뒤쪽(z=-0.116)이 dome 뒤쪽(z=-0.108)을 8mm 뚫고 나왔다.
  //   z 반지름 0.090→0.078 · 중심 z -0.026→-0.024 로 줄여 뒤통수를 dome 안쪽(z=-0.102, dome rim -0.106)에 맞춘다. (옆·아래 머리카락 실루엣·헬멧은 그대로)
  const hair = addMesh(SHG.sphere, hairMat, headGroup); hair.scale.set(0.090, 0.082, 0.078); hair.position.set(0, 0.034, -0.024);
  // 78차: 뒤통수에 묶은 머리(당고/똥머리)처럼 튀어나와 보이던 hairBack 완전 제거 — 메시는 그대로 두고 항상 숨김(헬멧·모자 전원).
  const hairBack = addMesh(SHG.sphereLo, hairMat, headGroup); hairBack.scale.set(0.064, 0.030, 0.034); hairBack.position.set(0, -0.024, -0.068); hairBack.visible = false;
  // soft visor shadow band over the eyes
  const visorShade = addMesh(SHG.sphereLo, visorShadeMat, headGroup); visorShade.scale.set(0.070, 0.015, 0.030); visorShade.position.set(0, 0.029, 0.070);

  // cap (dome + brim)
  const capGroup = new T3.Group(); headGroup.add(capGroup);
  // 93차: 모자 돔을 앞뒤로 4mm·8mm 키워 이마 피부가 돔 앞면을 뚫고 나오던 것(기존 1.2mm 관통) 제거 · 뒤통수 머리카락 여유는 6→7.5mm 로 더 넓어짐
  const dome = addMesh(SHG.dome, capMat, capGroup, "cap"); dome.scale.set(0.094, 0.076, 0.106); dome.position.set(0, 0.050, -0.006);
  const brim = addMesh(SHG.brim, capBrimMat, capGroup, "capBrim"); brim.position.set(0, 0.054, 0.050); brim.rotation.x = 0.10;
  const capLogo = addMesh(SHG.box, jerseyTrimMat, capGroup, "trim"); capLogo.scale.set(0.022, 0.014, 0.004); capLogo.position.set(0, 0.082, 0.086);
  // 93차: 키트 팀 모자 크라운 엠블럼(팀 이니셜 텍스처 원형 패치) — 레거시 팀에서는 기존 사각 박스가 보인다
  const capPatch = addMesh(SHG.capPatch, jerseyTrimMat, capGroup); capPatch.position.set(0, 0.070, 0.0975); capPatch.rotation.x = -0.38; capPatch.visible = false;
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
  // 93차: 타자 헬멧 앞면 팀 엠블럼(모자와 같은 텍스처 재사용)
  const helmetLogo = addMesh(SHG.capPatch, jerseyTrimMat, helmetGroup); helmetLogo.position.set(0, 0.076, 0.1017); helmetLogo.rotation.x = -0.45; helmetLogo.scale.set(0.88, 0.88, 1); helmetLogo.visible = false;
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
  function armSet(side) {
    return {
      sleeve: addMesh(SHG.limb, side === "L" ? tm.sleeveL : tm.sleeveR, null, side === "L" ? "sleeveL" : "sleeveR"), cuff: addMesh(SHG.limb, jerseyTrimMat, null, "trim"),
      under: addMesh(SHG.limb, underMat), fore: addMesh(SHG.limb, skinMat), hand: addMesh(SHG.sphere, skinMat),
      shJoint: addMesh(SHG.sphere, jerseyMat, null, "jersey"), elJoint: addMesh(SHG.sphere, underMat),
      band: addMesh(SHG.limb, jerseyTrimMat, null, "trim"), guard: addMesh(SHG.sphere, guardMat)
    };
  }
  const armR = armSet("R"), armL = armSet("L");
  const gloveHandMat = rigMat("gloveHand", function () { return new T3.MeshStandardMaterial({ color: 0xf1f4f8, roughness: 0.8 }); });
  armR.hand.material = (opts.batGloves) ? gloveHandMat : skinMat;
  armL.hand.material = (opts.batGloves) ? gloveHandMat : skinMat;
  [noseBridge, nose, earL, earR, browL, browR, chin, capLogo, capPatch, helmetLogo, flapPad, piping, collar, visorShade, buckle, trap, shCapL, shCapR, neckGuard, hairBack].forEach(function (m) { m.castShadow = false; });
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
      foot: addMesh(SHG.cleat, shoeMat), toe: addMesh(SHG.cleatToe, toeMat), sole: addMesh(SHG.sole, soleMat),
      hipJoint: addMesh(SHG.sphere, pantsMat, null, "pants"), kneeJoint: addMesh(SHG.sphere, pantsMat, null, "pants"), ankleJoint: addMesh(SHG.sphere, sockBandMat, null, "sockBand"),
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
    neck: neck, headGroup: headGroup, skull: skull, hair: hair, hairBack: hairBack, earL: earL, earR: earR,
    capGroup: capGroup, helmetGroup: helmetGroup, mask: mask, capLogo: capLogo, capPatch: capPatch, helmetLogo: helmetLogo,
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
