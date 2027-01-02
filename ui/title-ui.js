/**
 * ui/title-ui.js — 타이틀 화면: 카메라 회전(tickTitle), 새 커리어/이어하기/바로 한 판 메뉴, 설정·패치노트 모달,
 *   선수 설정(포지션·학교), 커리어 현황 카드, initTitleUI
 *   · 주요 진입점: initTitleUI · refreshTitleUI/enterTitle/leaveTitle/exitToTitle · startCareerGame/startQuickGame ·
 *     openTitlePanel/closeTitlePanel · openPatchNotes/closePatchNotes · setQualityFromMenu/setSoundFromMenu · renderCareerStatus
 * · 의존성: ui/career-core.js, ui/career-hub.js, engine/career-sim.js, engine/game-loop.js, data/patch-notes.js.
 */
"use strict";

// ── 타이틀 카메라 · 타이틀/게임 전환 ────────────────────────
function tickTitle(dt) {
  titleT += dt;
  updateCamera(dt);
}
function updateCareerHUD() {
  const bar = document.getElementById("career-bar"); if (!bar) return;
  const on = !!(S.careerOn && S.career);
  bar.classList.toggle("hidden", !on);
  if (!on) return;
  const c = S.career, L = CAREER_LEAGUES[c.league];
  const lg = document.getElementById("cb-league"), nm = document.getElementById("cb-name"), pg = document.getElementById("cb-prog");
  const hsG = c.league === "hs" ? Math.min(CAREER_HS_YEARS, c.year || 1) : 0;
  if (lg) lg.textContent = c.league === "hs" ? careerHsShortLabel(c) : L.short;
  if (nm) nm.textContent = c.pos + " " + c.name + " · " + careerClubShort(c.club);
  const psOn = !!(c.postseason && c.postseason.active && c.postseason.series);
  if (pg) {
    if (psOn) { const s = c.postseason.series; pg.textContent = "🔥 가을야구 " + s.short + " " + s.gameNo + "차전 vs " + careerClubShort(s.oppId) + " · " + s.myW + "–" + s.oppW + " (" + s.best + "승 선착)"; }
    else pg.textContent = c.league === "mlb" ? ("MLB " + (c.games + 1) + "번째 경기 · " + (c.year || 1) + "년차") : (c.league === "hs" ? ("시즌 " + (c.games + 1) + "/" + L.games + "경기 · 고교 " + hsG + "학년 · " + (hsG >= CAREER_HS_YEARS ? "졸업·KBO 드래프트 시즌" : "3학년 졸업 때 KBO 드래프트")) : ("시즌 " + (c.games + 1) + "/" + L.games + "경기 · " + (c.year || 1) + "년차 · " + L.goal + "까지 " + Math.max(0, L.games - c.games) + "경기"));
  }
  // 18차: 가을야구 시리즈 상황 배지 (인게임 상단 — 시리즈 전적·차전·선착 승수)
  const pb = document.getElementById("ps-badge");
  if (pb) {
    if (psOn) {
      const s = c.postseason.series;
      pb.textContent = "🔥 가을야구 · " + s.name + " " + s.gameNo + "차전 · " + careerClubShort(c.club) + " " + s.myW + " : " + s.oppW + " " + careerClubShort(s.oppId) + " · " + s.best + "승 선착" + (s.advantage ? " (4위 1승 어드밴티지)" : "");
      pb.classList.remove("hidden");
    } else pb.classList.add("hidden");
  }
}
function careerProgressText(c) {
  if (!c) return "";
  const L = CAREER_LEAGUES[c.league];
  return c.league === "mlb" ? ("MLB " + c.games + "경기") : (c.games + "/" + L.games + "경기");
}
function refreshTitleUI() {
  const c = career;
  const main = document.getElementById("t-career-main"), sub = document.getElementById("t-career-sub"), ssub = document.getElementById("t-status-sub");
  if (!main) return;
  // 42차: 슬롯 관리 버튼 카운트 + 현재 슬롯 요약
  { const sc = document.getElementById("t-slots-count"); if (sc) sc.textContent = careerSlotFilledCount() + "/" + CAREER_MAX_SLOTS;
    const sbs = document.getElementById("t-slots-sub"); if (sbs) sbs.textContent = c ? ("현재 슬롯 " + (careerActiveSlot || "?") + " · " + careerClubShort(c.club) + " " + c.pos + " " + c.name) : "빈 슬롯에서 투수·타자 커리어를 따로 시작"; }
  if (c) {
    const L = CAREER_LEAGUES[c.league];
    main.textContent = "커리어 이어하기";
    const ovrC = careerOvr(c), clC = careerClubName(c.club);
    if (sub) sub.textContent = c.pending ? (careerPendingLabel(c.pending) + " · " + c.pending.grade + "등급 · " + clC) : (L.name + " · " + clC + " · " + c.pos + " " + c.name + " · " + careerStageText(c) + " · " + careerProgressText(c));
    if (ssub) ssub.textContent = L.name + " · " + clC + " · OVR " + ovrC + " (" + careerOvrGrade(ovrC) + ") · " + careerStageText(c);
  } else {
    main.textContent = "커리어 시작";
    if (sub) sub.textContent = "고교야구 → KBO → MLB";
    if (ssub) ssub.textContent = "현재 리그 · 포지션 · 승급 조건";
  }
}
function leaveTitle() {
  titleActive = false;
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.remove("title-mode");
  closeTitlePanel();
  closePatchNotes();
  if (ui.callout) ui.callout.classList.remove("show");
  hideBanner();
}
function enterTitle() {
  titleActive = true;
  titleT = 0;
  S.careerOn = false;
  closePatchNotes();
  if (typeof document !== "undefined" && document.body && document.body.classList) {
    document.body.classList.add("title-mode");
    document.body.classList.remove("career-run");
    document.body.classList.remove("hub-open");   // 6차: 타이틀 복귀 시 허브 닫기
  }
  if (typeof careerHubCloseOnTitle === "function") careerHubCloseOnTitle();
  hideCareerResult();
  if (ui.modal) ui.modal.classList.remove("show");
  if (ui.pauseOverlay) ui.pauseOverlay.classList.remove("show");
  if (ui.callout) ui.callout.classList.remove("show");
  hideBanner();
  updateCareerHUD();
  refreshTitleUI();
  S.paused = false; perf.paused = false;
  if (ui.pauseOverlay) ui.pauseOverlay.classList.remove("show");
  if (ui.pauseBtn) { ui.pauseBtn.textContent = "⏸️"; ui.pauseBtn.setAttribute("aria-label", "일시정지"); }
  camSnapNext = true;
}
function exitToTitle() {
  // 게임 → 메인 화면: 커리어 기록은 저장된 상태 그대로, 진행 중이던 경기는 버린다
  S.careerOn = false;
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.remove("career-run");
  hideCareerResult();
  RTTS_POS = "SS";
  if (typeof careerApplyTeamsForMatch === "function") careerApplyTeamsForMatch();   // 6차: 타이틀 구장은 기본 LIONS/EAGLES
  startMode("bat");   // 씬을 기본 상태로 초기화(공·주자·수비 위치) — HUD는 title-mode CSS가 숨긴다
  enterTitle();
}
function startCareerGame() {
  if (!career) return;
  if (career.pending) { careerResult = career.pending; hideCareerResult(); openCareerHub("home"); return; }   // 6차: 계약서 선택은 커리어 허브에서
  const _milNow = careerMil(career);
  if (_milNow.status === "sangmu" || _milNow.status === "active") { careerMilAct(career, "serve"); hideCareerResult(); openCareerHub("home"); return; }   // 6차: 복무 중이면 복무 시즌 진행 (30차: 병역 탭 삭제 → 홈)
  if (typeof closeCareerHub === "function") closeCareerHub();
  hideCareerResult();
  S.career = career; S.careerOn = true;
  RTTS_POS = career.pos;
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.add("career-run");
  leaveTitle();
  if (typeof careerApplyTeamsForMatch === "function") careerApplyTeamsForMatch();   // 6차: 내 구단·상대 구단 유니폼/모자/등번호/팀 이니셜 적용
  startMode("rtts");
  updateCareerHUD();
  if (S.hl && S.hl.on) {
    // 7차: 하이라이트 경기 안내 — 내 타석·수비 찬스만 직접 플레이, 나머지는 빠른 스킵
    if (career.postseason && career.postseason.active && career.postseason.series) {
      const ps = career.postseason, s = ps.series;
      after(0.45, () => { if (S.careerOn && S.hl && S.phase !== "over") showBanner("🔥 가을야구 " + s.short + " " + s.gameNo + "차전", "vs " + careerClubShort(s.oppId) + " · 시리즈 " + s.myW + "–" + s.oppW + " · " + s.best + "승 선착", 2300); });
    } else {
      after(0.45, () => { if (S.careerOn && S.hl && S.phase !== "over") showBanner("⭐ 하이라이트 경기", (career.keyTag ? (career.keyTag + " · ") : "") + "내 타석 " + S.hl.batPlan + "회 · 수비 찬스 " + S.hl.fieldPlan + "회 (나머지는 빠른 스킵)", 1900); });
    }
  }
  if (career.league === "mlb" && career.games === 0) {
    after(S.hl ? 2.5 : 0.65, () => { if (S.careerOn && S.phase !== "over") showBanner("MLB 데뷔!", "도전 목표 · MLB 올스타 / 골드글러브", 2100); });
  }
  if (S.hlPitch && S.hlPitch.on) {
    // 75차: 투수 하이라이트 안내 — 보직별 핵심 타자만 직접 투구, 나머지는 빠른 스킵
    const hp = S.hlPitch;
    const rl = (typeof CAREER_PROLE_LABEL !== "undefined") ? CAREER_PROLE_LABEL[hp.role] : hp.role;
    const sub = hp.role === "CP" ? ("9회 등판 · 남은 아웃카운트/이닝 끝까지 전부 직접 투구") : (hp.role === "RP" ? ("6~8회 접전·위기 핵심 타자 " + hp.plan + "명만 직접 투구 · 나머지 빠른 스킵") : ("1·3~7회 핵심 타자 " + hp.plan + "명만 직접 투구 · 나머지 빠른 스킵"));
    after(0.45, () => { if (S.careerOn && S.hlPitch && S.hlPitch.on && S.phase !== "over") showBanner("⭐ 투수 하이라이트 · " + rl, sub, 2100); });
  }
}
function startQuickGame(mode) {
  if (!titleActive) return;
  S.careerOn = false;
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.remove("career-run");
  if (typeof closeCareerHub === "function") closeCareerHub();
  if (mode === "rtts") RTTS_POS = "SS";
  if (typeof careerApplyTeamsForMatch === "function") careerApplyTeamsForMatch(true);   // 6차: 바로 한 판은 기본 LIONS/EAGLES ×1.000 (밸런스 무변경)
  leaveTitle();
  startMode(mode === "pitch" ? "pitch" : (mode === "rtts" ? "rtts" : "bat"));
  updateCareerHUD();
  refreshTitleUI();
}

// ── 타이틀 패널 (커리어 시작 / 바로 한 판 / 현황 / 설정) ──────
function syncSetupPosUI() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  document.querySelectorAll("#setup-pos-grid .pos-pick").forEach((b) => { if (b && b.classList) b.classList.toggle("active", !!(b.dataset && b.dataset.pos === setupPos)); });
  // 75차: 포지션이 투수(P)일 때만 보직 선택(SP/RP/CP)을 보여 준다
  const pr = document.getElementById("setup-prole");
  if (pr && pr.classList) pr.classList.toggle("hidden", setupPos !== "P");
  if (setupPos === "P") syncSetupPRoleUI();
  syncSetupArchUI();   // 83차: 포지션 그룹(야수↔투수)에 맞는 아키타입 카드 3장
}
// ── 83차(v0.80): 신입 아키타입 3장 카드(아이콘 + 이름 + 스텟 ±preview + 기본 패시브 1줄) ──
function careerArchCardHtml(a, active) {
  const keys = careerStatKeys(a.group === "P" ? "P" : "SS");
  const dl = keys.filter(function (k) { return Number(a.deltas[k] || 0) !== 0; }).map(function (k) {
    const d = Number(a.deltas[k]); const txt = (d > 0 ? "+" : "−") + Math.abs(d);
    return `<i class="${d > 0 ? "up" : "dn"}">${CAREER_STAT_LABEL[k]} ${txt}</i>`;
  }).join("");
  return `<button class="arch-card${active ? " active" : ""}" type="button" role="radio" aria-checked="${active ? "true" : "false"}" data-arch="${a.id}">` +
    `<span class="arch-top"><span class="arch-ico">${a.icon}</span><b class="arch-name">${a.name}</b></span>` +
    `<span class="arch-role">${a.role}</span>` +
    `<span class="arch-deltas">${dl}</span>` +
    `<span class="arch-passive"><em>「${a.passiveName}」</em> ${a.passiveDesc}</span>` +
  `</button>`;
}
function syncSetupArchUI() {
  if (typeof document === "undefined") return;
  const grid = document.getElementById("setup-arch-grid");
  if (!grid) return;   // 88차(v0.85): 신입 아키타입 선택 제거 — 그리드가 없으면 안전하게 no-op(에러 0)
  const list = careerArchList(setupPos);
  if (list.length && !list.some(function (a) { return a.id === setupArch; })) setupArch = list[0].id;
  grid.innerHTML = list.map(function (a) { return careerArchCardHtml(a, a.id === setupArch); }).join("");
}
function syncSetupPRoleUI() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  document.querySelectorAll("#setup-prole-grid .prole-pick").forEach((b) => {
    if (b && b.classList) b.classList.toggle("active", !!(b.dataset && b.dataset.prole === setupPRole));
    if (b && b.setAttribute) b.setAttribute("aria-pressed", (b.dataset && b.dataset.prole === setupPRole) ? "true" : "false");
  });
  const note = document.getElementById("setup-prole-note");
  if (note && typeof CAREER_PROLE_DESC !== "undefined") note.textContent = CAREER_PROLE_DESC[setupPRole] || "";
}
function syncSettingsUI() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  document.querySelectorAll("#set-quality button").forEach((b) => b.classList.toggle("active", b.dataset.q === perf.level));
  document.querySelectorAll("#set-sound button").forEach((b) => b.classList.toggle("active", (b.dataset.s === "1") === !!soundOn));
  const cf = document.getElementById("set-reset-confirm"); if (cf) cf.classList.add("hidden");
  const rb = document.getElementById("set-reset-btn"); if (rb) rb.classList.toggle("disabled", !career);
  if (typeof preciseThrowSyncUI === "function") preciseThrowSyncUI();
  syncStadiumUI();
}
// ── 19차: KBO 10개 홈구장 프리셋 선택 UI (바로 한 판 패널 + 설정 모달) ──
function stadiumOptionsHtml() {
  if (typeof KBO_STADIUMS === "undefined") return "";
  return KBO_STADIUMS.map(function (s) {
    const tag = s.skinKey ? (" · " + s.skinKey.toUpperCase() + " 스킨") : "";
    return `<option value="${commEsc(s.id)}">${commEsc(s.name)}${tag} — ${commEsc(s.team)}</option>`;
  }).join("");
}
function fillStadiumSelects() {
  ["quick-stadium", "set-stadium"].forEach(function (id) {
    const el = document.getElementById(id); if (!el) return;
    if (!el._filled) { el.innerHTML = stadiumOptionsHtml(); el._filled = true; }
  });
  syncStadiumUI();
}
function syncStadiumUI() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  const qid = (typeof quickStadiumId !== "undefined") ? quickStadiumId : "gwangju-kia";
  const cs = (typeof KBO_STADIUM_BY_ID !== "undefined") ? (KBO_STADIUM_BY_ID[qid] || KBO_STADIUM_BY_ID[KBO_STADIUM_DEFAULT]) : null;
  ["quick-stadium", "set-stadium"].forEach(function (id) {
    const el = document.getElementById(id);
    if (el && el.value !== qid) el.value = qid;
  });
  const meta = document.getElementById("quick-stadium-meta");
  if (meta && cs) meta.textContent = cs.name + " · " + (cs.capacity ? Number(cs.capacity).toLocaleString("ko-KR") + "석" : "") + " · 펜스 " + cs.fenceH + "m";
  const cur = (typeof currentStadiumInfo === "function") ? currentStadiumInfo() : null;
  const kick = document.getElementById("ts-kicker-stad");
  if (kick && cur) kick.textContent = cur.name;
}
function onStadiumSelectChange(e) {
  const el = e && e.target ? e.target : null;
  if (!el || !el.value) return;
  playSound("ui");
  if (typeof setQuickStadium === "function") setQuickStadium(el.value);
  else syncStadiumUI();
}
function careerTotalsCells(t, isP) {
  const cells = isP
    ? [["통산 경기", t.games], ["이닝", careerIp(t)], ["탈삼진", t.k], ["승리", t.wins], ["방어율", t.outs > 0 ? careerEra(t).toFixed(2) : "—"], ["피안타", t.hits]]
    : [["통산 경기", t.games], ["타율", (t.ab || 0) > 0 ? ((t.h || 0) / t.ab).toFixed(3).replace(/^0/, "") : "—"], ["안타", t.h || 0], ["홈런", t.hr || 0], ["타점", t.rbi || 0], ["처리", careerPoA(t)], ["실책", t.errors], ["수비율", careerPoA(t) + t.errors > 0 ? fpctText(careerFpct(t)) : "—"], ["병살·보살", t.dp + t.ofAssist], ["호수비", t.great]];
  return cells.map((x) => `<div class="cs-cell"><span>${x[0]}</span><b>${x[1]}</b></div>`).join("");
}
function careerStatBarsHtml(c) {
  const keys = careerStatKeys(c.pos);
  return keys.map((k) => {
    const v = c.stats[k];
    const pct = Math.round(clamp((v - CAREER_STAT_MIN) / (CAREER_STAT_MAX - CAREER_STAT_MIN), 0, 1) * 100);
    return `<div class="cs-stat"><span class="sk">${CAREER_STAT_LABEL[k]}</span><span class="sbar"><i style="width:${pct}%"></i></span><b>${v}</b></div>`;
  }).join("");
}
function careerStatLine(c) {
  return careerStatKeys(c.pos).map((k) => CAREER_STAT_LABEL[k] + " " + c.stats[k]).join(" · ");
}
function careerHistoryHtml(c) {
  const h = Array.isArray(c.history) ? c.history : [];
  if (!h.length) return "";
  return `<div class="cs-hist">` + h.slice(-6).map((x) => `<span>${careerHistYearText(x)} · ${careerClubShort(x.club)} · <em>${x.grade}</em> ${x.score}${x.next && x.next !== x.club ? " → " + careerClubShort(x.next) : ""}</span>`).join("") + `</div>`;
}
function renderCareerStatus() {
  const body = document.getElementById("status-body"), playBtn = document.getElementById("status-play-btn");
  if (!body) return;
  const c = career;
  if (!c) {
    body.innerHTML = `<div class="cs-empty">아직 커리어가 없습니다.<br>고교야구에서 시작해 KBO · MLB까지 올라가 보세요.</div>`;
    if (playBtn) playBtn.textContent = "커리어 시작 ▶";
    return;
  }
  const L = CAREER_LEAGUES[c.league], isP = c.pos === "P";
  const ovr = careerOvr(c), og = careerOvrGrade(ovr), ogCls = careerGradeClass(og);
  // ── 5차: 시즌 결산 후 클럽 선택 대기 중이면 선택 화면만 ──
  if (c.pending) {
    const p = c.pending;
    const pHs = p.from === "hs";
    const resTxt = p.verdict === "promoted" ? (p.from === "hs" ? "🎉 KBO 드래프트 지명!" : "🎉 MLB 영입 오퍼 도착!") : (p.verdict === "advance" ? ("🎓 고교 " + (p.nextGrade || Math.min(CAREER_HS_YEARS, (p.year || 1) + 1)) + "학년 진급") : (p.verdict === "undrafted" ? "😔 드래프트 미지명" : "시즌 결산 완료"));
    const pHeadTxt = pHs ? (careerHsSettledLabel(p.year || 1) + " 결산 · " + p.grade + "등급 · " + p.score + "점") : ((p.year || 1) + "년차 결산 · " + p.grade + "등급 · " + p.score + "점");
    const pNote = p.verdict === "advance" ? ("진급하면 고교 " + (p.nextGrade || Math.min(CAREER_HS_YEARS, (p.year || 1) + 1)) + "학년 시즌을 시작합니다. (고교 이적 없음)") : (p.verdict === "undrafted" ? "현 소속 고교에서 드래프트 재도전 시즌을 시작합니다." : (pHs ? "KBO 구단을 선택하면 KBO 리그에서 다음 시즌을 시작합니다." : ("구단을 선택하면 다음 시즌(" + (c.year || 1) + "년차)을 시작할 수 있습니다.")));
    body.innerHTML = `<div class="cs-pending" id="status-pending">` +
      `<div class="cs-pend-head"><span class="cs-grade ${careerGradeClass(p.grade)}">${p.grade}</span><div><b>${pHeadTxt}</b><small>${resTxt} · ${L.name} · ${commEsc(careerClubName(p.seasonClub || c.club))} · OVR ${p.ovrBefore} → ${p.ovrAfter} (${p.ovrGrade || og})</small><small>${commEsc(careerStatLine(c))}</small></div></div>` +
      `<div class="cs-pend-title">${commEsc(careerClubTitleText(p))}</div>` +
      `<div class="club-list" id="status-club-list">${careerClubOptionsHtml(p)}</div>` +
      (typeof careerMilSettleHtml === "function" ? careerMilSettleHtml(c, "status") : "") +
      `<div class="cs-note">${pNote}</div>` +
      `</div>`;
    const list = document.getElementById("status-club-list");
    if (list) list.querySelectorAll(".club-opt").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); careerClubPickFromStatus(b.dataset.club); }));
    const pms = document.getElementById("status-mil");
    if (pms) pms.querySelectorAll(".hbm-btn").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); if (b.disabled) return; careerMilSettleAct(b.dataset.milSettle, "status"); renderCareerStatus(); }));
    if (playBtn) { playBtn.textContent = "클럽 선택 후 시작 ▶"; playBtn.style.display = "none"; }
    return;
  }
  if (playBtn) playBtn.style.display = "";
  const order = ["hs", "kbo", "mlb"], ci = order.indexOf(c.league);
  const ladder = order.map((k, i) => {
    const cls = i === ci ? " on" : (i < ci ? " done" : "");
    const nm = k === "hs" ? "고교야구" : (k === "kbo" ? "KBO 리그" : "MLB");
    return `<div class="cs-step${cls}">${i < ci ? "✓ " : ""}${nm}</div>`;
  }).join('<span class="cs-arrow">→</span>');
  const badges = (c.badges || []).map((b) => `<span class="cs-badge">🏅 ${commEsc(b)}</span>`).join("");
  const lastH = (Array.isArray(c.history) && c.history.length) ? c.history[c.history.length - 1] : null;
  const lastTxt = c.lastGrade ? `<div class="cs-season-line">직전 시즌 ${lastH ? careerHistYearText(lastH) : ((c.lastYear || Math.max(1, (c.year || 1) - 1)) + "년차")} 평가 <b>${c.lastGrade}등급</b>${c.lastScore != null ? " · " + c.lastScore + "점" : ""}</div>` : "";
  const left = `<div class="cs-left"><div class="cs-ladder">${ladder}</div>` +
    `<div class="cs-player"><span class="cs-name">${commEsc(c.name)}</span><span class="cs-pos">${c.pos} · ${CAREER_POS_NAME[c.pos] || ""}</span><span class="cs-club-chip"><i style="background:${careerClubColor(c.club)}"></i>${commEsc(careerClubName(c.club))} · ${commEsc(careerStageText(c))}</span>${badges}</div>` +
    `<div class="cs-stats"><div class="cs-stats-head"><span class="cs-stats-title">선수 스텟 <small>기준 60 = ×1.00</small></span><span class="cs-ovr">OVR <b>${ovr}</b><span class="cs-grade ${ogCls}">${og}</span></span></div>` +
    `<div class="cs-stat-grid">${careerStatBarsHtml(c)}</div>${lastTxt}${careerHistoryHtml(c)}</div>` +
    `<div class="cs-totals">${careerTotalsCells(c.total, isP)}</div></div>`;
  let right = `<div class="cs-right">`;
  if (c.league !== "mlb") {
    const reqs = careerReqs(c.league, c.pos, c.season, ovr);
    const hsNow = c.league === "hs", hsG = hsNow ? Math.min(CAREER_HS_YEARS, c.year || 1) : 0;
    const goalTxt = hsNow ? (hsG >= CAREER_HS_YEARS ? "KBO 드래프트 심사 (고교 3학년 졸업)" : ("KBO 드래프트 조건 — 고교 " + hsG + "학년 · 3학년 졸업 때 심사")) : (L.goal + " 조건");
    const reqNote = hsNow ? (hsG >= CAREER_HS_YEARS ? ("졸업 시즌 결산 — 성적 AND 실력(OVR " + CAREER_OVR_REQ.hs + "+) 충족 시 KBO 드래프트 지명 · 미달 시 현 고교에서 재도전") : "1·2학년은 진급만 (드래프트·전학/이적 없음) · 3학년 졸업 결산에서만 KBO 드래프트")
      : (c.league === "kbo" ? ("심사까지 " + Math.max(0, L.games - c.games) + "경기 · KBO " + CAREER_MLB_SEASONS + "시즌+ AND OVR " + CAREER_OVR_REQ.kbo + "+ AND 시즌 등급 S/A AND 세부 지표 충족 시 MLB 포스팅 · 못 채우면 " + L.stay)
        : ("심사까지 " + Math.max(0, L.games - c.games) + "경기 · 성적 AND 실력(OVR " + CAREER_OVR_REQ[c.league] + "+) 충족 시 승격 · 못 채우면 " + L.stay));
    right += `<div class="cs-sub">${goalTxt} <span>${c.games}/${L.games}경기</span></div>` + reqs.map(reqRowHtml).join("") +
      `<div class="cs-note">${reqNote}</div>`;
  } else {
    const goals = careerMlbGoals(c);
    right += `<div class="cs-sub">MLB 도전 목표 <span>MLB ${c.games}경기 · ${c.year || 1}년차</span></div>` + goals.map((gl) =>
      `<div class="cs-goal${gl.got ? " done" : ""}"><div class="cs-goal-head"><span>${gl.name}${gl.got ? " 🏆" : ""}</span><em>${gl.got ? "달성!" : (Math.min(c.games || 0, gl.gamesMin) + "/" + gl.gamesMin + "경기 · " + (gl.achieved ? "달성!" : "진행"))}</em></div>${gl.reqs.map(reqRowHtml).join("")}</div>`).join("");
  }
  right += `<div class="cs-note">승격·영입 ${c.promos}회 · 잔류/재도전 ${c.fails}회 · ` + (c.league === "hs" ? "고교는 이적 없음 · 시즌 중 클럽/학교 변경 불가" : "1년(시즌 결산)마다만 재계약/이적 · 시즌 중 클럽 변경 불가") + `</div></div>`;
  body.innerHTML = `<div class="cs-grid">${left}${right}</div>`;
  if (playBtn) playBtn.textContent = "다음 경기 시작 ▶";
}
function fillSetupClubs() {
  const sel = document.getElementById("setup-club"); if (!sel || sel._filled) return;
  const regions = [];
  CAREER_CLUBS.hs.forEach((x) => { if (regions.indexOf(x.region) < 0) regions.push(x.region); });
  let html = "";
  regions.forEach((rg) => {
    html += `<optgroup label="${rg}">`;
    CAREER_CLUBS.hs.filter((x) => x.region === rg).forEach((x) => { html += `<option value="${commEsc(x.id)}">${commEsc(x.name)}</option>`; });
    html += `</optgroup>`;
  });
  sel.innerHTML = html; sel._filled = true;
  const cnt = document.getElementById("setup-club-count");
  if (cnt) cnt.textContent = CAREER_CLUBS.hs.length + "개교 · 2026 제54회 봉황대기";
}

function openTitlePanel(kind) {
  if (kind === "setup" && career && careerNewSlotTarget == null) { openCareerHub("home"); return; }   // 9차: 기존 커리어가 있으면 소속 고교(클럽) 재선택 불가 — 42차: 빈 슬롯 '새 커리어'일 때만 연다
  titlePanel = kind;
  const wrap = document.getElementById("title-panel"); if (!wrap) return;
  wrap.classList.remove("hidden");
  ["setup", "quick", "status", "settings"].forEach((k) => { const el = document.getElementById("panel-" + k); if (el) el.classList.toggle("hidden", k !== kind); });
  const card = wrap.querySelector && wrap.querySelector(".tp-card");
  if (card && card.classList) card.classList.toggle("wide", kind === "status" || kind === "setup");   // 5차: 넓은 화면에서 2단 현황/입단 설정
  if (kind === "setup") {
    const baseC = (careerNewSlotTarget == null) ? career : null;   // 42차: 빈 슬롯 새 커리어는 기본값으로 시작
    setupPos = (baseC && CAREER_POS.indexOf(baseC.pos) >= 0) ? baseC.pos : (setupPos || "SS");
    setupPRole = (baseC && baseC.pos === "P" && typeof careerPRole === "function") ? careerPRole(baseC) : setupPRole || "SP";
    // 88차(v0.85): 신입 아키타입 선택 제거 — 새 커리어는 아키타입 없이(null) 포지션 기본 균형 스텟으로 시작
    const inp = document.getElementById("setup-name"); if (inp) inp.value = (baseC && baseC.name) || "박선우";
    fillSetupClubs();
    setupClub = (baseC && baseC.league === "hs" && careerClub(baseC.club)) ? baseC.club : (setupClub || CAREER_DEFAULT_CLUB.hs);
    const sel = document.getElementById("setup-club"); if (sel) sel.value = setupClub;
    syncSetupPosUI();
    const sn = document.getElementById("setup-slot-note");
    if (sn) { sn.textContent = (careerNewSlotTarget != null) ? ("💾 슬롯 " + careerNewSlotTarget + "에 새 커리어를 만듭니다 — 다른 슬롯은 그대로 유지됩니다.") : ""; sn.classList.toggle("hidden", careerNewSlotTarget == null); }
  } else if (kind === "status") renderCareerStatus();
  else if (kind === "settings") syncSettingsUI();
  if (kind === "quick" || kind === "settings") fillStadiumSelects();   // 19차: 구장 드롭다운 채우기
}
function closeTitlePanel() {
  titlePanel = null;
  careerNewSlotTarget = null;
  const w = document.getElementById("title-panel"); if (w) w.classList.add("hidden");
}
// ── 42차: 커리어 슬롯 관리 모달 (타이틀·허브 공용 · #app 직속 z-index 96) ──────
let slotsDelPending = null;
let slotsFullNotice = false;
function careerSlotsModalOpen() { const m = document.getElementById("career-slots-modal"); return !!(m && m.classList && m.classList.contains("show")); }
function closeCareerSlotsModal() {
  const m = document.getElementById("career-slots-modal"); if (m) m.classList.remove("show");
  slotsDelPending = null; slotsFullNotice = false;
}
function careerSlotTimeText(t) {
  if (!t) return "저장 기록 없음";
  const d = new Date(t); const p = function (n) { return (n < 10 ? "0" : "") + n; };
  return d.getFullYear() + "." + p(d.getMonth() + 1) + "." + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + " 저장";
}
function renderCareerSlotsModal() {
  const list = document.getElementById("sl-list"); if (!list) return;
  const slots = careerListSlots();
  const filled = slots.filter(function (s) { return !s.empty; }).length;
  const cnt = document.getElementById("sl-count-label"); if (cnt) cnt.textContent = "저장 " + filled + " / " + CAREER_MAX_SLOTS + " · 최대 " + CAREER_MAX_SLOTS + "개까지 동시에";
  const full = filled >= CAREER_MAX_SLOTS;
  const note = document.getElementById("sl-note");
  if (note) {
    note.textContent = (full || slotsFullNotice) ? "슬롯이 가득 찼어요 — 기존 슬롯을 [삭제]한 뒤 새로 시작하거나 [이어하기]로 전환하세요." : "슬롯을 골라 이어서 플레이하거나, 빈 슬롯에서 새로 시작하세요.";
    note.classList.toggle("warn", full || slotsFullNotice);
  }
  const nb = document.getElementById("sl-new-btn"); if (nb) { nb.disabled = full; nb.classList.toggle("disabled", full); }
  list.innerHTML = slots.map(function (s) {
    if (s.empty) {
      return `<div class="sl-slot empty" data-slot="${s.id}">` +
        `<div class="sl-num"><b>슬롯 ${s.id}</b><em>비어 있음</em></div>` +
        `<div class="sl-main"><div class="sl-empty-txt">새 선수로 커리어를 시작할 수 있어요</div></div>` +
        `<div class="sl-btns"><button class="sl-btn new" data-act="new" data-slot="${s.id}" type="button">＋ 새 커리어 시작</button></div>` +
      `</div>`;
    }
    const pending = (slotsDelPending === s.id);
    const posTxt = (s.pos || "") + (s.posName ? " " + s.posName : "");
    const progTxt = s.league === "mlb" ? ("MLB " + s.games + "경기") : (s.games + "/" + (s.seasonLen || 0) + "경기");
    return `<div class="sl-slot filled${s.active ? " active" : ""}" data-slot="${s.id}">` +
      `<div class="sl-num"><b>슬롯 ${s.id}</b>${s.active ? `<span class="sl-badge">활성</span>` : ""}</div>` +
      `<div class="sl-main">` +
        `<div class="sl-line1"><span class="sl-club"><i style="background:${careerClubColor(s.club)}"></i>${commEsc(s.clubName)}</span><span class="sl-league">${commEsc(s.leagueName || s.league)} · ${commEsc(s.stage || ((s.year || 1) + "년차"))}</span></div>` +
        `<div class="sl-line2"><b class="sl-name">${commEsc(s.name)}</b><span class="sl-pos">${commEsc(posTxt)}</span><span class="sl-ovr">OVR <b>${s.ovr}</b><em class="sl-grade ${careerGradeClass(s.grade)}">${commEsc(s.grade)}</em></span></div>` +
        `<div class="sl-line3"><span>${commEsc(progTxt)}</span><span>${commEsc(careerSlotTimeText(s.updatedAt))}</span></div>` +
      `</div>` +
      `<div class="sl-btns">` +
        `<button class="sl-btn go${s.active ? " is-active" : ""}" data-act="select" data-slot="${s.id}" type="button">${s.active ? "현재 슬롯" : "이어하기"}</button>` +
        (pending
          ? `<button class="sl-btn del confirm" data-act="del-confirm" data-slot="${s.id}" type="button">정말 삭제?</button><button class="sl-btn cancel" data-act="del-cancel" data-slot="${s.id}" type="button">취소</button>`
          : `<button class="sl-btn del" data-act="del" data-slot="${s.id}" type="button">삭제</button>`) +
      `</div>` +
    `</div>`;
  }).join("");
}
function openCareerSlotsModal(reason) {
  const m = document.getElementById("career-slots-modal"); if (!m) return;
  if (titlePanel) closeTitlePanel();
  slotsDelPending = null;
  slotsFullNotice = (reason === "full");
  renderCareerSlotsModal();
  m.classList.add("show");
  if (typeof playSound === "function") playSound("ui");
}
// ── 14차: 타이틀 패치노트 모달 (열기 / 닫기 / 열림 여부) ──────────
function patchNotesOpen() {
  const m = document.getElementById("patch-notes-modal");
  return !!(m && m.classList && m.classList.contains("show"));
}
function openPatchNotes() {
  const m = document.getElementById("patch-notes-modal"); if (!m) return;
  if (titlePanel) closeTitlePanel();
  m.classList.add("show");
  const list = document.getElementById("pn-list"); if (list) list.scrollTop = 0;
}
function closePatchNotes() {
  const m = document.getElementById("patch-notes-modal"); if (!m) return;
  m.classList.remove("show");
}
function setQualityFromMenu(q) {
  if (!QUALITY_CFG[q]) return;
  perf.auto = false; perf.lastDrop = 0;
  applyQuality(q, {});
  syncSettingsUI();
  if (typeof playSound === "function") playSound("ui");
}
function setSoundFromMenu(on) {
  on = !!on;
  if (soundOn !== on) {
    soundOn = on;
    if (ui.soundBtn) ui.soundBtn.textContent = soundOn ? "🔊" : "🔇";
    if (soundOn) playSound("ui");
  }
  syncSettingsUI();
}
function initTitleUI() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); fn(e); }); };
  on("t-career-btn", () => { playSound("ui"); if (!career) openTitlePanel("setup"); else openCareerHub("home"); });   // 6차: 커리어 → 전용 허브
  // 42차: 슬롯 관리 모달 — 타이틀 컴팩트 버튼 · 허브 헤더 [슬롯] 버튼 · 모달 내부 [새 커리어]/[이어하기]/[삭제 2단계 확인]
  on("t-slots-btn", () => { openCareerSlotsModal(""); });
  on("hub-slots-btn", () => { playSound("ui"); openCareerSlotsModal(""); });
  on("sl-close-btn", () => { playSound("ui"); closeCareerSlotsModal(); });
  const slModal = document.getElementById("career-slots-modal");
  if (slModal) slModal.addEventListener("click", (e) => { if (e && e.target === slModal) { playSound("ui"); closeCareerSlotsModal(); } });
  on("sl-new-btn", () => {
    if (careerFirstEmptySlot() == null) { slotsFullNotice = true; renderCareerSlotsModal(); playSound("boo"); return; }
    const r = careerStartNewFlow();
    if (r && r.ok && typeof playSound === "function") playSound("ui");
  });
  const slList = document.getElementById("sl-list");
  if (slList) slList.addEventListener("click", (e) => {
    const b = (e && e.target && e.target.closest) ? e.target.closest("button[data-act]") : null;
    if (!b) return;
    if (e.preventDefault) e.preventDefault();
    const act = b.dataset.act, id = Number(b.dataset.slot);
    if (act === "new") { playSound("ui"); const r = careerNewInSlot(id); if (!r || !r.ok) renderCareerSlotsModal(); return; }
    if (act === "select") {
      playSound("ui");
      if (careerActiveSlot === id && career) { closeCareerSlotsModal(); return; }
      const r = careerSelectSlot(id);
      if (r && r.ok) {
        closeCareerSlotsModal();
        if (typeof hubOpenFlag !== "undefined" && hubOpenFlag) { if (typeof careerHubSetTab === "function") careerHubSetTab("home"); }
        else if (typeof refreshTitleUI === "function") refreshTitleUI();
      } else renderCareerSlotsModal();
      return;
    }
    if (act === "del") { playSound("tick"); slotsDelPending = id; renderCareerSlotsModal(); return; }
    if (act === "del-cancel") { playSound("ui"); slotsDelPending = null; renderCareerSlotsModal(); return; }
    if (act === "del-confirm") {
      slotsDelPending = null; slotsFullNotice = false;
      const r = careerDeleteSlot(id);
      if (r && r.ok) { playSound("boo"); if (typeof hubOpenFlag !== "undefined" && hubOpenFlag && career && typeof careerHubSetTab === "function") careerHubSetTab("home"); }
      renderCareerSlotsModal();
      return;
    }
  });
  on("t-quick-btn", () => { playSound("ui"); openTitlePanel("quick"); });
  on("t-status-btn", () => { playSound("ui"); openTitlePanel("status"); });
  on("t-settings-btn", () => { playSound("ui"); openTitlePanel("settings"); });
  document.querySelectorAll("[data-close-panel]").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); playSound("ui"); closeTitlePanel(); }));
  const tp = document.getElementById("title-panel");
  if (tp) tp.addEventListener("click", (e) => { if (e && e.target === tp) closeTitlePanel(); });
  // 14차: 패치노트 버튼 · 닫기 · 바깥(배경) 클릭 닫기
  on("title-patch-btn", () => { playSound("ui"); openPatchNotes(); });
  on("pn-close-btn", () => { playSound("ui"); closePatchNotes(); });
  const pnModal = document.getElementById("patch-notes-modal");
  if (pnModal) pnModal.addEventListener("click", (e) => { if (e && e.target === pnModal) { playSound("ui"); closePatchNotes(); } });
  document.querySelectorAll("#setup-pos-grid .pos-pick").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); setupPos = b.dataset.pos; syncSetupPosUI(); playSound("tick"); }));
  // 83차: 아키타입 카드 선택(동적 렌더 — 컨테이너 위임)
  const archGrid = document.getElementById("setup-arch-grid");
  if (archGrid) archGrid.addEventListener("click", (e) => {
    const b = (e && e.target && e.target.closest) ? e.target.closest(".arch-card") : null;
    if (!b || !b.dataset || !b.dataset.arch) return;
    if (e.preventDefault) e.preventDefault();
    setupArch = b.dataset.arch; syncSetupArchUI(); playSound("tick");
  });
  // 75차: 투수 보직 선택 칩(SP 선발 / RP 계투 / CP 마무리)
  document.querySelectorAll("#setup-prole-grid .prole-pick").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); setupPRole = b.dataset.prole; syncSetupPRoleUI(); playSound("tick"); }));
  on("setup-club", () => { const selC = document.getElementById("setup-club"); if (selC && selC.value) setupClub = selC.value; });
  const selC0 = document.getElementById("setup-club"); if (selC0) selC0.addEventListener("change", () => { if (selC0.value) setupClub = selC0.value; });
  on("setup-start-btn", () => {
    if (!titleActive) return;
    if (career && careerNewSlotTarget == null) { closeTitlePanel(); openCareerHub("home"); return; }   // 9차: 시즌 중/기존 커리어 덮어쓰기·소속 변경 불가
    // 42차: 빈 슬롯에만 새 커리어 생성 — 찬 슬롯 덮어쓰기 금지 · 5/5 꽉 차면 슬롯 관리 모달 안내
    let target = careerSlotValidId(careerNewSlotTarget);
    if (target != null && careerSlotBodyRaw(target)) target = null;
    if (target == null) target = careerFirstEmptySlot();
    if (target == null) { closeTitlePanel(); openCareerSlotsModal("full"); return; }
    const inp = document.getElementById("setup-name");
    const nm = (inp && inp.value ? inp.value : "").replace(/[<>"&]/g, "").trim().slice(0, 8) || "박선우";
    const selC = document.getElementById("setup-club");
    const sc = selC && selC.value ? selC.value : setupClub;
    careerCreateInSlot(target, nm, setupPos, sc, setupPos === "P" ? setupPRole : null, null);   // 88차(v0.85): archetype null — 포지션 기본 균형 스텟
    playSound("nice");
    closeTitlePanel();
    openCareerHub("home");   // 6차: 새 커리어도 바로 경기가 아니라 커리어 허브로 입장
  });
  document.querySelectorAll("#panel-quick .quick-btn").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); playSound("ui"); startQuickGame(b.dataset.quick); }));
  on("status-play-btn", () => { playSound("ui"); if (!career) openTitlePanel("setup"); else { closeTitlePanel(); openCareerHub("home"); } });   // 6차: 현황 → 허브
  document.querySelectorAll("#set-quality button").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); setQualityFromMenu(b.dataset.q); }));
  document.querySelectorAll("#set-sound button").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); setSoundFromMenu(b.dataset.s === "1"); }));
  // 20차: 정밀 송구 ON/OFF 토글 (설정 모달)
  document.querySelectorAll("#set-precise-throw button").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); if (typeof preciseThrowSet === "function") preciseThrowSet(b.dataset.p === "1"); if (typeof playSound === "function") playSound("tick"); }));
  on("set-reset-btn", () => {
    if (!career) return;
    const cf = document.getElementById("set-reset-confirm"); if (cf) cf.classList.remove("hidden");
    const tx = document.getElementById("set-reset-text");
    if (tx) tx.textContent = "현재 슬롯 " + (careerActiveSlot || "?") + " (" + career.pos + " " + career.name + " · " + careerClubShort(career.club) + ")의 커리어 기록을 지웁니다. 다른 슬롯은 그대로 유지됩니다. 계속할까요?";
    playSound("tick");
  });
  on("set-reset-no", () => { const cf = document.getElementById("set-reset-confirm"); if (cf) cf.classList.add("hidden"); playSound("ui"); });
  on("set-reset-yes", () => {
    // 42차: 전체 삭제가 아니라 현재 활성 슬롯만 초기화·삭제 (남은 슬롯이 있으면 가장 최근 슬롯 자동 활성화)
    if (careerSlotValidId(careerActiveSlot)) careerDeleteSlot(careerActiveSlot);
    else { career = null; S.career = null; S.careerOn = false; }
    refreshTitleUI(); syncSettingsUI(); renderCareerStatus(); hideCareerResult();
    playSound("boo");
  });
  on("home-btn", () => { playSound("ui"); exitToTitle(); });
  on("pause-home-btn", () => { playSound("ui"); exitToTitle(); });
  on("cr-next-btn", () => {
    playSound("ui"); const o = careerResult;
    const wasSeason = !!(o && o.seasonEnd && o.chosen);
    hideCareerResult();
    if (wasSeason) { openCareerHub("home"); return; }   // 6차: 시즌 결산 후 다음 시즌은 허브에서
    if (o && o.postseason && o.postseasonOver) { careerPostseasonSettle(); return; }   // 18차: 가을야구 종료 → 시즌 결산 카드
    if (typeof careerAdvanceAfterResultCard === "function") { careerAdvanceAfterResultCard(); return; }   // 18차: 다음 핵심 경기 시작 or 자동 시뮬 후 허브
    startCareerGame();
  });
  on("cr-status-btn", () => { playSound("ui"); hideCareerResult(); exitToTitle(); openTitlePanel("status"); });
  on("cr-home-btn", () => { playSound("ui"); hideCareerResult(); exitToTitle(); });
  // ── 6차: 커리어 허브 이벤트 ──
  on("hub-play-btn", () => {
    playSound("ui");
    const c = career; if (!c) return;
    if (c.pending) { careerResult = c.pending; showCareerResult(); return; }         // 계약서 사인 대기 → 계약서 카드
    const m = careerMil(c);
    if (m.status === "sangmu" || m.status === "active") { careerMilHubAction("serve"); return; }   // 복무 시즌 진행
    if (typeof careerHubPlayMain === "function") { careerHubPlayMain(); return; }   // 18차: 핵심 경기 / 자동 시뮬 / 가을야구 분기
    startCareerGame();
  });
  // 18차: 선수단 모달 · 자동 시뮬 요약 모달 (30차: 선수단 화면 진입 제거 — 데이터는 내부 100% 보존)
  on("rm-close-btn", () => { closeRosterModal(); });
  on("sm-close-btn", () => { closeSimSummaryModal(); });
  on("sm-ok-btn", () => { playSound("ui"); closeSimSummaryModal(); });
  // 30차: 커뮤니티 게시글 모달 ↔ 카톡/메시지 모달
  on("cm-close-btn", () => { playSound("ui"); commModalClose(); });
  on("cm-like-btn", () => { if (typeof commModalLike === "function") commModalLike(); });
  const cmModal = document.getElementById("comm-modal");
  if (cmModal) cmModal.addEventListener("click", (e) => { if (e && e.target === cmModal) commModalClose(); });
  on("hub-msg-btn", () => { if (typeof msgModalOpen === "function") msgModalOpen(); });
  on("msg-close-btn", () => { playSound("ui"); msgModalClose(); });
  const msgModal = document.getElementById("msg-modal");
  if (msgModal) msgModal.addEventListener("click", (e) => { if (e && e.target === msgModal) msgModalClose(); });
  const smModal = document.getElementById("sim-modal");
  if (smModal) smModal.addEventListener("click", (e) => { if (e && e.target === smModal) closeSimSummaryModal(); });
  // 20차: 라이브 시뮬 티커 — ⚡ 즉시 끝내기 / 확인
  on("ls-skip-btn", () => { playSound("ui"); if (typeof liveSimSkip === "function") liveSimSkip(); });
  on("ls-ok-btn", () => { playSound("ui"); if (typeof liveSimClose === "function") liveSimClose(); });
  on("hub-title-btn", () => { playSound("ui"); closeCareerHub(); refreshTitleUI(); });
  document.querySelectorAll("#hub-tabs .hub-tab").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); playSound("ui"); careerHubSetTab(b.dataset.tab); }));
  // 19차: 구장 선택 드롭다운 (바로 한 판 · 설정 모달)
  fillStadiumSelects();
  ["quick-stadium", "set-stadium"].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", onStadiumSelectChange);
  });
}
