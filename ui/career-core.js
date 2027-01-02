/**
 * ui/career-core.js — 커리어 상태·성장/시즌 평가·오퍼/계약·커뮤니티(데이터)·시즌 결산 결과 카드
 *   · 주요 진입점: newCareer/loadCareer/saveCareer/careerSanitize · careerOvr/careerScoreSeason/careerApplySeasonGrowth ·
 *     careerMakeOffers/careerChooseClub · careerReqs/careerMlbGoals · careerApplyGame · showCareerResult/hideCareerResult
 * · 의존성: data/teams-world.js (CAREER_*), engine/gameplay-sim.js (S).
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// 4차: 메인(타이틀) 화면 + 고교야구 → KBO → MLB 커리어
//   · 타이틀: 라이브 챔피언스 필드를 도는 카메라 위 DOM 글래스 메뉴 (새 3D 메시/텍스처 0)
//   · 커리어: 포지션 고정 RTTS(투수 P는 RTTS 투수) · 고교 3경기 → KBO 5경기 심사 → MLB
//   · 못 채우면 잔류·재도전("못하면 못가고") · localStorage 저장
//   · 리그 배율(15차 강화): 고교 구속×0.84·변화구/제구×0.82·타자 파워/컨택×0.85·수비/주력×0.86
//     / KBO ×1.00 / MLB 구속×1.12·변화구/제구×1.14·타자 파워/컨택×1.12·수비/주력×1.10
//     (바로 한 판은 항상 ×1.00 = 기존 밸런스 그대로)
// ═════════════════════════════════════════════════════════════
const CAREER_KEY = "baseball3d_v26_career";
// ── 42차(v0.40): 커리어 멀티 슬롯 — 최대 5개 동시 저장 · 전환 · 생성 · 삭제 · 레거시 자동 마이그레이션 ──
const CAREER_MAX_SLOTS = 5;
const CAREER_META_KEY = "baseball3d_v26_career_meta";        // { version: 1, activeId, updatedAt, slots: [{ id, updatedAt, summary }] }
const CAREER_SLOT_PREFIX = "baseball3d_v26_career_slot_";    // 슬롯 본문: baseball3d_v26_career_slot_{1..5}
let careerActiveSlot = null;      // 현재 활성 슬롯 ID (1~5 · 커리어가 없으면 null)
let careerNewSlotTarget = null;   // '새 커리어 시작' 모달에서 입단할 빈 슬롯 ID
const CAREER_POS = ["SS", "2B", "3B", "1B", "LF", "CF", "RF", "P", "C"];
const CAREER_POS_NAME = { SS: "유격수", "2B": "2루수", "3B": "3루수", "1B": "1루수", LF: "좌익수", CF: "중견수", RF: "우익수", P: "투수", C: "포수" };
// ── 75차(v0.72): 투수 보직(선발 SP · 중간 계투 RP · 마무리 CP) — 슬롯(career)별 독립 저장 · 옛 세이브는 SP 호환 ──
const CAREER_PROLES = ["SP", "RP", "CP"];
const CAREER_PROLE_LABEL = { SP: "SP 선발", RP: "RP 계투", CP: "CP 마무리" };
const CAREER_PROLE_DESC = { SP: "1·3~7회 핵심 타자 4~6명만 직접 투구 · 나머지 빠른 스킵", RP: "6~8회 접전·홀드 위기 핵심 타자 2~4명만 직접 투구", CP: "9회 등판 · 남은 아웃카운트/이닝 끝까지 전부 직접 투구" };
function careerPRole(c) { return (c && c.pRole === "RP") ? "RP" : ((c && c.pRole === "CP") ? "CP" : "SP"); }
function careerSetPRole(role) {
  const c = (typeof career !== "undefined" && career) ? career : ((typeof S !== "undefined" && S.career) ? S.career : null);
  if (!c || c.pos !== "P") return null;
  const r = (CAREER_PROLES.indexOf(role) >= 0) ? role : "SP";
  c.pRole = r;
  if (typeof S !== "undefined" && S.career && S.career !== c) S.career.pRole = r;
  if (typeof saveCareer === "function") saveCareer();
  return r;
}
const CAREER_LEAGUES = {
  // 15차: 리그별 상대 수준 격차 강화 — pitch(구속) · brk(변화구/제구) · contact(상대 타자 컨택) · power(상대 타자 파워) · field(수비) · run(주력)
  hs:  { key: "hs",  name: "고교야구", short: "고교", next: "kbo", games: 3, pitch: 0.91, brk: 0.82, mov: 0.50, contact: 0.85, power: 0.85, field: 0.86, run: 0.86, velMax: 1.007, goal: "KBO 드래프트", promo: "KBO 드래프트 지명", fail: "KBO 드래프트 미지명", stay: "고교야구 잔류" },   // 67차: pitch 0.84 → 0.91(고교 신인 vel 56 ×0.98 포심 135km/h) · velMax 1.007 = 유저 투수 최종 구속 상한(포심 152km/h) — careerStatMul("vel") 최대 1.195 여도 현실 상한. 40차: mov = 고교 투수 변화구 무브먼트 스텟(ax/ay) 0.50(제구 배율 brk 0.82 유지)
  kbo: { key: "kbo", name: "KBO 리그", short: "KBO",  next: "mlb", games: 144, pitch: 1.00, brk: 1.00, contact: 1.00, power: 1.00, field: 1.00, run: 1.00, velMax: 1.060, goal: "MLB 포스팅", promo: "MLB 포스팅 진출", fail: "MLB 포스팅 불발", stay: "KBO 리그 잔류" },   // 18차: KBO 144경기 정규시즌(10구단 라운드로빈) · 상위 5팀 가을야구 · 67차 velMax 1.060 = 포심 160km/h 상한
  mlb: { key: "mlb", name: "MLB",     short: "MLB",  next: null,  games: 0, pitch: 1.12, brk: 1.14, contact: 1.12, power: 1.12, field: 1.10, run: 1.10, velMax: 1.093, goal: "", promo: "", fail: "", stay: "" }   // 67차 velMax 1.093 = 포심 165km/h 상한
};
// ── 5차: 선수 스텟 상수 (야수 6대 스텟 · 투수 4대 스텟, 범위 30~99, 기준 60 = ×1.00) ──
const CAREER_STAT_BASE = 60, CAREER_STAT_MIN = 30, CAREER_STAT_MAX = 99;
const CAREER_STAT_KEYS = { P: ["vel", "ctl", "brk", "sta"], DEF: ["con", "pow", "spd", "arm", "fld", "eye"] };
const CAREER_STAT_LABEL = { con: "컨택", pow: "파워", spd: "주력", arm: "어깨", fld: "수비", eye: "선구안", vel: "구속", ctl: "제구", brk: "변화구", sta: "체력" };
const CAREER_STAT_WEIGHTS = { P: { vel: 0.30, ctl: 0.28, brk: 0.24, sta: 0.18 }, DEF: { con: 0.22, pow: 0.20, spd: 0.14, arm: 0.13, fld: 0.19, eye: 0.12 } };
const CAREER_CORE_STATS = { P: ["vel", "ctl"], C: ["fld", "arm"], SS: ["fld", "arm"], "2B": ["fld", "arm"], "3B": ["fld", "arm"], "1B": ["pow", "con"], LF: ["spd", "fld"], CF: ["spd", "fld"], RF: ["spd", "fld"] };
// 고교 신입 시작값 (포지션 특성 반영 · 48~59 · 시작 OVR 54~55 → S등급 성장 시 OVR 60+ 로 KBO 지명 가능)
const CAREER_START_STATS = {
  SS: { con: 56, pow: 51, spd: 57, arm: 58, fld: 58, eye: 53 },
  "2B": { con: 56, pow: 50, spd: 56, arm: 53, fld: 57, eye: 55 },
  "3B": { con: 54, pow: 57, spd: 50, arm: 59, fld: 54, eye: 52 },
  "1B": { con: 56, pow: 58, spd: 48, arm: 54, fld: 54, eye: 53 },
  LF: { con: 54, pow: 57, spd: 56, arm: 54, fld: 54, eye: 52 },
  CF: { con: 53, pow: 52, spd: 59, arm: 54, fld: 56, eye: 52 },
  RF: { con: 55, pow: 56, spd: 53, arm: 58, fld: 53, eye: 52 },
  C: { con: 54, pow: 54, spd: 48, arm: 58, fld: 58, eye: 53 },
  P: { vel: 56, ctl: 54, brk: 52, sta: 55 }
};
// ── 83차(v0.80): 커리어 신입 아키타입 6종(야수 3 · 투수 3) + 기본 패시브 ──
//   · 초기 스텟 = 포지션 기본값(CAREER_START_STATS) + 델타. 델타 총합은 6종 모두 0 — 포지션 기본 총합과 동일(균형)
//   · 88차(v0.85): 신입 아키타입 선택 제거 — 새 커리어는 archetype null(포지션 기본 균형 스텟). 유효한 archetype 이 이미 있는 기존 세이브만 유지
//   · 기본 패시브는 커리어 경기(S.careerOn)에서만 미세 보정 — '바로 한 판'은 100% 0-diff
const CAREER_ARCHETYPES = {
  cleanup:     { id: "cleanup",     group: "DEF", icon: "💥", name: "클린업 히터",     role: "장타형",     deltas: { pow: 7, arm: 2, con: -3, spd: -4, fld: -2 }, passiveName: "클린업의 위압감", passiveDesc: "장타 배럴·비거리 보정 +2%" },
  tablesetter: { id: "tablesetter", group: "DEF", icon: "🎯", name: "테이블 세터",     role: "컨택·출루형", deltas: { con: 6, eye: 4, spd: 2, pow: -7, fld: -2, arm: -3 }, passiveName: "끈질긴 눈", passiveDesc: "존 경계 파울 커트·컨택 보정 +2%" },
  ironglove:   { id: "ironglove",   group: "DEF", icon: "🛡️", name: "아이언 글러브",   role: "수비형",     deltas: { fld: 7, arm: 4, spd: 2, pow: -7, con: -3, eye: -3 }, passiveName: "철벽 반응", passiveDesc: "수비 다이빙·반응 반경·송구 정확 보정 +3%" },
  fireballer:  { id: "fireballer",  group: "P",   icon: "🔥", name: "파이어볼러",       role: "구속형",     deltas: { vel: 7, sta: 2, ctl: -5, brk: -4 }, passiveName: "묵직한 구위", passiveDesc: "포심·투심 구위·헛스윙 보정 +2%" },
  breaker:     { id: "breaker",     group: "P",   icon: "🌀", name: "브레이킹 마스터", role: "변화구형",   deltas: { brk: 7, vel: 1, ctl: -4, sta: -4 }, passiveName: "날카로운 각도", passiveDesc: "변화구 무브먼트·헛스윙 보정 +3%" },
  command:     { id: "command",     group: "P",   icon: "🧭", name: "커맨드 에이스",   role: "제구형",     deltas: { ctl: 7, sta: 3, vel: -6, brk: -4 }, passiveName: "칼제구", passiveDesc: "릴리스 퍼펙트 존·코너 정밀도 보정 +3%" }
};
const CAREER_ARCH_ORDER = { DEF: ["cleanup", "tablesetter", "ironglove"], P: ["fireballer", "breaker", "command"] };
const CAREER_ARCH_DEFAULT = { DEF: "tablesetter", P: "fireballer" };   // 88차: 명시적 arch 호환 보정용 기본값(careerSanitize 는 더 이상 null 을 채우지 않는다)
function careerArchGroup(pos) { return (pos === "P") ? "P" : "DEF"; }
function careerArchList(pos) { const g = careerArchGroup(pos); return CAREER_ARCH_ORDER[g].map(function (id) { return CAREER_ARCHETYPES[id]; }); }
function careerArchSanitize(pos, arch) {
  const g = careerArchGroup(pos);
  return (typeof arch === "string" && CAREER_ARCHETYPES[arch] && CAREER_ARCHETYPES[arch].group === g) ? arch : CAREER_ARCH_DEFAULT[g];
}
function careerArchOf(c) { return (c && CAREER_ARCHETYPES[c.archetype]) ? CAREER_ARCHETYPES[c.archetype] : null; }
// 기본 패시브 발동 여부 — 커리어 경기(S.careerOn) + 해당 아키타입일 때만 true ('바로 한 판' 0-diff)
function careerArchOn(id) { return !!(typeof S !== "undefined" && S.careerOn && S.career && S.career.archetype === id && CAREER_ARCHETYPES[id]); }
// ── 기본 패시브 미세 보정값 (엔진에서 호출 · 커리어 경기 한정) ──
function careerArchReach() { return careerArchOn("ironglove") ? 1.04 : 1; }                       // 「철벽 반응」 수비 포구·반응 반경 ×1.04
function careerArchThrowAcc() { return careerArchOn("ironglove") ? 0.97 : 1; }                    // 「철벽 반응」 정밀 송구 정확 보정 +3% (조준 반경 ×0.97)
function careerArchBrkMul(key) { return (careerArchOn("breaker") && key !== "four" && key !== "two") ? 1.03 : 1; }   // 「날카로운 각도」 변화구 무브먼트 +3%
function careerArchHeatMul() { return careerArchOn("fireballer") ? 0.98 : 1; }                    // 「묵직한 구위」 포심·투심 헛스윙 +2% (AI contactProb ×0.98)
function careerArchBreakWhiffMul() { return careerArchOn("breaker") ? 0.97 : 1; }                // 「날카로운 각도」 변화구 헛스윙 +3% (AI contactProb ×0.97)
function careerArchGaugeMul() { return careerArchOn("command") ? 1.03 : 1; }                     // 「칼제구」 퍼펙트·코너 판정 허용 폭 +3%
function careerArchScatterMul() { return careerArchOn("command") ? 0.97 : 1; }                   // 「칼제구」 릴리스 산포 −3%
// ═════════════════════════════════════════════════════════════
// 85차(v0.82): FC 25 스타일 멀티 마인드맵 스킬 트리 — 집중 훈련(trainPts) 전면 교체
//   · 허브 탭 '집중 훈련' → '🌳 스킬 트리' (89차(v0.86): 포지션 그룹당 4개 보드 · 5열×3행 · 76노드 · 상단 서브 탭 + SVG 연결선)
//   · SP: 새 커리어 6 · 경기 종료 +1 + 5경기마다 +1 · 시즌 결산 등급(S+5 · A+4 · B+3 · C+2 · D+1) · 승급 +4  (89차 v0.86)
//   · 노드 상태: 잠김 / 해금 가능 / 해금됨 / 기본 보유 / 골든 패시브(왕관) / 최종 보스(👑 스위퍼 — 89차)
//   · 초기화 2종(이 트리 · 전체) — 사용 SP 100% 환불 + 스텟·구종·특수기 원복 (포심 four 는 항상 유지 — 89차)
//   · 패시브는 전부 careerSkillOn() 가드 — 커리어 경기(S.careerOn && S.career.skillNodes) 한정, '바로 한 판' 0-diff
// ═════════════════════════════════════════════════════════════
const CAREER_SP_START = 6;
const CAREER_SP_GAME_GAIN = 1;
const CAREER_SP_GAME5_BONUS = 1;       // 89차: 5경기마다 보너스 +1 SP
const CAREER_SP_PROMOTE_GAIN = 4;
const CAREER_SP_GRADE_GAIN = { S: 5, A: 4, B: 3, C: 2, D: 1 };   // 89차: S+5 · A+4 · B+3 · C+2 · D+1
// ═════════════════════════════════════════════════════════════
// 90차(v0.87): 시즌 어워드 & 트로피 진열장
//   · 시즌 결산(careerCompleteSeasonBlock)에서만 판정·지급 — '바로 한 판'·엔진 플레이 0-diff
//   · evaluateSeasonAwards(c, seasonRec, pos, ctx): 리그 스케일(고교 3경기 · KBO 144경기 · MLB 5경기)에 맞춘 현실 컷오프
//   · 보상: MVP +3 SP · 나머지 +2 SP 즉시 지급(careerSpEarn) · c.awards 통산 기록(중복 0: year+league+id)
//   · UI: 시즌 결산 황금 트로피 배너(#cr-awards) · 허브 홈 🏆 트로피 진열장(#hub-trophy-case) · 커뮤니티 축하 글 1~2개
// ═════════════════════════════════════════════════════════════
const CAREER_AWARD_SP_MVP = 3;
const CAREER_AWARD_SP = 2;
const CAREER_AWARDS = {
  // 고교야구 — 시즌 3경기 스케일
  hs_mvp:       { order: 1,  name: "고교 최우수선수상 (MVP)", short: "고교 MVP",       icon: "🏆", league: "hs",  bonusSp: CAREER_AWARD_SP_MVP, mvp: true },
  hs_pitcher:   { order: 2,  name: "고교 우수투수상",          short: "고교 우수투수",  icon: "⚾", league: "hs",  bonusSp: CAREER_AWARD_SP },
  hs_batting:   { order: 3,  name: "고교 타격상",              short: "고교 타격상",    icon: "🏏", league: "hs",  bonusSp: CAREER_AWARD_SP },
  hs_hr:        { order: 4,  name: "고교 홈런상",              short: "고교 홈런상",    icon: "💥", league: "hs",  bonusSp: CAREER_AWARD_SP },
  hs_goldglove: { order: 5,  name: "고교 수비상",              short: "고교 수비상",    icon: "🛡️", league: "hs",  bonusSp: CAREER_AWARD_SP },
  // KBO — 144경기(시뮬 132 + 직접 12) 스케일
  kbo_mvp:       { order: 10, name: "KBO 정규시즌 MVP",     short: "KBO MVP",     icon: "👑", league: "kbo", bonusSp: CAREER_AWARD_SP_MVP, mvp: true },
  kbo_rookie:    { order: 11, name: "KBO 신인왕",           short: "KBO 신인왕",   icon: "⭐", league: "kbo", bonusSp: CAREER_AWARD_SP },
  kbo_goldglove: { order: 12, name: "KBO 골든글러브",       short: "골든글러브",   icon: "🥇", league: "kbo", bonusSp: CAREER_AWARD_SP },
  kbo_wins:      { order: 13, name: "KBO 다승왕",           short: "다승왕",       icon: "🏅", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  kbo_era:       { order: 14, name: "KBO 평균자책점 1위",   short: "ERA 1위",     icon: "🎯", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  kbo_so:        { order: 15, name: "KBO 탈삼진왕",         short: "탈삼진왕",     icon: "⚡", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  kbo_sv:        { order: 16, name: "KBO 세이브왕",         short: "세이브왕",     icon: "🔒", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  kbo_hld:       { order: 17, name: "KBO 홀드왕",           short: "홀드왕",       icon: "📌", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  kbo_avg:       { order: 18, name: "KBO 타격왕",           short: "타격왕",       icon: "🏏", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  kbo_hr:        { order: 19, name: "KBO 홈런왕",           short: "홈런왕",       icon: "💥", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  kbo_rbi:       { order: 20, name: "KBO 타점왕",           short: "타점왕",       icon: "💯", league: "kbo", bonusSp: CAREER_AWARD_SP, title: true },
  // MLB — 시즌 5경기 스케일
  mlb_mvp: { order: 30, name: "MLB MVP",                short: "MLB MVP",        icon: "👑", league: "mlb", bonusSp: CAREER_AWARD_SP_MVP, mvp: true },
  mlb_roy: { order: 31, name: "MLB Rookie of the Year", short: "신인왕",         icon: "⭐", league: "mlb", bonusSp: CAREER_AWARD_SP },
  mlb_cy:  { order: 32, name: "MLB Cy Young",           short: "Cy Young",       icon: "🔥", league: "mlb", bonusSp: CAREER_AWARD_SP },
  mlb_gg:  { order: 33, name: "MLB Gold Glove",         short: "Gold Glove",     icon: "🥇", league: "mlb", bonusSp: CAREER_AWARD_SP },
  mlb_ss:  { order: 34, name: "MLB Silver Slugger",     short: "Silver Slugger", icon: "💥", league: "mlb", bonusSp: CAREER_AWARD_SP }
};
// ═════════════════════════════════════════════════════════════
// 89차(v0.86): FC 25 풀사이즈 4보드 스킬 트리 — 포지션당 4보드 · 5열 × 3행(일부 4행) · P 38노드 + DEF 38노드 = 76노드
//   · 투수: 🔥 구위 & 직구(p_vel) · 🌀 변화구 & 구종(p_brk) · 🧭 제구 & 커맨드(p_ctl) · 🫀 체력 & 멘탈(p_sta)
//   · 야수: 💥 파워 & 거포(d_pow) · 🎯 컨택 & 선구(d_con) · ⚡ 주루 & 기동(d_spd NEW) · 🛡️ 수비 & 어깨(d_fld)
//   · 신인 투수는 '포심(four)' 단일 시작 — 슬라이더(1)·체인지업(1)·투심(1)·커브(2)·포크(2)·👑스위퍼(4) 를 SP 로 해금
//   · 최종 보스 p_pitch_sweeper(👑 스위퍼 · 4 SP): reqCount(커브·슬라이더 각도 강화·포크 중 2개 이상) '또는' reqAny(변화구 극한)
//   · 모든 패시브는 careerSkillOn() 가드 — 커리어 경기(S.careerOn && S.career.skillNodes) 한정, '바로 한 판' 0-diff
// ═════════════════════════════════════════════════════════════
const CAREER_SKILL_TREES = {
  P: [
    { id: "p_vel", group: "P", name: "구위 & 직구", icon: "🔥", sub: "구속 · 포심 · 투심", nodes: [
      { id: "p_vel_1", name: "구속의 시작", cost: 1, col: 1, row: 2, stats: { vel: 4 }, fx: "구속 +4", desc: "직구 회전을 끌어올려 구속을 +4 올린다." },
      { id: "p_vel_2", name: "구속 강화", cost: 2, col: 2, row: 1, req: ["p_vel_1"], stats: { vel: 5 }, fx: "구속 +5", desc: "포심 그립을 다듬어 구속을 +5 올린다." },
      { id: "p_four_rise", name: "라이징 포심", cost: 2, col: 2, row: 2, req: ["p_vel_1"], fx: "포심 타구 질 −4%", desc: "높은 릴리스에서 뻗는 포심 — 상대의 포심 타구 질을 −4% 누른다." },
      { id: "p_vel_heavy", name: "헤비 볼", cost: 2, col: 2, row: 3, req: ["p_vel_1"], fx: "포심·투심 헛스윙 +4%", desc: "묵직한 공끝 — 포심·투심 헛스윙 +4%." },
      { id: "p_vel_3", name: "구속 극한", cost: 2, col: 3, row: 1, req: ["p_vel_2"], stats: { vel: 6 }, fx: "구속 +6", desc: "하체 회전을 더해 구속을 +6 올린다." },
      { id: "p_vel_ride", name: "구위 압박", cost: 2, col: 3, row: 2, req: ["p_four_rise"], fx: "포심·투심 유인구 추격 +6%", desc: "직구에 지친 타자가 배트를 끌어내게 — 포심·투심 유인구 추격 +6%." },
      { id: "p_vel_two", name: "강속 투심 시너지", cost: 2, col: 3, row: 3, req: ["p_vel_heavy"], fx: "투심 타구 질 −6%", desc: "포심과 같은 팔 터널의 투심 — 투심 타구 질 −6%." },
      { id: "p_vel_4", name: "구속 그 이상", cost: 3, col: 4, row: 1, req: ["p_vel_3"], stats: { vel: 6 }, fx: "구속 +6", desc: "한계 직구 — 구속을 +6 더 올린다." },
      { id: "p_vel_tunnel", name: "직구 원투 펀치", cost: 2, col: 4, row: 3, req: ["p_vel_two"], fx: "포심·투심 타구 질 −4%", desc: "같은 팔로 내리꽂는 포심·투심 — 타구 질 −4%." },
      { id: "p_vel_gold", name: "하이 라이저", cost: 3, col: 5, row: 2, reqAny: ["p_vel_4", "p_vel_tunnel"], gold: true, fx: "포심·투심 타구 질 −8% · 헛스윙 +6%", desc: "높은 릴리스에서 내리꽂는 포심·투심 — 타구 질 −8%, 헛스윙 +6%." }
    ] },
    { id: "p_brk", group: "P", name: "변화구 & 구종", icon: "🌀", sub: "변화구 · 구종 해금", nodes: [
      { id: "p_brk_1", name: "변화구 감각", cost: 1, col: 1, row: 2, stats: { brk: 4 }, fx: "변화구 +4", desc: "손목 회전을 키운다 — 변화구 스텟 +4." },
      { id: "p_pitch_two", name: "투심", cost: 1, col: 2, row: 1, req: ["p_brk_1"], pitch: "two", fx: "구종 해금 — 투심", desc: "새 구종 투심을 습득해 경기에서 던질 수 있다." },
      { id: "p_pitch_slider", name: "슬라이더", cost: 1, col: 2, row: 2, req: ["p_brk_1"], pitch: "slider", fx: "구종 해금 — 슬라이더", desc: "새 구종 슬라이더를 습득해 경기에서 던질 수 있다." },
      { id: "p_pitch_change", name: "체인지업", cost: 1, col: 2, row: 3, req: ["p_brk_1"], pitch: "change", fx: "구종 해금 — 체인지업", desc: "새 구종 체인지업을 습득해 경기에서 던질 수 있다." },
      { id: "p_pitch_curve", name: "커브", cost: 2, col: 3, row: 1, req: ["p_pitch_two"], pitch: "curve", fx: "구종 해금 — 커브", desc: "새 구종 커브를 습득해 경기에서 던질 수 있다." },
      { id: "p_brk_slider_ang", name: "슬라이더 각도 강화", cost: 2, col: 3, row: 2, req: ["p_pitch_slider"], fx: "슬라이더 횡 무브먼트 +10%", desc: "슬라이더 각을 더 날카롭게 — 가로로 휘는 폭 +10%." },
      { id: "p_brk_change_drop", name: "체인지업 낙차 강화", cost: 2, col: 3, row: 3, req: ["p_pitch_change"], fx: "체인지업 종 무브먼트 +10%", desc: "체인지업이 손에서 떨어지는 낙차 +10%." },
      { id: "p_brk_2", name: "변화구 극한", cost: 2, col: 4, row: 1, reqAny: ["p_pitch_curve", "p_brk_slider_ang", "p_brk_change_drop"], stats: { brk: 6 }, fx: "변화구 +6", desc: "변화구 스텟을 +6 올린다." },
      { id: "p_pitch_fork", name: "포크", cost: 2, col: 4, row: 3, req: ["p_brk_change_drop"], pitch: "fork", fx: "구종 해금 — 포크", desc: "새 구종 포크를 습득해 경기에서 던질 수 있다." },
      { id: "p_pitch_sweeper", name: "스위퍼", cost: 4, col: 5, row: 2, reqCount: ["p_pitch_curve", "p_brk_slider_ang", "p_pitch_fork"], reqCountNeed: 2, reqAny: ["p_brk_2"], links: ["p_pitch_curve", "p_brk_slider_ang", "p_pitch_fork", "p_brk_2"], pitch: "sweeper", gold: true, boss: true, fx: "구종 해금 — 👑 스위퍼", desc: "최종 보스 결정구 — 가로로 두 배 더 휩쓰는 스위퍼를 습득한다. 선행: 커브·슬라이더 각도 강화·포크 중 2개 이상 또는 변화구 극한." }
    ] },
    { id: "p_ctl", group: "P", name: "제구 & 커맨드", icon: "🧭", sub: "제구 · 커맨드", nodes: [
      { id: "p_ctl_1", name: "제구 기본", cost: 1, col: 1, row: 2, stats: { ctl: 4 }, fx: "제구 +4", desc: "릴리스 방향을 잡아 제구를 +4 올린다." },
      { id: "p_ctl_2", name: "제구 강화", cost: 2, col: 2, row: 1, req: ["p_ctl_1"], stats: { ctl: 5 }, fx: "제구 +5", desc: "제구 스텟을 +5 올린다." },
      { id: "p_ctl_first", name: "초구 스트라이크", cost: 1, col: 2, row: 2, req: ["p_ctl_1"], fx: "0-0 초구 게이지 폭 +8%", desc: "초구는 무조건 스트라이크 — 0-0 초구 제구 게이지 판정 폭 +8%." },
      { id: "p_ctl_2s", name: "2S 결정구 제구", cost: 2, col: 2, row: 3, req: ["p_ctl_1"], fx: "2S 게이지 판정 폭 +8%", desc: "2스트라이크 승부처의 결정구 제구 — 2S 게이지 판정 폭 +8%." },
      { id: "p_ctl_paint", name: "보더라인 마스터", cost: 2, col: 3, row: 1, req: ["p_ctl_2"], fx: "제구 게이지 판정 폭 +8%", desc: "스트라이크 존 가장자리를 찌르는 제구 — 제구 게이지 판정 폭 +8%." },
      { id: "p_ctl_plus", name: "PERFECT+ 확장", cost: 2, col: 3, row: 2, reqAny: ["p_ctl_first", "p_ctl_2s"], fx: "PERFECT+ 구간 폭 +20%", desc: "정중앙 초정밀 릴리스 — PERFECT+ 구간 폭 +20%." },
      { id: "p_ctl_grip", name: "손끝 감각", cost: 1, col: 4, row: 1, req: ["p_ctl_paint"], stats: { ctl: 3 }, fx: "제구 +3", desc: "손끝 감각을 깨워 제구를 +3 올린다." },
      { id: "p_ctl_3", name: "제구 극한", cost: 2, col: 4, row: 3, req: ["p_ctl_2s"], stats: { ctl: 6 }, fx: "제구 +6", desc: "제구 스텟을 +6 더 올린다." },
      { id: "p_ctl_gold", name: "핀포인트 에이스", cost: 3, col: 5, row: 2, reqAny: ["p_ctl_plus", "p_ctl_grip", "p_ctl_3"], gold: true, fx: "산포 −15% · PERFECT+ +30%", desc: "핀포인트 에이스 — 모든 릴리스 산포 −15%, PERFECT+ 구간 폭 +30%." }
    ] },
    { id: "p_sta", group: "P", name: "체력 & 멘탈", icon: "🫀", sub: "체력 · 위기 관리", nodes: [
      { id: "p_sta_1", name: "체력 단련", cost: 1, col: 1, row: 2, stats: { sta: 5 }, fx: "체력 +5", desc: "체력을 +5 올려 긴 이닝을 버틴다." },
      { id: "p_sta_2", name: "이닝 소화", cost: 2, col: 2, row: 1, req: ["p_sta_1"], stats: { sta: 6 }, fx: "체력 +6", desc: "체력을 +6 더 올려 선발 이닝 소화력을 높인다." },
      { id: "p_sta_fat", name: "피로 감소", cost: 2, col: 2, row: 2, req: ["p_sta_1"], fx: "투구 체력 소모 −12%", desc: "효율적인 투구 폼 — 한 경기 투구 체력 소모 −12%." },
      { id: "p_sta_runner", name: "주자 억제", cost: 2, col: 2, row: 3, req: ["p_sta_1"], fx: "주자 있을 때 산포 −10%", desc: "주자를 신경 쓰지 않고 던진다 — 주자 있을 때 릴리스 산포 −10%." },
      { id: "p_sta_3", name: "체력 극한", cost: 2, col: 3, row: 1, req: ["p_sta_2"], stats: { sta: 8 }, fx: "체력 +8", desc: "체력을 +8 더 올려 완투 체력을 만든다." },
      { id: "p_sta_focus", name: "승부처 집중", cost: 2, col: 3, row: 2, reqAny: ["p_sta_fat", "p_sta_runner"], fx: "득점권 게이지 폭 +10%", desc: "승부처 집중력 — 득점권에서 제구 게이지 판정 폭 +10%." },
      { id: "p_mnd_clutch", name: "위기 탈출", cost: 2, col: 3, row: 3, req: ["p_sta_runner"], fx: "득점권 산포 −15%", desc: "주자가 득점권에 있을 때 릴리스 산포 −15%." },
      { id: "p_sta_gear", name: "승부처 구속", cost: 2, col: 4, row: 1, req: ["p_sta_3"], fx: "득점권 구속 +2km/h", desc: "승부처에서 한 단계 더 — 득점권 구속 +2km/h." },
      { id: "p_sta_gold", name: "강심장 에이스", cost: 3, col: 5, row: 2, reqAny: ["p_sta_focus", "p_mnd_clutch", "p_sta_gear"], gold: true, fx: "득점권 산포 −10% · 구속 +3km/h", desc: "큰 경기일수록 강해진다 — 득점권 산포 −10%, 구속 +3km/h." }
    ] }
  ],
  DEF: [
    { id: "d_pow", group: "DEF", name: "파워 & 거포", icon: "💥", sub: "파워 · 장타", nodes: [
      { id: "d_pow_1", name: "장타의 기초", cost: 1, col: 1, row: 2, stats: { pow: 4 }, fx: "파워 +4", desc: "배트 스윙을 키워 파워를 +4 올린다." },
      { id: "d_pow_2", name: "파워 강화", cost: 2, col: 2, row: 1, req: ["d_pow_1"], stats: { pow: 5 }, fx: "파워 +5", desc: "파워 스텟을 +5 올린다." },
      { id: "d_pow_pull", name: "당겨치기 강타", cost: 2, col: 2, row: 2, req: ["d_pow_1"], fx: "당겨친 타구 질 +8%", desc: "배트가 앞서 나와 당겨치는 타구의 질 +8%." },
      { id: "d_pow_launch", name: "발사각 마스터", cost: 2, col: 2, row: 3, req: ["d_pow_1"], fx: "타구 발사각 +3°", desc: "공을 띄우는 스윙 — 타구 발사각을 +3° 올린다." },
      { id: "d_pow_3", name: "파워 극한", cost: 2, col: 3, row: 1, req: ["d_pow_2"], stats: { pow: 6 }, fx: "파워 +6", desc: "파워 스텟을 +6 더 올린다." },
      { id: "d_pow_oppo", name: "밀어치기 장인", cost: 2, col: 3, row: 2, req: ["d_pow_pull"], fx: "반대 방향 타구 질 +8%", desc: "늦게 걸려 오른쪽으로 밀어치는 타구의 질 +8%." },
      { id: "d_pow_first", name: "초구 킬러", cost: 1, col: 3, row: 3, req: ["d_pow_launch"], fx: "0-0 초구 타이밍 창 +8%", desc: "초구부터 시동 — 0-0 초구 스윙 타이밍 창 +8%." },
      { id: "d_pow_4", name: "파워 그 이상", cost: 3, col: 4, row: 1, req: ["d_pow_3"], stats: { pow: 6 }, fx: "파워 +6", desc: "파워 스텟을 +6 더 올려 담장을 넘긴다." },
      { id: "d_pow_exit", name: "배럴 강타", cost: 2, col: 4, row: 3, req: ["d_pow_first"], fx: "타구 속도 +3%", desc: "강한 배럴 임팩트 — 타구 속도 +3%." },
      { id: "d_pow_gold", name: "클러치 거포", cost: 3, col: 5, row: 2, reqAny: ["d_pow_oppo", "d_pow_4", "d_pow_exit"], gold: true, fx: "득점권 장타 질 +10%", desc: "주자가 득점권에 있을 때 GOOD 이상 타구의 질 +10%." }
    ] },
    { id: "d_con", group: "DEF", name: "컨택 & 선구", icon: "🎯", sub: "컨택 · 선구안", nodes: [
      { id: "d_con_1", name: "컨택 기본", cost: 1, col: 1, row: 2, stats: { con: 4 }, fx: "컨택 +4", desc: "컨택 스텟을 +4 올린다." },
      { id: "d_con_2", name: "컨택 강화", cost: 2, col: 2, row: 1, req: ["d_con_1"], stats: { con: 5 }, fx: "컨택 +5", desc: "컨택 스텟을 +5 올린다." },
      { id: "d_eye_1", name: "선구안 훈련", cost: 1, col: 2, row: 2, req: ["d_con_1"], stats: { eye: 5 }, fx: "선구안 +5", desc: "선구안 스텟을 +5 올린다." },
      { id: "d_con_bad", name: "배드볼 히터", cost: 2, col: 2, row: 3, req: ["d_con_1"], fx: "존 밖 보더라인 커트 폭 +8%", desc: "배드볼도 커트해 살린다 — 존 밖 보더라인 커트 허용 폭 +8%." },
      { id: "d_con_3", name: "컨택 극한", cost: 2, col: 3, row: 1, req: ["d_con_2"], stats: { con: 6 }, fx: "컨택 +6", desc: "컨택 스텟을 +6 더 올린다." },
      { id: "d_eye_2", name: "선구안 강화", cost: 2, col: 3, row: 2, req: ["d_eye_1"], stats: { eye: 6 }, fx: "선구안 +6", desc: "선구안 스텟을 +6 더 올린다." },
      { id: "d_con_full", name: "풀카운트 장인", cost: 2, col: 3, row: 3, req: ["d_con_bad"], fx: "3-2 풀카운트 타이밍 창 +10%", desc: "풀카운트에서도 밀리지 않는다 — 3-2 타이밍 창 +10%." },
      { id: "d_con_k", name: "삼진 억제", cost: 2, col: 4, row: 1, req: ["d_con_3"], fx: "2스트라이크 타이밍 창 +6%", desc: "삼진을 줄이는 컨택 보호 — 2스트라이크 타이밍 창 +6%." },
      { id: "d_con_gold", name: "안타 제조기", cost: 3, col: 5, row: 2, reqAny: ["d_eye_2", "d_con_full", "d_con_k"], gold: true, fx: "존 경계 파울 커트·컨택 +10%", desc: "존 경계의 공을 끌어당긴다 — 보더라인 파울 커트 허용 폭 +10%, 존 경계 컨택 +10%." }
    ] },
    { id: "d_spd", group: "DEF", name: "주루 & 기동", icon: "⚡", sub: "주력 · 기동", nodes: [
      { id: "d_spd_1", name: "스타트 대시", cost: 1, col: 1, row: 2, stats: { spd: 4 }, fx: "주력 +4", desc: "주력 스텟을 +4 올린다." },
      { id: "d_spd_2", name: "주력 강화", cost: 2, col: 2, row: 1, req: ["d_spd_1"], stats: { spd: 5 }, fx: "주력 +5", desc: "주력 스텟을 +5 올린다." },
      { id: "d_spd_burst", name: "폭발적 첫 발", cost: 2, col: 2, row: 2, req: ["d_spd_1"], fx: "이동 속도 +5%", desc: "폭발적인 첫 발 — 수비 이동 속도 +5%." },
      { id: "d_spd_infield", name: "내야 안타 스페셜", cost: 2, col: 2, row: 3, req: ["d_spd_1"], fx: "땅볼 타구 속도 +4%", desc: "빠른 발로 안타를 만든다 — 땅볼 타구 속도 +4%." },
      { id: "d_spd_3", name: "주력 극한", cost: 2, col: 3, row: 1, req: ["d_spd_2"], stats: { spd: 6 }, fx: "주력 +6", desc: "주력 스텟을 +6 더 올린다." },
      { id: "d_spd_slide", name: "슬라이딩/귀루 센스", cost: 2, col: 3, row: 2, req: ["d_spd_burst"], fx: "주루·기동 속도 +4%", desc: "슬라이딩·귀루 센스 — 주루·기동 속도 +4%." },
      { id: "d_spd_react", name: "첫걸음 반응", cost: 1, col: 3, row: 3, req: ["d_spd_infield"], stats: { spd: 3 }, fx: "주력 +3", desc: "첫걸음 반응을 깨워 주력을 +3 올린다." },
      { id: "d_spd_4", name: "번개 발", cost: 3, col: 4, row: 1, req: ["d_spd_3"], stats: { spd: 6 }, fx: "주력 +6", desc: "주력 스텟을 +6 더 올려 리그 최고 속도를 만든다." },
      { id: "d_spd_gold", name: "번개 주자", cost: 3, col: 5, row: 2, reqAny: ["d_spd_4", "d_spd_slide", "d_spd_react"], gold: true, fx: "베이스러닝·기동 속도 +12%", desc: "번개 주자 — 베이스러닝·기동 속도 +12%." }
    ] },
    { id: "d_fld", group: "DEF", name: "수비 & 어깨", icon: "🛡️", sub: "수비 · 송구 · 특수기", nodes: [
      { id: "d_fld_1", name: "수비 기본", cost: 1, col: 1, row: 2, stats: { fld: 4 }, fx: "수비 +4", desc: "수비 스텟을 +4 올린다." },
      { id: "d_fld_2", name: "수비 강화", cost: 2, col: 2, row: 1, req: ["d_fld_1"], stats: { fld: 5 }, fx: "수비 +5", desc: "수비 스텟을 +5 올린다." },
      { id: "d_arm_1", name: "어깨 강화", cost: 2, col: 2, row: 2, req: ["d_fld_1"], stats: { arm: 5 }, fx: "어깨 +5", desc: "어깨 스텟을 +5 올린다." },
      { id: "d_fld_dive", name: "다이빙 반경 확장", cost: 2, col: 2, row: 3, req: ["d_fld_1"], fx: "다이빙 포구 반경 +10%", desc: "몸을 더 길게 뻗는다 — 다이빙 포구 반경 +10%." },
      { id: "d_fld_3", name: "수비 극한", cost: 2, col: 3, row: 1, req: ["d_fld_2"], stats: { fld: 6 }, fx: "수비 +6", desc: "수비 스텟을 +6 더 올린다." },
      { id: "d_laser", name: "정밀 레이저 송구", cost: 2, col: 3, row: 2, req: ["d_arm_1"], special: "precise", fx: "특수기 해금 — 정밀 레이저 송구", desc: "정밀 조준(슬로우 모션)으로 베이스를 겨냥해 완벽 조준 시 레이저 송구를 던진다." },
      { id: "d_arm_2", name: "어깨 극한", cost: 2, col: 3, row: 3, req: ["d_fld_dive"], stats: { arm: 6 }, fx: "어깨 +6", desc: "어깨 스텟을 +6 올려 총알 송구를 만든다." },
      { id: "d_fld_ready", name: "수비 준비 자세", cost: 1, col: 4, row: 1, req: ["d_fld_3"], fx: "포구 반경 +6%", desc: "수비 준비 자세 — 포구 반경 +6%." },
      { id: "d_kneel", name: "앉아서 송구", cost: 2, col: 4, row: 3, req: ["d_arm_2"], special: "kneel", fx: "특수기 해금 — 앉아서 송구", desc: "다이빙·기상 중 무릎 자세에서 바로 송구한다." },
      { id: "d_fld_gold", name: "철벽 레이저", cost: 3, col: 5, row: 2, reqAny: ["d_laser", "d_fld_ready", "d_kneel"], gold: true, fx: "포구 반경·송구 속도/정확 +10%", desc: "철벽 수비 — 포구 반경 +10%, 송구 속도 +10%, 송구 정확 +10%." }
    ] }
  ]
};
const CAREER_SKILL_NODE = {};
const CAREER_SKILL_BOARD = {};
(function () {
  for (const g in CAREER_SKILL_TREES) {
    CAREER_SKILL_TREES[g].forEach(function (bd) {
      bd.nodes.forEach(function (n) { n.group = g; n.board = bd.id; CAREER_SKILL_NODE[n.id] = n; CAREER_SKILL_BOARD[n.id] = bd; });
    });
  }
})();
function careerSkillGroup(c) { return (c && c.pos === "P") ? "P" : "DEF"; }
function careerSkillTrees(c) { return CAREER_SKILL_TREES[careerSkillGroup(c)]; }
function careerSkillBoardById(c, boardId) { const ts = careerSkillTrees(c); for (let i = 0; i < ts.length; i++) if (ts[i].id === boardId) return ts[i]; return null; }
function careerSkillBoardTab(c) { const ts = careerSkillTrees(c); if (c && typeof c.skillTab === "string") for (let i = 0; i < ts.length; i++) if (ts[i].id === c.skillTab) return ts[i].id; return ts[0].id; }
function careerSkillDefaultPitch(node) { return !!(node && node.pitch && CAREER_PITCH_START_ARSENAL.indexOf(node.pitch) >= 0); }
function careerSkillNodePurchased(c, id) { return !!(c && c.skillNodes && c.skillNodes[id] === true); }
function careerSkillNodeOwned(c, id) { const nd = CAREER_SKILL_NODE[id]; if (!nd) return false; return careerSkillNodePurchased(c, id) || careerSkillDefaultPitch(nd); }
// 89차(v0.86): 복수 선행 — reqCount 배열 중 reqCountNeed(기본 2)개 이상 보유하면 통과 · reqAny 는 그중 하나만 보유하면 통과
function careerSkillReqCountMet(c, node) {
  if (!node || !Array.isArray(node.reqCount) || !node.reqCount.length) return true;
  let n = 0;
  for (let i = 0; i < node.reqCount.length; i++) if (careerSkillNodeOwned(c, node.reqCount[i])) n++;
  return n >= Math.max(1, Math.floor(Number(node.reqCountNeed) || 2));
}
function careerSkillReqAnyMet(c, node) {
  if (!node || !Array.isArray(node.reqAny) || !node.reqAny.length) return true;
  for (let i = 0; i < node.reqAny.length; i++) if (careerSkillNodeOwned(c, node.reqAny[i])) return true;
  return false;
}
function careerSkillReqMet(c, node) {
  if (!node) return false;
  if (Array.isArray(node.req) && node.req.length) { for (let i = 0; i < node.req.length; i++) if (!careerSkillNodeOwned(c, node.req[i])) return false; }
  if (Array.isArray(node.reqCount) && node.reqCount.length && Array.isArray(node.reqAny) && node.reqAny.length) {
    // 89차: reqCount(예: 커브·슬라이더 강화·포크 중 2개 이상) 와 reqAny(예: 변화구 극한) 는 '또는' — 둘 중 하나만 통과하면 된다
    if (!careerSkillReqCountMet(c, node) && !careerSkillReqAnyMet(c, node)) return false;
  } else {
    if (!careerSkillReqCountMet(c, node)) return false;
    if (!careerSkillReqAnyMet(c, node)) return false;
  }
  return true;
}
function careerSkillNodeState(c, node) {
  if (!c || !node) return "locked";
  if (careerSkillDefaultPitch(node)) return "default";
  if (careerSkillNodePurchased(c, node.id)) return "unlocked";
  if (!careerSkillReqMet(c, node)) return "locked";
  return (Math.max(0, Math.floor(Number(c.sp) || 0)) >= node.cost) ? "available" : "locked";
}
function careerSkillReqText(node) {
  if (!node) return "";
  const nm = function (id) { return (CAREER_SKILL_NODE[id] || {}).name || id; };
  const cnt = (Array.isArray(node.reqCount) && node.reqCount.length) ? (node.reqCount.map(nm).join("·") + " 중 " + Math.max(1, Math.floor(Number(node.reqCountNeed) || 2)) + "개 이상") : "";
  const any = (Array.isArray(node.reqAny) && node.reqAny.length) ? node.reqAny.map(nm).join(" 또는 ") : "";
  const parts = [];
  if (cnt && any) parts.push(cnt + " 또는 " + any);
  else { if (cnt) parts.push(cnt); if (any) parts.push(any); }
  if (Array.isArray(node.req) && node.req.length) parts.push(node.req.map(nm).join(" · "));
  return parts.length ? parts.join(" · ") + " 필요" : "기본 노드 (선행 없음)";
}
function careerSkillLockReason(c, node) {
  if (!c || !node) return "";
  if (!careerSkillReqMet(c, node)) return careerSkillReqText(node);
  const sp = Math.max(0, Math.floor(Number(c.sp) || 0));
  if (sp < node.cost) return "스킬 포인트 부족 — " + node.cost + " SP 필요 (보유 " + sp + ")";
  return "";
}
// 해금 — SP 소모 · 스텟 반영(실제 적용 델타 기록) · 구종/특수기 해금 · 저장
function careerSkillUnlock(c, nodeId) {
  c = c || career; if (!c) return { ok: false, reason: "커리어가 없습니다" };
  const node = CAREER_SKILL_NODE[nodeId];
  if (!node) return { ok: false, reason: "알 수 없는 스킬 노드" };
  if (node.group !== careerSkillGroup(c)) return { ok: false, reason: "이 포지션에서는 사용할 수 없는 노드" };
  if (careerSkillDefaultPitch(node)) return { ok: false, reason: "기본 보유 구종입니다", owned: true };
  if (careerSkillNodePurchased(c, nodeId)) return { ok: false, reason: "이미 해금한 노드입니다", owned: true };
  if (!careerSkillReqMet(c, node)) return { ok: false, reason: careerSkillReqText(node), locked: true };
  const sp = Math.max(0, Math.floor(Number(c.sp) || 0));
  if (sp < node.cost) return { ok: false, reason: "스킬 포인트가 부족합니다 — " + node.cost + " SP 필요 (보유 " + sp + ")", need: node.cost, sp: sp };
  const ovrBefore = careerOvr(c);
  c.sp = sp - node.cost;
  if (!c.skillNodes || typeof c.skillNodes !== "object") c.skillNodes = {};
  c.skillNodes[nodeId] = true;
  if (!c.skillDelta || typeof c.skillDelta !== "object") c.skillDelta = {};
  const applied = {};
  if (node.stats) for (const k in node.stats) {
    if (!c.stats || c.stats[k] == null) continue;
    const before = clamp(Math.floor(Number(c.stats[k]) || 0), CAREER_STAT_MIN, CAREER_STAT_MAX);
    const after = clamp(before + Math.floor(Number(node.stats[k]) || 0), CAREER_STAT_MIN, CAREER_STAT_MAX);
    c.stats[k] = after;
    if (after !== before) applied[k] = after - before;
  }
  c.skillDelta[nodeId] = applied;
  if (node.pitch && c.pos === "P") {
    if (!Array.isArray(c.arsenal) || !c.arsenal.length) c.arsenal = CAREER_PITCH_START_ARSENAL.slice();
    if (c.arsenal.indexOf(node.pitch) < 0) c.arsenal.push(node.pitch);
    c.arsenal = CAREER_PITCH_ORDER.filter(function (k) { return c.arsenal.indexOf(k) >= 0; });
  }
  if (node.special === "precise") { c.preciseUnlocked = true; c.preciseTrain = CAREER_PRECISE_TRAIN_NEED; }
  if (node.special === "kneel") { c.kneelThrowUnlocked = true; c.kneelThrowProg = 100; if (!c.skills || typeof c.skills !== "object") c.skills = {}; c.skills.kneelThrowUnlocked = true; }
  const res = { ok: true, id: nodeId, name: node.name, cost: node.cost, sp: c.sp, stats: applied, ovrBefore: ovrBefore, ovrAfter: careerOvr(c), t: Date.now() };
  if (typeof saveCareer === "function") saveCareer();
  return res;
}
// 파생 상태 재계산 — 투수 보유 구종(포심 시작 + 해금 노드), 야수 특수기(정밀·앉아서)
function careerSkillSyncDerived(c) {
  if (!c) return;
  if (c.pos === "P") {
    const ar = CAREER_PITCH_START_ARSENAL.slice();
    CAREER_SKILL_TREES.P.forEach(function (bd) { bd.nodes.forEach(function (n) { if (n.pitch && careerSkillNodePurchased(c, n.id) && ar.indexOf(n.pitch) < 0) ar.push(n.pitch); }); });
    c.arsenal = CAREER_PITCH_ORDER.filter(function (k) { return ar.indexOf(k) >= 0; });
  } else {
    const laser = careerSkillNodePurchased(c, "d_laser");
    c.preciseUnlocked = laser; c.preciseTrain = laser ? CAREER_PRECISE_TRAIN_NEED : 0;
    const kneel = careerSkillNodePurchased(c, "d_kneel");
    c.kneelThrowUnlocked = kneel; c.kneelThrowProg = kneel ? 100 : 0;
    if (!c.skills || typeof c.skills !== "object") c.skills = {};
    c.skills.kneelThrowUnlocked = kneel;
  }
}
// 초기화 — scope "board"(현재 보드만) · "all"(전체) : 사용 SP 100% 환불 + 스텟/구종/특수기 원복
function careerSkillReset(c, scope, boardId) {
  c = c || career; if (!c) return { ok: false, reason: "커리어가 없습니다" };
  const trees = careerSkillTrees(c);
  const all = (scope === "all");
  const board = all ? null : (careerSkillBoardById(c, boardId || careerSkillBoardTab(c)) || trees[0]);
  if (!c.skillNodes || typeof c.skillNodes !== "object") c.skillNodes = {};
  if (!c.skillDelta || typeof c.skillDelta !== "object") c.skillDelta = {};
  const removed = []; let refund = 0;
  trees.forEach(function (bd) {
    if (!all && bd.id !== board.id) return;
    bd.nodes.forEach(function (node) {
      if (!careerSkillNodePurchased(c, node.id)) return;
      refund += Math.max(0, Math.floor(Number(node.cost) || 0));
      const applied = (c.skillDelta[node.id] && typeof c.skillDelta[node.id] === "object") ? c.skillDelta[node.id] : (node.stats || {});
      for (const k in applied) {
        if (!c.stats || c.stats[k] == null) continue;
        const before = clamp(Math.floor(Number(c.stats[k]) || 0), CAREER_STAT_MIN, CAREER_STAT_MAX);
        c.stats[k] = clamp(before - Math.floor(Number(applied[k]) || 0), CAREER_STAT_MIN, CAREER_STAT_MAX);
      }
      delete c.skillNodes[node.id];
      delete c.skillDelta[node.id];
      removed.push(node.id);
    });
  });
  c.sp = Math.max(0, Math.floor(Number(c.sp) || 0)) + refund;
  careerSkillSyncDerived(c);
  const res = { ok: true, scope: all ? "all" : "board", board: all ? null : board.id, removed: removed, refunded: refund, sp: c.sp, ovr: careerOvr(c) };
  if (typeof saveCareer === "function") saveCareer();
  return res;
}
// SP 획득 — 경기 종료 +1 · 시즌 결산 등급 보너스 · 승급 +3
function careerSpEarn(c, n, reason) {
  c = c || career; if (!c) return { before: 0, after: 0, gained: 0, reason: reason || "" };
  const before = Math.max(0, Math.floor(Number(c.sp) || 0));
  const add = Math.max(0, Math.floor(Number(n == null ? 1 : n) || 0));
  c.sp = before + add;
  c.spEarned = Math.max(0, Math.floor(Number(c.spEarned) || 0)) + add;
  return { before: before, after: c.sp, gained: add, reason: reason || "" };
}
// 89차(v0.86): 경기 종료 SP — 기본 +1 · 5경기마다(c.games % 5 === 0) 보너스 +1 (가을야구 직접 경기 포함)
function careerSpGameEarn(c, reason) {
  c = c || career;
  const r = careerSpEarn(c, CAREER_SP_GAME_GAIN, reason || "game");
  r.bonus = 0;
  const g = Math.max(0, Math.floor(Number(c && c.games) || 0));
  if (g > 0 && g % 5 === 0) {
    const b = careerSpEarn(c, CAREER_SP_GAME5_BONUS, "game5");
    r.bonus = b.gained; r.after = b.after; r.gained = (Number(r.gained) || 0) + b.gained;
  }
  return r;
}
// ═════════════════════════════════════════════════════════════
// 90차(v0.87): 시즌 어워드 판정·지급 — 고교 3경기 · KBO 144경기 · MLB 5경기 스케일
//   · 투수는 careerScoreSeason 채점 상한이 85점(피안타 항목 0점 고정)이라 A등급 84점 이상도 MVP급으로 인정
//   · 현실 컷오프: 평범한 시즌은 0관왕, A/S 시즌은 2~4관왕
// ═════════════════════════════════════════════════════════════
function careerAwardDef(id) { return CAREER_AWARDS[id] || null; }
function careerAwardKey(a) { return String(a && a.year) + "|" + String(a && a.league) + "|" + String(a && a.id); }
function careerAvgText(v) { return (Number(v) || 0).toFixed(3).replace(/^0/, ""); }
function evaluateSeasonAwards(c, s, pos, ctx) {
  const out = [];
  if (!c || !s) return out;
  const league = c.league;
  const p = pos || c.pos || "SS";
  const P = p === "P";
  const pRole = P ? careerPRole(c) : null;
  const ev = (ctx && ctx.grade) ? { grade: ctx.grade, score: Number(ctx.score) || 0 } : careerScoreSeason(league, p, s);
  const grade = ev.grade || "F", score = Number(ev.score) || 0;
  const gRank = { S: 5, A: 4, B: 3, C: 2, D: 1, E: 0, F: -1 };
  const gv = gRank[grade] != null ? gRank[grade] : -1;
  const ab = Math.max(0, Math.floor(Number(s.ab) || 0)), h = Math.max(0, Math.floor(Number(s.h) || 0));
  const b2 = Math.max(0, Math.floor(Number(s.b2) || 0)), b3 = Math.max(0, Math.floor(Number(s.b3) || 0)), hr = Math.max(0, Math.floor(Number(s.hr) || 0));
  const rbi = Math.max(0, Math.floor(Number(s.rbi) || 0));
  const avg = ab > 0 ? h / ab : 0;
  const slg = ab > 0 ? (h + b2 + 2 * b3 + 3 * hr) / ab : 0;
  const poA = careerPoA(s), err = Math.max(0, Math.floor(Number(s.errors) || 0));
  const fp = (poA + err) > 0 ? poA / (poA + err) : 0;
  const outs = Math.max(0, Math.floor(Number(s.outs) || 0)), k = Math.max(0, Math.floor(Number(s.k) || 0));
  const wins = Math.max(0, Math.floor(Number(s.wins) || 0)), sv = Math.max(0, Math.floor(Number(s.sv) || 0)), hld = Math.max(0, Math.floor(Number(s.hld) || 0));
  const runs = Math.max(0, Math.floor(Number(s.runs) || 0));
  const era = outs > 0 ? (runs * 27) / outs : 99;
  const gp = Math.max(0, Math.floor(Number(s.games) || 0));
  const eraTxt = outs > 0 ? era.toFixed(2) : "—";
  const ipTxt = careerIp(s);
  const add = function (id, statText) {
    const d = CAREER_AWARDS[id]; if (!d) return;
    out.push({ id: id, name: d.name, icon: d.icon, short: d.short, league: d.league, bonusSp: d.bonusSp, statText: statText });
  };
  if (league === "hs") {
    // ── 고교야구: 시즌 3경기 ──
    if (grade === "S" || (grade === "A" && score >= (P ? 84 : 86))) add("hs_mvp", grade + "등급 " + score + "점");
    if (P) {
      if (outs >= 9 && (era <= 2.20 || k >= 8)) add("hs_pitcher", "평균자책점 " + eraTxt + " · " + k + "탈삼진 (" + ipTxt + "이닝)");
    } else {
      if (ab >= 8 && avg >= 0.380) add("hs_batting", "타율 " + careerAvgText(avg) + " (" + h + "안타/" + ab + "타수)");
      if (hr >= 2) add("hs_hr", hr + "홈런 · 장타율 " + careerAvgText(slg));
      if (poA >= 5 && fp >= 0.980 && err <= 1) add("hs_goldglove", "수비율 " + fpctText(fp) + " · 실책 " + err + " · " + poA + "처리");
    }
    return out;
  }
  if (league === "kbo") {
    // ── KBO: 144경기 ──
    const kboNo = (ctx && ctx.kboNo) || (careerKboSeasons(c) + 1);
    if (grade === "S" || (P && grade === "A" && score >= 84)) add("kbo_mvp", grade + "등급 " + score + "점 · KBO " + kboNo + "년차");
    const enough = P ? (outs >= 60 || gp >= 10) : (gp >= 40 || ab >= 100);
    if (kboNo === 1 && gv >= 3 && enough) add("kbo_rookie", "KBO 1년차 · " + grade + "등급 " + score + "점");
    if (P) {
      if (gv >= 4 || (outs >= 120 && era <= 2.60) || (outs >= 12 && era <= 2.00 && (sv + hld) >= 6)) add("kbo_goldglove", "평균자책점 " + eraTxt + " · " + k + "탈삼진 (" + ipTxt + "이닝)");
      if (pRole === "SP") {
        if (wins >= 13 && era <= 3.50) add("kbo_wins", wins + "승 · 평균자책점 " + eraTxt);
        if (outs >= 120 && era <= 2.60) add("kbo_era", "평균자책점 " + eraTxt + " (" + ipTxt + "이닝)");
        if (k >= 130) add("kbo_so", k + "탈삼진 (" + ipTxt + "이닝)");
      } else if (pRole === "CP") {
        if (sv >= 6 && era <= 4.00) add("kbo_sv", sv + "세이브 · 평균자책점 " + eraTxt);
      } else if (pRole === "RP") {
        if (hld >= 6 && era <= 4.00) add("kbo_hld", hld + "홀드 · 평균자책점 " + eraTxt);
      }
    } else {
      if (gv >= 4 || (poA >= 350 && fp >= 0.990 && err <= 6)) add("kbo_goldglove", "수비율 " + fpctText(fp) + " · 실책 " + err + " · " + poA + "처리");
      if (ab >= 400 && avg >= 0.335) add("kbo_avg", "타율 " + careerAvgText(avg) + " (" + h + "안타 · " + hr + "홈런)");
      if (hr >= 20) add("kbo_hr", hr + "홈런 · " + rbi + "타점");
      if (rbi >= 85) add("kbo_rbi", rbi + "타점 · " + hr + "홈런");
    }
    return out;
  }
  if (league === "mlb") {
    // ── MLB: 시즌 5경기 ──
    const mlbNo = (ctx && ctx.mlbNo) || ((Array.isArray(c.history) ? c.history.filter(function (x) { return x && x.league === "mlb"; }).length : 0) + 1);
    if (grade === "S" || (grade === "A" && score >= (P ? 84 : 90))) add("mlb_mvp", grade + "등급 " + score + "점 · MLB " + mlbNo + "년차");
    const enough = P ? (outs >= 9 || gp >= 2) : (gp >= 3 || ab >= 8);
    if (mlbNo === 1 && gv >= 3 && enough) add("mlb_roy", "MLB 1년차 · " + grade + "등급 " + score + "점");
    if (P) {
      const cy = (pRole === "SP") ? (gv >= 4 || (outs >= 27 && era <= 2.50 && k >= 14)) : (outs >= 9 && era <= 1.00 && (sv >= 4 || hld >= 4));
      if (cy) add("mlb_cy", "평균자책점 " + eraTxt + " · " + k + "탈삼진 (" + ipTxt + "이닝)");
      if (gv >= 4 || (outs >= 27 && era <= 2.80) || (outs >= 9 && era <= 1.50 && (sv >= 3 || hld >= 3))) add("mlb_gg", "평균자책점 " + eraTxt + " · " + ipTxt + "이닝");
    } else {
      if (gv >= 4 || (poA >= 6 && fp >= 0.990 && err <= 1)) add("mlb_gg", "수비율 " + fpctText(fp) + " · 실책 " + err + " · " + poA + "처리");
      if (gv >= 4 || (ab >= 12 && avg >= 0.350) || hr >= 3) add("mlb_ss", "타율 " + careerAvgText(avg) + " · " + hr + "홈런 · 장타율 " + careerAvgText(slg));
    }
    return out;
  }
  return out;
}
// 시즌 어워드 지급 — c.awards 통산 기록(중복 0: year+league+id) + 보너스 SP 즉시 지급
function careerGrantSeasonAwards(c, seasonRec, pos, ctx) {
  if (!c) return [];
  if (!Array.isArray(c.awards)) c.awards = [];
  const list = evaluateSeasonAwards(c, seasonRec, pos, ctx);
  if (!list.length) return [];
  const seen = {};
  for (let i = 0; i < c.awards.length; i++) { const a = c.awards[i]; if (a) seen[careerAwardKey(a)] = true; }
  const league = c.league, year = Math.max(1, Math.floor(Number(c.year) || 1)), club = c.club || "";
  const granted = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i], key = String(year) + "|" + league + "|" + a.id;
    if (seen[key]) continue;
    seen[key] = true;
    const rec = { id: a.id, name: a.name, icon: a.icon, league: league, year: year, club: club, bonusSp: a.bonusSp, statText: a.statText || "" };
    c.awards.push(rec);
    careerSpEarn(c, a.bonusSp, "award:" + a.id);
    granted.push(rec);
  }
  if (c.awards.length > 120) c.awards = c.awards.slice(-120);
  return granted;
}
// 시즌 어워드 축하 커뮤니티 글 — 주요 수상(MVP·신인왕·골든글러브·사이영)은 1~2개, 타이틀은 1개 (직접 욕설 0)
function careerCommAwardPosts(c, awards) {
  if (!c || !Array.isArray(awards) || !awards.length || typeof careerCommAdd !== "function") return [];
  if (!Array.isArray(c.community)) c.community = [];
  const nm = String(c.name || "내 선수"), club = careerClubShort(c.club);
  const yr = Math.max(1, Math.floor(Number(c.year) || 1));
  const yrTxt = (c.league === "hs") ? ("고교 " + Math.min(CAREER_HS_YEARS, yr) + "학년") : (yr + "년차");
  const made = [];
  const push = function (key, spec) {
    if (typeof careerCommFlag === "function" && !careerCommFlag(c, "aw:" + key)) return;
    const p = careerCommAdd(c, spec); if (p) made.push(p);
  };
  const yk = String(c.league || "x") + ":" + yr;
  const find = function (re) { for (let i = 0; i < awards.length; i++) if (awards[i] && re.test(awards[i].id)) return awards[i]; return null; };
  const mvp = find(/_mvp$/);
  if (mvp) {
    const isKbo = c.league === "kbo";
    push("mvp:" + yk, { src: "뉴스", tag: "속보", likes: 212,
      title: "🏆 [속보] " + nm + ", " + (isKbo ? "KBO 정규시즌 MVP" : (c.league === "mlb" ? "MLB MVP" : "고교 MVP")) + " 수상!!",
      body: nm + "이(가) " + yrTxt + " 시즌 " + mvp.statText + "의 성적으로 " + (isKbo ? "KBO 정규시즌 MVP" : "MVP") + "를 차지했다.\n\n" + club + " 팬들은 벌써부터 유니폼 판매량이 늘었다는 소식을 전하고 있다.",
      comments: ["이건 이견이 없다", "우리 리그를 지배했다", "다음 시즌도 기대된다", "MVP 투표 만장일치 각"] });
    push("mvpfan:" + yk, { src: "야갤", tag: "개념글", likes: 168,
      title: "🏆 " + nm + " MVP 확정 — " + yrTxt + " " + mvp.statText + " ㄷㄷ",
      body: nm + "이(가) " + (isKbo ? "KBO 정규시즌 MVP" : "MVP") + "를 받았다. " + mvp.statText + "라는 숫자가 말해준다.\n\n" + club + " 역대 최고의 " + yrTxt + "였다는 평가가 나온다.",
      comments: ["숫자가 말해준다", "이 정도면 리그 지배자", "트로피 진열장에 하나 추가", "다음 시즌도 가자"] });
    return made;
  }
  const rook = find(/^(kbo_rookie|mlb_roy)$/);
  if (rook) {
    push("rookie:" + yk, { src: "엠팍", tag: "속보", likes: 156,
      title: "⭐ " + nm + ", 신인왕 수상! " + yrTxt + " " + rook.statText,
      body: nm + "이(가) 데뷔 첫 시즌부터 " + rook.statText + "을 기록하며 신인왕을 차지했다. 첫 시즌부터 리그를 흔든 신인이 나왔다는 반응이다.",
      comments: ["신인왕 먹고 시작하는 거다", "앞으로가 더 기대된다", "첫 시즌부터 이 정도면 역대급", "트로피 진열장이 벌써 채워진다"] });
    push("rookiefan:" + yk, { src: "야갤", tag: "개념글", likes: 122,
      title: "⭐ 신인왕 " + nm + " — 데뷔 시즌부터 이 정도면 반칙 아님? ㅋㅋ",
      body: "신인왕 투표에서 이견이 없었다는 후문. " + yrTxt + " " + rook.statText + "이면 이해가 된다.",
      comments: ["신인 맞나 이거 ㅋㅋ", "첫 시즌부터 중심을 잡다니", "오늘도 잘한다", "10년은 굴러 먹겠네"] });
    return made;
  }
  const gg = find(/^(kbo_goldglove|mlb_gg)$/);
  if (gg) {
    push("gg:" + yk, { src: "엠팍", tag: "분석", likes: 118,
      title: "🥇 " + nm + " 골든글러브 수상 — " + gg.statText,
      body: nm + "이(가) " + yrTxt + " 골든글러브를 품에 안았다. " + gg.statText + "라는 성적이 수상의 이유를 설명한다.",
      comments: ["수비는 인정이지", "이 정도면 상 받을 만하다", "트로피 진열장 또 채웠네", "다음엔 MVP 가자"] });
    return made;
  }
  const cy = find(/^mlb_cy$/);
  if (cy) {
    push("cy:" + yk, { src: "뉴스", tag: "속보", likes: 190,
      title: "🔥 [속보] " + nm + ", 사이영상 수상! " + cy.statText,
      body: nm + "이(가) " + yrTxt + " " + cy.statText + "의 성적으로 사이영상을 차지했다.",
      comments: ["이건 그냥 압도적", "리그 최고 투수 인정", "트로피 진열장 터지겠다", "사이영 가즈아"] });
    return made;
  }
  const ss = find(/^mlb_ss$/);
  if (ss) {
    push("ss:" + yk, { src: "야갤", tag: "개념글", likes: 134,
      title: "💥 " + nm + " 실버슬러거 수상 — " + ss.statText,
      body: "올 시즌 방망이로 " + yrTxt + " 실버슬러거를 챙겼다. " + ss.statText + ".",
      comments: ["방망이는 인정", "이 정도면 리그 정상급", "트로피 진열장에 또 추가", "내년엔 홈런왕까지"] });
    return made;
  }
  const ta = awards.find(function (a) { return a && CAREER_AWARDS[a.id] && CAREER_AWARDS[a.id].title; });
  if (ta) {
    const d = CAREER_AWARDS[ta.id];
    push("title:" + yk, { src: "엠팍", tag: "분석", likes: 96,
      title: d.icon + " " + nm + " " + d.name + " 확정 — " + ta.statText,
      body: yrTxt + " " + d.name + "에 이름을 올렸다. " + ta.statText + ".",
      comments: ["타이틀 홀더 인정", "이 정도면 리그 대표 선수", "트로피 진열장에 추가", "다음 시즌도 타이틀 방어 가자"] });
    return made;
  }
  return made;
}
// ═════════════════════════════════════════════════════════════
// 91차(v0.88): 🇰🇷 국제대회 4종 — 아시안게임 · WBSC 프리미어12 · WBC · 올림픽
//   · data/intl-teams.js: INTL_TEAMS(국가별 OVR·티어·스타 투수 최대 2 · 야수 최대 3)
//   · 캘린더(2026년 = 커리어 1년차 기준 4년 주기): 아시안게임 2026·2030… / P12 2027·2031… / WBC 2026·2030… / 올림픽 2028·2032…
//   · 발탁: KBO·MLB 소속(고교 제외) · (OVR ≥ cutOvr 또는 직전 시즌 B등급 이상) · 복무 중 제외 · 같은 해 같은 대회 1회
//   · 대회 진행: 8강(예선 빅매치) → 4강(준결승) → 결승(또는 3위·동메달 결정전) · 6개국 올림픽은 1·2번 시드 4강 직행
//   · 승률 모델: p = 1 / (1 + 10^(-Δ/16)) · Δ = (한국 팀 OVR + careerIntlUserBoost(c)) − 상대 팀 OVR
//   · 보상: SP · 병역 면제(AG 금메달 · 올림픽 동메달 이상) · MLB 포스팅 가산점(WBC 우승 +10 / 준우승 +6 / 4강 +3)
//           · c.intlMedals 통산 기록 · 트로피 진열장 · 커뮤니티 속보·팬 반응(직접 욕설 0)
//   · '바로 한 판' · 엔진 플레이 0-diff (커리어 허브·결산 UI에서만 읽고 쓴다)
// ═════════════════════════════════════════════════════════════
const CAREER_INTL_ORD = ["ag", "p12", "wbc", "olympics"];
const CAREER_INTL_EVENTS = {
  ag: {
    id: "ag", name: "아시안게임", full: "아시안게임 야구", icon: "🥇", cycle: 4, baseYear: 2026, size: 8,
    cutOvr: 60, cutGrade: "B", field: ["KOR", "JPN", "TPE", "CHN", "PHI", "PLE", "HKG", "THA"],
    note: "일본은 실업(사회인)야구 대표 — NPB 선수 불참 · 금메달 시 병역 면제",
    rewards: {
      champion: { label: "금메달", badge: "아시안게임 금", icon: "🥇", sp: 4, posting: 0, exempt: true, trophy: true },
      runnerUp: { label: "은메달", badge: "아시안게임 은", icon: "🥈", sp: 2, posting: 0, exempt: false, trophy: true },
      third:    { label: "동메달", badge: "아시안게임 동", icon: "🥉", sp: 1, posting: 0, exempt: false, trophy: true },
      fourth:   { label: "4위", badge: "아시안게임 4위", icon: "", sp: 0, posting: 0, exempt: false, trophy: false },
      out:      { label: "8강 탈락", badge: "아시안게임 8강", icon: "", sp: 0, posting: 0, exempt: false, trophy: false }
    }
  },
  p12: {
    id: "p12", name: "프리미어12", full: "WBSC 프리미어12", icon: "🏆", cycle: 4, baseYear: 2027, size: 8,
    cutOvr: 66, cutGrade: "B", field: ["KOR", "JPN", "TPE", "USA", "VEN", "MEX", "DOM", "AUS"],
    note: "MLB 40인 로스터 제외 — 마이너·FA·자국리그 중심",
    rewards: {
      champion: { label: "우승", badge: "프리미어12 우승", icon: "🏆", sp: 4, posting: 0, exempt: false, trophy: true },
      runnerUp: { label: "준우승", badge: "프리미어12 준우승", icon: "🥈", sp: 2, posting: 0, exempt: false, trophy: true },
      third:    { label: "3위", badge: "프리미어12 3위", icon: "🥉", sp: 1, posting: 0, exempt: false, trophy: false },
      fourth:   { label: "4위", badge: "프리미어12 4위", icon: "", sp: 0, posting: 0, exempt: false, trophy: false },
      out:      { label: "8강 탈락", badge: "프리미어12 8강", icon: "", sp: 0, posting: 0, exempt: false, trophy: false }
    }
  },
  wbc: {
    id: "wbc", name: "WBC", full: "월드 베이스볼 클래식", icon: "🌍", cycle: 4, baseYear: 2026, size: 8,
    cutOvr: 70, cutGrade: "B", field: ["KOR", "USA", "JPN", "DOM", "VEN", "PUR", "ITA", "CAN"],
    note: "최강 풀전력 — MLB 슈퍼스타 총출동 · 우승/준우승/4강 시 MLB 포스팅 가산점",
    rewards: {
      champion: { label: "우승", badge: "WBC 우승", icon: "🌍", sp: 6, posting: 10, exempt: false, trophy: true },
      runnerUp: { label: "준우승", badge: "WBC 준우승", icon: "🥈", sp: 4, posting: 6, exempt: false, trophy: true },
      third:    { label: "3위 (4강)", badge: "WBC 4강", icon: "🥉", sp: 3, posting: 3, exempt: false, trophy: true },
      fourth:   { label: "4위 (4강)", badge: "WBC 4강", icon: "", sp: 3, posting: 3, exempt: false, trophy: true },
      out:      { label: "8강 탈락", badge: "WBC 8강", icon: "", sp: 0, posting: 0, exempt: false, trophy: false }
    }
  },
  olympics: {
    id: "olympics", name: "올림픽", full: "하계 올림픽 야구", icon: "🏅", cycle: 4, baseYear: 2028, size: 6,
    cutOvr: 72, cutGrade: "B", field: ["USA", "JPN", "DOM", "VEN", "KOR", "TPE"],
    note: "2028 LA — 6개국 정예 · MLB 참가 성사 가정 · 동메달 이상 시 병역 면제",
    rewards: {
      champion: { label: "금메달", badge: "올림픽 금", icon: "🥇", sp: 6, posting: 0, exempt: true, trophy: true },
      runnerUp: { label: "은메달", badge: "올림픽 은", icon: "🥈", sp: 4, posting: 0, exempt: true, trophy: true },
      third:    { label: "동메달", badge: "올림픽 동", icon: "🥉", sp: 3, posting: 0, exempt: true, trophy: true },
      fourth:   { label: "4위", badge: "올림픽 4위", icon: "", sp: 0, posting: 0, exempt: false, trophy: false },
      out:      { label: "예선 탈락", badge: "올림픽 예선", icon: "", sp: 0, posting: 0, exempt: false, trophy: false }
    }
  }
};
function careerIntlEvent(evId) { return (typeof CAREER_INTL_EVENTS !== "undefined" && CAREER_INTL_EVENTS[evId]) ? CAREER_INTL_EVENTS[evId] : null; }
function careerIntlTeam(code) { return (typeof INTL_TEAMS !== "undefined" && INTL_TEAMS[code]) ? INTL_TEAMS[code] : null; }
function careerIntlTeamOvr(code, evId) { const t = careerIntlTeam(code); return (t && t.ovr && t.ovr[evId] != null) ? t.ovr[evId] : 0; }
function careerIntlTierLetter(ovr) { return ovr >= 90 ? "S+" : (ovr >= 86 ? "S" : (ovr >= 80 ? "A" : (ovr >= 75 ? "B" : (ovr >= 70 ? "C" : (ovr >= 65 ? "D" : "E"))))); }
function careerIntlStars(code, evId) {
  const t = careerIntlTeam(code); if (!t || !t.stars) return { p: [], b: [] };
  const s = t.stars[evId] || t.stars.wbc || {};   // 2028 올림픽은 WBC 2026 스타 기준(MLB 참가 가정)
  return { p: (s.p || []).slice(), b: (s.b || []).slice() };
}
function careerIntlYearNum(c) { return 2026 + Math.max(1, Math.floor(Number(c && c.year) || 1)) - 1; }   // 1년차 = 2026년
function careerIntlOccurs(ev, year) { if (!ev) return false; const off = (((year - ev.baseYear) % ev.cycle) + ev.cycle) % ev.cycle; return off === 0; }
function careerIntlYearInfo(c, evId) {
  const ev = careerIntlEvent(evId); if (!ev) return null;
  const yr = careerIntlYearNum(c);
  const isHost = careerIntlOccurs(ev, yr);
  let nextYear = yr;
  if (!isHost) { let d = 1; while (!careerIntlOccurs(ev, yr + d) && d < 16) d++; nextYear = yr + d; }
  return { ev: evId, year: yr, isHost: isHost, nextYear: nextYear, toNext: nextYear - yr };
}
function careerIntlDoneKey(evId, year) { return String(year) + "|" + String(evId); }
function careerIntlDone(c, evId, year) { return !!(c && c.intlDone && c.intlDone[careerIntlDoneKey(evId, year)]); }
// 내 선수 기여도 — 팀 OVR에 더해지는 몫: OVR 60→0 · 72→4 · 80→7 · 90→11 · 99→14 (+ 직전 시즌 S +2 / A +1 · 최대 +15)
function careerIntlUserBoost(c) {
  if (!c) return 0;
  const ovr = careerOvr(c);
  let b = Math.round((ovr - 60) * 0.35);
  if (c.lastGrade === "S") b += 2; else if (c.lastGrade === "A") b += 1;
  b = clamp(b, 0, 15);
  return b > 0 ? b : 0;
}
function careerIntlPowerOvr(c, evId) { const ev = careerIntlEvent(evId); if (!ev) return 0; return careerIntlTeamOvr("KOR", evId) + careerIntlUserBoost(c); }
function careerIntlWinProb(myOvr, oppOvr) { return 1 / (1 + Math.pow(10, -(myOvr - oppOvr) / 16)); }
function careerIntlEligible(c, evId) {
  const ev = careerIntlEvent(evId); if (!c || !ev) return { ok: false, reason: "대회 정보 없음" };
  const yr = careerIntlYearNum(c);
  if (c.intlRun && !c.intlRun.done && c.intlRun.year !== yr) c.intlRun = null;   // 해가 바뀐 미완료 토너먼트는 자동 만료
  const run = c.intlRun;
  if (run && !run.done && run.ev === evId && run.year === yr) return { ok: true, ongoing: true, year: yr };
  if (c.league === "hs") return { ok: false, reason: "고교 재학 중에는 국가대표 발탁 제외 — 프로 데뷔 후" };
  const m = (typeof careerMil === "function") ? careerMil(c) : null;
  if (m && (m.status === "sangmu" || m.status === "active")) return { ok: false, reason: "복무 중에는 국가대표 합류 불가" };
  if (!careerIntlOccurs(ev, yr)) return { ok: false, reason: "올해는 " + ev.name + " 개최 해가 아닙니다" };
  if (careerIntlDone(c, evId, yr)) return { ok: false, reason: "이번 대회는 이미 출전했습니다", done: c.intlDone[careerIntlDoneKey(evId, yr)] };
  const ovr = careerOvr(c);
  const gRank = { S: 5, A: 4, B: 3 };
  const gradeOk = (gRank[c.lastGrade] || 0) >= 3;
  if (!(ovr >= ev.cutOvr || gradeOk)) {
    return { ok: false, reason: "발탁 기준 미달 — OVR " + ev.cutOvr + "+ 또는 직전 시즌 B등급 이상 (OVR " + ovr + (c.lastGrade ? " · 직전 " + c.lastGrade + "등급" : " · 직전 시즌 없음") + ")" };
  }
  return { ok: true, ongoing: false, year: yr, byGrade: !(ovr >= ev.cutOvr) };
}
// 다른 경기(한국 미출전) — 팀 OVR 승률 모델로만 승자 결정
function careerIntlSimOther(a, b, evId) {
  const pa = careerIntlWinProb(careerIntlTeamOvr(a, evId), careerIntlTeamOvr(b, evId));
  return Math.random() < pa ? a : b;
}
// 토너먼트 대진 생성 — 8개국: 8강 4경기(0v1·2v3·4v5·6v7) · 6개국(올림픽): 3위v6위 · 4위v5위(한국) → 4강 1위·2위 직행
function careerIntlBuildRun(c, evId) {
  const ev = careerIntlEvent(evId); if (!ev) return null;
  const year = careerIntlYearNum(c);
  let slots;
  if (ev.size === 8) {
    const others = ev.field.filter(function (x) { return x !== "KOR"; });
    for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = others[i]; others[i] = others[j]; others[j] = t; }
    slots = ["KOR"].concat(others);
  } else slots = ev.field.slice();
  const run = { ev: evId, year: year, slots: slots, round: 0, opp: null, oppOvr: 0, bronze: false, done: false, place: null, opps: [], bronzeOpp: null, log: [], rec: null, ts: Date.now() };
  if (ev.size === 8) {
    const w23 = careerIntlSimOther(slots[2], slots[3], evId);
    const w45 = careerIntlSimOther(slots[4], slots[5], evId);
    const w67 = careerIntlSimOther(slots[6], slots[7], evId);
    const wOtherSF = careerIntlSimOther(w45, w67, evId);   // 반대쪽 4강 승자 → 결승 상대
    run.opps = [slots[1], w23, wOtherSF];
    run.bronzeOpp = (wOtherSF === w45) ? w67 : w45;         // 반대쪽 4강 패자 → 3위 결정전 상대
  } else {
    const wA = careerIntlSimOther(slots[2], slots[5], evId);   // 3위 vs 6위
    const wOtherSF = careerIntlSimOther(slots[1], wA, evId);   // 2위 vs A승자
    run.opps = [slots[3], slots[0], wOtherSF];                 // 4위(8강 상대) → 1위(4강 상대) → 반대쪽 4강 승자(결승)
    run.bronzeOpp = (wOtherSF === slots[1]) ? wA : slots[1];
  }
  run.opp = run.opps[0]; run.oppOvr = careerIntlTeamOvr(run.opp, evId);
  return run;
}
function careerIntlRoundLabel(run, ev) {
  ev = ev || careerIntlEvent(run && run.ev);
  if (!run || !ev) return "예선";
  if (run.size === 6 || ev.size === 6) return run.round === 0 ? "예선 (3위 vs 6위 · 4위 vs 5위)" : (run.round === 1 ? "준결승 (4강)" : (run.bronze ? "동메달 결정전" : "결승"));
  return run.round === 0 ? "8강 (예선 빅매치)" : (run.round === 1 ? "준결승 (4강)" : (run.bronze ? "3위 결정전" : "결승"));
}
// 내 선수 1경기 활약 — 포지션·OVR·팀 득점에 맞춘 현실 라인
function careerIntlUserGame(c, ovr, win, myR, oppR) {
  const nm = String((c && c.name) || "내 선수");
  if (c && c.pos === "P") {
    const inn = 5 + (ovr >= 80 ? 1 : 0) + (ovr >= 88 ? 1 : 0);
    const k9 = clamp((ovr - 42) / 5.2, 2.5, 11.5);
    const k = Math.max(1, Math.round(inn * k9 / 9));
    let runs = win ? (Math.random() < 0.45 ? 0 : 1) : (1 + Math.floor(Math.random() * 3));
    runs = Math.min(runs, oppR);
    let hits = Math.max(runs, Math.round(inn * (win ? 0.8 : 1.15)));
    hits = Math.max(0, Math.min(hits, oppR + 2));
    const text = "내 선수: " + inn + "이닝 " + runs + "실점 " + hits + "피안타 " + k + "탈삼진 — " + (win ? "승리 투수" : "패전 투수");
    return { kind: "P", text: text, inn: inn, runs: runs, hits: hits, k: k, win: win };
  }
  const ab = 4;
  let h = 0, hr = 0;
  if (myR > 0) {
    const pHit = clamp(0.24 + (ovr - 70) * 0.006, 0.15, 0.52);
    const pHr = ovr >= 85 ? 0.15 : (ovr >= 75 ? 0.08 : 0.04);
    for (let i = 0; i < ab; i++) { if (Math.random() < pHit) { h++; if (Math.random() < pHr) hr++; } }
    if (win && h === 0 && Math.random() < 0.7) h = 1;
    if (hr > h) hr = h;
  }
  const rbi = hr > 0 ? Math.min(myR, hr * 2 + (Math.random() < 0.3 ? 1 : 0)) : (h > 0 ? Math.min(myR, Math.min(h, 2)) : 0);
  let text = "내 선수: " + ab + "타수 " + h + "안타";
  if (hr > 0) text += " · " + hr + "홈런 " + rbi + "타점";
  else if (rbi > 0) text += " · " + rbi + "타점";
  else if (h === 0) text += " (침묵)";
  return { kind: "B", text: text, ab: ab, h: h, hr: hr, rbi: rbi, win: win };
}
// 1경기 시뮬 — 승률 p로 승패 결정 → 이닝별 스코어 분배 → 이닝별 문자 중계 + 내 선수 활약
function careerIntlSimMatch(c, evId, oppCode, force) {
  const oppT = careerIntlTeam(oppCode) || { name: oppCode, short: oppCode, flag: "🏳️" };
  const koT = careerIntlTeam("KOR") || { name: "대한민국", short: "한국", flag: "🇰🇷" };
  const myOvr = careerIntlPowerOvr(c, evId), oppOvr = careerIntlTeamOvr(oppCode, evId);
  const p = careerIntlWinProb(myOvr, oppOvr);
  const win = force === true ? true : (force === false ? false : Math.random() < p);
  const low = Math.floor(Math.random() * 4);
  let myR, oppR;
  if (win) { oppR = low; myR = oppR + 1 + (Math.random() < 0.32 ? 1 : 0); }
  else { myR = low; oppR = myR + 1 + (Math.random() < 0.32 ? 1 : 0); }
  const dist = function (total) {
    const inn = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let left = total, guard = 0;
    while (left > 0 && guard++ < 300) { const i = Math.floor(Math.random() * 9); if (inn[i] >= 3) continue; inn[i]++; left--; }
    return inn;
  };
  const kInn = dist(myR), oInn = dist(oppR);
  const nm = String((c && c.name) || "내 선수");
  const ug = careerIntlUserGame(c, careerOvr(c), win, myR, oppR);
  const koB = careerIntlStars("KOR", evId).b, opB = careerIntlStars(oppCode, evId).b;
  const pick = function (arr, fb) { return (arr && arr.length) ? arr[Math.floor(Math.random() * arr.length)] : fb; };
  const hitPhrase = function (n, hitter) {
    const r = Math.random();
    if (n === 1) return r < 0.28 ? (hitter + " 솔로 홈런!") : (r < 0.62 ? (hitter + " 적시타") : (r < 0.82 ? (hitter + " 2루타") : (hitter + " 희생플라이")));
    if (n === 2) return r < 0.22 ? (hitter + " 2점 홈런!") : (r < 0.6 ? (hitter + " 2타점 적시타") : (hitter + " 싹쓸이 2루타"));
    return r < 0.2 ? (hitter + " " + n + "점 홈런!") : (hitter + " " + n + "타점 적시타");
  };
  const lines = [];
  let kc = 0, oc = 0, userHrDone = false;
  for (let i = 0; i < 9; i++) {
    if (kInn[i] > 0) {
      kc += kInn[i];
      let ph;
      if (ug.kind === "B" && ug.hr > 0 && !userHrDone && kInn[i] <= Math.max(1, ug.hr)) { ph = nm + " " + kInn[i] + "점 홈런! (내 선수)"; userHrDone = true; }
      else ph = hitPhrase(kInn[i], pick(koB, "중심 타선"));
      lines.push("▲" + (i + 1) + "회초 — " + koT.flag + " 한국 " + kInn[i] + "점 · " + kc + "-" + oc + " · " + ph);
    }
    if (oInn[i] > 0) {
      oc += oInn[i];
      lines.push("▼" + (i + 1) + "회말 — " + oppT.flag + " " + oppT.short + " " + oInn[i] + "점 · " + kc + "-" + oc + " · " + hitPhrase(oInn[i], pick(opB, oppT.short + " 타선")));
    }
  }
  if (lines.length < 2) lines.unshift("▲1회초 — 양 팀 선발진이 6회까지 팽팽한 투수전 · 0-0");
  lines.push("★ " + ug.text);
  lines.push("🏁 최종 — " + koT.flag + " 대한민국 " + myR + " : " + oppR + " " + oppT.flag + " " + oppT.name + " — " + (win ? "승리!" : "패배"));
  return { ev: evId, opp: oppCode, oppName: oppT.name, oppShort: oppT.short, oppFlag: oppT.flag, oppOvr: oppOvr, myOvr: myOvr, p: p, win: win,
    myR: myR, oppR: oppR, score: myR + "-" + oppR, inn: { k: kInn, o: oInn }, lines: lines, user: ug, userLine: ug.text };
}
// 대회 마무리 — 보상(SP·병역 면제·포스팅 가산점) + c.intlMedals 기록 + c.intlDone 잠금 + 커뮤니티 글
function careerIntlFinish(c, run, place) {
  const ev = careerIntlEvent(run && run.ev); if (!c || !ev) return null;
  const rw = ev.rewards[place] || { label: place, badge: ev.name, icon: "", sp: 0, posting: 0, exempt: false, trophy: false };
  run.done = true; run.place = place;
  if (rw.sp > 0) careerSpEarn(c, rw.sp, "intl:" + run.ev + ":" + place);
  let exemptNow = false;
  const m = (typeof careerMil === "function") ? careerMil(c) : null;
  if (rw.exempt && m && m.status === "none") {
    m.status = "exempt"; m.defer = false; m.warn = false; m.forced = false;
    if (typeof careerMilLog === "function") careerMilLog(c, ev.name + " " + rw.label + " — 병역 면제 획득! (만 " + ((typeof careerAge === "function") ? careerAge(c) : 0) + "세)");
    if (Array.isArray(c.badges)) {
      const bd = ev.name + " " + rw.label;
      if (c.badges.indexOf(bd) < 0) c.badges.push(bd);
      if (c.badges.indexOf("병역 면제") < 0) c.badges.push("병역 면제");
    }
    exemptNow = true;
  }
  const rec = { ev: run.ev, year: run.year, place: place, label: rw.label, icon: rw.icon || "", badge: rw.badge || (ev.name + " " + rw.label), trophy: !!rw.trophy,
    sp: rw.sp || 0, posting: rw.posting || 0, exempt: !!rw.exempt, exemptNow: exemptNow, myOvr: careerIntlPowerOvr(c, run.ev), opp: run.opp || "" };
  if (!Array.isArray(c.intlMedals)) c.intlMedals = [];
  c.intlMedals.push(rec);
  if (c.intlMedals.length > 40) c.intlMedals = c.intlMedals.slice(-40);
  if (!c.intlDone || typeof c.intlDone !== "object") c.intlDone = {};
  c.intlDone[careerIntlDoneKey(run.ev, run.year)] = place;
  run.rec = rec;
  if (typeof careerCommIntlPosts === "function") careerCommIntlPosts(c, rec, run);
  return rec;
}
// 1라운드 진행 — 승리 시 다음 라운드, 4강 패배 시 3위·동메달 결정전, 결승 패배 시 준우승
function careerIntlPlayRound(c, force) {
  c = c || career; if (!c || !c.intlRun) return { ok: false, reason: "진행 중인 국가대표 토너먼트가 없습니다" };
  const run = c.intlRun, ev = careerIntlEvent(run.ev); if (!ev) return { ok: false, reason: "대회 정보 없음" };
  if (run.done) return { ok: false, reason: "이미 끝난 대회입니다" };
  const sim = careerIntlSimMatch(c, run.ev, run.opp, force);
  const rec = { round: run.round, label: careerIntlRoundLabel(run, ev), bronze: !!run.bronze, opp: run.opp, oppName: sim.oppName, oppFlag: sim.oppFlag, oppShort: sim.oppShort,
    oppOvr: sim.oppOvr, myOvr: sim.myOvr, p: sim.p, win: sim.win, score: sim.score, myR: sim.myR, oppR: sim.oppR, inn: sim.inn, lines: sim.lines, user: sim.user, userLine: sim.userLine };
  if (!Array.isArray(run.log)) run.log = [];
  run.log.push(rec);
  if (sim.win) {
    if (run.round >= 2) careerIntlFinish(c, run, run.bronze ? "third" : "champion");
    else { run.round++; run.opp = run.opps[run.round]; run.oppOvr = careerIntlTeamOvr(run.opp, run.ev); }
  } else {
    if (run.round === 0) careerIntlFinish(c, run, "out");
    else if (run.round === 1) { run.round = 2; run.bronze = true; run.opp = run.bronzeOpp; run.oppOvr = careerIntlTeamOvr(run.opp, run.ev); }
    else careerIntlFinish(c, run, run.bronze ? "fourth" : "runnerUp");
  }
  if (typeof saveCareer === "function") saveCareer();
  return { ok: true, rec: rec, run: run, done: !!run.done, place: run.place || null, sim: sim };
}
// MLB 포스팅 가산점 — WBC 우승 +10 / 준우승 +6 / 4강 +3 (여러 번 우승해도 합계 최대 +10)
function careerIntlPostingBonus(c) {
  const list = (c && Array.isArray(c.intlMedals)) ? c.intlMedals : [];
  let n = 0;
  for (let i = 0; i < list.length; i++) n += Math.max(0, Math.floor(Number(list[i] && list[i].posting) || 0));
  return Math.min(10, n);
}
// 국제대회 커뮤니티 속보·팬 반응 — 병역 면제·우승/준우승/4강·한일전 승리·탈락 (직접 욕설 0)
function careerCommIntlPosts(c, rec, run) {
  if (!c || !rec || typeof careerCommAdd !== "function") return [];
  if (!Array.isArray(c.community)) c.community = [];
  const nm = String(c.name || "내 선수");
  const ev = careerIntlEvent(rec.ev) || { name: rec.ev };
  const made = [];
  const push = function (key, spec) {
    if (typeof careerCommFlag === "function" && !careerCommFlag(c, "intl:" + key)) return;
    const p = careerCommAdd(c, spec); if (p) made.push(p);
  };
  const yk = rec.ev + ":" + rec.year;
  const log = (run && Array.isArray(run.log)) ? run.log : [];
  const beatJpn = log.some(function (x) { return x && x.win && x.opp === "JPN"; });
  if (rec.exemptNow) {
    push("exempt:" + yk, { src: "뉴스", tag: "속보", likes: 252,
      title: "🎖️ [속보] " + nm + ", " + ev.name + " " + rec.label + "… 병역 면제 확정!",
      body: nm + "이(가) " + ev.name + "에서 " + rec.label + "을(를) 따내며 병역 면제를 확정했다. 이제 병역 걱정 없는 커리어다. \"야구에만 집중하겠다\" 소감.",
      comments: ["면제 축하해!!", "국가대표 영웅이다", "이제 야구만 하자", "트로피 진열장에 메달 추가"] });
  }
  const trophyPlace = rec.trophy;
  if (trophyPlace && rec.place === "champion") {
    push("champ:" + yk, { src: "뉴스", tag: "속보", likes: 236,
      title: ev.icon + " [속보] " + nm + ", " + ev.name + " " + rec.label + " 이끌었다!!",
      body: nm + "의 활약 속에 대한민국이 " + ev.name + " 정상에 올랐다. 대회 내내 중심을 잡은 " + nm + "에게 대회 MVP급 찬사가 쏟아지고 있다.",
      comments: ["이건 영구 명예다", "국가대표 에이스 인정", "트로피 진열장 터지겠다", "다음 대회도 가자"] });
    push("champfan:" + yk, { src: "야갤", tag: "개념글", likes: 191,
      title: ev.icon + " " + nm + " " + ev.name + " " + rec.label + " ㄷㄷ — 역대급 국가대표 활약",
      body: "대회 내내 " + nm + "이(가) 경기를 지배했다. 팬들은 \"국가대표에 이런 선수가 또 나올까\"라는 반응이다.",
      comments: ["숫자가 말해준다", "대표팀 캡틴감", "트로피 진열장에 하나 추가", "오늘은 다 잊고 축하하자"] });
  } else if (trophyPlace && rec.place === "runnerUp") {
    push("runner:" + yk, { src: "뉴스", tag: "속보", likes: 168,
      title: "🥈 " + nm + ", " + ev.name + " 준우승… 결승서 마지막 한 점이 아쉬웠다",
      body: "대한민국이 " + ev.name + " 결승에서 아쉽게 패하며 준우승에 만족해야 했다. " + nm + "의 활약은 끝까지 빛났다.",
      comments: ["준우승도 대단하다", "다음엔 꼭 우승 가자", "수고했다 진짜", "트로피 진열장에 준우승도 추가"] });
  } else if (trophyPlace && (rec.place === "third" || rec.place === "fourth")) {
    const isWbc = rec.ev === "wbc";
    push("four:" + yk, { src: "엠팍", tag: "속보", likes: 142,
      title: (isWbc ? "🌍 " + nm + ", WBC 4강 이끌었다!" : rec.icon + " " + nm + ", " + ev.name + " " + rec.label + "!") + (isWbc ? " — 대회 최고 성적 도전 마감" : ""),
      body: (isWbc ? "대한민국이 월드 베이스볼 클래식 4강 무대까지 올랐다. " : "대한민국이 " + ev.name + "에서 " + rec.label + "을(를) 획득했다. ") + nm + "의 활약이 결정적이었다.",
      comments: ["4강도 대단하다", "역대급 선전", "다음 대회는 결승 가자", "트로피 진열장에 추가"] });
  } else if (rec.place === "out") {
    push("out:" + yk, { src: "엠팍", tag: "속보", likes: 92,
      title: "😢 " + nm + ", " + ev.name + " " + rec.label + "… 다음 대회를 노린다",
      body: "대한민국이 " + ev.name + "에서 첫 상대에게 막히며 탈락했다. " + nm + "는 다음 대회에서 설욕을 다짐했다.",
      comments: ["아쉽다 다음엔 되자", "몸 조심하고 와라", "다음 대회 기다린다", "수고했다"] });
  }
  if (beatJpn) {
    push("jpn:" + yk, { src: "야갤", tag: "개념글", likes: 174,
      title: "⚔️ 한일전 승리! " + nm + " 활약에 일본 격침 — " + ev.name,
      body: "대한민국이 " + ev.name + "에서 일본을 꺾었다. " + nm + "의 결정적인 활약에 팬들이 열광하고 있다.",
      comments: ["한일전은 무조건 이긴다", "일본전만큼은 못 참지", "오늘은 다 잊고 축하하자", "일본만 만나면 달라진다"] });
  }
  return made;
}
// 허브 카드·프로브용 요약 모델 — 올해 대회(발탁 가능/완료/사유) + 진행 중 토너먼트 + 다음 대회
function careerIntlCardModel(c) {
  if (!c || typeof CAREER_INTL_EVENTS === "undefined") return null;
  const year = careerIntlYearNum(c);
  const items = [];
  let next = null;
  CAREER_INTL_ORD.forEach(function (id) {
    const ev = careerIntlEvent(id), yinfo = careerIntlYearInfo(c, id), el = careerIntlEligible(c, id);
    const doneRec = (c.intlDone && c.intlDone[careerIntlDoneKey(id, year)]) || null;
    const row = { ev: id, name: ev.name, icon: ev.icon, year: yinfo.year, isHost: yinfo.isHost, nextYear: yinfo.nextYear, toNext: yinfo.toNext,
      eligible: !!el.ok, ongoing: !!el.ongoing, reason: el.reason || "", done: doneRec, cutOvr: ev.cutOvr, korOvr: careerIntlTeamOvr("KOR", id), field: ev.field.slice(), size: ev.size };
    items.push(row);
    const ny = yinfo.isHost ? yinfo.year : yinfo.nextYear;
    if (!next || ny < next.year || (ny === next.year && row.isHost)) next = { ev: id, name: ev.name, icon: ev.icon, year: ny, toNext: ny - year };
  });
  const run = (c.intlRun && !c.intlRun.done && c.intlRun.year === year) ? c.intlRun : null;
  return { year: year, items: items, thisYear: items.filter(function (x) { return x.isHost; }), run: run, next: next, boost: careerIntlUserBoost(c), ovr: careerOvr(c) };
}
// ── 스킬 패시브 발동 여부 — 커리어 경기(S.careerOn && S.career.skillNodes)에서만 true ('바로 한 판' 0-diff) ──
function careerSkillOn(id) { return !!(typeof S !== "undefined" && S.careerOn && S.career && S.career.skillNodes && S.career.skillNodes[id] === true); }
// ═════════════════════════════════════════════════════════════
// 89차(v0.86): 4보드 스킬 트리 76노드 패시브 헬퍼 — 전부 careerSkillOn() 가드(커리어 경기 + 해당 노드 해금 시에만)
//   · 투수: 구위(p_vel_gold·p_vel_heavy·p_vel_ride·p_vel_tunnel·p_four_rise·p_vel_two) · 변화구(p_brk_slider_ang·p_brk_change_drop) ·
//           제구(p_ctl_paint·p_ctl_first·p_ctl_2s·p_ctl_plus·p_ctl_gold) · 체력/멘탈(p_sta_fat·p_sta_runner·p_mnd_clutch·p_sta_focus·p_sta_gear·p_sta_gold)
//   · 야수: 파워(d_pow_pull·d_pow_oppo·d_pow_launch·d_pow_exit·d_pow_first·d_pow_gold) · 컨택(d_con_bad·d_con_full·d_con_k·d_con_gold) ·
//           주루(d_spd_burst·d_spd_infield·d_spd_slide·d_spd_gold) · 수비(d_fld_dive·d_fld_ready·d_fld_gold)
// ═════════════════════════════════════════════════════════════
// ── 투수 ──
function careerSkillHeatMul(key) {   // 포심·투심 헛스윙: 하이 라이저 +6% · 헤비 볼 +4% (contactProb 배율)
  if (key !== "four" && key !== "two") return 1;
  let m = 1;
  if (careerSkillOn("p_vel_gold")) m *= 0.94;
  if (careerSkillOn("p_vel_heavy")) m *= 0.96;
  return m;
}
function careerSkillAiQAdd(key) {   // 포심·투심 타구 질(q) 가산 — 전부 음수(억제)
  let q = 0;
  if (key === "four" || key === "two") {
    if (careerSkillOn("p_vel_gold")) q -= 0.08;      // 👑 하이 라이저 −8% (포심·투심)
    if (careerSkillOn("p_vel_tunnel")) q -= 0.04;    // 직구 원투 펀치 −4% (포심·투심)
    if (key === "four" && careerSkillOn("p_four_rise")) q -= 0.04;   // 라이징 포심 −4%
    if (key === "two" && careerSkillOn("p_vel_two")) q -= 0.06;      // 강속 투심 시너지 −6%
  }
  return q;
}
function careerSkillBrkMul(key) {   // 변화구 무브먼트 배율: 슬라이더 각도 강화(횡 +10%) · 체인지업 낙차 강화(종 +10%)
  let m = 1;
  if (key === "slider" && careerSkillOn("p_brk_slider_ang")) m *= 1.10;
  if (key === "change" && careerSkillOn("p_brk_change_drop")) m *= 1.10;
  return m;
}
function careerSkillChaseMul(key) { return ((key === "four" || key === "two") && careerSkillOn("p_vel_ride")) ? 1.06 : 1; }   // 구위 압박 — 포심·투심 유인구 추격 +6%
function careerSkillGaugeMul() { return careerSkillOn("p_ctl_paint") ? 1.08 : 1; }                                           // 보더라인 마스터 — 제구 게이지 판정 폭 +8%
function careerSkillGaugeCtxMul() {   // 89차 신규: 상황별 제구 게이지 — 초구 스트라이크 · 2S 결정구 제구 · 승부처 집중
  if (!(typeof S !== "undefined" && S.careerOn && S.career && S.career.skillNodes)) return 1;
  let m = 1;
  if (careerSkillOn("p_ctl_first") && S.balls === 0 && S.strikes === 0) m *= 1.08;
  if (careerSkillOn("p_ctl_2s") && S.strikes === 2) m *= 1.08;
  if (careerSkillOn("p_sta_focus") && S.bases && (S.bases[1] || S.bases[2])) m *= 1.10;
  return m;
}
function careerSkillRispScatterMul() { return careerSkillOn("p_mnd_clutch") ? 0.85 : 1; }                                   // 위기 탈출 — 득점권 산포 −15%
function careerSkillScatterMul() { return careerSkillOn("p_ctl_gold") ? 0.85 : 1; }                                         // 👑 핀포인트 에이스 — 모든 릴리스 산포 −15%
function careerSkillCtxScatterMul() {   // 89차 신규: 상황별 산포 — 주자 억제(주자 있을 때 −10%) · 강심장 에이스(득점권 −10%)
  if (!(typeof S !== "undefined" && S.careerOn && S.career && S.career.skillNodes)) return 1;
  let m = 1;
  const b = S.bases || null;
  if (careerSkillOn("p_sta_runner") && b && (b[0] || b[1] || b[2])) m *= 0.90;
  if (careerSkillOn("p_sta_gold") && b && (b[1] || b[2])) m *= 0.90;
  return m;
}
function careerSkillStamCostMul() { return careerSkillOn("p_sta_fat") ? 0.88 : 1; }                                          // 피로 감소 — 투구 체력 소모 −12%
function careerSkillClutchVeloAdd() {   // 승부처 구속(km/h 가산) — 승부처 구속 +2 · 👑 강심장 에이스 +3 (득점권 한정)
  if (!(typeof S !== "undefined" && S.careerOn && S.career && S.career.skillNodes)) return 0;
  if (!(S.bases && (S.bases[1] || S.bases[2]))) return 0;
  let a = 0;
  if (careerSkillOn("p_sta_gear")) a += 2;
  if (careerSkillOn("p_sta_gold")) a += 3;
  return a;
}
function careerSkillPerfectPlusMul() {   // PERFECT+ 구간 폭: PERFECT+ 확장 +20% · 👑 핀포인트 에이스 +30% (곱연산)
  let m = 1;
  if (careerSkillOn("p_ctl_plus")) m *= 1.20;
  if (careerSkillOn("p_ctl_gold")) m *= 1.30;
  return m;
}
// ── 야수 ──
function careerSkillOppoOn() { return careerSkillOn("d_pow_oppo"); }                                                         // 밀어치기 장인 — 반대 방향 q +8%
function careerSkillPullOn() { return careerSkillOn("d_pow_pull"); }                                                         // 당겨치기 강타 — 당겨친 방향 q +8%
function careerSkillClutchOn() { return careerSkillOn("d_pow_gold"); }                                                       // 👑 클러치 거포 — 득점권 장타 질 +10%
function careerSkillLaunchAdd() { return careerSkillOn("d_pow_launch") ? 3.0 : 0; }                                          // 발사각 마스터 — 타구 발사각 +3°
function careerSkillExitMul() { return careerSkillOn("d_pow_exit") ? 1.03 : 1; }                                             // 배럴 강타 — 타구 속도 +3%
function careerSkillGroundExitMul() { return careerSkillOn("d_spd_infield") ? 1.04 : 1; }                                   // 내야 안타 스페셜 — 땅볼 타구 속도 +4%
function careerSkillFirstPitchWinMul() { return (careerSkillOn("d_pow_first") && (typeof S === "undefined" || (S.balls === 0 && S.strikes === 0))) ? 1.08 : 1; }   // 초구 킬러 — 0-0 초구 타이밍 창 +8%
function careerSkillFullCountMul() {   // 풀카운트 장인 — 3-2 타이밍 창 +10% · 삼진 억제 — 2스트라이크 타이밍 창 +6%
  let m = 1;
  if (typeof S !== "undefined" && S.strikes === 2) {
    if (careerSkillOn("d_con_full") && S.balls === 3) m *= 1.10;
    if (careerSkillOn("d_con_k")) m *= 1.06;
  }
  return m;
}
function careerSkillContactEdgeMul() { return careerSkillOn("d_con_gold") ? 1.10 : 1; }                                      // 👑 안타 제조기 — 존 경계 파울 커트·컨택 +10%
function careerSkillBadBallMul() { return careerSkillOn("d_con_bad") ? 1.08 : 1; }                                          // 배드볼 히터 — 존 밖 보더라인 커트 폭 +8%
function careerSkillRunSpdMul() {   // 주루·기동 속도: 폭발적 첫 발 +5% · 슬라이딩/귀루 센스 +4% · 👑 번개 주자 +12%
  let m = 1;
  if (careerSkillOn("d_spd_burst")) m *= 1.05;
  if (careerSkillOn("d_spd_slide")) m *= 1.04;
  if (careerSkillOn("d_spd_gold")) m *= 1.12;
  return m;
}
function careerSkillDiveMul() { return careerSkillOn("d_fld_dive") ? 1.10 : 1; }                                             // 다이빙 반경 확장 — 다이빙 포구 반경 +10%
function careerSkillReachMul() {   // 포구 반경: 👑 철벽 레이저 +10% · 수비 준비 자세 +6%
  let m = 1;
  if (careerSkillOn("d_fld_gold")) m *= 1.10;
  if (careerSkillOn("d_fld_ready")) m *= 1.06;
  return m;
}
function careerSkillThrowSpeedMul() { return careerSkillOn("d_fld_gold") ? 1.10 : 1; }                                       // 👑 철벽 레이저 — 송구 속도 +10%
function careerSkillThrowAccMul() { return careerSkillOn("d_fld_gold") ? 0.90 : 1; }                                        // 👑 철벽 레이저 — 송구 정확 +10% (조준 반경 ×0.90)
const CAREER_GRADE_KEYS = ["S", "A", "B", "C", "D", "E", "F"];
const CAREER_GRADE_GROWTH = { S: 5, A: 4, B: 3, C: 2, D: 1, E: 0, F: 0 };   // 전체 스텟 성장 (S는 핵심 2스텟 추가 +1)
const CAREER_OVR_REQ = { hs: 60, kbo: 82 };                                   // 15차: 승급/영입 필수 실력(OVR) — 고교 60 · KBO→MLB 포스팅 72→82 대폭 상향
const CAREER_MLB_SEASONS = 3;                                                 // 15차: MLB 포스팅 자격 — 최소 KBO 3시즌 이상
const CAREER_MLB_GRADES = ["S", "A"];                                         // 15차: MLB 포스팅 자격 — 시즌 평가 S 또는 최상위 A급
const CAREER_HS_YEARS = 3;                                                    // 9차: 고교 3년제(1학년 → 2학년 → 3학년 졸업 KBO 드래프트) · 고교는 이적 없음
const CAREER_MLB_SEASON = 5;                                                  // MLB는 5경기마다 1년(연차) 결산
const CAREER_MAX_HISTORY = 12;
// ── 25차: 훈련 포인트(집중 훈련 직접 실행 횟수) — 새 커리어 2 · 직접 뛴 경기 1판마다 +1 · 최대 5 보유 ──
const CAREER_TRAIN_START = 2, CAREER_TRAIN_MAX = 5;
const CAREER_TRAIN_XP_MAIN = 60, CAREER_TRAIN_XP_SUB = 35;   // 특화 주 스텟 +60 · 부 스텟 +35 (26차: 균형 성장 제거)
// ── 29차: 커리어 투수 구종 한정·해금 — 89차(v0.86)부터 신인은 포심(four) 단일 시작 · 나머지 6구종(투심·슬라이더·커브·체인지업·포크·스위퍼)은 스킬 트리에서 SP로 해금 ──
const CAREER_PITCH_ORDER = ["four", "two", "slider", "curve", "change", "fork", "sweeper"];
const CAREER_PITCH_START_ARSENAL = ["four"];
const CAREER_PITCH_UNLOCK_COST = 2;   // 구종 1종 습득에 드는 훈련 기회(trainPts) — 훈련 1회 실행(-1회)의 두 배
// ── 51차: 정밀(레이저) 송구 해금 — 커리어 고교·KBO는 잠김(훈련 불가) · MLB에서 훈련 기회 1회(-1pt)씩 3회(preciseTrain 0→3)로 해금 ──
const CAREER_PRECISE_TRAIN_NEED = 3;
const CAREER_PRECISE_TRAIN_COST = 1;


function careerClub(id) {
  for (const k in CAREER_CLUBS) { const arr = CAREER_CLUBS[k]; for (let i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; }
  return null;
}
function careerClubName(id) { const c = careerClub(id); return c ? c.name : "—"; }
function careerClubShort(id) { const c = careerClub(id); return c ? c.short : "—"; }
function careerClubColor(id) { const c = careerClub(id); return c ? c.color : "#94a3b8"; }
function careerDefaultClub(league) {
  const want = CAREER_DEFAULT_CLUB[league]; const wc = careerClub(want);
  if (wc && wc.league === league) return want;
  const arr = CAREER_CLUBS[league] || []; return arr.length ? arr[0].id : "";
}

let career = null;        // 저장된 커리어 (S.career와 같은 객체)
let careerResult = null;  // 마지막 커리어 경기 심사 결과
let titlePanel = null;    // 열린 타이틀 패널 키
let titleT = 0;           // 타이틀 카메라 회전 시간
let setupPos = "SS";
let setupPRole = "SP";   // 75차: 새 투수 커리어 생성 시 고르는 보직(SP 선발 · RP 중간 계투 · CP 마무리)
let setupArch = null;   // 88차(v0.85): 신입 아키타입 선택 제거 — 새 커리어는 archetype 없이(null) 시작(변수는 기존 호환용으로만 남김)
let setupClub = CAREER_DEFAULT_CLUB.hs;   // 5차: 고교 신입 소속 학교

// 7차: 타격 기록(ab·h·b2·b3·hr·rbi·bb·so) 추가 — 옛 세이브는 careerSanitize.fill이 0으로 자동 마이그레이션
function zeroCareerStats() { return { games: 0, po: 0, a: 0, errors: 0, dp: 0, great: 0, stealsCaught: 0, ofAssist: 0, outs: 0, runs: 0, hits: 0, k: 0, wins: 0, sv: 0, hld: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, rbi: 0, bb: 0, so: 0 }; }
function newCareer(name, pos, club, pRole, arch) {
  const p = (CAREER_POS.indexOf(pos) >= 0 ? pos : "SS");
  const cb = careerClub(club);
  const cid = (cb && cb.league === "hs") ? club : careerDefaultClub("hs");
  // 88차(v0.85): 아키타입은 선택값 — 명시적으로 전달된 경우(기존 호환·테스트)만 적용하고, 없으면 null(포지션 기본 균형 스텟)
  const archId = (typeof arch === "string" && arch) ? careerArchSanitize(p, arch) : null;
  return { v: 2, active: true, name: name || "박선우", pos: p, pRole: (p === "P") ? ((pRole === "RP" || pRole === "CP") ? pRole : "SP") : null, archetype: archId, league: "hs", club: cid, year: 1, ageBase: 16,
    stats: defaultCareerStats(p, archId), history: [], lastGrade: null, lastScore: null, lastYear: null, pending: null,
    games: 0, kboSeasons: 0, season: zeroCareerStats(), total: zeroCareerStats(), badges: [], goals: {}, promos: 0, fails: 0,
    salary: 0, training: null, contract: null, military: { status: "none", seasonsLeft: 0, defer: false, warn: false, forced: false, agTries: 0, agLastYear: 0, log: [] },
    kneelThrowUnlocked: false,   // 13차: 향후 커리어 훈련 '앉아서 송구' 해금 훅 (기본 false — 아직 해금 방법 없음, 기상 중 빠른 송구를 무릎 송구로 잇는 자리)
    // ── 18차: 특수 기술 훈련('앉아서 송구') 진행도·슬롯 · 인터뷰 인기/케미 · 우승 반지·가을야구 기록 ──
    skills: { kneelThrowUnlocked: false }, kneelThrowProg: 0, kneelTrainSessions: 1,
    preciseTrain: 0, preciseUnlocked: false,   // 51차: 정밀(레이저) 송구 훈련 0→3 · 해금 — MLB에서만 훈련 가능(고교·KBO 잠김)
    popularity: 50, chemistry: 50, rings: [], postHistory: [], postStats: zeroCareerStats(), postseason: null, interviews: {},
    awards: [],   // 90차(v0.87): 통산 시즌 어워드 [{ id, name, icon, league, year, club, bonusSp, statText }]
    intlMedals: [], intlDone: {}, intlRun: null,   // 91차(v0.88): 국제대회 통산 메달/기록 · 같은 해 같은 대회 중복 출전 방지 · 진행 중 토너먼트
    community: [], commFlags: [], standings: null, streak: { type: null, n: 0 }, lastGame: null,
    kboLeague: null, messages: [],   // 30차: KBO 연승·연패 분위기 기록(kboLeague.streaks) · 카톡/메시지 이벤트(messages)
    xp: {},   // 20차: 스텟별 실시간 XP 게이지(0~100) — 100 도달 시 스텟 +1
    sp: CAREER_SP_START, spEarned: CAREER_SP_START,   // 89차(v0.86): 스킬 트리 스킬 포인트 — 새 커리어 6 SP 시작
    skillNodes: {}, skillDelta: {}, skillScaleVer: 2, skillTab: (p === "P") ? "p_vel" : "d_pow",   // 85차: 해금 노드 · 적용 델타 · 마지막 본 마인드맵 보드 · 87차: 수치 스케일 버전(2)
    arsenal: (p === "P") ? CAREER_PITCH_START_ARSENAL.slice() : null,   // 89차(v0.86): 투수 보유 구종 — 신인은 포심(four) 단일 시작(나머지 6구종은 스킬 트리에서 SP로 해금)
    batForm: "default", pitchForm: "default",   // 33차: 내 선수 시그니처 타격폼(6종)·투구폼(5종) 선택 — 커리어 localStorage(CAREER_KEY)에 저장
    bulkedUp: false, ageCurveYear: 0 };   // 68차: KBO 2년차 벌크업 1회 발동 플래그 · 에이징 커브 마지막 적용 연차(중복 0)
}
function careerSanitize(c) {
  if (!c || typeof c !== "object" || !c.active || !CAREER_LEAGUES[c.league]) return null;
  if (CAREER_POS.indexOf(c.pos) < 0) c.pos = "SS";
  // 75차: 투수 보직 마이그레이션 — 옛 투수 세이브(pRole 없음)는 선발(SP)로 호환, 야수는 null
  c.pRole = (c.pos === "P") ? ((c.pRole === "RP" || c.pRole === "CP") ? c.pRole : "SP") : null;
  c.name = String(c.name == null ? "박선우" : c.name).replace(/[<>"&]/g, "").trim().slice(0, 8) || "박선우";
  // 33차: 시그니처 폼 선택 마이그레이션 — 옛 세이브는 기본 폼(default = 마크 3 · 704b38e 0.000)
  if (typeof SIG_BATTER_FORMS === "undefined" || !SIG_BATTER_FORMS[c.batForm]) c.batForm = "default";
  if (typeof SIG_PITCHER_FORMS === "undefined" || !SIG_PITCHER_FORMS[c.pitchForm]) c.pitchForm = "default";
  const fill = (dst, src) => { const z = zeroCareerStats(); for (const k in z) dst[k] = Math.max(0, Math.floor(Number(src && src[k]) || 0)); dst.games = Math.min(dst.games, 999); return dst; };
  c.season = fill(c.season || {}, c.season); c.total = fill(c.total || {}, c.total);
  c.games = Math.max(0, Math.min(999, Math.floor(Number(c.games) || 0)));   // 18차: KBO 144경기 대비 상한 999
  if (!Array.isArray(c.badges)) c.badges = [];
  if (!c.goals || typeof c.goals !== "object") c.goals = {};
  c.promos = Math.max(0, Math.floor(Number(c.promos) || 0)); c.fails = Math.max(0, Math.floor(Number(c.fails) || 0));
  // ── 5차 마이그레이션: 스텟 없는 옛 세이브 → 포지션 기본 스텟 자동 초기화 · 연차 · 클럽 · 히스토리 ──
  c.stats = normalizeCareerStats(c.pos, c.stats);
  // 88차(v0.85): 아키타입은 유효한 값이 이미 있는 세이브만 유지(무손실 호환) — null/없음은 강제로 기본값을 채우지 않고 null 유지
  c.archetype = (typeof c.archetype === "string" && CAREER_ARCHETYPES[c.archetype] && CAREER_ARCHETYPES[c.archetype].group === careerArchGroup(c.pos)) ? c.archetype : null;
  c.year = Math.max(1, Math.min(99, Math.floor(Number(c.year) || 1)));
  // 9차: 나이 기준(새 커리어 고교 1학년 17세 = ageBase 16 + 연차) — 기존 프로 세이브는 옛 기준(18 + 연차) 유지
  if (c.ageBase == null || !isFinite(Number(c.ageBase))) c.ageBase = (c.league === "hs") ? 16 : 18;
  c.ageBase = Number(c.ageBase);
  if (!c.club || !careerClub(c.club) || careerClub(c.club).league !== c.league) c.club = careerDefaultClub(c.league);
  if (!Array.isArray(c.history)) c.history = [];
  c.history = c.history.filter((h) => h && CAREER_LEAGUES[h.league]).slice(-CAREER_MAX_HISTORY).map((h) => ({
    year: Math.max(1, Math.floor(Number(h.year) || 1)), league: h.league,
    club: (h.club && careerClub(h.club)) ? h.club : careerDefaultClub(h.league),
    grade: CAREER_GRADE_KEYS.indexOf(h.grade) >= 0 ? h.grade : "E",
    score: Math.max(0, Math.min(100, Math.floor(Number(h.score) || 0))),
    ovr: Math.max(30, Math.min(99, Math.floor(Number(h.ovr) || 50))),
    delta: Math.max(-9, Math.min(9, Math.floor(Number(h.delta) || 0))),
    verdict: String(h.verdict || ""), ok: !!h.ok, next: h.next || null, nextName: h.nextName || null,
    era: h.era != null ? Number(h.era) : null, k: h.k != null ? Number(h.k) : null, fpct: h.fpct != null ? Number(h.fpct) : null
  }));
  // 15차: KBO 완료 시즌 수(MLB 포스팅 자격) — 옛 세이브는 history의 kbo 시즌 수로 자동 마이그레이션
  c.kboSeasons = Math.max(0, Math.floor(Number(c.kboSeasons) || 0));
  if (c.history.length) c.kboSeasons = Math.max(c.kboSeasons, c.history.filter(function (h) { return h && h.league === "kbo"; }).length);
  // 68차: 옛 세이브 마이그레이션 — 벌크업 미발동(false) · 에이징 커브 적용 연차 0 (기존 스텟은 그대로 보존)
  c.bulkedUp = !!c.bulkedUp;
  c.ageCurveYear = Math.max(0, Math.floor(Number(c.ageCurveYear) || 0));
  const last = c.history.length ? c.history[c.history.length - 1] : null;
  c.lastGrade = CAREER_GRADE_KEYS.indexOf(c.lastGrade) >= 0 ? c.lastGrade : (last ? last.grade : null);
  c.lastScore = c.lastScore == null ? (last ? last.score : null) : Math.max(0, Math.min(100, Math.floor(Number(c.lastScore) || 0)));
  c.lastYear = c.lastYear == null ? (last ? last.year : null) : Math.max(1, Math.floor(Number(c.lastYear) || 1));
  if (!c.pending || typeof c.pending !== "object" || !c.pending.seasonEnd || !Array.isArray(c.pending.offers)) c.pending = null;
  else if (c.pending.chosen === undefined) c.pending.chosen = null;
  // 9차: 고교 3년제 마이그레이션 — 고교 pending은 1·2학년 '진급'만 / 3학년 졸업만 KBO 드래프트 · 다른 고교 이적 오퍼는 제거
  if (c.league === "hs" && c.pending) {
    const p = c.pending;
    p.year = Math.max(1, Math.floor(Number(p.year) || 1));
    const sameSchool = careerStayOption(c);
    if (p.year < CAREER_HS_YEARS) {
      p.verdict = "advance"; p.nextGrade = p.year + 1; p.offers = []; p.stayOption = sameSchool; p.to = null; p.chosen = null;
    } else {
      const keep = (p.verdict === "promoted") ? p.offers.filter(function (x) { return x && x.league === "kbo"; }) : [];
      if (keep.length) { p.verdict = "promoted"; p.offers = keep; p.to = "kbo"; p.stayOption = null; }
      else { p.verdict = "undrafted"; p.offers = []; p.stayOption = sameSchool; p.to = null; }
    }
  }
  // ── 6차 마이그레이션: 연봉·집중 훈련·병역·커뮤니티·순위표·계약·최근 경기 ──
  c.salary = Math.max(0, Math.round(Number(c.salary) || 0));
  // 85차(v0.82): 집중 훈련 폐지 — 시즌 집중 훈련 선택 대신 '스킬 트리'로 교체
  c.training = null;
  if (!c.military || typeof c.military !== "object") c.military = { status: "none", seasonsLeft: 0, defer: false, warn: false, forced: false, agTries: 0, agLastYear: 0, log: [] };
  careerMil(c);
  if (!Array.isArray(c.community)) c.community = [];
  c.community = c.community.filter(function (x) { return x && typeof x === "object" && x.title; }).slice(0, 24).map(function (p) {
    const likes = Math.max(0, Math.floor(Number(p.likes) || 0));
    const id = String(p.id || ("c" + Math.floor(Math.random() * 1e9)));
    return { id: id, src: String(p.src || "엠팍"), srcCls: p.srcCls || careerCommSrcCls(p.src || "엠팍"), tag: String(p.tag || "잡담"),
      title: String(p.title).slice(0, 120), body: String(p.body || "").slice(0, 900), time: String(p.time || "방금 전"), likes: likes, liked: !!p.liked,
      views: Math.max(0, Math.floor(Number(p.views) || 0)),
      comments: Array.isArray(p.comments) ? p.comments.map(function (s) { return String(s).slice(0, 200); }).filter(Boolean).slice(0, 7) : [] };
  });
  // 30차: KBO 연승·연패 분위기 상태
  if (!c.kboLeague || typeof c.kboLeague !== "object") c.kboLeague = null;
  if (c.kboLeague) {
    const lgY = Math.max(1, Math.floor(Number(c.kboLeague.year) || (c.year || 1)));
    const stIn = (c.kboLeague.streaks && typeof c.kboLeague.streaks === "object") ? c.kboLeague.streaks : {};
    const stOut = {};
    for (const k in stIn) { const v = Math.floor(Number(stIn[k]) || 0); if (v) stOut[k] = clamp(v, -20, 20); }
    c.kboLeague = { year: lgY, streaks: stOut };
  }
  // 30차: 카톡/메시지 이벤트 마이그레이션
  if (!Array.isArray(c.messages)) c.messages = [];
  c.messages = c.messages.filter(function (m) { return m && typeof m === "object" && m.id && m.text; }).slice(0, 24).map(function (m) {
    const choices = Array.isArray(m.choices) ? m.choices.filter(function (ch) { return ch && ch.label != null; }).slice(0, 3).map(function (ch) {
      return { label: String(ch.label).slice(0, 80), reply: String(ch.reply || "").slice(0, 200), fx: (ch.fx && typeof ch.fx === "object") ? ch.fx : {} };
    }) : [];
    const chosen = (m.chosen != null && choices[m.chosen]) ? Math.floor(Number(m.chosen)) : null;
    return { id: String(m.id), tpl: String(m.tpl || ""), from: String(m.from || "메시지").slice(0, 20), emoji: String(m.emoji || "💬").slice(0, 4), time: String(m.time || "방금 전").slice(0, 12),
      text: String(m.text).slice(0, 300), choices: choices, chosen: chosen, reply: m.reply != null ? String(m.reply).slice(0, 200) : null,
      fxOut: (m.fxOut && typeof m.fxOut === "object") ? m.fxOut : null, read: !!m.read, at: Number(m.at) || 0 };
  });
  if (!Array.isArray(c.commFlags)) c.commFlags = [];
  c.commFlags = c.commFlags.map(String).slice(-80);
  if (!c.standings || typeof c.standings !== "object" || !Array.isArray(c.standings.teams) || !Array.isArray(c.standings.schedule)) c.standings = null;
  if (!c.streak || typeof c.streak !== "object") c.streak = { type: null, n: 0 };
  c.contract = (c.contract && typeof c.contract === "object") ? { years: Math.max(1, Math.floor(Number(c.contract.years) || 1)), startYear: Math.max(1, Math.floor(Number(c.contract.startYear) || 1)), salary: Math.max(0, Math.round(Number(c.contract.salary) || 0)) } : null;
  c.lastGame = (c.lastGame && typeof c.lastGame === "object") ? c.lastGame : null;
  c.kneelThrowUnlocked = !!c.kneelThrowUnlocked;   // 13차: 옛 세이브는 false 로 자동 마이그레이션
  // ── 18차 마이그레이션: 특수 기술 진행도/슬롯 · 인기/케미 · 우승 반지 · 가을야구 ──
  c.kneelThrowProg = clamp(Math.floor(Number(c.kneelThrowProg) || 0), 0, 100);
  if (c.kneelTrainSessions == null) c.kneelTrainSessions = 1;
  c.kneelTrainSessions = clamp(Math.floor(Number(c.kneelTrainSessions) || 0), 0, 9);
  if (!c.skills || typeof c.skills !== "object") c.skills = {};
  c.kneelThrowUnlocked = !!(c.kneelThrowUnlocked || c.skills.kneelThrowUnlocked || c.kneelThrowProg >= 100);
  c.skills.kneelThrowUnlocked = !!c.kneelThrowUnlocked;
  if (c.kneelThrowUnlocked) c.kneelThrowProg = 100;
  // ── 51차 마이그레이션: 정밀(레이저) 송구 훈련 진행도(0~3) · 해금 — 옛 세이브는 기본 0/false
  c.preciseTrain = clamp(Math.floor(Number(c.preciseTrain) || 0), 0, CAREER_PRECISE_TRAIN_NEED);
  c.preciseUnlocked = !!(c.preciseUnlocked || c.preciseTrain >= CAREER_PRECISE_TRAIN_NEED);
  if (c.preciseUnlocked) c.preciseTrain = CAREER_PRECISE_TRAIN_NEED;
  c.popularity = clamp(Math.floor(Number(c.popularity == null ? 50 : c.popularity) || 0), 0, 100);
  c.chemistry = clamp(Math.floor(Number(c.chemistry == null ? 50 : c.chemistry) || 0), 0, 100);
  if (!Array.isArray(c.rings)) c.rings = [];
  c.rings = c.rings.filter(function (r) { return r && typeof r === "object"; }).slice(-20);
  // ── 90차(v0.87): 시즌 어워드 통산 기록 마이그레이션 — c.awards 없는 옛 세이브는 [] 로 초기화(다른 필드 무손실) ──
  if (!Array.isArray(c.awards)) c.awards = [];
  c.awards = c.awards.filter(function (a) { return a && typeof a === "object" && a.id && CAREER_AWARDS[a.id]; }).slice(-120).map(function (a) {
    const def = CAREER_AWARDS[a.id];
    return { id: a.id, name: def.name, icon: def.icon,
      league: CAREER_LEAGUES[a.league] ? a.league : (def.league || "kbo"),
      year: Math.max(1, Math.floor(Number(a.year) || 1)),
      club: (a.club && careerClub(a.club)) ? a.club : "",
      bonusSp: Math.max(0, Math.floor(Number(a.bonusSp != null ? a.bonusSp : def.bonusSp) || 0)),
      statText: String(a.statText || "").slice(0, 90) };
  });
  // ── 91차(v0.88): 국제대회 마이그레이션 — 옛 세이브는 intlMedals [] · intlDone {} · intlRun null 로 초기화(다른 필드 무손실) ──
  if (!Array.isArray(c.intlMedals)) c.intlMedals = [];
  c.intlMedals = c.intlMedals.filter(function (m) { return m && typeof m === "object" && m.ev && CAREER_INTL_EVENTS[m.ev] && m.place && CAREER_INTL_EVENTS[m.ev].rewards[m.place]; }).slice(-40).map(function (m) {
    const ev = CAREER_INTL_EVENTS[m.ev], rw = ev.rewards[m.place];
    return { ev: m.ev, year: Math.max(1, Math.floor(Number(m.year) || 1)), place: m.place, label: rw.label || String(m.label || ""), icon: rw.icon || "", badge: rw.badge || ev.name, trophy: !!rw.trophy,
      sp: Math.max(0, Math.floor(Number(m.sp != null ? m.sp : rw.sp) || 0)), posting: Math.max(0, Math.floor(Number(m.posting != null ? m.posting : rw.posting) || 0)),
      exempt: !!rw.exempt, exemptNow: !!m.exemptNow, myOvr: Math.max(0, Math.min(99, Math.floor(Number(m.myOvr) || 0))), opp: String(m.opp || "") };
  });
  if (!c.intlDone || typeof c.intlDone !== "object" || Array.isArray(c.intlDone)) c.intlDone = {};
  const _idOut = {};
  for (const _ik in c.intlDone) {
    const _v = String(c.intlDone[_ik] || ""), _pp = _ik.split("|");
    if (_pp.length === 2 && CAREER_INTL_EVENTS[_pp[1]] && CAREER_INTL_EVENTS[_pp[1]].rewards[_v]) _idOut[_ik] = _v;
  }
  c.intlDone = _idOut;
  if (!c.intlRun || typeof c.intlRun !== "object" || !CAREER_INTL_EVENTS[c.intlRun.ev] || !Array.isArray(c.intlRun.opps) || !Array.isArray(c.intlRun.slots) || !c.intlRun.opp || !Array.isArray(c.intlRun.log)) c.intlRun = null;
  if (!Array.isArray(c.postHistory)) c.postHistory = [];
  c.postHistory = c.postHistory.filter(function (r) { return r && typeof r === "object"; }).slice(-20);
  c.postStats = fill(zeroCareerStats(), c.postStats || {});
  if (c.postseason && (typeof c.postseason !== "object" || !Array.isArray(c.postseason.seeds) || !c.postseason.series)) c.postseason = null;
  if (!c.interviews || typeof c.interviews !== "object") c.interviews = {};
  // 20차: 스텟별 XP 게이지(0~100) 마이그레이션
  if (!c.xp || typeof c.xp !== "object") c.xp = {};
  for (const xk in c.xp) { const xv = Number(c.xp[xk]); c.xp[xk] = (isFinite(xv) && xv > 0) ? Math.min(99, Math.floor(xv)) : 0; }
  // 29차: 커리어 투수 구종 마이그레이션 — 옛 세이브(arsenal 없음)는 시작 구종으로, 이미 습득한 구종은 유지 · 89차: 시작 = 포심 단일
  if (c.pos === "P") {
    let ar0 = Array.isArray(c.arsenal) ? c.arsenal.filter(function (k) { return CAREER_PITCH_ORDER.indexOf(k) >= 0; }) : [];
    if (!ar0.length) ar0 = Array.isArray(c.arsenal) ? CAREER_PITCH_START_ARSENAL.slice() : ["four", "slider", "change"];   // 89차: arsenal 배열이 비어 있으면 포심 단일 시작 · 29차 이전 세이브(arsenal 필드 없음)는 옛 기본 3구종 유지(무손실)
    if (ar0.indexOf("four") < 0) ar0.push("four");   // 포심은 항상 보유
    c.arsenal = CAREER_PITCH_ORDER.filter(function (k) { return ar0.indexOf(k) >= 0; });
  } else c.arsenal = null;
  // ── 85차(v0.82): 스킬 트리 마이그레이션 — 기존 집중 훈련(trainPts) → SP · skillNodes ──
  //   · c.sp 가 없는 옛 세이브: 기존 trainPts(기본 2) + 기존 해금 구종/특수기 + 게임 수 비례 보너스, 최소 4 SP
  //   · 이미 해금해 둔 비기본 구종(투심·커브·포크)과 정밀(레이저)·앉아서 송구는 해당 스킬 노드로 승계 (초기화 시 환불)
  if (!c.skillNodes || typeof c.skillNodes !== "object") c.skillNodes = {};
  if (!c.skillDelta || typeof c.skillDelta !== "object") c.skillDelta = {};
  const _skGroup = careerSkillGroup(c);
  const _skValid = {}; CAREER_SKILL_TREES[_skGroup].forEach(function (bd) { bd.nodes.forEach(function (n) { _skValid[n.id] = 1; }); });
  for (const _sid in c.skillNodes) {
    if (!_skValid[_sid] || c.skillNodes[_sid] !== true || careerSkillDefaultPitch(CAREER_SKILL_NODE[_sid])) delete c.skillNodes[_sid];
  }
  const _spLegacy = (c.sp == null || !isFinite(Number(c.sp)));
  if (_spLegacy) {
    const _oldTrain = (c.trainPts == null || !isFinite(Number(c.trainPts))) ? CAREER_TRAIN_START : clamp(Math.floor(Number(c.trainPts) || 0), 0, CAREER_TRAIN_MAX);
    if (c.pos === "P") {
      const _arPrev = Array.isArray(c.arsenal) ? c.arsenal : [];
      const _pnode = { two: "p_pitch_two", curve: "p_pitch_curve", fork: "p_pitch_fork" };
      for (const _pk in _pnode) if (_arPrev.indexOf(_pk) >= 0) c.skillNodes[_pnode[_pk]] = true;
    } else {
      if (c.preciseUnlocked) c.skillNodes.d_laser = true;
      if (c.kneelThrowUnlocked) c.skillNodes.d_kneel = true;
    }
    let _extra = 0;
    for (const _sid2 in c.skillNodes) if (c.skillNodes[_sid2] === true) _extra++;
    const _gamesPrev = Math.max(0, Math.floor(Number((c.total && c.total.games) || c.games) || 0));
    const _spInit = Math.max(CAREER_SP_START, _oldTrain + _extra + Math.min(3, Math.floor(_gamesPrev / 10)));
    c.sp = _spInit;
    c.spEarned = _spInit;
  } else {
    c.sp = Math.max(0, Math.floor(Number(c.sp) || 0));
    c.spEarned = Math.max(c.sp, Math.floor(Number(c.spEarned) || 0));
  }
  delete c.trainPts;   // 85차: 집중 훈련 기회(trainPts) 폐지 — SP 로 전환
  // ── 89차(v0.86): 신인 투수 '포심 단일 시작' 마이그레이션 — 옛 세이브가 이미 보유한 구종(슬라이더·체인지업·투심·커브·포크·스위퍼)은
  //   해당 스킬 노드로 승계한다(arsenal 무손실 · 중복 SP 청구 0 · 초기화하면 그 노드 비용만큼 환불) ──
  if (c.pos === "P" && Array.isArray(c.arsenal)) {
    for (const _pk of c.arsenal) {
      if (_pk === "four") continue;
      let _pnd = null;
      for (const _bd of CAREER_SKILL_TREES.P) { for (const _nd of _bd.nodes) { if (_nd.pitch === _pk) { _pnd = _nd; break; } } if (_pnd) break; }
      if (_pnd && c.skillNodes[_pnd.id] !== true) { c.skillNodes[_pnd.id] = true; if (!c.skillDelta[_pnd.id]) c.skillDelta[_pnd.id] = {}; }
    }
  }
  for (const _sid3 in c.skillDelta) if (!c.skillNodes[_sid3]) delete c.skillDelta[_sid3];
  // ── 87차(v0.84): 스킬 트리 수치 상향 마이그레이션 — 기존 세이브의 skillDelta(구 수치)를 새 수치로 1회 재동기화 ──
  //   · 노드별 증분(새 수치 − 이미 적용된 델타)만큼 c.stats 를 가산(30~99 clamp)하고 skillDelta 를 새 누적 델타로 갱신
  //   · skillScaleVer = 2 로 멱등 보장(두 번째 로드부터는 중복 가산 0) · [이 트리 초기화]/[전체 초기화] 시 누적 델타를 그대로 원복
  if (c.skillScaleVer !== 2) {
    for (const _mvId in c.skillNodes) {
      const _mvNd = CAREER_SKILL_NODE[_mvId];
      if (!_mvNd || !_mvNd.stats) continue;
      const _mvOld = (c.skillDelta[_mvId] && typeof c.skillDelta[_mvId] === "object") ? c.skillDelta[_mvId] : {};
      const _mvNew = {};
      for (const _mvK in _mvNd.stats) {
        if (!c.stats || c.stats[_mvK] == null) continue;
        const _mvPrev = Math.max(0, Math.floor(Number(_mvOld[_mvK]) || 0));
        const _mvWant = Math.max(0, Math.floor(Number(_mvNd.stats[_mvK]) || 0));
        const _mvInc = Math.max(0, _mvWant - _mvPrev);
        let _mvGot = 0;
        if (_mvInc > 0) {
          const _mvB = clamp(Math.floor(Number(c.stats[_mvK]) || 0), CAREER_STAT_MIN, CAREER_STAT_MAX);
          const _mvA = clamp(_mvB + _mvInc, CAREER_STAT_MIN, CAREER_STAT_MAX);
          c.stats[_mvK] = _mvA;
          _mvGot = _mvA - _mvB;
        }
        const _mvTot = _mvPrev + _mvGot;
        if (_mvTot > 0) _mvNew[_mvK] = _mvTot;
      }
      c.skillDelta[_mvId] = _mvNew;
    }
    c.skillScaleVer = 2;
  }
  const _skTabs = careerSkillTrees(c);
  if (!c.skillTab || !_skTabs.some(function (bd) { return bd.id === c.skillTab; })) c.skillTab = _skTabs[0].id;
  careerSkillSyncDerived(c);   // 파생 상태 정리(포심 시작 + 해금 노드, 특수기)
  c.v = 2;
  return c;
}
// ═════════════════════════════════════════════════════════════
// 42차(v0.40): 커리어 멀티 슬롯 저장 계층 (최대 5개)
//   · 메타: CAREER_META_KEY { version:1, activeId, updatedAt, slots:[{id, updatedAt, summary}] }
//   · 본문: CAREER_SLOT_PREFIX + {id} — 기존 career JSON 그대로 + slotId · updatedAt
//   · 레거시 단일 키(CAREER_KEY)는 meta 가 없을 때 slot_1 로 1회 복사(원본 키는 삭제하지 않고 보존)
// ═════════════════════════════════════════════════════════════
function careerSlotKey(id) { return CAREER_SLOT_PREFIX + String(id); }
function careerSlotValidId(id) {
  const n = Number(id);
  return (isFinite(n) && Math.floor(n) === n && n >= 1 && n <= CAREER_MAX_SLOTS) ? n : null;
}
function careerEmptyMeta() { return { version: 1, activeId: null, updatedAt: 0, slots: [] }; }
function careerMetaRead() {
  try {
    const raw = localStorage.getItem(CAREER_META_KEY);
    if (raw == null) return null;
    const m = JSON.parse(raw || "null");
    if (!m || typeof m !== "object") return careerEmptyMeta();
    const out = careerEmptyMeta();
    out.activeId = careerSlotValidId(m.activeId);
    out.updatedAt = Number(m.updatedAt) || 0;
    const seen = {};
    if (Array.isArray(m.slots)) m.slots.forEach(function (s) {
      const id = s ? careerSlotValidId(s.id) : null; if (!id || seen[id]) return; seen[id] = 1;
      out.slots.push({ id: id, updatedAt: Number(s.updatedAt) || 0, summary: (s.summary && typeof s.summary === "object") ? s.summary : null });
    });
    return out;
  } catch (e) { return careerEmptyMeta(); }
}
function careerMetaWrite(meta) { try { localStorage.setItem(CAREER_META_KEY, JSON.stringify(meta)); } catch (e) {} }
function careerSlotSummary(c) {
  if (!c || typeof c !== "object") return null;
  const L = CAREER_LEAGUES[c.league] || null;
  let ovr = 50; try { ovr = careerOvr(c); } catch (e) { ovr = 50; }
  return {
    name: String(c.name || ""), pos: String(c.pos || ""), posName: CAREER_POS_NAME[c.pos] || "",
    league: String(c.league || ""), leagueName: L ? L.name : "", leagueShort: L ? L.short : "",
    club: String(c.club || ""), clubName: careerClubName(c.club), clubShort: careerClubShort(c.club),
    year: Math.max(1, Math.floor(Number(c.year) || 1)), games: Math.max(0, Math.floor(Number(c.games) || 0)),
    seasonLen: L ? careerSeasonLen(c) : 0, ovr: ovr, grade: careerOvrGrade(ovr),
    stage: (typeof careerStageText === "function") ? careerStageText(c) : ""
  };
}
function careerSlotMetaUpsert(meta, id, c, at) {
  const entry = { id: id, updatedAt: at || Number(c && c.updatedAt) || Date.now(), summary: careerSlotSummary(c) };
  let found = false;
  for (let i = 0; i < meta.slots.length; i++) if (meta.slots[i].id === id) { meta.slots[i] = entry; found = true; break; }
  if (!found) meta.slots.push(entry);
  meta.slots.sort(function (a, b) { return a.id - b.id; });
  meta.version = 1; meta.activeId = id; meta.updatedAt = entry.updatedAt;
}
function careerSlotBodyRaw(id) {
  try {
    const b = JSON.parse(localStorage.getItem(careerSlotKey(id)) || "null");
    return (b && typeof b === "object" && CAREER_LEAGUES[b.league]) ? b : null;
  } catch (e) { return null; }
}
function careerSlotFilledCount() {
  let n = 0;
  for (let id = 1; id <= CAREER_MAX_SLOTS; id++) if (careerSlotBodyRaw(id)) n++;
  return n;
}
function careerFirstEmptySlot() {
  for (let id = 1; id <= CAREER_MAX_SLOTS; id++) if (!careerSlotBodyRaw(id)) return id;
  return null;
}
// 1~5번 슬롯 상태(빈 슬롯 포함 · 이름·포지션·리그·구단·연차/경기·OVR·등급·최근 저장 시각)
function careerListSlots() {
  const out = [];
  for (let id = 1; id <= CAREER_MAX_SLOTS; id++) {
    const b = careerSlotBodyRaw(id);
    const s = b ? careerSlotSummary(b) : null;
    out.push({
      id: id, empty: !b, active: !!(b && careerActiveSlot === id),
      updatedAt: b ? (Number(b.updatedAt) || 0) : 0,
      name: s ? s.name : "", pos: s ? s.pos : "", posName: s ? s.posName : "",
      league: s ? s.league : "", leagueName: s ? s.leagueName : "", leagueShort: s ? s.leagueShort : "",
      club: s ? s.club : "", clubName: s ? s.clubName : "", clubShort: s ? s.clubShort : "",
      year: s ? s.year : 0, games: s ? s.games : 0, seasonLen: s ? s.seasonLen : 0,
      ovr: s ? s.ovr : 0, grade: s ? s.grade : "", stage: s ? s.stage : ""
    });
  }
  return out;
}
function loadCareer() {
  try {
    const metaRaw = localStorage.getItem(CAREER_META_KEY);
    if (metaRaw == null) {
      // ── 레거시 단일 세이브 자동 마이그레이션: CAREER_KEY → slot_1 (원본 레거시 키는 삭제하지 않고 보존) ──
      let legacyC = null;
      try { legacyC = careerSanitize(JSON.parse(localStorage.getItem(CAREER_KEY) || "null")); } catch (e) { legacyC = null; }
      if (!legacyC) { careerActiveSlot = null; return null; }
      const now = Date.now();
      legacyC.slotId = 1; legacyC.updatedAt = now;
      try { localStorage.setItem(careerSlotKey(1), JSON.stringify(legacyC)); } catch (e) {}
      const meta = careerEmptyMeta();
      careerSlotMetaUpsert(meta, 1, legacyC, now);
      careerMetaWrite(meta);
      careerActiveSlot = 1;
      return legacyC;
    }
    const meta = careerMetaRead();
    let activeId = meta ? careerSlotValidId(meta.activeId) : null;
    let body = activeId ? careerSlotBodyRaw(activeId) : null;
    if (!body) {
      // 활성 슬롯이 없거나 본문이 사라졌으면 남은 슬롯 중 가장 최근에 저장한 슬롯을 활성화
      let bestId = null, bestT = -1;
      for (let id = 1; id <= CAREER_MAX_SLOTS; id++) {
        const b = careerSlotBodyRaw(id); if (!b) continue;
        const t = Number(b.updatedAt) || 0;
        if (t > bestT) { bestT = t; bestId = id; }
      }
      if (bestId == null) { careerActiveSlot = null; if (meta && meta.activeId != null) { meta.activeId = null; careerMetaWrite(meta); } return null; }
      activeId = bestId; body = careerSlotBodyRaw(bestId);
    }
    const wasOld = !!(body && (body.v !== 2 || !body.stats || !body.club || !body.year || !Array.isArray(body.history)));
    const c = careerSanitize(body);
    if (!c) { careerActiveSlot = null; return null; }
    c.slotId = activeId;
    careerActiveSlot = activeId;
    if (wasOld) { c.updatedAt = Number(c.updatedAt) || Date.now(); try { localStorage.setItem(careerSlotKey(activeId), JSON.stringify(c)); } catch (e) {} }
    if (meta) {
      const prev = meta.slots.find(function (s) { return s.id === activeId; });
      if (!prev || meta.activeId !== activeId) { careerSlotMetaUpsert(meta, activeId, c, Number(c.updatedAt) || Date.now()); careerMetaWrite(meta); }
    }
    return c;
  } catch (e) { return null; }
}
function saveCareer() {
  try {
    if (career) {
      const meta = careerMetaRead() || careerEmptyMeta();
      let id = careerSlotValidId(careerActiveSlot);
      if (!id) { id = careerFirstEmptySlot(); if (id == null) id = 1; careerActiveSlot = id; }
      const now = Date.now();
      career.slotId = id; career.updatedAt = now;
      localStorage.setItem(careerSlotKey(id), JSON.stringify(career));
      careerSlotMetaUpsert(meta, id, career, now);
      careerMetaWrite(meta);
    } else if (careerSlotValidId(careerActiveSlot)) {
      // career 가 null 이면 해당 슬롯만 제거 (다른 슬롯·레거시 키는 보존)
      const id = careerSlotValidId(careerActiveSlot);
      try { localStorage.removeItem(careerSlotKey(id)); } catch (e) {}
      const meta = careerMetaRead();
      if (meta) {
        meta.slots = meta.slots.filter(function (s) { return s.id !== id; });
        if (meta.activeId === id) meta.activeId = null;
        meta.updatedAt = Date.now();
        careerMetaWrite(meta);
      }
    }
  } catch (e) {}
}
// 슬롯 전환·생성·삭제 시 슬롯 종속 런타임 상태 전부 리셋 (슬롯 간 데이터 누수 0)
function careerResetRuntimeForSlot(c) {
  if (typeof hideCareerResult === "function") hideCareerResult();
  if (typeof closeRosterModal === "function") closeRosterModal();
  if (typeof closeSimSummaryModal === "function") closeSimSummaryModal();
  if (typeof commModalClose === "function") commModalClose();
  if (typeof msgModalClose === "function") msgModalClose();
  try { if (typeof liveSim !== "undefined" && liveSim) { if (liveSim.timer) clearTimeout(liveSim.timer); liveSim = null; const lm = document.getElementById("live-sim-modal"); if (lm) lm.classList.remove("show"); } } catch (e) {}
  try { if (typeof careerXpLog !== "undefined") careerXpLog = []; } catch (e) {}
  careerResult = (c && c.pending) ? c.pending : null;
  if (typeof S !== "undefined") { S.career = c || null; S.careerOn = false; }
  try { if (typeof RTTS_POS !== "undefined") RTTS_POS = c ? c.pos : "SS"; } catch (e) {}
  if (typeof careerApplyTeamsForMatch === "function") careerApplyTeamsForMatch();   // 타이틀 구장은 기본 LIONS/EAGLES 로 복귀
  if (typeof refreshTitleUI === "function") refreshTitleUI();
  if (typeof renderCareerStatus === "function") renderCareerStatus();
  if (typeof updateCareerHUD === "function") updateCareerHUD();
  if (typeof syncSettingsUI === "function") syncSettingsUI();
  try { if (typeof hubOpenFlag !== "undefined" && hubOpenFlag && c && typeof renderCareerHub === "function") renderCareerHub(); } catch (e) {}
  if (typeof renderCareerSlotsModal === "function") renderCareerSlotsModal();
}
// 활성 슬롯 전환 — 대상 슬롯을 localStorage 에서 완전히 새 JSON 객체(JSON.parse)로 읽어 교체
function careerSelectSlot(id) {
  const sid = careerSlotValidId(id);
  if (!sid) return { ok: false, reason: "bad-slot" };
  if (career && careerSlotValidId(careerActiveSlot)) saveCareer();   // 전환 전 현재 슬롯 저장
  const raw = careerSlotBodyRaw(sid);
  const loaded = careerSanitize(raw);
  if (!loaded) return { ok: false, empty: true, id: sid };
  loaded.slotId = sid;
  if (!loaded.updatedAt) loaded.updatedAt = Date.now();
  careerActiveSlot = sid;
  career = loaded;   // 새 객체 — 다른 슬롯과 참조 공유 0
  try { localStorage.setItem(careerSlotKey(sid), JSON.stringify(loaded)); } catch (e) {}
  const meta = careerMetaRead() || careerEmptyMeta();
  careerSlotMetaUpsert(meta, sid, loaded, Number(loaded.updatedAt) || Date.now());
  careerMetaWrite(meta);
  careerNewSlotTarget = null;
  careerResetRuntimeForSlot(loaded);
  return { ok: true, id: sid, empty: false };
}
// 지정 슬롯에 새 커리어를 생성해 저장·활성화 (기존 내용은 교체 — UI 는 빈 슬롯에서만 호출)
function careerCreateInSlot(id, name, pos, club, pRole, arch) {
  const sid = careerSlotValidId(id);
  if (!sid) return null;
  if (career && careerSlotValidId(careerActiveSlot)) saveCareer();
  const c = newCareer(name, pos, club, pRole, arch);
  c.slotId = sid; c.updatedAt = Date.now();
  careerActiveSlot = sid; career = c;
  saveCareer();
  careerNewSlotTarget = null;
  careerResetRuntimeForSlot(c);
  return c;
}
// 빈 슬롯을 선택해 새 커리어 생성 모달(setup)로 이동 — 생성 완료 시 그 슬롯에 저장·활성화 (찬 슬롯 덮어쓰기 금지)
function careerNewInSlot(id) {
  const sid = careerSlotValidId(id);
  if (!sid) return { ok: false, reason: "bad-slot" };
  if (careerSlotBodyRaw(sid)) return { ok: false, occupied: true, id: sid };
  if (typeof closeTitlePanel === "function") closeTitlePanel();
  try { if (typeof hubOpenFlag !== "undefined" && hubOpenFlag && typeof closeCareerHub === "function") closeCareerHub(); } catch (e) {}
  if (typeof closeCareerSlotsModal === "function") closeCareerSlotsModal();
  careerNewSlotTarget = sid;
  if (typeof openTitlePanel === "function") openTitlePanel("setup");
  return { ok: true, id: sid };
}
// '새 커리어' 버튼 — 빈 슬롯이 있으면 그 슬롯으로(기존 슬롯 유지), 5/5 꽉 차면 full 반환
function careerStartNewFlow() {
  const emptyId = careerFirstEmptySlot();
  if (emptyId != null) return careerNewInSlot(emptyId);
  return { ok: false, full: true };
}
// 슬롯 삭제 — 활성 슬롯이면 남은 슬롯 중 가장 최근 것을 자동 활성화(없으면 career = null)
function careerDeleteSlot(id) {
  const sid = careerSlotValidId(id);
  if (!sid) return { ok: false, reason: "bad-slot" };
  const had = !!careerSlotBodyRaw(sid);
  const wasActive = (careerActiveSlot === sid);
  try { localStorage.removeItem(careerSlotKey(sid)); } catch (e) {}
  const meta = careerMetaRead() || careerEmptyMeta();
  meta.slots = meta.slots.filter(function (s) { return s.id !== sid; });
  meta.updatedAt = Date.now();
  if (wasActive) meta.activeId = null;
  careerMetaWrite(meta);
  let nextId = null;
  if (wasActive) {
    career = null; if (typeof S !== "undefined") { S.career = null; S.careerOn = false; }
    careerResult = null; careerActiveSlot = null;
    let bestT = -1;
    for (let i = 1; i <= CAREER_MAX_SLOTS; i++) {
      if (i === sid) continue;
      const b = careerSlotBodyRaw(i); if (!b) continue;
      const t = Number(b.updatedAt) || 0;
      if (t > bestT) { bestT = t; nextId = i; }
    }
    if (nextId != null) careerSelectSlot(nextId);
    else {
      try { if (typeof hubOpenFlag !== "undefined" && hubOpenFlag && typeof closeCareerHub === "function") closeCareerHub(); } catch (e) {}
      careerResetRuntimeForSlot(null);
    }
  } else {
    if (typeof refreshTitleUI === "function") refreshTitleUI();
    if (typeof renderCareerStatus === "function") renderCareerStatus();
    if (typeof syncSettingsUI === "function") syncSettingsUI();
    if (typeof renderCareerSlotsModal === "function") renderCareerSlotsModal();
  }
  return { ok: true, id: sid, had: had, activeDeleted: wasActive, nextActive: nextId };
}

// ── 5차: 선수 스텟 · OVR · 플레이 배율 ───────────────────────
function careerStatKeys(pos) { return pos === "P" ? CAREER_STAT_KEYS.P : CAREER_STAT_KEYS.DEF; }
function defaultCareerStats(pos, arch) {
  const src = CAREER_START_STATS[pos] || CAREER_START_STATS.SS;
  const keys = careerStatKeys(pos); const out = {};
  keys.forEach((k) => { out[k] = clamp(Math.floor(Number(src[k]) || 50), CAREER_STAT_MIN, CAREER_STAT_MAX); });
  // 83차: 아키타입 델타 적용(합계 0 균형) · arch 없으면 기존 포지션 기본값 그대로
  const a = (typeof arch === "string" && CAREER_ARCHETYPES[arch] && CAREER_ARCHETYPES[arch].group === careerArchGroup(pos)) ? CAREER_ARCHETYPES[arch] : null;
  if (a) keys.forEach((k) => { const d = Number(a.deltas[k] || 0); if (d) out[k] = clamp(out[k] + d, CAREER_STAT_MIN, CAREER_STAT_MAX); });
  return out;
}
function normalizeCareerStats(pos, stats) {
  const src = (stats && typeof stats === "object") ? stats : null;
  const base = CAREER_START_STATS[pos] || CAREER_START_STATS.SS;
  const keys = careerStatKeys(pos); const out = {};
  keys.forEach((k) => { const v = (src && src[k] != null) ? Number(src[k]) : Number(base[k]); out[k] = clamp(Math.round(isFinite(v) ? v : 50), CAREER_STAT_MIN, CAREER_STAT_MAX); });
  return out;
}
function careerOvrFor(pos, stats) {
  const w = pos === "P" ? CAREER_STAT_WEIGHTS.P : CAREER_STAT_WEIGHTS.DEF; let sum = 0, ws = 0;
  for (const k in w) { const v = Number(stats && stats[k]); sum += clamp(isFinite(v) ? v : CAREER_STAT_BASE, CAREER_STAT_MIN, CAREER_STAT_MAX) * w[k]; ws += w[k]; }
  return clamp(Math.round(sum / (ws || 1)), CAREER_STAT_MIN, CAREER_STAT_MAX);
}
function careerOvr(c) { return careerOvrFor(c ? c.pos : "SS", c && c.stats); }
function careerOvrGrade(ovr) { return ovr >= 90 ? "S" : ovr >= 80 ? "A" : ovr >= 72 ? "B" : ovr >= 64 ? "C" : ovr >= 56 ? "D" : ovr >= 48 ? "E" : "F"; }
function careerGradeClass(g) { return "g-" + String(g || "F").toLowerCase(); }
// 스텟 → 플레이 배율: 기준 60 = ×1.00 · 1점당 ±0.005 (45→×0.925 · 80→×1.10 · 99→×1.195, 0.85~1.195 범위)
// ★ 커리어 경기(S.careerOn === true)에서만 적용 · '바로 한 판'은 항상 정확히 ×1.000 (기존 밸런스 무변경)
function careerStatVal(k) {
  if (!(S.careerOn && S.career && S.career.stats)) return CAREER_STAT_BASE;
  const v = Number(S.career.stats[k]);
  return isFinite(v) ? clamp(v, CAREER_STAT_MIN, CAREER_STAT_MAX) : CAREER_STAT_BASE;
}
function careerStatMul(k) {
  if (!(S.careerOn && S.career && S.career.stats)) return 1;
  const v = Number(S.career.stats[k]);
  if (!isFinite(v)) return 1;
  return clamp(1 + (clamp(v, CAREER_STAT_MIN, CAREER_STAT_MAX) - CAREER_STAT_BASE) * 0.005, 0.85, 1.195);
}
// 커리어 타석(시뮬레이션) — 내 타석에 컨택·파워·선구안 반영
function careerIsUserBatter(bat) {
  if (!bat || !(S.careerOn && S.career) || S.mode !== "rtts" || S.rttsPos === "P") return false;
  if (battingTeam() !== "home") return false;
  if (S.rttsPos === "C") return bat === TEAMS.home.lineup[8];
  const i = RTTS_FIELD_IDX[S.rttsPos];
  if (!(i >= 0 && i < FIELDER_POS_NAMES.length)) return false;
  return bat === lineupEntry(TEAMS.home, FIELDER_POS_NAMES[i]);
}
function careerBatSimRoll(r) {
  if (!(S.careerOn && S.career && S.career.stats)) return r;
  const con = careerStatVal("con"), eye = careerStatVal("eye"), pow = careerStatVal("pow");
  const hitF = clamp(1 - ((con - 60) * 0.0030 + (eye - 60) * 0.0018), 0.62, 1.40);   // 컨택·선구안↑ → r↓ → 안타·볼넷↑
  let r2 = r * hitF;
  if (r2 > 0.085 && r2 < 0.82) {   // 파워↑ → 장타(2루타·3루타·홈런) 경계 확장
    const pm = clamp(1 - (pow - 60) * 0.0022, 0.84, 1.12);
    r2 = 0.085 + (r2 - 0.085) * pm;
  }
  return clamp(r2, 0.0005, 0.9995);
}

// ── 5차: 시즌(1년) S~F 평가 · 스텟 성장 ───────────────────────
function careerSeasonLen(c) { return c.league === "mlb" ? CAREER_MLB_SEASON : CAREER_LEAGUES[c.league].games; }
function careerGradeOfScore(score) { return score >= 92 ? "S" : score >= 82 ? "A" : score >= 72 ? "B" : score >= 62 ? "C" : score >= 52 ? "D" : score >= 42 ? "E" : "F"; }
// 0~100점: 야수 = 수비율30 + 처리25 + 실책억제15 + 빅플레이20 + 호수비10 (수비 35%) + 타격(타율·장타율·홈런) 65% / 투수 = 방어율35 + 탈삼진25 + 승리15 + 피안타15 + 이닝10
function careerScoreSeason(league, pos, s) {
  const isP = pos === "P"; let score = 0; const detail = [];
  if (isP) {
    const out = Math.max(0, (s && s.outs) || 0), games = Math.max(1, (s && s.games) || 1);
    const era = out > 0 ? (s.runs || 0) * 27 / out : 9.99;
    const eraPts = out > 0 ? clamp((6.0 - era) / 4.5, 0, 1) * 35 : 0;
    const kTarget = league === "hs" ? 5 : league === "kbo" ? 140 : 12;   // 18차: KBO 144경기 시즌 기준 (탈삼진 140)
    const wTarget = league === "mlb" ? 3 : league === "kbo" ? 12 : 2;      // 18차: KBO 144경기 시즌 기준 (승리 12)
    const kPts = clamp(((s && s.k) || 0) / kTarget, 0, 1) * 25;
    const wPts = clamp(((s && s.wins) || 0) / wTarget, 0, 1) * 15;
    const hpg = ((s && s.hits) || 0) / Math.max(1, out / 9);
    const hitPts = clamp(1 - (hpg - 1.5) / 2.5, 0, 1) * 15;
    const outsPts = clamp(out / (games * 9), 0, 1) * 10;
    score = eraPts + kPts + wPts + hitPts + outsPts;
    detail.push("방어율 " + (out > 0 ? era.toFixed(2) : "—"), "탈삼진 " + ((s && s.k) || 0), "승 " + ((s && s.wins) || 0), "피안타 " + ((s && s.hits) || 0));
  } else {
    const poA = ((s && s.po) || 0) + ((s && s.a) || 0), err = (s && s.errors) || 0;
    const fp = (poA + err) > 0 ? poA / (poA + err) : 0.75;
    const fpPts = clamp((fp - 0.78) / 0.22, 0, 1) * 30;
    const poTarget = league === "hs" ? 6 : league === "kbo" ? 350 : 15;   // 18차: KBO 144경기 — 처리 350
    const poPts = clamp(poA / poTarget, 0, 1) * 25;
    // 18차: KBO 144경기 — 실책 0→15점 · 24개 이상 0점 (기존 0/1/2개 15/9/4점을 144경기 스케일로 연속화)
    const errPts = league === "kbo" ? clamp((24 - err) / 24, 0, 1) * 15 : (err === 0 ? 15 : err === 1 ? 9 : err === 2 ? 4 : 0);
    const big = ((s && s.dp) || 0) + ((s && s.ofAssist) || 0) + ((s && s.stealsCaught) || 0);
    const bigTarget = league === "hs" ? 1 : league === "kbo" ? 40 : 3;   // 18차: KBO 144경기 — 병살·보살·도루저지 40
    const bigPts = clamp(big / bigTarget, 0, 1) * 20;
    const greatPts = clamp(((s && s.great) || 0) * 4, 0, 10);
    const defScore = fpPts + poPts + errPts + bigPts + greatPts;
    score = defScore;
    detail.push("수비율 " + ((poA + err) > 0 ? fpctText(fp) : "—"), "처리 " + poA, "실책 " + err, "빅플레이 " + big, "호수비 " + ((s && s.great) || 0));
    // 7차→8차: 타격 기록(타율·장타율·홈런) 반영 비중을 수비 35% + 타격 65%로 조정(사용자 지시) — 타석 기록이 없는 옛 세이브·투수는 기존 수비 100% 그대로
    const ab = Math.max(0, (s && s.ab) || 0);
    if (ab > 0) {
      const hh = Math.max(0, (s && s.h) || 0), d2 = Math.max(0, (s && s.b2) || 0), d3 = Math.max(0, (s && s.b3) || 0), hrr = Math.max(0, (s && s.hr) || 0);
      const avg = hh / ab; const slg = ((hh - d2 - d3 - hrr) + 2 * d2 + 3 * d3 + 4 * hrr) / ab;
      const avgPts = clamp((avg - 0.180) / 0.150, 0, 1) * 40;
      const slgPts = clamp((slg - 0.250) / 0.300, 0, 1) * 35;
      const hrTarget = league === "hs" ? 1 : league === "kbo" ? 20 : 2;   // 18차: KBO 144경기 — 홈런 20
      const hrPts = clamp(hrr / hrTarget, 0, 1) * 25;
      const batScore = avgPts + slgPts + hrPts;
      score = defScore * 0.35 + batScore * 0.65;
      detail.push("타율 " + avg.toFixed(3).replace(/^0/, "") + " · 장타율 " + slg.toFixed(3).replace(/^0/, "") + " · " + hh + "안타 " + hrr + "홈런");
    }
  }
  score = clamp(Math.round(score), 0, 100);
  return { score: score, grade: careerGradeOfScore(score), detail: detail.join(" · ") };
}
// S: 전체 +5 (핵심 2스텟 +6) · A +4 · B +3 · C +2 · D +1 · E ±0 · F: 핵심 2스텟 -1 (최하 30)
function careerApplySeasonGrowth(c, grade, trainingKey) {
  const keys = careerStatKeys(c.pos), core = CAREER_CORE_STATS[c.pos] || [];
  const base = CAREER_GRADE_GROWTH[grade] || 0;
  const tKey = trainingKey || c.training || "none";
  const tBonus = (typeof careerTrainingBonus === "function") ? careerTrainingBonus(c.pos, tKey) : {};   // 6차: 집중 훈련 보너스 (특화 +2~+3), 미선택이면 0
  const growth = {};
  keys.forEach((k) => {
    const before = c.stats[k];
    let delta = base;
    if (grade === "S" && core.indexOf(k) >= 0) delta += 1;
    if (grade === "F") delta = core.indexOf(k) >= 0 ? -1 : 0;
    const gradeAfter = clamp(before + delta, CAREER_STAT_MIN, CAREER_STAT_MAX);
    const bonus = Math.max(0, tBonus[k] || 0);
    const after = clamp(gradeAfter + bonus, CAREER_STAT_MIN, CAREER_STAT_MAX);
    c.stats[k] = after;
    growth[k] = { before: before, after: after, delta: after - before, bonus: after - gradeAfter };
  });
  return growth;
}
// 68차: 30세+ 에이징 구간 결산용 — 등급 자동 성장·집중 훈련 보너스 없이 현재 스텟 그대로(델타 0)의 growth 골격을 만든다
function careerGrowthFlat(c) {
  const growth = {};
  careerStatKeys(c.pos).forEach(function (k) {
    const v = clamp(Math.floor(Number(c.stats[k]) || CAREER_STAT_BASE), CAREER_STAT_MIN, CAREER_STAT_MAX);
    c.stats[k] = v;
    growth[k] = { before: v, after: v, delta: 0, bonus: 0 };
  });
  return growth;
}
// ── 68차: 커리어 성장·노화 곡선 — 고교 졸업 후 KBO 2년차 '피지컬 완성'(벌크업 · 딱 1회) + 30세+ 에이징 커브 ──
//   · 벌크업: KBO에서 두 번째 시즌을 마치는 결산에서 1회(c.bulkedUp = true 로 중복 0) — 야수는 파워·어깨·주력 중심, 투수는 구속·체력 중심 전체 상향
//   · 에이징: 30세부터 매 시즌 결산마다 — 30~32세 전체 −1 · 33~35세 피지컬 −2/나머지 −1 · 36세+ 피지컬 −3/나머지 −2 (하한 CAREER_STAT_MIN 30 클램프)
//     └ 30세+ 결산에서는 등급 자동 성장·집중 훈련 보너스를 멈추고 이 하락 델타만 적용한다(상향: 68차 확정) — 늙으면 실제로 내려가도록
const CAREER_BULK_BONUS = { P: { vel: 5, sta: 5, brk: 3, ctl: 2 }, DEF: { pow: 5, arm: 4, spd: 3, con: 3, fld: 3, eye: 2 } };
const CAREER_AGE_PHYSICAL = { P: ["vel", "sta"], DEF: ["pow", "spd", "arm"] };   // 나이에 가장 먼저 빠지는 피지컬 스텟
function careerAgingRule(age) {
  age = Math.floor(Number(age) || 0);
  if (age >= 36) return { tier: "36+", phys: 3, other: 2 };
  if (age >= 33) return { tier: "33-35", phys: 2, other: 1 };
  if (age >= 30) return { tier: "30-32", phys: 1, other: 1 };
  return null;
}
// 시즌 결산 성장(careerApplySeasonGrowth) 직후 1회 호출 — 델타를 out.growth 에 합산하고 out.bulkUp / out.aging 에 기록한다
function careerAgeCurveApply(c, growth, seasonYear) {
  if (!c || !c.stats) return null;
  const grp = c.pos === "P" ? "P" : "DEF";
  const keys = careerStatKeys(c.pos);
  const age = (typeof careerAge === "function") ? careerAge(c) : (18 + (c.year || 1));
  const year = Math.max(1, Math.floor(Number(seasonYear != null ? seasonYear : (c.year || 1)) || 1));
  const commit = function (k, delta) {
    if (!delta) return 0;
    const before = clamp(Number(c.stats[k]) || CAREER_STAT_BASE, CAREER_STAT_MIN, CAREER_STAT_MAX);
    const after = clamp(before + delta, CAREER_STAT_MIN, CAREER_STAT_MAX);
    c.stats[k] = after;
    const g = growth && growth[k];
    if (g) { g.after = after; g.delta = after - g.before; }
    return after - before;
  };
  const res = { age: age, year: year, bulkUp: null, aging: null };
  // ① KBO 2년차 벌크업 — KBO 두 번째 시즌을 마치는 결산에서 딱 1회
  if (c.league === "kbo" && c.bulkedUp !== true && (careerKboSeasons(c) + 1) === 2) {
    const bonus = CAREER_BULK_BONUS[grp] || {};
    const delta = {}; const after = {};
    keys.forEach(function (k) { const d = commit(k, Math.max(0, Number(bonus[k]) || 0)); if (d) delta[k] = d; after[k] = c.stats[k]; });
    c.bulkedUp = true;
    res.bulkUp = { kboNo: 2, age: age, delta: delta, after: after };
  }
  // ② 에이징 커브 — 30세+ 매 시즌 결산 1회 (같은 연차 중복 결산 방지: ageCurveYear)
  const rule = careerAgingRule(age);
  if (rule && c.ageCurveYear !== year) {
    const phys = CAREER_AGE_PHYSICAL[grp] || [];
    const delta = {}; const after = {}; let dropped = 0;
    keys.forEach(function (k) { const d = commit(k, -(phys.indexOf(k) >= 0 ? rule.phys : rule.other)); delta[k] = d; after[k] = c.stats[k]; if (d) dropped++; });
    c.ageCurveYear = year;
    res.aging = { age: age, tier: rule.tier, phys: rule.phys, other: rule.other, delta: delta, after: after, dropped: dropped };
  }
  return res;
}
function careerRingBonus(c) { return Math.min(2, (c && Array.isArray(c.rings)) ? c.rings.length : 0); }   // 18차: 한국시리즈 우승 반지 가산점 (1개당 OVR +1 · 최대 +2)
function careerOvrReqRow(league, ovr, bonus) {
  const need = CAREER_OVR_REQ[league]; if (need == null) return null;
  const b = Math.max(0, Math.floor(Number(bonus) || 0));
  return { label: "실력(OVR)" + (b > 0 ? " +🏆반지" : ""), cur: String(ovr) + (b > 0 ? ("+" + b) : ""), target: "≥ " + need, ok: (ovr + b) >= need, pct: clamp((ovr + b) / need, 0, 1), ovr: true };
}
// 15차: KBO 완료 시즌 수 · 현재 연차(진행 중이거나 방금 끝난 시즌 포함)
function careerKboSeasons(c) { return c ? Math.max(0, Math.floor(Number(c.kboSeasons) || 0)) : 0; }
function careerKboSeasonNo(c) {
  if (!c) return 0;
  const done = careerKboSeasons(c);
  const pendKbo = !!(c.pending && c.pending.seasonEnd && c.pending.from === "kbo");
  return done + (pendKbo ? 0 : 1);
}

// ── 5차: 클럽 오퍼 · 잔류/이적/입단 선택 ───────────────────────
function careerMakeOffers(league, excludeId, n) {
  if (league === "hs") return [];   // 9차: 고등학교는 이적 없음 — 타 학교 오퍼 0개
  const pool = (CAREER_CLUBS[league] || []).filter((x) => x.id !== excludeId);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  const k = Math.max(0, Math.min(n == null ? 3 : n, pool.length));
  return pool.slice(0, k).map((x) => ({ id: x.id, league: x.league, name: x.name, short: x.short, region: x.region, tag: x.tag, color: x.color }));
}
function careerStayOption(c) {
  const cb = careerClub(c.club);
  return { id: c.club, league: c.league, name: careerClubName(c.club), short: careerClubShort(c.club), region: cb ? cb.region : "", tag: "현 소속 잔류", color: careerClubColor(c.club), stay: true };
}
function careerClubTitleText(o) {
  if (!o) return "";
  if (o.verdict === "advance") return "고교 " + (Math.min(CAREER_HS_YEARS, (o.year || 1) + 1)) + "학년 진급 — 현 소속 고교에서 계속 뛰기";
  if (o.verdict === "undrafted") return "드래프트 미지명 — 현 소속 고교에서 재도전";
  if (o.verdict === "promoted") return o.from === "hs" ? "KBO 드래프트 지명 — 입단할 구단을 선택하세요" : "MLB 영입 오퍼 — 입단할 구단을 선택하세요";
  return "1년 계약 만료 — 재계약(잔류) 또는 이적 계약서를 선택하세요";
}
function careerClubOptionsHtml(o) {
  if (!o || !Array.isArray(o.offers)) return "";
  const opts = [];
  const isBig = o.verdict === "promoted";
  const hsGo = (o.verdict === "advance" || o.verdict === "undrafted");   // 9차: 고교 진급·재도전(같은 학교)만 — 타 학교 이적 카드 없음
  const card = (x, kind) => {
    if (hsGo) {
      const nextG = Math.min(CAREER_HS_YEARS, (o.year || 1) + 1);
      const retry = o.verdict === "undrafted";
      const tagTxt = retry ? "재도전" : "진급";
      const mainTxt = retry ? "드래프트 재도전 시즌" : ("고교 " + nextG + "학년");
      const signTxt = retry ? "🔁 드래프트 재도전 시작" : ("🎓 " + nextG + "학년 진급 ▶");
      return `<button class="club-opt contract" data-club="${commEsc(x.id)}" data-kind="advance" type="button">` +
        `<span class="co-top"><i class="co-dot" style="background:${x.color || careerClubColor(x.id)}"></i><b class="co-name">${commEsc(x.name)}</b><span class="co-tag stay">${tagTxt}</span></span>` +
        `<span class="co-terms"><span>현 소속 고교 유지</span><span>다음 <b>${mainTxt}</b></span><span>고교는 이적 없음</span></span>` +
        `<span class="co-eval">“${commEsc(retry ? "졸업 후 재도전 — 다음 시즌 결산 때 다시 KBO 신인 드래프트" : "1·2학년은 진급만 · 3학년 졸업 결산 때 KBO 드래프트")}”</span>` +
        `<span class="co-sign">${signTxt}</span></button>`;
    }
    if (typeof careerDecorateOffer === "function") careerDecorateOffer(o, x, kind);   // 6차: 계약 기간 · 연봉 · 팀 순위 · 구단 평가
    const label = kind === "stay" ? "재계약 서명" : (kind === "promote" ? "영입 계약서 서명" : "계약서 서명 (이적)");
    const tagTxt = kind === "stay" ? "재계약" : (kind === "promote" ? (o.from === "hs" ? "드래프트 지명" : "영입") : "이적");
    const tagCls = kind === "stay" ? " stay" : (kind === "promote" ? " big" : "");
    const sal = (x.salary > 0) ? (careerSalaryText(x.salary) + "원") : "—";
    const rank = x.rank ? (x.rank + "위") : "—";
    return `<button class="club-opt contract" data-club="${commEsc(x.id)}" data-kind="${kind}" type="button">` +
      `<span class="co-top"><i class="co-dot" style="background:${x.color || careerClubColor(x.id)}"></i><b class="co-name">${commEsc(x.name)}</b><span class="co-tag${tagCls}">${tagTxt}</span></span>` +
      `<span class="co-terms"><span>기간 <b>${Math.max(1, Math.floor(Number(x.years) || 1))}년</b></span><span>연봉 <b>${sal}</b></span><span>팀 순위 <b>${rank}</b></span></span>` +
      `<span class="co-eval">“${commEsc(x.evalLine || x.tag || "전통의 명문 구단")}”</span>` +
      `<span class="co-sign">✍️ ${label}</span></button>`;
  };
  o.offers.forEach((x) => opts.push(card(x, isBig ? "promote" : "transfer")));
  if (o.stayOption) opts.push(card(o.stayOption, hsGo ? "advance" : "stay"));
  return opts.join("");
}
function careerChooseClub(clubId) {
  const c = career || S.career; if (!c || !c.pending) return null;
  const out = c.pending;
  if (!out.seasonEnd) return null;   // 9차: 클럽 선택은 1년(시즌 결산) 때만
  let opt = null;
  if (out.stayOption && out.stayOption.id === clubId) opt = out.stayOption;
  if (!opt && Array.isArray(out.offers)) for (let i = 0; i < out.offers.length; i++) if (out.offers[i].id === clubId) opt = out.offers[i];
  if (!opt) return null;
  const fromId = c.club, fromLeague = c.league, fromName = careerClubName(fromId);
  const hsGo = fromLeague === "hs" && (out.verdict === "advance" || out.verdict === "undrafted");   // 9차: 고교 진급·재도전은 같은 학교만
  const promoted = out.verdict === "promoted" && opt.league !== fromLeague;
  // 9차: 고교 3년제 가드 — 고교에서는 같은 학교 진급/재도전 또는(3학년 졸업·조건 충족 시) KBO 드래프트 입단만 허용
  if (fromLeague === "hs") {
    if (hsGo) { if (!opt.stay || opt.id !== fromId || opt.league !== "hs") return null; }
    else if (promoted) { if (opt.league !== "kbo") return null; }
    else return null;
  }
  if (promoted) {
    c.league = opt.league;
    c.promos = (c.promos || 0) + 1;
    careerSpEarn(c, CAREER_SP_PROMOTE_GAIN, "promote");   // 89차(v0.86): 승급(KBO 드래프트·MLB 영입) +4 SP
    const badge = c.league === "kbo" ? "KBO 드래프트 지명" : "MLB 영입 오퍼";
    if (c.badges.indexOf(badge) < 0) c.badges.push(badge);
  } else if (!hsGo && opt.league && opt.league !== c.league) c.league = opt.league;
  if (!hsGo) c.club = opt.id;   // 진급·재도전은 소속 고교 그대로
  // 6차: 계약서 — 연봉 · 계약 기간 · 순위표 새 시즌 준비
  const kind = promoted ? "promote" : (hsGo ? "advance" : (opt.id !== fromId ? "transfer" : "stay"));
  if (typeof careerDecorateOffer === "function" && !hsGo) careerDecorateOffer(out, opt, kind);
  const optSalary = hsGo ? 0 : Math.max(0, Math.round(Number(opt.salary) || 0));
  const optYears = Math.max(1, Math.min(6, Math.floor(Number(opt.years) || 1)));
  if (!hsGo) {
    c.salary = optSalary;
    c.contract = { years: optYears, startYear: c.year || 1, salary: optSalary, club: opt.id };
  }
  c.standings = null;   // 새 소속·새 시즌 순위표/일정 재생성
  const nextG = Math.min(CAREER_HS_YEARS, (out.year || 1) + 1);
  const chosen = { id: opt.id, league: opt.league, name: opt.name, color: opt.color || careerClubColor(opt.id), fromId: fromId, fromName: fromName, fromLeague: fromLeague,
    moved: !hsGo && opt.id !== fromId, promoted: promoted, kind: kind, years: optYears, salary: optSalary, retry: out.verdict === "undrafted",
    promoteSp: promoted ? CAREER_SP_PROMOTE_GAIN : 0,
    text: promoted ? ("입단 완료: " + fromName + " → " + opt.name + " (" + CAREER_LEAGUES[opt.league].name + ")")
      : hsGo ? (out.verdict === "undrafted" ? ("드래프트 재도전: " + opt.name) : ("고교 " + nextG + "학년 진급: " + opt.name))
      : (opt.id !== fromId ? ("이적 완료: " + fromName + " → " + opt.name) : ("잔류: " + opt.name)) };
  out.chosen = chosen;
  if (Array.isArray(c.history) && c.history.length) { const h = c.history[c.history.length - 1]; h.next = opt.id; h.nextName = opt.name; }
  c.pending = null;
  if (S.career) S.career = c;
  // 6차: 계약서 서명 속보를 커뮤니티에 추가 (고교 진급·재도전은 계약서가 아님)
  if (typeof careerCommAdd === "function") {
    if (hsGo) {
      careerCommAdd(c, { src: "뉴스", tag: out.verdict === "undrafted" ? "드래프트" : "진급",
        title: out.verdict === "undrafted" ? (c.name + ", KBO 드래프트 미지명… " + opt.name + "에서 재도전") : (c.name + ", " + opt.name + " 고교 " + nextG + "학년 진급"),
        body: out.verdict === "undrafted" ? "졸업 후에도 야구를 이어간다. 다음 시즌 결산에서 다시 KBO 신인 드래프트에 도전한다." : "고교 " + nextG + "학년 시즌을 시작한다. 고교는 이적 없이 졸업까지 한 학교에서 뛴다.",
        comments: out.verdict === "undrafted" ? ["꼭 다시 도전하자", "내년에 지명 가자"] : ["고교 " + nextG + "학년 기대된다", "졸업 드래프트 가자"] });
    } else {
      careerCommAdd(c, { src: "뉴스", tag: "속보", title: "속보: " + c.name + " " + opt.name + " 계약서 서명!",
        body: (promoted ? (fromName + " → " + opt.name + " " + (opt.league === "kbo" ? "KBO" : "MLB") + " 입단. ") : (opt.id !== fromId ? (fromName + "에서 " + opt.name + "으로 이적. ") : (opt.name + " 잔류. "))) +
          "계약 기간 " + optYears + "년 · 연봉 " + (optSalary > 0 ? careerSalaryText(optSalary) + "원" : "—") + ". " + (opt.evalLine || opt.tag || ""),
        comments: ["계약서 사인 떴다!!", kind === "stay" ? "잔류가 답이었지" : "새 팀에서 잘하자"] });
    }
  }
  saveCareer();
  return chosen;
}
function careerClubPickFromResult(id) {
  const out = careerResult; if (!out || !out.seasonEnd || out.chosen) return null;
  const chosen = careerChooseClub(id); if (!chosen) return null;
  out.chosen = chosen;
  if (typeof playSound === "function") playSound("nice");
  showCareerResult();
  return chosen;
}
function careerClubPickFromStatus(id) {
  const c = career; if (!c || !c.pending) return null;
  const chosen = careerChooseClub(id); if (!chosen) return null;
  if (careerResult && careerResult.seasonEnd) careerResult.chosen = chosen;
  if (typeof playSound === "function") playSound("nice");
  renderCareerStatus(); refreshTitleUI(); updateCareerHUD();
  return chosen;
}
function leagueCfg() { return (S.careerOn && S.career && CAREER_LEAGUES[S.career.league]) ? CAREER_LEAGUES[S.career.league] : null; }
function leaguePitchMul() { const L = leagueCfg(); return L && L.pitch != null ? L.pitch : 1; }
function leagueVeloCapMul() { const L = leagueCfg(); return L && L.velMax != null ? L.velMax : null; }   // 67차: 유저 투수 최종 구속 상한 배율(hs 1.007 · kbo 1.060 · mlb 1.093) — 비커리어·AI 투수 무영향
function leagueBrkMul() { const L = leagueCfg(); return L && L.brk != null ? L.brk : 1; }        // 15차: 변화구/제구 배율
function leagueMovMul() { const L = leagueCfg(); return L && L.mov != null ? L.mov : (L && L.brk != null ? L.brk : 1); }   // 40차: 리그 변화구 무브먼트 스텟(ax/ay) — 고교 mov 0.50 · KBO 1.00 · MLB 1.14 · 바로 한 판 1.00
function leagueContactMul() { const L = leagueCfg(); return L && L.contact != null ? L.contact : 1; }   // 15차: 상대 타자 컨택
function leaguePowerMul() { const L = leagueCfg(); return L && L.power != null ? L.power : 1; }
function leagueFieldMul() { const L = leagueCfg(); return L && L.field != null ? L.field : 1; }        // 15차: 수비 스피드
function leagueRunMul() { const L = leagueCfg(); return L && L.run != null ? L.run : 1; }

// ── 커리어 기록 계산 ─────────────────────────────────────────
function careerPoA(s) { return ((s && s.po) || 0) + ((s && s.a) || 0); }
function careerFpct(s) { const d = careerPoA(s) + ((s && s.errors) || 0); return d > 0 ? careerPoA(s) / d : 0; }
function fpctText(v) { return v >= 0.9995 ? "1.000" : v.toFixed(3).replace(/^0/, ""); }
function careerEra(s) { const o = (s && s.outs) || 0; return o > 0 ? ((s.runs || 0) * 27) / o : 0; }
function careerIp(s) { const o = Math.max(0, (s && s.outs) || 0); return Math.floor(o / 3) + "." + (o % 3); }
function careerBigPlays(s) { return ((s && s.dp) || 0) + ((s && s.ofAssist) || 0) + ((s && s.stealsCaught) || 0); }
function reqRowHtml(r) {
  const pct = Math.round(clamp(r.pct == null ? (r.ok ? 1 : 0) : r.pct, 0, 1) * 100);
  return `<div class="req-row${r.ok ? "" : " no"}"><span class="rq-label">${r.label}</span><span class="rq-val">${r.cur}<small>${r.target}</small></span><span class="rq-ok">${r.ok ? "✓" : "✗"}</span><span class="rq-bar"><i style="width:${pct}%"></i></span></div>`;
}
// 리그별 승급(지명/포스팅) 조건 — 시즌 누적 기준
function careerReqs(league, pos, s, ovr, extra) {
  const isP = pos === "P"; const rows = []; const g = (v) => Math.max(0, v || 0);
  if (league === "hs") {
    if (isP) {
      const era = careerEra(s), hasOut = g(s.outs) > 0;
      rows.push({ label: "방어율(실점)", cur: hasOut ? era.toFixed(2) : "—", target: "≤ 4.50", ok: hasOut && era <= 4.50, pct: hasOut ? clamp(4.50 / Math.max(0.01, era), 0, 1) : 0 });
      rows.push({ label: "피안타", cur: String(g(s.hits)), target: "≤ 8", ok: g(s.games) > 0 && g(s.hits) <= 8, pct: clamp(1 - g(s.hits) / 9, 0, 1) });
      rows.push({ label: "탈삼진", cur: String(g(s.k)), target: "≥ 5", ok: g(s.k) >= 5, pct: clamp(g(s.k) / 5, 0, 1) });
    } else {
      const d = careerPoA(s) + g(s.errors), fp = careerFpct(s);
      rows.push({ label: "수비율(FPCT)", cur: d > 0 ? fpctText(fp) : "—", target: "≥ .850", ok: d > 0 && fp >= 0.850 - 1e-9, pct: d > 0 ? clamp(fp / 0.850, 0, 1) : 0 });
      rows.push({ label: "실책(E)", cur: String(g(s.errors)), target: "≤ 2", ok: g(s.errors) <= 2, pct: g(s.errors) <= 2 ? 1 : 0 });
      rows.push({ label: "처리(PO+A)", cur: String(careerPoA(s)), target: "≥ 6", ok: careerPoA(s) >= 6, pct: clamp(careerPoA(s) / 6, 0, 1) });
    }
  } else if (league === "kbo") {
    if (isP) {
      const era = careerEra(s), hasOut = g(s.outs) > 0;
      rows.push({ label: "방어율(실점)", cur: hasOut ? era.toFixed(2) : "—", target: "≤ 3.50", ok: hasOut && era <= 3.50, pct: hasOut ? clamp(3.50 / Math.max(0.01, era), 0, 1) : 0 });
      rows.push({ label: "승리", cur: String(g(s.wins)), target: "≥ 10", ok: g(s.wins) >= 10, pct: clamp(g(s.wins) / 10, 0, 1) });   // 18차: KBO 144경기 기준
      rows.push({ label: "탈삼진", cur: String(g(s.k)), target: "≥ 130", ok: g(s.k) >= 130, pct: clamp(g(s.k) / 130, 0, 1) });
    } else {
      const d = careerPoA(s) + g(s.errors), fp = careerFpct(s);
      rows.push({ label: "수비율(FPCT)", cur: d > 0 ? fpctText(fp) : "—", target: "≥ .972", ok: d > 0 && fp >= 0.972 - 1e-9, pct: d > 0 ? clamp(fp / 0.972, 0, 1) : 0 });   // 18차: KBO 144경기 기준
      rows.push({ label: "실책(E)", cur: String(g(s.errors)), target: "≤ 12", ok: g(s.errors) <= 12, pct: g(s.errors) <= 12 ? 1 : clamp(1 - (g(s.errors) - 12) / 12, 0, 1) });
      rows.push({ label: "처리(PO+A)", cur: String(careerPoA(s)), target: "≥ 350", ok: careerPoA(s) >= 350, pct: clamp(careerPoA(s) / 350, 0, 1) });
      rows.push({ label: "병살·보살·도루저지", cur: String(careerBigPlays(s)), target: "≥ 40", ok: careerBigPlays(s) >= 40, pct: clamp(careerBigPlays(s) / 40, 0, 1) });
    }
  }
  const orow = (ovr != null && CAREER_OVR_REQ[league] != null) ? careerOvrReqRow(league, ovr) : null;
  // 15차: MLB 포스팅(오퍼) 조건 — KBO 연차(3시즌 이상) · 실력(OVR 82+) · 시즌 등급(S/A) · 세부 지표(AND)
  if (league === "kbo" && (ovr != null || extra)) {
    const cRef = (extra && extra.career) ? extra.career : (career || S.career);
    const kboNo = (extra && extra.kboNo != null) ? extra.kboNo : (cRef ? careerKboSeasonNo(cRef) : 0);
    const gr = (extra && extra.grade) ? extra.grade : ((cRef && cRef.lastGrade) || "—");
    const head = [];
    head.push({ label: "KBO 연차", cur: kboNo + "년차", target: "≥ " + CAREER_MLB_SEASONS + "시즌", ok: kboNo >= CAREER_MLB_SEASONS, pct: clamp(kboNo / CAREER_MLB_SEASONS, 0, 1) });
    // 18차: 한국시리즈 우승 반지 가산점 (OVR +1 per ring · 최대 +2)
    const _rb = careerRingBonus(cRef) + ((typeof careerIntlPostingBonus === "function") ? careerIntlPostingBonus(cRef) : 0);
    const orowK = (orow && _rb > 0) ? careerOvrReqRow("kbo", ovr, _rb) : orow;
    if (orowK) head.push(orowK);
    head.push({ label: "시즌 등급", cur: gr, target: "S / A", ok: CAREER_MLB_GRADES.indexOf(gr) >= 0, pct: CAREER_MLB_GRADES.indexOf(gr) >= 0 ? 1 : (gr === "B" ? 0.6 : (gr === "C" ? 0.4 : 0.2)) });
    return head.concat(rows);
  }
  if (orow) rows.unshift(orow);   // 5차: 실력(OVR) 조건은 승급/영입의 필수(AND) 조건
  return rows;
}
// MLB 진입 후 도전 목표
function careerMlbGoals(c) {
  const isP = c.pos === "P";
  const mk = (key, name, gamesMin, build) => { const rows = build(c.season); return { key: key, name: name, gamesMin: gamesMin, reqs: rows, achieved: (c.games || 0) >= gamesMin && rows.every((r) => r.ok), got: !!c.goals[key] }; };
  if (isP) {
    const eraRow = (lim) => { const s = c.season, hasOut = (s.outs || 0) > 0, era = careerEra(s); return { label: "방어율(실점)", cur: hasOut ? era.toFixed(2) : "—", target: "≤ " + lim.toFixed(2), ok: hasOut && era <= lim, pct: hasOut ? clamp(lim / Math.max(0.01, era), 0, 1) : 0 }; };
    return [
      mk("allStar", "MLB 올스타", 5, () => [eraRow(3.00), { label: "탈삼진", cur: String(c.season.k || 0), target: "≥ 12", ok: (c.season.k || 0) >= 12, pct: clamp((c.season.k || 0) / 12, 0, 1) }]),
      mk("goldGlove", "MLB 골드글러브", 5, () => [eraRow(2.50), { label: "승리", cur: String(c.season.wins || 0), target: "≥ 3", ok: (c.season.wins || 0) >= 3, pct: clamp((c.season.wins || 0) / 3, 0, 1) }])
    ];
  }
  return [
    mk("allStar", "MLB 올스타", 5, () => { const s = c.season, d = careerPoA(s) + (s.errors || 0), fp = careerFpct(s); return [ { label: "수비율(FPCT)", cur: d > 0 ? fpctText(fp) : "—", target: "≥ .960", ok: d > 0 && fp >= 0.960 - 1e-9, pct: d > 0 ? clamp(fp / 0.960, 0, 1) : 0 }, { label: "처리(PO+A)", cur: String(careerPoA(s)), target: "≥ 15", ok: careerPoA(s) >= 15, pct: clamp(careerPoA(s) / 15, 0, 1) } ]; }),
    mk("goldGlove", "MLB 골드글러브", 8, () => [ { label: "실책(E)", cur: String(c.season.errors || 0), target: "≤ 1", ok: (c.season.errors || 0) <= 1, pct: (c.season.errors || 0) <= 1 ? 1 : 0 }, { label: "호수비", cur: String(c.season.great || 0), target: "≥ 3", ok: (c.season.great || 0) >= 3, pct: clamp((c.season.great || 0) / 3, 0, 1) } ])
  ];
}
function careerAddStats(dst, src) { for (const k in dst) if (typeof dst[k] === "number" && typeof src[k] === "number") dst[k] += src[k]; }
// 경기 종료 시 호출: 이번 경기 성적을 시즌·통산에 합산 → 시즌(1년)이 끝나면 S~F 평가·스텟 성장·승급 심사(성적 AND OVR)·클럽 선택 대기
//   · 18차: KBO는 144경기 정규시즌 종료 시 1~5위 → 가을야구(postseason) 진출, 6~10위 → 바로 시즌 결산 / 가을야구 진행 중이면 가을야구 경기로 라우팅
function careerApplyGame(result) {
  const c = S.career; if (!c) return null;
  if (c.postseason && c.postseason.active && c.postseason.series) return careerApplyPostseasonGame(result);   // 18차: 가을야구 경기
  const L = CAREER_LEAGUES[c.league]; const isP = c.pos === "P";
  const gameNo = c.games || 0;   // 6차: 이번 시즌 몇 번째 경기인지(0-기반) — 순위표/일정 기록용
  const gs = zeroCareerStats(); gs.games = 1;
  if (isP) {
    if (S.hlPitch && S.hlPitch.on) {
      // 75차: 투수 하이라이트 — 내가 직접 던진 타자 + 스킵 중 내가 마운드에 있던 이닝의 기록만 집계(이닝·실점·피안타·탈삼진·세이브·홀드)
      const _hp = S.hlPitch, _ps = _hp.stats || {};
      gs.outs = Math.max(0, _ps.outs || 0);
      gs.runs = Math.max(0, _ps.runs || 0); gs.hits = Math.max(0, _ps.hits || 0);
      gs.k = Math.max(0, _ps.k || 0);
      gs.wins = (_hp.role === "SP") ? ((result === "win" || result === "walkoff") ? 1 : 0) : Math.max(0, _ps.wins || 0);
      gs.sv = Math.max(0, _ps.saves || 0); gs.hld = Math.max(0, _ps.holds || 0);
    } else {
      const topInn = (S.lineScore && S.lineScore.away && S.lineScore.away.length) || 0;
      gs.outs = Math.max(0, Math.min(27, topInn * 3));
      gs.runs = Math.max(0, S.runs.away || 0); gs.hits = Math.max(0, S.hits.away || 0);
      gs.k = Math.max(0, (S.st && S.st.kPitch) || 0);
      gs.wins = (result === "win" || result === "walkoff") ? 1 : 0;
    }
  } else {
    const st = S.rttsStats || {};
    gs.po = st.po || 0; gs.a = st.a || 0; gs.errors = st.errors || 0; gs.dp = st.dp || 0; gs.great = st.great || 0; gs.stealsCaught = st.stealsCaught || 0; gs.ofAssist = st.ofAssist || 0;
    // 7차: 하이라이트 경기 내 타격 기록을 시즌·통산에 누적
    const hb = (S.hl && S.hl.bat) ? S.hl.bat : null;
    if (hb) { gs.ab = hb.ab || 0; gs.h = hb.h || 0; gs.b2 = hb.b2 || 0; gs.b3 = hb.b3 || 0; gs.hr = hb.hr || 0; gs.rbi = hb.rbi || 0; gs.bb = hb.bb || 0; gs.so = hb.so || 0; }
  }
  c.games = (c.games || 0) + 1;
  careerKneelEarnSession(c, 1);   // 18차: 경기를 직접 뛰면 특수 기술 훈련 슬롯 +1
  const spEarn = careerSpGameEarn(c, "game");   // 89차(v0.86): 경기 종료마다 +1 SP · 5경기마다 보너스 +1 SP
  careerAddStats(c.season, gs); careerAddStats(c.total, gs);
  if (typeof careerRecordSeasonResult === "function") careerRecordSeasonResult(c, result, gameNo);   // 6차: 순위표·일정·연승연패 갱신
  const out = { from: c.league, pos: c.pos, name: c.name, club: c.club, isP: isP, gs: gs, result: result, verdict: "pending", goalsNew: [], seasonEnd: false, chosen: null, sp: spEarn };
  if (isP && S.hlPitch && S.hlPitch.on) {   // 75차: 투수 하이라이트 경기 요약(보직·등판 이닝·직접 투구 타자·세이브/홀드)
    const _hp = S.hlPitch, _ps = _hp.stats || {};
    out.hlPitch = { role: _hp.role, roleLabel: (typeof CAREER_PROLE_LABEL !== "undefined" ? CAREER_PROLE_LABEL[_hp.role] : _hp.role), plan: _hp.plan, done: _hp.done,
      entryInn: _hp.entryInn || 0, endInn: _hp.endInn || 0, batters: _ps.batters || 0, outs: _ps.outs || 0, k: _ps.k || 0, bb: _ps.bb || 0,
      hits: _ps.hits || 0, runs: _ps.runs || 0, pitches: _ps.pitches || 0, saves: _ps.saves || 0, holds: _ps.holds || 0 };
  }
  if (!isP && S.hl && S.hl.bat) {   // 7차: 경기 결과 카드용 내 타격 성적 + 하이라이트 요약
    out.bat = { pa: S.hl.bat.pa || 0, ab: gs.ab, h: gs.h, b2: gs.b2, b3: gs.b3, hr: gs.hr, rbi: gs.rbi, bb: gs.bb, so: gs.so };
    out.hl = { innings: S.hl.innings, batPlan: S.hl.batPlan, batDone: S.hl.batDone, fieldPlan: S.hl.fieldPlan, fieldDone: S.hl.fieldDone };
  }
  // 18차: 이번 경기가 '핵심 경기'였는지 (인터뷰·결과 카드 표시용)
  let playedKey = false, playedTag = "";
  if (typeof careerEnsureSeason === "function") {
    const stNow = careerEnsureSeason(c);
    const sg = stNow && stNow.schedule ? stNow.schedule[gameNo] : null;
    if (sg) { playedKey = !!sg.key; playedTag = sg.keyTag || ""; }
  }
  out.keyGame = playedKey; out.keyTag = playedTag;
  if (c.league === "mlb") {
    out.games = c.games; out.goals = careerMlbGoals(c);
    for (let i = 0; i < out.goals.length; i++) {
      const gl = out.goals[i];
      if (gl.achieved && !c.goals[gl.key]) { c.goals[gl.key] = true; if (c.badges.indexOf(gl.name) < 0) c.badges.push(gl.name); out.goalsNew.push(gl.name); }
    }
    out.verdict = out.goalsNew.length ? "goal" : "mlb";
  }
  const need = careerSeasonLen(c);
  if (c.league !== "mlb") { out.need = need; out.games = c.games; }
  if (c.games >= need) {
    if (c.league === "kbo") {
      // 18차: KBO 144경기 종료 — 1~5위면 가을야구 진출(시즌 결산은 가을야구 종료 후), 6~10위면 바로 시즌 결산
      const pre = careerKboRegularEnd(c, out);
      if (pre && pre.postseasonStart) {
        S.career = c;
        if (typeof careerCommAddState === "function") careerCommAddState(c);
        if (typeof careerMsgMaybeSpawn === "function") { const nm = careerMsgMaybeSpawn(c, pre); if (nm) pre.newMessage = { id: nm.id, from: nm.from, emoji: nm.emoji, text: nm.text }; }
        saveCareer();
        careerResult = pre;
        return pre;
      }
      // 6~10위: careerCompleteSeasonBlock 이 out 을 채웠다 (아래 공통 마무리로)
    } else {
      careerCompleteSeasonBlock(c, out);
    }
  } else {
    out.snapshot = JSON.parse(JSON.stringify(c.season));
    if (c.league !== "mlb") { out.reqs = careerReqs(c.league, c.pos, out.snapshot, careerOvr(c)); out.left = need - c.games; }
    // 18차: 핵심 경기(고교·MLB는 모든 경기) 종료 직후 짧은 '인터뷰 선택지'
    const iv = careerMakeInterview(c, out, { isKey: playedKey, keyTag: out.keyTag, isPost: false });
    if (iv) out.interview = iv;
  }
  // 30차: 핵심 경기 후 카톡/메시지 이벤트 — 확률적 도착(첫 1~2경기 확정 + 이후 ~60%)
  if (typeof careerMsgMaybeSpawn === "function") { const nm = careerMsgMaybeSpawn(c, out); if (nm) out.newMessage = { id: nm.id, from: nm.from, emoji: nm.emoji, text: nm.text }; }
  S.career = c;
  if (typeof careerCommAddState === "function") careerCommAddState(c);   // 6차: 평가·연승·실책·이적 루머 커뮤니티 글
  saveCareer();
  careerResult = out;
  return out;
}

// ── 18차: 시즌(1년) 결산 처리 (기존 careerApplyGame 안의 결산 블록을 그대로 분리 — 고교·MLB·KBO 6~10위 공통) ──
function careerCompleteSeasonBlock(c, out) {
  const L = CAREER_LEAGUES[c.league]; const isP = c.pos === "P";
  out.seasonEnd = true;
  out.snapshot = JSON.parse(JSON.stringify(c.season));
  out.year = c.year || 1;
  out.seasonClub = c.club;
  const ev = careerScoreSeason(c.league, c.pos, out.snapshot);
  out.score = ev.score; out.grade = ev.grade; out.detail = ev.detail;
  out.spGrade = careerSpEarn(c, CAREER_SP_GRADE_GAIN[ev.grade] || 0, "grade");   // 89차(v0.86): 시즌 결산 등급 보너스 SP (S+5 · A+4 · B+3 · C+2 · D+1)
  out.ovrBefore = careerOvr(c);
  out.training = (typeof careerTrainingKey === "function") ? careerTrainingKey(c) : "none";
  out.trainingName = careerTrainingOption(c.pos, out.training).name;
  // 68차: 30세+(에이징 구간) 결산은 등급 자동 성장·집중 훈련 보너스를 멈추고 에이징 하락 델타만 적용 — 늙으면 실제로 전체 스텟이 내려간다
  //   · 29세 이하 결산은 기존 그대로(등급 성장 + 훈련 보너스), 시즌 중 직접 쓴 훈련 포인트(XP) 성장은 나이와 무관하게 그대로 유지
  const _ageNow = (typeof careerAge === "function") ? careerAge(c) : (18 + (c.year || 1));
  out.growthFrozen = !!(typeof careerAgingRule === "function" && careerAgingRule(_ageNow));
  out.growth = out.growthFrozen ? careerGrowthFlat(c) : careerApplySeasonGrowth(c, ev.grade, out.training);   // 6차: 등급 성장 + 집중 훈련 보너스
  // 68차: KBO 2년차 벌크업(1회) + 30세+ 에이징 커브 — 시즌 growth 에 합산
  const curve = (typeof careerAgeCurveApply === "function") ? careerAgeCurveApply(c, out.growth, out.year) : null;
  if (curve && curve.bulkUp) out.bulkUp = curve.bulkUp;
  if (curve && curve.aging) out.aging = curve.aging;
  out.ovrAfter = careerOvr(c);
  out.ovrReq = CAREER_OVR_REQ[c.league] != null ? CAREER_OVR_REQ[c.league] : null;
  out.ovrGrade = careerOvrGrade(out.ovrAfter);
  // ── 90차(v0.87): 시즌 어워드 판정 + 보너스 SP 즉시 지급 + 통산 기록(c.awards) + 커뮤니티 축하 글 ──
  out.awards = careerGrantSeasonAwards(c, out.snapshot, c.pos, { grade: ev.grade, score: ev.score });
  out.awardSp = out.awards.reduce(function (n, a) { return n + (Number(a.bonusSp) || 0); }, 0);
  if (out.awards.length && typeof careerCommAwardPosts === "function") careerCommAwardPosts(c, out.awards);
  if (c.league === "hs") {
    // ── 9차: 고교 3년제 — 1·2학년은 S~F 평가·성장 + 진급만(드래프트·이적 없음), 3학년(졸업) 결산에서만 KBO 신인 드래프트 ──
    out.hsGrade = Math.min(CAREER_HS_YEARS, out.year || 1);
    out.hsGraduation = (out.year || 1) >= CAREER_HS_YEARS;
    out.reqs = careerReqs("hs", c.pos, out.snapshot, out.ovrAfter);
    if (!out.hsGraduation) {
      out.verdict = "advance"; out.to = null; out.nextGrade = out.hsGrade + 1;
      out.offers = [];                                          // 고교 이적 오퍼 0개
      out.stayOption = careerStayOption(c); out.stayOption.tag = "고교 " + out.nextGrade + "학년 진급"; out.stayOption.advance = true;
    } else {
      const statReqs = careerReqs("hs", c.pos, out.snapshot);
      const okStat = statReqs.every((r) => r.ok);
      const okOvr = out.ovrAfter >= out.ovrReq;
      out.okStat = okStat; out.okOvr = okOvr;
      const orow = careerOvrReqRow("hs", out.ovrAfter);
      out.reqs = orow ? [orow].concat(statReqs) : statReqs;
      if (okStat && okOvr) {
        out.verdict = "promoted"; out.to = "kbo";
        out.offers = careerMakeOffers("kbo", null, 3);          // KBO 드래프트 지명 — KBO 구단 선택
        out.stayOption = null;                                  // 고교 이적·잔류 없음
      } else {
        out.verdict = "undrafted"; out.to = null;
        c.fails = (c.fails || 0) + 1;
        out.offers = [];                                        // 타 학교 이적 오퍼 0개
        out.stayOption = careerStayOption(c); out.stayOption.tag = "드래프트 재도전";
      }
    }
  } else if (c.league === "kbo") {
    // 15차: MLB 포스팅은 훨씬 빡세게 — KBO 3시즌 이상 + OVR 82+ + 시즌 등급 S/A + 세부 지표(성적) 모두 충족해야 오퍼
    // 18차: 지표 기준을 144경기 시즌 스케일로 재조정 + 한국시리즈 우승 반지 가산점(OVR +1 per ring · 최대 +2)
    const statReqs = careerReqs("kbo", c.pos, out.snapshot);
    const okStat = statReqs.every((r) => r.ok);
    const ringBonus = careerRingBonus(c);
    out.ringBonus = ringBonus;
    const intlBonus = careerIntlPostingBonus(c);   // 91차(v0.88): WBC 우승 +10 / 준우승 +6 / 4강 +3 (합계 최대 +10)
    out.intlBonus = intlBonus;
    const okOvr = (out.ovrAfter + ringBonus + intlBonus) >= out.ovrReq;
    const kboNo = careerKboSeasons(c) + 1;                     // 이번 시즌 포함 KBO 연차
    const okYears = kboNo >= CAREER_MLB_SEASONS;
    const okGrade = CAREER_MLB_GRADES.indexOf(out.grade) >= 0;
    out.okStat = okStat; out.okOvr = okOvr; out.okYears = okYears; out.okGrade = okGrade; out.kboNo = kboNo;
    out.reqs = careerReqs("kbo", c.pos, out.snapshot, out.ovrAfter, { kboNo: kboNo, grade: out.grade, career: c });
    const reasons = [];
    if (!okYears) reasons.push("KBO " + CAREER_MLB_SEASONS + "시즌 이상 필요 (" + kboNo + "년차)");
    if (!okOvr) reasons.push("OVR " + out.ovrReq + "+ 미달 (OVR " + out.ovrAfter + (ringBonus > 0 ? " + 🏆반지 " + ringBonus : "") + (intlBonus > 0 ? " + 🌍국제 " + intlBonus : "") + ")");
    if (!okGrade) reasons.push("시즌 등급 S/A 미달 (" + out.grade + "등급)");
    if (!okStat) reasons.push("시즌 세부 지표 미달");
    out.mlbReasons = reasons;
    if (okStat && okOvr && okYears && okGrade) {
      out.verdict = "promoted"; out.to = L.next;
      out.offers = careerMakeOffers(L.next, null, 3);           // 상위 리그 영입 오퍼 3곳(MLB)
      out.stayOption = careerStayOption(c);                     // 승격을 거절하고 현 소속 잔류
    } else {
      // 미충족 이유를 정확히 구분 (연차/OVR/등급/지표)
      out.verdict = okStat ? "stay-ovr" : ((okOvr && okYears && okGrade) ? "stay-stat" : ((okStat && okOvr && okGrade) ? "stay-years" : ((okStat && okOvr && okYears) ? "stay-grade" : "stay-both")));
      c.fails = (c.fails || 0) + 1;
      out.offers = careerMakeOffers(c.league, c.club, 3);       // 같은 리그 이적 오퍼 3곳
      out.stayOption = careerStayOption(c);
    }
    c.kboSeasons = Math.max(c.kboSeasons || 0, kboNo);          // KBO 완료 시즌 누적
  } else {
    out.offers = careerMakeOffers("mlb", c.club, 3);
    out.stayOption = careerStayOption(c);
  }
  // 6차: 계약서 조건(기간·연봉·팀 순위·구단 평가)을 오퍼마다 확정 (고교 진급·재도전 카드는 계약서가 아니라 생략)
  if (typeof careerDecorateOffer === "function") {
    const _hsGo = out.from === "hs" && out.verdict !== "promoted";
    const _okind = out.verdict === "promoted" ? "promote" : "transfer";
    if (!_hsGo) {
      out.offers.forEach((x) => careerDecorateOffer(out, x, _okind));
      if (out.stayOption) careerDecorateOffer(out, out.stayOption, "stay");
    }
  }
  const h = { year: out.year, league: out.from, club: c.club, grade: out.grade, score: out.score, ovr: out.ovrAfter, delta: out.ovrAfter - out.ovrBefore, verdict: out.verdict, ok: !!out.okStat, next: null, nextName: null, era: null, k: null, fpct: null };
  if (isP) { h.era = (out.snapshot.outs || 0) > 0 ? Number(careerEra(out.snapshot).toFixed(2)) : null; h.k = out.snapshot.k || 0; }
  else { h.fpct = (careerPoA(out.snapshot) + (out.snapshot.errors || 0)) > 0 ? Number(careerFpct(out.snapshot).toFixed(3)) : null; }
  if (!Array.isArray(c.history)) c.history = [];
  c.history.push(h); if (c.history.length > CAREER_MAX_HISTORY) c.history = c.history.slice(-CAREER_MAX_HISTORY);
  c.lastGrade = out.grade; c.lastScore = out.score; c.lastYear = out.year;
  if (out.regularRank != null) c.lastRegular = { year: out.year, rank: out.regularRank, w: c.lastRegular ? c.lastRegular.w : 0, d: c.lastRegular ? c.lastRegular.d : 0, l: c.lastRegular ? c.lastRegular.l : 0, pct: c.lastRegular ? c.lastRegular.pct : 0 };
  c.year = Math.min(99, (c.year || 1) + 1);
  c.games = 0; c.season = zeroCareerStats();
  c.pending = out;   // 클럽(잔류/이적/입단) 선택 전까지 대기
  out.age = (typeof careerAge === "function") ? careerAge(c) : (18 + c.year);
  out.militaryEvent = (typeof careerMilSeasonCheck === "function") ? careerMilSeasonCheck(c) : null;   // 6차: 만 27세 경고 · 초과 시 강제 입대
  // 18차: 가을야구 기록 보관 후 초기화
  if (c.postseason) {
    const ps = c.postseason;
    out.postseasonSummary = { year: ps.year, seed: ps.seed, champ: !!ps.champ, finish: ps.finish || (ps.champ ? "champion" : (ps.eliminated ? "eliminated" : "")), stage: ps.series ? ps.series.short : "", log: ps.log.slice(-6) };
    if (!Array.isArray(c.postHistory)) c.postHistory = [];
    c.postHistory.push({ year: ps.year, seed: ps.seed, club: c.club, champ: !!ps.champ, finish: ps.finish || "", stage: ps.series ? ps.series.short : "", log: ps.log.slice(-8) });
    if (c.postHistory.length > 20) c.postHistory = c.postHistory.slice(-20);
    c.postseason = null;
    c.postStats = zeroCareerStats();
  }
  return out;
}

// ── 18차: KBO 144경기 정규시즌 종료 처리 — 상위 5팀 가을야구 진출 or 6~10위 바로 시즌 결산 ──
function careerKboRegularEnd(c, out) {
  out = out || { from: "kbo", pos: c.pos, name: c.name, club: c.club, isP: c.pos === "P", gs: null, result: null, verdict: "pending", goalsNew: [], seasonEnd: false, chosen: null };
  const rows = careerStandingsView(c);
  const meRow = rows.find(function (x) { return x.id === c.club; }) || { rank: 10, w: 0, d: 0, l: 0, pct: 0 };
  c.lastRegular = { year: c.year || 1, rank: meRow.rank, w: meRow.w, d: meRow.d, l: meRow.l, pct: meRow.pct };
  out.regularRank = meRow.rank; out.regularRecord = meRow.w + "승 " + meRow.d + "무 " + meRow.l + "패";
  out.regularRows = rows.map(function (r) { return { id: r.id, rank: r.rank, w: r.w, d: r.d, l: r.l, pct: r.pct, gb: r.gb }; });
  out.seasonClub = c.club; out.year = c.year || 1; out.snapshot = JSON.parse(JSON.stringify(c.season));
  if (meRow.rank <= KBO_PLAYOFF_TEAMS) {
    const ps = careerStartPostseason(c, meRow.rank, rows);
    out.postseasonStart = true; out.verdict = "postseason"; out.seasonEnd = false; out.left = 0; out.chosen = null;
    out.postseasonInfo = { seed: meRow.rank, record: out.regularRecord,
      series: ps.series ? { name: ps.series.name, short: ps.series.short, oppId: ps.series.oppId, oppSeed: ps.series.oppSeed, gameNo: 1, myW: ps.series.myW, oppW: ps.series.oppW, best: ps.series.best } : null,
      log: ps.log.slice() };
    return out;
  }
  careerCompleteSeasonBlock(c, out);
  return out;
}
// 가을야구 종료 후(또는 자동 시뮬로 정규시즌이 끝난 6~10위) 시즌 결산 실행
function careerSettleSeason(c) {
  c = c || (S.career || career); if (!c) return null;
  const out = { from: c.league, pos: c.pos, name: c.name, club: c.club, isP: c.pos === "P", gs: null, result: null, verdict: "pending", goalsNew: [], seasonEnd: true, chosen: null, settleOnly: true };
  careerCompleteSeasonBlock(c, out);
  if (c.lastRegular) { out.regularRank = c.lastRegular.rank; out.regularRecord = c.lastRegular.w + "승 " + c.lastRegular.d + "무 " + c.lastRegular.l + "패"; }
  S.career = c;
  if (typeof careerCommAddState === "function") careerCommAddState(c);
  saveCareer();
  careerResult = out;
  return out;
}

// ── 18차: 가을야구 경기 결과 처리 (WC → 준PO → PO → KS) ──
function careerPostseasonChampion(c, ps, s) {
  if (!Array.isArray(c.rings)) c.rings = [];
  c.rings.push({ year: ps.year || c.year || 1, club: c.club, seed: ps.seed, series: s.myW + "-" + s.oppW, ts: Date.now() });
  if (c.badges.indexOf("한국시리즈 우승") < 0) c.badges.push("한국시리즈 우승");
  const rn = "KS 우승 반지 " + c.rings.length + "호";
  if (c.badges.indexOf(rn) < 0) c.badges.push(rn);
  if (c.badges.indexOf("우승 퍼레이드") < 0) c.badges.push("우승 퍼레이드");
  c.popularity = clamp((c.popularity == null ? 50 : c.popularity) + 8, 0, 100);
  c.chemistry = clamp((c.chemistry == null ? 50 : c.chemistry) + 4, 0, 100);
  careerCommAdd(c, { src: "뉴스", tag: "우승", title: "🏆 [속보] " + careerClubName(c.club) + " 한국시리즈 우승!! " + c.name + " 반지 손에 쥐었다", body: "한국시리즈 " + s.myW + "승 " + s.oppW + "패로 정상에 올랐다. " + c.name + "의 가을야구 활약이 빛났다. 우승 반지 " + c.rings.length + "개 획득 · MLB 포스팅 가산점 +" + careerRingBonus(c) + ".", comments: ["우승 가즈아!!!", "전설이다 진짜", "반지 몇 개째야 ㅋㅋ"] });
  careerCommAdd(c, { src: "야갤", tag: "우승", title: "🏆 " + careerClubShort(c.club) + " 우승 기념 떡밥 — " + c.name + " \"이 선수 없었으면 우승 못 했다\"", body: "가을야구 내내 중심을 잡았다는 평가. 팬들은 우승 퍼레이드 준비에 나섰다.", comments: ["MVP 줘라", "유니폼 사러 간다"] });
  careerCommAdd(c, { src: "에펨코", tag: "우승", title: "ㅋㅋㅋ " + careerClubShort(c.club) + " 우승에 홈도시가 들썩들썩", body: "거리 응원 인파가 몰렸다. " + c.name + " 이름이 담긴 유니폼이 불티나게 팔리는 중.", comments: ["나도 하나 샀다", "우승 반지 보여줘"] });
}
function careerApplyPostseasonGame(result) {
  const c = S.career; if (!c || !c.postseason || !c.postseason.series) return null;
  const ps = c.postseason, s = ps.series, isP = c.pos === "P";
  const gs = zeroCareerStats(); gs.games = 1;
  if (isP) {
    if (S.hlPitch && S.hlPitch.on) {
      const _hp = S.hlPitch, _ps = _hp.stats || {};
      gs.outs = Math.max(0, _ps.outs || 0);
      gs.runs = Math.max(0, _ps.runs || 0); gs.hits = Math.max(0, _ps.hits || 0);
      gs.k = Math.max(0, _ps.k || 0);
      gs.wins = (_hp.role === "SP") ? ((result === "win" || result === "walkoff") ? 1 : 0) : Math.max(0, _ps.wins || 0);
      gs.sv = Math.max(0, _ps.saves || 0); gs.hld = Math.max(0, _ps.holds || 0);
    } else {
      const topInn = (S.lineScore && S.lineScore.away && S.lineScore.away.length) || 0;
      gs.outs = Math.max(0, Math.min(27, topInn * 3));
      gs.runs = Math.max(0, S.runs.away || 0); gs.hits = Math.max(0, S.hits.away || 0);
      gs.k = Math.max(0, (S.st && S.st.kPitch) || 0);
      gs.wins = (result === "win" || result === "walkoff") ? 1 : 0;
    }
  } else {
    const st = S.rttsStats || {};
    gs.po = st.po || 0; gs.a = st.a || 0; gs.errors = st.errors || 0; gs.dp = st.dp || 0; gs.great = st.great || 0; gs.stealsCaught = st.stealsCaught || 0; gs.ofAssist = st.ofAssist || 0;
    const hb = (S.hl && S.hl.bat) ? S.hl.bat : null;
    if (hb) { gs.ab = hb.ab || 0; gs.h = hb.h || 0; gs.b2 = hb.b2 || 0; gs.b3 = hb.b3 || 0; gs.hr = hb.hr || 0; gs.rbi = hb.rbi || 0; gs.bb = hb.bb || 0; gs.so = hb.so || 0; }
  }
  if (!c.postStats) c.postStats = zeroCareerStats();
  careerAddStats(c.postStats, gs);
  c.games = (c.games || 0) + 1;
  careerKneelEarnSession(c, 2);   // 가을야구 경기는 특수 훈련 슬롯 +2
  const spEarn = careerSpGameEarn(c, "game");   // 89차(v0.86): 가을야구 직접 경기도 +1 SP + 5경기마다 보너스 +1
  const res = result === "draw" ? "무" : ((result === "win" || result === "walkoff") ? "승" : "패");
  const scoreTxt = (S.runs.home || 0) + ":" + (S.runs.away || 0);
  const out = { postseason: true, from: "kbo", pos: c.pos, name: c.name, club: c.club, isP: isP, gs: gs, result: result, verdict: "postseason", sp: spEarn,
    stage: s.stage, stageName: s.name, short: s.short, gameNo: s.gameNo, oppId: s.oppId, oppName: careerClubName(s.oppId), oppShort: careerClubShort(s.oppId),
    best: s.best, myW: s.myW, oppW: s.oppW, score: scoreTxt, draw: res === "무", seriesOver: false, seriesWon: false, eliminated: false, champ: false,
    postseasonOver: false, seasonEnd: false, chosen: null, goalsNew: [], year: c.year || 1, settleOnly: false, seed: ps.seed };
  if (!isP && S.hl && S.hl.bat) {
    out.bat = { pa: S.hl.bat.pa || 0, ab: gs.ab, h: gs.h, b2: gs.b2, b3: gs.b3, hr: gs.hr, rbi: gs.rbi, bb: gs.bb, so: gs.so };
    out.hl = { innings: S.hl.innings, batPlan: S.hl.batPlan, batDone: S.hl.batDone, fieldPlan: S.hl.fieldPlan, fieldDone: S.hl.fieldDone };
  }
  if (out.draw) {
    ps.log.push(s.short + " " + s.gameNo + "차전 vs " + careerClubShort(s.oppId) + " 무승부 " + scoreTxt + " — 재경기");
  } else {
    if (res === "승") s.myW++; else s.oppW++;
    s.games.push({ no: s.gameNo, result: res, score: scoreTxt });
    ps.log.push(s.short + " " + s.gameNo + "차전 vs " + careerClubShort(s.oppId) + " " + res + " " + scoreTxt + " (시리즈 " + s.myW + "–" + s.oppW + ")");
    s.gameNo++;
    out.myW = s.myW; out.oppW = s.oppW;
    if (s.myW >= s.best || s.oppW >= s.best) {
      out.seriesOver = true; s.done = true;
      if (s.myW >= s.best) {
        out.seriesWon = true;
        ps.results[s.stageIdx] = c.club;
        ps.stageLog.push({ idx: s.stageIdx, stage: s.stage, a: s.oppId, b: c.club, winner: c.club, aw: s.myW, bw: s.oppW, simmed: false, log: s.games.map(function (g) { return g.result + " " + g.score; }) });
        if (s.stageIdx >= 3) {
          out.champ = true; ps.champ = true; ps.finish = "champion"; ps.active = false; ps.done = true; out.postseasonOver = true;
          ps.log.push("🏆 한국시리즈 우승 (" + s.myW + "–" + s.oppW + ") — 우승 반지 " + ((c.rings || []).length + 1) + "호!");
          careerPostseasonChampion(c, ps, s);
        } else {
          ps.stageIdx = s.stageIdx + 1;
          ps.log.push(s.short + " 통과 (" + s.myW + "–" + s.oppW + ") → " + KBO_PS_STAGES[ps.stageIdx].name + " 진출!");
          careerPostseasonNext(c);   // 다음 시리즈 준비 (상대 = 더 높은 시드)
          out.nextSeries = ps.series ? { name: ps.series.name, short: ps.series.short, oppId: ps.series.oppId, oppSeed: ps.series.oppSeed, gameNo: 1, myW: ps.series.myW, oppW: ps.series.oppW, best: ps.series.best } : null;
        }
      } else {
        out.eliminated = true; ps.eliminated = true; ps.finish = s.short + " 탈락"; ps.active = false; ps.done = true; out.postseasonOver = true;
        ps.log.push(s.short + " 탈락 (" + s.myW + "–" + s.oppW + ") — 가을야구 종료");
        careerCommAdd(c, { src: "엠팍", tag: "가을야구", title: "😢 " + careerClubShort(c.club) + " " + s.short + " 탈락… 가을야구 도전 마감", body: "시리즈 " + s.myW + "승 " + s.oppW + "패로 패퇴했다. 다음 시즌을 기다린다.", comments: ["내년에 가자", "수고했다"] });
      }
    }
  }
  out.seriesLog = ps.log.slice(-5);
  if (!out.postseasonOver && !out.draw) { const iv = careerMakeInterview(c, out, { isKey: true, isPost: true }); if (iv) out.interview = iv; }
  // 30차: 가을야구 핵심 경기 후에도 카톡/메시지 이벤트
  if (typeof careerMsgMaybeSpawn === "function") { const nm = careerMsgMaybeSpawn(c, out); if (nm) out.newMessage = { id: nm.id, from: nm.from, emoji: nm.emoji, text: nm.text }; }
  S.career = c;
  saveCareer();
  careerResult = out;
  return out;
}

// ── 18차: 특수 기술 훈련 '앉아서 송구(무릎 송구)' — 진행도 0→100% · 해금 ──
function careerKneelState(c) {
  c = c || career; if (!c) return { prog: 0, unlocked: false, sessions: 0, gain: 10, focus: 0 };
  const unlocked = !!(c.kneelThrowUnlocked || (c.skills && c.skills.kneelThrowUnlocked) || (c.kneelThrowProg || 0) >= 100);
  const focus = c.training === "fld" ? 3 : 0;   // '수비 / 어깨' 집중 훈련 선택 시 슬롯당 +3%
  return { prog: unlocked ? 100 : clamp(Math.floor(Number(c.kneelThrowProg) || 0), 0, 100), unlocked: unlocked, sessions: Math.max(0, Math.floor(Number(c.kneelTrainSessions) || 0)), gain: 10 + focus, focus: focus };
}
function careerKneelEarnSession(c, n) {
  if (!c) return;
  c.kneelTrainSessions = clamp(Math.floor(Number(c.kneelTrainSessions) || 0) + (n || 1), 0, 9);
}
// ── 25차 → 85차: 훈련 포인트(trainPts) 폐지 — 기존 호출 호환용 별칭 (모두 SP 기준) ──
function careerTrainPts(c) {
  c = c || career; if (!c) return 0;
  return Math.max(0, Math.floor(Number(c.sp) || 0));
}
function careerTrainEarnPt(c, n) {
  return careerSpEarn(c, n == null ? 1 : n, "compat");
}
function careerTrainPtsNote(pts) { return pts > 0 ? "경기 1판마다 +1 SP · 시즌 결산 등급 보너스" : "경기를 뛰면 +1 SP가 쌓여요"; }
// ── 29차: 커리어 투수 구종(arsenal) — 보유 목록 · 습득은 85차부터 스킬 트리 구종 노드로 통합 ──
const CAREER_PITCH_NAME = { four: "포심", two: "투심", slider: "슬라이더", curve: "커브", change: "체인지업", fork: "포크" };
function careerPitchArsenal(c) {
  c = c || career;
  if (!c || c.pos !== "P") return [];
  const ar = Array.isArray(c.arsenal) && c.arsenal.length ? c.arsenal : CAREER_PITCH_START_ARSENAL.slice();
  return CAREER_PITCH_ORDER.filter(function (k) { return ar.indexOf(k) >= 0; });
}
function careerPitchOwned(c, key) { return careerPitchArsenal(c).indexOf(key) >= 0; }
function careerPitchUnlock(c, key) {
  c = c || career;
  if (!c) return { ok: false, reason: "커리어가 없습니다" };
  const map = { two: "p_pitch_two", curve: "p_pitch_curve", slider: "p_pitch_slider", change: "p_pitch_change", fork: "p_pitch_fork", sweeper: "p_pitch_sweeper" };
  if (!map[key]) return { ok: false, reason: "알 수 없는 구종" };
  return careerSkillUnlock(c, map[key]);
}
function careerKneelTrain(c) {
  c = c || career; if (!c) return { ok: false, reason: "커리어 없음" };
  const r = careerSkillUnlock(c, "d_kneel");   // 85차: 스킬 트리 「앉아서 송구」 노드로 통합
  if (!r.ok) return r;
  if (!Array.isArray(c.badges)) c.badges = [];
  if (c.badges.indexOf("앉아서 송구 습득") < 0) c.badges.push("앉아서 송구 습득");
  if (typeof saveCareer === "function") saveCareer();
  return { ok: true, prog: 100, unlocked: true, sessions: 0, gain: 0, sp: c.sp };
}

// ── 51차 → 85차: 정밀(레이저) 송구 — 스킬 트리 「정밀 레이저 송구」 노드(d_laser)로 해금 ──
function careerPreciseState(c) {
  c = c || career;
  const need = CAREER_PRECISE_TRAIN_NEED;
  if (!c) return { league: null, train: 0, need: need, unlocked: false, canTrain: false, locked: true, reason: "커리어 없음", pct: 0 };
  const unlocked = !!c.preciseUnlocked;
  return { league: c.league || null, train: unlocked ? need : 0, need: need, unlocked: unlocked, mlb: c.league === "mlb", canTrain: false,
    locked: !unlocked, reason: unlocked ? "" : "스킬 트리 「정밀 레이저 송구」 노드로 해금하세요", pct: unlocked ? 100 : 0 };
}
function careerPreciseTrain(c) {
  c = c || career; if (!c) return { ok: false, reason: "커리어 없음" };
  const r = careerSkillUnlock(c, "d_laser");
  if (!r.ok) return r;
  if (!Array.isArray(c.badges)) c.badges = [];
  if (c.badges.indexOf("정밀 송구 해금") < 0) c.badges.push("정밀 송구 해금");
  if (typeof saveCareer === "function") saveCareer();
  return { ok: true, train: CAREER_PRECISE_TRAIN_NEED, need: CAREER_PRECISE_TRAIN_NEED, unlocked: true, pts: c.sp, cost: r.cost };
}

// ── 18차: 경기 후 짧은 인터뷰 선택지 (3지선다 → 인기·팀 케미·커뮤니티 여론 반응) ──
function careerMakeInterview(c, o, ctx) {
  if (!c || !o) return null;
  ctx = ctx || {};
  const isPost = !!ctx.isPost, key = !!ctx.isKey;
  // KBO는 핵심 경기·가을야구만 / 고교·MLB는 모든 경기(시즌 3~5경기)에서 인터뷰
  if (!isPost && c.league === "kbo" && !key) return null;
  if (o.seasonEnd || o.postseasonOver) return null;
  const win = o.result === "win" || o.result === "walkoff";
  const draw = o.result === "draw";
  const qs = isPost
    ? [win ? "가을야구 승리 소감 — 오늘 경기 어땠습니까?" : "가을야구 아쉬운 패배, 무엇이 부족했습니까?", "가을야구 무대, 팬들에게 한마디 부탁합니다."]
    : [win ? (ctx.keyTag ? ("'" + ctx.keyTag + "' 승리! 오늘 팀 분위기 어떻습니까?") : "오늘 승리 소감은?") : "아쉬운 패배였는데, 오늘 경기 어떻게 봤습니까?", "오늘 경기, 팬들에게 한마디 부탁합니다."];
  const q = qs[draw ? 1 : (win ? 0 : Math.floor(Math.random() * 2))];
  const choices = [
    { key: "team", label: "팀 퍼스트", text: "\"팀이 이기는 게 먼저입니다. 제 기록은 그다음이에요.\"", dPop: win ? 2 : 3, dChem: 6,
      head: "[인터뷰] " + c.name + " \"팀이 먼저\" — 팬들 \"주장감 있다\"", body: c.name + "이 '팀 퍼스트' 인터뷰로 덕담을 전했다. 동료들을 향한 신뢰가 돋보였다.", rcomments: ["이런 선수 최고", "팀 케미 좋아진다"] },
    { key: "swag", label: "패기 · 자신감", text: win ? "\"다음 경기도 이기겠습니다. 자신 있어요.\"" : "\"오늘은 운이 없었을 뿐입니다. 다음엔 다릅니다.\"", dPop: win ? 6 : 2, dChem: win ? 2 : 3,
      head: "[인터뷰] " + c.name + (win ? " \"다음 경기도 자신 있다\"" : " \"다음엔 다릅니다\""), body: (win ? "승리에도 물러서지 않는 자신감" : "패배에도 꺾이지 않는 패기") + "를 보이며 팬들의 기대감을 키웠다.", rcomments: win ? ["이 패기 좋다", "내일도 기대해"] : ["정신력 좋다", "다음 경기 믿는다"] },
    { key: "fun", label: "유쾌한 한마디", text: "\"오늘 밤은 치킨이 먼저죠. 팬들도 같이 드세요!\"", dPop: 4, dChem: 4,
      head: "[인터뷰] " + c.name + " \"오늘은 치킨 먼저\" — 팬들 웃음", body: "유쾌한 한마디에 인터뷰실이 웃음으로 가득 찼다. 팬들 반응도 뜨겁다.", rcomments: ["ㅋㅋㅋ 치킨 각", "유머 감각 좋네"] }
  ];
  return { q: q, choices: choices, answered: false, chosen: null, isPost: isPost, keyTag: ctx.keyTag || "",
    before: { popularity: c.popularity == null ? 50 : c.popularity, chemistry: c.chemistry == null ? 50 : c.chemistry } };
}
function careerInterviewAnswer(idx, out) {
  const c = career || S.career; const o = out || careerResult;
  if (!c || !o || !o.interview || o.interview.answered) return null;
  const iv = o.interview, ch = iv.choices[idx]; if (!ch) return null;
  const before = { popularity: c.popularity == null ? 50 : c.popularity, chemistry: c.chemistry == null ? 50 : c.chemistry };
  c.popularity = clamp(before.popularity + ch.dPop, 0, 100);
  c.chemistry = clamp(before.chemistry + ch.dChem, 0, 100);
  iv.answered = true; iv.chosen = idx;
  iv.result = { key: ch.key, label: ch.label, dPop: c.popularity - before.popularity, dChem: c.chemistry - before.chemistry, popularity: c.popularity, chemistry: c.chemistry, post: null };
  if (!c.interviews || typeof c.interviews !== "object") c.interviews = {};
  c.interviews[o.year || (c.year || 1) + (o.postseason ? "-post" : "")] = { key: ch.key, pop: c.popularity, chem: c.chemistry };
  const post = careerCommAdd(c, { src: "엠팍", tag: "인터뷰", title: ch.head, body: ch.body, comments: ch.rcomments.slice() });
  iv.result.post = post ? { title: post.title, comments: post.comments.slice() } : null;
  saveCareer();
  if (typeof playSound === "function") playSound("nice");
  return iv.result;
}
function hideCareerResult() { const el = document.getElementById("career-result"); if (el) el.classList.remove("show"); }
function showCareerResult() {
  const o = careerResult; if (!o) return;
  if (o.postseason) { showPostseasonResultCard(o); return; }   // 18차: 가을야구 경기 결과 카드
  const L = CAREER_LEAGUES[o.from];
  const $cr = (id) => document.getElementById(id);
  if (!$cr("career-result")) return;
  const se = !!o.seasonEnd;
  const clubName = careerClubName(o.seasonClub || o.club || (career && career.club));
  const cardEl = $cr("career-result").querySelector(".cr-card");
  if (cardEl && cardEl.classList) cardEl.classList.toggle("season", se);
  const hsSettled = (typeof careerHsSettledLabel === "function") ? careerHsSettledLabel(o.year || 1) : "";
  $cr("cr-league").textContent = o.from === "hs" ? (se ? hsSettled : ((typeof careerHsLabel === "function") ? careerHsLabel(career || S.career) : "고교")) : L.name;
  $cr("cr-player").textContent = o.pos + " " + o.name + " · " + clubName;
  $cr("cr-season").textContent = se ? (o.from === "hs" ? (hsSettled + " 결산") : ((o.year || 1) + "년차 결산")) : (o.from === "mlb" ? ("MLB " + o.games + "경기") : ((o.verdict === "promoted" || o.verdict === "stayed") ? (o.need + "/" + o.need + "경기 심사") : (o.games + "/" + o.need + "경기")));
  const resTitle = o.result === "walkoff" ? "🏆 끝내기 승리!" : o.result === "win" ? "🏆 경기 승리!" : o.result === "loss" ? "아쉬운 패배" : "무승부";
  let title = resTitle, tip = "", vcls = "", nextLabel = "다음 경기 ▶";
  if (se) {
    nextLabel = "다음 시즌 ▶";
    const stayName = o.from === "hs" ? "고교 3학년 재도전" : "KBO 리그 잔류";
    if (o.from === "hs" && o.verdict === "advance") {
      title = "🎓 고교 " + (o.nextGrade || Math.min(CAREER_HS_YEARS, (o.year || 1) + 1)) + "학년 진급!";
      tip = "고교 " + (o.year || 1) + "학년 시즌 결산 " + o.grade + "등급 · 스텟 성장 완료 — 고교 " + (o.nextGrade || 0) + "학년을 시작하세요. 고교는 이적 없음 · KBO 드래프트는 3학년 졸업 결산 때!";
      vcls = (o.grade === "S" || o.grade === "A") ? " good" : "";
    } else if (o.from === "hs" && o.verdict === "undrafted") {
      title = "😔 KBO 드래프트 미지명";
      const why = (!o.okOvr && !o.okStat) ? ("시즌 성적과 실력(OVR " + o.ovrAfter + " / " + o.ovrReq + ") 모두 기준 미달") : (!o.okOvr ? ("성적은 인상적이지만 실력(OVR " + o.ovrAfter + " / " + o.ovrReq + ") 미달") : ("실력(OVR " + o.ovrAfter + ")은 갖췄지만 시즌 성적 미달"));
      tip = "고교 3학년 졸업 — " + why + ". 현 소속 고교에서 드래프트 재도전 시즌을 뛸 수 있습니다.";
      vcls = " bad";
    } else if (o.verdict === "promoted") {
      if (o.from === "hs") { title = "🎉 KBO 드래프트 지명!"; tip = "고교 3학년 졸업 시즌 — 성적과 실력(OVR " + o.ovrAfter + " ≥ " + o.ovrReq + ")을 모두 인정받았습니다! 아래에서 KBO 입단 구단을 선택하세요."; }
      else { title = "🎉 MLB 영입 오퍼 도착!"; tip = "KBO " + (o.kboNo || 0) + "시즌 · OVR " + o.ovrAfter + " ≥ " + o.ovrReq + " · " + o.grade + "등급 — MLB 구단이 모두 인정했습니다! 아래에서 입단할 MLB 구단을 선택하세요."; }
      vcls = " good";
    } else if (o.verdict === "stay-ovr" || o.verdict === "stay-stat" || o.verdict === "stay-years" || o.verdict === "stay-grade" || o.verdict === "stay-both") {
      title = o.from === "hs" ? "드래프트 미지명" : "MLB 영입 오퍼 없음";
      if (o.from === "hs") {
        tip = (!o.okOvr && !o.okStat) ? ("시즌 성적과 실력(OVR " + o.ovrAfter + " / " + o.ovrReq + ") 모두 기준 미달 — 고교야구 잔류")
          : (!o.okOvr ? ("성적은 인상적이지만 스카우트 평가 실력 부족(OVR " + o.ovrAfter + " / " + o.ovrReq + ") — 고교야구 잔류") : "실력(OVR " + o.ovrAfter + ")은 갖췄지만 시즌 성적 미달 — 고교야구 잔류");
      } else {
        const _why = (o.mlbReasons && o.mlbReasons.length) ? o.mlbReasons.join(" · ") : "포스팅 조건 미달";
        tip = "포스팅 불발 — " + _why + " · KBO 잔류";
      }
      vcls = " bad";
    } else if (o.verdict === "goal") {
      tip = "🏆 " + (o.goalsNew || []).join(" · ") + " 달성! · " + (o.year || 1) + "년차 결산 " + o.grade + "등급"; vcls = " good";
    } else {
      tip = "MLB 도전 계속 — " + (o.year || 1) + "년차 결산 · 목표: MLB 올스타 · 골드글러브";
    }
  } else if (o.verdict === "goal") {
    tip = "🏆 " + o.goalsNew.join(" · ") + " 달성!"; vcls = " good";
  } else if (o.verdict === "mlb") {
    tip = "MLB 도전 계속 — 목표: MLB 올스타 · 골드글러브";
  } else if (o.verdict === "postseason" && o.postseasonStart) {
    // 18차: KBO 144경기 정규시즌 종료 — 5위 안에 들어 가을야구 진출
    const pi = o.postseasonInfo || {};
    const sh = pi.series ? (pi.series.short + " " + pi.series.gameNo + "차전 vs " + careerClubShort(pi.series.oppId) + " (" + pi.series.oppSeed + "위) · " + pi.series.best + "승 선착") : "";
    title = "🔥 정규시즌 " + o.regularRank + "위 — 가을야구 진출!";
    tip = "144경기 정규시즌 " + (o.regularRecord || "") + " · " + o.regularRank + "위로 상위 5팀 가을야구 진출! 첫 상대: " + sh + (pi.log && pi.log.length ? (" · " + pi.log.join(" / ")) : "");
    vcls = " good"; nextLabel = "🔥 가을야구 시작 ▶";
  } else {
    tip = L.goal + " 심사까지 " + o.left + "경기 남음";
    if (o.keyGame) { title = (o.result === "win" || o.result === "walkoff") ? "⭐ 핵심 경기 승리!" : (o.result === "loss" ? "아쉬운 패배" : "무승부"); if (o.keyTag) tip = "⭐ " + o.keyTag + " · " + tip; }
  }
  if (se && o.chosen) {
    tip = (o.chosen.promoted ? "🎉 " : (o.chosen.kind === "advance" ? (o.chosen.retry ? "🔁 " : "🎓 ") : (o.chosen.moved ? "🔁 " : "🏠 "))) + o.chosen.text + (o.chosen.promoted ? " — 새 리그에서 다음 시즌을 시작하세요!" : " — 다음 시즌을 시작하세요.");
  } else if (se && !o.settleOnly) {
    if (o.regularRank != null && o.from === "kbo") tip = "정규시즌 " + o.regularRank + "위 (" + (o.regularRecord || "") + ") · " + tip;
    if (o.ringBonus > 0) tip += " · 🏆 우승 반지 가산점 OVR +" + o.ringBonus;
    if (o.intlBonus > 0) tip += " · 🌍 국제대회 포스팅 가산점 OVR +" + o.intlBonus;
  }
  if (se && o.postseasonSummary) {
    const psx = o.postseasonSummary;
    tip = (psx.champ ? "🏆 한국시리즈 우승 (" + (psx.log && psx.log.length ? psx.log[psx.log.length - 1] : "") + ") · " : ((psx.stage || "가을야구") + " 탈락 · ")) + tip;
  }
  // 68차: 시즌 결산 안내문 — KBO 2년차 벌크업 / 30세+ 에이징 커브 (스텟 델타는 아래 cr-growth 칸에 그대로 표시)
  if (se && o.bulkUp) tip += " · 💪 KBO 2년차 피지컬 완성! 근육이 붙으며 전 능력치가 크게 올랐습니다.";
  if (se && o.aging) tip += " · ⏳ 에이징 커브 (" + o.aging.age + "세) — 전성기를 지나 전체 능력치가 하락했습니다.";
  $cr("cr-title").textContent = title;
  $cr("cr-score").textContent = o.settleOnly
    ? ("정규시즌 " + (o.regularRank != null ? o.regularRank + "위" : "—") + " · " + (o.regularRecord || "—") + (o.postseasonSummary ? (" · " + (o.postseasonSummary.champ ? "🏆 한국시리즈 우승" : ((o.postseasonSummary.stage || "") + " 탈락"))) : ""))
    : (typeof TEAMS !== "undefined" ? (TEAMS.home.name + " " + S.runs.home + " : " + S.runs.away + " " + TEAMS.away.name) : `LIONS ${S.runs.home} : ${S.runs.away} EAGLES`);
  const hbR = (!o.isP && o.bat) ? o.bat : null;   // 7차: 하이라이트 경기 내 타격 성적
  if ($cr("cr-game-cap")) $cr("cr-game-cap").textContent = o.isP ? "이번 경기 투구" : (hbR ? "이번 경기 수비 · 타격" : "이번 경기 수비");
  const gsR = o.gs || zeroCareerStats();   // 6차: 저장된 대기 결과에 경기 기록이 없어도 안전하게
  const items = o.isP
    ? [["이닝", careerIp(gsR)], ["실점", gsR.runs], ["피안타", gsR.hits], ["탈삼진", gsR.k], ["승리", gsR.wins ? "승" : "—"]].concat(gsR.sv ? [["세이브", "✔"]] : []).concat(gsR.hld ? [["홀드", "✔"]] : [])
    : [["처리", gsR.po + "/" + gsR.a], ["실책", gsR.errors], ["병살", gsR.dp], ["호수비", gsR.great], ["도루저지", gsR.stealsCaught], ["보살", gsR.ofAssist]];
  const gg = $cr("cr-game-grid");
  gg.style.gridTemplateColumns = "repeat(" + items.length + ", minmax(0, 1fr))";
  gg.innerHTML = items.map((it) => `<div class="cg-item"><span>${it[0]}</span><b>${it[1]}</b></div>`).join("");
  const blEl = $cr("cr-bat-line");   // 7차: 내 타격 스트립 (타수·안타·홈런·타점·볼넷·삼진 + 시즌 타율)
  if (blEl) {
    if (hbR) {
      blEl.classList.remove("hidden");
      const bits = [hbR.ab + "타수 " + hbR.h + "안타"];
      if (hbR.hr) bits.push(hbR.hr + "홈런");
      if (hbR.b2) bits.push("2루타 " + hbR.b2);
      if (hbR.b3) bits.push("3루타 " + hbR.b3);
      if (hbR.rbi) bits.push(hbR.rbi + "타점");
      if (hbR.bb) bits.push(hbR.bb + "볼넷");
      if (hbR.so) bits.push(hbR.so + "삼진");
      const cNow = career || S.career;
      const sNow = (!se && cNow && cNow.season) ? cNow.season : null;
      const sTxt = (sNow && (sNow.ab || 0) > 0) ? `<span class="bl-season">시즌 타율 <b>${((sNow.h || 0) / sNow.ab).toFixed(3).replace(/^0/, "")}</b> · ${sNow.hr || 0}홈런 ${sNow.rbi || 0}타점</span>` : "";
      blEl.innerHTML = `<span class="bl-tag">⚾ 내 타격</span><span class="bl-main">${bits.join(" · ")}</span>${sTxt}`;
    } else { blEl.classList.add("hidden"); blEl.innerHTML = ""; }
  }
  // ── 시즌 결산: 등급 배지 + 스텟 성장 내역 ──
  const evEl = $cr("cr-eval");
  if (evEl) {
    evEl.classList.toggle("hidden", !se);
    if (se) {
      const gEl = $cr("cr-grade");
      if (gEl) { gEl.textContent = o.grade; gEl.className = "cr-grade " + careerGradeClass(o.grade); }
      const et = $cr("cr-eval-title");
      if (et) et.innerHTML = (o.from === "hs" ? (hsSettled + " 결산 평가") : ((o.year || 1) + "년차 결산 평가")) + " <b>" + o.grade + "등급</b> · " + o.score + "점";
      const es = $cr("cr-eval-sub");
      if (es) es.textContent = L.name + " · " + clubName + " · OVR " + o.ovrBefore + " → " + o.ovrAfter + " (" + (o.ovrGrade || careerOvrGrade(o.ovrAfter)) + ") · " + (o.detail || "") + ((o.training && o.training !== "none" && !o.growthFrozen) ? (" · 집중 훈련 " + (o.trainingName || "") + " 보너스 반영") : "");
      const awEl = $cr("cr-awards");   // 90차(v0.87): 시즌 어워드 황금 트로피 배너
      if (awEl) {
        const aws = Array.isArray(o.awards) ? o.awards : [];
        awEl.classList.toggle("hidden", !aws.length);
        if (aws.length) {
          const tot = aws.reduce(function (n, a) { return n + (Number(a.bonusSp) || 0); }, 0);
          awEl.innerHTML = `<div class="cr-aw-head"><span>🏆 시즌 어워드 수상!</span><em class="cr-aw-total">+${tot} SP</em></div>` +
            `<div class="cr-aw-list">` + aws.map(function (a) {
              const d = CAREER_AWARDS[a.id] || a;
              return `<div class="cr-aw-item${d.mvp ? " mvp" : ""}" data-award="${commEsc(a.id)}"><span class="cr-aw-ico">${d.icon || "🏆"}</span><span class="cr-aw-txt"><b>${commEsc(a.name || d.name || "")}</b><small>${commEsc(a.statText || "")}</small></span><em class="cr-aw-sp">+${Number(a.bonusSp) || 0} SP</em></div>`;
            }).join("") + `</div>`;
        } else awEl.innerHTML = "";
      }
      const gr = $cr("cr-growth");
      if (gr) gr.innerHTML = careerStatKeys(o.pos).map((k) => {
        const g = (o.growth && o.growth[k]) || { before: 0, after: 0, delta: 0 };
        const cls = g.delta > 0 ? "up" : g.delta < 0 ? "dn" : "zero";
        const sign = g.delta > 0 ? "+" + g.delta : (g.delta < 0 ? String(g.delta) : "±0");
        const bm = g.bonus ? `<sup class="gb" title="집중 훈련 보너스 +${g.bonus}">★</sup>` : "";
        return `<div class="cr-gcell${g.bonus ? " with-bonus" : ""}"><span class="gk">${CAREER_STAT_LABEL[k]}</span><span class="gv">${g.before}<i>→</i>${g.after}<em class="${cls}">${sign}${bm}</em></span></div>`;
      }).join("");
    }
  }
  // ── 클럽 선택 (잔류 / 이적 / 상위 리그 입단) ──
  const clEl = $cr("cr-club");
  if (clEl) {
    const showClub = !!(se && Array.isArray(o.offers) && (o.offers.length || o.stayOption));
    clEl.classList.toggle("hidden", !showClub);
    if (showClub) {
      const tl = $cr("cr-club-title"), listEl = $cr("cr-club-list");
      if (o.chosen) {
        const cDone = o.chosen.promoted ? "입단 완료" : (o.chosen.kind === "advance" ? (o.chosen.retry ? "재도전 시작" : "진급 완료") : (o.chosen.moved ? "이적 완료" : "재계약(잔류) 확정"));
        if (tl) tl.textContent = cDone;
        if (listEl) listEl.innerHTML = `<div class="club-done">${o.chosen.promoted ? "🎉 " : (o.chosen.kind === "advance" ? (o.chosen.retry ? "🔁 " : "🎓 ") : (o.chosen.moved ? "🔁 " : "🏠 "))}${commEsc(o.chosen.text)}</div>`;
      } else {
        if (tl) tl.textContent = careerClubTitleText(o);
        if (listEl) {
          listEl.innerHTML = careerClubOptionsHtml(o);
          listEl.querySelectorAll(".club-opt").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); careerClubPickFromResult(b.dataset.club); }));
        }
      }
    }
  }
  if (o.sp && o.sp.gained > 0) tip += " · 🌳 스킬 포인트 +" + o.sp.gained + " (보유 " + o.sp.after + ")";
  if (se && o.spGrade && o.spGrade.gained > 0) tip += " · 🌳 " + o.grade + "등급 결산 스킬 포인트 +" + o.spGrade.gained;
  if (se && o.chosen && o.chosen.promoteSp > 0) tip += " · 🌳 승급 스킬 포인트 +" + o.chosen.promoteSp;
  if (se && o.awardSp > 0) tip += " · 🏆 시즌 어워드 보너스 스킬 포인트 +" + o.awardSp;
  if (o.newMessage) tip += " · 💬 " + o.newMessage.from + "에게서 새 메시지 — 허브 💬 메시지";
  $cr("cr-verdict").textContent = tip; $cr("cr-verdict").className = "cr-verdict" + vcls;
  // 30차: 시즌 결산 병역 이행 선택지 (고3 졸업 이후 KBO/성인 나이≥19 미필)
  { const w = $cr("cr-mil-wrap"); if (w) {
      w.innerHTML = (typeof careerMilSettleHtml === "function") ? careerMilSettleHtml(career || S.career, "cr", se) : "";
      w.querySelectorAll(".hbm-btn").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); if (b.disabled) return; careerMilSettleAct(b.dataset.milSettle, "cr"); }));
    } }
  const rq = $cr("cr-reqs");
  if (o.reqs) rq.innerHTML = o.reqs.map(reqRowHtml).join("");
  else if (o.goals) rq.innerHTML = o.goals.map((gl) => `<div class="cs-goal${gl.got ? " done" : ""}"><div class="cs-goal-head"><span>${gl.name}${gl.got ? " 🏆" : ""}</span><em>${gl.got ? "달성!" : (Math.min(o.games || 0, gl.gamesMin) + "/" + gl.gamesMin + "경기 · 진행")}</em></div>${gl.reqs.map(reqRowHtml).join("")}</div>`).join("");
  else rq.innerHTML = "";
  renderCareerInterview(o);   // 18차: 경기 후 인터뷰 3지선다
  const nb = $cr("cr-next-btn");
  nb.textContent = nextLabel;
  nb.style.display = (se && !o.chosen) ? "none" : "";
  $cr("career-result").classList.add("show");
}

// ── 18차: 가을야구 결과 카드 (같은 #career-result DOM 재사용) ──
function showPostseasonResultCard(o) {
  const $cr = (id) => document.getElementById(id);
  const root = $cr("career-result"); if (!root) return;
  const c = career || S.career;
  const cardEl = root.querySelector(".cr-card"); if (cardEl && cardEl.classList) cardEl.classList.remove("season");
  const myW = o.myW || 0, oppW = o.oppW || 0;
  $cr("cr-league").textContent = "🔥 가을야구";
  $cr("cr-player").textContent = o.pos + " " + o.name + " · " + careerClubName(o.club);
  $cr("cr-season").textContent = o.short + " " + o.gameNo + "차전 · 시리즈 " + myW + "–" + oppW;
  let title, tip, vcls = " good";
  if (o.draw) {
    title = "무승부 — 재경기"; vcls = "";
    tip = o.short + " " + o.gameNo + "차전 무승부 · 승패 없이 같은 차전을 다시 칩니다. (시리즈 " + myW + "–" + oppW + " · " + o.best + "승 선착)";
  } else if (o.champ) {
    title = "🏆 한국시리즈 우승!!";
    tip = "한국시리즈 " + myW + "승 " + oppW + "패 — " + careerClubName(o.club) + "가 정상에 올랐습니다! 🏆 우승 반지 " + ((c && c.rings) ? c.rings.length : 1) + "개 획득 · 커뮤니티 폭발 · MLB 포스팅 가산점 +" + careerRingBonus(c);
  } else if (o.seriesOver && o.seriesWon) {
    title = "🎉 " + o.short + " 통과!";
    tip = o.short + " " + myW + "승 " + oppW + "패 → " + (o.nextSeries ? (o.nextSeries.name + " 진출! 다음 상대 " + careerClubShort(o.nextSeries.oppId) + " (" + o.nextSeries.oppSeed + "위) · " + o.nextSeries.best + "승 선착") : "다음 라운드 진출!");
  } else if (o.eliminated) {
    title = "😢 가을야구 탈락"; vcls = " bad";
    tip = o.short + " " + myW + "승 " + oppW + "패 — 가을야구가 여기서 끝났습니다. [📊 시즌 결산]으로 정규시즌 평가를 받으세요.";
  } else if (o.result === "win" || o.result === "walkoff") {
    title = "🏆 가을야구 승리!";
    tip = o.short + " " + o.gameNo + "차전 승리! 시리즈 " + myW + "–" + oppW + " · " + o.best + "승 선착 필요" + (o.nextSeries ? " · 다음 상대 " + careerClubShort(o.nextSeries.oppId) : "");
  } else {
    title = "아쉬운 패배"; vcls = " bad";
    tip = o.short + " " + o.gameNo + "차전 패배 — 시리즈 " + myW + "–" + oppW + " · " + o.best + "승 선착 필요";
  }
  $cr("cr-title").textContent = title;
  $cr("cr-score").textContent = (typeof TEAMS !== "undefined" ? (TEAMS.home.name + " " + S.runs.home + " : " + S.runs.away + " " + TEAMS.away.name) : "");
  const hbR = (!o.isP && o.bat) ? o.bat : null;
  if ($cr("cr-game-cap")) $cr("cr-game-cap").textContent = o.isP ? "이번 경기 투구" : (hbR ? "이번 경기 수비 · 타격" : "이번 경기 수비");
  const gsR = o.gs || zeroCareerStats();
  const items = o.isP
    ? [["이닝", careerIp(gsR)], ["실점", gsR.runs], ["피안타", gsR.hits], ["탈삼진", gsR.k], ["승리", gsR.wins ? "승" : "—"]].concat(gsR.sv ? [["세이브", "✔"]] : []).concat(gsR.hld ? [["홀드", "✔"]] : [])
    : [["처리", gsR.po + "/" + gsR.a], ["실책", gsR.errors], ["병살", gsR.dp], ["호수비", gsR.great], ["도루저지", gsR.stealsCaught], ["보살", gsR.ofAssist]];
  const gg = $cr("cr-game-grid");
  gg.style.gridTemplateColumns = "repeat(" + items.length + ", minmax(0, 1fr))";
  gg.innerHTML = items.map((it) => `<div class="cg-item"><span>${it[0]}</span><b>${it[1]}</b></div>`).join("");
  const blEl = $cr("cr-bat-line");
  if (blEl) {
    if (hbR) {
      blEl.classList.remove("hidden");
      const bits = [hbR.ab + "타수 " + hbR.h + "안타"];
      if (hbR.hr) bits.push(hbR.hr + "홈런");
      if (hbR.b2) bits.push("2루타 " + hbR.b2);
      if (hbR.b3) bits.push("3루타 " + hbR.b3);
      if (hbR.rbi) bits.push(hbR.rbi + "타점");
      if (hbR.bb) bits.push(hbR.bb + "볼넷");
      if (hbR.so) bits.push(hbR.so + "삼진");
      const psTxt = (c && c.postStats && (c.postStats.ab || 0) > 0) ? `<span class="bl-season">가을야구 타율 <b>${((c.postStats.h || 0) / c.postStats.ab).toFixed(3).replace(/^0/, "")}</b> · ${c.postStats.hr || 0}홈런 ${c.postStats.rbi || 0}타점</span>` : "";
      blEl.innerHTML = `<span class="bl-tag">⚾ 내 타격</span><span class="bl-main">${bits.join(" · ")}</span>${psTxt}`;
    } else { blEl.classList.add("hidden"); blEl.innerHTML = ""; }
  }
  const evEl = $cr("cr-eval"); if (evEl) evEl.classList.add("hidden");
  { const awEl = $cr("cr-awards"); if (awEl) { awEl.classList.add("hidden"); awEl.innerHTML = ""; } }   // 90차: 가을야구 카드에서는 시즌 어워드 배너 숨김
  const clEl = $cr("cr-club"); if (clEl) clEl.classList.add("hidden");
  { const w = $cr("cr-mil-wrap"); if (w) w.innerHTML = ""; }
  if (o.sp && o.sp.gained > 0) tip += " · 🌳 스킬 포인트 +" + o.sp.gained + " (보유 " + o.sp.after + ")";
  if (o.newMessage) tip += " · 💬 " + o.newMessage.from + "에게서 새 메시지 — 허브 💬 메시지";
  $cr("cr-verdict").textContent = tip; $cr("cr-verdict").className = "cr-verdict" + vcls;
  const rq = $cr("cr-reqs");
  rq.innerHTML = (o.seriesLog || []).map((t) => `<div class="ps-logrow">${commEsc(t)}</div>`).join("");
  renderCareerInterview(o);
  const nb = $cr("cr-next-btn");
  nb.textContent = o.postseasonOver ? "📊 시즌 결산 ▶" : (o.draw ? "🔁 재경기 ▶" : "다음 가을야구 경기 ▶");
  nb.style.display = "";
  root.classList.add("show");
}

// ── 18차: 경기 후 인터뷰 블록 렌더 ──
function renderCareerInterview(o) {
  const box = document.getElementById("cr-interview"); if (!box) return;
  const iv = o && o.interview;
  if (!iv) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  box.classList.remove("hidden");
  if (!iv.answered) {
    box.innerHTML = `<div class="ci-head">🎤 경기 후 인터뷰</div><div class="ci-q">${commEsc(iv.q)}</div><div class="ci-opts">` +
      iv.choices.map((ch, i) => `<button class="ci-opt" data-ci="${i}" type="button"><b>${commEsc(ch.label)}</b><span>${commEsc(ch.text)}</span></button>`).join("") + `</div>`;
    box.querySelectorAll(".ci-opt").forEach((b) => { b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); careerInterviewAnswer(Number(b.dataset.ci), o); showCareerResult(); }); });
  } else {
    const ch = iv.choices[iv.chosen] || null, rs = iv.result || {};
    box.innerHTML = `<div class="ci-head">🎤 경기 후 인터뷰</div><div class="ci-q">${commEsc(iv.q)}</div>` +
      `<div class="ci-done"><b>${commEsc(ch ? ch.label : "")}</b><span>${commEsc(ch ? ch.text : "")}</span></div>` +
      `<div class="ci-eff"><span>🔥 인기 <b>${iv.before ? iv.before.popularity : "—"} → ${rs.popularity != null ? rs.popularity : "—"}</b> (+${rs.dPop || 0})</span><span>🤝 팀 케미 <b>${iv.before ? iv.before.chemistry : "—"} → ${rs.chemistry != null ? rs.chemistry : "—"}</b> (+${rs.dChem || 0})</span></div>` +
      `<div class="ci-react">💬 ${commEsc(ch ? (ch.rcomments || []).join(" · ") : "")}${rs.post ? " — " + commEsc(rs.post.title) : ""}</div>`;
  }
}

// ═════════════════════════════════════════════════════════════
// 20차: 실시간 스텟 XP 성장 (MLB The Show RTTS Dynamic Progression 스타일)
//   · 커리어 모드(S.careerOn) 전용 — '바로 한 판'은 표시·변경 0
//   · 이벤트마다 스텟별 XP 게이지(0~100)가 누적되고, 100 도달 시 해당 스텟 +1 (상한 99 · 하한 30)
//   · 게이지는 커리어 세이브(c.xp)에 localStorage로 유지
// ═════════════════════════════════════════════════════════════
const CAREER_XP_LABEL = { eye: "선구안", con: "컨택", pow: "파워", spd: "주력", fld: "수비", arm: "어깨", ctl: "제구", brk: "구위", vel: "구속", sta: "스태미나" };
const CAREER_XP_EVENTS = {
  // 타격
  take_ball: [["eye", 6]],                 // 볼을 침착하게 지켜봄 → 선구안↑
  chase_ball: [["eye", -5]],               // 볼에 헛스윙/스윙 → 선구안 소폭↓
  swing_miss: [["eye", -2], ["con", -1]],
  foul_cut: [["eye", 4], ["con", 6]],      // 스트라이크 파울 커트 → 선구안·컨택↑
  perfect_contact: [["con", 9]],           // PERFECT 정타 → 컨택↑
  great_contact: [["con", 6]],
  good_contact: [["con", 4]],
  out_contact: [["con", 1]],
  sac_fly: [["con", 2], ["pow", 1]],
  single: [["con", 5], ["pow", 2], ["spd", 3]],      // 안타(내야 안타 포함) → 컨택·파워·주력↑
  double: [["con", 5], ["pow", 5], ["spd", 5]],      // 추가 진루 → 주력↑
  triple: [["con", 5], ["pow", 4], ["spd", 9]],
  hr: [["pow", 14], ["con", 3]],           // 홈런 → 파워↑↑
  walk: [["eye", 10]],                     // 볼넷 → 선구안↑↑
  strikeout: [["eye", -4], ["con", -4]],   // 삼진 → 선구안·컨택 소폭↓
  // 수비
  catch_out: [["fld", 6]],                 // 일반 아웃/포구 → 수비↑
  dp_play: [["fld", 8], ["arm", 6]],       // 병살/피벗 → 수비·어깨↑
  dive_great: [["fld", 13]],               // 다이빙 호수비 → 수비↑↑
  laser_throw: [["arm", 12]],              // 완벽 조준 레이저 송구 → 어깨↑↑
  good_throw: [["arm", 4]],
  of_assist: [["arm", 10], ["fld", 2]],
  steal_caught: [["arm", 7], ["fld", 2]],
  throw_error: [["fld", -5], ["arm", -6]], // 악송구/실책 → 수비·어깨 소폭↓
  error_drop: [["fld", -7]],
  // 투구(투수 커리어)
  pitch_strike: [["ctl", 3]],              // 스트라이크 → 제구↑
  pitch_ball: [["ctl", -1]],
  pitch_k: [["ctl", 8], ["brk", 10]],      // 22차: 삼진 → 제구▲▲ · 구위▲▲
  pitch_sign: [["ctl", 5]],                // 22차: 포수 사인 일치 + 코스 완벽 → 제구↑
  pitch_course: [["ctl", 3]],              // 22차: 포수 미트에 코스 완벽 → 제구↑
  pitch_walk: [["ctl", -7]],               // 볼넷 → 제구 소폭↓
  pitch_homerun: [["ctl", -8]],            // 피홈런 → 제구 소폭↓
  pitch_save: [["ctl", 9], ["sta", 5]],    // 75차: 세이브 → 제구·체력↑
  pitch_hold: [["ctl", 6], ["sta", 4]]     // 75차: 홀드 → 제구·체력↑
};
let careerXpLog = [];
function careerXpGauge(c, key) { return clamp(Math.floor(Number(c && c.xp && c.xp[key]) || 0), 0, 99); }
function careerXpGrant(c, key, delta) {
  if (!c || !c.stats || c.stats[key] == null) return null;
  if (!c.xp || typeof c.xp !== "object") c.xp = {};
  const before = clamp(Math.floor(Number(c.xp[key]) || 0), 0, 99);
  const statBefore = clamp(Math.floor(Number(c.stats[key]) || 60), CAREER_STAT_MIN, CAREER_STAT_MAX);
  let g = before + delta, stat = statBefore, lv = 0;
  if (delta > 0) {
    while (g >= 100) { if (stat < CAREER_STAT_MAX) { stat++; lv++; g -= 100; } else { g = 0; break; } }
  } else if (delta < 0) {
    while (g < 0) { if (stat > CAREER_STAT_MIN) { stat--; lv--; g += 100; } else { g = 0; break; } }
  }
  g = clamp(g, 0, 99);
  c.xp[key] = g; c.stats[key] = clamp(stat, CAREER_STAT_MIN, CAREER_STAT_MAX);
  return { key: key, label: CAREER_XP_LABEL[key] || key, delta: delta, gauge: g, gaugeBefore: before, stat: stat, statBefore: statBefore, leveled: lv !== 0, lv: lv };
}
function careerXpToastHtml(items) {
  return items.map(function (it) {
    const pos = it.delta >= 0, arrow = pos ? (Math.abs(it.delta) >= 8 ? "▲▲" : "▲") : (Math.abs(it.delta) >= 8 ? "▼▼" : "▼");
    const lv = it.leveled ? `<em class="xp-lv">${it.lv > 0 ? "스텟 +1!" : "스텟 -1"}</em>` : "";
    return `<span class="xp-it ${pos ? "pos" : "neg"}"><b class="xp-sign">${pos ? "+" : "−"}</b> ${commEsc(it.label)} ${arrow}${lv}</span>`;
  }).join("");
}
function careerXpShowToast(items) {
  if (typeof document === "undefined" || !document || !items || !items.length) return;
  const box = document.getElementById("xp-toasts"); if (!box) return;
  const el = document.createElement("div");
  el.className = "xp-toast";
  el.dataset.ev = items.map(function (it) { return it.key; }).join(",");
  el.innerHTML = careerXpToastHtml(items);
  box.appendChild(el);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(function () { el.classList.add("show"); });
  else el.classList.add("show");
  setTimeout(function () { el.classList.remove("show"); }, 1250);
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1700);
}
function careerXpEvent(ev, note) {
  if (!(typeof S !== "undefined" && S.careerOn && S.career && S.career.stats)) return null;   // 커리어 모드 전용
  const defs = CAREER_XP_EVENTS[ev]; if (!defs) return null;
  const c = S.career; if (!c.xp || typeof c.xp !== "object") c.xp = {};
  const items = [];
  for (let i = 0; i < defs.length; i++) {
    const key = defs[i][0]; if (c.stats[key] == null) continue;
    const it = careerXpGrant(c, key, defs[i][1]); if (it) items.push(it);
  }
  if (!items.length) return null;
  if (typeof saveCareer === "function") saveCareer();
  careerXpLog.push({ ev: ev, items: items, t: (typeof S.t === "number" ? Math.round(S.t * 100) / 100 : 0) });
  if (careerXpLog.length > 40) careerXpLog.shift();
  careerXpShowToast(items);
  return items;
}
// 시즌 성적 요약 — 라이브 시뮬 티커·테스트용 (야수: AVG·OPS·HR·RBI·H/AB · 투수: ERA·W-L·SO·IP)
function careerSeasonSummary(c) {
  const s = (c && c.season) || zeroCareerStats();
  const ab = s.ab || 0, h = s.h || 0, bb = s.bb || 0;
  const tb = h + (s.b2 || 0) + 2 * (s.b3 || 0) + 3 * (s.hr || 0);
  const avg = ab > 0 ? h / ab : 0;
  const obp = (ab + bb) > 0 ? (h + bb) / (ab + bb) : 0;
  const slg = ab > 0 ? tb / ab : 0;
  const outs = s.outs || 0;
  const era = outs > 0 ? (s.runs || 0) * 27 / outs : 0;
  const ip = outs / 3;
  const fmt3 = function (v) { const t = v.toFixed(3); return t.replace(/^0/, ""); };
  const fmt2 = function (v) { return v.toFixed(2); };
  return {
    ab: ab, h: h, hr: s.hr || 0, rbi: s.rbi || 0, bb: bb, so: s.so || 0,
    avg: avg, ops: obp + slg, avgText: ab > 0 ? fmt3(avg) : ".000", opsText: ab > 0 ? fmt3(obp + slg) : ".000",
    g: s.games || 0, outs: outs, ip: ip, ipText: (Math.floor(ip) + "." + (outs % 3)) + "이닝", era: era, eraText: outs > 0 ? fmt2(era) : "—",
    w: s.wins || 0, l: s.losses || 0, k: s.k || 0, runs: s.runs || 0, hits: s.hits || 0, sv: s.sv || 0, hld: s.hld || 0
  };
}
