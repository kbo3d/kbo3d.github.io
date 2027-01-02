/**
 * ui/career-hub.js — 커리어 허브(#career-hub) 4탭(홈·집중 훈련·순위/일정·커뮤니티): 병역·훈련 규칙과 허브 렌더링
 *   · 30차: 홈 대청소(헤더 심플 · 매치업 2줄 · 내 스텟/팀 현황 2열) · 병역 탭 삭제→시즌 결산 병역 선택 ·
 *     야갤/엠팍 게시판+본문/댓글 모달 · 카톡/메시지 이벤트 모달 · 연승/연패 분위기 뱃지(팀 OVR 숫자 숨김)
 *   · 주요 진입점: openCareerHub/closeCareerHub/careerHubSetTab/renderCareerHub/careerSetTraining ·
 *     careerMilSettleHtml/careerMilSettleAct/commModalOpen/commPostLike/msgModalOpen/renderMsgModal · careerMilAct/careerMilSeasonCheck · careerClubPickFromHub
 * · 의존성: ui/career-core.js, engine/career-sim.js, engine/app-shell.js (ui, $).
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// 6차: 커리어 허브(홈·집중 훈련·순위/일정·병역·커뮤니티) + 계약서 사인
//      + KBO 10구단 실제 팀 컬러/유니폼·대표 선수 로스터·스타 스텟
//   · 허브는 타이틀 위에 덮는 DOM 대시보드 (새 3D 메시/텍스처 0)
//   · KBO 스타 스텟은 career && league==="kbo" 경기에서만 "소폭" 반영 → 바로 한 판은 ×1.000 그대로
// ═════════════════════════════════════════════════════════════
const CAREER_MIL = { MAX_AGE: 27, SANGMU_OVR: 64, AG_YEAR: 3, AG_OVR: 70, AG_CYCLE: 4, AG_BASE_YEAR: 2026 };   // 아시안게임: 2026·2030·2034… 4년 주기 고정 개최 해에만 열림
const CAREER_MIL_LABEL = { none: "미필", sangmu: "상무 복무", active: "현역 복무", done: "군필", exempt: "면제" };

// ── 집중 훈련: 시즌 결산 성장에 추가 보너스(특화 핵심 스텟 +2~+3) — 26차: 균형 성장(bal) 제거로 야수·투수 각 4개(2×2) ──
const CAREER_TRAINING = {
  DEF: [
    { key: "hit", name: "타격", sub: "컨택 · 파워", bonus: { con: 2, pow: 2 }, desc: "컨택 +2 · 파워 +2" },
    { key: "spd", name: "주력", sub: "스피드", bonus: { spd: 3 }, desc: "주력 +3" },
    { key: "fld", name: "수비 / 어깨", sub: "수비 · 송구", bonus: { fld: 2, arm: 2 }, desc: "수비 +2 · 어깨 +2" },
    { key: "eye", name: "선구안", sub: "볼넷 · 존 판단", bonus: { eye: 3 }, desc: "선구안 +3" }
  ],
  P: [
    { key: "vel", name: "구속", sub: "직구 · 포심", bonus: { vel: 3 }, desc: "구속 +3" },
    { key: "ctl", name: "제구", sub: "존 컨트롤", bonus: { ctl: 3 }, desc: "제구 +3" },
    { key: "brk", name: "변화구", sub: "슬라이더 · 커브", bonus: { brk: 3 }, desc: "변화구 +3" },
    { key: "sta", name: "체력", sub: "이닝 소화", bonus: { sta: 3 }, desc: "체력 +3" }
  ]
};
function careerTrainingList(pos) { return CAREER_TRAINING[pos === "P" ? "P" : "DEF"]; }
const CAREER_TRAINING_NONE = { key: "none", name: "미선택", sub: "집중 훈련을 골라 주세요", bonus: {}, desc: "보너스 없음" };
function careerTrainingOption(pos, key) {
  if (!key || key === "none") return CAREER_TRAINING_NONE;
  const list = careerTrainingList(pos);
  for (let i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
  return CAREER_TRAINING_NONE;
}
function careerTrainingKey(c) { return careerTrainingOption(c ? c.pos : "SS", c && c.training).key; }
function careerTrainingBonus(pos, key) {
  const o = careerTrainingOption(pos, key); const out = {}; const keys = careerStatKeys(pos);
  if (o.key === "none") return out;
  for (const k in o.bonus) out[k] = o.bonus[k];
  return out;
}

// ── 25차: 집중 훈련 직접 실행(훈련 포인트 1 소모 → 스텟 XP 즉시 지급 · 100 도달 시 스텟 +1 영구 상승) ──
//   특화 훈련: 주 스텟 +60 · 부 스텟 +35 (26차: 균형 성장 제거)
function careerTrainXpGain(pos, key) {
  const o = careerTrainingOption(pos, key), out = {};
  if (!o || o.key === "none") return out;
  const bk = Object.keys(o.bonus || {});
  bk.forEach(function (k, i) { out[k] = (i === 0) ? CAREER_TRAIN_XP_MAIN : CAREER_TRAIN_XP_SUB; });
  return out;
}
let careerTrainLast = null;   // 마지막 직접 훈련 결과(인라인 결과 배너용 — 세션 메모리)
function careerTrainExecute(key) {
  const c = (typeof career !== "undefined" && career) || (typeof S !== "undefined" && S.career) || null;
  if (!c) return { ok: false, reason: "커리어가 없습니다", pts: 0 };
  const opt = careerTrainingOption(c.pos, key);
  if (!opt || opt.key === "none") return { ok: false, reason: "훈련 항목을 골라 주세요", pts: careerTrainPts(c) };
  const pts = careerTrainPts(c);
  if (pts < 1) return { ok: false, reason: "훈련 기회가 없어요 — 다음 핵심 경기를 뛰면 +1 충전돼요", pts: 0 };
  c.trainPts = pts - 1;
  c.training = opt.key;   // 직접 실행한 훈련이 이번 시즌 집중 훈련으로도 선택됨
  const gain = careerTrainXpGain(c.pos, opt.key);
  const ovrBefore = careerOvr(c);
  const items = [];
  for (const k in gain) {
    if (c.stats[k] == null) continue;
    const it = careerXpGrant(c, k, gain[k]);
    if (it) { it.label = CAREER_STAT_LABEL[k] || it.label; items.push(it); }
  }
  const res = { ok: true, key: opt.key, name: opt.name, items: items, pts: c.trainPts, max: CAREER_TRAIN_MAX, ovrBefore: ovrBefore, ovrAfter: careerOvr(c), t: Date.now() };
  careerTrainLast = res;
  if (typeof saveCareer === "function") saveCareer();
  return res;
}
function careerTrainResultHtml(res) {
  if (!res || !res.ok) return "";
  const parts = res.items.map(function (it) {
    const lv = it.leveled ? ` <em class="htr-lv">${commEsc(it.label)} ${it.statBefore} → ${it.stat}!</em>` : "";
    return `<span class="htr-it">${commEsc(it.label)} <b>XP +${it.delta}</b>${lv}</span>`;
  }).join("");
  const ovr = (res.ovrAfter > res.ovrBefore) ? (" · OVR " + res.ovrBefore + " → " + res.ovrAfter) : "";
  return `<div class="hb-train-result" id="hb-train-result" role="status">` +
    `<b class="htr-head">🏋️ ${commEsc(res.name)} 집중 훈련 완료!</b>` +
    `<span class="htr-items">${parts}</span>` +
    `<span class="htr-pts">훈련 기회 ${res.pts} / ${res.max}${ovr}</span></div>`;
}

// ── 나이(19세 시작 · 연차마다 +1세) · 연봉 표기 ────────────────
// 9차: 나이 — 새 커리어는 고교 1학년 17세(ageBase 16 + 연차: 2학년 18세 → 3학년 19세 → 20세 KBO 데뷔). 기존 프로 세이브는 옛 기준(18 + 연차) 유지
function careerAge(c) {
  const y = Math.max(1, (c && c.year) || 1);
  const b = (c && c.ageBase != null && isFinite(Number(c.ageBase))) ? Number(c.ageBase) : ((c && c.league === "hs") ? 16 : 18);
  return b + y;
}
function careerHsSettledLabel(y) {
  y = Math.max(1, Math.floor(Number(y) || 1));
  if (y > CAREER_HS_YEARS) return "고교 졸업 · 드래프트 재도전";
  if (y >= CAREER_HS_YEARS) return "고교 3학년 (졸업·드래프트 시즌)";
  return "고교 " + y + "학년";
}
function careerHsLabel(c) {
  const y = Math.max(1, (c && c.year) || 1);
  if (c && c.league && c.league !== "hs") return (CAREER_LEAGUES[c.league] ? CAREER_LEAGUES[c.league].short : "") + " " + y + "년차";
  if (y > CAREER_HS_YEARS) return "고교 졸업 · 드래프트 재도전";
  if (y >= CAREER_HS_YEARS) return "고교 3학년 (졸업·드래프트 시즌)";
  return "고교 " + y + "학년";
}
function careerHsShortLabel(c) {
  const y = (c && c.year) || 1;
  return y > CAREER_HS_YEARS ? "졸업 재도전" : (y >= CAREER_HS_YEARS ? "고교 3학년" : ("고교 " + y + "학년"));
}
function careerStageText(c) {
  if (!c) return "";
  if (c.league === "hs") return careerHsLabel(c);
  return (CAREER_LEAGUES[c.league] ? CAREER_LEAGUES[c.league].short : "") + " " + ((c.year || 1)) + "년차";
}
function careerProYear(c) {
  if (!c || c.league === "hs") return 0;
  const off = (Number(c.ageBase) === 16) ? 3 : 1;   // 고교 3년(새 흐름)은 c.year 4부터 프로 1년차
  return Math.max(1, (c.year || 1) - off);
}
function careerHistYearText(h) {
  if (!h) return "";
  if (h.league === "hs") return (h.year <= CAREER_HS_YEARS) ? ("고교 " + h.year + "학년") : ("졸업 재도전 " + Math.max(1, h.year - CAREER_HS_YEARS) + "차");
  return (h.year || 1) + "년차";
}
function careerPendingLabel(p) {
  if (!p) return "";
  if (p.verdict === "advance") return "고교 " + (p.nextGrade || Math.min(CAREER_HS_YEARS, (p.year || 1) + 1)) + "학년 진급 대기";
  if (p.verdict === "undrafted") return "드래프트 미지명 · 재도전 대기";
  if (p.verdict === "promoted") return (p.from === "hs" ? "KBO 드래프트 지명" : "MLB 영입 오퍼") + " · 입단 선택 대기";
  return "계약서 선택 대기";
}
function careerSalaryText(v) {
  v = Math.max(0, Math.round(Number(v) || 0));
  if (!v) return "—";
  if (v >= 10000) { const eok = Math.round(v / 1000) / 10; return (eok % 1 === 0 ? String(eok) : eok.toFixed(1)) + "억"; }
  return v.toLocaleString("ko-KR") + "만";
}
function careerSalaryLabel(c) { return (c && c.salary > 0) ? (careerSalaryText(c.salary) + "원") : "—"; }
function careerHash(s) { let h = 2166136261; s = String(s == null ? "" : s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h | 0); }

// ── 병역 시스템 ──────────────────────────────────────────────
function careerMil(c) {
  const x = c || career; if (!x) return null;
  if (!x.military || typeof x.military !== "object") x.military = { status: "none", seasonsLeft: 0, defer: false, warn: false, forced: false, agTries: 0, agLastYear: 0, log: [] };
  const m = x.military;
  if (CAREER_MIL_LABEL[m.status] == null) m.status = "none";
  if (!Array.isArray(m.log)) m.log = [];
  m.defer = !!m.defer; m.warn = !!m.warn; m.forced = !!m.forced; m.agTries = Math.max(0, Math.floor(Number(m.agTries) || 0)); m.agLastYear = Math.max(0, Math.floor(Number(m.agLastYear) || 0));
  m.seasonsLeft = Math.max(0, Math.min(2, Math.floor(Number(m.seasonsLeft) || 0)));
  return m;
}
function careerMilLabel(c) { const m = careerMil(c); return CAREER_MIL_LABEL[m ? m.status : "none"] || "미필"; }
function careerMilChipClass(c) { const m = careerMil(c); const s = m ? m.status : "none"; return (s === "none" && m && m.defer) ? "mil-defer" : ("mil-" + s); }
function careerMilRemain(c) { return Math.max(0, CAREER_MIL.MAX_AGE - careerAge(c)); }
function careerMilCanAct(c) { return !!c && c.league !== "hs"; }
function careerMilYearNum(c) { return CAREER_MIL.AG_BASE_YEAR + Math.max(1, Math.floor(Number(c && c.year) || 1)) - 1; }
// 아시안게임 개최 해 정보: 커리어 시작 2026년 기준 4년 주기(2026 · 2030 · 2034 …)
function careerMilAGYearInfo(c) {
  const yr = careerMilYearNum(c);
  const off = (((yr - CAREER_MIL.AG_BASE_YEAR) % CAREER_MIL.AG_CYCLE) + CAREER_MIL.AG_CYCLE) % CAREER_MIL.AG_CYCLE;
  const isHost = off === 0;
  const toNext = isHost ? 0 : CAREER_MIL.AG_CYCLE - off;
  return { year: yr, isHost: isHost, toNext: toNext, nextYear: yr + toNext, hostYear: isHost ? yr : yr + toNext };
}
function careerMilAGReady(c) {
  const m = careerMil(c);
  if (!(m && m.status === "none" && m.defer && careerMilCanAct(c))) return false;
  const info = careerMilAGYearInfo(c);
  if (!info.isHost || m.agLastYear === info.year) return false;   // 개최 해에만 · 한 대회 1회 출전
  return careerProYear(c) >= CAREER_MIL.AG_YEAR && careerOvr(c) >= CAREER_MIL.AG_OVR;
}
function careerMilAGChance(c) { return clamp(0.34 + (careerOvr(c) - CAREER_MIL.AG_OVR) * 0.03 + (c.league === "mlb" ? 0.08 : 0), 0.18, 0.88); }
function careerMilLog(c, text) { const m = careerMil(c); m.log.unshift({ year: c.year || 1, age: careerAge(c), text: String(text || "") }); if (m.log.length > 8) m.log.length = 8; }

function careerMilAct(c, action, force) {
  c = c || career; if (!c) return { ok: false, reason: "커리어 없음" };
  const m = careerMil(c); const ovr = careerOvr(c); const age = careerAge(c);
  if (action === "sangmu") {
    if (!careerMilCanAct(c)) return { ok: false, reason: "고교 재학 중에는 입대할 수 없습니다" };
    if (m.status !== "none") return { ok: false, reason: "이미 병역이 진행되었거나 완료되었습니다" };
    if (ovr < CAREER_MIL.SANGMU_OVR) return { ok: false, reason: "상무 선발 기준 OVR " + CAREER_MIL.SANGMU_OVR + " 미달 (현재 " + ovr + ")" };
    m.status = "sangmu"; m.seasonsLeft = 1; m.defer = false; m.warn = false;
    careerMilLog(c, "상무 야구단 입대 신청 — 1시즌 복무 (OVR " + ovr + ")");
    careerCommAdd(c, { src: "뉴스", tag: "병역", title: "[속보] " + c.name + ", 상무 야구단 입대… 1시즌 복무 후 군필", body: "국군체육부대 합격 통보를 받았다. 복무 중에도 기량을 유지하며 전 스텟이 +1 성장할 전망.", comments: ["상무에서 잘 버텨야 하는데", "전역하면 바로 주전 각이다"] });
    saveCareer(); return { ok: true, action: "sangmu", status: m.status };
  }
  if (action === "active") {
    if (!careerMilCanAct(c)) return { ok: false, reason: "고교 재학 중에는 입대할 수 없습니다" };
    if (m.status !== "none") return { ok: false, reason: "이미 병역이 진행되었거나 완료되었습니다" };
    m.status = "active"; m.seasonsLeft = 1; m.defer = false; m.warn = false;
    careerMilLog(c, "현역 입대 — 1시즌 공백 (전 스텟 −1)");
    careerCommAdd(c, { src: "뉴스", tag: "병역", title: c.name + ", 현역 입대… 1시즌 공백 불가피", body: "소속 구단은 \"군 복무는 국방의 의무다. 돌아오는 날 다시 주전으로 쓰겠다\"고 밝혔다.", comments: ["얼른 다녀오자", "공백 동안 폼 유지해야"] });
    saveCareer(); return { ok: true, action: "active", status: m.status };
  }
  if (action === "defer") {
    if (!careerMilCanAct(c)) return { ok: false, reason: "고교 재학 중에는 선택할 수 없습니다" };
    if (m.status !== "none") return { ok: false, reason: "이미 병역이 진행되었거나 완료되었습니다" };
    if (m.defer) return { ok: true, action: "defer", status: m.status, already: true };
    m.defer = true; m.warn = false;
    const _agNext = careerMilAGYearInfo(c);
    careerMilLog(c, "병역 보류 — 아시안게임 대표팀 도전 선언 (만 " + age + "세 · 다음 대회 " + _agNext.nextYear + "년)");
    careerCommAdd(c, { src: "뉴스", tag: "병역", title: c.name + ", 병역 보류 선언… \"아시안게임 금메달로 면제 받겠다\"", body: "아시안게임은 4년 주기 개최(" + _agNext.nextYear + "년). 대표팀 승선을 노리는 상황. 우승하면 병역 면제, 탈락하면 미필로 남는다. 만 " + CAREER_MIL.MAX_AGE + "세를 넘기면 강제 입대.", comments: ["멘탈 강하다", "꼭 금메달 따자!"] });
    saveCareer(); return { ok: true, action: "defer", status: m.status };
  }
  if (action === "cancel-defer") {
    if (m.status !== "none" || !m.defer) return { ok: false, reason: "병역 보류 상태가 아닙니다" };
    m.defer = false;
    careerMilLog(c, "병역 보류 취소");
    saveCareer(); return { ok: true, action: "cancel-defer", status: m.status };
  }
  if (action === "serve") {
    if (m.status !== "sangmu" && m.status !== "active") return { ok: false, reason: "복무 중이 아닙니다" };
    const type = m.status === "sangmu" ? "sangmu" : "active";
    const keys = careerStatKeys(c.pos); const delta = type === "sangmu" ? 1 : -1;
    const growth = {};
    keys.forEach((k) => { const before = c.stats[k]; c.stats[k] = clamp(before + delta, CAREER_STAT_MIN, CAREER_STAT_MAX); growth[k] = { before: before, after: c.stats[k], delta: c.stats[k] - before }; });
    const yearWas = c.year || 1;
    c.year = Math.min(99, yearWas + 1); c.games = 0; c.season = zeroCareerStats(); c.pending = null; c.standings = null;
    m.status = "done"; m.seasonsLeft = 0;
    const badge = type === "sangmu" ? "상무 전역 · 군필" : "현역 제대 · 군필";
    if (c.badges.indexOf(badge) < 0) c.badges.push(badge);
    if (c.badges.indexOf("군필") < 0) c.badges.push("군필");
    careerMilLog(c, (type === "sangmu" ? "상무" : "현역") + " 복무 시즌 완료 — 군필 (" + yearWas + "년차 → " + c.year + "년차 · 전 스텟 " + (delta > 0 ? "+1" : "−1") + ")");
    careerCommAdd(c, { src: "뉴스", tag: "병역", title: "🎉 " + c.name + " 제대 — 군필 복귀 준비 완료", body: (type === "sangmu" ? "상무 야구단 복무를 마치고 돌아온다. " : "현역 복무를 마치고 돌아온다. ") + "복무 중 기량을 " + (delta > 0 ? "한 단계 끌어올렸다" : "조금 잃었다") + ". OVR " + careerOvr(c) + ".", comments: ["이제 야구만 하면 된다", "복귀전 기대"] });
    careerCommAddState(c);
    saveCareer();
    return { ok: true, action: "serve", type: type, status: "done", delta: delta, year: c.year, age: careerAge(c), stats: Object.assign({}, c.stats), growth: growth };
  }
  if (action === "ag") {
    if (!careerMilCanAct(c)) return { ok: false, reason: "고교 재학 중에는 대표팀에 선발되지 않습니다" };
    if (m.status !== "none") return { ok: false, reason: "이미 병역이 해결되었습니다" };
    if (!m.defer) return { ok: false, reason: "병역 보류(아시안게임 도전)를 먼저 선택하세요" };
    const _agInfo = careerMilAGYearInfo(c);
    if (!_agInfo.isHost) return { ok: false, reason: "아시안게임 개최 해가 아닙니다 — 다음 대회까지 " + _agInfo.toNext + "년 (" + _agInfo.nextYear + "년 개최)" };
    if (m.agLastYear === _agInfo.year) return { ok: false, reason: "이번 아시안게임에는 이미 출전했습니다 — 다음 대회까지 " + CAREER_MIL.AG_CYCLE + "년 (" + (_agInfo.year + CAREER_MIL.AG_CYCLE) + "년 개최)" };
    if (careerProYear(c) < CAREER_MIL.AG_YEAR) return { ok: false, reason: "대표팀 선발 최소 연차는 " + CAREER_MIL.AG_YEAR + "년차입니다" };
    if (ovr < CAREER_MIL.AG_OVR) return { ok: false, reason: "대표팀 선발 기준 OVR " + CAREER_MIL.AG_OVR + " 미달 (현재 " + ovr + ")" };
    const chance = careerMilAGChance(c);
    const win = force === true ? true : (force === false ? false : Math.random() < chance);
    m.agTries = (m.agTries || 0) + 1;
    m.agLastYear = _agInfo.year;
    if (win) {
      m.status = "exempt"; m.defer = false; m.warn = false;
      if (c.badges.indexOf("아시안게임 금메달") < 0) c.badges.push("아시안게임 금메달");
      if (c.badges.indexOf("병역 면제") < 0) c.badges.push("병역 면제");
      careerMilLog(c, "아시안게임 대표팀 우승 — 병역 면제 획득! (만 " + age + "세)");
      careerCommAdd(c, { src: "뉴스", tag: "병역", title: "[속보] " + c.name + " 아시안게임 금메달… 병역 면제 확정!", body: "결승전 결승타를 터뜨리며 우승을 이끌었다. 이제 병역 걱정 없는 커리어다. \"야구에만 집중하겠다\" 소감.", comments: ["금메달 축하해!!", "면제라니 인생 역전 ㅋㅋ"] });
    } else {
      careerMilLog(c, "아시안게임 대표팀 탈락 — 미필 유지 (만 " + age + "세)");
      if (age > CAREER_MIL.MAX_AGE) {
        m.status = "active"; m.seasonsLeft = 1; m.defer = false; m.forced = true;
        careerMilLog(c, "만 " + CAREER_MIL.MAX_AGE + "세 초과 — 강제 현역 입대 발동!");
        careerCommAdd(c, { src: "뉴스", tag: "병역", title: "[속보] " + c.name + ", 만 " + CAREER_MIL.MAX_AGE + "세 초과… 강제 현역 입대", body: "아시안게임 면제에 실패하며 결국 강제 현역 입대가 발동됐다. 1시즌 공백 후 전 스텟 −1.", comments: ["결국 여기까지 왔구나", "얼른 다녀오자"] });
      } else if (age >= CAREER_MIL.MAX_AGE) {
        m.warn = true;
        careerMilLog(c, "만 " + CAREER_MIL.MAX_AGE + "세 — 다음 기회까지 면제 실패 시 강제 입대 경고!");
        careerCommAdd(c, { src: "엠팍", tag: "병역", title: "⚠️ " + c.name + " 만 " + CAREER_MIL.MAX_AGE + "세… 이번에 면제 못 받으면 강제 입대", body: "유예 나이가 끝났다. 다음 아시안게임에서 반드시 금메달을 따야 한다.", comments: ["이제 후도 없나", "아시안게임 불러줄까요"] });
      } else {
        careerCommAdd(c, { src: "엠팍", tag: "병역", title: "😢 " + c.name + " 아시안게임 대표팀 탈락… 미필 유지", body: "대표팀 승선에 실패했다. 병역 보류는 계속되어 다음 기회를 노려야 한다.", comments: ["아쉽다 다음엔 되자", "상무라도 가는 게 낫나"] });
      }
    }
    careerCommAddState(c);
    saveCareer();
    return { ok: true, action: "ag", win: win, chance: chance, status: m.status, age: age, forced: !!m.forced, warn: !!m.warn, year: c.year };
  }
  return { ok: false, reason: "알 수 없는 선택" };
}
// 시즌 결산 직후: 만 27세 초과 미필이면 강제 현역 입대 발동 / 만 27세면 경고
function careerMilSeasonCheck(c) {
  const m = careerMil(c); if (m.status !== "none" || !careerMilCanAct(c)) return null;
  const age = careerAge(c);
  if (age > CAREER_MIL.MAX_AGE) {
    m.status = "active"; m.seasonsLeft = 1; m.forced = true; m.defer = false;
    careerMilLog(c, "만 " + CAREER_MIL.MAX_AGE + "세 초과 — 강제 현역 입대 발동!");
    careerCommAdd(c, { src: "뉴스", tag: "병역", title: "[속보] " + c.name + ", 미필 만 " + CAREER_MIL.MAX_AGE + "세 초과로 강제 현역 입대", body: "면제 기회를 놓쳤다. 다음 시즌은 현역 복무로 채워지고 전 스텟 −1.", comments: ["미리 갈 걸", "군필 되면 다시 시작"] });
    return "forced";
  }
  if (age >= CAREER_MIL.MAX_AGE && !m.warn) {
    m.warn = true;
    careerMilLog(c, "만 " + CAREER_MIL.MAX_AGE + "세 — 면제 실패 시 강제 입대 경고");
    return "warn";
  }
  return null;
}

// ── 허브 렌더링 ──────────────────────────────────────────────
let hubTab = "home";
let hubOpenFlag = false;
const HUB_TABS = ["home", "train", "stand", "comm"];   // 30차: 병역 탭 삭제 → 4탭(홈·집중 훈련·순위/일정·커뮤니티)
function openCareerHub(tab) {
  if (!career) return false;
  hubOpenFlag = true;
  if (tab && HUB_TABS.indexOf(tab) >= 0) hubTab = tab;
  if (typeof document !== "undefined" && document.body && document.body.classList) {
    if (!titleActive) enterTitle();
    document.body.classList.add("hub-open");
    closeTitlePanel();
  }
  if (career.pending && (!careerResult || !careerResult.seasonEnd)) careerResult = career.pending;   // 6차: 새로고침 뒤에도 계약서 카드 복원
  careerCommEnsure(career);
  if (typeof careerPitchUnlockLast !== "undefined") careerPitchUnlockLast = null;   // 29차: 허브를 다시 열면 지난 구종 습득 배너는 지운다
  renderCareerHub();
  if (typeof playSound === "function") playSound("ui");
  return true;
}
function closeCareerHub() {
  hubOpenFlag = false;
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.remove("hub-open");
  refreshTitleUI();
}
function careerHubSetTab(tab) {
  if (HUB_TABS.indexOf(tab) < 0) return false;
  hubTab = tab; renderCareerHub(); return true;
}
function careerHubTopHtml(c) {
  const L = CAREER_LEAGUES[c.league], ovr = careerOvr(c), og = careerOvrGrade(ovr);
  const $ = function (id) { return document.getElementById(id); };
  const set = function (id, txt) { const el = $(id); if (el) el.textContent = txt; };
  set("hub-club-short", careerClubShort(c.club));
  const badge = $("hub-club-badge"); if (badge) { const i = badge.querySelector("i"); if (i) i.style.background = careerClubColor(c.club); }
  set("hub-name", c.name);
  const hsDisp = (c.league === "hs") ? (c.pending && c.pending.from === "hs" ? { year: c.pending.year, league: "hs" } : c) : null;
  set("hub-meta", c.pos + " · " + careerAge(c) + "세 · " + (hsDisp ? careerHsLabel(hsDisp) : careerStageText(c)));
  set("hub-ovr", String(ovr));
  { const tb = $("hub-train-badge"); if (tb) { const tp = (typeof careerTrainPts === "function") ? careerTrainPts(c) : 0; tb.textContent = String(tp); tb.classList.toggle("hidden", tp <= 0); } }   // 25차: 집중 훈련 탭 숫자 뱃지
  const ogEl = $("hub-ovr-grade"); if (ogEl) { ogEl.textContent = og; ogEl.className = "g-" + og.toLowerCase(); }
  // 83차: 헤더 아키타입 배지(💥 클린업 히터 등) — 기존 세이브는 careerSanitize 기본값
  { const ac = $("hub-arch-chip"); const aa = (typeof careerArchOf === "function") ? careerArchOf(c) : null;
    if (ac) { if (aa) { ac.textContent = aa.icon + " " + aa.name; ac.classList.remove("hidden"); } else ac.classList.add("hidden"); } }
  // 30차: 안 읽은 카톡/메시지 뱃지
  { const mb = $("hub-msg-badge"); const un = (typeof careerMsgUnread === "function") ? careerMsgUnread(c) : 0;
    if (mb) { mb.textContent = String(un); mb.classList.toggle("hidden", un <= 0); } }
  // 18차: 구단 컬러 액센트 — 헤더·카드에 구단 컬러가 살아 숨 쉬게
  const hub = document.getElementById("career-hub");
  if (hub && hub.style) { hub.style.setProperty("--club", careerClubColor(c.club)); hub.style.setProperty("--club-soft", careerClubColor(c.club) + "33"); }
  const m = careerMil(c);
  const pb = $("hub-play-btn");
  if (pb) {
    if (c.pending) pb.textContent = c.pending.verdict === "advance" ? ((c.pending.nextGrade || Math.min(CAREER_HS_YEARS, (c.pending.year || 1) + 1)) + "학년 진급 ▶") : (c.pending.verdict === "undrafted" ? "드래프트 재도전 ▶" : (c.pending.from === "hs" ? "KBO 드래프트 지명 ✍️" : "계약서 선택 ✍️"));
    else if (m.status === "sangmu" || m.status === "active") pb.textContent = "복무 시즌 진행 ▶";
    else if (c.postseason && c.postseason.active && c.postseason.series) pb.textContent = "🔥 " + c.postseason.series.short + " " + c.postseason.series.gameNo + "차전 ▶";
    else if (c.postseason && c.postseason.done && !c.postseason.active) pb.textContent = "📊 시즌 결산 ▶";
    else if (c.league === "kbo") {
      const tk = (typeof careerKboToNextKey === "function") ? careerKboToNextKey(c) : { n: 0 };
      pb.textContent = tk.n > 0 ? ("⏩ 자동 시뮬 " + tk.n + "경기 ▶") : "⭐ 핵심 경기 시작 ▶";
    } else pb.textContent = "다음 경기 시작 ▶";
  }
}

// ── 30차: 다음 경기 매치업 카드 — 2줄 심플 (팀 VS 팀 + 구장/경기 성격 / 상대 선발 + 수비 난이도) ──
//   · 인기/케미/최근5경기/야갤 한 줄/선수단/팀 OVR 숫자는 이 카드에서 모두 정리 (인기·케미는 커뮤니티 탭, 최근 결과는 팀 현황 카드)
function careerNextCardHtml(c) {
  const ng = (typeof careerNextGameInfo === "function") ? careerNextGameInfo(c) : null;
  if (!ng) return "";
  const color = careerClubColor(c.club), opp = ng.oppColor || "#94a3b8";
  const isPost = ng.type === "post";
  const sp = ng.sp;
  const spHtml = sp
    ? `<div class="hbn-sp"><span class="sp-k">상대 선발</span><b class="sp-n">${commEsc(sp.name)}</b><em class="sp-m">${commEsc((sp.throws ? sp.throws + " · " : "") + "ERA " + (sp.era || "—") + (sp.sig ? " · " + sp.sig : ""))}</em>${(sp.arsenalKr && sp.arsenalKr.length) ? `<span class="sp-ars">${sp.arsenalKr.map(function (n) { return `<i>${commEsc(n)}</i>`; }).join("")}</span>` : ""}</div>`
    : `<div class="hbn-sp"><span class="sp-k">상대 선발</span><em class="sp-m">발표 전</em></div>`;
  let keyBadge = "";
  if (isPost) keyBadge = `<span class="hbn-key post">🔥 ${commEsc(ng.stageName)} ${ng.gameNo}차전 · ${ng.myW}–${ng.oppW}</span>`;
  else if (ng.key) keyBadge = `<span class="hbn-key on">⭐ ${commEsc(ng.keyTag || "핵심 경기")}</span>`;
  else if (c.league === "kbo") keyBadge = `<span class="hbn-key off">⏩ 일반 경기 · 자동 시뮬 ${ng.toNextKey}경기</span>`;
  else keyBadge = `<span class="hbn-key on">⭐ 리그 경기</span>`;
  const sti = (typeof careerNextStadiumInfo === "function") ? careerNextStadiumInfo(c) : null;
  // 72차: 홈/원정 실제 구장 표기 — 홈 · 고척돔 / 원정 · 잠실
  const haTxt = (sti && sti.home === true) ? "홈" : ((sti && sti.home === false) ? "원정" : "");
  const stadBadge = sti ? `<span class="hbn-stad${haTxt === "원정" ? " away" : ""}" title="${haTxt ? haTxt + " 경기 · " + (sti.home ? "내 구단 홈구장" : "상대 구단 홈구장") + " · " : "구장 · "}${commEsc(sti.name)} · ${commEsc(sti.team || "")} · 펜스 ${sti.fenceH}m">🏟️ <span class="st-full">${haTxt ? haTxt + " · " : ""}${commEsc(sti.name)}</span><span class="st-short">${haTxt ? haTxt + " · " : ""}${commEsc(sti.shortName)}</span></span>` : "";
  const defTier = (typeof rttsDefenseTierText === "function") ? rttsDefenseTierText(c.league) : "";
  const defChip = defTier ? `<span class="hbn-def" id="hbn-def-chip" title="리그가 올라갈수록 포구 반경이 좁아지고 정밀 송구 조준 시간·존이 짧아집니다">🧤 수비 난이도 <b>${commEsc(defTier)}</b></span>` : "";
  // 75차: 투수 보직 배지 — 다음 경기 카드에 현재 보직(SP 선발 · RP 계투 · CP 마무리) 표시
  const roleChip = (c.pos === "P") ? `<span class="hbn-role" id="hbn-role-chip" title="커리어 허브 내 스텟 카드에서 언제든 바꿀 수 있음">⚾ <b>${commEsc((typeof CAREER_PROLE_LABEL !== "undefined" ? CAREER_PROLE_LABEL[careerPRole(c)] : careerPRole(c)))}</b></span>` : "";
  const roundTxt = isPost ? ("가을야구 · " + ng.short + " " + ng.gameNo + "차전") : (ng.no + "차전 / " + ng.total);
  return `<div class="hub-card wide hb-next${isPost ? " post" : ""}" id="hub-next-card" style="--club:${color};--opp:${opp}">` +
    `<div class="hbn-row1">` +
      `<div class="hbn-match">` +
        `<span class="hbn-team us"><i style="background:${color}"></i><b>${commEsc(careerClubShort(c.club))}</b></span>` +
        `<span class="hbn-vs">VS</span>` +
        `<span class="hbn-team opp"><i style="background:${opp}"></i><b>${commEsc(ng.oppShort)}</b></span>` +
      `</div>` +
      `<div class="hbn-info"><span class="hbn-tag">${isPost ? "🔥 가을야구" : "다음 경기"} · ${commEsc(roundTxt)}</span>${keyBadge}${stadBadge}</div>` +
    `</div>` +
    `<div class="hbn-row2">${spHtml}${roleChip}${defChip}</div>` +
  `</div>`;
}

// ── 30차: 팀 현황 / 이번 시즌 카드 — 순위 · 승패 · 연승/연패 분위기(🔥/🥶) + 최근 경기 결과 3개 ──
function careerHubTeamMood(c) {
  let streak = 0;
  if (c && c.league === "kbo" && typeof careerKboStreak === "function") streak = careerKboStreak(c.club, c);
  else if (c && c.streak && c.streak.type) streak = c.streak.type === "W" ? (c.streak.n || 0) : -(c.streak.n || 0);
  if (streak >= 2) return { streak: streak, text: "🔥 " + streak + "연승", cls: "hot" };
  if (streak <= -2) return { streak: streak, text: "🥶 " + (-streak) + "연패", cls: "cold" };
  return { streak: streak, text: "😐 보통", cls: "mid" };
}
function careerTeamStatusHtml(c) {
  const isKbo = c.league === "kbo";
  const rows = careerStandingsView(c);
  const me = rows.find(function (r) { return r.id === c.club; }) || { rank: 0, w: 0, d: 0, l: 0, pct: 0, gp: 0, gb: 0 };
  const mood = careerHubTeamMood(c);
  const sched = careerScheduleView(c);
  const recent = sched.filter(function (g) { return g.done; }).slice(-3).reverse();
  const recentHtml = recent.length ? recent.map(function (g) {
    const cls = g.result === "승" ? "w" : (g.result === "패" ? "l" : "d");
    return `<span class="hbtr-res ${cls}"><i>${g.no}차전</i><b>${commEsc(g.oppShort)}</b><em>${commEsc(g.result)}</em><small>${commEsc(g.score || "")}</small></span>`;
  }).join("") : `<span class="hbtr-empty">아직 치른 경기 없음</span>`;
  const L = CAREER_LEAGUES[c.league];
  const winTxt = me.w + "승 " + (isKbo ? (me.d || 0) + "무 " : "") + me.l + "패";
  const pctTxt = me.gp > 0 ? (" · 승률 " + me.pct.toFixed(3).replace(/^0/, "")) : "";
  const gbTxt = me.rank > 1 ? (" · " + me.gb.toFixed(1) + "G") : "";
  const note = isKbo ? ("상위 5팀 가을야구 · 정규시즌 " + Math.min(144, c.games || 0) + "/144경기") : (L.name + " · " + (c.games || 0) + "/" + careerSeasonLen(c) + "경기");
  return `<div class="hub-card hb-team" id="hub-team-card">` +
    `<div class="hub-card-title"><span>📈 팀 현황 / 이번 시즌</span><small>${commEsc(careerClubShort(c.club))} · ${L.short}</small></div>` +
    `<div class="hbt-top"><span class="hbt-rank">${me.rank}<small>위</small></span><span class="hbt-rec"><b>${winTxt}</b>${pctTxt}${gbTxt}</span><span class="hb-mood ${mood.cls}">${mood.text}</span></div>` +
    `<div class="hbt-note">${commEsc(note)}</div>` +
    `<div class="hbt-recent-cap">최근 경기 결과</div><div class="hbt-recent">${recentHtml}</div>` +
  `</div>`;
}

// ── 30차: 시즌 결산 병역 이행 선택지 (병역 탭 삭제 → 고3 졸업 이후 KBO/성인 시즌 결산에서 선택) ──
function careerMilSettleApplies(c, force) {
  if (!c) return false;
  if (!force && (!c.pending || !c.pending.seasonEnd)) return false;
  if (c.league === "hs") return false;               // 고교 재학 중에는 병역 선택 없음 (고3 졸업 후 KBO 입단 뒤 결산부터)
  if (careerAge(c) < 19) return false;
  const m = careerMil(c);
  return m.status === "none";
}
function careerMilSettleHtml(c, ctx, force) {
  if (!c) return "";
  if (!force && (!c.pending || !c.pending.seasonEnd)) return "";
  if (c.league === "hs" || careerAge(c) < 19) return "";
  const m = careerMil(c);
  const idAttr = (ctx === "cr") ? "cr-mil" : (ctx === "status" ? "status-mil" : "hub-mil-settle");
  if (m.status !== "none") {
    const extraTxt = (m.status === "sangmu" || m.status === "active") ? " — 다음 시즌을 시작하면 복무 시즌이 진행됩니다" : "";
    return `<div class="hub-mil-done" id="${idAttr}" data-ctx="${commEsc(ctx || "hub")}">🎖️ 병역: <b>${commEsc(careerMilLabel(c))}</b>${extraTxt}</div>`;
  }
  if (!careerMilSettleApplies(c, force)) return "";
  const ovr = careerOvr(c), age = careerAge(c);
  const agInfo = careerMilAGYearInfo(c);
  const sangmuOk = ovr >= CAREER_MIL.SANGMU_OVR;
  let agBtn = "";
  if (agInfo.isHost) {
    const tried = m.agLastYear === agInfo.year;
    const proOk = careerProYear(c) >= CAREER_MIL.AG_YEAR;
    const ovrOk = ovr >= CAREER_MIL.AG_OVR;
    const agOk = !tried && proOk && ovrOk;
    let agSub;
    if (tried) agSub = "이번 아시안게임 이미 출전 — 다음 대회까지 " + CAREER_MIL.AG_CYCLE + "년";
    else if (!proOk || !ovrOk) agSub = "발탁 조건 미달: " + careerProYear(c) + "/" + CAREER_MIL.AG_YEAR + "년차 · 종합치 " + ovr + "/" + CAREER_MIL.AG_OVR;
    else agSub = "개최 해(" + agInfo.year + "년) · 우승 확률 ≈ " + Math.round(careerMilAGChance(c) * 100) + "% · 우승 시 면제";
    agBtn = `<button class="hbm-btn ag${agOk ? "" : " off"}" data-mil-settle="ag" type="button"${agOk ? "" : " disabled"}><b>🏅 아시안게임 도전</b><small>${commEsc(agSub)}</small><em>${agInfo.year}년</em></button>`;
  }
  return `<div class="hub-mil-settle" id="${idAttr}" data-ctx="${commEsc(ctx || "hub")}">` +
    `<div class="hbm-head">🎖️ 병역 이행 — 아직 미필 (만 ${age}세 · 유예 ${careerMilRemain(c)}년)</div>` +
    `<div class="hbm-btns">` +
      `<button class="hbm-btn" data-mil-settle="sangmu" type="button"${sangmuOk ? "" : " disabled"}><b>🪖 상무 입대</b><small>${sangmuOk ? "2년 · 야구 지속 · 전 스텟 +1 → 군필" : "종합치 " + CAREER_MIL.SANGMU_OVR + " 이상 필요 (현재 " + ovr + ")"}</small><em>야구 지속</em></button>` +
      `<button class="hbm-btn active" data-mil-settle="active" type="button"><b>⚔️ 현역 입대</b><small>1.5년 · 1시즌 공백 · 전 스텟 −1 → 군필</small><em>공백 1시즌</em></button>` +
      agBtn +
    `</div>` +
    `<div class="hbm-note">선택은 자유 — 다음 시즌 결산에서도 다시 고를 수 있어요. 만 ${CAREER_MIL.MAX_AGE}세를 넘기면 미필은 강제 입대됩니다.</div>` +
  `</div>`;
}
function careerMilSettleAct(action, ctx) {
  const c = career; if (!c) return null;
  let r;
  if (action === "ag") {
    const d = careerMilAct(c, "defer");   // 병역 보류 선언 후 대표팀 도전
    if (!d || !d.ok) { r = d; }
    else r = careerMilAct(c, "ag");
  } else r = careerMilAct(c, action);
  if (r && r.ok) { if (typeof playSound === "function") playSound(r.win === false ? "boo" : "nice"); }
  else if (r && r.reason && typeof console !== "undefined") console.warn("mil settle:", r.reason);
  refreshTitleUI(); updateCareerHUD();
  if (ctx === "cr" && careerResult) { careerResult = c.pending || careerResult; showCareerResult(); }
  else if (typeof renderCareerHub === "function" && hubOpenFlag) renderCareerHub();
  return r;
}

// 75차: 투수 보직 선택 칩 — 커리어 허브 '내 스텟' 카드에서 언제든 SP/RP/CP 를 바꿀 수 있다(슬롯별 독립 저장)
function careerPRoleRowHtml(c) {
  if (!c || c.pos !== "P" || typeof CAREER_PROLES === "undefined") return "";
  const cur = careerPRole(c);
  const chips = CAREER_PROLES.map(function (r) {
    return `<button class="hbp-chip${r === cur ? " on" : ""}" data-prole="${r}" type="button" aria-pressed="${r === cur}">${commEsc(CAREER_PROLE_LABEL[r])}</button>`;
  }).join("");
  return `<div class="hb-prole-row" id="hb-prole-row">` +
    `<span class="hb-prole-k">보직</span><div class="hb-prole-chips">${chips}</div>` +
    `<span class="hb-prole-note" id="hb-prole-note">${commEsc(CAREER_PROLE_DESC[cur] || "")}</span></div>`;
}

// ── 83차(v0.80): 허브 프로필 아키타입 배지 + 기본 패시브 1줄 ──
function careerArchBadgeHtml(c) {
  const a = (typeof careerArchOf === "function") ? careerArchOf(c) : null;
  if (!a) return "";
  return `<div class="hb-arch" id="hb-arch-badge"><b>${a.icon} ${commEsc(a.name)}</b><span><em>기본 패시브 「${commEsc(a.passiveName)}」</em> ${commEsc(a.passiveDesc)}</span></div>`;
}

function careerHubHomeHtml(c) {
  const L = CAREER_LEAGUES[c.league], isP = c.pos === "P";
  let out = "";
  if (c.pending) {
    const p = c.pending;
    const pHs = p.from === "hs";
    const pHead = pHs ? ((p.verdict === "advance" ? "🎓 고교 " + (p.nextGrade || Math.min(CAREER_HS_YEARS, (p.year || 1) + 1)) + "학년 진급" : (p.verdict === "undrafted" ? "😔 드래프트 미지명 · 재도전" : "🎉 KBO 드래프트 지명")) + " — 고교 " + Math.min(CAREER_HS_YEARS, p.year || 1) + "학년 " + p.grade + "등급 " + p.score + "점")
      : (("✍️ 계약서 사인 대기 — " + (p.year || 1) + "년차 " + p.grade + "등급 " + p.score + "점") + (p.postseasonSummary ? (p.postseasonSummary.champ ? " · 🏆 한국시리즈 우승" : (p.postseasonSummary.stage ? " · " + p.postseasonSummary.stage + " 탈락" : "")) : ""));
    const pSmall = pHs ? (p.verdict === "advance" ? "고교 3년제 · 진급만" : (p.verdict === "undrafted" ? "졸업 · 재도전" : "고교 3학년 졸업 · 드래프트")) : (p.verdict === "promoted" ? "MLB 영입 오퍼" : "1년 결산 · 재계약 또는 이적");
    out += `<div class="hub-card wide hb-pending" id="hub-pending">` +
      `<div class="hub-card-title"><span>${pHead}</span><small>${pSmall}</small></div>` +
      `<div class="hb-pend-title">${commEsc(careerClubTitleText(p))}</div>` +
      `<div class="club-list hb-pend-list" id="hub-club-list">${careerClubOptionsHtml(p)}</div>` +
      (careerMilSettleApplies(c) || (p.seasonEnd && c.league !== "hs" && careerAge(c) >= 19) ? careerMilSettleHtml(c, "hub") : "") +
      `</div>`;
  }
  if (!c.pending) out += careerNextCardHtml(c);   // 30차: 다음 경기 매치업 2줄 심플 카드
  const keys = careerStatKeys(c.pos);
  const bars = keys.map((k) => { const v = c.stats[k]; const pct = Math.round(clamp((v - CAREER_STAT_MIN) / (CAREER_STAT_MAX - CAREER_STAT_MIN), 0, 1) * 100);
    return `<div class="hb-stat"><span class="sk">${CAREER_STAT_LABEL[k]}</span><span class="sbar"><i style="width:${pct}%"></i></span><b>${v}</b></div>`; }).join("");
  const t = c.total || zeroCareerStats();
  const totTxt = isP
    ? `통산 <b>${t.games || 0}</b>경기 · 탈삼진 <b>${t.k || 0}</b> · 승 <b>${t.wins || 0}</b> · 세이브 <b>${t.sv || 0}</b> · 홀드 <b>${t.hld || 0}</b> · 방어율 <b>${(t.outs || 0) > 0 ? careerEra(t).toFixed(2) : "—"}</b>`
    : `통산 <b>${t.games || 0}</b>경기 · ${(t.ab || 0) > 0 ? ("타율 <b>" + ((t.h || 0) / t.ab).toFixed(3).replace(/^0/, "") + "</b> · <b>" + (t.h || 0) + "</b>안타 · <b>" + (t.hr || 0) + "</b>홈런 · ") : ""}처리 <b>${careerPoA(t)}</b> · 실책 <b>${t.errors || 0}</b> · 수비율 <b>${(careerPoA(t) + (t.errors || 0)) > 0 ? fpctText(careerFpct(t)) : "—"}</b>`;
  out += `<div class="hub-card hb-stats" id="hub-stats-card">` +
    `<div class="hub-card-title"><span>📊 내 스텟</span><small>기준 60 = ×1.00</small></div>` +
    `<div class="hb-bars">${bars}</div>` +
    careerArchBadgeHtml(c) +
    (!isP ? careerThrowBadgeHtml(c) : "") +
    (isP ? careerPRoleRowHtml(c) : "") +
    `<div class="hb-lines"><span>${totTxt}</span></div></div>`;
  out += careerTeamStatusHtml(c);
  out += careerFormCardHtml(c);   // 33차: 내 선수 시그니처 타격폼 6종 / 투구폼 5종 셀렉터(컴팩트 · 맨 아래)
  return out;
}

// ── 33차: 내 선수 시그니처 폼 선택 카드 — 타격폼 6종 / 투구폼 5종 (컴팩트 칩 2줄 · localStorage 자동 저장) ──
function careerFormCardHtml(c) {
  if (typeof SIG_BATTER_FORMS === "undefined" || typeof SIG_PITCHER_FORMS === "undefined") return "";
  const bId = SIG_BATTER_FORMS[c.batForm] ? c.batForm : "default";
  const pId = SIG_PITCHER_FORMS[c.pitchForm] ? c.pitchForm : "default";
  const bChips = SIG_BATTER_ORDER.map(function (id) { const f = SIG_BATTER_FORMS[id]; return `<button class="hbf-chip${id === bId ? " on" : ""}" data-bat-form="${id}" type="button" aria-pressed="${id === bId}">${commEsc(f.chip)}</button>`; }).join("");
  const pChips = SIG_PITCHER_ORDER.map(function (id) { const f = SIG_PITCHER_FORMS[id]; return `<button class="hbf-chip${id === pId ? " on" : ""}" data-pitch-form="${id}" type="button" aria-pressed="${id === pId}">${commEsc(f.chip)}</button>`; }).join("");
  const bf = SIG_BATTER_FORMS[bId], pf = SIG_PITCHER_FORMS[pId];
  return `<div class="hub-card wide hb-form" id="hub-form-card">` +
    `<div class="hub-card-title"><span>🎯 내 선수 폼 — KBO 시그니처 타격폼·투구폼</span><small>실측 기반 델타 · 자동 저장</small></div>` +
    `<div class="hbf-row"><span class="hbf-k">타격폼</span><div class="hbf-chips">${bChips}</div></div>` +
    `<div class="hbf-row"><span class="hbf-k">투구폼</span><div class="hbf-chips">${pChips}</div></div>` +
    `<div class="hbf-desc" id="hub-form-desc"><span><b>타격 · ${commEsc(bf.chip)}</b> ${commEsc(bf.ref)}</span><span><b>투구 · ${commEsc(pf.chip)}</b> ${commEsc(pf.ref)}</span></div>` +
    `<div class="cs-note">탭하면 바로 저장되고 다음 내 타석·내 투구부터 이 자세로 봅니다. 기본은 기존 <b>타자 폼 마크 3</b> · <b>투수 폼 704b38e</b> 그대로(좌표 0.000). KBO 상대 선수는 실제 실측 폼으로 자동 매칭됩니다.</div>` +
  `</div>`;
}
function careerSetForm(kind, id) {
  const c = career; if (!c) return null;
  if (kind === "bat") { if (typeof SIG_BATTER_FORMS === "undefined" || !SIG_BATTER_FORMS[id]) return null; c.batForm = id; }
  else if (kind === "pitch") { if (typeof SIG_PITCHER_FORMS === "undefined" || !SIG_PITCHER_FORMS[id]) return null; c.pitchForm = id; }
  else return null;
  if (typeof saveCareer === "function") saveCareer();
  return (kind === "bat") ? c.batForm : c.pitchForm;
}

// ── 29차: 커리어 투수 구종 한정·해금 카드 — 보유 구종 + 미보유 구종(투심·커브·포크) 습득 버튼 ──
const CAREER_PITCH_DESC = {
  four: "약간 라이징하는 정통 파워 피처",
  two: "싱킹·암사이드로 흐르는 투심",
  slider: "채찍처럼 횡+종으로 꺾이는 슬라이더",
  curve: "위에서 뚝 떨어지는 폭포수 커브",
  change: "타자 손앞에서 가라앉는 체인지업",
  fork: "직구 궤도로 오다 수직 급낙하하는 포크"
};
function careerPitchUnlockHtml(c) {
  if (!c || c.pos !== "P") return "";
  const ar = (typeof careerPitchArsenal === "function") ? careerPitchArsenal(c) : (c.arsenal || []);
  const order = (typeof CAREER_PITCH_ORDER !== "undefined") ? CAREER_PITCH_ORDER : ["four", "two", "slider", "curve", "change", "fork"];
  const cost = (typeof CAREER_PITCH_UNLOCK_COST !== "undefined") ? CAREER_PITCH_UNLOCK_COST : 2;
  const maxPts = (typeof CAREER_TRAIN_MAX !== "undefined") ? CAREER_TRAIN_MAX : 5;
  const pts = careerTrainPts(c);
  const ico = (typeof PITCH_MOVE_ICON !== "undefined") ? PITCH_MOVE_ICON : {};
  const fx = (typeof PITCH_FX_COL !== "undefined") ? PITCH_FX_COL : {};
  const bk = (typeof PITCH_BOOK !== "undefined") ? PITCH_BOOK : {};
  const nmOf = function (k) { const d = bk[k]; return (d && d.name) || CAREER_PITCH_NAME[k] || k; };
  const colOf = function (k) { const d = bk[k]; return fx[k] || (d && d.col) || "#94a3b8"; };
  const owned = order.filter(function (k) { return ar.indexOf(k) >= 0; }).map(function (k) {
    const d = bk[k] || {};
    return `<span class="hba-own" style="--pc:${colOf(k)}"><b>${commEsc(nmOf(k))}</b><i>${ico[k] || ""}</i><small>${d.kmh ? d.kmh + "km/h" : ""}</small></span>`;
  }).join("");
  const can = pts >= cost;
  const cards = order.filter(function (k) { return ar.indexOf(k) < 0; }).map(function (k) {
    const d = bk[k] || {};
    return `<div class="hba-card${can ? "" : " off"}" data-pitch="${k}" style="--pc:${colOf(k)}">` +
      `<div class="hba-head"><span class="hba-ico">${ico[k] || ""}</span><b>${commEsc(nmOf(k))}</b><small>${d.kmh ? d.kmh + "km/h" : ""}</small></div>` +
      `<span class="hba-desc">${commEsc(CAREER_PITCH_DESC[k] || "")}</span>` +
      `<button class="hba-btn" data-unlock="${k}" type="button"${can ? "" : " disabled"} title="${can ? ("훈련 기회 " + cost + "회를 써서 영구 습득합니다") : ("훈련 기회가 부족해요 — " + cost + "회 필요")}">${can ? ("🎯 습득 (-" + cost + "회)") : ("훈련 기회 " + cost + "회 필요")}</button></div>`;
  }).join("");
  const last = (typeof careerPitchUnlockLast !== "undefined") ? careerPitchUnlockLast : null;
  const banner = (last && last.ok) ? `<div class="hb-unlock-result" id="hb-unlock-result" role="status"><b>🎯 ${commEsc(last.name)} 습득!</b><span>이제 경기에서 던질 수 있어요</span><em class="hur-pts">훈련 기회 ${last.pts} / ${maxPts}</em></div>` : "";
  return `<div class="hub-card wide hb-arsenal" id="hb-arsenal-card">` +
    `<div class="hub-card-title"><span>🎯 새 구종 습득 — 내 구종 <b class="hba-count">${ar.length}</b> / ${order.length}종</span><small>커리어 투수는 3구종으로 시작 · 훈련 기회 -${cost}회로 영구 습득</small></div>` +
    banner +
    `<div class="hba-owned">${owned}</div>` +
    (cards ? `<div class="hba-grid">${cards}</div>` : `<div class="hba-done">🏆 6구종 마스터! 모든 구종을 던질 수 있습니다</div>`) +
    `<div class="cs-note">신인 투수는 <b>포심 · 슬라이더 · 체인지업</b> 3구종으로 시작합니다. 남은 <b>투심 · 커브 · 포크</b>는 훈련 기회 <b>${cost}회</b>를 써서 영구 습득하고, 습득한 구종은 <b>다음 경기의 투구 버튼·포수 사인</b>에 바로 나옵니다. 훈련 기회는 직접 뛴 핵심 경기 1판마다 <b>+1</b> 충전(최대 ${maxPts}). <b>'바로 한 판'</b>은 기존처럼 6구종 모두 자유 사용입니다.</div></div>`;
}
// ── 50차: 수비(fld) 스텟 해금형 특수 송구 — 점프 스로우 · 앉아서(무릎) 송구 공용 배지 ──
//   fld < 75 잠김(🔒 점프·무릎 송구 (수비 75+)) · 75~84 해금 Lv.1(✨ 점프·무릎 송구 해금) · 85~99 마스터 Lv.2(🔥 점프·무릎 송구 마스터)
const CAREER_THROW_TIER_NAME = ["잠김", "해금 Lv.1", "마스터 Lv.2"];
function careerThrowFldInfo(c) {
  const raw = (c && c.stats) ? Number(c.stats.fld) : NaN;
  const fld = isFinite(raw) ? raw : 60;
  const tier = (typeof specialThrowFldTier === "function") ? specialThrowFldTier(fld) : 0;
  const badge = (typeof specialThrowFldBadge === "function") ? specialThrowFldBadge(fld) : "🔒 점프·무릎 송구 (수비 75+)";
  const jumpChance = (typeof jumpThrowFldChance === "function") ? jumpThrowFldChance(fld) : 0;
  const jumpDist = (typeof jumpThrowFldDist === "function") ? jumpThrowFldDist(fld) : 22;
  const tune = (typeof kneelThrowFldTune === "function") ? kneelThrowFldTune(fld) : null;
  return { fld: fld, tier: tier, badge: badge, name: CAREER_THROW_TIER_NAME[tier], jumpPct: Math.round(jumpChance * 100), jumpChance: jumpChance, jumpDist: jumpDist, tune: tune };
}
function careerThrowBadgeSub(c) {
  const t = careerThrowFldInfo(c);
  if (t.tier === 0) return "수비 75+ 해금";
  return "점프 " + t.jumpPct + "% · 무릎 " + (t.tier === 1 ? "Lv.1" : "Lv.2");
}
function careerThrowBadgeHtml(c) {
  const t = careerThrowFldInfo(c);
  return `<div class="hb-throw t${t.tier}" id="hb-throw-badge"><b id="hb-throw-badge-text">${t.badge}</b><small id="hb-throw-badge-sub">${careerThrowBadgeSub(c)}</small></div>`;
}
// ── 50차: 특수 기술 카드 — 앉아서 송구 훈련 카드 → 수비(fld) 스텟 해금형 점프·무릎 송구 안내 카드로 교체 ──
function careerSpecialTrainHtml(c) {
  const t = careerThrowFldInfo(c);
  let desc;
  if (t.tier === 0) desc = `수비 <b>75</b> 이상이 되면 <b>점프 스로우</b>(역동작 깊은 타구에서 공중 릴리스)와 <b>앉아서 송구</b>(다이빙·기상 직후 무릎에서 바로 송구)가 해금됩니다. 그전까지는 일어서서 던지는 기본기 송구만 나갑니다.`;
  else if (t.tier === 1) desc = `<b>점프 스로우 ${t.jumpPct}%</b> — 역동작·백핸드 ${t.jumpDist}m+ 송구에서 공중 릴리스. <b>앉아서 송구</b> — 다이빙·기상 중 빠른 송구 버튼으로 무릎에서 바로 레이저 송구.`;
  else desc = `<b>점프 스로우 ${t.jumpPct}%</b>(${t.jumpDist}m+ 역동작) · <b>앉아서 송구 마스터</b> — 윈드업 ×${t.tune.windupMul.toFixed(2)} · 송구 계수 ×${(1.06 * t.tune.factorMul).toFixed(3)} 의 강한 무릎 릴리스.`;
  return `<div class="hub-card wide hb-special${t.tier > 0 ? " done" : ""}" id="hb-special-card">` +
    `<div class="hub-card-title"><span>⚡ 특수 기술 — 점프·무릎 송구</span><small>${t.badge}</small></div>` +
    `<div class="hbs-desc">${desc}</div>` +
    `<div class="hbs-row"><span class="hbs-state s${t.tier}" id="hb-throw-state">수비 ${t.fld} · ${t.name}</span><span class="hbs-slots">수비 <b>75</b>+ 해금 · <b>85</b>+ 마스터</span></div>` +
    careerPreciseTrainHtml(c) + `</div>`;   // 51차: 같은 특수 기술 카드 안에 정밀(레이저) 송구 항목 추가
}
// ── 51차: 정밀(레이저) 송구 항목 — 고교/KBO 잠김 · MLB 미해금 훈련(0/3~2/3 · -1pt) · MLB 해금 완료 배지 ──
function careerPreciseTrainHtml(c) {
  const p = (typeof careerPreciseState === "function") ? careerPreciseState(c) : null;
  if (!p) return "";
  const cls = p.unlocked ? "unlocked" : (p.canTrain ? "train" : "locked");
  let st, btn;
  if (p.unlocked) {
    st = `<span class="hbs-prec-state ${cls}" id="hb-precise-state">🔥 정밀(레이저) 송구 해금 완료</span>`;
    btn = `<span class="hbs-prec-done" id="hb-precise-done">해금 완료</span>`;
  } else if (p.canTrain) {
    const pts = careerTrainPts(c), can = pts >= CAREER_PRECISE_TRAIN_COST;
    st = `<span class="hbs-prec-state ${cls}" id="hb-precise-state">정밀(레이저) 송구 훈련 <b id="hb-precise-train">${p.train}/${p.need}</b></span>`;
    btn = `<button class="hb-special-btn" id="hb-precise-train-btn" data-precise-train="1" type="button"${can ? "" : " disabled"} title="${can ? "훈련 기회 1회를 써서 정밀 송구 해금 훈련을 진행합니다" : "훈련 기회가 없어요 — 핵심 경기를 뛰면 +1 충전돼요"}">${can ? "🎯 훈련하기 (-1pt)" : "훈련 기회 부족"}</button>`;
  } else {
    st = `<span class="hbs-prec-state ${cls}" id="hb-precise-state">🔒 정밀(레이저) 송구 · MLB 승격 후 훈련 가능</span>`;
    btn = `<button class="hb-special-btn off" id="hb-precise-train-btn" type="button" disabled>🔒 잠김</button>`;
  }
  const pips = Array.from({ length: p.need }, function (_, i) { return `<i class="${i < p.train ? "on" : ""}"></i>`; }).join("");
  return `<div class="hbs-precise ${cls}" id="hb-precise-row">` +
    `<div class="hbs-prec-head"><span class="hbs-prec-title">🎯 정밀(레이저) 송구</span>${st}<span class="hbs-prec-pips" id="hb-precise-pips" aria-hidden="true">${pips}</span></div>` +
    `<div class="hbs-prec-desc">정밀 조준(슬로우 모션 ×0.16)으로 베이스를 겨냥해 완벽 조준 시 레이저 송구. 고교·KBO에서는 잠겨 있고, <b>MLB에서 훈련 기회 -1pt × ${p.need}회</b>로 해금합니다. 해금 전에는 일반 송구만 나갑니다.</div>` +
    `<div class="hbs-prec-act">${btn}</div></div>`;
}
function careerPreciseCardHtml(c) {
  return `<div class="hub-card wide hb-special hb-special-precise" id="hb-precise-card">` +
    `<div class="hub-card-title"><span>⚡ 특수 기술 — 정밀(레이저) 송구</span><small>MLB 훈련으로 해금</small></div>` +
    careerPreciseTrainHtml(c) + `</div>`;
}
function careerHubTrainHtml(c) {
  const list = careerTrainingList(c.pos); const cur = careerTrainingKey(c);
  const pts = careerTrainPts(c), canTrain = pts > 0;
  const opts = list.map((o) => `<div class="hb-train-cell${o.key === cur ? " on" : ""}">` +
    `<button class="hb-train-opt${o.key === cur ? " on" : ""}" data-train="${o.key}" type="button"><b>${commEsc(o.name)}</b><small>${commEsc(o.desc)}</small></button>` +
    `<button class="hb-train-run" data-run="${o.key}" type="button"${canTrain ? "" : " disabled"} title="${canTrain ? "훈련 기회 1회를 써서 스텟 XP를 바로 올립니다" : "다음 핵심 경기를 뛰면 +1 충전돼요"}">🏋️ 훈련 실행 (-1회)</button></div>`).join("");
  const pips = Array.from({ length: CAREER_TRAIN_MAX }, function (_, i) { return `<i class="${i < pts ? "on" : ""}"></i>`; }).join("");
  const ptsBar = `<div class="hb-train-pts" id="hb-train-pts-row">` +
    `<span class="htp-badge">🏋️ 남은 훈련 기회: <b id="hb-train-pts">${pts}</b> / ${CAREER_TRAIN_MAX}</span>` +
    `<span class="htp-pips" aria-hidden="true">${pips}</span>` +
    `<span class="htp-note${canTrain ? "" : " empty"}" id="hb-train-pts-note">${careerTrainPtsNote(pts).replace("+1", "<b class=\"htp-plus\">+1</b>")}</span></div>`;
  const curLine = cur === "none" ? `<div class="hb-train-cur"><b>미선택</b><span>위에서 집중 훈련을 하나 골라 주세요 — 고른 항목에 시즌 결산 보너스가 붙습니다</span><em>보너스 없음</em></div>` : "";
  const co = careerTrainingOption(c.pos, cur);
  const keys = careerStatKeys(c.pos); const bonus = careerTrainingBonus(c.pos, cur);
  const bonusText = keys.filter((k) => bonus[k]).map((k) => CAREER_STAT_LABEL[k] + " +" + bonus[k]).join(" · ");
  const preview = keys.map((k) => { const xg = careerXpGauge(c, k); return `<span><b>${CAREER_STAT_LABEL[k]}</b> ${c.stats[k]}${bonus[k] ? `<em>+${bonus[k]}</em>` : ""}<i class="htp-xpbar" title="스텟 XP 게이지 ${xg} / 100 — 100에서 스텟 +1"><i style="width:${xg}%"></i></i></span>`; }).join("");
  return `<div class="hub-card hb-train">` +
    `<div class="hub-card-title"><span>🎯 집중 훈련 — 무엇을 집중할까?</span><small>시즌 결산 때 추가 성장</small></div>` +
    ptsBar + careerTrainResultHtml(careerTrainLast) +
    `<div class="hb-train-grid">${opts}</div></div>` +
    `<div class="hub-card hb-train-plan">` +
    `<div class="hub-card-title"><span>이번 시즌 훈련 계획</span><small>${cur === "none" ? "아직 미선택" : (commEsc(co.name) + " · " + commEsc(co.sub || ""))}</small></div>` +
    (curLine || `<div class="hb-train-cur"><b>${commEsc(co.name)}</b><span>${commEsc(co.desc)}</span><em>${commEsc(bonusText)}</em></div>`) +
    `<div class="hb-train-preview">${preview}</div>` +
    `<div class="hb-train-note">시즌 결산 등급 성장(S +5 ~ D +1 · F 핵심 −1)에 <b>훈련 보너스</b>가 더해져 실제 스텟에 반영됩니다. <b>특화 훈련</b>은 핵심 스텟 +2~+3. 선택은 자동 저장.<span class="htn-direct"><br><b>🏋️ 훈련 실행</b>은 훈련 기회 1회를 써서 <b>스텟 XP를 바로</b> 지급합니다(특화 주 +60 · 부 +35 · XP 100에서 스텟 +1, 상한 99/하한 30). 기회는 직접 뛴 핵심 경기 1판마다 <b class="htp-plus">+1</b> 충전(최대 5).</span></div>` +
    `<div class="hub-card-sub">등급별 기본 성장</div><div class="hb-grade-row"><span>S <b>+5</b></span><span>A <b>+4</b></span><span>B <b>+3</b></span><span>C <b>+2</b></span><span>D <b>+1</b></span><span>E <b>±0</b></span><span>F <b>−1</b></span></div>` +
    `</div>` + (c.pos !== "P" ? careerSpecialTrainHtml(c) : "") + ((c.pos === "P") ? (careerPitchUnlockHtml(c) + careerPreciseCardHtml(c)) : "");   // 29차: 투수는 새 구종 습득 카드 추가 · 50차: 야수는 점프·무릎 송구 해금 카드(fld 스텟 안내) · 51차: 정밀(레이저) 송구 훈련 항목
}
// ── 18차: 가을야구 브래킷 카드 (WC → 준PO → PO → KS) ──
function careerPostseasonCardHtml(c) {
  const ps = c.postseason; if (!ps || !ps.seeds) return "";
  const seeds = ps.seeds;
  const rows = KBO_PS_STAGES.map(function (stg, idx) {
    let a = seeds[2 - idx + 1], b = null;
    if (idx === 0) { a = seeds[3]; b = seeds[4]; } else b = ps.results[idx - 1] || null;
    const cur = !!(ps.active && ps.series && ps.series.stageIdx === idx);
    const done = ps.results[idx];
    const aTxt = careerClubShort(a) + " <em>" + (idx === 0 ? "4위" : ((seeds.indexOf(a) + 1) + "위")) + "</em>";
    const bTxt = b ? (careerClubShort(b) + " <em>" + ((seeds.indexOf(b) + 1) + "위") + "</em>") : "<em>이전 라운드 승자</em>";
    let res;
    if (done) res = "✓ " + careerClubShort(done) + " 진출";
    else if (cur) res = "진행 중 " + ps.series.myW + "–" + ps.series.oppW;
    else res = "예정";
    return `<div class="ps-row${cur ? " cur" : ""}${done ? " done" : ""}"><span class="ps-st">${stg.short}</span><span class="ps-pair">${aTxt} <i>vs</i> ${bTxt}</span><span class="ps-res">${res}</span></div>`;
  }).join("");
  let status = "";
  if (ps.champ) status = `🏆 <b>한국시리즈 우승!</b> 우승 반지 ${(c.rings || []).length}개 · MLB 포스팅 가산점 +${careerRingBonus(c)}`;
  else if (ps.eliminated) status = `😢 <b>${commEsc(ps.finish || "가을야구 탈락")}</b> — 시즌 결산에서 정규시즌 평가를 받습니다`;
  else if (ps.series) status = `<b>${commEsc(ps.series.name)} ${ps.series.gameNo}차전</b> vs ${commEsc(careerClubShort(ps.series.oppId))} (${ps.series.oppSeed}위) · 시리즈 <b>${ps.series.myW}–${ps.series.oppW}</b> · ${ps.series.best}승 선착${ps.series.advantage ? " · 4위 1승 어드밴티지" : ""}${ps.series.stageIdx === 0 ? " · 5위는 2연승 필요" : ""}`;
  const log = (ps.log || []).slice(-3).map(function (t) { return `<div class="ps-logrow">${commEsc(t)}</div>`; }).join("");
  return `<div class="hub-card wide hb-post${ps.champ ? " champ" : ""}" id="hub-post-card">` +
    `<div class="hub-card-title"><span>🔥 가을야구${ps.champ ? " — 🏆 우승!" : (ps.series ? " — " + commEsc(ps.series.name) : "")}</span><small>${ps.year || (c.year || 1)}년차 · 정규시즌 ${ps.seed}위 · 상위 5팀</small></div>` +
    `<div class="ps-bracket">${rows}</div>` +
    `<div class="ps-status">${status}</div>` +
    (log ? `<div class="ps-log">${log}</div>` : "") + `</div>`;
}
function careerHubStandHtml(c) {
  const L = CAREER_LEAGUES[c.league]; const m = careerMil(c);
  const rows = careerStandingsView(c); const sched = careerScheduleView(c);
  const isKbo = c.league === "kbo";
  const cut = isKbo ? `<div class="hb-cutline"><span>▲ 가을야구 커트라인 — 상위 5팀</span></div>` : "";
  const tb = rows.map((r) => {
    // 30차: 팀 OVR 숫자 숨김 — 대신 연승/연패 분위기 뱃지(🔥 N연승 / 🥶 N연패)만 표시
    let moodBadge = "";
    if (isKbo) {
      const s = (typeof careerKboStreak === "function") ? careerKboStreak(r.id, c) : 0;
      if (s >= 2) moodBadge = `<em class="hb-tm-mood hot">🔥 ${s}연승</em>`;
      else if (s <= -2) moodBadge = `<em class="hb-tm-mood cold">🥶 ${-s}연패</em>`;
    }
    return `<div class="hb-tr${r.id === c.club ? " me" : ""}${isKbo && r.rank <= KBO_PLAYOFF_TEAMS ? " ps" : ""}"><span class="rk">${r.rank}</span><span class="tm"><i style="background:${careerClubColor(r.id)}"></i><b>${commEsc(careerClubShort(r.id))}</b>${moodBadge}</span><span>${r.w}</span><span>${r.d || 0}</span><span>${r.l}</span><span>${r.gp > 0 ? r.pct.toFixed(3).replace(/^0/, "") : ".000"}</span><span>${r.rank === 1 ? "-" : r.gb.toFixed(1)}</span></div>` + (isKbo && r.rank === KBO_PLAYOFF_TEAMS ? cut : "");
  }).join("");
  // 18차: 일정이 많으면(144경기) 다음 경기 앞뒤만 보여 주는 윈도 목록
  const curIdx = Math.min(c.games || 0, sched.length);
  let win = sched;
  if (sched.length > 12) win = sched.slice(Math.max(0, curIdx - 3), Math.min(sched.length, curIdx + 5));
  const sch = win.map((g) => {
    const resCls = g.result === "승" ? " win" : (g.result === "패" ? " lose" : (g.result === "무" ? " draw" : ""));
    const small = g.next ? "다음 경기" : (g.done ? "" : "예정");
    const keyB = g.key && !g.done ? `<small class="key">⭐ ${commEsc(g.keyTag || "핵심")}</small>` : "";
    return `<div class="hb-sched-row${g.next ? " next" : ""}${g.key ? " iskey" : ""}"><span class="no">${g.no}차전</span><span class="opp">${g.home == null ? "" : `<em class="ha${g.home ? " home" : " away"}">${g.home ? "홈" : "원정"}</em>`}<i style="background:${g.oppColor}"></i><b>${commEsc(g.oppShort)}</b>${keyB}${small ? `<small>${small}</small>` : ""}</span><span class="res${resCls}">${g.done ? (g.result + (g.score ? " " + g.score : "")) : (g.next ? "▶" : "-")}</span></div>`;
  }).join("");
  const inService = m.status === "sangmu" || m.status === "active";
  const yr = c.pending ? Math.max(1, (c.year || 1) - 1) : (c.year || 1);
  const keyN = isKbo ? (function () { let n = 0; for (let i = 0; i < c.standings.schedule.length; i++) if (c.standings.schedule[i].key) n++; return n; })() : 0;
  const postCard = careerPostseasonCardHtml(c);
  return (postCard ? postCard : "") + `<div class="hub-card hb-stand">` +
    `<div class="hub-card-title"><span>🏆 ${L.name} 순위표</span><small>${isKbo ? ("144경기 · 10개 팀 · " + yr + "년차") : (c.league === "hs" ? ("고교 " + Math.min(CAREER_HS_YEARS, yr) + "학년") : (yr + "년차")) + " · " + rows.length + "개 팀"}</small></div>` +
    `<div class="hb-table"><div class="hb-tr hd"><span>순위</span><span>팀</span><span>승</span><span>무</span><span>패</span><span>승률</span><span>GB</span></div>${tb}</div>` +
    `<div class="cs-note">내 팀 ${commEsc(careerClubName(c.club))} 강조${isKbo ? (" · 상위 5팀 가을야구 진출 · 핵심 경기 " + keyN + "경기 직접 플레이 · 🔥연승/🥶연패 분위기(모멘텀)가 팀 전력에 반영됩니다") : ""} · 경기가 끝나면 리그 전체 승패가 갱신</div></div>` +
    `<div class="hub-card hb-sched">` +
    `<div class="hub-card-title"><span>📅 이번 시즌 경기 일정</span><small>${(c.games || 0)}/${careerSeasonLen(c)} 경기</small></div>` +
    `<div class="hb-sched-list">${sch}</div>` +
    `<div class="cs-note">${inService ? "복무 중 — 이번 시즌 경기는 진행되지 않습니다" : (isKbo ? "핵심 경기(⭐)만 직접 플레이 · 나머지는 자동 시뮬로 순위표·기록 누적" : "내 팀 경기 결과와 함께 다른 구단 경기도 가상 시뮬로 반영")}</div></div>`;
}

// ═════════════════════════════════════════════════════════════
// 30차: 커뮤니티 게시글 본문 + 댓글창 모달 (#comm-modal)
// ═════════════════════════════════════════════════════════════
let commModalPostId = null;
function commModalPost(c) {
  if (!c || !commModalPostId) return null;
  const list = c.community || [];
  for (let i = 0; i < list.length; i++) if (list[i].id === commModalPostId) return list[i];
  return null;
}
function commModalOpen(postId) {
  if (typeof document === "undefined") return false;
  const c = career; if (!c) return false;
  commModalPostId = String(postId);
  if (!commModalPost(c)) { commModalPostId = null; return false; }
  renderCommModal();
  const m = document.getElementById("comm-modal"); if (m) m.classList.add("show");
  if (typeof playSound === "function") playSound("ui");
  return true;
}
function commModalClose() {
  commModalPostId = null;
  const m = document.getElementById("comm-modal"); if (m) m.classList.remove("show");
}
function commModalLike() {
  const c = career; const p = commModalPost(c);
  if (!p) return null;
  if (p.liked) { if (typeof playSound === "function") playSound("tick"); return { ok: true, already: true, likes: p.likes }; }
  p.liked = true;
  p.likes = Math.max(0, Math.floor(Number(p.likes) || 0)) + 1;
  saveCareer();
  if (typeof playSound === "function") playSound("nice");
  renderCommModal();
  if (typeof hubOpenFlag !== "undefined" && hubOpenFlag) renderCareerHub();
  return { ok: true, likes: p.likes, liked: true };
}
function renderCommModal() {
  if (typeof document === "undefined") return;
  const c = career; const p = commModalPost(c); if (!p) return;
  const set = function (id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; };
  const likes = Math.max(0, Math.floor(Number(p.likes) || 0));
  const views = (p.views && p.views > 0) ? p.views : ((typeof careerCommViews === "function") ? careerCommViews(likes, p.id || p.title) : 0);
  set("cm-board", p.src + " · " + (p.tag || "잡담"));
  set("cm-time", p.time || "방금 전");
  set("cm-title", p.title);
  set("cm-meta", "조회 " + views.toLocaleString("ko-KR") + " · 추천 " + likes + " · 댓글 " + ((p.comments || []).length));
  const bodyEl = document.getElementById("cm-body");
  if (bodyEl) bodyEl.innerHTML = String(p.body || "").split(/\n+/).filter(Boolean).map(function (ln) { return `<p>${commEsc(ln)}</p>`; }).join("");
  const lb = document.getElementById("cm-like-btn");
  if (lb) { lb.classList.toggle("on", !!p.liked); const b = document.getElementById("cm-like-count"); if (b) b.textContent = String(likes); }
  const cc = document.getElementById("cm-cmt-count"); if (cc) cc.textContent = "댓글 " + ((p.comments || []).length);
  const list = document.getElementById("cm-comments");
  if (list) {
    const cs = p.comments || [];
    list.innerHTML = cs.length ? cs.map(function (cm, i) {
      const best = i === 0 && likes >= 20;
      const n = 10 + (careerHash(String(cm) + ":" + i) % 89);
      return `<div class="cm-cmt${best ? " best" : ""}"><span class="cm-cmt-id">${best ? "★ " : ""}익명${n}</span><p>${commEsc(cm)}</p></div>`;
    }).join("") : `<div class="comm-empty">아직 댓글이 없습니다</div>`;
  }
}

// ═════════════════════════════════════════════════════════════
// 30차: 카톡/메시지 이벤트 모달 (#msg-modal) — 노란/다크 말풍선 · 2~3지선다 · 답장
// ═════════════════════════════════════════════════════════════
let msgModalOpenFlag = false;
function careerMsgFxText(fx) {
  if (!fx) return "";
  const bits = [];
  if (fx.pop) bits.push("🔥 인기 " + (fx.pop > 0 ? "+" : "") + fx.pop);
  if (fx.chem) bits.push("🤝 팀 케미 " + (fx.chem > 0 ? "+" : "") + fx.chem);
  if (fx.trainPts) bits.push("🏋️ 훈련 기회 +" + fx.trainPts + (fx.trainPtsAfter != null ? " (" + fx.trainPtsAfter + "/" + CAREER_TRAIN_MAX + ")" : ""));
  if (fx.xp && fx.xp.length) fx.xp.forEach(function (it) { bits.push((it.label || it.key) + " XP " + (it.delta > 0 ? "+" : "") + it.delta + (it.leveled ? " (" + it.label + " " + it.statBefore + " → " + it.stat + "!)" : "")); });
  if (fx.comm) bits.push("💬 커뮤니티 새 글");
  return bits.join(" · ");
}
function msgModalOpen() {
  if (typeof document === "undefined") return false;
  const c = career; if (!c) return false;
  const msgs = (typeof careerMsgEnsure === "function") ? careerMsgEnsure(c) : (c.messages || []);
  let changed = false;
  msgs.forEach(function (x) { if (!x.read) { x.read = true; changed = true; } });
  if (changed && typeof saveCareer === "function") saveCareer();
  msgModalOpenFlag = true;
  renderMsgModal();
  const el = document.getElementById("msg-modal"); if (el) el.classList.add("show");
  if (typeof playSound === "function") playSound("ui");
  return true;
}
function msgModalClose() {
  msgModalOpenFlag = false;
  const el = document.getElementById("msg-modal"); if (el) el.classList.remove("show");
  if (typeof hubOpenFlag !== "undefined" && hubOpenFlag) renderCareerHub();
}
function renderMsgModal() {
  if (typeof document === "undefined") return;
  const c = career; if (!c) return;
  const msgs = (typeof careerMsgEnsure === "function") ? careerMsgEnsure(c) : (c.messages || []);
  const list = document.getElementById("msg-list"); if (!list) return;
  const unEl = document.getElementById("msg-unread"); if (unEl) unEl.textContent = String(msgs.filter(function (x) { return !x.read; }).length);
  if (!msgs.length) {
    list.innerHTML = `<div class="comm-empty">아직 온 메시지가 없습니다 — 핵심 경기를 뛰면 감독님·구단·주변에서 메시지가 옵니다</div>`;
    return;
  }
  list.innerHTML = msgs.slice(0, 8).map(function (m) {
    const chosen = (m.chosen != null && m.choices && m.choices[m.chosen]) ? m.choices[m.chosen] : null;
    const txt = (typeof m.text === "function") ? m.text(c) : m.text;
    let html = `<div class="msg-item${chosen ? " done" : ""}" data-msg-id="${commEsc(m.id)}">` +
      `<div class="msg-from"><span class="msg-av">${commEsc(m.emoji || "💬")}</span><b>${commEsc(m.from)}</b><span class="msg-time">${commEsc(m.time || "")}</span></div>` +
      `<div class="msg-bubble them">${commEsc(txt)}</div>`;
    if (!chosen && m.choices && m.choices.length) {
      html += `<div class="msg-choices">` + m.choices.map(function (ch, i) { return `<button class="msg-choice" data-msg-id="${commEsc(m.id)}" data-idx="${i}" type="button"><b>${commEsc(ch.label)}</b></button>`; }).join("") + `</div>`;
    } else if (chosen) {
      html += `<div class="msg-bubble me">${commEsc(chosen.reply || "")}</div>`;
      const tx = careerMsgFxText(m.fxOut);
      if (tx) html += `<div class="msg-fx">${commEsc(tx)}</div>`;
      html += `<div class="msg-chosen-label">내 선택: ${commEsc(chosen.label)}</div>`;
    }
    html += `</div>`;
    return html;
  }).join("");
  list.querySelectorAll(".msg-choice").forEach(function (b) {
    b.addEventListener("click", function (e) {
      if (e && e.preventDefault) e.preventDefault();
      const r = careerMsgChoose(c, b.dataset.msgId, Number(b.dataset.idx));
      if (r && r.ok) { renderMsgModal(); if (typeof hubOpenFlag !== "undefined" && hubOpenFlag) renderCareerHub(); }
    });
  });
}

function careerHubCommHtml(c) {
  const posts = (c.community || []).slice(0, 16);
  const rows = posts.map(function (p, i) {
    const likes = Math.max(0, Math.floor(Number(p.likes) || 0));
    const views = (p.views && p.views > 0) ? p.views : ((typeof careerCommViews === "function") ? careerCommViews(likes, p.id || p.title) : 0);
    const cmtN = (p.comments || []).length;
    const tagCls = p.tag === "개념글" ? "concept" : (p.tag === "속보" ? "breaking" : (p.tag === "분석" ? "analysis" : "chat"));
    return `<button class="comm-row${i === 0 ? " top" : ""}" data-post-id="${commEsc(p.id)}" type="button">` +
      `<span class="cr-board s-${p.srcCls || "yg"}">${commEsc(p.src)}</span>` +
      `<span class="cr-tag t-${tagCls}">[${commEsc(p.tag || "잡담")}]</span>` +
      `<span class="cr-title">${commEsc(p.title)}</span>` +
      `<span class="cr-meta"><i>조회 ${views.toLocaleString("ko-KR")}</i><i>추천 <b>${likes}</b></i><i class="cr-cmt${cmtN ? " has" : ""}">댓글 [${cmtN}]</i></span>` +
    `</button>`;
  }).join("");
  const hot = careerCommOpinion(c);
  const pop = c.popularity == null ? 50 : c.popularity, chem = c.chemistry == null ? 50 : c.chemistry;
  return `<div class="hub-card wide hb-board" id="hub-comm-board">` +
    `<div class="hub-card-title"><span>💬 야구 커뮤니티 — 실시간 게시판</span><small>${posts.length}건 · 글 누르면 본문/댓글</small></div>` +
    `<div class="comm-list" id="comm-list">${rows || `<div class="comm-empty">아직 글이 없습니다</div>`}</div></div>` +
    `<div class="hub-card hb-hot"><div class="hub-card-title"><span>🔥 오늘의 여론</span><small>내 상태 자동 반영</small></div>` +
    `<div class="hb-hot-list">${hot.map((x) => `<div class="hb-hot-item"><b>${commEsc(x.t)}</b><span>${commEsc(x.b)}</span></div>`).join("")}</div>` +
    `<div class="hb-moodbars"><span class="mm">🔥 인기 <b>${pop}</b><span class="mbar"><i style="width:${pop}%"></i></span></span><span class="mm">🤝 팀 케미 <b>${chem}</b><span class="mbar"><i style="width:${chem}%"></i></span></span></div>` +
    `<button class="hb-comm-more" id="hub-comm-refresh" type="button">🔄 새 글 불러오기</button></div>` +
    `<div class="hub-card hb-hot hb-comm-note"><div class="hub-card-title"><span>📌 게시판 안내</span><small>야갤 · 엠팍 · 에펨코 · 뉴스</small></div>` +
    `<div class="cs-note">커뮤니티 글은 실제 경기 기록(홈런·호수비·실책·고타율·슬럼프)과 팀 순위/연승·병역·계약 떡밥에 맞춰 새로 올라옵니다. 글을 누르면 본문과 댓글 창이 열리고, 👍 추천을 누르면 추천수가 올라갑니다.</div></div>`;
}
function renderCareerHub() {
  const c = career; if (!c) return;
  if (typeof document === "undefined") return;
  careerCommEnsure(c);
  careerHubTopHtml(c);
  const tabs = document.querySelectorAll("#hub-tabs .hub-tab");
  for (let i = 0; i < tabs.length; i++) { const on = tabs[i].dataset.tab === hubTab; tabs[i].classList.toggle("active", on); if (tabs[i].setAttribute) tabs[i].setAttribute("aria-selected", on ? "true" : "false"); }
  const panes = { home: careerHubHomeHtml, train: careerHubTrainHtml, stand: careerHubStandHtml, comm: careerHubCommHtml };
  HUB_TABS.forEach(function (t) {
    const el = document.getElementById("hub-pane-" + t); if (!el) return;
    el.classList.toggle("active", t === hubTab);
    el.innerHTML = panes[t](c);
  });
  // 이벤트 연결
  const tr = document.getElementById("hub-pane-train");
  if (tr) tr.querySelectorAll(".hb-train-opt").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); careerSetTraining(b.dataset.train); }); });
  if (tr) tr.querySelectorAll(".hb-train-run").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); if (b.disabled) return; const r = careerTrainExecute(b.dataset.run); if (r && r.ok && typeof playSound === "function") playSound("nice"); renderCareerHub(); }); });   // 25차: 집중 훈련 직접 실행 버튼
  if (tr) tr.querySelectorAll("[data-precise-train]").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); if (b.disabled) return; const r = careerPreciseTrain(career); if (r && r.ok && typeof playSound === "function") playSound(r.unlocked ? "nice" : "tick"); renderCareerHub(); }); });   // 51차: 정밀(레이저) 송구 해금 훈련 버튼(-1pt)
  if (tr) tr.querySelectorAll(".hba-btn").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); if (b.disabled) return; const r = careerPitchUnlock(career, b.dataset.unlock); if (r && r.ok && typeof playSound === "function") playSound("nice"); renderCareerHub(); }); });   // 29차: 새 구종 습득 버튼
  const hp = document.getElementById("hub-club-list");
  if (hp) hp.querySelectorAll(".club-opt").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); careerClubPickFromHub(b.dataset.club); }); });
  // 30차: 시즌 결산 병역 이행 선택지
  const ms = document.getElementById("hub-mil-settle");
  if (ms) ms.querySelectorAll(".hbm-btn").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); if (b.disabled) return; careerMilSettleAct(b.dataset.milSettle, "hub"); }); });
  // 30차: 커뮤니티 게시판 글 클릭 → 본문/댓글 모달 · 새 글 불러오기
  const cb = document.getElementById("hub-comm-board");
  if (cb) cb.querySelectorAll(".comm-row").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); commModalOpen(b.dataset.postId); }); });
  const cr = document.getElementById("hub-comm-refresh");
  if (cr) cr.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); careerCommMore(career); renderCareerHub(); });
  const kt = document.getElementById("hb-kneel-train");
  if (kt) kt.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); if (kt.disabled) return; const r = careerKneelTrain(career); if (r && r.ok) { if (typeof playSound === "function") playSound(r.unlocked ? "nice" : "tick"); } renderCareerHub(); });
  // 33차: 내 선수 시그니처 폼 칩(타격폼 6종 · 투구폼 5종) → 저장 후 허브 다시 그리기
  const fc = document.getElementById("hub-form-card");
  if (fc) {
    fc.querySelectorAll(".hbf-chip[data-bat-form]").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); const r = careerSetForm("bat", b.dataset.batForm); if (r && typeof playSound === "function") playSound("ui"); renderCareerHub(); }); });
    fc.querySelectorAll(".hbf-chip[data-pitch-form]").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); const r = careerSetForm("pitch", b.dataset.pitchForm); if (r && typeof playSound === "function") playSound("ui"); renderCareerHub(); }); });
  }
  // 75차: 투수 보직 토글(SP/RP/CP) — 누르면 슬롯에 즉시 저장되고 허브를 다시 그린다
  const pr = document.getElementById("hb-prole-row");
  if (pr) pr.querySelectorAll(".hbp-chip[data-prole]").forEach(function (b) {
    b.addEventListener("click", function (e) {
      if (e && e.preventDefault) e.preventDefault();
      const r = careerSetPRole(b.dataset.prole);
      if (r && typeof playSound === "function") playSound("ui");
      renderCareerHub();
    });
  });
}



// ═════════════════════════════════════════════════════════════
// 18차: KBO 10구단 전체 선수단(1,037명) 열람 모달
// ═════════════════════════════════════════════════════════════
const rosterUi = { clubId: null, group: "all" };
function rosterModalOpen() { const m = document.getElementById("roster-modal"); return !!(m && m.classList && m.classList.contains("show")); }
function openRosterModal(clubId, group) {
  if (typeof document === "undefined") return false;
  const c = career;
  if (clubId && KBO_ROSTERS[clubId]) rosterUi.clubId = clubId;
  else if (!rosterUi.clubId || !KBO_ROSTERS[rosterUi.clubId]) rosterUi.clubId = (c && c.league === "kbo" && KBO_ROSTERS[c.club]) ? c.club : CAREER_CLUBS.kbo[0].id;
  if (group != null) rosterUi.group = group;
  renderRosterModal();
  const m = document.getElementById("roster-modal"); if (m) m.classList.add("show");
  if (typeof playSound === "function") playSound("ui");
  return true;
}
function closeRosterModal() { const m = document.getElementById("roster-modal"); if (m) m.classList.remove("show"); }
function renderRosterModal() {
  if (typeof document === "undefined") return;
  const id = rosterUi.clubId, grp = rosterUi.group;
  const list = (typeof careerKboRosterList === "function") ? careerKboRosterList(id) : [];
  const cnt = (typeof careerKboRosterCounts === "function") ? careerKboRosterCounts(id) : { total: list.length, "1": 0, Y: 0, M: 0, A: 0, core: 0 };
  const myClub = career && career.club === id;
  const sub = document.getElementById("rm-sub"); if (sub) sub.textContent = "10개 구단 · " + ((typeof careerKboFullTotal === "function") ? careerKboFullTotal().toLocaleString("ko-KR") : "1,037") + "명";
  const clubs = document.getElementById("rm-clubs");
  if (clubs) {
    clubs.innerHTML = CAREER_CLUBS.kbo.map(function (x) {
      const n = careerKboRosterCounts(x.id).total;
      return `<button class="rm-club${x.id === id ? " on" : ""}${x.id === (career && career.club) ? " mine" : ""}" data-club="${x.id}" type="button"><i style="background:${x.color}"></i><b>${commEsc(x.short)}</b><em>${n}</em></button>`;
    }).join("");
    clubs.querySelectorAll(".rm-club").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); rosterUi.clubId = b.dataset.club; renderRosterModal(); }); });
  }
  const filters = document.getElementById("rm-filters");
  // 27차: ⭐ 핵심 필터 추가 — 구단 핵심 140명(OVR 배지 대상)만 모아 보기
  const gDefs = [["all", "전체", cnt.total], ["1", "1군", cnt["1"]], ["Y", "육성", cnt.Y], ["M", "군보류", cnt.M], ["A", "활성", cnt.A], ["core", "⭐ 핵심", cnt.core]];
  if (filters) {
    filters.innerHTML = gDefs.map(function (g) { return `<button class="rm-flt${grp === g[0] ? " on" : ""}${g[0] === "core" ? " rm-flt-core" : ""}" data-grp="${g[0]}" type="button">${g[1]} <b>${g[2]}</b></button>`; }).join("");
    filters.querySelectorAll(".rm-flt").forEach(function (b) { b.addEventListener("click", function (e) { if (e && e.preventDefault) e.preventDefault(); rosterUi.group = b.dataset.grp; renderRosterModal(); }); });
  }
  const rows = list.filter(function (p) { return grp === "all" || (grp === "core" ? p.core : p.group === grp); });
  const listEl = document.getElementById("rm-list");
  if (listEl) {
    const head = `<div class="rm-row rm-hd"><span>등번호</span><span>이름</span><span>포지션</span><span>투타</span><span>구분</span></div>`;
    listEl.innerHTML = head + rows.map(function (p) {
      const ov = p.ovr;
      const ovBadge = ov ? `<em class="rm-ovr${ov.repDelta > 0 ? " up" : (ov.repDelta < 0 ? " down" : "")}" title="${commEsc("OVR " + ov.finalOvr + " (recOvr " + ov.recOvr + (ov.repDelta ? (ov.repDelta > 0 ? " +" : " ") + ov.repDelta : "") + ") · " + (ov.note || "2026 컨센서스"))}">${ov.finalOvr}</em>` : "";
      return `<div class="rm-row${p.core ? " core" : ""}"><span class="rm-num">${p.num ? "#" + commEsc(p.num) : "—"}</span><span class="rm-name">${commEsc(p.name)}${ovBadge}${p.core ? '<em class="rm-star">⭐</em>' : ''}</span><span class="rm-pos">${commEsc(p.posKr)}</span><span class="rm-bt">${commEsc(p.bt || "—")}</span><span class="rm-grp g-${p.group}">${commEsc(p.groupKr)}</span></div>`;
    }).join("");
  }
  const foot = document.getElementById("rm-foot");
  const baseOvr = (typeof careerClubBaseOvr === "function") ? careerClubBaseOvr(id) : null;
  if (foot) foot.textContent = careerClubName(id) + (myClub ? " (내 구단)" : "") + " 선수단 " + cnt.total + "명 · ⭐ 핵심 " + cnt.core + "명(상세 스텟·공식 구종) · 1군 " + cnt["1"] + " · 육성 " + cnt.Y + " · 군보류 " + cnt.M + " · 활성 " + cnt.A + (baseOvr != null ? (" · 2026 팀 평균 OVR " + baseOvr.toFixed(2)) : "");
}

// ── 18차: 자동 시뮬 요약 모달 ──
function showSimSummaryModal(sum) {
  if (typeof document === "undefined" || !sum) return;
  const m = document.getElementById("sim-modal"); if (!m) return;
  const c = career;
  const t = document.getElementById("sm-title");
  if (t) t.textContent = sum.simmed + "경기 자동 시뮬 — " + sum.w + "승 " + sum.d + "무 " + sum.l + "패";
  const b = document.getElementById("sm-body");
  if (b) {
    let html = "";
    html += `<div class="sm-line"><span>진행</span><b>${sum.from + 1}차전 ~ ${sum.to}차전</b><em>${sum.simmed}경기</em></div>`;
    html += `<div class="sm-line"><span>팀 순위</span><b>${sum.rankBefore}위 → ${sum.rankAfter}위</b><em>${sum.w}승 ${sum.d}무 ${sum.l}패</em></div>`;
    const d = sum.dSeason || {};
    if (c && c.pos === "P") html += `<div class="sm-line"><span>이번 구간 투구</span><b>${d.games || 0}경기 · ${d.k || 0}탈삼진 · ${d.wins || 0}승</b><em>실점 ${d.runs || 0}</em></div>`;
    else html += `<div class="sm-line"><span>이번 구간 타격</span><b>${d.ab || 0}타수 ${d.h || 0}안타 · ${d.hr || 0}홈런 · ${d.rbi || 0}타점</b><em>${(d.ab || 0) > 0 ? "타율 " + ((d.h || 0) / d.ab).toFixed(3).replace(/^0/, "") : "—"}</em></div>`;
    const recent = (sum.lines || []).slice(-6).map(function (g) { return `<span class="sm-g ${g.result === "승" ? "w" : (g.result === "패" ? "l" : "d")}">${g.no}차전 ${commEsc(careerClubShort(g.oppId))} ${g.result} ${g.score}</span>`; }).join("");
    if (recent) html += `<div class="sm-recent">${recent}</div>`;
    if (sum.seasonEnded) {
      if (sum.postseasonStarted) html += `<div class="sm-note good">🔥 정규시즌 ${sum.regularOut && sum.regularOut.regularRank ? sum.regularOut.regularRank + "위" : ""} — 가을야구 진출! 허브에서 가을야구를 이어가세요.</div>`;
      else if (sum.pending) html += `<div class="sm-note">📋 정규시즌 종료 — 시즌 결산이 완료되었습니다. 허브 홈에서 계약서를 확인하세요.</div>`;
    } else if (sum.nextOppId) html += `<div class="sm-note">⭐ 다음 핵심 경기: vs ${commEsc(careerClubShort(sum.nextOppId))} (${sum.to + 1}차전${sum.nextKeyTag ? " · " + commEsc(sum.nextKeyTag) : ""})</div>`;
    b.innerHTML = html;
  }
  m.classList.add("show");
}
function closeSimSummaryModal() { const m = document.getElementById("sim-modal"); if (m) m.classList.remove("show"); }

// ═════════════════════════════════════════════════════════════
// 20차: 자동 시뮬 "다다다닥" 라이브 티커 (커리어 허브)
//   · 자동 시뮬 클릭 → 한 번에 결과 모달로 점프하지 않고 전용 라이브 모달에서 한 경기씩 약 110ms 간격으로 굴려 보여 준다
//   · 날짜/라운드 · 매치업(점수) · 승/패/무 배지 · 최근 6~8경기 롤링 로그 · 팀 순위/승무패/승률 · 개인 성적(타자 AVG/OPS/HR/RBI/H-AB · 투수 ERA/W-L/SO/IP)
//   · 진행 바 k/N · ⚡ 즉시 끝내기(스킵) · 끝나면 결과 요약 + 확인 버튼
// ═════════════════════════════════════════════════════════════
const LIVE_SIM_STEP_MS = 110;
let liveSim = null;
function liveSimState() {
  if (!liveSim) return { active: false };
  return { active: !!liveSim.active, finished: !!liveSim.finished, skipped: !!liveSim.skipped, k: liveSim.k, total: liveSim.total, from: liveSim.from, target: liveSim.target,
    w: liveSim.w, d: liveSim.d, l: liveSim.l, logLen: liveSim.lines.length, last: liveSim.last ? { no: liveSim.last.no, opp: liveSim.last.oppShort, result: liveSim.last.result, score: liveSim.last.score, rank: liveSim.last.rank, avg: liveSim.last.season ? liveSim.last.season.avgText : null, ops: liveSim.last.season ? liveSim.last.season.opsText : null } : null };
}
function liveSimSet(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }
function liveSimOpen() {
  const c = career; if (!c || c.league !== "kbo") return null;
  const st = careerEnsureSeason(c);
  const from = c.games || 0;
  const target = careerKboNextKeyIndex(c, st);
  const total = Math.max(0, target - from);
  if (total <= 0) return null;
  const rowsB = careerStandingsView(c);
  const rankBefore = (rowsB.find(function (x) { return x.id === c.club; }) || {}).rank || 0;
  const sBefore = JSON.parse(JSON.stringify(c.season || zeroCareerStats()));
  liveSim = { active: true, c: c, from: from, target: target, total: total, k: 0, w: 0, d: 0, l: 0, lines: [], sBefore: sBefore, rankBefore: rankBefore,
    timer: null, skipped: false, finished: false, sum: null, last: null, lastTs: 0 };
  const m = document.getElementById("live-sim-modal"); if (m) m.classList.add("show");
  liveSimSet("ls-title", "⏩ 자동 시뮬 라이브 · " + careerClubShort(c.club));
  liveSimSet("ls-count", (from + 1) + "차전 / " + st.schedule.length);
  liveSimSet("ls-prog-text", "0 / " + total);
  const fill = document.getElementById("ls-prog-fill"); if (fill) fill.style.width = "0%";
  liveSimSet("ls-score", "다음 경기 준비 중…");
  const res = document.getElementById("ls-res"); if (res) { res.textContent = ""; res.className = "ls-res"; }
  const log = document.getElementById("ls-log"); if (log) log.innerHTML = "";
  const sm = (typeof careerSeasonSummary === "function") ? careerSeasonSummary(c) : null;
  liveSimSet("ls-stand", rankBefore + "위 · " + (sm ? "" : "") + (c.season || {}).games + "경기");
  liveSimSet("ls-bat", sm ? ("AVG " + sm.avgText + " · OPS " + sm.opsText + " · HR " + sm.hr + " · RBI " + sm.rbi + " · H/AB " + sm.h + "/" + sm.ab) : "");
  liveSimSet("ls-pit", sm ? ("ERA " + sm.eraText + " · " + sm.w + "승 " + sm.l + "패 · SO " + sm.k + " · IP " + sm.ipText) : "");
  const sb = document.getElementById("ls-skip-btn"); if (sb) { sb.classList.remove("hidden"); sb.disabled = false; }
  const ob = document.getElementById("ls-ok-btn"); if (ob) ob.classList.add("hidden");
  const sumEl = document.getElementById("ls-summary"); if (sumEl) { sumEl.innerHTML = ""; sumEl.classList.add("hidden"); }
  liveSim.lastTs = (typeof performance !== "undefined" ? performance.now() : Date.now());
  return liveSim;
}
function liveSimRenderStep(step) {
  if (!liveSim || !step) return;
  const sm = step.season || {};
  liveSimSet("ls-count", step.no + "차전 / " + step.total + (step.key ? " · ⭐ " + (step.keyTag || "핵심 경기") : ""));
  liveSimSet("ls-prog-text", liveSim.k + " / " + liveSim.total);
  const fill = document.getElementById("ls-prog-fill"); if (fill) fill.style.width = (liveSim.total ? Math.round(100 * liveSim.k / liveSim.total) : 0) + "%";
  const sc = document.getElementById("ls-score");
  if (sc) sc.innerHTML = `<span class="ls-team mine" style="color:${step.myColor || "#fff"}">${commEsc(step.myShort)}</span> <b class="ls-num">${commEsc(String(step.score).split(":")[0])}</b> <em>:</em> <b class="ls-num">${commEsc(String(step.score).split(":")[1] || "0")}</b> <span class="ls-team opp">${commEsc(step.oppShort)}</span>`;
  const res = document.getElementById("ls-res");
  if (res) { res.textContent = step.result; res.className = "ls-res " + (step.result === "승" ? "w" : (step.result === "패" ? "l" : "d")); }
  // 최근 6~8경기 롤링 로그 (최신이 맨 앞, 다다다닥 쌓임)
  const log = document.getElementById("ls-log");
  if (log) {
    log.innerHTML = liveSim.lines.slice(-8).reverse().map(function (g) {
      const cls = g.result === "승" ? "w" : (g.result === "패" ? "l" : "d");
      return `<span class="ls-log-item ${cls}"><i>${g.no}차전</i> <b>vs ${commEsc(g.oppShort)}</b> <em>${commEsc(g.result)}</em> <strong>${commEsc(g.score)}</strong></span>`;
    }).join("");
  }
  liveSimSet("ls-stand", step.rank + "위 · " + step.w + "승 " + step.d + "무 " + step.l + "패 · 승률 " + ((step.pct || 0) > 0 ? (step.pct).toFixed(3).replace(/^0/, "") : ".000"));
  liveSimSet("ls-bat", "AVG " + sm.avgText + " · OPS " + sm.opsText + " · HR " + sm.hr + " · RBI " + sm.rbi + " · H/AB " + sm.h + "/" + sm.ab);
  liveSimSet("ls-pit", "ERA " + sm.eraText + " · " + sm.w + "승 " + sm.l + "패 · SO " + sm.k + " · IP " + sm.ipText);
}
function liveSimStepOnce() {
  if (!liveSim || !liveSim.active) return false;
  const step = careerKboSimOne(liveSim.c);
  if (!step) return false;
  liveSim.k++;
  if (step.result === "승") liveSim.w++; else if (step.result === "패") liveSim.l++; else liveSim.d++;
  if (liveSim.lines.length < 40) liveSim.lines.push({ no: step.no, oppId: step.oppId, oppShort: step.oppShort, result: step.result, score: step.score });
  liveSim.last = step;
  liveSimRenderStep(step);
  return true;
}
function liveSimFinish() {
  if (!liveSim || liveSim.finished) return liveSim ? liveSim.sum : null;
  liveSim.finished = true; liveSim.active = false;
  if (liveSim.timer) { clearTimeout(liveSim.timer); liveSim.timer = null; }
  const acc = { from: liveSim.from, target: liveSim.target, k: liveSim.k, w: liveSim.w, d: liveSim.d, l: liveSim.l, lines: liveSim.lines, sBefore: liveSim.sBefore, rankBefore: liveSim.rankBefore };
  const sum = careerKboSimFinalize(liveSim.c, acc);
  liveSim.sum = sum;
  // 결과 요약 표시 + 확인 버튼
  const sb = document.getElementById("ls-skip-btn"); if (sb) sb.classList.add("hidden");
  const ob = document.getElementById("ls-ok-btn"); if (ob) ob.classList.remove("hidden");
  liveSimSet("ls-title", "⏩ 자동 시뮬 완료 — " + sum.simmed + "경기 " + sum.w + "승 " + sum.d + "무 " + sum.l + "패");
  const sumEl = document.getElementById("ls-summary");
  if (sumEl) {
    let html = "";
    html += `<div class="ls-sum-line"><span>진행</span><b>${sum.from + 1}차전 ~ ${sum.to}차전</b><em>${sum.simmed}경기</em></div>`;
    html += `<div class="ls-sum-line"><span>팀 순위</span><b>${sum.rankBefore}위 → ${sum.rankAfter}위</b><em>${sum.w}승 ${sum.d}무 ${sum.l}패</em></div>`;
    const d = sum.dSeason || {};
    if (liveSim.c && liveSim.c.pos === "P") html += `<div class="ls-sum-line"><span>이번 구간 투구</span><b>${d.games || 0}경기 · ${d.k || 0}탈삼진 · ${d.wins || 0}승</b><em>실점 ${d.runs || 0}</em></div>`;
    else html += `<div class="ls-sum-line"><span>이번 구간 타격</span><b>${d.ab || 0}타수 ${d.h || 0}안타 · ${d.hr || 0}홈런 · ${d.rbi || 0}타점</b><em>${(d.ab || 0) > 0 ? "타율 " + ((d.h || 0) / d.ab).toFixed(3).replace(/^0/, "") : "—"}</em></div>`;
    if (sum.seasonEnded) {
      if (sum.postseasonStarted) html += `<div class="ls-sum-note good">🔥 정규시즌 ${sum.regularOut && sum.regularOut.regularRank ? sum.regularOut.regularRank + "위" : ""} — 가을야구 진출! 허브에서 가을야구를 이어가세요.</div>`;
      else if (sum.pending) html += `<div class="ls-sum-note">📋 정규시즌 종료 — 시즌 결산이 완료되었습니다. 허브 홈에서 계약서를 확인하세요.</div>`;
    } else if (sum.nextOppId) html += `<div class="ls-sum-note">⭐ 다음 핵심 경기: vs ${commEsc(careerClubShort(sum.nextOppId))} (${sum.to + 1}차전${sum.nextKeyTag ? " · " + commEsc(sum.nextKeyTag) : ""})</div>`;
    sumEl.innerHTML = html; sumEl.classList.remove("hidden");
  }
  if (typeof playSound === "function") playSound(sum.w >= sum.l ? "nice" : "tick");
  return sum;
}
function liveSimPump() {
  if (!liveSim || !liveSim.active) return;
  const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
  const due = Math.max(1, Math.min(liveSim.total - liveSim.k, Math.floor((now - liveSim.lastTs) / LIVE_SIM_STEP_MS) || 1));
  liveSim.lastTs = now;
  for (let i = 0; i < due; i++) { if (!liveSimStepOnce()) break; }
  if (liveSim.k >= liveSim.total) { liveSimFinish(); return; }
  liveSim.timer = setTimeout(liveSimPump, LIVE_SIM_STEP_MS);
}
function careerLiveSimRun() {
  if (liveSim && liveSim.active) return liveSim.sum;
  const ls = liveSimOpen(); if (!ls) return null;
  liveSimPump();
  return liveSim;
}
// ⚡ 즉시 끝내기(스킵) — 남은 경기를 한 번에 마저 굴리고 결과 요약으로
function liveSimSkip() {
  if (!liveSim || liveSim.finished) return null;
  liveSim.skipped = true;
  if (liveSim.timer) { clearTimeout(liveSim.timer); liveSim.timer = null; }
  let guard = 0;
  while (liveSim.active && liveSim.k < liveSim.total && guard++ < 200) { if (!liveSimStepOnce()) break; }
  return liveSimFinish();
}
function liveSimClose() {
  const m = document.getElementById("live-sim-modal"); if (m) m.classList.remove("show");
  if (liveSim && liveSim.timer) { clearTimeout(liveSim.timer); liveSim.timer = null; }
  const wasFinished = liveSim && liveSim.finished;
  if (wasFinished) {
    // 확정: 허브·타이틀 갱신
    if (typeof refreshTitleUI === "function") refreshTitleUI();
    if (typeof updateCareerHUD === "function") updateCareerHUD();
    if (typeof renderCareerHub === "function" && typeof hubOpenFlag !== "undefined" && hubOpenFlag) renderCareerHub();
  }
  liveSim = null;
  return wasFinished;
}

// ── 18차: 허브 메인 버튼 동작 — 핵심 경기 시작 / 자동 시뮬 / 가을야구 ──
function careerHubPlayMain() {
  const c = career; if (!c) return null;
  if (c.pending) { careerResult = c.pending; showCareerResult(); return null; }
  const m = careerMil(c);
  if (m.status === "sangmu" || m.status === "active") { careerMilHubAction("serve"); return null; }
  if (c.postseason && c.postseason.active && c.postseason.series) { startCareerGame(); return null; }
  if (c.postseason && c.postseason.done && !c.postseason.active) { return careerPostseasonSettle(); }   // 가을야구 종료 → 시즌 결산
  if (c.league === "kbo") {
    const st = careerEnsureSeason(c);
    if ((c.games || 0) < KBO_SEASON_GAMES) {
      const tk = careerKboToNextKey(c);
      if (tk.n > 0) {
        // 20차: 바로 결과 모달로 점프하지 않고 라이브 티커로 한 경기씩 굴려 보여 준다
        return careerLiveSimRun();
      }
    }
  }
  startCareerGame();
  return null;
}
// 결과 카드 [다음 경기 ▶] 이후 — 다음 핵심 경기가 바로 앞이면 시작, 아니면 라이브 시뮬 티커 후 허브로
function careerAdvanceAfterResultCard() {
  const c = career; if (!c) return null;
  if (c.pending) { openCareerHub("home"); return null; }
  if (c.postseason && c.postseason.active && c.postseason.series) { startCareerGame(); return null; }
  if (c.league === "kbo" && (c.games || 0) < KBO_SEASON_GAMES) {
    const st = careerEnsureSeason(c);
    const nxt = st.schedule[c.games || 0];
    if (nxt && nxt.key) { startCareerGame(); return null; }
    openCareerHub("home");
    return careerLiveSimRun();
  }
  if (c.postseason && c.postseason.done && !c.postseason.active) { openCareerHub("home"); return null; }
  startCareerGame();
  return null;
}
// 가을야구 종료 후 시즌 결산 카드 띄우기
function careerPostseasonSettle() {
  const c = career; if (!c) return null;
  const out = (typeof careerSettleSeason === "function") ? careerSettleSeason(c) : null;
  refreshTitleUI(); updateCareerHUD();
  showCareerResult();
  return out;
}
function careerSetTraining(key) {
  if (!career) return null;
  const opt = careerTrainingOption(career.pos, key);
  career.training = opt.key === "none" ? null : opt.key;
  saveCareer();
  if (typeof playSound === "function") playSound("tick");
  renderCareerHub();
  return career.training;
}
function careerMilHubAction(action) {
  const c = career; if (!c) return null;
  const r = careerMilAct(c, action);
  if (r && r.ok) { if (typeof playSound === "function") playSound(r.win === false ? "boo" : "nice"); }
  else if (r && r.reason && typeof console !== "undefined") console.warn("mil:", r.reason);
  refreshTitleUI(); updateCareerHUD();
  renderCareerHub();
  return r;
}
function careerClubPickFromHub(id) {
  const c = career; if (!c || !c.pending) return null;
  const chosen = careerChooseClub(id); if (!chosen) return null;
  if (careerResult && careerResult.seasonEnd) careerResult.chosen = chosen;
  if (typeof playSound === "function") playSound("nice");
  hideCareerResult(); refreshTitleUI(); updateCareerHUD(); renderCareerHub();
  return chosen;
}
// 타이틀 복귀 시 허브 닫기 · 경기 중 팀 테마 적용
function careerHubCloseOnTitle() { hubOpenFlag = false; if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.remove("hub-open"); }
