/**
 * engine/throw-styles.js — 32차: 상황별 송구 모션 · 송구 물리 · KBO/MLB 리그 성향
 *   · 소유: THROW_LEAGUE · THROW_LEAGUE_IDS · THROW_STYLE_INFO · THROW_STYLE_IDS · THROW_STYLE_TUNE
 *           throwLeagueKey · throwLeague · throwLeagueSpeed · throwStyleInfo · pickThrowStyle
 *   · 참조: app-shell(clamp) · gameplay-sim(S) — 런타임에만. 새 3D 메시·머티리얼 0(순수 파라미터·수치).
 *   · 로드 순서: gameplay-sim.js 다음, fielding-play.js 앞(index.html).
 *
 *   송구 유형 8종 — 리서치(tmp/baseball-throwing-research.md) 3·4장의 TOP 6(+ 숏암 변형)
 *     overhand     오버핸드 / 하이 오버 (외야 크로우홉 장거리·태그업)
 *     threequarter 하이 쓰리쿼터 (기본 내야 정석)
 *     shortarm     숏암 퀵 릴리스 (빠른 내야 — 백스윙 최소·귀 옆)
 *     sidearm      사이드암 / 로우 쓰리쿼터 (2루·유격 병살 피드 · 번트 수비)
 *     running      러닝 스로우 (전진 대시 땅볼 — 달리며 낮은 슬롯)
 *     jump         점프 스로우 (역동작 깊은 유격수·3루수 — 공중 릴리스)
 *     toss         언더핸드 토스 (근거리 2루 피벗 피드 · 1루 베이스 커버)
 *     flip         글러브 플립 (초근거리 — 글러브째 토스)
 *
 *   리그 성향 3종 — KBO/고교는 깔끔한 기본기, MLB는 화려한 특수 송구 (리서치 5·6.3장)
 *     · 바로 한 판/비커리어(S.careerOn=false)는 "kbo" 기본값 = 속도 ×1.00 → 기존 밸런스 100% 유지
 */
"use strict";

// ── 1) 리그별 송구 성향 ─────────────────────────────────────────
//   special : 깊은 역동작(백핸드)에서 점프 스로우를 시도하는 확률
//   bounce  : 장거리(42m+) 송구를 원바운드로 던지는 확률 (고교 ↑ · MLB ↓)
//   speed   : 송구 구속 배율 — releaseThrow 의 spd 와 beginThrow 의 throwEtaTo 에 함께 곱한다(도착 시각·판정 일관)
//   flip    : 초근거리(5.4m 이하) 피드에서 글러브 플립을 고르는 확률
const THROW_LEAGUE = {
  hs:  { key: "hs",  name: "고교", special: 0.08, bounce: 0.52, speed: 0.95, flip: 0.06 },
  kbo: { key: "kbo", name: "KBO",  special: 0.18, bounce: 0.30, speed: 1.00, flip: 0.18 },
  mlb: { key: "mlb", name: "MLB",  special: 0.40, bounce: 0.08, speed: 1.06, flip: 0.34 }
};
const THROW_LEAGUE_IDS = ["hs", "kbo", "mlb"];
function throwLeagueKey() {
  return (typeof S !== "undefined" && S.careerOn && S.career && THROW_LEAGUE[S.career.league]) ? S.career.league : "kbo";
}
function throwLeague(key) { return THROW_LEAGUE[key] || THROW_LEAGUE[throwLeagueKey()] || THROW_LEAGUE.kbo; }
function throwLeagueSpeed() { return throwLeague().speed; }

// ── 2) 송구 유형 8종 ────────────────────────────────────────────
//   slot: 릴리스 슬롯(1=오버핸드 · 0.72=하이 쓰리쿼터 · 0.25~0.30=사이드/로우 · 0=언더·플립)
const THROW_STYLE_INFO = {
  overhand:     { name: "오버핸드",      slot: 1.00, tag: "외야·장거리",     glove: false },
  threequarter: { name: "하이 쓰리쿼터", slot: 0.72, tag: "기본 내야",       glove: false },
  shortarm:     { name: "숏암 퀵",       slot: 0.62, tag: "빠른 내야",       glove: false },
  sidearm:      { name: "사이드암",      slot: 0.25, tag: "횡이동·병살 피드", glove: false },
  running:      { name: "러닝 스로우",   slot: 0.30, tag: "전진 대시 땅볼",  glove: false },
  jump:         { name: "점프 스로우",   slot: 0.85, tag: "역동작 깊은 타구", glove: false },
  toss:         { name: "언더핸드 토스", slot: 0.00, tag: "근거리 피드",     glove: false },
  flip:         { name: "글러브 플립",   slot: 0.00, tag: "초근거리 플립",   glove: true }
};
const THROW_STYLE_IDS = ["overhand", "threequarter", "shortarm", "sidearm", "running", "jump", "toss", "flip"];
function throwStyleInfo(id) { return THROW_STYLE_INFO[id] || THROW_STYLE_INFO.threequarter; }

//   aimAdj    : 도착 목표 높이 보정(m) — 낮은 슬롯·점프는 낮게(무릎~가슴), 토스/플립은 받는 사람 가슴 높이(로우→하이)
//   bounceFrac: 원바운드 지점 비율(총 비행시간 tt 대비) — 0.72 = 72% 지점에서 한 번 바운드 후 목표로
const THROW_STYLE_TUNE = {
  overhand:     { aimAdj: 0.00,  bounceFrac: 0.72 },
  threequarter: { aimAdj: 0.00,  bounceFrac: 0 },
  shortarm:     { aimAdj: -0.05, bounceFrac: 0 },
  sidearm:      { aimAdj: -0.09, bounceFrac: 0 },
  running:      { aimAdj: -0.09, bounceFrac: 0 },
  jump:         { aimAdj: -0.12, bounceFrac: 0.76 },
  toss:         { aimAdj: 0.22,  bounceFrac: 0 },
  flip:         { aimAdj: 0.10,  bounceFrac: 0 }
};

// ── 3) 상황 → 송구 유형 선택기 ───────────────────────────────────
//   ctx = { idx, dist, inf, urgent, pivot, dpFeed, fromGround, chaseDist, reverse, backhand, close, moving, forced, league, rnd, rnd2 }
//   · rnd/rnd2 를 주면 결정론적(검증용). 아니면 Math.random() — 송구 1회당 1~2회만 소비.
//   · 반환: { id, name, slot, tag, glove, league, bounce, bounceFrac, aimAdj }
function pickThrowStyle(ctx) {
  const c = ctx || {};
  const lk = (c.league && THROW_LEAGUE[c.league]) ? c.league : throwLeagueKey();
  const lg = THROW_LEAGUE[lk];
  const dist = Math.max(0, +c.dist || 0);
  const chase = Math.max(0, +c.chaseDist || 0);
  const inf = !!c.inf;
  const r0 = (c.rnd != null) ? clamp(+c.rnd, 0, 0.9999) : Math.random();
  let id = null;
  if (c.forced && THROW_STYLE_INFO[c.forced]) {
    id = c.forced;
  } else if (!inf) {
    id = "overhand";                                   // 외야 = 크로우홉 오버핸드(기본 포즈 그대로)
  } else if (dist <= 10.5 && (c.pivot || c.close || c.cover || c.fromGround)) {
    // 근거리 피드·토스 — 5.4m 이하면 글러브 플립 후보 (리그 확률)
    id = (dist <= 5.4 && r0 < lg.flip) ? "flip" : "toss";
  } else if (dist >= 22 && (c.reverse || c.backhand) && r0 < lg.special) {
    id = "jump";                                       // 역동작 깊은 타구 — 점프 스로우 (리그 확률)
  } else if (c.moving || (c.fromGround && chase >= 1.8)) {
    id = (r0 < 0.42) ? "running" : "shortarm";         // 전진 대시·달리며 던지기
  } else if ((c.pivot || c.dpFeed) && r0 < 0.28 + lg.special * 0.6) {
    id = "sidearm";                                    // 병살 피드 — 사이드암
  } else if (c.urgent || c.quick) {
    id = (r0 < 0.30 + lg.special * 0.5) ? "shortarm" : "threequarter";
  } else if (chase >= 1.2) {
    id = (r0 < 0.50) ? "shortarm" : "sidearm";         // 쫓아가 잡은 땅볼 — 몸이 열린 채 빠르게
  } else if (r0 < lg.special * 0.35) {
    id = "sidearm";
  } else {
    id = "threequarter";
  }
  // 원바운드 송구 — 장거리 외야(42m+) 오버핸드 · 점프 스로우(26m+)만. 총 비행시간 tt 는 그대로(밸런스 불변)
  const tune = THROW_STYLE_TUNE[id] || THROW_STYLE_TUNE.threequarter;
  let bounce = false, bounceFrac = 0;
  if ((id === "overhand" && dist >= 42) || (id === "jump" && dist >= 26)) {
    const r1 = (c.rnd2 != null) ? clamp(+c.rnd2, 0, 0.9999) : Math.random();
    const chance = (id === "jump") ? lg.bounce * 0.4 : lg.bounce;
    if (r1 < chance) { bounce = true; bounceFrac = tune.bounceFrac; }
  }
  const info = THROW_STYLE_INFO[id];
  return {
    id: id, name: info.name, slot: info.slot, tag: info.tag, glove: !!info.glove,
    league: lk, bounce: bounce, bounceFrac: bounceFrac, aimAdj: tune.aimAdj
  };
}
