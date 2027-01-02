/**
 * engine/test-hooks.js — 헤드리스 엔진 검증용 테스트 훅(window.__BB / __BB.rtts / __BB.hl / __BB.career)
 *   · Playwright 회귀 스크립트가 사용. 모든 모듈이 로드된 뒤(끝부분)에 실행되어야 한다.
 *   · index.html 로드 순서: 마지막 직전.
 * · 의존성: 전 모듈.
 */
"use strict";

// Test hooks (used by the headless engine simulation; harmless in the phone app)
window.__BB = {
  S: S, cam: cam, particles: particles,
  engine: { get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera3; }, get ok() { return engineOK; }, RIGS: RIGS, ENG: ENG, debugCam: debugCam, get fenceShake() { return fenceShake; }, get fenceDeform() { return fenceDeform; } },
  startMode: startMode, tick: tick, render: render, showCallout: showCallout, showBanner: showBanner,
  onFieldTap: onFieldTap, onActionBtn: onActionBtn,
  judgeUserSwing: judgeUserSwing, startGauge: startGauge, resolveGaugeTap: resolveGaugeTap,
  finishGauge: finishGauge, setAimFromScreen: setAimFromScreen,
  setGuess: function (i) { S.guess = i; updateGuessPad(); markHUD(); },
  setSwingType: function (t) { S.swingType = t; markHUD(); },
  selectPitch: function (k) { S.selectedPitch = k; updatePitchGrid(); markHUD(); },
  beginHalf: beginHalf, beginAtBat: beginAtBat, finishHalf: finishHalf, finishGame: finishGame, updateHUD: updateHUD,
  perf: perf, QUALITY_CFG: QUALITY_CFG, applyQuality: applyQuality, cycleQuality: cycleQuality,
  setPaused: setPaused, togglePause: togglePause, isPaused: function () { return !!S.paused; },
  _q: { groundSurface: groundSurface, stepGroundBall: stepGroundBall, predictGroundThrough: predictGroundThrough, canSlideToBase: canSlideToBase, isLowLineDrive: isLowLineDrive },
  _internals: { inZone: inZone, zoneCell: zoneCell, gradeFromPos: gradeFromPos, makeBattedBall: makeBattedBall, decideAiBatter: decideAiBatter, predictCross: predictCross, predictHR: predictHR, simulateBattedFlight: simulateBattedFlight, cancelBatFlip: cancelBatFlip, predictHitRead: predictHitRead, startBattedBall: startBattedBall, updatePlay: updatePlay, releaseAiPitch: releaseAiPitch, chooseAiPitchKey: chooseAiPitchKey, beginThrow: beginThrow, resolveThrowArrival: resolveThrowArrival, onCatch: onCatch, onHomeRun: onHomeRun, updateCamera: updateCamera, updateFieldersAI: updateFieldersAI, onBattedBallFx: onBattedBallFx, syncFielders: syncFielders, camInfo: function () { return { cat: camCat, goal: { px: camGoal.px, py: camGoal.py, pz: camGoal.pz, tx: camGoal.tx, ty: camGoal.ty, tz: camGoal.tz, fov: camGoal.fov }, cur: { px: cam.px, py: cam.py, pz: cam.pz } }; } }
};
window.__BB.rtts = {
  setPos: rttsSetPos, throwTo: rttsThrowInput, dive: rttsDive, skip: rttsSkip,
  entity: function () { return rttsEntity(); }, myIdx: rttsMyIdx, predict: rttsPredictPoint,
  stats: function () { return S.rttsStats; }, biasHit: rttsBiasHit, startThrow: rttsStartThrow,
  holderStart: rttsHoldBall, releaseAi: releaseRttsPitch, updateHUD: updateRttsHUD,
  chance: function () { return S.rttsChance; }, steal: function () { return S.rttsSteal; },
  rollChance: rttsRollChance, forceChance: function (ch) { S.rttsChance = ch; }, plan: rttsAtBatPlan,
  simPA: rttsSimOnePA, chanceBall: rttsChanceBall, shotAir: rttsShotAir, chaserAir: rttsAirChaserOf,
  card: rttsShowCard, summary: rttsSummaryText, pivotTiming: rttsPivotTiming, pivotOf: function () { return S.play && S.play.rttsPivot; },
  gChaserDyn: rttsGroundChaserDyn, gPickSpeed: rttsGroundPickSpeed, chanceAccept: rttsChanceAccept,
  assistOf: function () { return S.play && S.play.rttsAssist; },
  camDrag: function () { return { yaw: rttsCamDrag.yaw, pitch: rttsCamDrag.pitch, active: rttsCamDrag.active, holdT: rttsCamDrag.holdT, pid: rttsCamDrag.pid }; }
};
window.__BB.hl = {
  on: function () { return hlOn(); }, batOn: function () { return hlBatOn(); },
  state: function () { return S.hl; }, newState: hlNewState,
  statMul: hlStatMul, conQShift: hlConQShift, conSpread: hlConSpread, conLift: hlConLift, windows: function () { return swingWindows(true, true); },
  isMyBat: hlIsMyBat, badge: hlBadgeUpdate, atBatPlan: hlAtBatPlan, batLine: hlBatLineText,
  skip: function () { return { active: hlSkip.active, minUntil: hlSkip.minUntil, lines: hlSkip.lines.slice() }; },
  simDelay: HL_SIM_DELAY, skipMinShow: HL_SKIP_MIN_SHOW
};
window.__BB.career = {
  get: function () { return career; },
  load: function () { career = loadCareer(); S.career = career; careerResult = (career && career.pending) ? career.pending : null; return career; },
  create: function (name, pos, club) { career = newCareer(name, pos, club); S.career = career; careerResult = null; saveCareer(); return career; },
  save: function () { saveCareer(); },
  start: startCareerGame, exit: exitToTitle, quick: startQuickGame,
  apply: careerApplyGame, showResult: showCareerResult, hideResult: hideCareerResult,
  lastResult: function () { return careerResult; },
  muls: function () { return { pitch: leaguePitchMul(), brk: leagueBrkMul(), contact: leagueContactMul(), power: leaguePowerMul(), field: leagueFieldMul(), run: leagueRunMul(), vel: careerStatMul("vel"), ctl: careerStatMul("ctl"), brkStat: careerStatMul("brk"), sta: careerStatMul("sta"), spd: careerStatMul("spd"), arm: careerStatMul("arm"), fld: careerStatMul("fld"), con: careerStatMul("con"), pow: careerStatMul("pow"), eye: careerStatMul("eye") }; },
  leagueMuls: function () { return { pitch: leaguePitchMul(), brk: leagueBrkMul(), mov: (typeof leagueMovMul === "function") ? leagueMovMul() : null, contact: leagueContactMul(), power: leaguePowerMul(), field: leagueFieldMul(), run: leagueRunMul() }; },
  kboSeasons: function () { return career ? careerKboSeasons(career) : 0; },
  kboTeam: function (id, games) { const cc = career || { pos: "SS", name: "테스트", year: 1, games: 0 }; const c2 = Object.assign({}, cc, { games: games != null ? games : (cc.games || 0) }); return careerTeamObject(id, false, c2); },
  teamsRef: function () { return TEAMS; },
  mlbReq: function () { return { seasons: CAREER_MLB_SEASONS, ovr: CAREER_OVR_REQ.kbo, grades: CAREER_MLB_GRADES.slice() }; },
  statMuls: function () { const o = {}; ["con", "pow", "spd", "arm", "fld", "eye", "vel", "ctl", "brk", "sta"].forEach((k) => { o[k] = careerStatMul(k); }); return o; },
  statMul: careerStatMul, statVal: careerStatVal,
  stats: function () { return career ? career.stats : null; },
  setStat: function (k, v) { if (career && career.stats && (k in career.stats)) { career.stats[k] = clamp(Math.floor(Number(v) || 60), CAREER_STAT_MIN, CAREER_STAT_MAX); saveCareer(); } return careerOvr(career); },
  ovr: function () { return careerOvr(career); },
  ovrFor: careerOvrFor, ovrGrade: careerOvrGrade, gradeOf: careerGradeOfScore, scoreSeason: careerScoreSeason,
  seasonLen: function () { return career ? careerSeasonLen(career) : 0; },
  clubs: function (lg) { return (CAREER_CLUBS[lg] || []).map(function (x) { return { id: x.id, name: x.name, region: x.region }; }); },
  offers: careerMakeOffers, stayOption: careerStayOption,
  clubCounts: function () { return { hs: CAREER_CLUBS.hs.length, kbo: CAREER_CLUBS.kbo.length, mlb: CAREER_CLUBS.mlb.length }; },
  club: function () { return career ? { id: career.club, name: careerClubName(career.club), league: career.league } : null; },
  chooseClub: function (id) { const r = careerChooseClub(id); if (r) { if (careerResult && careerResult.seasonEnd) careerResult.chosen = r; showCareerResult(); refreshTitleUI(); } return r; },
  pickStatus: careerClubPickFromStatus,
  pending: function () { return career ? career.pending : null; },
  batSimRoll: careerBatSimRoll, isUserBatter: careerIsUserBatter,
  refresh: function () { renderCareerStatus(); refreshTitleUI(); updateCareerHUD(); },
  reqs: function () { const c = career; return (c && c.league !== "mlb") ? careerReqs(c.league, c.pos, c.season, careerOvr(c)) : []; },
  goals: function () { const c = career; return (c && c.league === "mlb") ? careerMlbGoals(c) : []; },
  panel: openTitlePanel, closePanel: closeTitlePanel,
  isTitle: function () { return !!titleActive; },
  setTitleT: function (v) { titleT = v; }, getTitleT: function () { return titleT; },
  // ── 6차: 커리어 허브 · 집중 훈련 · 병역 · 순위/일정 · 커뮤니티 · 계약서 · KBO 킷 ──
  hub: openCareerHub, hubClose: closeCareerHub, hubTab: careerHubSetTab,
  hubOpen: function () { return !!hubOpenFlag; }, hubCurrentTab: function () { return hubTab; },
  age: function () { return career ? careerAge(career) : 0; },
  salary: function () { return career ? (career.salary || 0) : 0; },
  salaryText: careerSalaryText,
  training: function () { return career ? careerTrainingKey(career) : "none"; },
  trainingOpts: function () { return career ? careerTrainingList(career.pos).map(function (o) { return { key: o.key, name: o.name, desc: o.desc }; }) : []; },
  setTraining: careerSetTraining,
  trainingBonus: function () { return career ? careerTrainingBonus(career.pos, career.training) : {}; },
  trainingGrowth: function (grade, key) { if (!career) return null; const bak = JSON.parse(JSON.stringify(career.stats)); const g = careerApplySeasonGrowth(career, grade || "S", key || career.training); career.stats = bak; return g; },
  mil: function () { return career ? JSON.parse(JSON.stringify(careerMil(career))) : null; },
  milLabel: function () { return career ? careerMilLabel(career) : ""; },
  milAct: function (action, force) { return career ? careerMilAct(career, action, force) : null; },
  milAG: function (force) { return career ? careerMilAct(career, "ag", force) : null; },
  milAGInfo: function () { return career ? careerMilAGYearInfo(career) : null; },
  milAGReady: function () { return career ? careerMilAGReady(career) : false; },
  milSeasonCheck: function () { return career ? careerMilSeasonCheck(career) : null; },
  milHub: careerMilHubAction,
  standings: function () { return career ? careerStandingsView(career) : []; },
  schedule: function () { return career ? careerScheduleView(career) : []; },
  community: function () { return career ? (career.community || []) : []; },
  commMore: function () { const p = careerCommMore(career); renderCareerHub(); return p; },
  chooseHub: careerClubPickFromHub,
  kboKits: function () { return JSON.parse(JSON.stringify(KBO_KITS)); },
  kboRoster: function (id) { const r = KBO_ROSTERS[id]; const mk = function (p) { return { num: p.num, name: p.name, pos: p.pos, con: p.tat.con, pow: p.tat.pow, spd: p.tat.spd, arm: p.tat.arm, fld: p.tat.fld, eye: p.tat.eye, recOvr: p.recOvr, repDelta: p.repDelta, finalOvr: p.finalOvr, ovrNote: p.ovrNote || "", fill: !!p.fill }; }; return r ? { lineup: r.lineupObj.map(mk), bench: (r.benchObj || []).map(mk), pitchers: r.pitchers.map(function (p) { return { num: p.num, name: p.name, era: p.era, velo: p.velo, role: p.role, throws: p.throws, arsenal: (p.arsenal || []).slice(), sig: p.sig, vel: p.tat.vel, ctl: p.tat.ctl, brk: p.tat.brk, sta: p.tat.sta, recOvr: p.recOvr, repDelta: p.repDelta, finalOvr: p.finalOvr, ovrNote: p.ovrNote || "" }; }), baseOvr: careerClubBaseOvr(id) } : null; },
  teams: function () { return { home: { key: TEAMS.home.key, name: TEAMS.home.name, main: TEAMS.home.main, cap: TEAMS.home.cap, trim: TEAMS.home.trim, lineup: TEAMS.home.lineup.map(function (p) { return p.name; }), pitchers: TEAMS.home.pitchers.map(function (p) { return p.name; }) }, away: { key: TEAMS.away.key, name: TEAMS.away.name, main: TEAMS.away.main, cap: TEAMS.away.cap, trim: TEAMS.away.trim, lineup: TEAMS.away.lineup.map(function (p) { return p.name; }), pitchers: TEAMS.away.pitchers.map(function (p) { return p.name; }) } }; },
  baseTeamKeys: function () { return { home: TEAMS_BASE.home.key, away: TEAMS_BASE.away.key }; },
  starPitchKmh: careerStarPitchKmh, starPitchScalars: careerStarPitchScalars, starBatRoll: careerStarBatRoll, starBatScalars: careerStarBatScalars,
  refreshHub: renderCareerHub
};

// ── 18차 테스트 훅: 전체 선수단 · 144경기 자동 시뮬 · 가을야구 · 인터뷰 · 특수 기술(앉아서 송구) ──
if (window.__BB && window.__BB.career) {
  Object.assign(window.__BB.career, {
    rosterIds: function () { return CAREER_CLUBS.kbo.map(function (x) { return x.id; }); },
    fullRoster: function (id) { return careerKboRosterList(id); },
    rosterCounts: function (id) { return careerKboRosterCounts(id); },
    fullTotal: function () { return careerKboFullTotal(); },
    rosterMeta: function () { return (typeof KBO_FULL_ROSTER_META !== "undefined") ? JSON.parse(JSON.stringify(KBO_FULL_ROSTER_META)) : null; },
    bullpenExtra: function (id) { var r = KBO_ROSTERS[id]; return r ? careerKboBullpenExtra(id, r.pitchers) : []; },
    nextGame: function () { return careerNextGameInfo(career); },
    form5: function () { return careerForm5(career); },
    toNextKey: function () { return careerKboToNextKey(career); },
    simToNextKey: function () { return careerKboSimToNextKey(career); },
    simToNextKeyNoSave: function () { return careerKboSimToNextKey(career); },
    keyCount: function () { return career ? careerKboKeyCount(career) : 0; },
    pitcherPreview: function (id) { return careerKboPitcherPreview(id || (career && career.club), career); },
    postseason: function () { return career ? career.postseason : null; },
    psSeries: function () { return career && career.postseason ? career.postseason.series : null; },
    psStages: function () { return KBO_PS_STAGES.map(function (s) { return { key: s.key, name: s.name, short: s.short, best: s.best }; }); },
    psApply: function (result) { return careerApplyPostseasonGame(result); },
    psNext: function () { return careerPostseasonNext(career); },
    regularEnd: function (out) { return careerKboRegularEnd(career, out); },
    settle: function () { return careerSettleSeason(career); },
    ringBonus: function () { return careerRingBonus(career); },
    kneelState: function () { return careerKneelState(career); },
    kneelTrain: function () { return careerKneelTrain(career); },
    kneelEarn: function (n) { careerKneelEarnSession(career, n); return career.kneelTrainSessions; },
    interviewAnswer: function (i) { return careerInterviewAnswer(i); },
    interview: function () { return careerResult ? careerResult.interview : null; },
    // 테스트 편의: KBO 커리어를 원하는 상태로 빠르게 셋업
    setupKbo: function (clubId, year, games, opt) {
      opt = opt || {};
      career = newCareer(opt.name || "테스터", opt.pos || "SS", CAREER_DEFAULT_CLUB.hs);
      career.league = "kbo"; career.club = clubId || "kbo-kia"; career.year = year || 4; career.ageBase = 16; career.games = games || 0;
      career.salary = 5000; career.contract = { years: 2, startYear: career.year, salary: 5000, club: career.club };
      if (opt.stats) Object.assign(career.stats, opt.stats);
      career.standings = null; career.pending = null; career.postseason = null; career.history = opt.history || [];
      career.kboSeasons = opt.kboSeasons != null ? opt.kboSeasons : 0;
      S.career = career; saveCareer();
      careerEnsureSeason(career);
      return { games: career.games, keys: careerKboKeyCount(career), total: careerKboFullTotal() };
    },
    simResultDirect: function (result, scoreHome, scoreAway) {
      // 직접 경기 1경기를 가짜 점수로 끝낸 것처럼 처리(헤드리스 검증용 — finishGame 대신)
      if (S.runs) { S.runs.home = scoreHome != null ? scoreHome : 5; S.runs.away = scoreAway != null ? scoreAway : 3; }
      return careerApplyGame(result);
    }
  });
  window.__BB.rtts.kneelSkill = function () { return rttsKneelThrowSkill(); };
  window.__BB.rtts.assistTarget = function () { const e = rttsEntity(); return e ? rttsAssistTarget(e) : null; };
  window.__BB.rtts.pivotAssist = function () { const e = rttsEntity(); return e ? rttsPivotAssist(e) : null; };
}
if (window.__BB) {
  window.__BB.hub18 = {
    openRoster: openRosterModal, closeRoster: closeRosterModal, rosterUi: rosterUi,
    simModal: showSimSummaryModal, closeSim: closeSimSummaryModal, playMain: careerHubPlayMain, advance: careerAdvanceAfterResultCard, psSettle: careerPostseasonSettle
  };
  window.__BB._int18 = { careerNextCardHtml: careerNextCardHtml, careerPostseasonCardHtml: careerPostseasonCardHtml, careerCompleteSeasonBlock: careerCompleteSeasonBlock, careerMakeInterview: careerMakeInterview };
  // 19차: KBO 10개 홈구장 프리셋 훅
  window.__BB.stadium = {
    list: function () {
      return (typeof KBO_STADIUMS !== "undefined") ? KBO_STADIUMS.map(function (s) {
        return { id: s.id, clubId: s.clubId, team: s.team, name: s.name, shortName: s.shortName, city: s.city, fenceH: s.fenceH, shape: s.shape, turf: s.turf, skinKey: s.skinKey || null, skinOf: s.skinOf || null };
      }) : [];
    },
    current: function () { return (typeof currentStadiumInfo === "function") ? currentStadiumInfo() : null; },
    set: function (id, opts) { return (typeof setStadium === "function") ? setStadium(id, opts) : null; },
    setQuick: function (id) { return (typeof setQuickStadium === "function") ? setQuickStadium(id) : null; },
    applyMatch: function () { return (typeof applyMatchStadium === "function") ? applyMatchStadium() : null; },
    fenceHeightAt: function (x, z) { return (typeof fenceHeightAt === "function") ? fenceHeightAt(x, z) : null; },
    preset: function (id) { return (typeof kboStadiumById === "function") ? JSON.parse(JSON.stringify(kboStadiumById(id))) : null; },
    info: function () {
      const r = (typeof renderer !== "undefined") ? renderer : null;
      const inf = r ? r.info : null;
      let drawables = 0, nodes = 0;
      if (typeof stadiumRoot !== "undefined" && stadiumRoot) {
        stadiumRoot.traverse(function (o) { nodes++; if (o.isMesh || o.isSprite || o.isPoints) drawables++; });
      }
      return { id: currentStadiumId, quickId: quickStadiumId, root: !!(typeof stadiumRoot !== "undefined" && stadiumRoot), nodes: nodes, drawables: drawables,
        calls: inf ? inf.render.calls : 0, tris: inf ? inf.render.triangles : 0, geo: inf ? inf.memory.geometries : 0, tex: inf ? inf.memory.textures : 0,
        progs: inf && inf.programs ? inf.programs.length : 0, fenceH: (typeof stadiumFenceH !== "undefined") ? stadiumFenceH : 0 };
    }
  };
  window.__BB.career.nextStadium = function () { return (typeof careerNextStadiumInfo === "function") ? careerNextStadiumInfo(career) : null; };
}

// ── 20차 테스트 훅: 라이브 시뮬 티커 · 정밀 송구 · ABS 원 · 실시간 XP · 텍사스 뜬공 ──
if (window.__BB) {
  window.__BB.hub20 = {
    liveState: function () { return (typeof liveSimState === "function") ? liveSimState() : null; },
    liveRun: function () { return careerLiveSimRun(); },
    liveSkip: function () { return liveSimSkip(); },
    liveClose: function () { return liveSimClose(); },
    simOne: function () { return careerKboSimOne(career); }
  };
  window.__BB.rtts20 = {
    aim: function () { return S.rttsAim ? { base: S.rttsAim.base, t: S.rttsAim.t, dur: S.rttsAim.dur, ax: S.rttsAim.ax, ay: S.rttsAim.ay, fromGetup: !!S.rttsAim.fromGetup, kneelThrow: !!S.rttsAim.kneelThrow, getupReady: !!S.rttsAim.getupReady } : null; },
    aimSet: function (ax, ay) { if (S.rttsAim) { S.rttsAim.ax = ax; S.rttsAim.ay = ay; } },
    aimAccOf: function (ax, ay) { return rttsAimAccuracy({ ax: ax, ay: ay }); },
    aimCommit: function (force) { return rttsAimCommit(force); },
    aimCancel: function () { rttsAimCancel(); },
    timeScale: function () { return S.timeScale; },
    precise: function () { return !!S.preciseThrow; },
    setPrecise: function (on) { return preciseThrowSet(on); },
    pitchMarks: function () { return (S.pitchMarks || []).map(function (m) { return { x: m.x, y: m.y, strike: m.strike }; }); },
    rollChance: rttsRollChance,
    chanceBall: rttsChanceBall
  };
  // ── 21차 테스트 훅: ABS 자국 유지(현재 타석 + 직전 타석 잔상) · 정밀 송구 퀄리티(확정/임팩트/카메라/색상) ──
  window.__BB.abs21 = {
    marks: function () { return (S.pitchMarks || []).map(function (m) { return { x: m.x, y: m.y, strike: m.strike, foul: !!m.foul, kind: m.kind || (m.foul ? "foul" : (m.strike ? "strike" : "ball")) }; }); },
    prev: function () { return (S.pitchMarksPrev || []).map(function (m) { return { x: m.x, y: m.y, strike: m.strike, foul: !!m.foul, kind: m.kind || (m.foul ? "foul" : (m.strike ? "strike" : "ball")) }; }); },
    retire: function () { retirePitchMarks(); return { cur: (S.pitchMarks || []).length, prev: (S.pitchMarksPrev || []).length }; },
    push: function (x, y, strike) { pushPitchMark(x, y, !!strike); return (S.pitchMarks || []).length; }
  };
  // ── 54차 테스트 훅: 체력 하한 해제 · 불펜 교체 · 파울 ABS 마커 ──
  window.__BB.stam54 = {
    consts: function () { return { floor: ARM_STAM_FLOOR, hook: PITCHER_HOOK_STAM, subMax: PITCHER_SUB_MAX, reg: JSON.parse(JSON.stringify(REG_STAM)), hlPer: HL_STAM_PER_PITCH, hlRecover: HL_STAM_RECOVER }; },
    stamina: function () { return { home: Math.round((S.staminaByTeam.home || 0) * 100) / 100, away: Math.round((S.staminaByTeam.away || 0) * 100) / 100 }; },
    setStamina: function (side, v) { S.staminaByTeam[side] = v; return S.staminaByTeam[side]; },
    subs: function () { return JSON.parse(JSON.stringify(S.pitcherSubs || { home: 0, away: 0 })); },
    idx: function () { return JSON.parse(JSON.stringify(S.pitcherIdx || { home: 0, away: 0 })); },
    used: function () { return JSON.parse(JSON.stringify(S.pitcherUsed || { home: {}, away: {} })); },
    log: function () { return JSON.parse(JSON.stringify(S.pitcherChangeLog || [])); },
    pitchers: function (side) { var n = teamPitcherCount(side), o = []; for (var i = 0; i < n; i++) { var p = teamPitcherAt(side, i); if (p) o.push({ num: p.num, name: p.name, role: p.role || "", bullpen: !!p.bullpen, era: p.era || "", extra: i >= (TEAMS[side].pitchers || []).length }); } return o; },
    baseLen: function (side) { return (TEAMS[side].pitchers || []).length; },
    pitcher: function (side) { var p = pitcherOf(side); return { num: p.num, name: p.name, role: p.role || "" }; },
    maybeSub: function (side, opts) { return maybeSubPitcher(side, opts || {}); },
    sub: function (side, reason) { var r = subPitcher(side, reason || "stamina", {}); return r ? { out: r.out, in: r.in, stamAt: r.stamAt } : null; }
  };
  window.__BB.abs54 = {
    palette: function () { return { strike: "#facc15", ball: "#4ade80", foul: "#fb923c" }; },
    flightK: function () { return (S.phase === "pitch" && !(S.pitchInfo && S.pitchInfo.crossed)) ? 0.55 : 1; },
    markFoul: function () { return markFoulPitch(S.play); },
    info: function () { return S.pitchInfo ? { crossX: S.pitchInfo.crossX, crossY: S.pitchInfo.crossY, px: S.pitchInfo.px, py: S.pitchInfo.py } : null; },
    playCross: function () { var p = S.play; return p ? { crossX: p.crossX, crossY: p.crossY, foulMarked: !!p.foulMarked, foul: !!p.foul, foulFlyOut: !!p.foulFlyOut, foulContact: !!p.foulContact } : null; }
  };
  window.__BB.precise21 = {
    fx: function () { return S.preciseFx ? JSON.parse(JSON.stringify(S.preciseFx)) : null; },
    impact: function () { return S.preciseImpact ? JSON.parse(JSON.stringify(S.preciseImpact)) : null; },
    aimCamK: function () { return S.aimCamK || 0; },
    aimCenter: function () { return rttsAimCenter({ x: 0, y: 0 }); },
    gradeOf: function (r) { return rttsAimGradeOf(r); },
    colAt: function (r) { return aimColAt(r); },
    Rmax: function () { return rttsAimRmax(); },
    throwInfo: function () { const p = S.play; return p ? { stage: p.stage, grade: p.throwGrade || null, acc: p.throwAcc != null ? p.throwAcc : null, miss: p.throwMiss ? JSON.parse(JSON.stringify(p.throwMiss)) : null, err: !!p.rttsThrowErr, errCount: S.rttsStats ? S.rttsStats.errors : 0, ballY: +S.ball.y.toFixed(2), ballSpeed: +Math.hypot(S.ball.vx, S.ball.vy, S.ball.vz).toFixed(2) } : null; }
  };
  window.__BB.xp20 = {
    event: function (ev) { return careerXpEvent(ev); },
    log: function () { return (typeof careerXpLog !== "undefined") ? JSON.parse(JSON.stringify(careerXpLog)) : []; },
    gauges: function () { return career && career.xp ? JSON.parse(JSON.stringify(career.xp)) : null; },
    summary: function () { return career ? careerSeasonSummary(career) : null; },
    events: function () { return Object.keys(CAREER_XP_EVENTS); },
    grant: function (key, delta) { const c = career; if (!c) return null; if (!c.xp) c.xp = {}; const it = careerXpGrant(c, key, delta); saveCareer(); return it; },
    toastCount: function () { const b = document.getElementById("xp-toasts"); return b ? b.children.length : -1; },
    toastText: function () { const b = document.getElementById("xp-toasts"); return b ? b.innerText.replace(/\s+/g, " ").trim() : ""; }
  };
  window.__BB.cam20 = {
    ofLast: function () { const p = S.play; return p && p._ofLast ? JSON.parse(JSON.stringify(p._ofLast)) : null; },
    ofCatch: function () { const p = S.play; return p ? { stage: p.stage, ofCatchYaw: p._ofCatchYaw } : null; }
  };
}

// ── 22차 테스트 훅: 포수 사인 · 구종 궤적 미리보기 · 릴리스 미터/실투 · 결과 배지 · 삼진 팝 · 정밀 송구 카메라 회전 ──
if (window.__BB) {
  window.__BB.pitch22 = {
    sign: function () { return S.catcherSign ? JSON.parse(JSON.stringify(S.catcherSign)) : null; },
    makeSign: function () { S.catcherSign = makeCatcherSign(); return JSON.parse(JSON.stringify(S.catcherSign)); },
    preview: function (key, ax, ay) {
      const pv = pitchPreviewParams(key || S.selectedPitch);
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push(pitchPreviewPoint(pv, ax != null ? ax : S.aim.x, ay != null ? ay : S.aim.y, i / 8, {}));
      return { key: pv.key, name: pv.def.name, col: pv.def.col, ax: pv.ax, ay: pv.ay, T: pv.T, breakX: pv.breakX, breakY: pv.breakY, kmh: pv.kmh, pts: pts };
    },
    previewAll: function () {
      const o = {};
      PITCH_ORDER.forEach(function (k) { const pv = pitchPreviewParams(k); o[k] = { ax: pv.ax, ay: pv.ay, breakX: pv.breakX, breakY: pv.breakY, T: pv.T, kmh: pv.kmh, name: pv.def.name, col: pv.def.col }; });
      return o;
    },
    info: function () {
      const i = S.pitchInfo;
      return i ? { by: i.by, key: i.key, grade: i.grade, kmh: i.kmh, px: i.px, py: i.py, sign: i.sign ? JSON.parse(JSON.stringify(i.sign)) : null, paint: !!i.paint, border: !!i.border, chaseOk: !!i.chaseOk, hanger: !!i.hanger, crossed: !!i.crossed, aimX: i.aimX, aimY: i.aimY } : null;
    },
    result: function () { return S.pitchResult ? JSON.parse(JSON.stringify(S.pitchResult)) : null; },
    resultDom: function () { const e = document.getElementById("pitch-result"); return e ? { text: e.innerText.replace(/\s+/g, " ").trim(), cls: e.className, show: e.classList.contains("show") } : null; },
    kFx: function () { return S.kFx ? JSON.parse(JSON.stringify(S.kFx)) : null; },
    pitchFx: function () { return S.pitchFx ? JSON.parse(JSON.stringify(S.pitchFx)) : null; },
    gradeOf: function (pos) { return gradeFromPos(pos); },
    cam: function () { return { px: cam.px, py: cam.py, pz: cam.pz, tx: cam.tx, ty: cam.ty, tz: cam.tz, fov: cam.fov }; },
    camGoal: function () { return { px: camGoal.px, py: camGoal.py, pz: camGoal.pz, tx: camGoal.tx, ty: camGoal.ty, tz: camGoal.tz, fov: camGoal.fov }; },
    btnInfo: function () {
      const o = {};
      for (const k of PITCH_ORDER) {
        if (pitchBtns[k]) o[k] = { display: pitchBtns[k].style.display, active: pitchBtns[k].classList.contains("active"), rec: pitchBtns[k].classList.contains("rec"), html: pitchBtns[k].innerHTML, text: pitchBtns[k].innerText.replace(/\s+/g, " ").trim() };
      }
      return o;
    },
    setSituation: function (o) {
      if (o.balls != null) S.balls = o.balls; if (o.strikes != null) S.strikes = o.strikes;
      if (o.aim) S.aim = { x: o.aim[0], y: o.aim[1] };
      if (o.pitch) S.selectedPitch = o.pitch;
      updateHUD(); return true;
    },
    hideResult: function () { hidePitchResult(); }
  };
  window.__BB.precise22 = {
    aimCam: function () {
      const am = S.rttsAim; if (!am) return null;
      const tb = basePos(am.base);
      const sp = projectToScreen(tb.x, 1.0, tb.z, { x: 0, y: 0 });
      const ctr = rttsAimCenter({ x: 0, y: 0 });
      return {
        base: am.base, W: W, H: H,
        proj: sp ? { px: sp.x, py: sp.y, fx: sp.x / W, fy: sp.y / H } : null,
        center: ctr ? { x: ctr.x, y: ctr.y, fx: ctr.x / W, fy: ctr.y / H, R: ctr.R, clamped: !!ctr.clamped, rawX: ctr.rawX, rawY: ctr.rawY } : null,
        cam: { px: cam.px, py: cam.py, pz: cam.pz, tx: cam.tx, ty: cam.ty, tz: cam.tz, fov: cam.fov }
      };
    },
    yawErr: function () {
      const am = S.rttsAim; if (!am) return null;
      const tb = basePos(am.base);
      const ax = cam.tx - cam.px, az = cam.tz - cam.pz;
      const bx = tb.x - cam.px, bz = tb.z - cam.pz;
      return Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
    },
    goalFor: function (hx, hz, tx, tz) { const g = {}; rttsAimCamGoal(hx, hz, tx, tz, g); return g; }
  };
}

// ── 23차 테스트 훅: 투구 조준 화면 드래그(스크린 터치패드) 상태 · 화면 배율 · 실시간 포수 사인 일치 ──
if (window.__BB) {
  window.__BB.pitch23 = {
    drag: function () {
      return { pid: AIM_DRAG.pid, active: AIM_DRAG.active, lastX: AIM_DRAG.lastX, lastY: AIM_DRAG.lastY, startX: AIM_DRAG.startX, startY: AIM_DRAG.startY, moved: AIM_DRAG.moved, totalPx: +AIM_DRAG.totalPx.toFixed(2), gain: AIM_DRAG_GAIN };
    },
    scale: function () { const k = aimScreenScale(); return k ? { pxX: k.pxX, pxY: k.pxY, pxPerM: k.pxPerM } : null; },
    dragBy: function (dx, dy) { return setAimByDrag(dx, dy); },
    live: function () { return aimSignState(); },
    aimScreen: function () { const sp = projectToScreen(S.aim.x, S.aim.y, PLATE_Z, { x: 0, y: 0 }); return sp ? { x: sp.x, y: sp.y } : null; },
    endDrag: function () { AIM_DRAG.pid = null; AIM_DRAG.active = false; return true; }
  };
}

// ── 85차 테스트 훅: 🌳 스킬 트리 (보드·노드·상태·해금·초기화·SP) ──
if (window.__BB) {
  window.__BB.skill85 = {
    sp: function () { return career ? Math.max(0, Math.floor(Number(career.sp) || 0)) : 0; },
    spEarned: function () { return career ? Math.max(0, Math.floor(Number(career.spEarned) || 0)) : 0; },
    tab: function () { return career ? careerSkillBoardTab(career) : null; },
    trees: function () { return career ? JSON.parse(JSON.stringify(careerSkillTrees(career))) : null; },
    node: function (id) { const n = CAREER_SKILL_NODE[id]; return n ? JSON.parse(JSON.stringify(n)) : null; },
    state: function (id) { const n = career && CAREER_SKILL_NODE[id]; return (career && n) ? careerSkillNodeState(career, n) : null; },
    nodes: function () { return career ? careerSkillTrees(career).map(function (bd) { return { id: bd.id, name: bd.name, states: bd.nodes.map(function (n) { return { id: n.id, state: careerSkillNodeState(career, n), owned: careerSkillNodeOwned(career, n.id), cost: n.cost }; }) }; }) : null; },
    unlock: function (id) { return careerSkillUnlock(career, id); },
    reset: function (scope, boardId) { return careerSkillReset(career, scope || "board", boardId); },
    earn: function (n) { const r = careerSpEarn(career, n == null ? 1 : n, "test"); saveCareer(); return r; },
    reqMet: function (id) { const n = CAREER_SKILL_NODE[id]; return !!(career && n && careerSkillReqMet(career, n)); },
    ids: function () { return Object.keys(CAREER_SKILL_NODE); },
    on: function (id) { return careerSkillOn(id); },
    html: function () { return (typeof careerHubTreeHtml === "function" && career) ? careerHubTreeHtml(career) : ""; },
    badge: function () { const e = document.getElementById("hub-tree-badge"); return e ? { text: e.textContent, hidden: e.classList.contains("hidden") } : null; },
    setTab: function (b) { if (!career) return false; career.skillTab = b; if (typeof saveCareer === "function") saveCareer(); if (typeof hubOpenFlag !== "undefined" && hubOpenFlag && typeof renderCareerHub === "function") renderCareerHub(); return true; },
    select: function (id) { skillSelNode = id; if (typeof hubOpenFlag !== "undefined" && hubOpenFlag && typeof renderCareerHub === "function") renderCareerHub(); }
  };
  window.__BB.career.trainPts = function () { return career ? careerTrainPts(career) : 0; };
  window.__BB.career.sp = function () { return career ? Math.max(0, Math.floor(Number(career.sp) || 0)) : 0; };
}

// ── 24차 테스트 훅: 커리어 리그별 수비 난이도(rttsDefenseTuning) · 리그별 존·반경 ──
if (window.__BB) {
  const _t24 = function (T) { return { key: T.key, label: T.label, tier: T.tier, text: T.label + " · " + T.tier, catchR: T.catchR, foulCatchR: T.foulCatchR, diveAirR: T.diveAirR, diveGroundR: T.diveGroundR, aimDur: T.aimDur, perfect: T.perfect, good: T.good, ok: T.ok, aimSpeed: T.aimSpeed, startR0: T.startR0, startR1: T.startR1, pComeR: T.pComeR, pDiveR: T.pDiveR }; };
  window.__BB.defense24 = {
    tuning: function () { return _t24(rttsDefenseTuning()); },
    tuningFor: function (k) { return _t24(rttsDefenseTuning(k)); },
    leagueKey: function () { return rttsDefenseLeagueKey(); },
    tierText: function (k) { return rttsDefenseTierText(k); },
    radii: function () { const T = rttsDefenseTuning(), m = careerStatMul("fld"); return { fldMul: m, air: +(T.catchR * m).toFixed(4), foul: +(T.foulCatchR * m).toFixed(4), diveAir: +(T.diveAirR * m).toFixed(4), ground: +(T.catchR * m).toFixed(4), diveGround: +(T.diveGroundR * m).toFixed(4), pCome: +T.pComeR.toFixed(4), pDive: +T.pDiveR.toFixed(4) }; },
    gradeOf: function (r) { return rttsAimGradeOf(r); },
    Rmax: function () { return rttsAimRmax(); },
    colStops: function () { return aimColStops(); },
    assist: function () { return rttsAssistTarget(rttsEntity()); },
    chip: function () { const e = document.getElementById("rtts-def-chip"); return e ? { text: e.textContent, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height } : null; },
    hubChip: function () { const e = document.getElementById("hbn-def-chip") || document.getElementById("hub-def-chip"); return e ? { text: e.textContent } : null; }
  };
}

// ── 27차 테스트 훅: 2026 실제 소속 · 컨센서스 OVR 140명 · 매 시즌 동적 팀 전력 ──
if (window.__BB) {
  window.__BB.career27 = {
    baseOvr: function (id) { return careerClubBaseOvr(id); },
    allBase: function () { return CAREER_CLUBS.kbo.map(function (x) { return { id: x.id, short: x.short, base: careerClubBaseOvr(x.id) }; }); },
    seasonForm: function (id, year) { return careerKboSeasonForm(id, year); },
    seasonScore: function (id, year) { return careerKboSeasonScore(id, year); },
    winProb: function (a, b) { return careerKboWinProb(a, b); },
    userBoost: function () { return career ? careerKboUserBoost(career) : 0; },
    sigma: function () { return CAREER_KBO_SEASON_SIGMA; },
    drawP: function () { return CAREER_KBO_DRAW_P; },
    coreCount: function (id) { return Object.keys(careerKboCoreNames(id)).length; },
    coreNames: function (id) { return Object.keys(careerKboCoreNames(id)); },
    coreOvr: function (id, name) { const e = careerKboCoreEntries(id)[name]; return e ? { name: name, recOvr: e.recOvr, repDelta: e.repDelta, finalOvr: e.finalOvr, note: e.ovrNote || "" } : null; },
    coreOvrAll: function () { const out = []; CAREER_CLUBS.kbo.forEach(function (x) { const e = careerKboCoreEntries(x.id); Object.keys(e).forEach(function (n) { out.push({ club: x.id, name: n, recOvr: e[n].recOvr, repDelta: e[n].repDelta, finalOvr: e[n].finalOvr }); }); }); return out; },
    startingNine: function (id) { const r = KBO_ROSTERS[id]; return r ? r.lineupObj.map(function (p) { return { num: p.num, name: p.name, pos: p.pos, finalOvr: p.finalOvr, fill: !!p.fill }; }) : []; },
    teamObject: function (id) { const t = careerTeamObject(id, false, null); return { key: t.key, lineup: t.lineup.map(function (p) { return { name: p.name, pos: p.pos, num: p.num, ovr: p.ovr, fill: !!p.fill }; }), pitcherCount: t.pitchers.length }; },
    psSim: function (aId, bId, best, headStart) { return careerPsSimSeries(career, aId, bId, best, headStart); }
  };
}

// ── 29차 테스트 훅: 구종 꺾임 실측(무브먼트) · 커리어 투수 구종(arsenal) 한정/해금 ──
if (window.__BB) {
  window.__BB.pitch29 = {
    book: function () {
      const o = {};
      PITCH_ORDER.forEach(function (k) { const d = PITCH_BOOK[k]; o[k] = { key: d.key, name: d.name, kmh: d.kmh, ax: d.ax, ay: d.ay }; });
      return o;
    },
    previewAll: function () {
      const o = {};
      PITCH_ORDER.forEach(function (k) {
        const pv = pitchPreviewParams(k);
        o[k] = { ax: pv.ax, ay: pv.ay, breakX: pv.breakX, breakY: pv.breakY, T: pv.T, kmh: pv.kmh, name: pv.def.name, col: pv.def.col };
      });
      return o;
    },
    crossPoint: function (b) { return pitchCrossPointAt(b || S.ball); },
    visiblePitches: function () {
      return PITCH_ORDER.filter(function (k) { return !!(pitchBtns[k] && pitchBtns[k].style.display !== "none"); });
    },
    homeArsenal: function () { const p = pitcherOf("home"); return (p && p.arsenal ? p.arsenal.slice() : []); },
    awayArsenal: function () { const p = pitcherOf("away"); return (p && p.arsenal ? p.arsenal.slice() : []); }
  };
  window.__BB.career29 = {
    arsenal: function () { return career ? careerPitchArsenal(career) : null; },
    startArsenal: function () { return CAREER_PITCH_START_ARSENAL.slice(); },
    unlockCost: function () { return CAREER_PITCH_UNLOCK_COST; },
    unlock: function (key) { return careerPitchUnlock(career, key); },
    owned: function (k) { return career ? careerPitchOwned(career, k) : false; },
    sanitize: function (obj) { return careerSanitize(obj); },
    homeArsenal: function () { const p = pitcherOf("home"); return (p && p.arsenal ? p.arsenal.slice() : []); },
    applyTeams: function () { if (typeof careerApplyTeamsForMatch === "function") careerApplyTeamsForMatch(); return true; }
  };
}

// ── 30차 테스트 훅: 연승/연패 모멘텀 · 병역 결산 선택 · 야갤 커뮤니티 · 카톡 메시지 이벤트 · 기상 중 정밀 송구 ──
if (window.__BB) {
  window.__BB.career30 = {
    streak: function (id) { return career ? careerKboStreak(id || career.club, career) : 0; },
    allStreaks: function () { return career && career.kboLeague ? JSON.parse(JSON.stringify(career.kboLeague)) : null; },
    momentum: function (id, yr) { return career ? careerKboMomentum(id || career.club, yr) : 0; },
    momentumOf: function (n) { return careerKboMomentumOf(n); },
    seasonScore: function (id, yr) { return careerKboSeasonScore(id, yr || (career ? career.year : 1)); },
    basePlusForm: function (id, yr) { return careerClubBaseOvr(id) + careerKboSeasonForm(id, yr || (career ? career.year : 1)); },
    applyStreak: function (id, res) { return careerKboStreakApply(career, id, res); },
    milSettleApplies: function (force) { return career ? careerMilSettleApplies(career, force) : false; },
    milSettleHtml: function (ctx, force) { return career ? careerMilSettleHtml(career, ctx || "hub", force) : ""; },
    milSettleAct: function (action, ctx) { return careerMilSettleAct(action, ctx || "hub"); },
    community: function () { return career ? JSON.parse(JSON.stringify(career.community || [])) : []; },
    commOpen: function (id) { return commModalOpen(id); },
    commClose: commModalClose,
    commLike: commModalLike,
    commModal: function () {
      const m = document.getElementById("comm-modal");
      const t = document.getElementById("cm-title"), b = document.getElementById("cm-body"), cs = document.getElementById("cm-comments"), lc = document.getElementById("cm-like-count");
      const like = document.getElementById("cm-like-btn");
      return { open: !!(m && m.classList.contains("show")), title: t ? t.textContent : null, body: b ? b.innerText : null, cmtN: cs ? cs.querySelectorAll(".cm-cmt").length : 0, likes: lc ? Number(lc.textContent) : 0, liked: !!(like && like.classList.contains("on")) };
    },
    msgList: function () { return career ? JSON.parse(JSON.stringify(career.messages || [])) : []; },
    msgUnread: function () { return career ? careerMsgUnread(career) : 0; },
    msgSpawn: function (key) { return careerMsgSpawn(career, key || null); },
    msgMaybeSpawn: function (out) { return careerMsgMaybeSpawn(career, out || { keyGame: true }); },
    msgChoose: function (id, idx) { return careerMsgChoose(career, id, idx); },
    msgOpen: msgModalOpen,
    msgClose: msgModalClose,
    msgModal: function () {
      const m = document.getElementById("msg-modal");
      return { open: !!(m && m.classList.contains("show")), items: document.querySelectorAll("#msg-list .msg-item").length, choices: document.querySelectorAll("#msg-list .msg-choice").length, bubbles: document.querySelectorAll("#msg-list .msg-bubble").length, fx: Array.prototype.map.call(document.querySelectorAll("#msg-list .msg-fx"), function (e) { return e.textContent; }) };
    },
    msgFxText: careerMsgFxText,
    templates: function () { return CAREER_MSG_TEMPLATES.map(function (t) { return t.key; }); }
  };
  window.__BB.rtts30 = {
    getup: function () { const e = rttsEntity(); return e ? { diveT: +(e.diveT || 0).toFixed(3), getUp: +((e._rttsGetUp || 0)).toFixed(3), getUpDur: +(e._rttsGetUpDur || 0).toFixed(3), seated: !!e.seatedThrow, kneel: rttsKneelThrowSkill(), kneelTier: (typeof rttsKneelThrowTier === "function") ? rttsKneelThrowTier() : 0 } : null; },
    aimed: function () { return !!S.rttsAim; },
    aimFlags: function () { return S.rttsAim ? { base: S.rttsAim.base, fromGetup: !!S.rttsAim.fromGetup, kneelThrow: !!S.rttsAim.kneelThrow, getupReady: !!S.rttsAim.getupReady, dur: S.rttsAim.dur, t: S.rttsAim.t } : null; },
    play: function () { const p = S.play; return p ? { stage: p.stage, holder: p.holder, kneelThrow: !!p.kneelThrow, getupHoldPose: p.getupHoldPose || null, throwBase: p.rttsThrowBase || 0, throwGrade: p.throwGrade || null, throwAcc: p.throwAcc != null ? p.throwAcc : null, userThrow: !!p.rttsUserThrow, isRelay: !!p.isRelay, windupDur: p.windupDur || 0, throwFactor: p.throwFactor || 0 } : null; }
  };
}

// ── 31차 테스트 훅: 캐주얼 3D 정밀 송구 존 · 타석 등장/퇴장 · TV 중계 REPLAY · 홈런 트롯 카메라 ──
if (window.__BB) {
  window.__BB.present31 = {
    walkup: function () { return S.walkup ? { kind: S.walkup.kind, t: +S.walkup.t.toFixed(3), dur: S.walkup.dur, info: S.walkup.info, mode: S.walkup.mode, headDown: !!S.walkup.headDown, phase: S.phase, hasNext: !!S.walkup.next } : null; },
    walkupSkip: function () { return (typeof walkupSkip === "function") ? walkupSkip() : false; },
    replay: function () { return S.replay ? { kind: S.replay.kind, t: +S.replay.t.toFixed(3), dur: S.replay.dur, n: S.replay.n, focus: S.replay.focus, fov: S.replay.fov, frames: S.replay.frames.length } : null; },
    replaySkip: function () { return (typeof replaySkip === "function") ? replaySkip() : false; },
    replayTrigger: function (k) { return replayTrigger(k, S.play); },
    buf: function () { return REPLAY.buf.length; },
    barText: function () { const el = document.getElementById("walkup-bar"); return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; },
    barOn: function () { const el = document.getElementById("walkup-bar"); return !!(el && !el.classList.contains("hidden")); },
    uiOn: function () { const el = document.getElementById("replay-ui"); return !!(el && !el.classList.contains("hidden")); },
    badgeText: function () { const el = document.getElementById("replay-badge"); return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; },
    cam: function () { return { cat: camCat, px: cam.px, py: cam.py, pz: cam.pz, tx: cam.tx, ty: cam.ty, tz: cam.tz, fov: cam.fov, goalPz: camGoal.pz, goalPy: camGoal.py, goalTy: camGoal.ty }; },
    aimZone: function () {
      const z = ENG.aimZone; if (!z) return null;
      const fr = (typeof rttsAimZoneFrame === "function" && S.rttsAim) ? rttsAimZoneFrame() : null;
      let meshes = 0; z.grp.traverse(function (o) { if (o.isMesh) meshes++; });
      return { built: true, visible: !!(z.grp && z.grp.visible), dotVis: !!(z.dot && z.dot.visible), beamVis: !!(z.beam && z.beam.visible),
        meshes: meshes + 3, grpPos: z.grp ? z.grp.position.toArray().map(function (v) { return +v.toFixed(2); }) : null,
        grpScale: z.grp ? +z.grp.scale.x.toFixed(3) : 0, dotPos: z.dot ? z.dot.position.toArray().map(function (v) { return +v.toFixed(2); }) : null,
        frame: fr ? { sx: +fr.sx.toFixed(1), sy: +fr.sy.toFixed(1), Rpx: +fr.Rpx.toFixed(1), Rw: +fr.Rw.toFixed(2), pxPerM: +fr.pxPerM.toFixed(1) } : null };
    },
    precision: function () { return typeof PRECISE_THROW_TS === "number" ? PRECISE_THROW_TS : null; },
    kindOf: function (p) { return replayKindOf(p || S.play); }
  };
}

// ── 32차 테스트 훅: 상황별 송구 모션(8종) · 송구 물리(원바운드·발사각·릴리스) · 리그 성향(고교/KBO/MLB) ──
if (window.__BB) {
  window.__BB.throw32 = {
    leagues: function () { return JSON.parse(JSON.stringify(THROW_LEAGUE)); },
    styles: function () { return JSON.parse(JSON.stringify(THROW_STYLE_INFO)); },
    tune: function () { return JSON.parse(JSON.stringify(THROW_STYLE_TUNE)); },
    leagueKey: function () { return throwLeagueKey(); },
    leagueSpeed: function () { return throwLeagueSpeed(); },
    pick: function (ctx) { return pickThrowStyle(ctx || {}); },
    // 50차: 수비(fld) 해금형 특수 송구 — 등급·배지·점프 확률·무릎 송구 배율
    fld: function (fld) {
      return { fld: fld, tier: specialThrowFldTier(fld), badge: specialThrowFldBadge(fld), jumpChance: jumpThrowFldChance(fld), jumpDist: jumpThrowFldDist(fld), kneel: kneelThrowFldTune(fld) };
    },
    kneelTier: function () { return (typeof rttsKneelThrowTier === "function") ? rttsKneelThrowTier() : 0; },
    sample: function (ctx, n) {
      // 결정론적 표본 분포(내부 LCG) — ctx.rnd/rnd2 는 무시된다
      const out = {}; let seed = ((ctx && ctx.seed) || 20261230) >>> 0;
      const rng = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < (n || 1000); i++) {
        const c = Object.assign({}, ctx || {}, { rnd: rng(), rnd2: rng() });
        const st = pickThrowStyle(c);
        out[st.id] = (out[st.id] || 0) + 1;
        if (st.bounce) out._bounce = (out._bounce || 0) + 1;
      }
      return out;
    },
    play: function () {
      const p = S.play; if (!p) return null;
      const st = p.throwStyle || null;
      return {
        style: st ? { id: st.id, name: st.name, slot: st.slot, league: st.league, bounce: !!st.bounce, bounceFrac: st.bounceFrac || 0, aimAdj: st.aimAdj || 0, glove: !!st.glove } : null,
        throwBounce: p.throwBounce ? { frac: p.throwBounce.frac, bounced: !!p.throwBounce.bounced } : null,
        stage: p.stage, holder: p.holder, throwTarget: p.throwTarget, windupDur: p.windupDur || 0, throwFactor: p.throwFactor || 0,
        quickThrow: !!p.quickThrow, throwFromInfield: !!p.throwFromInfield, groundScoop: !!p.groundScoop, recvThrow: !!p.recvThrow, rttsHop: !!p.rttsHop
      };
    },
    ball: function () {
      const b = S.ball; const vh = Math.hypot(b.vx, b.vz);
      return { x: +b.x.toFixed(3), y: +b.y.toFixed(3), z: +b.z.toFixed(3), vx: +b.vx.toFixed(3), vy: +b.vy.toFixed(3), vz: +b.vz.toFixed(3), spd: +Math.hypot(b.vx, b.vy, b.vz).toFixed(3), launchDeg: +(Math.atan2(b.vy, vh) * 180 / Math.PI).toFixed(2) };
    },
    pose: function (styleId, prog, infield) {
      const rig = RIGS.fielders[0]; if (!rig) return null;
      const info = throwStyleInfo(styleId);
      const st = { id: styleId, name: info.name, slot: info.slot, glove: !!info.glove, league: throwLeagueKey(), aimAdj: THROW_STYLE_TUNE[styleId] ? THROW_STYLE_TUNE[styleId].aimAdj : 0 };
      poseFielder(rig, "throw", { arm: prog, infield: !!infield, throwStyle: st, now: 0 });
      const P = rig._localPose || {}; const r = rig.handLocalR || [0, 0, 0], l = rig.handLocalL || [0, 0, 0];
      return { id: styleId, hipY: +(P.hipY || 0).toFixed(3), lean: +(P.lean || 0).toFixed(3), torsoYaw: +(P.torsoYaw || 0).toFixed(3),
        handR: [+r[0].toFixed(3), +r[1].toFixed(3), +r[2].toFixed(3)], handL: [+l[0].toFixed(3), +l[1].toFixed(3), +l[2].toFixed(3)],
        footL: P.footL ? P.footL.map(function (v) { return +v.toFixed(3); }) : null, footR: P.footR ? P.footR.map(function (v) { return +v.toFixed(3); }) : null };
    },
    poseGround: function (styleId, prog) {
      const rig = RIGS.fielders[1]; if (!rig) return null;
      const info = throwStyleInfo(styleId);
      const st = { id: styleId, name: info.name, slot: info.slot, glove: !!info.glove, league: throwLeagueKey(), aimAdj: THROW_STYLE_TUNE[styleId] ? THROW_STYLE_TUNE[styleId].aimAdj : 0 };
      const bak = S.play;
      S.play = { kind: "hit", groundScoop: { owner: 1, scoopY: 0.14, tl: GS_TL.fast } };
      poseFielder(rig, "ground_throw", { arm: prog, infield: true, throwStyle: st, groundScoop: true, scoopBall: { x: 0.05, y: 0.14, z: 0.44 }, scoopTl: GS_TL.fast, now: 0 });
      S.play = bak;
      const P = rig._localPose || {}; const r = rig.handLocalR || [0, 0, 0], l = rig.handLocalL || [0, 0, 0];
      return { id: styleId, hipY: +(P.hipY || 0).toFixed(3), lean: +(P.lean || 0).toFixed(3), handR: [+r[0].toFixed(3), +r[1].toFixed(3), +r[2].toFixed(3)], handL: [+l[0].toFixed(3), +l[1].toFixed(3), +l[2].toFixed(3)] };
    }
  };
}

// ── 33차 테스트 훅: KBO 시그니처 타격폼 6종 · 투구폼 5종 (경량 델타 오버레이) ──
if (window.__BB) {
  window.__BB.signature33 = {
    version: function () { return SIG_FORMS_VERSION; },
    batterIds: function () { return SIG_BATTER_ORDER.slice(); },
    pitcherIds: function () { return SIG_PITCHER_ORDER.slice(); },
    batterMeta: function () {
      const o = {};
      SIG_BATTER_ORDER.forEach(function (id) { const f = SIG_BATTER_FORMS[id]; o[id] = { id: id, chip: f.chip, name: f.name, arch: f.arch, players: f.players, ref: f.ref, note: f.note, delta: f.delta ? JSON.parse(JSON.stringify(f.delta)) : null }; });
      return o;
    },
    pitcherMeta: function () {
      const o = {};
      SIG_PITCHER_ORDER.forEach(function (id) { const f = SIG_PITCHER_FORMS[id]; o[id] = { id: id, chip: f.chip, name: f.name, arch: f.arch, players: f.players, ref: f.ref, note: f.note, params: f.params ? JSON.parse(JSON.stringify(f.params)) : null }; });
      return o;
    },
    batterOf: function (name) { return sigBatterFormIdFor(name); },
    pitcherOf: function (name) { return sigPitcherFormIdFor(name); },
    pitcherLine: function (name) { return sigPitcherLine(name); },
    playerTables: function () { return { batterCount: Object.keys(SIG_BATTER_BY_PLAYER).length, pitcherCount: Object.keys(SIG_PITCHER_BY_PLAYER).length, batters: Object.keys(SIG_BATTER_BY_PLAYER), pitchers: Object.keys(SIG_PITCHER_BY_PLAYER) }; },
    batterParams: function (ref) { return JSON.parse(JSON.stringify(sigBatterFormByRef(ref))); },
    pitcherParams: function (ref) { return JSON.parse(JSON.stringify(sigPitcherFormByRef(ref))); },
    batterPose: function (ref, sw, la) {
      const F = sigBatterFormByRef(ref); const P = batterPoseAt(sw, la == null ? 0 : la, F);
      const r3 = function (a) { return [+a[0].toFixed(4), +a[1].toFixed(4), +a[2].toFixed(4)]; };
      return { form: F.id, active: !!F.active, sw: sw, load: la == null ? 0 : la, torsoYaw: +P.torsoYaw.toFixed(4), hipsYaw: +P.hipsYaw.toFixed(4), lean: +P.lean.toFixed(4), roll: +P.roll.toFixed(4), hipX: +P.hipX.toFixed(4), hipY: +P.hipY.toFixed(4), hipZ: +P.hipZ.toFixed(4),
        footL: r3(P.footL), footR: r3(P.footR), footYawL: +P.footYawL.toFixed(4), footYawR: +P.footYawR.toFixed(4), hc: r3(P.hc), bd: r3(P.bd), hl: r3(P.hl), hr: r3(P.hr), batElevDeg: +(Math.asin(Math.max(-1, Math.min(1, P.bd[1]))) * 180 / Math.PI).toFixed(3) };
    },
    poseBatterNow: function (ref, opts) {
      const F = sigBatterFormByRef(ref); const rig = RIGS.batter;
      poseBatter(rig, Object.assign({ now: 0, dt: 1 }, opts || {}, { form: F }));
      const bp = rig._batPose || {};
      const r3 = function (a) { return [+a[0].toFixed(4), +a[1].toFixed(4), +a[2].toFixed(4)]; };
      return { form: rig._batFormId, handL: r3(rig.handLocalL || [0, 0, 0]), handR: r3(rig.handLocalR || [0, 0, 0]), batKnob: bp.batKnob ? r3(bp.batKnob) : null, batDir: bp.batDir ? r3(bp.batDir) : null, hipY: bp.hipY != null ? +bp.hipY.toFixed(4) : null, torsoYaw: bp.torsoYaw != null ? +bp.torsoYaw.toFixed(4) : null, footL: bp.footL ? r3(bp.footL) : null };
    },
    pitcherPose: function (ref, a) {
      const F = sigPitcherFormByRef(ref); const rig = RIGS.pitcher;
      posePitcher(rig, a == null ? 0.80 : a, { now: 0, form: F });
      const pp = rig._pitchPose;
      return { form: pp.form, a: +pp.a.toFixed(3), hipY: +pp.hipY.toFixed(4), hipZ: +pp.hipZ.toFixed(4), torsoYaw: +pp.torsoYaw.toFixed(4), lean: +pp.lean.toFixed(4), roll: +pp.roll.toFixed(4), armElevDeg: +pp.armElevDeg.toFixed(2), armSlotDeg: +pp.armSlotDeg.toFixed(2), handR: pp.handR.map(function (v) { return +v.toFixed(4); }), handL: pp.handL.map(function (v) { return +v.toFixed(4); }), releaseY: +pp.releaseY.toFixed(4), releaseAboveMoundCm: +((pp.releaseY - 0.265) * 100).toFixed(1) };
    },
    releaseOf: function (ref) {
      const F = sigPitcherFormByRef(ref); const rig = RIGS.pitcher; const p = S.pitcher;
      posePitcher(rig, PITCH_RELEASE_A, { now: 0, form: F });
      const ph = rig.pitchHand;
      return { form: F.id, x: +(p.x - ph.x).toFixed(4), y: +(0.265 + ph.y).toFixed(4), z: +(p.z - ph.z).toFixed(4), releaseAboveMoundCm: +(ph.y * 100).toFixed(1) };
    },
    setForm: function (kind, id) { return careerSetForm(kind, id); },
    careerForm: function () { const c = career || (S && S.career) || null; return c ? { batForm: c.batForm || "default", pitchForm: c.pitchForm || "default" } : null; }
  };
}

// ── 42차 테스트 훅: 커리어 멀티 슬롯 (최대 5개 · 전환 · 생성 · 삭제 · 레거시 자동 마이그레이션) ──
if (window.__BB) {
  window.__BB.slots = {
    max: function () { return CAREER_MAX_SLOTS; },
    keys: function () { return { meta: CAREER_META_KEY, prefix: CAREER_SLOT_PREFIX, legacy: CAREER_KEY }; },
    list: careerListSlots,
    active: function () { return careerActiveSlot; },
    meta: function () { return careerMetaRead(); },
    summary: function (c) { return careerSlotSummary(c || career); },
    select: careerSelectSlot,
    create: careerCreateInSlot,
    newInSlot: careerNewInSlot,
    startNew: careerStartNewFlow,
    del: careerDeleteSlot,
    firstEmpty: careerFirstEmptySlot,
    filled: careerSlotFilledCount,
    resetRuntime: function (c) { careerResetRuntimeForSlot(c === undefined ? career : c); return true; },
    modalOpen: function () { return (typeof careerSlotsModalOpen === "function") ? careerSlotsModalOpen() : false; },
    openModal: function (reason) { if (typeof openCareerSlotsModal === "function") openCareerSlotsModal(reason || ""); return true; },
    closeModal: function () { if (typeof closeCareerSlotsModal === "function") closeCareerSlotsModal(); return true; },
    renderModal: function () { if (typeof renderCareerSlotsModal === "function") renderCareerSlotsModal(); return true; }
  };
}

// ── 51차 테스트 훅: 슬로우 모션 팔·다리 속도 동기화(animLagMs · animNow) · 정밀(레이저) 송구 해금 게이트 ──
if (window.__BB) {
  window.__BB.slow51 = {
    lag: function () { return S.animLagMs || 0; },
    animNow: function () { return S.animNow || 0; },
    animClock: function (now) { return now - (S.animLagMs || 0); },
    dtFloor: function () { return (typeof syncAnimDtFloor === "number") ? syncAnimDtFloor : null; },
    preciseState: function () { return rttsPreciseState(); },
    preciseEnabled: function () { return rttsPreciseThrowEnabled(); },
    preciseUiKey: function () { return _ptUiKey; }
  };
  if (window.__BB.career) {
    window.__BB.career.preciseState = function (c) { return careerPreciseState(c || career); };
    window.__BB.career.preciseTrain = function (c) { return careerPreciseTrain(c || career); };
  }
}

// ── 75차 테스트 훅: 커리어 투수 하이라이트(선발 SP · 중간 계투 RP · 마무리 CP) ──
if (window.__BB) {
  window.__BB.hlp = {
    on: function () { return hlPitchOn(); },
    state: function () { return S.hlPitch; },
    role: function () { return (S.hlPitch && S.hlPitch.role) || null; },
    newState: hlpNewState,
    atBatPlan: hlpAtBatPlan,
    shouldDirect: hlpShouldDirectNow,
    roleLabel: hlpRoleLabel,
    summary: hlpSummaryText
  };
  if (window.__BB.career) {
    window.__BB.career.setPRole = careerSetPRole;
    window.__BB.career.pRole = function (c) { return careerPRole(c || career); };
    window.__BB.career.createP = function (name, pos, club, pRole) { career = newCareer(name, pos, club, pRole); S.career = career; careerResult = null; saveCareer(); return career; };
  }
}

// ── 83차(v0.80) 테스트 훅: 신입 아키타입 6종(야수 3 · 투수 3) · 기본 패시브 ──
if (window.__BB) {
  window.__BB.career83 = {
    archetypes: function () { return JSON.parse(JSON.stringify(CAREER_ARCHETYPES)); },
    order: function () { return JSON.parse(JSON.stringify(CAREER_ARCH_ORDER)); },
    defaultId: function (pos) { return CAREER_ARCH_DEFAULT[careerArchGroup(pos)]; },
    list: function (pos) { return careerArchList(pos).map(function (a) { return { id: a.id, group: a.group, icon: a.icon, name: a.name, role: a.role, deltas: a.deltas, passiveName: a.passiveName, passiveDesc: a.passiveDesc }; }); },
    sanitize: function (pos, arch) { return careerArchSanitize(pos, arch); },
    defaultStats: function (pos, arch) { return defaultCareerStats(pos, arch); },
    baseStats: function (pos) { return JSON.parse(JSON.stringify(CAREER_START_STATS[pos] || CAREER_START_STATS.SS)); },
    create: function (name, pos, club, pRole, arch) { career = newCareer(name, pos, club, pRole, arch); S.career = career; careerResult = null; saveCareer(); return career; },
    archOf: function (c) { return careerArchOf(c === undefined ? career : c); },
    archOn: function (id) { return careerArchOn(id); },
    fx: function () { return { reach: careerArchReach(), throwAcc: careerArchThrowAcc(), brkMul: careerArchBrkMul("slider"), brkFour: careerArchBrkMul("four"), heat: careerArchHeatMul(), breakWhiff: careerArchBreakWhiffMul(), gauge: careerArchGaugeMul(), scatter: careerArchScatterMul() }; },
    setupState: function () { return { pos: setupPos, arch: setupArch, pRole: setupPRole }; },
    cards: function () {
      const g = document.getElementById("setup-arch-grid"); if (!g) return [];
      return Array.prototype.map.call(g.querySelectorAll(".arch-card"), function (b) { return { arch: b.dataset.arch, active: b.classList.contains("active"), text: b.textContent.replace(/\s+/g, " ").trim() }; });
    },
    badge: function () { const h = document.getElementById("hub-arch-chip"); const c = document.getElementById("hb-arch-badge"); return { chip: h ? h.textContent : null, chipHidden: !!(h && h.classList.contains("hidden")), card: c ? c.textContent.replace(/\s+/g, " ").trim() : null }; }
  };
  if (window.__BB.career) {
    window.__BB.career.createArch = window.__BB.career83.create;
    window.__BB.career.archetype = function () { return career ? career.archetype : null; };
  }
}
