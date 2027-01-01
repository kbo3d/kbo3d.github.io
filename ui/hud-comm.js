/**
 * ui/hud-comm.js — 인게임 UI: 배너/판정 콜아웃, KBO 문자 중계(comm), 추측 패드·구종 버튼, 점수판 HUD 갱신
 *   · 주요 진입점: showBanner/hideBanner/showCallout · commSay/renderCommLog/setCommOpen · updateGuessPad ·
 *     buildPitchGrid/updatePitchGrid · updateHUD/liveBases/updateLiveHUD · markHUD
 * · 의존성: engine/app-shell.js (ui, $).
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// HUD helpers (banner / callout / hud)
// ─────────────────────────────────────────────────────────────
function hideRttsToast() {
  // 66차: 말풍선 단일 슬롯 — 배너·콜아웃·토스트가 동시에 겹쳐 뜨지 않는다
  try {
    if (ui.rttsToast) ui.rttsToast.classList.remove("show");
    if (typeof rttsToastUntil !== "undefined") rttsToastUntil = 0;
  } catch (e) {}
}
function showBanner(title, sub, ms) {
  if (!ui.banner) return;
  ui.banner.classList.remove("compact");
  ui.bannerTitle.textContent = title || "";
  ui.bannerSub.textContent = sub || "";
  ui.bannerSub.style.display = sub ? "inline-block" : "none";
  ui.banner.classList.add("show");
  if (ui.callout) ui.callout.classList.remove("show");
  hideRttsToast();
  if (bannerTimerHandle) clearTimeout(bannerTimerHandle);
  // 15차: 인게임 판정 배너는 0.7~1.0초로 경쾌하게 — 경기 시작 안내(하이라이트·MLB 데뷔)만 길게 유지
  const _long = /하이라이트 경기|MLB 데뷔/.test(title || "");
  const _ms = _long ? (ms || 1800) : clamp(Number(ms) || 800, 600, 900);
  bannerTimerHandle = setTimeout(() => { try { ui.banner.classList.remove("show"); } catch (e) {} }, _ms);
}
function hideBanner() {
  if (!ui.banner) return;
  if (bannerTimerHandle) clearTimeout(bannerTimerHandle);
  ui.banner.classList.remove("show");
}
function showCallout(title, sub, color, ms) {
  if (!ui.callout) return;
  ui.calloutTitle.textContent = title || "";
  ui.calloutTitle.style.color = color || "#ffd166";
  ui.calloutSub.textContent = sub || "";
  ui.calloutSub.style.display = sub ? "block" : "none";
  hideBanner();
  hideRttsToast();
  ui.callout.classList.remove("show");
  // restart CSS transition
  void ui.callout.offsetWidth;
  ui.callout.classList.add("show");
  if (calloutTimerHandle) clearTimeout(calloutTimerHandle);
  // 15차: 판정 콜아웃(아웃·헛스윙·GREAT·PERFECT 등)은 0.65~0.95초만 보이고 부드럽게 사라진다
  // 66차: 투구 조작 중에는 더 짧게(0.52~0.72초) — 날아가는 공을 가리지 않게
  const _pc = (typeof isPitchCtrl === "function") && isPitchCtrl();
  calloutTimerHandle = setTimeout(() => { try { ui.callout.classList.remove("show"); } catch (e) {} }, _pc ? clamp(Number(ms) || 700, 500, 720) : clamp(Number(ms) || 750, 600, 950));
}
function gradeColor(g) {
  return g === "PERFECT" ? "#ffd166" : g === "GREAT" ? "#4ade80" : g === "GOOD" ? "#38bdf8" : (g === "MISS" || g === "헛스윙!") ? "#ff6b6b" : "#fb923c";
}

// ─────────────────────────────────────────────────────────────
// KBO 캐스터 문자 중계: 콤팩트 1줄 티커 + 접었다 펴는 문자 중계 로그 패널
//   · commSay(text, tone[, meta])가 티커를 갱신하고 S.comm에 최근 기록을 쌓는다.
//   · 티커는 하단 도크 맨 위(컨트롤과 겹치지 않는 자리)에 붙고, 로그 패널은 기본 닫힘.
// ─────────────────────────────────────────────────────────────
const COMM_TONE_COLORS = { info: "#93c5fd", ball: "#4ade80", strike: "#ffd166", out: "#ff6b6b", hit: "#7dd3fc", hr: "#ffd166", relay: "#38bdf8", score: "#ffd166", foul: "#c4b5fd" };
const COMM_KEEP = 40, COMM_SHOW = 30;
let commOpen = false, commPausedByLog = false, commSerial = 0, commPickN = 7;
function commPick(arr) {
  commPickN = (commPickN * 1103515245 + 12345) >>> 0;
  return arr[commPickN % arr.length];
}
function commEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function commBatter() { const b = currentBatter(); return b ? "#" + b.num + " " + b.name : ""; }
function commPitcher() { const p = pitcherOf(fieldingTeam()); return p ? p.name : "투수"; }
function commPitchName() { return (S.pitchInfo && S.pitchInfo.def) ? S.pitchInfo.def.name : "공"; }
function commCountPhrase() { return "볼카운트 " + S.balls + "-" + S.strikes; }
function commJosa(word, withB, withoutB) {
  const w = String(word || "");
  const c = w.charCodeAt(w.length - 1);
  const hasB = (c >= 0xAC00 && c <= 0xD7A3) ? ((c - 0xAC00) % 28 !== 0) : true;
  return w + (hasB ? withB : withoutB);
}
function commPos(idx) { return idx === -2 ? "포수" : (FIELDER_POS_NAMES[idx] || "야수"); }
function commFielder(idx) {
  if (idx === 7) return "투수 " + commPitcher();
  if (idx === -2) return "포수 " + TEAMS[fieldingTeam()].lineup[8].name;
  const nm = commPos(idx);
  const ent = lineupEntry(TEAMS[fieldingTeam()], nm);
  return ent ? nm + " " + ent.name : nm;
}
function commLayoutTicker() {
  const el = ui.commText, vp = el ? el.parentElement : null;
  if (!el || !vp) return;
  el.classList.remove("scrolling");
  el.style.removeProperty("--tk-dur"); el.style.removeProperty("--tk-dist");
  if (el.textContent.length < 22) return;
  const vw = vp.clientWidth; if (!vw) return;
  const overflow = Math.ceil(el.scrollWidth - vw + 2);
  if (overflow > 4) {
    const dur = clamp(1.6 + overflow / 24, 2.2, 9);
    el.style.setProperty("--tk-dist", overflow + "px");
    el.style.setProperty("--tk-dur", dur.toFixed(2) + "s");
    el.classList.add("scrolling");
  }
}
function commPlace(entry) {
  if (!ui.commTicker || !ui.commText) return;
  ui.commTicker.style.setProperty("--tk-tone", COMM_TONE_COLORS[entry.tone] || COMM_TONE_COLORS.info);
  ui.commText.textContent = entry.text;
  ui.commTicker.classList.remove("pulse");
  void ui.commTicker.offsetWidth;
  ui.commTicker.classList.add("pulse");
  commLayoutTicker();
}
function commSay(text, tone, meta) {
  if (!text) return null;
  tone = tone || "info";
  const bt = currentBatter();
  const entry = {
    id: ++commSerial,
    inn: (meta && meta.inn != null) ? meta.inn : S.inning,
    half: (meta && meta.half) ? meta.half : S.half,
    balls: (meta && meta.balls != null) ? meta.balls : S.balls,
    strikes: (meta && meta.strikes != null) ? meta.strikes : S.strikes,
    outs: (meta && meta.outs != null) ? meta.outs : S.outs,
    batter: (meta && meta.batter != null) ? meta.batter : (bt ? "#" + bt.num + " " + bt.name : ""),
    text: String(text), tone: tone, t: S.t
  };
  if (!S.comm) S.comm = [];
  S.comm.push(entry);
  if (S.comm.length > COMM_KEEP) S.comm.shift();
  commPlace(entry);
  return entry;
}
function renderCommLog() {
  if (!ui.commList) return;
  const items = (S.comm || []).slice(-COMM_SHOW).reverse();
  if (!items.length) {
    ui.commList.innerHTML = '<div class="comm-empty">아직 중계 기록이 없어요. 플레이가 시작되면 여기에 쌓입니다.</div>';
  } else {
    ui.commList.innerHTML = items.map((e) => {
      const cnt = (e.balls != null) ? (e.balls + "-" + e.strikes) : "";
      const halfTxt = e.half === "bottom" ? "말" : "초";
      return '<div class="comm-item tone-' + e.tone + '">' +
        '<div class="comm-meta"><span class="cm-inn">' + e.inn + "회" + halfTxt + "</span>" +
        '<span class="cm-cnt">' + cnt + '</span><span class="cm-out">' + e.outs + "사</span>" +
        '<span class="cm-bat">' + commEsc(e.batter) + "</span></div>" +
        '<div class="comm-msg">' + commEsc(e.text) + "</div></div>";
    }).join("");
  }
  if (ui.commHeadMeta) ui.commHeadMeta.textContent = TEAMS.home.name + " " + S.runs.home + " : " + S.runs.away + " " + TEAMS.away.name + " · " + S.inning + "회" + (S.half === "bottom" ? "말" : "초") + " · 최근 " + items.length + "건";
  ui.commList.scrollTop = 0;
}
function setCommOpen(open) {
  open = !!open;
  if (commOpen === open) return;
  commOpen = open;
  if (ui.commPanel) ui.commPanel.classList.toggle("hidden", !open);
  if (ui.commToggle) {
    ui.commToggle.classList.toggle("open", open);
    ui.commToggle.setAttribute("aria-expanded", open ? "true" : "false");
    ui.commToggle.textContent = open ? "닫기" : "중계";
    ui.commToggle.setAttribute("aria-label", open ? "문자 중계 접기" : "문자 중계 펼치기");
  }
  if (open) {
    renderCommLog();
    // 로그를 읽는 동안은 게임을 조용히 멈춘다(일시정지 오버레이 없이) — 패널을 닫으면 이어서 진행
    if (!S.paused && S.phase !== "over") { commPausedByLog = true; S.paused = true; perf.paused = true; }
  } else if (commPausedByLog) {
    commPausedByLog = false;
    if (S.paused) {
      S.paused = false; perf.paused = false; perf.frames = 0; perf.winDur = 0; perf.frameAcc = 0;
      perf.warmUntil = (typeof performance !== "undefined" ? performance.now() : 0) + 1200;
    }
  }
}
function commReset() {
  S.comm = [];
  commSerial = 0; commPickN = 7;
  if (commOpen) setCommOpen(false);
  commPausedByLog = false;
  if (ui.commText) { ui.commText.textContent = "KBO 캐스터 중계 — 플레이가 시작되면 실시간으로 전해드립니다!"; ui.commText.classList.remove("scrolling"); }
  if (ui.commTicker) ui.commTicker.style.setProperty("--tk-tone", "#38bdf8");
}
function placeCommWrap() {
  if (!ui.commWrap) return;
  const target = S.mode === "pitch" ? ui.dockPitch : ui.dockBat;
  if (target && ui.commWrap.parentNode !== target) {
    target.insertBefore(ui.commWrap, target.firstChild);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(function () { commLayoutTicker(); });
  }
}

// ─────────────────────────────────────────────────────────────
// Build dock controls (guess pad + pitch buttons)
// ─────────────────────────────────────────────────────────────
const guessCells = [];
const GUESS_DIRS = [
  { id: 0, label: "▲ 상", name: "상단" },
  { id: 3, label: "▼ 하", name: "하단" },
  { id: 1, label: "◀ 좌", name: "좌측" },
  { id: 2, label: "▶ 우", name: "우측" }
];
function guessName(idx) {
  const found = GUESS_DIRS.find((d) => d.id === idx);
  return found ? found.name : "";
}
function isGuessHit(px, py) {
  if (S.guess < 0) return false;
  const midX = (ZONE.xL + ZONE.xR) * 0.5, midY = (ZONE.yB + ZONE.yT) * 0.5;
  if (S.guess === 0) return py >= midY;
  if (S.guess === 1) return px <= midX;
  if (S.guess === 2) return px > midX;
  if (S.guess === 3) return py < midY;
  return false;
}
function updateGuessPad() {
  for (let i = 0; i < guessCells.length; i++) {
    guessCells[i].classList.toggle("active", Number(guessCells[i].dataset.cell) === S.guess);
  }
  if (ui.guessLabel) ui.guessLabel.textContent = S.guess >= 0 ? (" · " + guessName(S.guess)) : "";
}
const pitchBtns = {};
function buildPitchGrid() {
  if (!ui.pitchGrid) return;
  PITCH_ORDER.forEach((key) => {
    const def = PITCH_BOOK[key];
    const b = document.createElement("button");
    b.className = "pitch-btn";
    b.dataset.pitch = key;
    // 22차: 구종명 + 무브먼트 아이콘 + 예상 구속 + 포수 사인 추천 배지
    b.innerHTML = `<span class="pb-name">${def.name}<i class="pb-mv" style="color:${(typeof PITCH_FX_COL !== "undefined" && PITCH_FX_COL[key]) || def.col}">${PITCH_MOVE_ICON[key] || ""}</i></span><small>${def.kmh}</small><em class="pb-rec">사인</em>`;
    b.title = `${def.name} · ${PITCH_MOVE_ICON[key] || ""} ${def.kmh}km/h대`;
    b.addEventListener("pointerdown", (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      if (e && e.preventDefault) e.preventDefault();
      if (!isPitchCtrl() || S.phase !== "aim") return;
      const arsenal = (pitcherOf("home").arsenal && pitcherOf("home").arsenal.length) ? pitcherOf("home").arsenal : ["four"];
      if (arsenal.indexOf(key) < 0) return;   // 29차: 보유 구종(커리어 투수는 해금한 구종)만 선택 가능
      S.selectedPitch = key;
      playSound("tick");
      updatePitchGrid();
      updateHUD();
    });
    pitchBtns[key] = b;
    ui.pitchGrid.appendChild(b);
  });
}
function updatePitchGrid() {
  const p = pitcherOf("home");
  const ar = (p && p.arsenal && p.arsenal.length) ? p.arsenal : ["four"];   // 29차: arsenal 없음 안전 기본값
  if (isPitchCtrl() && ar.indexOf(S.selectedPitch) < 0) S.selectedPitch = ar[0];   // 보유 구종으로 자동 보정
  const stam01 = clamp(S.staminaByTeam.home / 100, 0.3, 1);
  for (let i = 0; i < PITCH_ORDER.length; i++) {
    const key = PITCH_ORDER[i];
    const b = pitchBtns[key]; if (!b) continue;
    const has = ar.indexOf(key) >= 0;
    b.style.display = has ? "" : "none";
    b.classList.toggle("active", S.selectedPitch === key);
    // 22차: 포수 사인 추천 구종 배지 (유저는 무시하고 다른 구종을 던져도 100% 자유)
    b.classList.toggle("rec", !!(S.catcherSign && S.catcherSign.pitch === key && isPitchCtrl()));
    const def = PITCH_BOOK[key];
    const shown = Math.round((def.kmh + (p.velo || 0)) * (0.955 + 0.045 * stam01));
    const small = b.querySelector ? b.querySelector("small") : null;
    if (small) small.textContent = shown + "";
    b.disabled = !(isPitchCtrl() && S.phase === "aim");
  }
}
// 22차: 투구 직후 결과 배지 — 구속 + 구종 + 코너/볼배합 판정(PAINT!·유인구 성공!·포수 미트 정확!)
// 66차: 큰 중앙 팝업 → 도크 바로 위 오른쪽 구석의 슬림 1줄 칩 · 다음 투구 비행이 시작되면 즉시 사라진다
// 71차: 구속 가독성 상향 — 표시 시간 최대 2.4초(기존 1.1초), 타격/파울/인플레이 중에도 직전 투구 구속 유지(다음 투구 비행 시작 시 숨김)
let pitchResultTimer = null;
function showPitchResult(html, tone, ms) {
  ms = clamp(Number(ms) || 2400, 500, 2400);
  S.pitchResult = { html: html, tone: tone || "info", t: S.t, until: S.t + ms / 1000 };
  const el = ui.pitchResult; if (!el) return;
  el.innerHTML = html;
  el.className = "pitch-result show tone-" + (tone || "info");
  try {
    // 71차: 위치는 도크 바로 위 오른쪽 구석 그대로 — 투수 도크가 숨는 단계(RTTS 투수 dead/play)에서는 updateHUD 가 실측한 --metrics-bottom(보이는 도크 위)으로 폴백해 화면 밖으로 나가지 않게
    const vh = (typeof window !== "undefined" && window.innerHeight) ? window.innerHeight : H;
    let dTop = 0;
    if (ui.dockPitch && ui.dockPitch.getBoundingClientRect && !(ui.dockPitch.classList && ui.dockPitch.classList.contains("hidden"))) {
      const r = ui.dockPitch.getBoundingClientRect();
      if (r.height > 0 && r.top > 0) dTop = r.top;
    }
    let bottom = 178;
    if (dTop > 0) bottom = Math.max(8, Math.round(vh - dTop) + 6);
    else {
      const mv = (typeof getComputedStyle === "function" && document.documentElement) ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--metrics-bottom")) : NaN;
      if (isFinite(mv) && mv > 0) bottom = Math.round(mv);
    }
    el.style.right = "8px"; el.style.left = "auto";
    el.style.bottom = bottom + "px";
  } catch (e) {}
  if (pitchResultTimer) clearTimeout(pitchResultTimer);
  pitchResultTimer = setTimeout(() => { try { el.classList.remove("show"); } catch (e) {} }, ms);
}
function hidePitchResult() {
  if (pitchResultTimer) { clearTimeout(pitchResultTimer); pitchResultTimer = null; }
  if (ui.pitchResult) ui.pitchResult.classList.remove("show");
  S.pitchResult = null;
}

let hudDirty = true;
function markHUD() { hudDirty = true; }
let lastHUDPhase = "";

function liveBases() {
  if (S.phase === "play" && S.runners && S.runners.length) {
    const out = [false, false, false];
    for (let i = 0; i < S.runners.length; i++) {
      const r = S.runners[i];
      if (r.state === "out" || r.state === "score") continue;
      if (r.cur >= 1 && r.cur <= 3) out[r.cur - 1] = true;
    }
    return out;
  }
  return S.bases;
}

function updateHUD() {
  hudDirty = false;
  if (!ui.scoreHome) return;
  ui.scoreHome.textContent = String(S.runs.home);
  ui.scoreAway.textContent = String(S.runs.away);
  const halfTxt = S.half === "bottom" ? "말 ▼" : "초 ▲";
  ui.inningMain.textContent = `${S.inning}회 ${halfTxt}`;
  ui.inningSub.textContent = (S.mode === "bat" || (S.careerOn && S.career && S.hl && S.hl.on && S.half === "bottom")) ? "공격" : "수비";
  for (let i = 0; i < 3; i++) ui.bd[i].classList.toggle("on", i < S.balls);
  for (let i = 0; i < 2; i++) ui.sd[i].classList.toggle("on", i < S.strikes);
  for (let i = 0; i < 2; i++) ui.od[i].classList.toggle("on", i < S.outs);
  const lb = liveBases();
  const batKey = battingTeam();
  for (let i = 0; i < 3; i++) {
    ui.base[i].classList.toggle("on", !!lb[i]);
    if (lb[i]) { ui.base[i].classList.toggle("home", batKey === "home"); ui.base[i].classList.toggle("away", batKey === "away"); }
  }
  // matchup card
  const fieldKey = fieldingTeam();
  const pit = pitcherOf(fieldKey);
  const bat = currentBatter();
  const stam01 = Math.round(clamp(S.staminaByTeam[fieldKey] / 100, 0, 1) * 100);
  const stamCol = stam01 > 55 ? "#4ade80" : (stam01 > 25 ? "#fbbf24" : "#f87171");
  ui.matchup.innerHTML =
    `<span class="mu-full">투수 <strong>#${pit.num} ${pit.name}</strong> <span style="opacity:.6">ERA ${pit.era}</span>` +
    `<span class="stam"><i style="width:${stam01}%;background:${stamCol}"></i></span>` +
    // 47차: 체력 % 글자 크기를 인라인 대신 클래스(.stam-pct)로 — 좁은 세로 화면에서 한 줄에 담기게 미디어쿼리로 줄인다
    `<span class="stam-pct" style="color:${stamCol}">${stam01}%</span>` +
    `<span class="sep">|</span>타자 <strong>#${bat.num} ${bat.name}</strong> <span style="opacity:.6">${bat.avg}</span></span>` +
    `<span class="mu-short">투수 <strong>${pit.name}</strong><span class="sep">|</span>타자 <strong>${bat.name}</strong></span>`;
  // docks
  placeCommWrap();
  ui.dockBat.classList.toggle("hidden", S.mode !== "bat");
  ui.dockPitch.classList.toggle("hidden", !pitchDockVisible());
  // action button state
  if (S.mode === "bat") {
    ui.actionBtn.textContent = "⚾ 스윙!";
    ui.actionBtn.classList.toggle("dim", !(S.phase === "pitch" && !S.userSwung));
  } else {
    let label = "대기…", dim = true;
    if (S.phase === "aim") { label = "⚾ 투구!"; dim = false; }
    else if (S.phase === "gauge") { label = "지금!!"; dim = false; }
    else if (S.phase === "windup" || S.phase === "pitch") { label = "투구 중…"; }
    else if (S.phase === "play") { label = "수비 중…"; }
    ui.pitchActionBtn.textContent = label;
    ui.pitchActionBtn.classList.toggle("dim", dim);
  }
  // gauge visibility
  ui.gaugeWrap.classList.toggle("show", isPitchCtrl() && S.phase === "gauge");
  ui.gaugeWrap.classList.toggle("tired", isPitchCtrl() && S.staminaByTeam.home <= 35);
  // 22차: 게이지(릴리스 미터) 구간에는 구종 버튼을 잠근다(짧은 가로 화면은 버튼을 숨겨 미터·존 공간 확보)
  if (ui.dockPitch) ui.dockPitch.classList.toggle("gauge-on", isPitchCtrl() && S.phase === "gauge");
  // hint text
  if (S.mode === "bat") {
    // consistent with pitch mode: show the opponent pitcher's pitch number and a low-stamina cue
    const batN = (S.phase === "pitch") ? Math.max(1, S.pitchCount.away) : S.pitchCount.away + 1;
    const oppTired = S.staminaByTeam.away <= 35;
    // 체력 저하 때는 힌트 문장을 짧게 줄여 앰버 태그까지 360px 한 줄에 들어가게 한다
    const batHintBase = (S.phase === "pitch" && !S.userSwung)
      ? (oppTired ? "지금! 초록 링이 겹칠 때 탭!" : "지금! 공 주위 초록 링이 겹칠 때 탭!")
      : (oppTired ? "공이 존에 들어올 때 스윙!" : "투수 릴리스에 맞춰, 공이 존에 들어올 때 스윙!");
    ui.batHint.innerHTML = `${batN}구째 · ` + batHintBase + (oppTired ? ` · <b style="color:#fbbf24">상대 투수 체력 저하! 구속·변화구↓</b>` : "");
  } else {
    const tiredP = S.staminaByTeam.home <= 35;
    const aimN = S.pitchCount.home + 1;
    // 66차: 투구 힌트는 슬림 1줄 — 조준/게이지 중에만, 나머지 단계(윈드업·비행·결과·플레이)에서는 숨긴다
    ui.pitchHint.textContent = S.phase === "gauge" ? (tiredP ? "체력 저하! 빠른 미터 · PERFECT 구간에서 탭!" : "PERFECT 구간에서 탭!")
      : S.phase === "aim" ? `${aimN}구째 · 드래그로 코스 조준 → [투구]`
      : "";
    if (ui.pitchHint.classList) ui.pitchHint.classList.toggle("hidden", !(S.phase === "aim" || S.phase === "gauge"));
  }
  // pitch mode · aim: top-right badge shows the AI batter's scouting tendency for this at-bat
  if (isPitchCtrl() && S.phase === "aim" && ui.pitchBadge) {
    const app = S.aiApproach || (S.aiApproach = approachForBatter(bat));
    ui.pitchBadge.innerHTML = `타자 성향 · <b style="color:${app.col}">${app.name}</b>`;
    ui.pitchBadge.style.color = "";
  }
  updatePitchGrid();
  updateGuessPad();
  updateScoreboard3D();
  updateRttsHUD();
  hlBadgeUpdate();
  // 15차: 판정 콜아웃·배너·토스트는 화면 중앙이 아니라 '상단 HUD 바로 아래' 슬림 밴드에 띄운다.
  //   (아웃·헛스윙·GREAT·PERFECT·스트라이크·볼·파울 등이 스트라이크존·타자·공·수비수를 가리지 않게)
  //   실측한 상단 HUD(점수·B/S/O·커리어 바·하이라이트 배지·수비 바·가로 슬림 바)의 bottom을 기준으로 위치를 잡는다.
  // 66차: 투구 조작 중(pitch-ctrl)·타구 비행/추적 중(in-play) 표시용 body 클래스 + 도크 위 좌표(metrics-bottom)
  try {
    if (document.body && document.body.classList) {
      document.body.classList.toggle("pitch-ctrl", !!(typeof isPitchCtrl === "function" && isPitchCtrl()));
      document.body.classList.toggle("in-play", S.phase === "play");
    }
  } catch (e) {}
  // 71차: 투구 구속 칩은 결과 직후 최대 2.4초 유지 — 다음 투구 조준·게이지·윈드업·타구 플레이 중에도 오른쪽 구석에 남고,
  //   새 투구 비행(phase 'pitch')이 시작될 때만 즉시 숨긴다(66차: 다음 조준·비행 즉시 숨김 → 완화)
  if (S.phase === "pitch" && typeof hidePitchResult === "function") hidePitchResult();
  let _hudB = 0;
  try {
    const _hudEls = document.querySelectorAll(".top-ui, .top-extra");
    for (let _hi = 0; _hi < _hudEls.length; _hi++) {
      const _r = _hudEls[_hi].getBoundingClientRect && _hudEls[_hi].getBoundingClientRect();
      if (_r && _r.bottom > _hudB) _hudB = _r.bottom;
    }
  } catch (e) {}
  if (!(_hudB > 0)) _hudB = 104;
  const _bandTop = Math.round(_hudB + 6);
  document.documentElement.style.setProperty("--callout-top", _bandTop + "px");
  document.documentElement.style.setProperty("--callout-left", "50%");
  document.documentElement.style.setProperty("--banner-top", _bandTop + "px");
  document.documentElement.style.setProperty("--banner-left", "50%");
  document.documentElement.style.setProperty("--rtts-toast-top", Math.round(_hudB + 46) + "px");
  document.documentElement.style.setProperty("--metrics-top", Math.round(_hudB + 46) + "px");
  // 66차: 타구 스탯 칩(km/h·발사각·비거리)은 하늘·타구 경로를 가리지 않게 도크 바로 위 왼쪽 구석으로 내린다
  try {
    let _dockTop = (typeof window !== "undefined" && window.innerHeight) ? window.innerHeight : H;
    const _docks = [ui.dockBat, ui.dockPitch, ui.rttsPad];
    for (let _di = 0; _di < _docks.length; _di++) {
      const _de = _docks[_di]; if (!_de || !_de.getBoundingClientRect) continue;
      if (_de.classList && _de.classList.contains("hidden")) continue;
      const _dr = _de.getBoundingClientRect();
      if (_dr.height > 0 && _dr.top > 0 && _dr.top < _dockTop) _dockTop = _dr.top;
    }
    document.documentElement.style.setProperty("--metrics-bottom", Math.max(8, Math.round((typeof window !== "undefined" && window.innerHeight ? window.innerHeight : H) - _dockTop) + 6) + "px");
  } catch (e) {}
  lastHUDPhase = S.phase;
}
function updateLiveHUD() {
  if (isPitchCtrl() && S.phase === "gauge" && ui.gaugeMarker) {
    const pos = clamp(S.gaugeT / S.gaugeDur, 0, 1.08);
    ui.gaugeMarker.style.left = (pos * 100).toFixed(1) + "%";
  }
  if (hudDirty || lastHUDPhase !== S.phase) updateHUD();
}
