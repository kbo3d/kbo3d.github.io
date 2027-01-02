/**
 * engine/career-sim.js — 커리어 리그 시뮬레이션: 팀 오브젝트 생성(KBO 실제 로스터·MLB·고교), 투수 이름 순환,
 *   스타 스텟 보정, 시즌·순위 시뮬레이션, 연봉/계약 조건, 커뮤니티 의견
 *   · 주요 진입점: careerTeamObject/careerApplyTeamsForMatch · quickApplyPitcherNames/careerApplyPitcherNames ·
 *     careerStarPitchKmh/careerStarPitchScalars/careerStarBatScalars · careerBuildSeason/careerEnsureSeason/
 *     careerSimLeagueRound/careerStandingsView · careerTermsFor · careerCommAdd/careerCommOpinion
 * · 의존성: data/teams-world.js, data/kbo-rosters.js, ui/career-core.js.
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// 27차(v0.25): 2026 컨센서스 OVR 기반 팀 전력 + 매 시즌 동적 팀 전력 공식 (고정 승률 폐지)
//   · careerClubBaseOvr(clubId) = 2026 실제 소속 핵심 선수(finalOvr) 평균 (KIA 70.79 · 삼성 70.27 · 두산 69.15 · KT 69.07 · SSG 65.85 · LG 63.88 · 한화 63.71 · NC 63.64 · 롯데 63.57 · 키움 63.08)
//   · seasonScore(clubId, year) = base + gaussian(hash(clubId, year)) * 4.5 — 정규시즌 내내 그 해의 팀 컨디션 유지, 새 해가 되면 다시 굴러감
//   · p(A승) = 1 / (1 + 10^(-(scoreA - scoreB) / 16)) (Bradley-Terry/Elo형 · 1 OVR ≈ 승률 +3.6%p), 정규시즌 무승부 5.5% 별도
//   · 유저 개인 보정 careerKboUserBoost(c): OVR 60 → 0 · 70 → +3.2 · 80 → +6.4 · 90+ → +9 (신인 60~65 는 영향 작음, 80+ 에이스급이면 팀을 끌어올림)
// ═════════════════════════════════════════════════════════════
const CAREER_KBO_SEASON_SIGMA = 4.5;
const CAREER_KBO_WIN_DIV = 16;
const CAREER_KBO_DRAW_P = 0.055;
const CAREER_KBO_USER_SLOPE = 0.32, CAREER_KBO_USER_MIN = -3, CAREER_KBO_USER_MAX = 9;
let careerClubBaseOvrCache = null;
function careerClubBaseOvr(clubId) {
  if (!careerClubBaseOvrCache) careerClubBaseOvrCache = {};
  if (careerClubBaseOvrCache[clubId] != null) return careerClubBaseOvrCache[clubId];
  const r = (typeof KBO_ROSTERS !== "undefined") ? KBO_ROSTERS[clubId] : null;
  let sum = 0, n = 0;
  if (r) {
    const add = function (p) {
      if (!p || p.fill) return;
      const v = (p.finalOvr != null) ? Number(p.finalOvr) : (p.ovr != null ? Number(p.ovr) : null);
      if (v != null && isFinite(v)) { sum += v; n++; }
    };
    (r.lineupObj || []).forEach(add);
    (r.benchObj || []).forEach(add);
    (r.pitchers || []).forEach(add);
  }
  let base = n ? (sum / n) : ((typeof KBO_CLUB_STRENGTH !== "undefined" && KBO_CLUB_STRENGTH[clubId] != null) ? Number(KBO_CLUB_STRENGTH[clubId]) : 60);
  careerClubBaseOvrCache[clubId] = base;
  return base;
}
function careerGaussFromHash(h1, h2) {   // 결정론적 표준정규 표본(Box-Muller) — Math.random 미사용 · careerHash 는 0~2^31-1 범위
  const u1 = ((h1 >>> 0) + 0.5) / 2147483648, u2 = ((h2 >>> 0) + 0.5) / 2147483648;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
function careerKboSeasonForm(clubId, year) {   // 그 해 그 구단의 시즌 컨디션(OVR 포인트 단위 · 표준편차 4.5)
  const y = Math.max(1, Math.floor(Number(year) || 1));
  return careerGaussFromHash(careerHash("kbo-form:" + clubId + ":" + y + ":a"), careerHash("kbo-form:" + clubId + ":" + y + ":b")) * CAREER_KBO_SEASON_SIGMA;
}
// ═════════════════════════════════════════════════════════════
// 30차: 연승·연패 분위기(모멘텀) — c.kboLeague.streaks[팀] 에 현재 연승(+n) / 연패(−n) 기록
//   · 정규시즌 매 경기 갱신(careerKboStreakApply) · 3연승↑ +0.8~+4.0 · 3연패↑ −0.5~−2.5 → seasonScore 합산
//   · UI 에는 숫자 대신 🔥 N연승 / 🥶 N연패 뱃지만 표시 (OVR 숫자 숨김)
// ═════════════════════════════════════════════════════════════
function careerKboLeagueState(c) {
  c = c || (typeof career !== "undefined" && career) || (typeof S !== "undefined" ? S.career : null);
  if (!c) return null;
  if (!c.kboLeague || typeof c.kboLeague !== "object") c.kboLeague = { year: c.year || 1, streaks: {} };
  if (!c.kboLeague.streaks || typeof c.kboLeague.streaks !== "object") c.kboLeague.streaks = {};
  return c.kboLeague;
}
function careerKboStreaksEnsure(c, year) {
  const lg = careerKboLeagueState(c); if (!lg) return {};
  const y = Math.max(1, Math.floor(Number(year) || (c && c.year) || 1));
  if (lg.year !== y) { lg.year = y; lg.streaks = {}; }
  return lg.streaks;
}
function careerKboStreak(clubId, c) {
  c = c || (typeof career !== "undefined" && career) || (typeof S !== "undefined" ? S.career : null);
  if (!c || !clubId) return 0;
  const lg = careerKboLeagueState(c);
  return clamp(Math.floor(Number(lg.streaks[clubId]) || 0), -20, 20);
}
function careerKboStreakApply(c, teamId, res) {
  if (!c || !teamId || c.league !== "kbo") return 0;
  const year = (c.standings && c.standings.year != null) ? c.standings.year : (c.year || 1);
  const st = careerKboStreaksEnsure(c, year);
  const prev = Math.floor(Number(st[teamId]) || 0);
  let next = 0;
  if (res === "승") next = prev > 0 ? prev + 1 : 1;
  else if (res === "패") next = prev < 0 ? prev - 1 : -1;
  else next = 0;
  st[teamId] = clamp(next, -20, 20);
  return st[teamId];
}
// streak(±n) → 모멘텀 보정치: 3연승↑ Math.min(4.0, (n−2)×0.8) · 3연패↑ Math.max(−2.5, (n+2)×0.5)
function careerKboMomentumOf(streak) {
  const s = Math.floor(Number(streak) || 0);
  if (s >= 3) return Math.min(4.0, (s - 2) * 0.8);
  if (s <= -3) return Math.max(-2.5, (s + 2) * 0.5);
  return 0;
}
function careerKboMomentum(clubId, year) {
  const c = (typeof career !== "undefined" && career) || (typeof S !== "undefined" ? S.career : null);
  if (!c || c.league !== "kbo" || !c.kboLeague || !clubId) return 0;
  const y = Math.max(1, Math.floor(Number(year) || (c.year || 1)));
  if (Math.floor(Number(c.kboLeague.year) || 0) !== y) return 0;
  return careerKboMomentumOf(careerKboStreak(clubId, c));
}
function careerKboSeasonScore(clubId, year) {
  return careerClubBaseOvr(clubId) + careerKboSeasonForm(clubId, year) + careerKboMomentum(clubId, year);
}
function careerKboWinProb(scoreA, scoreB) { return 1 / (1 + Math.pow(10, -(scoreA - scoreB) / CAREER_KBO_WIN_DIV)); }
// 유저 실력이 팀 승률에 주는 보정 (OVR 스케일: OVR 60 → 0 · 70 → +3.2 · 80 → +6.4 · 90+ → +9)
function careerKboUserBoost(c) { if (!c) return 0; return clamp((careerOvr(c) - 60) * CAREER_KBO_USER_SLOPE, CAREER_KBO_USER_MIN, CAREER_KBO_USER_MAX); }
// 호환용 — KBO 구단이면 2026 팀 평균 OVR(고정 승률 아님 · 승률 계산은 careerKboSeasonScore 사용). 고교·MLB id 는 기존처럼 0.5
function careerClubStrength(id) { return (typeof KBO_CLUB_STRENGTH !== "undefined" && KBO_CLUB_STRENGTH[id] != null) ? KBO_CLUB_STRENGTH[id] : 0.5; }
function careerClubRankHint(id) {
  const c = career;
  if (c && c.standings && Array.isArray(c.standings.teams) && c.standings.teams.some(function (t) { return t.id === id; })) {
    const rows = careerStandingsView(c); for (let i = 0; i < rows.length; i++) if (rows[i].id === id) return i + 1;
  }
  const ki = KBO_POWER_RANK.indexOf(id); if (ki >= 0) return ki + 1;
  return 1 + (careerHash(id) % 10);
}

// 팀 오브젝트 생성 (커리어 경기 전용 — 바로 한 판은 TEAMS_BASE 그대로)
function careerCloneRoster(baseLineup, basePitchers) {
  return { lineup: baseLineup.map(function (p) { return Object.assign({}, p); }), pitchers: basePitchers.map(function (p) { return Object.assign({}, p, { arsenal: (p.arsenal || []).slice() }); }) };
}
function careerSubUserInTeam(c, team, isHome) {
  if (!isHome || !c || !team || !team.lineup) return team;
  if (c.pos === "P") {
    if (team.pitchers && team.pitchers.length) {
      // 29차: 유저 투수는 커리어 보유 구종(arsenal)으로만 던진다 — 신인은 3구종, 나머지는 허브 훈련 탭에서 해금
      const ar = (typeof careerPitchArsenal === "function") ? careerPitchArsenal(c) : ((Array.isArray(c.arsenal) && c.arsenal.length) ? c.arsenal : ["four", "slider", "change"]);
      team.pitchers[0] = Object.assign({}, team.pitchers[0], { name: c.name, arsenal: ar.slice() });
    }
    return team;
  }
  const label = CAREER_POS_NAME[c.pos];
  for (let i = 0; i < team.lineup.length; i++) if (team.lineup[i].pos === label) { team.lineup[i] = Object.assign({}, team.lineup[i], { name: c.name }); return team; }
  return team;
}
function careerTeamObject(clubId, isHome, c) {
  const club = careerClub(clubId);
  if (!club) return TEAMS_BASE[isHome ? "home" : "away"];
  if (club.league === "kbo" && KBO_ROSTERS[clubId] && KBO_KITS[clubId]) {
    const k = KBO_KITS[clubId], r = KBO_ROSTERS[clubId];
    // 15차: KBO 투수 5인(SP1·SP2·SP3·CL·SU) 로스터 — 경기마다 선발(SP1→SP2→SP3)이 로테이션된다
    // 18차: 핵심 140명 5인은 그대로 맨 앞(선발 로테이션·양현종 구종 한정 0% 변경) + 1군 전체 로스터의 불펜 투수를 뒤에 자연스럽게 추가
    const pAll = r.pitchers.map(function (p) { return Object.assign({}, p, { arsenal: (p.arsenal || []).slice() }); });
    const sps = pAll.filter(function (p) { return p.role === "SP1" || p.role === "SP2" || p.role === "SP3"; });
    const gNo = careerKboGameNo(c);
    const rot = sps.length ? ((gNo + careerHash(clubId + ":" + ((c && c.year) || 1))) % sps.length) : -1;
    const ordered = sps.length ? [sps[rot]].concat(pAll.filter(function (p) { return p !== sps[rot]; })) : pAll;
    const bull = careerKboBullpenExtra(clubId, pAll);
    const team = { key: clubId, name: club.short, kor: club.short, main: k.main, dark: k.main, light: k.trim, pants: k.pants, cap: k.cap, trim: k.trim, sb: k.sb, uni: isHome ? "home" : "away",
      lineup: r.lineupObj.map(function (p) { return { num: p.num, name: p.name, pos: p.pos, avg: p.avg, tat: p.tat, ovr: (p.finalOvr != null ? p.finalOvr : null), fill: !!p.fill }; }),
      pitchers: ordered.concat(bull),
      fullRoster: (typeof KBO_FULL_ROSTER !== "undefined" && KBO_FULL_ROSTER[clubId]) ? KBO_FULL_ROSTER[clubId] : null };
    return careerSubUserInTeam(c, team, isHome);
  }
  if (club.league === "mlb") {
    const base = careerCloneRoster(TEAMS_BASE.home.lineup, TEAMS_BASE.home.pitchers);
    const team = { key: clubId, name: club.short, kor: club.short, main: club.color, dark: club.color, light: "#ffffff", pants: "#f1f5f9", cap: club.color, trim: "#ffffff", sb: club.color, lineup: base.lineup, pitchers: base.pitchers };
    return careerSubUserInTeam(c, team, isHome);
  }
  // 고교야구: 학교별 랜덤 컬러 + 기본 로스터
  const pal = CAREER_HS_PALETTE[careerHash(clubId) % CAREER_HS_PALETTE.length];
  const src = isHome ? TEAMS_BASE.home : TEAMS_BASE.away;
  const base = careerCloneRoster(src.lineup, src.pitchers);
  const team = { key: clubId, name: club.short, kor: club.short, main: pal.main, dark: pal.main, light: pal.trim, pants: "#f1f5f9", cap: pal.cap, trim: pal.trim, sb: pal.main, lineup: base.lineup, pitchers: base.pitchers };
  return careerSubUserInTeam(c, team, isHome);
}
function careerUpdateTeamChrome() {
  if (typeof document === "undefined") return;
  try {
    const hn = document.querySelectorAll(".sb-side.home .sb-name"), an = document.querySelectorAll(".sb-side.away .sb-name");
    for (let i = 0; i < hn.length; i++) hn[i].textContent = TEAMS.home.name || "LIONS";
    for (let i = 0; i < an.length; i++) an[i].textContent = TEAMS.away.name || "EAGLES";
    const app = document.getElementById("app");
    if (app && app.style) {
      app.style.setProperty("--home", TEAMS.home.sb || TEAMS.home.main || "#e63946");
      app.style.setProperty("--away", TEAMS.away.sb || TEAMS.away.main || "#3b82f6");
    }
    if (typeof lastScoreKey !== "undefined") lastScoreKey = "";
  } catch (e) {}
}
function careerApplyTeamsForMatch(advanceQuick) {
  if (S.careerOn && S.career) {
    const c = S.career; const st = careerEnsureSeason(c);
    let oppId = null;
    if (c.postseason && c.postseason.active && c.postseason.series) oppId = c.postseason.series.oppId;   // 18차: 가을야구 — 시리즈 상대
    else { const gi = Math.min(c.games || 0, Math.max(0, st.schedule.length - 1)); const g = st.schedule[gi]; oppId = g ? g.oppId : null; }
    TEAMS.home = careerTeamObject(c.club, true, c);
    TEAMS.away = careerTeamObject(oppId, false, c);
    // 93차(v0.90): 실제 홈/원정 구장(careerMatchHomeAway)에 맞춰 KBO 유니폼 키트를 고른다 — 홈 경기 내 구단 홈 키트 · 원정 경기 원정 키트
    if (c.league === "kbo") {
      const va = (typeof careerMatchHomeAway === "function") ? careerMatchHomeAway(c) : null;
      const myHome = !va || va.home !== false;
      TEAMS.home.uni = myHome ? "home" : "away";
      TEAMS.away.uni = myHome ? "away" : "home";
    }
    careerApplyPitcherNames(c, c.club, oppId);
  } else {
    TEAMS.home = TEAMS_BASE.home; TEAMS.away = TEAMS_BASE.away;
    quickApplyPitcherNames(!!advanceQuick);   // 바로 한 판 시작일 때만 다음 투수로 순환(타이틀 복귀에선 이름 유지)
  }
  careerUpdateTeamChrome();
  if (typeof applyMatchStadium === "function") applyMatchStadium();   // 19차: 커리어는 홈팀(내 구단) 홈구장 자동 적용 · 바로 한 판은 선택 구장
}

let quickPitchTurn = 0;
function quickApplyPitcherNames(advance) {
  // Math.random 을 쓰지 않고 순환 배정 → 바로 한 판의 난수 흐름(밸런스·재현성)은 0줄 그대로
  if (advance) quickPitchTurn++;
  ["home", "away"].forEach(function (k, idx) {
    const pool = PITCHER_POOL_QUICK[k], t = TEAMS_BASE[k];
    if (!pool || !pool.length || !t || !t.pitchers || !t.pitchers.length) return;
    const name = pool[(quickPitchTurn + idx * 3) % pool.length];
    t.pitchers[0] = Object.assign({}, t.pitchers[0], { name: name });
  });
}
function careerApplyPitcherNames(c, homeId, awayId) {
  if (!c) return;
  if (c.league === "kbo") return;   // KBO 구단은 구단별 대표 투수 이름 그대로
  const pool = c.league === "mlb" ? PITCHER_POOL_MLB : PITCHER_POOL_HS;
  const hi = careerHash(homeId || "") % pool.length;
  let ai = careerHash(awayId || "") % pool.length;
  if (ai === hi && pool.length > 1) ai = (ai + 1) % pool.length;
  const rows = [["home", homeId, hi, true], ["away", awayId, ai, false]];
  for (let k = 0; k < rows.length; k++) {
    const team = TEAMS[rows[k][0]], id = rows[k][1];
    if (!team || !team.pitchers || !team.pitchers.length || !id) continue;
    if (rows[k][3] && c.pos === "P") continue;   // 내가 투수면 내 이름은 careerSubUserInTeam 이 넣은 값 유지
    team.pitchers[0] = Object.assign({}, team.pitchers[0], { name: pool[rows[k][2]] });
  }
}
// KBO 스타 스텟 — 커리어 KBO 경기에서만 반영 (바로 한 판 0)
// 41차(v0.39): 체감 폭 대폭 확대 — 에이스 구속/제구/구위 vs 약한 투수, 거포/컨택형 vs 하위 타자 격차
function careerStarPitchKmh(p) {
  if (!(S.careerOn && S.career && S.career.league === "kbo")) return 0;
  const t = p && p.tat; if (!t || t.vel == null) return 0;
  return clamp((t.vel - 65) * 0.42, -8, 14);
}
// 15차: KBO 실제 투수 스텟(제구·구위)을 AI 투구에 반영 — 커리어 KBO에서만(바로 한 판 0)
// 41차(v0.39): ctl ±22~24%(0.78~1.24) · brk ±28%(0.72~1.28) 로 확대
function careerStarPitchScalars(p) {
  if (!(S.careerOn && S.career && S.career.league === "kbo")) return null;
  const t = p && p.tat; if (!t || t.ctl == null) return null;
  return { ctl: clamp(1 + (t.ctl - 65) * 0.0055, 0.78, 1.24), brk: clamp(1 + (t.brk - 65) * 0.0065, 0.72, 1.28) };
}
// 41차(v0.39): contact 부호 버그 수정 — 6차 이후 `1 - ...` 라 con·eye 높은 타자일수록 컨택 확률이 낮아지던(헛스윙↑) 역방향을
//   `1 + ...` 로 바로잡음(decideAiBatter: contactProb *= _sb.contact → 클수록 컨택↑·헛스윙↓). 폭도 con/eye ±14~22% · pow ±9~14% 로 확대.
function careerStarBatScalars(bat) {
  const t = bat && bat.tat; if (!t || t.con == null) return null;
  return { contact: clamp(1 + clamp((t.con - 65) * 0.0030 + (t.eye - 65) * 0.0012, -0.14, 0.22), 0.86, 1.22), pow: clamp((t.pow - 65) * 0.0032, -0.09, 0.14) };
}
// 41차(v0.39): KBO 시뮬 타석(rttsSimOnePA) — con·eye·pow 로 타율·삼진·볼넷·장타율을 현실 KBO 범위로 직접 정한다.
//   사용자 "실제 타율 나올 정도는 되야해": S급(con/eye/pow 85~92) .300~.345 · 평균(65) .255~.280 · 하위(45~52) .200~.240 밴드.
//   rttsSimOnePA 구간 [볼넷 .085 | 1루타 .285 | 2루타 .345 | 3루타 .355 | 홈런 .395 | 땅볼 .635 | 뜬공 .805 | 삼진 1.0] 에
//   원하는 결과 확률의 누적 경계를 조각별 선형으로 대응시킨다(난수 소비 1개 그대로 · 유저 본인 타자 제외 · 커리어 KBO 만).
function careerStarBatRoll(bat, r) {
  if (!(S.careerOn && S.career && S.career.league === "kbo") || !bat || !bat.tat) return r;
  if (careerIsUserBatter(bat)) return r;
  const t = bat.tat;
  const con = t.con != null ? t.con : 65, pow = t.pow != null ? t.pow : 65, eye = t.eye != null ? t.eye : 65;
  const pBB = clamp(0.080 + (eye - 65) * 0.0018, 0.050, 0.130);
  const pK  = clamp(0.205 - (con - 65) * 0.0022 - (eye - 65) * 0.0008, 0.100, 0.300);
  const pHR = clamp(0.026 + (pow - 65) * 0.0014, 0.008, 0.060);
  const p2B = clamp(0.050 + (pow - 60) * 0.0007, 0.025, 0.085);
  const p3B = 0.004;
  const ba  = clamp(0.267 + (con - 65) * 0.0020 + (eye - 65) * 0.0008 + (pow - 65) * 0.0004, 0.200, 0.345);   // 목표 타율 = 안타 / 타수
  const p1B = Math.max(0.02, ba * (1 - pBB) - pHR - p2B - p3B);
  const c1 = pBB, c2 = c1 + p1B, c3 = c2 + p2B, c4 = c3 + p3B, c5 = c4 + pHR;
  const cEnd = 1 - pK, c6 = c5 + (cEnd - c5) * (24 / 41);   // 땅볼:뜬공 = 기존 구간 비율 0.24 : 0.17
  const C = [c1, c2, c3, c4, c5, c6, cEnd, 1], T = [0.085, 0.285, 0.345, 0.355, 0.395, 0.635, 0.805, 1];
  let lo = 0, tl = 0;
  for (let i = 0; i < 8; i++) {
    if (r < C[i]) return clamp(tl + (T[i] - tl) * ((r - lo) / Math.max(1e-9, C[i] - lo)), 0.0005, 0.9995);
    lo = C[i]; tl = T[i];
  }
  return 0.9995;
}

// ── 순위표 · 일정 (현재 리그) ─────────────────────────────────
function careerStandingTeamPool(c) {
  if (c.league === "kbo") return CAREER_CLUBS.kbo.map(function (x) { return x.id; });
  if (c.league === "mlb") {
    const own = careerClub(c.club); const div = own ? own.region : null;
    const list = CAREER_CLUBS.mlb.filter(function (x) { return x.region === div; }).map(function (x) { return x.id; });
    return list.length ? list : CAREER_CLUBS.mlb.slice(0, 5).map(function (x) { return x.id; });
  }
  const own = careerClub(c.club); const reg = own ? own.region : null;
  const same = CAREER_CLUBS.hs.filter(function (x) { return x.id !== c.club && x.region === reg; }).map(function (x) { return x.id; });
  const others = CAREER_CLUBS.hs.filter(function (x) { return x.id !== c.club && x.region !== reg; }).map(function (x) { return x.id; });
  const pool = [c.club];
  for (let i = 0; same.length && pool.length < 8 && i < same.length * 2; i++) pool.push(same[(careerHash(c.club) + i * 3) % same.length]);
  for (let i = 0; others.length && pool.length < 8 && i < others.length * 2; i++) pool.push(others[(careerHash(c.club + ":" + i) + i * 7) % others.length]);
  return pool.filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 8);
}
// ═════════════════════════════════════════════════════════════
// 18차: KBO 144경기 정규시즌(10구단 라운드로빈 · 무승부 · 게임차) + 상위 5팀 가을야구
//   · KBO만 144경기(상대 9팀 × 16경기) · 고교(3경기)·MLB(5경기)는 기존 그대로
//   · 핵심 경기 8~12경기(개막전 · 라이벌전 · 연전 주요 경기 · 5강 막판 승부처)만 직접 플레이
//   · 나머지 경기는 자동 시뮬(careerKboSimToNextKey)로 순위표·팀 승패·개인 시즌 기록이 현실적으로 누적
// ═════════════════════════════════════════════════════════════
const KBO_SEASON_GAMES = 144;
const KBO_PLAYOFF_TEAMS = 5;
const KBO_KEY_TOTAL_CAP = 12;
const KBO_RIVALS = { "kbo-lg": "kbo-doosan", "kbo-doosan": "kbo-lg", "kbo-kia": "kbo-hanwha", "kbo-hanwha": "kbo-kia",
  "kbo-samsung": "kbo-lotte", "kbo-lotte": "kbo-samsung", "kbo-ssg": "kbo-kt", "kbo-kt": "kbo-ssg", "kbo-nc": "kbo-kiwoom", "kbo-kiwoom": "kbo-nc" };
function careerKboIds() { return CAREER_CLUBS.kbo.map(function (x) { return x.id; }); }
// 원형(circle) 라운드로빈: 10팀 → 9라운드(각 팀 9상대와 1번) × 16블록 = 144라운드 = 팀당 144경기(상대당 16경기)
function careerKboBaseRounds(ids) {
  const n = ids.length, arr = ids.slice(1), out = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [[ids[0], arr[r]]];
    for (let i = 1; i < n / 2; i++) pairs.push([arr[(r + i) % (n - 1)], arr[(r + n - 1 - i) % (n - 1)]]);
    out.push(pairs);
  }
  return out;
}
function careerKboRoundRounds(year) {
  // 연도별 시드로 팀 순서·9라운드 블록 순서를 결정적으로 섞는다 (Math.random 미사용 · 같은 해는 항상 같은 대진표)
  const baseIds = careerKboIds();
  const shift = careerHash("kbo-rr:" + (year || 1)) % baseIds.length;
  const ids = baseIds.slice(shift).concat(baseIds.slice(0, shift));
  const base = careerKboBaseRounds(ids);
  const rounds = [];
  for (let b = 0; b < 16; b++) {
    const perm = [];
    for (let i = 0; i < base.length; i++) perm.push(i);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = careerHash("kbo-rrb:" + (year || 1) + ":" + b + ":" + i) % (i + 1);
      const t = perm[i]; perm[i] = perm[j]; perm[j] = t;
    }
    for (let k = 0; k < perm.length; k++) {
      const blk = base[perm[k]];
      const flip = ((b + k) % 2 === 1);
      rounds.push(blk.map(function (p) { return flip ? [p[1], p[0]] : [p[0], p[1]]; }));
    }
  }
  return rounds;
}
function careerKboRoundOpp(year, myId, r) {
  return careerKboRoundOppInfo(year, myId, r).oppId;
}
// 72차: 같은 대진표(상대·순서는 그대로) 위에서 홈/원정만 결정한다 — 상대 구단의 고정 슬롯 + 블록(r=9경기 단위) 홉짝
//   → 상대당 홈 8·원정 8, 시즌 합계 홈 72·원정 72 (실제 KBO와 같은 균형) · Math.random 미사용
function careerKboRoundOppInfo(year, myId, r) {
  const rounds = careerKboRoundRounds(year);
  const pairs = rounds[r] || [];
  for (let k = 0; k < pairs.length; k++) {
    const a = pairs[k][0], b = pairs[k][1];
    if (a === myId || b === myId) {
      const oppId = (a === myId) ? b : a;
      const ids = careerKboIds();
      const slot = Math.max(0, ids.indexOf(oppId));
      const blk = Math.floor((r || 0) / Math.max(1, ids.length - 1));
      return { oppId: oppId, home: ((blk + slot) % 2 === 0) };
    }
  }
  return { oppId: myId, home: true };
}
// 핵심 경기 표시: 개막전 · 라이벌전(분기별 1) · 연전 주요 경기(중반 2) · 5강 막판 승부처(마지막 4) = 약 12경기
function careerMarkKboKeyGames(c, schedule) {
  const n = schedule.length, rival = KBO_RIVALS[c.club] || null, used = {}; let list = [];
  const add = function (i, tag) { if (i < 0 || i >= n || used[i]) return false; used[i] = true; schedule[i].key = true; schedule[i].keyTag = tag; list.push(i); return true; };
  add(0, "개막전");
  if (rival) {
    [24, 48, 72, 96, 120].forEach(function (tg) {
      let best = -1, bd = 1e9;
      for (let i = 0; i < n; i++) if (schedule[i].oppId === rival && !used[i]) { const d = Math.abs(i - tg); if (d < bd) { bd = d; best = i; } }
      if (best >= 0 && bd <= 16) add(best, "라이벌전");
    });
  }
  [36, 108].forEach(function (tg) {
    for (let d = 0; d < 12; d++) { if (add(tg + d, "연전 주요 경기") || add(tg - d, "연전 주요 경기")) break; }
  });
  [n - 12, n - 7, n - 3, n - 1].forEach(function (i) { add(i, "5강 막판 승부처"); });
  while (list.length > KBO_KEY_TOTAL_CAP) {
    let pick = -1;
    for (let k = list.length - 1; k >= 0; k--) { const i = list[k]; const tg = schedule[i].keyTag; if (i > 0 && (tg === "연전 주요 경기" || tg === "라이벌전")) { pick = i; break; } }
    if (pick < 0) break;
    schedule[pick].key = false; schedule[pick].keyTag = ""; used[pick] = false; list = list.filter(function (x) { return x !== pick; });
  }
  const fills = [12, 60, 84, 132]; let fi = 0;
  while (list.length < 8 && fi < fills.length) {
    const tg = fills[fi++];
    for (let d = 0; d < 12; d++) { if (add(tg + d, "연전 주요 경기")) break; }
  }
  return list.sort(function (a, b) { return a - b; });
}
function careerKboKeyCount(c) { if (c.league !== "kbo") return 0; const st = careerEnsureSeason(c); let n = 0; for (let i = 0; i < st.schedule.length; i++) if (st.schedule[i].key) n++; return n; }
function careerBuildSeason(c) {
  if (c.league === "kbo") {
    const ids = careerKboIds();
    const teams = ids.map(function (id) { return { id: id, w: 0, l: 0, d: 0 }; });
    const schedule = [];
    for (let r = 0; r < KBO_SEASON_GAMES; r++) { const ro = careerKboRoundOppInfo(c.year || 1, c.club, r); schedule.push({ oppId: ro.oppId, home: ro.home, result: null, score: null, done: false, played: false, key: false, keyTag: "", no: r + 1 }); }
    careerMarkKboKeyGames(c, schedule);
    c.kboLeague = { year: c.year || 1, streaks: {} };   // 30차: 새 정규시즌 → 연승/연패 기록 초기화
    return { league: c.league, club: c.club, year: c.year || 1, v: 18, teams: teams, schedule: schedule };
  }
  const pool = careerStandingTeamPool(c);
  const teams = pool.map(function (id) { return { id: id, w: 0, l: 0, d: 0 }; });
  const opp = pool.filter(function (id) { return id !== c.club; });
  const n = Math.max(1, careerSeasonLen(c));
  const schedule = [];
  const off = careerHash(c.club + ":" + (c.year || 1)) % Math.max(1, opp.length);
  const step = opp.length >= 9 ? 2 : 1;
  for (let i = 0; i < n; i++) schedule.push({ oppId: opp.length ? opp[(off + i * step) % opp.length] : c.club, result: null, score: null, done: false });
  return { league: c.league, club: c.club, year: c.year || 1, teams: teams, schedule: schedule };
}
function careerEnsureSeason(c) {
  if (!c) return null;
  const wantYear = c.pending ? Math.max(1, (c.year || 1) - 1) : (c.year || 1);
  const st = c.standings;
  if (!st || !Array.isArray(st.teams) || !Array.isArray(st.schedule) || st.club !== c.club || st.league !== c.league || st.year !== wantYear) {
    c.standings = careerBuildSeason(c);
  } else if (c.league === "kbo" && (st.v !== 18 || st.schedule.length !== KBO_SEASON_GAMES)) {
    c.standings = careerMigrateKboSeason(c, st);   // 18차: 옛 games:5 기반 KBO 세이브 → 144경기 시즌으로 자동 이관
  }
  return c.standings;
}
// 옛(5경기) KBO 세이브 이관: 이미 끝낸 경기 결과는 새 144경기 대진의 같은 순번에 그대로 옮기고, 나머지 경기·다른 팀 경기는 시뮬로 맞춘다
function careerMigrateKboSeason(c, old) {
  const oldG = Math.min(c.games || 0, old.schedule ? old.schedule.length : 0);
  const st = careerBuildSeason(c);
  const saved = [];
  for (let i = 0; i < oldG; i++) { const og = old.schedule[i]; saved.push({ done: !!(og && og.done), result: og ? og.result : null, score: og ? og.score : null, oldOpp: og ? og.oppId : null }); }
  c.games = 0;
  for (let i = 0; i < oldG; i++) {
    const sv = saved[i], g = st.schedule[i];
    if (sv.done && (sv.result === "승" || sv.result === "패" || sv.result === "무")) {
      g.done = true; g.result = sv.result; g.score = sv.score || "0:0";
      const me = st.teams.find(function (t) { return t.id === c.club; }), opp = st.teams.find(function (t) { return t.id === g.oppId; });
      if (me) { if (sv.result === "승") me.w++; else if (sv.result === "패") me.l++; else me.d++; }
      if (opp) { if (sv.result === "승") opp.l++; else if (sv.result === "패") opp.w++; else opp.d++; }
      careerKboStreakApply(c, c.club, sv.result);
      careerKboStreakApply(c, g.oppId, sv.result === "승" ? "패" : (sv.result === "패" ? "승" : "무"));
      careerKboSimOtherGames(c, st, i);
    } else {
      careerKboSimOurRound(c, st, i, true);   // 우리 경기 + 같은 라운드 다른 4경기까지 함께 시뮬
    }
    c.games = i + 1;
  }
  return st;
}
function careerSimLeagueRound(c, st) {
  if (c.league === "kbo") return;   // 18차: KBO는 라운드별 5경기(우리 경기 + 다른 4경기)를 careerKboSimOtherGames 가 정확히 시뮬
  const teams = st.teams; if (teams.length < 2) return;
  for (let r = 0; r < 2; r++) {
    const ids = teams.map(function (t) { return t.id; }).filter(function (id) { return id !== c.club; });
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    for (let i = 0; i + 1 < ids.length; i += 2) {
      const a = ids[i], b = ids[i + 1];
      const sa = careerClubStrength(a), sb = careerClubStrength(b);
      const ta = st.teams.find(function (t) { return t.id === a; }), tb = st.teams.find(function (t) { return t.id === b; });
      if (!ta || !tb) continue;
      if (Math.random() < sa / (sa + sb)) { ta.w++; tb.l++; } else { tb.w++; ta.l++; }
    }
  }
}
function careerStandingsView(c) {
  const st = careerEnsureSeason(c);
  const rows = st.teams.map(function (t) { const d = t.d || 0; const gp = t.w + t.l + d; const row = { id: t.id, w: t.w, l: t.l, d: d, gp: gp, pct: (t.w + t.l) > 0 ? t.w / (t.w + t.l) : 0, baseOvr: null, seasonForm: null, seasonScore: null, streak: 0, momentum: 0 }; if (c.league === "kbo") { const yr = st.year || c.year || 1; const bo = careerClubBaseOvr(t.id), sf = careerKboSeasonForm(t.id, yr); row.baseOvr = bo; row.seasonForm = sf; row.streak = careerKboStreak(t.id, c); row.momentum = careerKboMomentumOf(row.streak); row.seasonScore = careerKboSeasonScore(t.id, yr); } return row; });
  rows.sort(function (a, b) { return (b.pct - a.pct) || (b.w - a.w) || (KBO_POWER_RANK.indexOf(a.id) - KBO_POWER_RANK.indexOf(b.id)) || (a.id === c.club ? -1 : 1); });
  const lead = rows[0] || { w: 0, l: 0 };
  rows.forEach(function (r, i) { r.rank = i + 1; r.gb = Math.max(0, ((lead.w - r.w) + (r.l - lead.l)) / 2); });
  return rows;
}
function careerScheduleView(c) {
  const st = careerEnsureSeason(c);
  return st.schedule.map(function (g, i) {
    return { no: i + 1, oppId: g.oppId, oppName: careerClubName(g.oppId), oppShort: careerClubShort(g.oppId), oppColor: careerClubColor(g.oppId), result: g.result, score: g.score, done: !!g.done, played: !!g.played, key: !!g.key, keyTag: g.keyTag || "", home: careerGameHomeOf(c, g, i), next: !g.done && i === Math.min(c.games || 0, st.schedule.length - 1) };
  });
}
// ── 72차: 커리어 경기 홈/원정 — 홈이면 내 구단 홈구장, 원정이면 상대 구단 홈구장에서 뛰다 ──
//   · 정규시즌 KBO: 상대 구단 고정 슬롯 + 9경기 블록 홀짝(대진표·순서는 그대로 → 상대당 홈 8·원정 8 · 시즌 홈 72·원정 72). 옛 세이브(홈 필드 없음)는 라운드 번호로 같은 값을 다시 계산
//   · 가을야구: 상위 시드가 WC 전 경기 · 5전3선승 1·2·5차전 · 7전4선승 1·2·6·7차전 홈(실제 KBO 배분)
//   · 고교·MLB: 기존처럼 기본 구장(홈/원정 구분 없음 = null)
function careerGameHomeOf(c, g, idx) {
  if (c && c.league !== "kbo") return null;
  if (g && g.home != null) return !!g.home;
  return careerKboRoundOppInfo((c && c.year) || 1, c && c.club, idx || 0).home;
}
function careerMatchHomeAway(c) {
  if (!c) return null;
  if (c.league !== "kbo") return { home: null, oppId: null, venueClub: c.club };
  if (c.postseason && c.postseason.active && c.postseason.series) {
    const s = c.postseason.series, stg = KBO_PS_STAGES[s.stageIdx] || { maxGames: 5 };
    const g = s.gameNo || 1;
    const higher = (c.postseason.seed || 99) <= (s.oppSeed || 99);   // 상위 시드 = 순위 숫자가 작은 팀
    let hostHigh;
    if (stg.maxGames <= 2) hostHigh = true;                                 // 와일드카드 결정전 — 3위 홈
    else if (stg.maxGames === 5) hostHigh = (g === 1 || g === 2 || g === 5);   // 준PO·PO
    else hostHigh = (g === 1 || g === 2 || g === 6 || g === 7);                // 한국시리즈
    const home = higher ? hostHigh : !hostHigh;
    return { home: home, oppId: s.oppId, venueClub: home ? c.club : s.oppId };
  }
  const st = careerEnsureSeason(c);
  if (!st || !st.schedule || !st.schedule.length) return { home: true, oppId: null, venueClub: c.club };
  const gi = Math.min(Math.max(0, c.games || 0), st.schedule.length - 1);
  const g = st.schedule[gi];
  const home = careerGameHomeOf(c, g, gi);
  return { home: home, oppId: g ? g.oppId : null, venueClub: home ? c.club : ((g && g.oppId) || c.club) };
}
function careerRecordSeasonResult(c, result, idx) {
  const st = careerEnsureSeason(c);
  const g = st.schedule[Math.min(idx, st.schedule.length - 1)]; if (!g || g.done) return;
  const res = result === "draw" ? "무" : ((result === "win" || result === "walkoff") ? "승" : "패");
  g.done = true; g.result = res; g.score = (S.runs.home || 0) + ":" + (S.runs.away || 0); g.played = true;
  const me = st.teams.find(function (t) { return t.id === c.club; }), opp = st.teams.find(function (t) { return t.id === g.oppId; });
  if (me) { if (res === "승") me.w++; else if (res === "패") me.l++; else me.d = (me.d || 0) + 1; }
  if (opp) { if (res === "승") opp.l++; else if (res === "패") opp.w++; else opp.d = (opp.d || 0) + 1; }
  if (c.league === "kbo") {
    careerKboStreakApply(c, c.club, res);
    careerKboStreakApply(c, g.oppId, res === "승" ? "패" : (res === "패" ? "승" : "무"));
    careerKboSimOtherGames(c, st, Math.min(idx, st.schedule.length - 1));
  } else careerSimLeagueRound(c, st);
  if (!c.streak || typeof c.streak !== "object") c.streak = { type: null, n: 0 };
  const t = res === "승" ? "W" : (res === "패" ? "L" : null);
  if (t && c.streak.type === t) c.streak.n++; else { c.streak.type = t; c.streak.n = t ? 1 : 0; }
  const rs = S.rttsStats || {};
  const rb = (S.hl && S.hl.bat) ? S.hl.bat : {};   // 7차: 경기 타격 성적(커뮤니티 반응용)
  c.lastGame = { result: res, score: g.score, oppId: g.oppId, year: c.year || 1, no: idx + 1, errors: c.pos === "P" ? 0 : (rs.errors || 0), great: c.pos === "P" ? 0 : (rs.great || 0),
    ab: rb.ab || 0, h: rb.h || 0, b2: rb.b2 || 0, b3: rb.b3 || 0, hr: rb.hr || 0, rbi: rb.rbi || 0, bb: rb.bb || 0, so: rb.so || 0, key: !!g.key, keyTag: g.keyTag || "" };
}

// ── 계약서: 기간 · 연봉 · 팀 순위 · 구단 한 줄 평가 ─────────────
function careerSalaryBase(league, ovr) {
  const o = clamp(Number(ovr) || 60, 30, 99);
  if (league === "kbo") return Math.round((3000 + Math.max(0, o - 60) * 190) / 50) * 50;
  if (league === "mlb") return Math.round((12000 + Math.max(0, o - 72) * 2600) / 500) * 500;
  return 0;
}
function careerTermsFor(c, opt, kind, grade) {
  const league = opt.league || (c && c.league) || "kbo";
  const ovr = c ? careerOvr(c) : 60;
  const g = grade || (c && c.lastGrade) || "C";
  const gradeMul = { S: 1.30, A: 1.16, B: 1.04, C: 0.96, D: 0.90, E: 0.84, F: 0.78 }[g] || 0.95;
  let years = 1, salary = 0;
  if (league === "hs") { years = 1; salary = 0; }
  else if (kind === "promote") { years = league === "kbo" ? 2 : 3; salary = Math.max(600, Math.round(careerSalaryBase(league, ovr) * 0.92 / 50) * 50); }
  else if (kind === "transfer") { years = (g === "S" || g === "A") ? 3 : 2; salary = Math.round(careerSalaryBase(league, ovr) * 1.12 * gradeMul / 50) * 50; }
  else { years = (g === "S" || g === "A" || g === "B") ? 2 : 1; salary = Math.round(careerSalaryBase(league, ovr) * gradeMul / 50) * 50; }
  return { years: years, salary: salary, rank: careerClubRankHint(opt.id) };
}
function careerDecorateOffer(p, opt, kind) {
  if (!opt) return;
  if (opt.years == null || opt.salary == null) {
    const t = careerTermsFor(career || S.career, opt, kind, p && p.grade);
    opt.years = t.years; opt.salary = t.salary; opt.rank = t.rank;
  }
  if (opt.rank == null) opt.rank = careerClubRankHint(opt.id);
  if (!opt.evalLine) { const cb = careerClub(opt.id); opt.evalLine = opt.tag || (cb && cb.tag) || "전통의 명문 구단"; }
}

// ── 커뮤니티(진짜 야갤·엠팍·에펨코 찐텐 게시판) ─────────────────
//   30차: 딱딱한 한 줄 보고서 → 한국 야구 커뮤 감성 게시글(제목·본문·댓글 4~7개) · [개념글]/[속보]/[분석]/[잡담]
//   · 실제 기록(홈런·호수비·실책·고타율·슬럼프)·팀 순위/연승·병역·가을야구·FA/MLB 떡밥에 따라 동적 생성
//   · 혐오·특정집단 비하·성적 표현 금지 — 오직 야구 플레이에 대한 팬 반응만
// ─────────────────────────────────────────────────────────────
function careerCommSrcCls(src) { return src === "뉴스" ? "news" : src === "엠팍" ? "mp" : src === "에펨코" ? "fm" : "yg"; }
const CAREER_COMM_TAG_SET = { "개념글": 1, "속보": 1, "분석": 1, "잡담": 1 };
function careerCommNormTag(tag, src, seed) {
  const t = String(tag || "").trim();
  if (CAREER_COMM_TAG_SET[t]) return t;
  if (t === "병역" || t === "계약" || t === "드래프트" || t === "우승" || t === "가을야구" || t === "속보" || t === "MLB") return "속보";
  if (t === "분석" || t === "시즌 평가" || t === "인터뷰" || t === "데이터") return "분석";
  if (src === "뉴스") return "속보";
  const h = careerHash((seed || t || "x") + ":" + src);
  return h % 3 === 0 ? "개념글" : (h % 3 === 1 ? "분석" : "잡담");
}
const CAREER_COMM_GENERIC_CMTS = [
  "ㅋㅋㅋㅋ 이건 좀 웃기네",
  "아 진짜 이 글 보고 밥상 엎을 뻔했네",
  "일단 직관 가서 직접 봐야겠다",
  "댓글들 텐션 뭐냐 ㅋㅋㅋ",
  "얘 진짜 야구는 잘하더라",
  "다음 경기에서 증명하면 되지 뭐",
  "아니 이걸 지금 얘기하는 거임?",
  "출근길에 이 글 보다가 웃음 참았네",
  "팬들 심장 부여잡는 경기력 ㄷㄷ",
  "여기서 더 까면 안 되는 게 진짜 웃기네 ㅋㅋ",
  "솔직히 이 정도면 칭찬해 줘야 하는 거 아님?",
  "수비 하나에 경기 흐름이 완전히 바뀌네",
  "오늘은 그냥 넘어가자 다들 ㅋㅋ",
  "이게 야구지 ㅋㅋㅋㅋ",
  "오늘 경기 다시 보기 돌려야겠다"
];
function careerCommViews(likes, seed) {
  const l = Math.max(0, Math.floor(Number(likes) || 0));
  return Math.round(90 + l * (9 + (careerHash("v:" + String(seed || "x")) % 9)) + (careerHash("vv:" + String(seed || "x")) % 60));
}
function careerCommPadComments(arr, seed) {
  const out = (Array.isArray(arr) ? arr : []).filter(Boolean).map(String);
  const target = 4 + (careerHash("tc:" + String(seed || "c")) % 4);   // 4~7개
  const gi = careerHash("gi:" + String(seed || "c")) % CAREER_COMM_GENERIC_CMTS.length;
  for (let i = 0; out.length < target && i < CAREER_COMM_GENERIC_CMTS.length * 2; i++) {
    const x = CAREER_COMM_GENERIC_CMTS[(gi + i * 3) % CAREER_COMM_GENERIC_CMTS.length];
    if (out.indexOf(x) < 0) out.push(x);
  }
  return out.slice(0, 7);
}
function careerCommAdd(c, post) {
  if (!c) return null;
  if (!Array.isArray(c.community)) c.community = [];
  post = post || {};
  const p = Object.assign({ id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), src: "엠팍", tag: "잡담", time: "방금 전", likes: 8 + Math.floor(Math.random() * 70), comments: [] }, post);
  p.src = String(p.src || "엠팍");
  p.srcCls = careerCommSrcCls(p.src);
  p.tag = careerCommNormTag(p.tag, p.src, p.title);
  p.likes = Math.max(0, Math.floor(Number(p.likes) || 0));
  p.liked = !!p.liked;
  p.views = Math.max(0, Math.floor(Number(p.views) || 0)) || careerCommViews(p.likes, p.id + ":" + p.title);
  p.comments = careerCommPadComments(p.comments, p.id + ":" + p.title);
  p.body = String(p.body == null ? "" : p.body);
  c.community.unshift(p);
  if (c.community.length > 24) c.community.length = 24;
  return p;
}
function careerCommFlag(c, key) { if (!Array.isArray(c.commFlags)) c.commFlags = []; if (c.commFlags.indexOf(key) >= 0) return false; c.commFlags.push(key); if (c.commFlags.length > 80) c.commFlags = c.commFlags.slice(-80); return true; }
function careerCommTeamStreak(c) {
  if (!c) return 0;
  if (c.league === "kbo" && typeof careerKboStreak === "function") return careerKboStreak(c.club, c);
  const st = c.streak || {};
  return st.type === "W" ? (st.n || 0) : (st.type === "L" ? -(st.n || 0) : 0);
}
function careerCommBatAvg(c) { const s = c.season || {}; return (s.ab || 0) > 0 ? (s.h || 0) / s.ab : 0; }
function careerCommAddState(c) {
  if (!c) return;
  const club = careerClubShort(c.club), nm = c.name;
  const h = c.history && c.history.length ? c.history[c.history.length - 1] : null;
  // ── 시즌 평가 ──
  if (h && careerCommFlag(c, "grade:" + h.year + ":" + h.grade + ":" + h.club)) {
    const g = h.grade;
    const tbl = {
      S: { t: "ㅋㅋㅋ " + nm + " 시즌 MVP급인데 왜 우리팀임? ㅋㅋ", b: nm + " " + careerHistYearText(h) + " " + g + "등급 시즌. 리그를 그냥 씹어먹었다. 팬들 말이 다 들리나 모르겠다.", cm: ["거품이라 했던 분들 다 줄 서세요", "이 정도면 구단에서 지명권 3개 내놔도 아깝지 않다", "너무 잘치는데 왜 우리팀임 ㅠㅠ", "MVP 투표 안 하면 진짜 소송 간다"] },
      A: { t: nm + " " + g + "등급 시즌 확정… 이 정도면 주전 자리 굳혔다", b: nm + " " + careerHistYearText(h) + " 시즌 " + h.score + "점 · " + g + "등급. 기복이 적고 수비·타격 모두 상위권이라는 평가다.", cm: ["A등급이면 팀 입장에선 나쁘지 않지", "감독님 오늘 작전 좀 아쉽다 이 선수 3번 타자로 못 박아야지", "이 정도면 다음 시즌 연봉 협상은 이겼다", "수비에서 체력 아끼는 거 보면 진짜 프로다"] },
      B: { t: "[분석] " + nm + " " + g + "등급 시즌 — 준수하지만 뭔가 2% 부족하다?", b: careerHistYearText(h) + " " + h.score + "점 · " + g + "등급. 자기 몫은 해냈지만 진짜 에이스급은 아직이라는 시각이 많다.", cm: ["무난하게 자기 몫은 해냈다", "타석에서 좀 더 기다릴 줄 알면 A 가는데", "주전 고정은 무리지만 로테이션은 돈다", "내년 시즌이 진짜 증명의 해다"] },
      C: { t: "날 닮은 " + nm + " " + g + "등급 시즌… 냉정하게 아쉬웠다", b: careerHistYearText(h) + " " + h.score + "점 · " + g + "등급. 기복이 심해 팀이 흔들렸다는 지적.", cm: ["오늘 타선 진짜 숨 막히네;;", "솔직히 이 정도면 특타 지시 내려야 한다", "비시즌에 폼 다시 잡아야겠네", "그래도 어린 선수니까 봐주자"] },
      D: { t: "감독님 오늘 작전 좀 아쉽다 " + nm + " " + g + "등급… 계속 기용하는 거 맞음?", b: careerHistYearText(h) + " " + h.score + "점 · " + g + "등급. 폼이 흔들리는데도 꾸준히 나오고 있다는 점에서 팬들 불만이 크다.", cm: ["감독님 오늘 작전 좀 아쉽다", "저걸 계속 넣으니까 당연히 아웃되지", "2군 보내서 폼 다시 잡아야 한다", "이건 선수 잘못이 아니라 기용 문제다"] },
      E: { t: "완전 난타당했네 아이고 " + nm + " " + g + "등급 시즌…", b: careerHistYearText(h) + " " + h.score + "점 · " + g + "등급. 사실상 시즌 망쳤다는 말이 나온다.", cm: ["완전 난타당했네 아이고", "전지훈련부터 다시 해야 한다", "이건 뭐라 할 말이 없다", "팬들 속 터지겠다"] },
      F: { t: "😤 " + nm + " " + g + "등급… 방출 얘기 나오는 수준이라는데", b: careerHistYearText(h) + " " + h.score + "점 · " + g + "등급. 근본적인 폼 수정 없이는 다음 시즌도 답이 없다.", cm: ["얘는 진짜 사람인가? 왜 프로야구에 있냐고 묻는 사람도 있다", "방출 각이다 진짜", "구단도 참 인내심 좋다", "다음 시즌에 반등 못 하면 끝이다"] }
    };
    const x = tbl[g] || tbl.C;
    careerCommAdd(c, { src: (g === "S" || g === "F" || g === "E") ? "야갤" : "엠팍", tag: (g === "S" ? "개념글" : (g === "F" || g === "E" ? "잡담" : "분석")), likes: g === "S" ? 148 : (g === "F" ? 96 : 40),
      title: x.t, body: x.b + "\n\n" + "(" + careerClubShort(h.club) + " · " + careerHistYearText(h) + " " + g + "등급 · " + h.score + "점)", comments: x.cm });
  }
  // ── 연승/연패 분위기 ──
  const stk = careerCommTeamStreak(c);
  if (stk >= 2 && careerCommFlag(c, "streak:W:" + (stk >= 4 ? 4 : stk) + ":" + (c.games || 0) + ":" + (c.year || 1))) {
    careerCommAdd(c, { src: "야갤", tag: stk >= 4 ? "개념글" : "잡담", likes: 55 + stk * 12,
      title: "🔥 " + club + " " + stk + "연승 가도! " + nm + " 얘는 진짜 사람인가?", body: club + "이 " + stk + "연승으로 분위기 완전히 탔다. " + nm + "의 수비·타격이 연승의 중심에 있다는 분석.\n\n다들 지금 분위기 타면 못 말린다고 본다.",
      comments: ["오늘 타선 진짜 숨 막히네;; → 이제는 안 답답함 ㅋㅋ", "이대로만 가면 가을야구 각", "너무 잘치는데 왜 우리팀임 ㅠㅠ 아 우리팀이었네", "감독님 오늘 작전 좀 아쉽다 → 아 잘하고 있네", "이 기세면 우승까지 간다"] });
  }
  if (stk <= -2 && careerCommFlag(c, "streak:L:" + (stk <= -4 ? 4 : -stk) + ":" + (c.games || 0) + ":" + (c.year || 1))) {
    careerCommAdd(c, { src: "엠팍", tag: "잡담", likes: 62,
      title: "🥶 " + club + " " + (-stk) + "연패 늪… " + nm + "까지 침묵하니까 답이 없다", body: club + "이 " + (-stk) + "연패에 빠졌다. 타선이 터지지 않으면서 팬들은 라인업 교체를 요구하고 있다. " + nm + "도 최근 타석에서 힘을 못 쓰고 있다.",
      comments: ["완전 난타당했네 아이고", "감독님 오늘 작전 좀 아쉽다", "오늘 타선 진짜 숨 막히네;;", "이러다 가을야구 물 건너간다", "주장이 한 번 터져줘야 하는데"] });
  }
  // ── 실책·호수비 ──
  const lg = c.lastGame;
  if (lg && (lg.errors || 0) > 0 && careerCommFlag(c, "err:" + (lg.year || 1) + ":" + (lg.no || 0))) {
    careerCommAdd(c, { src: "엠팍", tag: "잡담", likes: 84,
      title: "❌ " + nm + " 실책… 얘는 진짜 사람인가? 어려운 타구도 아니었는데", body: "글러브를 맞고 공이 빠졌다. 이번 실책 하나가 경기 흐름을 통째로 넘겨줬다는 평가다.\n\n" + club + " 팬들 탄식이 흘러나왔다.",
      comments: ["아니 이걸 못 잡는다고?", "수비 연습은 대체 뭘 한 거임 ㅋㅋㅋ", "저건 좀 심했다 진짜", "다음 경기에서 만회하자", "실책 하나가 경기 내내 발목 잡네"] });
  }
  if (lg && (lg.great || 0) > 0 && careerCommFlag(c, "great:" + (lg.year || 1) + ":" + (lg.no || 0))) {
    careerCommAdd(c, { src: "야갤", tag: "개념글", likes: 132,
      title: "🧤 " + nm + " 다이빙 캐치 — 아니 이걸 잡는다고?", body: "몸을 그냥 던져버렸다. 안타 하나를 지워버린 다이빙 캐치에 홈 관중이 난리가 났다.\n\n얘는 진짜 사람인가? 하는 말이 나올 정도라는 후문.",
      comments: ["아니 이걸 잡는다고?", "이게 프로다 진짜", "다이빙 자세만 봐도 몸이 날아갔다", "이런 선수가 있으니까 보러 가는 거지", "영상 다시 보는데 실화가 맞다"] });
  }
  // ── 타격: 홈런·멀티히트·삼진·무안타 ──
  if (lg && (lg.ab || 0) > 0) {
    const bk = (lg.year || 1) + ":" + (lg.no || 0);
    const lineTxt = lg.ab + "타수 " + (lg.h || 0) + "안타" + ((lg.hr || 0) > 0 ? " " + lg.hr + "홈런" : "") + ((lg.rbi || 0) > 0 ? " " + lg.rbi + "타점" : "");
    if ((lg.hr || 0) >= 1 && careerCommFlag(c, "bat:hr:" + bk)) {
      careerCommAdd(c, { src: "야갤", tag: "개념글", likes: 176,
        title: "💥 " + nm + " 홈런 폭발! 거품이라 했던 분들 다 줄 서세요", body: "담장을 넘기는 큰 타구에 홈 관중이 들썩였다. " + lineTxt + ".\n\n" + club + " 타선에 힘이 붙는다는 평가. 거품 논란에 정면으로 답한 한 방이었다.",
        comments: ["거품이라 했던 분들 다 줄 서세요", "너무 잘치는데 왜 우리팀임 ㅠㅠ", "얘는 진짜 사람인가?", "타격폼 봐라 진짜 예쁘다", "오늘 치킨은 내가 쏜다", "저 공이 찢어졌다는 소리가 들린다"] });
    } else if ((lg.h || 0) >= 2 && careerCommFlag(c, "bat:multi:" + bk)) {
      careerCommAdd(c, { src: "엠팍", tag: "분석", likes: 74,
        title: "🔥 " + nm + " 멀티히트 — " + lineTxt + " · 타격감 장난 아니다", body: "꾸준한 타격감. " + club + " 공격에 힘이 실렸다는 평가가 나온다. 상대 투수들이 이젠 피해 가기 바쁘다.",
        comments: ["이 정도면 상위 타선감", "얘 컨택이 어디서 나오는 거지", "볼넷 고르는 것도 좋아졌다", "다음 경기도 이 감각 유지하자"] });
    }
    if ((lg.so || 0) >= 2 && careerCommFlag(c, "bat:so:" + bk)) {
      careerCommAdd(c, { src: "야갤", tag: "잡담", likes: 58,
        title: "😤 " + nm + " 삼진 " + lg.so + "개… 방망이가 너무 무겁다", body: lineTxt + ". 타이밍이 계속 어긋나며 물러섰다.\n\n다음 경기 반등이 절실하다는 목소리가 크다.",
        comments: ["오늘은 그냥 넘어가자 다들", "특타 지시 내려라 진짜", "배트가 공에 늦는다 늦어", "다음 경기에서 증명하면 되지 뭐"] });
    }
    if ((lg.ab || 0) >= 3 && (lg.h || 0) === 0 && (lg.so || 0) < 2 && careerCommFlag(c, "bat:ohfor:" + bk)) {
      careerCommAdd(c, { src: "에펨코", tag: "잡담", likes: 44,
        title: "😮‍💨 " + nm + " " + lg.ab + "타수 무안타… 오늘 타선 진짜 숨 막히네;;", body: "잘 맞은 타구도 야수 정면으로 향했다. " + club + " 타선 전체가 답답한 하루였다.",
        comments: ["오늘 타선 진짜 숨 막히네;;", "운도 없었다 진짜", "다음 경기에서 터지면 된다", "그래도 타구질은 괜찮았잖아"] });
    }
  }
  // ── 고타율 / 슬럼프 (시즌 흐름) ──
  const abS = (c.season && c.season.ab) || 0, avgS = careerCommBatAvg(c);
  if (c.pos !== "P" && abS >= 9 && avgS >= 0.350 && careerCommFlag(c, "bat:hot:" + (c.year || 1) + ":" + Math.floor(c.games || 0))) {
    careerCommAdd(c, { src: "야갤", tag: "개념글", likes: 118,
      title: "📊 " + nm + " 타율 ." + Math.floor(avgS * 1000) + " — 거품이라 했던 분들 다 줄 서세요", body: "현재 시즌 " + abS + "타수 " + (c.season.h || 0) + "안타 · 타율 ." + avgS.toFixed(3).slice(2) + " · 홈런 " + (c.season.hr || 0) + "개.\n\n이 정도면 리그 상위권 타격감이다. 얘는 진짜 사람인가? 소리가 절로 나온다.",
      comments: ["거품이라 했던 분들 다 줄 서세요", "너무 잘치는데 왜 우리팀임 ㅠㅠ", "이감각 언제까지 갈까", "볼넷도 꾸준히 받으니 무섭다", "상대 투수들이 기죽었네"] });
  }
  if (c.pos !== "P" && abS >= 12 && avgS <= 0.150 && careerCommFlag(c, "bat:cold:" + (c.year || 1) + ":" + Math.floor(c.games || 0))) {
    careerCommAdd(c, { src: "엠팍", tag: "분석", likes: 51,
      title: "🥶 " + nm + " 타율 ." + Math.floor(avgS * 1000) + " 슬럼프… 감독님 오늘 작전 좀 아쉽다", body: "현재 " + abS + "타수 " + (c.season.h || 0) + "안타. 방망이가 완전히 죽었다.\n\n팬들 사이에서는 당분간 휴식을 주거나 타순을 내려야 한다는 의견이 나온다.",
      comments: ["오늘 타선 진짜 숨 막히네;;", "자세가 무너진 게 눈에 보인다", "감독님 오늘 작전 좀 아쉽다", "2군 내려서 폼 찾는 것도 방법이다"] });
  }
  // ── 병역 ──
  const m = careerMil(c);
  if (m && m.status === "none" && careerMilCanAct(c) && careerAge(c) >= 22 && careerCommFlag(c, "mil:ask:" + Math.min(3, careerAge(c) - 21))) {
    careerCommAdd(c, { src: "엠팍", tag: "속보", likes: 67,
      title: "❓ " + nm + " 군대는 언제 가나요? 상무냐 아시안게임이냐 | 팬들 갑론을박", body: "상무 입대설과 아시안게임 도전설이 동시에 흘러나온다. 아직 미필이라는 점에서 팬들 의견이 갈린다. OVR이 높으면 아시안게임 면제 카드가 낫다는 의견이 우세하다.",
      comments: ["상무 가면 경기 감각 살려서 좋다", "아시안게임 가서 금메달 따오자", "미필인데 언제까지 미룰 거임", "본인 결정이겠지 뭐"] });
  }
  if (m && m.status === "none" && m.defer && careerCommFlag(c, "mil:defer:" + (c.year || 1))) {
    careerCommAdd(c, { src: "뉴스", tag: "속보", likes: 88,
      title: "[속보] " + nm + ", 병역 보류 선언… \"아시안게임 금메달로 면제 받겠다\"", body: "국가대표 승선을 노리는 상황. 대표팀에서 우승하면 병역 면제, 탈락하면 미필로 남는다.\n\n팬들은 \"멘탈 강하다\"며 응원하고 있다.",
      comments: ["멘탈 강하다 진짜", "꼭 금메달 따자!", "가서 금메달 따오면 영웅이다", "탈락하면 어떻게 되냐 ㅋㅋ"] });
  }
  if (m && m.status === "exempt" && careerCommFlag(c, "mil:exempt")) {
    careerCommAdd(c, { src: "뉴스", tag: "속보", likes: 142,
      title: "[속보] " + nm + " 아시안게임 금메달 → 병역 면제 확정!", body: "병역 걱정 없는 커리어가 됐다. \"이제 야구에만 집중하겠다\" 소감.",
      comments: ["부럽다 진짜 ㅋㅋ", "축하합니다!!", "이제 야구만 하면 된다", "금메달이 인생 바꿨네"] });
  }
  if (m && m.status === "done" && careerCommFlag(c, "mil:done:" + (c.year || 1))) {
    careerCommAdd(c, { src: "엠팍", tag: "속보", likes: 96,
      title: "🎉 " + nm + " 제대 — 군필 복귀전 기대감", body: "복무를 마치고 돌아온다. 공백을 딛고 폼을 되찾으면 팀 전력에 큰 힘이 된다는 평가.",
      comments: ["군필 폼 기대해봅니다", "전역 후 첫 홈런 가자", "얼른 와서 팀 살려줘", "건강하게 돌아온 것만으로 성공"] });
  }
  // ── 계약서·이적·MLB 떡밥 ──
  if (c.pending && Array.isArray(c.pending.offers) && c.pending.offers.length && careerCommFlag(c, "rumor:" + (c.pending.year || 1) + ":" + c.pending.verdict)) {
    const names = c.pending.offers.map(function (o) { return o.short || o.name; }).join(", ");
    const stay = c.pending.stayOption ? (" vs " + (c.pending.stayOption.short || c.pending.stayOption.name) + " 잔류") : "";
    if (c.pending.from === "hs") {
      careerCommAdd(c, { src: "뉴스", tag: "속보", likes: 120,
        title: "🎉 [KBO 신인 드래프트] " + nm + " 지명! " + names + " … 어느 구단으로 갈까", body: "고교 3학년 졸업 시즌에 KBO 신인 드래프트 지명을 받았다.\n\n입단할 KBO 구단을 고르는 단계다. 팬들은 벌써부터 유니폼 합성에 열을 올리고 있다.",
        comments: ["드래프트 지명 축하!!", "KBO에서도 잘하자", "우리 팀으로 와라 제발", "고교 최대어 급임 ㅋㅋ", "어느 구단이든 성공하길"] });
    } else {
      careerCommAdd(c, { src: "야갤", tag: "속보", likes: 108,
        title: "✍️ [계약서 루머] " + nm + ", " + names + stay + "… 어디에 사인할까", body: (c.pending.verdict === "promoted" ? "상위 무대 영입 오퍼가 도착했다. 계약 기간과 연봉을 따져봐야 한다." : "이적 오퍼가 쏟아진다. 잔류가 유리할까, 이적이 나을까."),
        comments: ["연봉 보고 가자 ㅋㅋ", "주전 보장되는 곳으로", "여기 남으면 우승 가능한데", "계약서 사인 떴다는 소식 듣고 싶다", "어디 가든 응원한다"] });
    }
  }
  if (c.league === "kbo" && careerOvr(c) >= 82 && careerKboSeasonNo(c) >= CAREER_MLB_SEASONS && careerCommFlag(c, "mlb:" + (c.year || 1))) {
    careerCommAdd(c, { src: "뉴스", tag: "속보", likes: 166,
      title: "[스카우트 포착] MLB 구단 스카우트, " + nm + " 집중 관찰… 포스팅 떡밥 솔솔", body: "메이저리그 수개 구단 스카우트가 최근 경기 직관 명단에 이름을 올렸다.\n\n포스팅 요건(KBO " + CAREER_MLB_SEASONS + "시즌+ · OVR 82+ · S/A급 성적)을 넘긴 상태다.",
      comments: ["메이저 가서도 통할까", "포스팅 가즈아", "너무 잘치는데 왜 우리팀임 ㅠㅠ 곧 떠나겠네", "MLB 가면 응원한다", "포스팅 금액 궁금하다"] });
  }
}
function careerCommEnsure(c) {
  if (!c) return;
  if (!Array.isArray(c.community)) c.community = [];
  if (!c.community.length) {
    const club = careerClubShort(c.club);
    if (c.league === "hs") {
      careerCommAdd(c, { src: "엠팍", tag: "분석", likes: 42,
        title: "[" + club + "] " + c.pos + " " + c.name + ", 스카우트 리포트 '전국 상위권 유망주' — 얘는 진짜 사람인가?", body: "수비 첫발과 어깨가 이미 프로급이라는 평가. 타격까지 자리 잡으면 KBO 드래프트 상위 지명이 확실시된다는 전망.\n\n고교 무대에서는 이미 적수가 없다는 말까지 나온다.",
        comments: ["이 친구 진짜 크는 중", "우리 팀 지명 가자 ㅋㅋ", "고교에서 저 정도면 반칙 아님?", "타격만 터지면 1순위 각", "직접 보러 가야겠다"] });
      careerCommAdd(c, { src: "에펨코", tag: "잡담", likes: 28,
        title: club + " " + c.name + " KBO 지명 가능할까? 다들 어떻게 보냐", body: "고교 시즌 평가만 잘 받으면 된다고 봄. OVR 60을 넘기면 드래프트 지명 조건 충족이라는 얘기가 있어.",
        comments: ["지명은 가겠지 ㅋㅋ", "성적도 돼야 함", "요즘 스카우트들 눈이 높다", "고교 3년 내내 해야 한다"] });
      careerCommAdd(c, { src: "야갤", tag: "개념글", likes: 65,
        title: "고교야구 " + club + " " + c.name + " 직관 후기 — 얘 진짜 프로 가겠는데?", body: "수비 범위가 장난이 아니다. 어깨도 좋고 스텝이 이미 성인 선수 수준이다.\n\n고교 대회에서 저런 수비는 처음 봤다.",
        comments: ["영상 없이 말만 하면 믿기 어렵다", "나도 어제 봤는데 진짜였다", "고교 대회가 너무 좁다", "KBO 가면 적응할 듯", "응원하러 직관 간다"] });
    } else if (c.league === "kbo") {
      careerCommAdd(c, { src: "엠팍", tag: "분석", likes: 58,
        title: "[" + club + "] " + c.name + " 입단 — 신인왕 후보로 점찍었다", body: club + "가 " + c.name + "을(를) 주전 경쟁에 바로 투입한다. 훈련태도가 좋다는 소문도 돈다.\n\n팬들은 벌써부터 신인왕 얘기를 꺼내고 있다.",
        comments: ["첫 시즌 기대된다", "주전 자리 꼭 잡자", "우리 팀에 이런 선수가", "신인왕 가자!", "타격이 관건이다"] });
      careerCommAdd(c, { src: "야갤", tag: "개념글", likes: 94,
        title: "신인 " + c.name + " 보고서 — \"수비는 이미 프로급\" … 얘는 진짜 사람인가?", body: "스카우트 리포트에는 \"첫발과 송구가 좋고, 타격은 시즌을 거치며 늘 것\"이라고 적혀 있다.\n\n고교 시절 영상이 다시 돌면서 팬들이 기대에 부풀고 있다.",
        comments: ["수비 좋으면 주전 금방 찬다", "타격만 터지면 대박", "이 정도면 신인왕 각 아님?", "다이빙 한 번 보여주면 팬심 완전히 잡는다"] });
      careerCommAdd(c, { src: "에펨코", tag: "잡담", likes: 33,
        title: "우리 팀 신인 " + c.name + " 연봉 얼마나 받았을까 ㅋㅋ", body: "입단 계약 조건이 공개되진 않았지만, 신인 기준선은 비슷할 거라는 얘기.",
        comments: ["신인은 다 비슷하지", "성적 내면 연봉 협상에서 이긴다", "일단 밥값은 해야 한다", "기대보다 실망이 크면 욕 먹는다"] });
    } else {
      careerCommAdd(c, { src: "뉴스", tag: "속보", likes: 70,
        title: c.name + ", " + club + " 입단… \"메이저에서 증명하겠다\"", body: "한국에서 이름을 날린 뒤 당당히 메이저 무대를 밟았다.\n\n현지 팬들은 아직 이름이 낯설지만, 수비·주력은 이미 메이저 평균 이상이라는 평가다.",
        comments: ["메이저 가는 선수들 대단", "잘 적응하길", "여기서도 잘하자", "한국인 내야수 계보 잇자"] });
      careerCommAdd(c, { src: "엠팍", tag: "분석", likes: 46,
        title: "MLB " + club + " " + c.name + " 스카우팅 리포트 — 수비·주력은 통한다", body: "수비와 주력은 이미 메이저 평균 이상. 타격 생산성만 받쳐 주면 주전 각이라는 평가.",
        comments: ["MLB도 가는구나", "여기서도 잘하자", "적응이 관건이지", "주전 경쟁이 만만치 않다"] });
      careerCommAdd(c, { src: "야갤", tag: "잡담", likes: 39,
        title: "MLB 간 " + c.name + " 다들 어떻게 생각함? 나는 기대된다 ㅋㅋ", body: "한국 선수가 메이저에서 뛰는 걸 보는 게 벌써부터 설렌다.",
        comments: ["기대된다 진짜", "초반 적응만 잘하면 된다", "응원한다", "현지 중계도 챙겨봐야지"] });
    }
  }
  careerCommAddState(c);
}
function careerCommMore(c) {
  if (!c) return null;
  const club = careerClubShort(c.club), nm = c.name;
  const m = careerMil(c);
  const stk = careerCommTeamStreak(c);
  const avgS = careerCommBatAvg(c), abS = (c.season && c.season.ab) || 0;
  const pool = [];
  if (c.league === "hs") {
    pool.push({ src: "엠팍", tag: "개념글", likes: 72, title: "[" + club + "] " + nm + " 타격 폼 물올랐다… 프로 스카우트 줄줄이", body: "최근 3경기 연속 강한 타구. 하체 중심 이동이 좋아졌다는 지적.\n\n스카우트들이 관중석에서 계속 메모하는 모습이 포착됐다.", comments: ["폼 진짜 예쁘다", "지명 확정 가자", "얘는 진짜 사람인가? 고교에서 저걸 친다고?", "최근 타구 속도 장난 아니다", "상위 지명 각"] });
    pool.push({ src: "에펨코", tag: "잡담", likes: 44, title: "야 " + club + " " + nm + " 다음 대회 직관 가는 사람 있음?", body: "계속 직관 후기가 올라오는데 궁금해서. 수비 범위가 넓다는 말만 보인다.", comments: ["나 갈 예정", "자리 좋은 데 미리 잡아둬라", "응원 준비 완료", "고교 대회 직관 재밌다"] });
    pool.push({ src: "야갤", tag: "분석", likes: 55, title: "\"고교 " + nm + "\" 수비 범위 데이터 떴다 — 왜 프로가 프로인지 보여준다", body: "수비 시프트에 따른 범위가 또래 평균보다 크게 넓다는 분석이 나왔다.", comments: ["숫자가 말해준다", "이 정도면 스카우트들이 먼저 연락하지", "고교 무대가 좁아 보이는 이유다", "타격도 저렇게 치면 반칙"] });
  } else {
    pool.push({ src: "엠팍", tag: "분석", likes: 61, title: "데이터로 본 " + nm + " — " + careerStageText(c) + " 지표", body: "경기당 처리 " + ((c.season.po || 0) + (c.season.a || 0)) + ", 실책 " + (c.season.errors || 0) + ". 안정감이 붙었다는 분석.\n\n특히 첫발 속도가 리그 상위권이라는 평가다.", comments: ["숫자가 말해준다", "이대로만 가자", "수비는 이미 검증됐다", "얘는 진짜 사람인가? 수비 범위 실화냐"] });
    pool.push({ src: "야갤", tag: "잡담", likes: 82, title: nm + " vs 리그 동포지션 비교 — 누가 낫냐?", body: "수비는 " + nm + "이 낫다는 글이 많고, 타격은 아직 논쟁 중이다.\n\n댓글창이 벌써 뜨겁다.", comments: ["무조건 " + nm, "타격은 좀 더 봐야", "수비 하나만으로도 먹고간다", "거품이라 했던 분들 다 줄 서세요", "지금은 " + nm + "이 정답이다"] });
    pool.push({ src: "뉴스", tag: "분석", likes: 49, title: "\"" + nm + "\" 훈련 비화 — 쉬는 날도 개인 훈련", body: "쉬는 날도 개인 훈련을 놓지 않는다는 후문이다. 구단 관계자는 \"태도가 어린 선수답지 않다\"고 말했다.", comments: ["노력형은 안 망한다", "존경합니다", "이런 선수가 팀 분위기를 끌어올린다", "성실함은 배신하지 않는다"] });
    pool.push({ src: "에펨코", tag: "잡담", likes: 37, title: "우리 팀 " + nm + " 유니폼 입고 직관 간 후기", body: "선수 얼굴을 가까이서 봤는데, 정말 열심히 뛰더라. 수비 하나하나에 진심이 보였다.", comments: ["직관 최고", "나도 다음 홈경기 가야겠다", "응원하면 힘난다", "유니폼 사러 간다"] });
    if (stk >= 2) pool.push({ src: "야갤", tag: "개념글", likes: 96, title: "🔥 " + club + " " + stk + "연승 분위기 타는데 — 지금이 최고의 타이밍이다", body: club + "이 " + stk + "연승으로 완전히 달아올랐다. 팬들 입장에서 이보다 즐거울 수 없다.\n\n가을야구까지 가면 진짜 전설 쓸 수 있다.", comments: ["이 분위기 유지하자", "다음 경기도 이긴다", "감독님 오늘 작전 좀 아쉽다 → 아 잘하고 있네", "우승 가자!!"] });
    if (stk <= -2) pool.push({ src: "엠팍", tag: "잡담", likes: 66, title: "🥶 " + club + " " + (-stk) + "연패… 이제는 분위기가 무서운데", body: club + "이 " + (-stk) + "연패로 분위기가 가라앉았다. 타선이 살아나야 반등이 가능하다.", comments: ["완전 난타당했네 아이고", "다음 경기는 이겨야 한다", "감독님 오늘 작전 좀 아쉽다", "그래도 응원한다"] });
    if (c.pos !== "P" && abS >= 6 && avgS >= 0.333) pool.push({ src: "야갤", tag: "개념글", likes: 112, title: "너무 잘치는데 왜 우리팀임 ㅠㅠ — " + nm + " 이대로면 잡아야 한다", body: "현재 타율 ." + avgS.toFixed(3).slice(2) + ". 이 정도면 팀 타선에서 확실하게 중심을 잡아주는 수준이다.", comments: ["거품이라 했던 분들 다 줄 서세요", "너무 잘치는데 왜 우리팀임 ㅠㅠ", "이 감각 유지하자", "재계약 빨리 하자"] });
    if (c.pos !== "P" && abS >= 8 && avgS <= 0.180) pool.push({ src: "엠팍", tag: "잡담", likes: 53, title: "😮‍💨 " + nm + " 타율 ." + avgS.toFixed(3).slice(2) + "… 오늘 타선 진짜 숨 막히네;;", body: "슬럼프가 길어지고 있다. 팬들은 타순 조정이 필요하다고 말한다.", comments: ["오늘 타선 진짜 숨 막히네;;", "편하게 쉬게 해라", "자세부터 다시 잡아야 한다", "다음 경기에 터진다"] });
    if (c.league === "kbo") pool.push({ src: "야갤", tag: "속보", likes: 78, title: "[가을야구] " + club + " 이대로면 5강 경쟁 가능하다는데? 지금 순위 보셈", body: "현재 순위표를 보면 상위권 경쟁이 치열하다. 남은 경기 결과에 따라 가을야구 티켓이 갈릴 전망이다.", comments: ["가을야구 가자!!", "여기서 연승하면 된다", "남은 경기가 진짜 중요", "매경기 결승전이다"] });
  }
  if (m && m.status === "none") pool.push({ src: "엠팍", tag: "속보", likes: 59, title: nm + " 병역 선택은? — \"" + (m.defer ? "아시안게임 간다는데" : "아직 미정") + "\"", body: "팬들은 빠른 정리를 바라는 분위기다.\n\n상무와 아시안게임 사이에서 갑론을박이 이어지고 있다.", comments: ["아시안게임 금메달 가자", "상무도 좋은 선택", "미필인데 빨리 정리하는 게 낫지", "본인이 알아서 하겠지"] });
  if (m && (m.status === "sangmu" || m.status === "active")) pool.push({ src: "뉴스", tag: "속보", likes: 41, title: nm + (m.status === "sangmu" ? " 상무 복무 중… 구단 \"돌아오면 바로 쓴다\"" : " 현역 복무 중… 복귀 날짜만 기다린다"), body: "복무 중 기량 유지가 관건이라는 평가다.\n\n팀 동료들은 \"제대하면 주전으로 쓰자\"고 말한다.", comments: ["얼른 돌아와", "건강하게 제대해", "복무 중에도 야구 못 잃지 않았으면", "기다린다"] });
  if (c.league === "kbo" && careerOvr(c) >= 82) pool.push({ src: "뉴스", tag: "속보", likes: 104, title: "MLB 포스팅 가능성? — " + nm + " 스카우트 관심 집중", body: "포스팅 요건을 넘긴 상태라는 평가가 나온다. KBO " + CAREER_MLB_SEASONS + "시즌 이상과 S/A급 성적이 관건이다.", comments: ["메이저 가자!", "포스팅 금액 궁금하다", "가기 전에 우승 한 번 하자", "다들 응원한다"] });
  const recentTitles = (c.community || []).slice(0, 5).map(function (p) { return p.title; });
  const fresh = pool.filter(function (p) { return recentTitles.indexOf(p.title) < 0; });
  const cand = fresh.length ? fresh : pool;
  const pick = cand[Math.floor(Math.random() * cand.length)];
  const added = careerCommAdd(c, pick);
  saveCareer();
  return added;
}
function careerCommOpinion(c) {
  const m = careerMil(c), out = [];
  if (c.league === "hs") out.push({ t: "고교 유망주 주목도", b: c.name + " — 스카우트 평가 " + (careerOvr(c) >= 60 ? "상위 지명권" : "지명 가능권") });
  else if (c.league === "kbo") out.push({ t: "리그 내 입지", b: careerClubName(c.club) + " " + c.pos + " — " + careerOvrGrade(careerOvr(c)) + "등급 기량 · " + careerStageText(c) });
  else out.push({ t: "MLB 입지", b: careerClubName(c.club) + " " + c.pos + (c.goals && c.goals.allStar ? " · 올스타 달성" : " · 올스타 도전") });
  if (m.status === "none") {
    const h = careerHash(c.name);
    out.push({ t: "병역 여론", b: m.defer ? "병역 보류 중 — '아시안게임 우승 가자' 여론이 다수" : ("'아시안게임 도전 " + (35 + h % 20) + "% vs 상무 입대 " + (30 + (h >> 3) % 20) + "%'") });
  } else if (m.status === "exempt") out.push({ t: "병역 여론", b: "\"면제 확정, 이제 야구만 하자\"" });
  else if (m.status === "done") out.push({ t: "병역 여론", b: "\"군필 폼 기대된다\"" });
  else out.push({ t: "병역 여론", b: (m.status === "sangmu" ? "상무" : "현역") + " 복무 중 — \"제대하면 주전 각\"" });
  const h = c.history && c.history.length ? c.history[c.history.length - 1] : null;
  const stk = careerCommTeamStreak(c);
  out.push({ t: "최신 여론", b: h ? (careerHistYearText(h) + " " + h.grade + "등급 평가 · " + (stk >= 2 ? ("최근 " + stk + "연승 분위기") : (stk <= -2 ? ("최근 " + (-stk) + "연패 침체") : "다음 시즌 기대"))) : (stk >= 2 ? ("최근 " + stk + "연승 분위기") : "고교 시즌 첫 평가를 기다리는 중") });
  return out.slice(0, 3);
}

// ═════════════════════════════════════════════════════════════
// 30차: 중간중간 오는 카톡/메시지 이벤트 — 핵심 경기 후 확률적(첫 1~2경기 확정 + 이후 60%) 도착
//   · 발신자: 감독님 · 주장 선배 · 에이전트 · 동기 친구 · 어머니 · 구단 홍보팀 · 기자 · 타격코치 · 후배 · 아버지
//   · 2~3개 선택지 → 인기·팀 케미·훈련 포인트(trainPts)·스텟 XP·커뮤니티 새 글 실제 반영 + 답장 말풍선
//   · c.messages 배열로 localStorage 저장 (careerSanitize 마이그레이션)
// ═════════════════════════════════════════════════════════════
const CAREER_MSG_TEMPLATES = [
  { key: "coach_extra", from: "감독님", emoji: "🧢", text: function (c) { return "오늘 경기 잘 봤다, " + c.name + "아. 내일 팀 훈련 끝나고 특타 한 번 더 돌릴까? 네 폼이 팀 분위기를 좌우한다."; },
    choices: [
      { label: "네, 감독님! 일찍 나오겠습니다", reply: "그래, 내일 9시까지 나와라. 배트는 내가 챙겨두겠다.", fx: { chem: 4, trainPts: 1, xp: { con: 18 } } },
      { label: "체력 관리도 같이 부탁드립니다", reply: "좋은 생각이다. 회복 프로그램을 같이 넣지.", fx: { chem: 3, xp: { sta: 20, eye: 10 } } },
      { label: "감독님 판단대로 하겠습니다", reply: "그럼 내일 특타 시작이다. 늦지 마라.", fx: { pop: 1, chem: 2, trainPts: 1, xp: { con: 10 } } }
    ] },
  { key: "captain_dinner", from: "주장 선배", emoji: "⚾", text: "오늘 이겼으니까 저녁에 팀 회식 가자. 감독님도 오신대. 다들 갈 거야?",
    choices: [
      { label: "당연히 가야죠! 바로 갑니다", reply: "ㅋㅋ 좋아, 7시에 본부석 앞이다. 늦지 마라.", fx: { chem: 6, pop: 1 } },
      { label: "다음 경기 준비도 있으니 한 잔만 하고 빠질게요", reply: "그래 그 정도면 충분하지. 무리하지 마라.", fx: { chem: 4, xp: { sta: 15 } } },
      { label: "오늘은 몸 컨디션이 안 좋아서 쉴게요", reply: "알겠어, 푹 쉬어. 다음에 같이 가자.", fx: { chem: -2, xp: { sta: 10 } } }
    ] },
  { key: "pr_cf", from: "구단 홍보팀", emoji: "📣", text: "지역 은행 광고 모델 제의가 왔어요. 촬영은 다음 주 목요일 반나절이면 끝납니다. 어떻게 하실래요?",
    choices: [
      { label: "좋아요, 촬영 참여하겠습니다", reply: "감사합니다! 일정표 보내드릴게요.", fx: { pop: 7, chem: 1, comm: function (c) { return { src: "야갤", tag: "개념글", likes: 121, title: "[개념글] " + c.name + " 은행 광고 찍는다는데 얘 얼굴 진짜 잘생겼네", body: "구단 홍보팀이 지역 은행 광고 모델 제의를 받아들였다.\n\n팬들은 벌써부터 포스터 나오면 사러 가겠다는 반응이다.", comments: ["이 얼굴로 광고 찍으면 은행 사람 늘겠다", "얘는 진짜 사람인가? 얼굴도 되네", "나도 저 은행 쓸게", "광고비는 얼마 받은 거야 ㅋㅋ"] }; } } },
      { label: "일단 경기에 집중하고 싶습니다", reply: "네, 선수 의견 존중합니다. 팀 훈련 일정 우선으로 잡을게요.", fx: { chem: 3, pop: 1 } }
    ] },
  { key: "pr_fansign", from: "구단 홍보팀", emoji: "📣", text: "주말 홈경기 전에 팬 사인회 30분 잡으려고 합니다. 가능하실까요?",
    choices: [
      { label: "좋아요! 팬들 만나는 건 언제든 환영입니다", reply: "그럼 토요일 15시 30분으로 공지 올릴게요.", fx: { pop: 6, chem: 1, comm: function (c) { return { src: "엠팍", tag: "개념글", likes: 97, title: "토요일 " + c.name + " 팬 사인회 온다는데 직관 가는 사람?", body: "홈경기 전 30분 사인회가 열린다. 줄 서는 사람이 많을 거라는 예상이 벌써 나온다.", comments: ["나 간다 무조건", "줄 얼마나 기나", "사인 하나 받아야지", "직관 가는 보람 있겠다"] }; } } },
      { label: "훈련과 겹치지 않게 시간 조절해 주세요", reply: "네, 훈련 끝나는 대로 배치하겠습니다.", fx: { pop: 3, chem: 2 } }
    ] },
  { key: "reporter_q", from: "기자", emoji: "✍️", text: "오늘 경기 인터뷰 한 줄 부탁합니다. 어떻게든 기사에 쓸게요.",
    choices: [
      { label: "\"팀 덕분입니다. 동료들이 다 해줬어요.\"", reply: "감사합니다! 멋진 인터뷰네요.", fx: { chem: 5, pop: 2 } },
      { label: "\"제 실력이 좋았던 것 같습니다.\"", reply: "자신감이 대단하시네요. 그대로 쓸게요.", fx: { pop: 6, chem: -2 } },
      { label: "\"다음 경기에서 또 보여주겠습니다.\"", reply: "그 한마디로 가겠습니다.", fx: { pop: 3, chem: 1, comm: function (c) { return { src: "야갤", tag: "속보", likes: 68, title: "✍️ " + c.name + " \"다음 경기에서 또 보여주겠습니다\" — 패기 미쳤다", body: "승리 인터뷰에서 남긴 한마디가 팬들의 기대감을 키웠다.", comments: ["이 패기 좋다", "내일도 기대해", "말한 대로 보여줘라", "오늘은 진짜 잘했다"] }; } } }
    ] },
  { key: "mom_call", from: "어머니", emoji: "👩", text: "밥은 먹었니? 요즘 얼굴이 야윈 것 같아. 주말에 집에 안 올래?",
    choices: [
      { label: "잘 먹고 있어요, 걱정 마세요. 주말에 갈게요", reply: "그래, 네가 좋아하는 갈비 해둘게.", fx: { chem: 2, pop: 1, xp: { sta: 15 } } },
      { label: "오늘 홈런 쳤어요!", reply: "어머나 축하해! 영상 보내줘.", fx: { pop: 2, chem: 3 } },
      { label: "요즘 경기가 빡세서 다음에 갈게요", reply: "알았어, 몸 챙겨 먹어. 엄마가 영상 보며 응원할게.", fx: { chem: 1, xp: { sta: 10 } } }
    ] },
  { key: "agent_talk", from: "에이전트", emoji: "🕴️", text: function (c) { return "요즘 스카우트들 " + c.name + " 이름 계속 언급해. 연봉 협상 카드로 좋은 흐름이야."; },
    choices: [
      { label: "좋은 기회라면 열려 있습니다", reply: "알겠어. 조건 나오면 바로 공유할게.", fx: { pop: 4, chem: -1, xp: { con: 12 } } },
      { label: "지금 팀에 집중하고 싶습니다", reply: "좋아, 그 태도 팀에도 다 알려질 거야.", fx: { chem: 5, pop: 1 } },
      { label: "구단에 좋은 인상 남기게 부탁해요", reply: "ㅋㅋ 그건 내가 이쪽 전문이지. 맡겨둬.", fx: { pop: 2, chem: 2 } }
    ] },
  { key: "slump_talk", from: "타격코치", emoji: "🎯", text: "최근에 배트가 늦게 나오는 게 보인다. 내일 경기 전에 폼 영상 같이 볼까?",
    choices: [
      { label: "네, 일찍 나와서 같이 봐주세요", reply: "좋아, 내일 10시에 분석실에서 보자.", fx: { trainPts: 1, xp: { con: 25, eye: 10 } } },
      { label: "영상부터 혼자 분석해 보겠습니다", reply: "그래, 궁금한 거 있으면 말해라.", fx: { xp: { eye: 20, con: 12 } } },
      { label: "배트 스윙은 원래 내 폼입니다", reply: "그 폼이 문제라니까. 영상은 봐 둬라.", fx: { chem: -2, pop: 1 } }
    ] },
  { key: "friend_kakao", from: "동기 친구", emoji: "📱", text: function (c) { return "야 오늘 경기 개쩔던데 ㅋㅋㅋ 우리 반에서 난리 났다. 야구 갤에도 " + c.name + " 글 올라왔더라"; },
    choices: [
      { label: "ㅋㅋ 고마워, 다음 경기도 이기자", reply: "ㄹㅇ 기대할게 ㅋㅋ", fx: { pop: 3, chem: 1 } },
      { label: "갤 들어가서 댓글 구경 좀 해야겠다", reply: "ㅋㅋㅋㅋ 보다가 자기 욕 보면 어쩌려고", fx: { pop: 2, comm: function (c) { return { src: "야갤", tag: "잡담", likes: 59, title: c.name + " 이름 검색해보면 지금 난리 났음 ㅋㅋㅋ 직관 간 애들 후기 봐라", body: "오늘 경기 직관 후기가 쏟아지고 있다. 현장에서 본 수비가 특히 화제다.", comments: ["나도 봤다 진짜 미쳤음", "직관 가지 않은 게 후회된다", "영상 올려줘라", "다음 경기 직관 각"] }; } } },
      { label: "수업 때는 집중해라 ㅋㅋ", reply: "ㅋㅋㅋㅋ 알았어 알았어", fx: { pop: 1, chem: 1, xp: { eye: 10 } } }
    ] },
  { key: "junior_ask", from: "후배 선수", emoji: "🧢", text: "선배님, 내일 수비 스텝 어떻게 준비하시는지 여쭤봐도 될까요?",
    choices: [
      { label: "같이 영상 보면서 하나씩 짚어주지", reply: "감사합니다! 내일 일찍 찾아뵙겠습니다.", fx: { chem: 4, xp: { fld: 18, arm: 8 } } },
      { label: "그냥 반응 속도다. 많이 맞아보면 된다", reply: "네... 열심히 해보겠습니다.", fx: { pop: 1, chem: 1, xp: { fld: 10 } } },
      { label: "수비는 첫발이 전부다. 발부터 빠르게", reply: "아, 첫발이요... 메모하겠습니다!", fx: { chem: 3, xp: { spd: 15, fld: 8 } } }
    ] },
  { key: "pr_vlog", from: "구단 홍보팀", emoji: "📣", text: "구단 유튜브 '선수 브이로그' 5분만 찍어도 될까요? 팬들 반응이 좋다고 하더라구요.",
    choices: [
      { label: "재밌겠네요, 찍죠!", reply: "감사합니다! 내일 경기 전에 카메라 기사 보낼게요.", fx: { pop: 5, chem: 1 } },
      { label: "조용히 지내고 싶어요", reply: "네, 담에 기회 되면 다시 여쭤볼게요.", fx: { chem: 1 } },
      { label: "팀원들이랑 같이 찍으면 더 좋죠", reply: "아, 그거 좋네요! 주장 선배님께도 말씀드려 볼게요.", fx: { pop: 3, chem: 3 } }
    ] },
  { key: "family_event", from: "아버지", emoji: "👨", text: "이번 주 할머니 생신인데 시간 되니? 다들 너 보고 싶어 한다.",
    choices: [
      { label: "경기 일정 보고 꼭 가겠습니다", reply: "그래, 시간 맞춰서 연락해라.", fx: { chem: 3, pop: 1 } },
      { label: "이번 주는 경기가 있어서 다음에 갈게요", reply: "할머니가 아쉬워하시겠다. 영상통화라도 해라.", fx: { chem: 1, xp: { sta: 10 } } },
      { label: "생신 선물은 제가 챙겨서 보낼게요", reply: "ㅋㅋ 다 커서 씀씀이도 좋아졌네. 고맙다.", fx: { chem: 2, pop: 2 } }
    ] },
  { key: "captain_shift", from: "주장 선배", emoji: "⚾", text: "내일 경기 전에 수비 시프트 회의할 때 네 의견이 필요해. 15분만 일찍 오자.",
    choices: [
      { label: "좋아요, 일찍 가서 볼게요", reply: "고맙다. 데이터 뽑아놓을게.", fx: { chem: 4, xp: { fld: 20 } } },
      { label: "내 수비는 걱정 말고 제가 맡겠습니다", reply: "ㅋㅋ 그 말 믿는다.", fx: { chem: 2, pop: 2 } },
      { label: "상대 타자 땡기는 쪽으로 가죠", reply: "오, 그거 좋은데? 그걸로 밀어붙여 보자.", fx: { chem: 3, xp: { fld: 12 }, pop: 1 } }
    ] },
  { key: "pr_sns", from: "구단 홍보팀", emoji: "📣", text: "팬들한테 SNS로 짧은 영상 인사 하나 부탁해도 될까요? 오늘 이기면 더 좋고요.",
    choices: [
      { label: "좋아요! 바로 찍을게요", reply: "고맙습니다! 구단 계정에 바로 올릴게요.", fx: { pop: 5, chem: 1 } },
      { label: "오늘은 푹 쉬고 내일 찍겠습니다", reply: "네, 편하실 때 해주세요.", fx: { pop: 1, xp: { sta: 15 } } },
      { label: "팬들께 감사하다고 전해주세요", reply: "그 마음 그대로 영상에 담아야겠네요. 감사합니다!", fx: { pop: 3, chem: 2 } }
    ] }
];
function careerMsgEnsure(c) {
  if (!c) return [];
  if (!Array.isArray(c.messages)) c.messages = [];
  c.messages = c.messages.filter(function (m) { return m && typeof m === "object" && m.id && m.text; });
  if (c.messages.length > 24) c.messages.length = 24;
  return c.messages;
}
function careerMsgUnread(c) {
  return careerMsgEnsure(c).filter(function (m) { return !m.read; }).length;
}
function careerMsgSpawn(c, tplKey) {
  if (!c) return null;
  const msgs = careerMsgEnsure(c);
  let pool = CAREER_MSG_TEMPLATES;
  if (tplKey) {
    const t = pool.filter(function (x) { return x.key === tplKey; });
    if (t.length) pool = t;
  } else {
    const recent = msgs.slice(0, 5).map(function (m) { return m.tpl; });
    const fresh = pool.filter(function (t) { return recent.indexOf(t.key) < 0; });
    if (fresh.length) pool = fresh;
  }
  const tpl = pool[Math.floor(Math.random() * pool.length)];
  if (!tpl) return null;
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  const txt = (typeof tpl.text === "function") ? String(tpl.text(c)) : String(tpl.text);
  const msg = {
    id: "m" + d.getTime().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
    tpl: tpl.key, from: tpl.from, emoji: tpl.emoji, time: hh + ":" + mm, text: txt,
    choices: tpl.choices.map(function (ch) { return { label: ch.label, reply: ch.reply, fx: (typeof ch.fx === "function") ? ch.fx(c) : ch.fx }; }),
    chosen: null, reply: null, fxOut: null, read: false, at: Date.now()
  };
  msgs.unshift(msg);
  if (msgs.length > 24) msgs.length = 24;
  saveCareer();
  return msg;
}
function careerMsgMaybeSpawn(c, out) {
  if (!c || !out) return null;
  const keyGame = !!(out.keyGame || c.league !== "kbo" || out.postseason);
  if (!keyGame) return null;
  const msgs = careerMsgEnsure(c);
  let go = false;
  if (msgs.length < 2) go = true;                       // 첫 1~2경기 확정
  else go = Math.random() < 0.6;                        // 이후 ~60%
  if (!go) return null;
  return careerMsgSpawn(c);
}
function careerMsgApplyFx(c, fx) {
  fx = fx || {};
  const out = { pop: 0, chem: 0, trainPts: 0, trainPtsAfter: null, xp: [], levels: [], comm: null };
  if (fx.pop) { const b = c.popularity == null ? 50 : c.popularity; c.popularity = clamp(b + fx.pop, 0, 100); out.pop = c.popularity - b; }
  if (fx.chem) { const b = c.chemistry == null ? 50 : c.chemistry; c.chemistry = clamp(b + fx.chem, 0, 100); out.chem = c.chemistry - b; }
  // 85차(v0.82): 집중 훈련(trainPts) 폐지 — 메시지 이벤트의 훈련 기회 보상 제거 (SP 는 경기 종료·시즌 결산·승급에서만)
  if (fx.xp) for (const k in fx.xp) {
    if (c.stats && c.stats[k] != null && typeof careerXpGrant === "function") {
      const it = careerXpGrant(c, k, fx.xp[k]);
      if (it) { out.xp.push({ key: k, label: CAREER_STAT_LABEL[k] || k, delta: it.delta, stat: it.stat, statBefore: it.statBefore, leveled: it.leveled, lv: it.lv }); if (it.leveled) out.levels.push({ key: k, from: it.statBefore, to: it.stat }); }
    }
  }
  if (fx.comm) {
    const spec = (typeof fx.comm === "function") ? fx.comm(c) : fx.comm;
    if (spec && typeof careerCommAdd === "function") { const p = careerCommAdd(c, spec); out.comm = p ? { id: p.id, title: p.title } : null; }
  }
  saveCareer();
  return out;
}
function careerMsgChoose(c, msgId, idx) {
  c = c || (typeof career !== "undefined" && career) || (typeof S !== "undefined" ? S.career : null);
  if (!c) return null;
  const msgs = careerMsgEnsure(c);
  const m = msgs.find(function (x) { return x.id === msgId; });
  if (!m || m.chosen != null) return null;
  const ch = m.choices && m.choices[idx]; if (!ch) return null;
  const fxOut = careerMsgApplyFx(c, ch.fx);
  m.chosen = idx; m.read = true; m.reply = ch.reply; m.fxOut = fxOut; m.chosenAt = Date.now();
  saveCareer();
  if (typeof playSound === "function") playSound("nice");
  return { ok: true, msg: m, choice: ch, fx: fxOut };
}
// ═════════════════════════════════════════════════════════════
// 18차: KBO 전체 선수단(1,037명) 연동 · 자동 시뮬 · 개인 기록 누적 · 가을야구
// ═════════════════════════════════════════════════════════════

// 현재 'KBO 로테이션·선발'용 경기 번호 — 정규시즌은 라운드(c.games), 가을야구는 정규 144 이후 시리즈·차전 번호
function careerKboGameNo(c) {
  if (c && c.postseason && c.postseason.series && c.postseason.active) return KBO_SEASON_GAMES + (c.postseason.series.stageIdx || 0) * 12 + (c.postseason.series.gameNo || 1);
  return (c && c.games != null) ? c.games : 0;
}

// 18차: 1군 전체 로스터의 불펜 투수(핵심 140명 외) — 선발 로테이션 뒤에 명단으로만 합류(경기 선발은 항상 핵심 5인 로테이션)
function careerKboBullpenExtra(clubId, corePitchers) {
  const arr = (typeof KBO_FULL_ROSTER !== "undefined" && KBO_FULL_ROSTER[clubId]) || [];
  const core = careerKboCoreNames(clubId);
  const alias = (typeof KBO_FULL_CORE_ALIAS !== "undefined") ? KBO_FULL_CORE_ALIAS : {};
  const out = [];
  for (let i = 0; i < arr.length && out.length < 4; i++) {
    const a = arr[i], nm = a[0], pos = a[2], grp = a[3], bt = a[4] || "";
    if (grp !== "1") continue;
    if (!(pos === "P" || pos === "SP" || pos === "RP" || pos === "CL")) continue;
    if (core[nm] || (alias[nm] && core[alias[nm]])) continue;
    if (corePitchers.some(function (p) { return p.name === nm; })) continue;
    out.push({ num: a[1] || "", name: nm, era: "—", velo: 0, role: "RP", throws: bt.indexOf("좌투") === 0 ? "좌" : "우", arsenal: ["four", "slider", "change"], sig: "직구",
      tat: { vel: 55, ctl: 55, brk: 55, sta: 55 }, bullpen: true });
  }
  return out;
}

// 구단 핵심 140명 이름 집합 (KBO_ROSTERS 그대로 — 상세 스텟·공식 구종 100% 보존)
// 27차: benchObj(핵심 백업) 포함 · fill(1군 비핵심 보충) 제외
function careerKboCoreNames(clubId) {
  const r = KBO_ROSTERS[clubId]; const out = {};
  if (!r) return out;
  (r.lineupObj || []).forEach(function (p) { if (!p.fill) out[p.name] = true; });
  (r.benchObj || []).forEach(function (p) { out[p.name] = true; });
  (r.pitchers || []).forEach(function (p) { out[p.name] = true; });
  return out;
}
function careerKboCoreEntries(clubId) {
  const r = KBO_ROSTERS[clubId]; const out = {};
  if (!r) return out;
  (r.lineupObj || []).forEach(function (p) { if (!p.fill) out[p.name] = p; });
  (r.benchObj || []).forEach(function (p) { out[p.name] = p; });
  (r.pitchers || []).forEach(function (p) { out[p.name] = p; });
  return out;
}
// 27차: KBO 선수 OVR — 컨센서스 finalOvr 우선, 없으면 기존 careerOvrFor(pos, stats) 로 계산
function careerKboPlayerOvr(pos, stats, finalOvr) { return (finalOvr != null) ? Number(finalOvr) : careerOvrFor(pos, stats); }
function careerKboRosterList(clubId) {
  const arr = (typeof KBO_FULL_ROSTER !== "undefined" && KBO_FULL_ROSTER[clubId]) || [];
  const core = careerKboCoreNames(clubId);
  const coreNum = careerKboCoreNumbers(clubId);
  const coreEnt = careerKboCoreEntries(clubId);
  const alias = (typeof KBO_FULL_CORE_ALIAS !== "undefined") ? KBO_FULL_CORE_ALIAS : {};
  const posL = (typeof KBO_FULL_POS_LABEL !== "undefined") ? KBO_FULL_POS_LABEL : {};
  const grpL = (typeof KBO_FULL_GROUP_LABEL !== "undefined") ? KBO_FULL_GROUP_LABEL : {};
  // 같은 이름이 구단 안에 둘 이상(동명이인)이면 등번호로 핵심 140명을 가린다 (예: KIA 김선빈 #3 vs #125 · SSG 김민준 #40 vs 번호 미정)
  const nameCount = {};
  arr.forEach(function (a) { nameCount[a[0]] = (nameCount[a[0]] || 0) + 1; });
  return arr.map(function (a) {
    const pos = a[2] || "P", grp = a[3] || "1", num = a[1] || "";
    const cn = core[a[0]] ? a[0] : (alias[a[0]] && core[alias[a[0]]] ? alias[a[0]] : null);
    let isCore = false;
    if (cn) {
      const cnum = coreNum[cn] == null ? "" : String(coreNum[cn]);
      isCore = nameCount[a[0]] > 1 ? (cnum !== "" && num === cnum) : true;
    }
    const ce = (isCore && cn && coreEnt[cn]) ? coreEnt[cn] : null;
    const ovr = ce ? { recOvr: ce.recOvr, repDelta: ce.repDelta, finalOvr: ce.finalOvr, note: ce.ovrNote || "" } : null;
    return { name: a[0], num: num, pos: pos, posKr: posL[pos] || pos, group: grp, groupKr: grpL[grp] || grp, bt: a[4] || "", core: isCore, ovr: ovr };
  });
}
function careerKboCoreNumbers(clubId) {
  const r = KBO_ROSTERS[clubId]; const out = {};
  if (!r) return out;
  (r.lineupObj || []).forEach(function (p) { if (!p.fill) out[p.name] = String(p.num); });
  (r.benchObj || []).forEach(function (p) { out[p.name] = String(p.num); });
  (r.pitchers || []).forEach(function (p) { out[p.name] = String(p.num); });
  return out;
}
function careerKboRosterCounts(clubId) {
  const m = (typeof KBO_FULL_ROSTER_META !== "undefined" && KBO_FULL_ROSTER_META[clubId]) || null;
  if (m) return { total: m.total, "1": m.g1, Y: m.y, M: m.m, A: m.a, core: m.core, all: m.g1 + m.y + m.m + m.a };
  const list = careerKboRosterList(clubId); const c = { total: list.length, "1": 0, Y: 0, M: 0, A: 0, core: 0 };
  list.forEach(function (p) { c[p.group] = (c[p.group] || 0) + 1; if (p.core) c.core++; });
  c.all = c.total;
  return c;
}
function careerKboFullTotal() {
  let n = 0; CAREER_CLUBS.kbo.forEach(function (x) { n += careerKboRosterCounts(x.id).total; });
  return n;
}

// 상대 선발 투수 미리보기 — careerTeamObject 의 로테이션 공식과 정확히 같은 선수를 고른다
function careerKboPitcherPreview(clubId, c) {
  const r = KBO_ROSTERS[clubId]; if (!r) return null;
  const sps = (r.pitchers || []).filter(function (p) { return p.role === "SP1" || p.role === "SP2" || p.role === "SP3"; });
  if (!sps.length) return null;
  const gNo = careerKboGameNo(c);
  const rot = (gNo + careerHash(clubId + ":" + ((c && c.year) || 1))) % sps.length;
  const p = sps[rot];
  const bk = (typeof PITCH_BOOK !== "undefined") ? PITCH_BOOK : {};
  const kr = (p.arsenal || []).map(function (k) { return (bk[k] && bk[k].name) || k; });
  return { name: p.name, num: p.num, throws: p.throws || "", era: p.era || "—", sig: p.sig || "", arsenal: (p.arsenal || []).slice(), arsenalKr: kr, role: p.role || "" };
}

function careerKboApplyResult(st, aId, bId, res, c) {
  // res: "승" = a 승 · "패" = b 승 · "무" = 무승부
  const ta = st.teams.find(function (t) { return t.id === aId; }), tb = st.teams.find(function (t) { return t.id === bId; });
  if (!ta || !tb) return;
  if (res === "승") { ta.w++; tb.l++; } else if (res === "패") { tb.w++; ta.l++; } else { ta.d = (ta.d || 0) + 1; tb.d = (tb.d || 0) + 1; }
  if (c && c.league === "kbo") {
    careerKboStreakApply(c, aId, res);
    careerKboStreakApply(c, bId, res === "승" ? "패" : (res === "패" ? "승" : "무"));
  }
}
function careerKboSimOtherGames(c, st, r) {
  // 라운드 r의 5경기 중 '우리 경기'를 뺀 나머지 4경기를 그 해 시즌 전력(동적)으로 시뮬 (모든 팀이 매 라운드 정확히 1경기)
  const year = (c && c.year) || 1;
  const rounds = careerKboRoundRounds(year);
  const pairs = rounds[r] || [];
  for (let k = 0; k < pairs.length; k++) {
    const a = pairs[k][0], b = pairs[k][1];
    if (a === c.club || b === c.club) continue;
    const sa = careerKboSeasonScore(a, year), sb = careerKboSeasonScore(b, year);
    const pA = careerKboWinProb(sa, sb);
    const rnd = Math.random();
    let res;
    if (rnd < CAREER_KBO_DRAW_P) res = "무"; else res = (rnd < CAREER_KBO_DRAW_P + (1 - CAREER_KBO_DRAW_P) * pA) ? "승" : "패";
    careerKboApplyResult(st, a, b, res, c);
  }
}
function careerKboSimScore(res) {
  if (res === "무") { const v = Math.floor(Math.random() * 5); return v + ":" + v; }
  const hi = 2 + Math.floor(Math.random() * 6);            // 2~7득점
  const lo = Math.max(0, hi - (1 + Math.floor(Math.random() * 4)));
  return res === "승" ? (hi + ":" + lo) : (lo + ":" + hi);
}
// 우리 팀 경기 1경기 시뮬 (자동 시뮬 구간) — 순위표·팀 승패·개인 시즌 기록(타격/수비/투구)을 함께 누적
function careerKboSimOurRound(c, st, r, silent) {
  const g = st.schedule[r]; if (!g) return null;
  const meId = c.club, oppId = g.oppId, year = c.year || 1;
  const my = careerKboSeasonScore(meId, year) + careerKboUserBoost(c), op = careerKboSeasonScore(oppId, year);
  const pMy = careerKboWinProb(my, op);
  const rnd = Math.random();
  let res;
  if (rnd < CAREER_KBO_DRAW_P) res = "무"; else res = (rnd < CAREER_KBO_DRAW_P + (1 - CAREER_KBO_DRAW_P) * pMy) ? "승" : "패";
  g.done = true; g.result = res; g.score = careerKboSimScore(res); g.played = false;
  careerKboApplyResult(st, meId, oppId, res, c);
  careerKboSimOtherGames(c, st, r);   // 18차: 같은 라운드의 다른 4경기도 함께 시뮬 (모든 팀이 매 라운드 1경기씩)
  if (!c.streak || typeof c.streak !== "object") c.streak = { type: null, n: 0 };
  const t = res === "승" ? "W" : (res === "패" ? "L" : null);
  if (t && c.streak.type === t) c.streak.n++; else { c.streak.type = t; c.streak.n = t ? 1 : 0; }
  // 개인 기록 누적 (시뮬 경기)
  const line = careerSimPersonalLine(c, res, r);
  if (line) { careerAddStats(c.season, line); careerAddStats(c.total, line); }
  if (!silent) { c.lastSim = { year: c.year || 1, no: r + 1, oppId: oppId, result: res, score: g.score, key: !!g.key }; }
  return res;
}
// 시뮬 경기 1경기 개인 기록 — 현실적인 타율·홈런·수비·투구 라인 (포지션·스텟 반영)
function careerSimPersonalLine(c, res, r) {
  const gs = zeroCareerStats();
  const isP = c.pos === "P";
  const s = c.stats || {};
  const con = clamp(Number(s.con) || 60, 30, 99), pow = clamp(Number(s.pow) || 60, 30, 99), eye = clamp(Number(s.eye) || 60, 30, 99), spd = clamp(Number(s.spd) || 60, 30, 99), fld = clamp(Number(s.fld) || 60, 30, 99);
  if (isP) {
    // 선발 투수는 팀 144경기 중 약 1/7(+직접 플레이 경기) 등판 — 시뮬 구간에서는 r % 7 === slot 인 라운드에 선발
    const slot = careerHash("pslot:" + c.club + ":" + (c.year || 1)) % 7;
    if ((r % 7) !== slot) return null;
    const vel = clamp(Number(s.vel) || 60, 30, 99), ctl = clamp(Number(s.ctl) || 60, 30, 99), brk = clamp(Number(s.brk) || 60, 30, 99);
    const skill = ctl * 0.42 + brk * 0.36 + vel * 0.22;
    const outs = 14 + Math.floor(Math.random() * 9);                       // 4.2~7.2이닝
    const eraSkill = clamp(3.05 + (68 - skill) * 0.075, 1.6, 7.0);
    let runs = 0; const exp = eraSkill * (outs / 27);
    for (let i = 0; i < 6; i++) if (Math.random() < exp / 6) runs++;
    const hits = clamp(Math.round(outs / 3 * (1.0 + Math.random() * 0.35) + runs * 0.4), 2, 14);
    const k = clamp(Math.round(outs / 3 * (0.72 + (brk - 60) * 0.006) + Math.random() * 2), 0, 14);
    gs.games = 1; gs.outs = outs; gs.runs = runs; gs.hits = hits; gs.k = k; gs.wins = res === "승" ? 1 : 0;
    return gs;
  }
  // 야수: 경기당 타석 3~5 (타순 상위일수록 4~5)
  const kslot = careerHash("bslot:" + c.club + ":" + (c.year || 1)) % 9;
  const pa = 4 + (Math.random() < (kslot <= 3 ? 0.62 : 0.32) ? 1 : 0) - (Math.random() < 0.10 ? 1 : 0);
  const bbP = clamp(0.062 + (eye - 60) * 0.0016, 0.03, 0.165);
  const hitP = clamp(0.238 + (con - 60) * 0.0024 + (eye - 60) * 0.0006, 0.15, 0.36);
  const hrP = clamp(0.017 + (pow - 60) * 0.0024, 0.004, 0.078);
  const b2P = clamp(0.052 + (pow - 60) * 0.0009, 0.028, 0.09), b3P = 0.004 + Math.max(0, spd - 68) * 0.0005;
  const soP = clamp(0.235 - (con - 60) * 0.0018 - (eye - 60) * 0.0008, 0.085, 0.36);
  for (let i = 0; i < pa; i++) {
    if (Math.random() < bbP) { gs.bb++; continue; }
    gs.ab++;
    if (Math.random() < hitP) {
      const r3 = Math.random();
      if (r3 < hrP) { gs.hr++; gs.h++; gs.rbi += 1 + (Math.random() < 0.32 ? 1 : 0); }
      else if (r3 < hrP + b3P) { gs.b3++; gs.h++; }
      else if (r3 < hrP + b3P + b2P) { gs.b2++; gs.h++; }
      else { gs.h++; }
    } else if (Math.random() < soP) gs.so++;
  }
  if (gs.h > gs.hr && Math.random() < 0.42) gs.rbi += 1 + (Math.random() < 0.18 ? 1 : 0);
  // 수비: 포지션별 처리(PO+A) 기대값 · 실책률(fld) · 병살/보살/도루저지
  const pos = c.pos;
  const poBase = pos === "1B" ? 3.6 : (pos === "C" ? 2.1 : (pos === "2B" || pos === "SS" ? 1.2 : (pos === "3B" ? 0.8 : 1.7)));
  const aBase = pos === "SS" ? 2.6 : (pos === "2B" ? 2.2 : (pos === "3B" ? 1.9 : (pos === "1B" ? 0.55 : (pos === "C" ? 0.35 : 0.08))));
  gs.po = Math.round(poBase * (0.45 + Math.random() * 1.05));
  gs.a = Math.round(aBase * (0.45 + Math.random() * 1.05));
  if (Math.random() < clamp(0.082 - (fld - 60) * 0.0017, 0.022, 0.16)) gs.errors = 1;
  if (pos === "SS" || pos === "2B" || pos === "3B") { if (Math.random() < 0.17) gs.dp = 1; }
  else if (pos === "1B") { if (Math.random() < 0.07) gs.dp = 1; }
  if (pos === "LF" || pos === "CF" || pos === "RF") { if (Math.random() < 0.028) gs.ofAssist = 1; }
  if (pos === "C") { if (Math.random() < 0.05) gs.stealsCaught = 1; }
  if (Math.random() < 0.012) gs.great = 1;
  gs.games = 1;
  return gs;
}

function careerKboNextKeyIndex(c, st) {
  for (let i = c.games || 0; i < st.schedule.length; i++) if (st.schedule[i].key) return i;
  return st.schedule.length;
}
// 지금 누르면 자동 시뮬할 경기 수 — 0이면 다음 경기가 바로 핵심 경기
function careerKboToNextKey(c) {
  if (!c || c.league !== "kbo") return { n: 0, idx: 0, isKey: false };
  const st = careerEnsureSeason(c);
  const idx = careerKboNextKeyIndex(c, st);
  const n = Math.max(0, idx - (c.games || 0));
  return { n: n, idx: idx, isKey: n === 0 && idx < st.schedule.length };
}

// 20차: 라이브 시뮬 티커용 1경기 시뮬 — 우리 경기 1경기 + 같은 라운드 다른 4경기를 시뮬하고
//   그 경기의 점수·승패·실시간 순위·개인 시즌 성적 스냅샷을 반환한다
function careerKboSimOne(c) {
  const st = careerEnsureSeason(c);
  const r = c.games || 0;
  if (r >= st.schedule.length) return null;
  const res = careerKboSimOurRound(c, st, r, true);
  c.games = r + 1;
  const g = st.schedule[r];
  const rows = careerStandingsView(c);
  const me = rows.find(function (x) { return x.id === c.club; }) || { rank: 0, w: 0, d: 0, l: 0, pct: 0 };
  const sm = (typeof careerSeasonSummary === "function") ? careerSeasonSummary(c) : null;
  return { no: r + 1, oppId: g.oppId, oppShort: careerClubShort(g.oppId), oppName: careerClubName(g.oppId), oppColor: careerClubColor(g.oppId),
    myShort: careerClubShort(c.club), myColor: careerClubColor(c.club), result: res, score: g.score || "0:0", key: !!g.key, keyTag: g.keyTag || "",
    rank: me.rank, w: me.w, d: me.d, l: me.l, pct: me.pct, games: c.games, total: st.schedule.length, season: sm };
}
// 20차: 자동 시뮬 종료 처리(정규시즌 종료·가을야구 진출·결산) — 티커와 일괄 시뮬이 공유
function careerKboSimFinalize(c, acc) {
  const st = careerEnsureSeason(c);
  const sum = { ok: true, from: acc.from, to: c.games || 0, simmed: acc.k, w: acc.w, l: acc.l, d: acc.d, lines: acc.lines || [], nextKeyIndex: acc.target,
    nextKeyTag: acc.target < st.schedule.length ? (st.schedule[acc.target].keyTag || "") : "", nextOppId: acc.target < st.schedule.length ? st.schedule[acc.target].oppId : null,
    seasonEnded: false, postseasonStarted: false, pending: false, regularOut: null, rankBefore: acc.rankBefore || 0, rankAfter: 0 };
  const sAfter = c.season || zeroCareerStats();
  sum.dSeason = {};
  Object.keys(sAfter).forEach(function (k) { if (typeof sAfter[k] === "number" && typeof (acc.sBefore || {})[k] === "number") sum.dSeason[k] = sAfter[k] - acc.sBefore[k]; });
  const rowsA = careerStandingsView(c); const meRow = rowsA.find(function (x) { return x.id === c.club; }); sum.rankAfter = meRow ? meRow.rank : 0;
  sum.club = c.club;
  if ((c.games || 0) >= KBO_SEASON_GAMES) {
    sum.seasonEnded = true;
    const out = (typeof careerKboRegularEnd === "function") ? careerKboRegularEnd(c) : null;
    sum.regularOut = out;
    sum.postseasonStarted = !!(c.postseason && c.postseason.active);
    sum.pending = !!c.pending;
  }
  saveCareer();
  return sum;
}

// 자동 시뮬: 다음 핵심 경기 전까지(또는 정규시즌 끝까지) 우리 경기 + 리그 전체 경기를 시뮬
function careerKboSimToNextKey(c) {
  const st = careerEnsureSeason(c);
  const from = c.games || 0;
  const target = careerKboNextKeyIndex(c, st);
  const rowsB = careerStandingsView(c); const rankBefore = (rowsB.find(function (x) { return x.id === c.club; }) || {}).rank || 0;
  const sBefore = JSON.parse(JSON.stringify(c.season || zeroCareerStats()));
  const acc = { from: from, target: target, k: 0, w: 0, l: 0, d: 0, lines: [], sBefore: sBefore, rankBefore: rankBefore };
  while ((c.games || 0) < target) {
    const step = careerKboSimOne(c); if (!step) break;
    acc.k++;
    if (step.result === "승") acc.w++; else if (step.result === "패") acc.l++; else acc.d++;
    if (acc.lines.length < 40) acc.lines.push({ no: step.no, oppId: step.oppId, result: step.result, score: step.score });
  }
  return careerKboSimFinalize(c, acc);
}

// ── 가을야구(포스트시즌): WC → 준PO → PO → KS ──────────────────
const KBO_PS_STAGES = [
  { key: "wc",    name: "와일드카드 결정전", short: "WC",   best: 2, maxGames: 2 },
  { key: "junpo", name: "준플레이오프",     short: "준PO", best: 3, maxGames: 5 },
  { key: "po",    name: "플레이오프",       short: "PO",   best: 3, maxGames: 5 },
  { key: "ks",    name: "한국시리즈",       short: "KS",   best: 4, maxGames: 7 }
];
function careerPsStageCfg(key) { for (let i = 0; i < KBO_PS_STAGES.length; i++) if (KBO_PS_STAGES[i].key === key) return KBO_PS_STAGES[i]; return null; }
function careerPsEntryStage(seed) { return seed <= 1 ? 3 : (seed === 2 ? 2 : (seed === 3 ? 1 : 0)); }
function careerPsStagePair(ps, idx) {
  const s = ps.seeds;
  if (idx === 0) return [s[3], s[4]];                 // 4위 vs 5위
  return [s[2 - idx + 1], ps.results[idx - 1]];      // 준PO: 3위 vs WC 승자 · PO: 2위 vs 준PO 승자 · KS: 1위 vs PO 승자
}
function careerPsSimSeries(c, aId, bId, best, aHeadStart) {
  let aw = aHeadStart || 0, bw = 0; const log = [];
  const year = (c && c.year) || 1;
  const pa = careerKboSeasonScore(aId, year) + ((c && aId === c.club) ? careerKboUserBoost(c) : 0);
  const pb = careerKboSeasonScore(bId, year) + ((c && bId === c.club) ? careerKboUserBoost(c) : 0);
  const pA = careerKboWinProb(pa, pb);
  let guard = 0;
  while (aw < best && bw < best && guard++ < 12) {
    if (Math.random() < pA) aw++; else bw++;
    log.push(aw + "-" + bw);
  }
  return { winner: aw >= best ? aId : bId, aw: aw, bw: bw, log: log };
}
function careerStartPostseason(c, seed, rows) {
  const seeds = rows.slice(0, KBO_PLAYOFF_TEAMS).map(function (r) { return r.id; });
  const ps = { year: c.year || 1, seed: seed, seeds: seeds, active: true, champ: false, eliminated: false, done: false, finish: null,
    stageIdx: 0, series: null, results: [null, null, null, null], stageLog: [], log: [], stats: zeroCareerStats() };
  c.postseason = ps;
  careerPostseasonNext(c);
  careerCommAdd(c, { src: "뉴스", tag: "가을야구", title: "🔥 " + careerClubShort(c.club) + " 정규시즌 " + seed + "위 — 가을야구 진출 확정!",
    body: careerClubName(c.club) + "가 144경기 정규시즌을 " + seed + "위로 마치며 상위 5팀 가을야구에 진출했다. " + (seed <= 3 ? (seed === 1 ? "한국시리즈 직행 트랙!" : (seed === 2 ? "플레이오프부터 출격." : "준플레이오프부터 출격.")) : "와일드카드 결정전부터 시작한다."),
    comments: [seed === 1 ? "우승 가자!!" : "가을야구 가즈아", "가을의 전설 쓰자"] });
  return ps;
}
// 유저 팀의 다음 시리즈 준비 — 유저 팀이 없는 앞 단계 시리즈는 자동 시뮬
function careerPostseasonNext(c) {
  const ps = c && c.postseason; if (!ps || !ps.active) return ps;
  const entry = careerPsEntryStage(ps.seed);
  let idx = ps.stageIdx;
  while (idx < entry) {
    const pair = careerPsStagePair(ps, idx), stg = KBO_PS_STAGES[idx];
    if (ps.results[idx] == null) {
      const sim = careerPsSimSeries(c, pair[0], pair[1], stg.best, idx === 0 ? 1 : 0);
      ps.results[idx] = sim.winner;
      ps.stageLog.push({ idx: idx, stage: stg.key, a: pair[0], b: pair[1], winner: sim.winner, aw: sim.aw, bw: sim.bw, simmed: true, log: sim.log });
      ps.log.push(stg.short + " (자동 시뮬): " + careerClubShort(pair[0]) + " vs " + careerClubShort(pair[1]) + " → " + careerClubShort(sim.winner) + " " + sim.aw + "–" + sim.bw + " 진출");
    }
    idx++;
  }
  ps.stageIdx = Math.min(idx, 3);
  const stg = KBO_PS_STAGES[ps.stageIdx];
  const pair = careerPsStagePair(ps, ps.stageIdx);
  const mine = pair[0] === c.club;
  const oppId = mine ? pair[1] : pair[0];
  ps.series = { stageIdx: ps.stageIdx, stage: stg.key, name: stg.name, short: stg.short, best: stg.best, maxGames: stg.maxGames,
    oppId: oppId, oppSeed: ps.seeds.indexOf(oppId) + 1, myW: (ps.stageIdx === 0 && mine) ? 1 : 0, oppW: (ps.stageIdx === 0 && !mine) ? 1 : 0,
    gameNo: 1, games: [], done: false, advantage: (ps.stageIdx === 0 && mine) ? 1 : 0 };
  return ps;
}

// ── 다음 경기 매치업 정보(허브 홈 카드) ─────────────────────────
function careerNextGameInfo(c) {
  if (!c || c.pending) return null;
  if (c.league === "kbo" && c.postseason && c.postseason.active && c.postseason.series) {
    const s = c.postseason.series, stg = KBO_PS_STAGES[s.stageIdx];
    return { type: "post", stage: s.stage, stageName: stg.name, short: stg.short, gameNo: s.gameNo, best: s.best, myW: s.myW, oppW: s.oppW,
      oppId: s.oppId, oppName: careerClubName(s.oppId), oppShort: careerClubShort(s.oppId), oppColor: careerClubColor(s.oppId), oppRank: s.oppSeed, home: (careerMatchHomeAway(c) || {}).home,
      key: true, keyTag: stg.name + " " + s.gameNo + "차전", sp: careerKboPitcherPreview(s.oppId, c),
      myRank: c.postseason.seed, myRecord: "", idx: 0, toNextKey: 0 };
  }
  const st = careerEnsureSeason(c);
  const gi = c.games || 0;
  if (gi >= st.schedule.length) return null;
  const g = st.schedule[gi];
  const rows = careerStandingsView(c);
  const meRow = rows.find(function (x) { return x.id === c.club; }), oppRow = rows.find(function (x) { return x.id === g.oppId; });
  const key = !!g.key;
  const isKbo = c.league === "kbo";
  let sp = null;
  if (isKbo) sp = careerKboPitcherPreview(g.oppId, c);
  else { try { const t = careerTeamObject(g.oppId, false, c); sp = (t && t.pitchers && t.pitchers[0]) ? { name: t.pitchers[0].name, era: t.pitchers[0].era || "—", throws: "", arsenalKr: [] } : null; } catch (e) { sp = null; } }
  return { type: "regular", idx: gi, no: gi + 1, total: st.schedule.length, oppId: g.oppId, oppName: careerClubName(g.oppId), oppShort: careerClubShort(g.oppId), oppColor: careerClubColor(g.oppId), home: careerGameHomeOf(c, g, gi),
    oppRank: oppRow ? oppRow.rank : 0, oppRecord: oppRow ? (oppRow.w + "승 " + oppRow.d + "무 " + oppRow.l + "패") : "",
    myRank: meRow ? meRow.rank : 0, myRecord: meRow ? (meRow.w + "승 " + meRow.d + "무 " + meRow.l + "패") : "",
    key: key, keyTag: g.keyTag || "", sp: sp, toNextKey: isKbo ? Math.max(0, careerKboNextKeyIndex(c, st) - gi) : 0 };
}
// 19차: 다음 경기 매치업의 홈팀 구장(커리어 KBO = 내 구단 홈구장 / 그 외 = 기본 광주-기아 챔피언스 필드)
// 72차: 홈/원정 실제 구장 — 홈은 내 구단 홈구장, 원정은 상대 구단 홈구장(키움 원정 vs 두산 → 잠실, vs KIA → 광주 …)
function careerNextStadiumInfo(c) {
  if (typeof kboStadiumById !== "function") return null;
  const ha = (typeof careerMatchHomeAway === "function") ? careerMatchHomeAway(c) : null;
  const s = (c && c.league === "kbo" && typeof kboStadiumOfClub === "function") ? kboStadiumOfClub(ha ? ha.venueClub : c.club) : kboStadiumById(KBO_STADIUM_DEFAULT);
  if (!s) return null;
  return { id: s.id, name: s.name, shortName: s.shortName, city: s.city, team: s.team, fenceH: s.fenceH, shape: s.shape, home: ha ? ha.home : null };
}
// 최근 5경기 폼 — 경기별 승/패/무 + 추세(HOT 🔥 / 보통 / 슬럼프 ❄)
function careerForm5(c) {
  if (!c) return { list: [], wins: 0, trend: "보통", cls: "mid" };
  const st = careerEnsureSeason(c);
  const done = [];
  for (let i = 0; i < st.schedule.length; i++) { const g = st.schedule[i]; if (g.done) done.push(g.result); }
  const list = done.slice(-5);
  let wins = 0, losses = 0;
  list.forEach(function (r) { if (r === "승") wins++; else if (r === "패") losses++; });
  const trend = list.length >= 3 && wins >= Math.ceil(list.length * 0.8) ? "HOT 🔥" : (list.length >= 3 && losses >= Math.ceil(list.length * 0.8) ? "슬럼프 ❄" : "보통");
  const cls = trend.indexOf("HOT") === 0 ? "hot" : (trend.indexOf("슬럼프") === 0 ? "cold" : "mid");
  return { list: list, wins: wins, trend: trend, cls: cls };
}
