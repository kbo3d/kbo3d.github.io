/**
 * engine/rtts-chance-highlight.js — RTTS 2차(내 포지션 찬스 전용 흐름·시뮬레이션 스킵·도루 저지·다이빙 기상)
 *   + 커리어 하이라이트 경기(hl*: 한 경기에서 내 타석 3~4회 + 수비 찬스 2~4회만 직접 플레이)
 *   · 주요 진입점: rttsSimStep/rttsTryChance/rttsRollChance/rttsChanceBall · rttsSteal* ·
 *     rttsBeginGetup/rttsDiveRecoverTick/rttsGetupDp · hlNewState/hlSimStep/hlFinishHalf/hlEnterBatting/hlAtBatPlan
 * · 의존성: engine/rtts-defense.js, engine/gameplay-sim.js, engine/fielding-play.js, engine/game-loop.js.
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// RTTS 2차: 내 포지션 찬스 전용 흐름(시뮬레이션 스킵) + 포수 도루 저지 + 손맛 폴리시
//   · 사용자 지시: "수비를 선택하면 그 수비가 해야 하는 공만 오게" — 내 포지션 찬스일 때만 플레이 화면으로 진입,
//     할 일 없는 타석은 짧은 '시뮬레이션 중…' 표시와 함께 결과(아웃·주자·점수·이닝)를 현실적으로 반영하며 즉시 넘어간다.
//   · 기존 타자/투수 모드 경로는 S.mode === "rtts" 가드 안에서만 동작한다 (0줄 영향).
// ═════════════════════════════════════════════════════════════
const RTTS_CHANCE_P = 0.62;    // 타석마다 '내 포지션 찬스'가 열릴 확률 (아니면 시뮬레이션으로 빠르게 넘어간다)
const RTTS_SIM_DELAY = 0.46;   // 시뮬레이션 한 타석을 보여 주는 시간(초)
const RTTS_BASE_ANGLE = { "1B": 37.3, "2B": 13.7, "SS": -13.7, "3B": -37.3, "LF": -26.6, "CF": 0, "RF": 26.6 };

function rttsSimChip(show, text) {
  if (!ui.rttsSim) return;
  if (text != null) ui.rttsSim.textContent = text;
  if (ui.rttsSim.classList) ui.rttsSim.classList.toggle("show", !!show);
}
function rttsSimSituation() {
  const bs = S.bases || [false, false, false];
  const man = (bs[2] ? "3" : "") + (bs[1] ? "2" : "") + (bs[0] ? "1" : "");
  return `${S.inning}회${S.half === "bottom" ? "말" : "초"} ${S.outs}사` + (man ? ` · ${man}루` : "") + ` · ${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name}`;
}

// ── 시뮬레이션 1타석: 내 포지션과 무관한 타석의 결과를 현실적으로 반영(아웃·주자·득점·안타) ──
function rttsSimOnePA() {
  const bt = battingTeam(), ft = fieldingTeam();
  const bat = currentBatter();
  const bn = `#${bat.num} ${bat.name}`;
  const on = [!!S.bases[0], !!S.bases[1], !!S.bases[2]];
  const outsBefore = S.outs;
  let r = Math.random();
  // 5차: 커리어에서는 내 타석(시뮬레이션)에 컨택·파워·선구안 스텟을 반영
  if (S.careerOn && S.career && S.mode === "rtts" && careerIsUserBatter(bat)) r = careerBatSimRoll(r);
  if (S.careerOn && S.career && S.career.league === "kbo" && typeof careerStarBatRoll === "function") r = careerStarBatRoll(bat, r);   // 6차: KBO 스타 타자 소폭 보정
  // 포수 모드: 주자가 없으면 출루 확률을 살짝 올려 도루·번트 찬스가 빨리 찾아오게 한다(내러티브 보정)
  if (S.half === "top" && S.rttsPos === "C" && !on[0] && !on[1] && !on[2] && S.outs < 2) r *= 0.72;   // 7차: 수비(초) 때만 — 말(내 팀 공격) 시뮬에는 미적용
  const nb = [on[0], on[1], on[2]];
  let runs = 0, text = "", tone = "info", hit = false;
  if (r < 0.085) {
    if (nb[0]) { if (nb[1]) { if (nb[2]) runs++; nb[2] = true; } nb[1] = true; }
    nb[0] = true; text = "볼넷"; tone = "ball";
  } else if (r < 0.285) {
    if (nb[2]) runs++; if (nb[1]) nb[2] = true; if (nb[0]) nb[1] = true; nb[0] = true; hit = true;
    text = ["좌전", "중전", "우전"][Math.floor(Math.random() * 3)] + " 안타";
  } else if (r < 0.345) {
    if (nb[2]) runs++; if (nb[1]) runs++; nb[2] = nb[0]; nb[1] = true; nb[0] = false; hit = true; text = "2루타";
  } else if (r < 0.355) {
    runs += (nb[0] ? 1 : 0) + (nb[1] ? 1 : 0) + (nb[2] ? 1 : 0); nb[0] = nb[1] = false; nb[2] = true; hit = true; text = "3루타";
  } else if (r < 0.395) {
    runs += (nb[0] ? 1 : 0) + (nb[1] ? 1 : 0) + (nb[2] ? 1 : 0) + 1; nb[0] = nb[1] = nb[2] = false; hit = true; text = "홈런"; tone = "hr";
  } else if (r < 0.635) {
    if (nb[0] && outsBefore < 2 && Math.random() < 0.16) { nb[0] = false; S.outs += 2; text = "병살타"; tone = "out"; }
    else { S.outs += 1; text = "땅볼 아웃"; tone = "out"; }
  } else if (r < 0.805) {
    S.outs += 1; tone = "out";
    if (nb[2] && outsBefore < 2 && Math.random() < 0.22) { nb[2] = false; runs++; text = "희생플라이"; tone = "score"; }
    else text = "뜬공 아웃";
  } else { S.outs += 1; text = "삼진 아웃"; tone = "out"; }
  S.bases = nb;
  if (hit) S.hits[bt]++;
  if (runs > 0) { S.runs[bt] += runs; S.runsThisInning[bt] += runs; }
  // 하이라이트 스킵 시뮬: 결과에 맞는 현실 투구수(볼넷 5~6구 · 삼진 4~5구 · 범타·안타 2~5구)를 합산하고,
  // 그 투구수만큼 실제 투구와 같은 "1구 = HL_STAM_PER_PITCH%" 공식으로 상대 투수(수비 하이라이트면 우리 팀 투수)의 투구수·체력을 함께 소모
  const _hlSim = hlOn() || hlPitchOn();
  const _simP = _hlSim
    ? (text === "볼넷" ? 5 + Math.floor(Math.random() * 2)
      : (text === "삼진 아웃" ? 4 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 4)))
    : (3 + Math.floor(Math.random() * 3));
  S.pitchCount[ft] += _simP;
  S.staminaByTeam[ft] = Math.max(ARM_STAM_FLOOR, (S.staminaByTeam[ft] || 100) - (_hlSim ? _simP * HL_STAM_PER_PITCH : REG_STAM.simPa));   // 9이닝 정규 경기: 시뮬 1타석(약 4구) = 5% · 하이라이트: 시뮬 투구수 × 0.93%
  // 54차: 스킵 시뮬 타석 뒤에도 체력이 바닥이면 불펜 교체(같은 타석 연속 시뮬 안에서도 적용 · 중계만 남기고 콜아웃은 생략)
  if (typeof maybeSubPitcher === "function") maybeSubPitcher(ft, { sim: true });
  commSay(runs > 0 ? `(시뮬레이션) ${bn} ${text}! ${runs}점 홈인 · ${TEAMS.home.kor} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.kor}` : `(시뮬레이션) ${bn} ${text}`, tone);
  return { text: text, runs: runs, hit: hit, bb: text === "볼넷", hr: text === "홈런", k: text === "삼진 아웃" };
}

// ── 시뮬레이션 진행: 한 타석 반영 → 상태 표시 → (찬스면) beginAtBat 진입 / (아니면) 다음 타석도 시뮬레이션 ──
function rttsSimStep() {
  const bt = battingTeam();
  rttsSimOnePA();
  S.orderIdx[bt] = (S.orderIdx[bt] + 1) % 9;
  S.balls = 0; S.strikes = 0;
  S.phase = "rttsSim";
  S.play = null; S.mitt = null; S.ball.visible = false; S.ball.trail = [];
  rttsResetCat();
  syncRunnersFromBases();
  rttsSimChip(true, "⏩ 시뮬레이션 중… " + rttsSimSituation());
  updateHUD();
  const gen = S.gen;
  if (S.outs >= 3) {
    after(0.55, () => {
      if (S.gen !== gen || S.phase !== "rttsSim") return;
      rttsSimChip(false);
      finishHalf();
    });
    return;
  }
  after(RTTS_SIM_DELAY, () => {
    if (S.gen !== gen || S.phase !== "rttsSim") return;
    if (isRttsP()) { rttsSimChip(false); S.rttsChance = null; beginAtBat(); return; }
    const ch = rttsTryChance();
    if (ch) { S.rttsChance = ch; rttsSimChip(false); beginAtBat(); return; }
    rttsSimStep();
  });
}
function rttsTryChance() {
  if (S.mode !== "rtts" || isRttsP()) return null;
  if (Math.random() > RTTS_CHANCE_P) return null;
  return rttsRollChance();
}
// 내 포지션·상황에 맞는 '찬스 종류'를 뽑는다
function rttsRollChance() {
  const pos = S.rttsPos;
  const r = Math.random();
  if (pos === "C") {
    const can2 = S.bases[0] && !S.bases[1], can3 = S.bases[1] && !S.bases[2];
    if (can2 || can3) {
      if (r < 0.58) return { pos: pos, kind: "steal", base: can2 ? 2 : 3, from: can2 ? 1 : 2 };
      if (r < 0.80 && (S.bases[0] || S.bases[1] || S.bases[2])) return { pos: pos, kind: "bunt" };
      return { pos: pos, kind: "pop" };
    }
    if ((S.bases[0] || S.bases[1] || S.bases[2]) && S.outs < 2 && r < 0.5) return { pos: pos, kind: "bunt" };
    return { pos: pos, kind: "pop" };
  }
  if (pos === "SS" || pos === "2B" || pos === "3B" || pos === "1B") {
    // 8차 후속: 느린 내야안타성 약한 땅볼은 전체 찬스의 ~6%만 남긴다 (나머지는 바닥을 강하게 때리는 하드 찹퍼·원바운드 땅볼)
    const weak = Math.random() < 0.06;
    // 28차(사용자 "유격수 같은거 수비할때 플라잉 아웃 조금만 나오게 해줘 계속 나오니까 재미없어"):
    //   24차에서 텍사스 42% + 팝플라이 4% = 46%까지 올려 둔 내야 뜬공을 13%로 대폭 축소하고,
    //   남은 87%를 땅볼·강습 땅볼·병살/피벗·직선타에 고르게 재배분한다(SS·2B·3B 공통).
    // 45차(사용자 "플라잉 아웃 타구 같은건 아주 가끔 좀 받기 어렵게 줘" → "한 5~7%로 맞춰줘"):
    //   SS·2B·3B 뜬공을 다시 6%로 줄이고(쉬운 팝플라이 3% 제거 → 직선타에 흡수), 남는 6%는 전부 달려가야 잡는 texas(아슬아슬한 플라이)로만.
    //   · texas 6% (r<0.06) · 병살/피벗 17% (1루 주자 + 0/1사일 때만: 피벗 9%[r<0.15] · 병살 8%[r<0.23], 조건이 아니면 땅볼로 흡수)
    //   · 땅볼 r<0.70 (43%) · 강습/하드 원바운드 15% (r<0.85) · 직선타 15% (r<1.00) · 팝플라이 0%
    //   1루수는 기존 분포 그대로(텍사스 없음 · 병살 34% · 땅볼 20~54% · 강습 14% · 직선타 15% · 팝플라이 17%) — 1루 뒤는 파울 지역에 가깝다.
    // 58차(사용자 "유격수 같은 위치에서 플라잉 아웃 나오는 빈도 더 줄여 겁나 재미없네"):
    //   SS·2B·3B 뜬공(texas 6% → 2%)을 다시 절반 이하로 줄이고, 빠진 4%는 땅볼·강습·병살/피벗으로 흡수.
    //   · texas 2% (r<0.02) · 피벗 9% (r<0.11) · 병살 9% (r<0.20, 1루 주자 + 0/1사일 때만 — 조건이 아니면 땅볼로 흡수)
    //   · 땅볼 r<0.70 (50%) · 강습/하드 원바운드 16% (r<0.86) · 직선타 14% (r<1.00) · 팝플라이 0% → texas+pop 합계 2%
    //   1B: 팝플라이 17% → 4% (r 0.96~1.00)로 대폭 축소 — 빠진 13%는 땅볼(20%→28%)·강습(14%→19%)에 흡수.
    //   · 1B 항목: 병살 34% (1루 주자 + 0/1사) · 땅볼 r<0.62 (28%) · 강습 r<0.81 (19%) · 직선타 r<0.96 (15%) · 팝플라이 4%
    const chasePos = pos !== "1B";
    if (chasePos && r < 0.02) return { pos: pos, kind: "texas" };
    // 3차: 병살 피벗(릴레이) 찬스 — 1루 주자 + 0/1사에서 옆 내야수가 땅볼을 잡아 2루 커버한 나에게 송구
    //   · SS ← 2B(4-6-3) · 2B ← SS(6-4-3) 또는 3B(5-4-3)
    const tDp = chasePos ? 0.20 : 0.34, tPiv = chasePos ? 0.11 : 0.26;
    if (S.bases[0] && S.outs < 2 && r < tDp) {
      if ((pos === "SS" || pos === "2B") && r < tPiv) {
        const feeder = pos === "SS" ? 1 : (Math.random() < 0.5 ? 2 : 3);
        return { pos: pos, kind: "pivot", feeder: feeder };
      }
      return { pos: pos, kind: "dp", weak: weak };
    }
    const tGround = chasePos ? 0.70 : 0.62, tHard = chasePos ? 0.86 : 0.81, tLiner = chasePos ? 1.0 : 0.96;
    if (r < tGround) return { pos: pos, kind: "ground", weak: weak };
    if (r < tHard) return { pos: pos, kind: "hard", weak: weak };
    if (r < tLiner) return { pos: pos, kind: "liner" };
    return { pos: pos, kind: "pop" };
  }
  if (pos === "LF" || pos === "CF" || pos === "RF") {
    // 3차: 외야 보살(태그업) 찬스 — 2·3루 주자 + 0/1사에서 깊은 뜬공 → 포구 직후 홈/3루로 롱토스 승부
    if (S.outs < 2 && (S.bases[2] || S.bases[1]) && r < 0.30) return { pos: pos, kind: "assist", dest: S.bases[2] ? 4 : 3 };
    if (r < 0.55) return { pos: pos, kind: "fly" };
    if (r < 0.72) return { pos: pos, kind: "gap" };
    if (r < 0.87) return { pos: pos, kind: "dive" };
    return { pos: pos, kind: "deep" };
  }
  return null;
}

// beginAtBat 진입점: RTTS(투수 제외)는 내 포지션 찬스일 때만 정상 타석을 열고, 아니면 시뮬레이션으로 넘긴다.
// 반환 true = 이번 타석은 내 찬스(정상 진행), false = 시뮬레이션으로 대체(다음 단계 타이머 예약됨).
function rttsAtBatPlan() {
  if (S.phase === "over" || S.gameOver) return false;
  if (hlOn()) return hlAtBatPlan();   // 7차: 커리어 하이라이트 경기 — 내 타석/내 수비 찬스만 직접, 나머지는 빠른 시뮬
  if (S.rttsChance) { rttsSimChip(false); return true; }
  const ch = rttsTryChance();
  if (ch) { S.rttsChance = ch; rttsSimChip(false); return true; }
  rttsSimStep();
  return false;
}

// ═════════════════════════════════════════════════════════════
// 7차: 커리어 하이라이트 경기 (야수 8포지션)
//   · 사용자: "커리어 모드에서는 한 경기의 하이라이트만 하게 해줘. 치는건 왜 안해?"
//   · 한 경기(9이닝)에서 내 타석 3~4회(기존 타자 모드 그대로 직접 타격) + 내 수비 찬스 2~4회(RTTS 직접 수비)만 플레이,
//     나머지 타석·수비는 0.3초대 빠른 시뮬 스킵으로 점수·주자·아웃·이닝을 현실적으로 갱신한다.
//   · S.careerOn && S.career.pos !== "P" && S.hl 일 때만 동작 → '바로 한 판'·커리어 투수는 0줄 영향(기존 흐름 그대로).
// ═════════════════════════════════════════════════════════════
const HL_INNINGS = 9;        // 하이라이트 경기 이닝 수
const HL_EXTRA_CAP = 3;      // 연장 최대 +3이닝 뒤 무승부
const HL_SIM_DELAY = 0.07;   // 8차 후속: 시뮬레이션 스킵 틱(초) — 비찬스 타석·하프 이닝 전환은 한 번에 몰아서 처리하고
const HL_HALF_DELAY = 0.24;  // 하프 이닝 전환 대기(초) — 하이라이트 직후(내 타석·수비 찬스 끝) 이닝 교대는 이 짧은 여유만
const HL_SKIP_MIN_SHOW = 0.46; // 스킵 전환 오버레이 최소 표시(초) — 짧은 스킵도 0.4~0.6초만 깔끔하게 보여 주고 다음 하이라이트로
const HL_BAT_PLAN_MIN = 3, HL_BAT_PLAN_MAX = 4;       // 내 타석 하이라이트 3~4회
const HL_FIELD_PLAN_MIN = 2, HL_FIELD_PLAN_MAX = 4;   // 내 수비 찬스 하이라이트 2~4회

function hlOn() { return !!(S.careerOn && S.career && S.hl && S.hl.on); }
function hlBatOn() { return !!(S.careerOn && S.career && S.hl && S.hl.batting); }
function hlNewState() {
  // 내 타순: 상위 1~4번은 9이닝 내 4타석, 5~9번은 3타석이 자연스럽다 (내 타석 하이라이트 3~4회)
  let slot = 5;
  try { for (let i = 0; i < TEAMS.home.lineup.length; i++) if (hlIsMyBat(TEAMS.home.lineup[i])) slot = i; } catch (e) {}
  const batPlan = clamp(slot <= 3 ? HL_BAT_PLAN_MAX : HL_BAT_PLAN_MIN, HL_BAT_PLAN_MIN, HL_BAT_PLAN_MAX);
  const fieldPlan = HL_FIELD_PLAN_MIN + Math.floor(Math.random() * (HL_FIELD_PLAN_MAX - HL_FIELD_PLAN_MIN + 1));
  return { on: true, innings: HL_INNINGS, extraCap: HL_EXTRA_CAP, batPlan: batPlan, fieldPlan: fieldPlan,
    batDone: 0, fieldDone: 0, batting: false, fieldInn: 0, curName: "", curNum: 0,
    bat: { pa: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, rbi: 0, bb: 0, so: 0, pitches: 0 } };
}
// ── 8차 후속: 하이라이트 스킵 전환 오버레이 ──
//   · 사용자: "하이라이트 중간에 수비 상태로 있지 말고 그냥 넘어가게 해줘"
//   · 스킵 구간(비찬스 타석·수비·이닝 전환) 동안 body.hl-skip-on + #hl-sim-cover 가
//     조이스틱·송구·다이빙·수비 HUD·3D 수비 화면을 전부 덮고 점수·이닝·직전 스킵 요약·진행률만 보여 준다.
//   · S.hl 이 있을 때(커리어 야수 하이라이트 경기)만 동작 → '바로 한 판'·투수 커리어는 0줄 영향.
const hlSkip = { active: false, minUntil: 0, lines: [] };
function hlCoverNext(text) {
  const el = document.getElementById("hsc-next-text");
  if (el && el.textContent !== text) el.textContent = text;
}
function hlCoverShow() {
  if (hlSkip.active) return;
  hlSkip.active = true; hlSkip.minUntil = S.t + HL_SKIP_MIN_SHOW; hlSkip.lines = [];
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.add("hl-skip-on");
  if (ui.hlCover) { ui.hlCover.classList.add("show"); ui.hlCover.setAttribute("aria-hidden", "false"); }
  hlCoverNext("다음 하이라이트로 이동 중…");
}
function hlCoverHide(force) {
  if (!hlSkip.active && !force) return;
  hlSkip.active = false; hlSkip.lines = [];
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.remove("hl-skip-on");
  if (ui.hlCover) { ui.hlCover.classList.remove("show"); ui.hlCover.setAttribute("aria-hidden", "true"); }
}
function hlCoverUpdate(line) {
  if (typeof document === "undefined") return;
  const hp = S.hlPitch;
  if (hp && hp.on && S.careerOn && S.career && !(S.hl && S.hl.on)) {
    // 75차: 투수 하이라이트 스킵 오버레이 — 점수·이닝·직전 스킵 요약·투구 진행률(보직·직접 투구 수·탈삼진·실점)
    if (line) { hlSkip.lines.push(line); if (hlSkip.lines.length > 3) hlSkip.lines.shift(); }
    const set = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    set("hsc-home", TEAMS.home.name); set("hsc-away", TEAMS.away.name);
    set("hsc-home-run", String(S.runs.home)); set("hsc-away-run", String(S.runs.away));
    set("hsc-inn", `${S.inning}회${S.half === "bottom" ? "말 ▼" : "초 ▲"} · ${S.outs}사`);
    const st = hp.stats || {};
    set("hsc-prog", hp.role === "CP" ? ("CP 마무리 · " + hp.done + "명 · " + (st.outs || 0) + "아웃 · " + (st.k || 0) + "K") : (hlpRoleLabel(hp.role) + " " + hp.done + "/" + hp.plan + " · " + (st.k || 0) + "K · " + (st.runs || 0) + "실점"));
    const logEl = document.getElementById("hsc-log");
    if (logEl) {
      const html = hlSkip.lines.length ? hlSkip.lines.map((l) => `<div class="hsc-line">${commEsc(l)}</div>`).join("") : '<div class="hsc-line dim">스킵 구간 진행 중…</div>';
      if (logEl.innerHTML !== html) logEl.innerHTML = html;
    }
    return;
  }
  const hl = S.hl; if (!hl) return;
  if (line) { hlSkip.lines.push(line); if (hlSkip.lines.length > 3) hlSkip.lines.shift(); }
  const set = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
  set("hsc-home", TEAMS.home.name); set("hsc-away", TEAMS.away.name);
  set("hsc-home-run", String(S.runs.home)); set("hsc-away-run", String(S.runs.away));
  set("hsc-inn", `${S.inning}회${S.half === "bottom" ? "말 ▼" : "초 ▲"} · ${S.outs}사`);
  set("hsc-prog", `타석 ${hl.batDone}/${hl.batPlan} · 수비 ${hl.fieldDone}/${hl.fieldPlan}`);
  const logEl = document.getElementById("hsc-log");
  if (logEl) {
    const html = hlSkip.lines.length ? hlSkip.lines.map((l) => `<div class="hsc-line">${commEsc(l)}</div>`).join("") : '<div class="hsc-line dim">스킵 구간 진행 중…</div>';
    if (logEl.innerHTML !== html) logEl.innerHTML = html;
  }
}
// 오버레이 최소 표시 시간이 남았으면 잠시 대기 뒤 beginAtBat을 다시 호출(스킵 → 다음 하이라이트 진입)
function hlSkipHold(nextText) {
  if (!hlSkip.active) return false;
  const rem = hlSkip.minUntil - S.t;
  if (rem <= 0.02) return false;
  if (nextText) hlCoverNext(nextText);
  const gen = S.gen;
  after(rem, () => {
    if (S.gen !== gen) return;
    if (S.phase !== "rttsSim" && S.phase !== "break") return;
    beginAtBat();
  });
  return true;
}
// ── 8차 후속: 커리어 하이라이트 타석 스텟 난이도 커브 (사용자 "스텟 낮으면 치기 힘들게" · "타율이 10할이야") ──
//   저스텟 구간(30~58, 고교 신입~KBO 초기)은 확실히 빡세게 → 스텟 80~99까지 키우면 시원한 육성 체감.
//   [스텟, 값] 표를 선형 보간한다 · eye/pow 75 = ×1.00 · con 60 = q 0 · 75 = +0.02 · 이 밖(30 미만/99 초과)은 끝값 고정.
const HL_CURVE = {
  eye:  [[30, 0.50], [45, 0.62], [55, 0.74], [60, 0.84], [75, 1.00], [90, 1.12], [99, 1.18]],    // 센구안: 타이밍 판정 창(및 존 경계) 배율
  pow:  [[30, 0.86], [45, 0.90], [55, 0.965], [60, 0.98], [75, 1.00], [90, 1.06], [99, 1.09]],    // 파워: 출구속도 배율
  con:  [[30, -0.10], [45, -0.10], [55, -0.035], [60, -0.01], [75, 0.02], [90, 0.08], [99, 0.11]], // 컨택: 스위트스팟 품질 q 가산치
  disp: [[30, 1.40], [45, 1.20], [55, 1.10], [60, 1.05], [75, 1.00], [90, 0.94], [99, 0.90]],     // 컨택: 타구 분산(발사각·방향 오차) 배율
  lift: [[30, 4.0], [45, 3.2], [55, 1.6], [60, 1.0], [75, 0.4], [90, 0], [99, 0]]               // 13차: 발사각 들뜨림(도) — 기존 +18°/+14° 일방 상승이 루키 타구를 모조리 뜬공으로 만들던 문제("쳤다 하면 뜬공이 나오네") → 폭을 ±3~4° 이하로 줄이고 아래에서 ±분산으로만 쓴다
};
function hlCurveVal(pts, v) {
  if (!(v > pts[0][0])) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (v <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); }
  }
  return pts[pts.length - 1][1];
}
function hlStatVal(k) {
  if (!(S.careerOn && S.career && S.career.stats)) return null;
  const v = Number(S.career.stats[k]);
  return isFinite(v) ? clamp(v, CAREER_STAT_MIN, CAREER_STAT_MAX) : CAREER_STAT_BASE;
}
function hlStatMul(k) {
  const v = hlStatVal(k); if (v == null) return 1;
  const pts = HL_CURVE[k]; return pts ? hlCurveVal(pts, v) : 1;
}
// 컨택(con) 스위트스팟 보정: 품질 q 가산치 (con 45 → −0.16 · 60 → −0.05 · 75 → +0.02 · 90 → +0.08)
function hlConQShift() {
  if (!hlBatOn()) return 0;
  const v = hlStatVal("con"); if (v == null) return 0;
  return hlCurveVal(HL_CURVE.con, v);
}
// 컨택(con) 타구 분산: con이 낮으면 발사각·방향 오차가 커서 정타성이어도 야수 정면·뜬공으로 잡히는 비중이 올라간다
function hlConSpread() {
  if (!hlBatOn()) return 1;
  const v = hlStatVal("con"); if (v == null) return 1;
  return hlCurveVal(HL_CURVE.disp, v);
}
function hlConLift() {
  if (!hlBatOn()) return 0;
  const v = hlStatVal("con"); if (v == null) return 0;
  return hlCurveVal(HL_CURVE.lift, v);
}
function hlIsMyBat(bat) {
  const c = S.career; if (!c || c.pos === "P" || !bat) return false;
  if (c.pos === "C") return bat === TEAMS.home.lineup[8];
  const i = RTTS_FIELD_IDX[c.pos];
  if (!(i >= 0 && i < FIELDER_POS_NAMES.length)) return false;
  return bat === lineupEntry(TEAMS.home, FIELDER_POS_NAMES[i]);
}
function hlBatLineText(b) {
  b = b || {};
  if (!b.pa) return "이번 경기 첫 타석";
  const parts = [(b.ab || 0) + "타수 " + (b.h || 0) + "안타"];
  if (b.hr) parts.push(b.hr + "홈런");
  else if (b.b3) parts.push(b.b3 + "3루타");
  else if (b.b2) parts.push(b.b2 + "2루타");
  if (b.rbi) parts.push(b.rbi + "타점");
  if (b.bb) parts.push(b.bb + "볼넷");
  if (b.so) parts.push(b.so + "삼진");
  return parts.join(" ");
}
// 상단 하이라이트 배지: "하이라이트 · 내 타석 (1/3)" / "하이라이트 · 수비 찬스 (1/2)" / "⏩ 하이라이트 스킵"
function hlBadgeUpdate() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("hl-badge"); if (!el) return;
  if (S.careerOn && S.career && S.hlPitch && S.hlPitch.on) {
    // 75차: 투수 하이라이트 배지 — 현재 보직(SP 선발 · RP 계투 · CP 마무리) + 직접 투구 진행률/성적
    if (el.classList.contains("hidden")) el.classList.remove("hidden");
    const hp = S.hlPitch; const st = hp.stats || {};
    const rl = hlpRoleLabel(hp.role);
    const kindEl = document.getElementById("hl-kind"), cntEl = document.getElementById("hl-count"), lineEl = document.getElementById("hl-line");
    let cls = "hl-badge", kind = "", cnt = "", line = "";
    const ph = S.phase;
    if (ph === "rttsSim" || ph === "break") {
      cls += " sim"; kind = "⏩ 하이라이트 스킵";
      cnt = rl + " " + (hp.role === "CP" ? (hp.done + "명") : (hp.done + "/" + hp.plan));
      line = "투구 " + (st.pitches || 0) + "구 · " + (st.k || 0) + "K · " + (st.runs || 0) + "실점";
    } else {
      cls += " pitch"; kind = "하이라이트 · " + rl;
      cnt = hp.role === "CP" ? ("(" + S.inning + "회 · " + (st.outs || 0) + "아웃)") : ("(" + hp.done + "/" + hp.plan + ")");
      line = "투구 " + (st.pitches || 0) + "구 · " + (st.k || 0) + "K · " + (st.runs || 0) + "실점" + (st.holds ? " · 홀드" : "") + (st.saves ? " · 세이브" : "");
    }
    if (el.className !== cls) el.className = cls;
    if (kindEl && kindEl.textContent !== kind) kindEl.textContent = kind;
    if (cntEl && cntEl.textContent !== cnt) cntEl.textContent = cnt;
    if (lineEl && lineEl.textContent !== line) lineEl.textContent = line;
    return;
  }
  const hl = S.hl;
  if (!(S.careerOn && S.career && hl && hl.on)) { if (!el.classList.contains("hidden")) el.classList.add("hidden"); return; }
  if (el.classList.contains("hidden")) el.classList.remove("hidden");
  const kindEl = document.getElementById("hl-kind"), cntEl = document.getElementById("hl-count"), lineEl = document.getElementById("hl-line");
  let cls = "hl-badge", kind = "하이라이트 경기", cnt = "", line = "";
  const ph = S.phase;
  if (hl.batting) {
    cls += " bat"; kind = "하이라이트 · 내 타석"; cnt = "(" + hl.batDone + "/" + hl.batPlan + ")";
    line = hlBatLineText(hl.bat);
  } else if (S.half === "top" && hl.fieldDone > 0 && (ph === "pre" || ph === "windup" || ph === "pitch" || ph === "play" || ph === "dead")) {
    cls += " field"; kind = "하이라이트 · 수비 찬스"; cnt = "(" + hl.fieldDone + "/" + hl.fieldPlan + ")";
    const st = S.rttsStats || {};
    line = "처리 " + ((st.po || 0) + (st.a || 0)) + " · 실책 " + (st.errors || 0);
  } else if (ph === "rttsSim") {
    cls += " sim"; kind = "⏩ 하이라이트 스킵"; cnt = "타석 " + hl.batDone + "/" + hl.batPlan + " · 수비 " + hl.fieldDone + "/" + hl.fieldPlan;
    line = hlBatLineText(hl.bat);
  } else {
    cnt = "타석 " + hl.batDone + "/" + hl.batPlan + " · 수비 " + hl.fieldDone + "/" + hl.fieldPlan;
    line = hlBatLineText(hl.bat);
  }
  if (el.className !== cls) el.className = cls;
  if (kindEl && kindEl.textContent !== kind) kindEl.textContent = kind;
  if (cntEl && cntEl.textContent !== cnt) cntEl.textContent = cnt;
  if (lineEl && lineEl.textContent !== line) lineEl.textContent = line;
}
// beginAtBat 진입: 말(공격)이면 내 타석일 때 타자 모드로 전환, 초(수비)면 내 포지션 찬스일 때 RTTS 수비, 아니면 빠른 시뮬
function hlAtBatPlan() {
  const hl = S.hl; if (!hl) return false;
  if (S.half === "bottom") {
    const bat = currentBatter();
    if (hl.batDone < hl.batPlan && hlIsMyBat(bat)) {
      if (hlSkipHold("⭐ 내 타석으로 이동 중…")) return false;   // 8차 후속: 스킵 오버레이 최소 표시 뒤 진입
      hlEnterBatting(bat); return true;
    }
    hlSimStep();
    return false;
  }
  if (hl.fieldDone < hl.fieldPlan && hl.fieldInn !== S.inning) {
    // 수비 찬스는 이닝당 최대 1회 — 경기 전체에 고루 분산 · 남은 이닝이 부족하면 반드시 한 번은 열어 준다
    const leftInn = Math.max(1, hl.innings - S.inning + 1);
    let ch = hl.pendingChance;   // 8차 후속: 오버레이 대기 중 뽑아 둔 찬스는 그대로 이어 간다(다시 뽑지 않음)
    if (!ch) {
      ch = ((hl.fieldPlan - hl.fieldDone) >= leftInn) ? rttsRollChance() : rttsTryChance();
      hl.pendingChance = ch || null;
    }
    if (ch) {
      if (hlSkipHold("🧤 수비 찬스로 이동 중…")) return false;
      hl.pendingChance = null;
      S.rttsChance = ch; hl.fieldDone++; hl.fieldInn = S.inning; rttsSimChip(false); hlBadgeUpdate(); return true;
    }
    hl.pendingChance = null;
  }
  hlSimStep();
  return false;
}
function hlEnterBatting(bat) {
  const hl = S.hl; if (!hl) return;
  hl.batting = true; hl.batDone++;
  hl.curName = bat ? bat.name : ""; hl.curNum = bat ? bat.num : 0;
  S.mode = "bat";
  S.rttsChance = null; S.rttsChanceUsed = null; S.rttsSteal = null; S.rttsPending = 0;
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.remove("rtts-mode");
  rttsSimChip(false);
  if (typeof ENG !== "undefined" && ENG) {
    if (ENG.rttsMarker) ENG.rttsMarker.visible = false;
    if (ENG.rttsRingOuter) ENG.rttsRingOuter.visible = false;
    if (ENG.rttsSelfRing) ENG.rttsSelfRing.visible = false;
  }
  camSnapNext = true;
  updateDockVisibility();
  hlBadgeUpdate();
}
function hlExitBatting() {
  const hl = S.hl; if (!hl || !hl.batting) return;
  hl.batting = false;
  if (S.phase !== "over") S.mode = "rtts";
  if (typeof document !== "undefined" && document.body && document.body.classList) document.body.classList.add("rtts-mode");
  S.rttsChance = null; S.rttsChanceUsed = null;
  camSnapNext = true;
  updateDockVisibility();
  hlBadgeUpdate();
}
// 내 타석 결과 누적: bb(볼넷) / so(삼진) / sf(희생플라이) / h1·b2·b3·hr(안타) / out(범타)
function hlApplyBatEvent(ev, runs) {
  const hl = S.hl; if (!hl || !hl.batting) return;
  const b = hl.bat; const r = Math.max(0, runs || 0);
  b.pa++;
  if (ev === "bb") { b.bb++; b.rbi += r; }
  else if (ev === "so") { b.ab++; b.so++; }
  else if (ev === "sf") { b.rbi += r; }
  else {
    b.ab++;
    if (ev === "h1") { b.h++; b.rbi += r; }
    else if (ev === "b2") { b.h++; b.b2++; b.rbi += r; }
    else if (ev === "b3") { b.h++; b.b3++; b.rbi += r; }
    else if (ev === "hr") { b.h++; b.hr++; b.rbi += Math.max(1, r); }
    else { b.rbi += r; }
  }
  // 20차: 타자 실시간 스텟 XP — 안타·2루타·3루타·홈런·볼넷·삼진·범타
  if (typeof careerXpEvent === "function") {
    const _xpEv = ev === "bb" ? "walk" : (ev === "so" ? "strikeout" : (ev === "hr" ? "hr" : (ev === "b2" ? "double" : (ev === "b3" ? "triple" : (ev === "h1" ? "single" : (ev === "sf" ? "sac_fly" : "out_contact"))))));
    careerXpEvent(_xpEv);
  }
  hlBadgeUpdate();
}
function hlRecordBatPlay(play, br, sc) {
  if (!hlBatOn()) return;
  let ev = "out";
  if (play.hr) ev = "hr";
  else if (play.caught) ev = (sc > 0 && !play.foulFlyOut) ? "sf" : "out";
  else if (br && br.state === "out") ev = "out";
  else if (br) {
    const bd = br.cur;
    if (bd >= 4) ev = "hr";
    else if (bd === 3) ev = "b3";
    else if (bd === 2) ev = "b2";
    else ev = "h1";
  }
  hlApplyBatEvent(ev, sc);
}
// 시뮬레이션 한 타석: 결과 반영 → 상태 표시 → 다음 타석(하이라이트 or 시뮬 계속)
// 8차 후속: 스킵 구간 한 번에 처리 — 비찬스 타석들을 한 틱 안에서 연달아 시뮬하고(하프 이닝 종료는 인라인 처리),
//   다음 하이라이트(내 타석 or 내 수비 찬스)를 만나면 오버레이 최소 표시(HL_SKIP_MIN_SHOW) 뒤 beginAtBat으로 진입한다.
function hlNextHighlight() {
  const hl = S.hl; if (!hl) return null;
  if (S.half === "bottom") {
    if (hl.batDone < hl.batPlan && hlIsMyBat(currentBatter())) { hlCoverNext("⭐ 내 타석으로 이동 중…"); return "bat"; }
    return null;
  }
  if (hl.fieldDone < hl.fieldPlan && hl.fieldInn !== S.inning) {
    // 수비 찬스는 이닝당 최대 1회 — 경기 전체에 고루 분산 · 남은 이닝이 부족하면 반드시 한 번은 열어 준다
    const leftInn = Math.max(1, hl.innings - S.inning + 1);
    let ch = hl.pendingChance;
    if (!ch) {
      ch = ((hl.fieldPlan - hl.fieldDone) >= leftInn) ? rttsRollChance() : rttsTryChance();
      hl.pendingChance = ch || null;
    }
    if (ch) { hlCoverNext("🧤 수비 찬스로 이동 중…"); return "field"; }
    hl.pendingChance = null;
  }
  return null;
}
// 스킵 중 3아웃(하프 이닝 종료) — 배너·대기 없이 바로 이닝 교대하고 새 하프를 이어 간다
function hlFinishHalfInline(gen) {
  const hl = S.hl; if (!hl) return;
  const bt = battingTeam();
  S.lineScore[bt][S.inning - 1] = S.runsThisInning[bt];
  if (hl.batting) hlExitBatting();
  S.phase = "break";
  setCameraView(false);
  S.ball.visible = false;
  rttsSimChip(false);
  rttsShowCard(false);
  const N = hl.innings;
  if (S.half === "top") {
    if (S.inning >= N && S.runs.home > S.runs.away) { finishGame("win"); return; }
    S.half = "bottom";
    commSay(`${S.inning}회말 ${TEAMS.home.kor} 공격 시작!`, "info", { half: "bottom", batter: "" });
  } else {
    if (S.inning >= N) {
      if (S.runs.home > S.runs.away) { finishGame("win"); return; }
      if (S.runs.home < S.runs.away) { finishGame("loss"); return; }
      if (S.inning >= N + (hl.extraCap || 0)) { finishGame("draw"); return; }
    }
    S.inning++;
    S.half = "top";
    commSay(`${S.inning}회초 ${TEAMS.away.kor} 공격 시작!`, "info", { half: "top", batter: "" });
  }
  updateHUD();
  hlBadgeUpdate();
  if (S.gen !== gen) return;
  beginHalf(false);   // 동기 진행: 여기서 바로 다음 타석(스킵이면 hlSimStep 재귀 · 하이라이트면 대기 후 진입)
}
function hlSimStep() {
  const hl = S.hl; if (!hl) return;
  const gen = S.gen;
  for (let guard = 0; guard < 32; guard++) {
    if (S.gen !== gen || S.phase === "over" || !S.hl) return;
    const bt = battingTeam();
    const bat = currentBatter();
    S.rttsChance = null; S.rttsChanceUsed = null;
    const res = rttsSimOnePA();
    const simLine = `${S.inning}회${S.half === "bottom" ? "말" : "초"} · #${bat.num} ${bat.name} ${res.text}${res.runs > 0 ? ` · ${res.runs}점` : ""}`;
    S.orderIdx[bt] = (S.orderIdx[bt] + 1) % 9;
    S.balls = 0; S.strikes = 0;
    S.phase = "rttsSim";
    S.play = null; S.mitt = null; S.ball.visible = false; S.ball.trail = [];
    rttsResetCat();
    syncRunnersFromBases();
    rttsSimChip(false);   // 8차 후속: 하이라이트 스킵은 작은 시뮬 칩 대신 전환 오버레이가 화면을 덮는다
    hlCoverShow();
    updateHUD();
    hlBadgeUpdate();
    hlCoverUpdate(simLine);
    if (S.outs >= 3) { hlFinishHalfInline(gen); return; }
    if (hlNextHighlight()) {
      after(Math.max(0, hlSkip.minUntil - S.t), () => {
        if (S.gen !== gen) return;
        if (S.phase !== "rttsSim" && S.phase !== "break") return;
        beginAtBat();
      });
      return;
    }
  }
  after(HL_SIM_DELAY, () => { if (S.gen !== gen || S.phase !== "rttsSim") return; beginAtBat(); });   // 안전장치
}
// 하프 이닝 종료(3아웃) — 하이라이트 경기는 초(수비)→말(공격)→다음 이닝 초로 양 팀 공격을 모두 진행한다
function hlFinishHalf() {
  const hl = S.hl; if (!hl) return;
  const bt = battingTeam();
  S.lineScore[bt][S.inning - 1] = S.runsThisInning[bt];
  if (hl.batting) hlExitBatting();
  S.phase = "break";
  setCameraView(false);
  S.ball.visible = false;
  rttsSimChip(false);
  rttsShowCard(false);
  updateHUD();
  hlBadgeUpdate();
  const gen = S.gen, N = hl.innings;
  if (S.half === "top") {
    if (S.inning >= N && S.runs.home > S.runs.away) { finishGame("win"); return; }
    S.half = "bottom";
    showBanner(`${S.inning}회말 공격`, `${TEAMS.home.name} 공격 차례`, 1000);
    commSay(`${S.inning}회말 ${TEAMS.home.kor} 공격 시작!`, "info", { half: "bottom", batter: "" });
    after(HL_HALF_DELAY, () => {
      if (S.gen !== gen || S.phase !== "break") return;
      beginHalf(false);
      if (S.careerOn && S.hl) showCallout(`${S.inning}회말 공격`, TEAMS.home.name + " 타격", "#ffd166", 700);
    });
  } else {
    if (S.inning >= N) {
      if (S.runs.home > S.runs.away) { finishGame("win"); return; }
      if (S.runs.home < S.runs.away) { finishGame("loss"); return; }
      if (S.inning >= N + (hl.extraCap || 0)) { finishGame("draw"); return; }
    }
    S.inning++;
    S.half = "top";
    showBanner(`${S.inning}회초 수비`, S.inning > N ? "연장전" : `${TEAMS.away.name} 공격`, 1000);
    commSay(`${S.inning}회초 ${TEAMS.away.kor} 공격 시작!`, "info", { half: "top", batter: "" });
    after(HL_HALF_DELAY, () => {
      if (S.gen !== gen || S.phase !== "break") return;
      beginHalf(false);
      if (S.careerOn && S.hl) showCallout(`${S.inning}회초 수비`, TEAMS.away.name + " 타격", "#ffd166", 700);
    });
  }
}

// ═════════════════════════════════════════════════════════════
// 75차: 커리어 투수 하이라이트 (선발 SP / 중간 계투 RP / 마무리 CP)
//   · 사용자: "투수 플레이 할때 이닝 끝나도 그냥 계속 다음 회로 계속 가네? 투수 플레이도 하이라이트 처럼 바꿔줘"
//     "그리고 그 중간 투수랑 마무리 투수도 추가해주고 ㅇ기 핵심 타자에 던지고 뭐 마무리 투수면 나머지 얼마 안되니까 다 던지게 하고"
//   · S.hlPitch 는 커리어 투수(S.career.pos === "P") 경기에서만 생성한다 — 기존 야수 S.hl · '바로 한 판' 투수 모드는 0-diff(손대지 않음).
//   · SP: 1회 첫 타자 + 3~7회 주자/득점권/접전 위기 핵심 타자 4~6명만 직접 투구 → 나머지는 오버레이 스킵 + 불펜 시뮬 → 경기 결산
//   · RP: 1~5회 스킵 → 6~8회 접전/홀드 위기 핵심 타자 2~4명만 직접 투구 → 나머지 스킵 → 경기 결산
//   · CP: 1~8회 스킵(8회말까지 접전 범위로 자연스럽게 유지) → 9회초 등판, 남은 아웃카운트/이닝 끝까지 전부 직접 투구
// ═════════════════════════════════════════════════════════════
const HLP_SP_PLAN_MIN = 4, HLP_SP_PLAN_MAX = 6;
const HLP_RP_PLAN_MIN = 2, HLP_RP_PLAN_MAX = 4;
const HLP_SP_LAST_INN = 7, HLP_RP_FIRST_INN = 6, HLP_RP_LAST_INN = 8, HLP_CP_INN = 9;
const HLP_EXTRA_MAX = 3;   // 82차(v0.79): 목표 타자 수를 채웠어도 주자가 살아 있는 위기면 최대 3명까지 이어서 직접 투구

function hlPitchOn() { return !!(S.careerOn && S.career && S.hlPitch && S.hlPitch.on); }
function hlpRoleOf(c) {
  if (typeof careerPRole === "function") return careerPRole(c);
  return (c && c.pRole === "RP") ? "RP" : ((c && c.pRole === "CP") ? "CP" : "SP");
}
function hlpRoleLabel(role) { return role === "RP" ? "RP 계투" : (role === "CP" ? "CP 마무리" : "SP 선발"); }
function hlpNewState() {
  const role = hlpRoleOf(S.career);
  let plan = 0;
  if (role === "SP") plan = HLP_SP_PLAN_MIN + Math.floor(Math.random() * (HLP_SP_PLAN_MAX - HLP_SP_PLAN_MIN + 1));
  else if (role === "RP") plan = HLP_RP_PLAN_MIN + Math.floor(Math.random() * (HLP_RP_PLAN_MAX - HLP_RP_PLAN_MIN + 1));
  return {
    on: true, role: role, innings: HL_INNINGS, extraCap: HL_EXTRA_CAP, plan: plan,
    done: 0, extraBatters: 0, direct: false, entered: false, finished: false, finalized: false, holdAwarded: false, lostLead: false,
    entryInn: 0, endInn: 0, leadAtEntry: 0, curInn: 0, snap: null, forceInn: 0,
    stats: { batters: 0, outs: 0, k: 0, bb: 0, hits: 0, hr: 0, runs: 0, er: 0, pitches: 0, saves: 0, holds: 0, wins: 0 },
    directLog: [], simLog: []
  };
}
// 지금 내가 마운드에 있는가 — 스킵 구간에도 이 동안의 타석만 내 투구 기록으로 집계한다
function hlpUserOnMound() {
  const hp = S.hlPitch; if (!hp) return false;
  if (hp.role === "CP") return !!hp.entered;
  return !!(hp.entered && !hp.finished);
}
// 핵심 타자 판정 — 주자/득점권/접전/중심 타선/후반 승부처
//   82차(v0.79): 무주자 깨끗한 상황보다 주자 출루·득점권 위기를 우선 선정한다.
function hlpIsKeyBatter() {
  const hp = S.hlPitch; if (!hp) return false;
  const inn = S.inning;
  const b0 = !!S.bases[0], b1 = !!S.bases[1], b2 = !!S.bases[2];
  const on = b0 || b1 || b2, risp = b1 || b2;
  const diff = Math.abs((S.runs.home || 0) - (S.runs.away || 0));
  const slot = (((S.orderIdx.away || 0) % 9) + 9) % 9;
  const heart = slot >= 2 && slot <= 4;   // 3·4·5번 타자
  if (hp.role === "SP") {
    if (hp.done === 0 && inn === 1) return on;                                     // 82차: 1회 선발 첫 타자 — 주자가 나간 뒤 등판
    if (inn === 2) return risp && diff <= 2;                                       // 2회는 득점권 위기만
    if (inn >= 3 && inn <= 6) return (risp && diff <= 3) || (on && diff <= 2) || (on && inn >= 5 && diff <= 1) || (heart && on && diff <= 3);
    if (inn === 7) return risp && diff <= 2;                                       // 7회 승부처
    return false;
  }
  if (hp.role === "RP") {
    if (hp.done === 0) return on;                                                  // 82차: 등판 첫 타자 — 주자가 나간 뒤
    if (inn >= HLP_RP_FIRST_INN && inn <= HLP_RP_LAST_INN) return risp || (on && diff <= 2) || (on && diff <= 1) || (heart && on);
    return false;
  }
  return true;   // CP: 등판 후 모든 타자 직접 투구
}
// 지금 이 타자를 직접 투구해야 하는가(아니면 스킵 시뮬)
function hlpShouldDirectNow() {
  const hp = S.hlPitch; if (!hp || !hp.on) return false;
  if (S.phase === "over" || S.gameOver) return false;
  if (S.half !== "top") return false;
  if (hp.role === "CP") {
    if (hp.entered) return true;
    return S.inning >= hp.innings;   // 기본 9회초 마무리 등판
  }
  if (hp.finished) return false;
  const lastInn = (hp.role === "SP") ? HLP_SP_LAST_INN : HLP_RP_LAST_INN;
  if (hp.role === "RP" && S.inning < HLP_RP_FIRST_INN) return false;
  if (S.inning > lastInn) return false;
  const onNow = !!(S.bases[0] || S.bases[1] || S.bases[2]);
  const diff0 = Math.abs((S.runs.home || 0) - (S.runs.away || 0));
  if (!hp.entered) {
    // 82차: 첫 등판 — 깨끗한 무주자 0아웃보다 주자가 나간 위기에서 등판하도록 조금 더 기다린다(남은 이닝이 부족하면 forceInn 안전장치)
    if (hp.role === "RP") {
      if (S.inning >= HLP_RP_LAST_INN) { hp.forceInn = S.inning; return true; }   // 8회까지 안 나왔으면 8회 등판 기회(그 이닝은 목표 인원까지 연속 직접 투구)
      if (diff0 > 3) return false;
      if (onNow) return true;                                                      // 주자가 나간 위기 → 등판
      const leftInn0 = Math.max(1, lastInn - S.inning + 1);
      if ((hp.plan - hp.done) > leftInn0) { hp.forceInn = S.inning; return true; }   // 목표 타자 수가 급박해지면 바로 등판
      return false;
    }
    if (hlpIsKeyBatter()) return true;                                             // SP — 주자 출루·득점권 위기
    const leftInn0 = Math.max(1, lastInn - S.inning + 1);
    const firstOfHalf0 = (S.outs === 0 && !onNow);
    if ((hp.plan - hp.done) > leftInn0 && (firstOfHalf0 || S.inning >= lastInn)) { hp.forceInn = S.inning; return true; }   // forceInn 안전장치
    return false;
  }
  if (hp.done >= hp.plan) {
    // 82차: 목표 타자 수를 채웠어도 주자가 살아 있는 위기(3아웃 전)면 강판하지 않고 최대 HLP_EXTRA_MAX 명까지 계속 직접 투구
    return onNow && S.outs < 3 && (hp.done - hp.plan) < HLP_EXTRA_MAX;
  }
  if (hlpIsKeyBatter()) return true;
  // 82차: 남은 이닝이 부족하면 forceInn 안전장치로 목표 타자 수를 보장 — 깨끗한 무주자 0아웃(firstOfHalf)에서의 즉시 진입은 주자 위기로 미룬다
  const leftInn = Math.max(1, lastInn - S.inning + 1);
  const planLeft = hp.plan - hp.done;
  if (planLeft >= leftInn) {
    if (hp.forceInn === S.inning) return true;
    if (onNow || S.inning >= lastInn || planLeft > leftInn) { hp.forceInn = S.inning; return true; }
  }
  return false;
}
// 직접 투구 시작 — 등판 기록·스냅샷
function hlpBeginDirect() {
  const hp = S.hlPitch; if (!hp) return;
  hp.direct = true; hp.curInn = S.inning;
  if (!hp.entered) {
    hp.entered = true; hp.entryInn = S.inning; hp.leadAtEntry = (S.runs.home || 0) - (S.runs.away || 0);
    if (hp.role === "RP" && S.inning >= HLP_RP_LAST_INN && hp.plan > 3) hp.plan = 3;   // 8회 늦은 등판은 한 이닝 최대 3타자까지
    if (hp.role === "RP" && S.inning >= HLP_RP_LAST_INN && hp.plan < HLP_RP_PLAN_MIN) hp.plan = HLP_RP_PLAN_MIN;
    S.staminaByTeam.home = 100;   // 등판 투수는 만충 체력
    S.pitchCount.home = 0;
    if (hp.role !== "SP") {
      const p = pitcherOf("home");
      const ttl = hp.role === "CP" ? "마무리 등판!" : "중간 계투 등판!";
      const sub = (p ? ("#" + p.num + " " + p.name) : "") + " · " + S.inning + "회초";
      if (typeof showCallout === "function") showCallout(ttl, sub, hp.role === "CP" ? "#ffd166" : "#7dd3fc", 820);
    }
  }
  const bat = currentBatter() || {};
  hp.snap = { k: (S.st && S.st.kPitch) || 0, bb: (S.st && S.st.bbPitch) || 0, hr: (S.st && S.st.hr) || 0,
    hits: S.hits.away || 0, runs: S.runs.away || 0, outs: S.outs || 0, pc: S.pitchCount.home || 0,
    batter: bat.name || "", num: bat.num || 0, inn: S.inning };
  hlBadgeUpdate();
}
// 직접 투구한 타석이 끝나면(afterPlay) 그 타석의 삼진·볼넷·피안타·실점·아웃·투구수를 내 기록에 합산
function hlpRecordDirect() {
  const hp = S.hlPitch; if (!hp || !hp.direct) return;
  hp.direct = false;
  const sn = hp.snap || {}; const st = hp.stats;
  const k1 = Math.max(0, ((S.st && S.st.kPitch) || 0) - (sn.k || 0));
  const bb1 = Math.max(0, ((S.st && S.st.bbPitch) || 0) - (sn.bb || 0));
  const hr1 = Math.max(0, ((S.st && S.st.hr) || 0) - (sn.hr || 0));
  const h1 = Math.max(0, (S.hits.away || 0) - (sn.hits || 0));
  const r1 = Math.max(0, (S.runs.away || 0) - (sn.runs || 0));
  const o1 = Math.max(0, Math.min(3, S.outs || 0) - (sn.outs || 0));
  const p1 = Math.max(0, (S.pitchCount.home || 0) - (sn.pc || 0));
  st.batters++; st.outs += o1; st.k += k1; st.bb += bb1; st.hr += hr1; st.hits += h1; st.runs += r1; st.er += r1; st.pitches += p1;
  hp.done++;
  if (hp.directLog && hp.directLog.length < 60) hp.directLog.push({ inn: sn.inn, num: sn.num, name: sn.batter, outs: o1, k: k1, bb: bb1, hits: h1, runs: r1, pitches: p1 });
  if (hp.role !== "CP" && hp.done > hp.plan) hp.extraBatters = hp.done - hp.plan;
  if (hp.role !== "CP" && hp.done >= hp.plan) {
    // 82차(v0.79): 목표 타자 수를 채웠어도 주자가 살아 있는 위기(3아웃 전)면 바로 강판하지 않고 계속 투구
    //   단 무한 루프 방지 — 이닝 종료(3아웃)/주자 0명 해소/추가 타자 HLP_EXTRA_MAX 명 상한에서 hlpEndOuting()
    const onNow = !!(S.bases && (S.bases[0] || S.bases[1] || S.bases[2]));
    const lastInn = (hp.role === "SP") ? HLP_SP_LAST_INN : HLP_RP_LAST_INN;
    const keep = (S.outs < 3) && onNow && S.inning <= lastInn && (hp.done - hp.plan) < HLP_EXTRA_MAX;
    if (!keep) hlpEndOuting();
  }
  hlBadgeUpdate();
}
// 내 투구 종료 — RP 홀드 판정(등판 시 1~3점 리드 → 교체 시 리드 유지 + 아웃 1개 이상)
function hlpEndOuting() {
  const hp = S.hlPitch; if (!hp || hp.finished) return;
  hp.finished = true; hp.endInn = S.inning;
  if (hp.role === "RP" && hp.entered && !hp.holdAwarded) {
    const leadNow = (S.runs.home || 0) - (S.runs.away || 0);
    const leadIn = hp.leadAtEntry || 0;
    if (leadIn >= 1 && leadIn <= 3 && leadNow > 0 && (hp.stats.outs || 0) > 0) {
      hp.stats.holds = 1; hp.holdAwarded = true;
      if (typeof careerXpEvent === "function") careerXpEvent("pitch_hold");
      if (typeof showCallout === "function") showCallout("홀드!", "위기 탈출 · 홀드 기록", "#7dd3fc", 800);
    }
  }
  hlBadgeUpdate();
}
// 경기 종료 — CP 세이브(등판 시 1~3점 리드 · 리드 한 번도 내주지 않고 마감), 동점 등판 승리 시 승리 기록
function hlpFinalize(result) {
  const hp = S.hlPitch; if (!hp || hp.finalized) return;
  hp.finalized = true;
  const st = hp.stats; const win = (result === "win" || result === "walkoff");
  if (hp.role === "CP" && hp.entered && win && !hp.lostLead) {
    if (hp.leadAtEntry >= 1 && hp.leadAtEntry <= 3) {
      st.saves = 1;
      if (typeof careerXpEvent === "function") careerXpEvent("pitch_save");
      if (typeof showCallout === "function") showCallout("세이브!", "마무리 등판 · 경기 마감", "#ffd166", 900);
    } else if (hp.leadAtEntry <= 0) {
      st.wins = 1;
    }
  }
  hlBadgeUpdate();
}
// 스킵 시뮬 1타석 — rttsSimOnePA 결과를 그대로 쓰고, 내가 마운드에 있던 타석이면 투구 기록을 합산
function hlpSimOnePA() {
  const hp = S.hlPitch;
  const bt = battingTeam();
  const bat = currentBatter() || {};
  const outs0 = S.outs;
  const pc0 = S.pitchCount.home || 0;
  const res = rttsSimOnePA();
  if (hp && bt === "away" && hlpUserOnMound()) {
    const st = hp.stats;
    st.batters++;
    const og = Math.max(0, Math.min(3, S.outs) - outs0);
    st.outs += og;
    st.pitches += Math.max(0, (S.pitchCount.home || 0) - pc0);   // 스킵으로 시뮬한 타석의 투구 수도 내 투구 수에 합산
    st.runs += (res.runs || 0); st.er += (res.runs || 0);
    if (res.hit) st.hits++;
    if (res.hr) st.hr++;
    if (res.bb) st.bb++;
    if (res.k) { st.k++; if (S.st) S.st.kPitch++; }
    if (hp.simLog && hp.simLog.length < 200) hp.simLog.push({ inn: S.inning, num: bat.num, name: bat.name, text: res.text, runs: res.runs || 0 });
  }
  return res;
}
// CP 등판 전(1~8회) — 점수가 벌어지면 3점 이내로 줄이고, 8회말까지 홈팀이 지고 있으면 동점으로 맞춘다(자연스러운 접전 복귀)
function hlpCpTuneScore() {
  const hp = S.hlPitch; if (!hp) return;
  const inn = S.inning; if (inn >= hp.innings) return;
  const diff = (S.runs.home || 0) - (S.runs.away || 0);
  if (diff < 0 && S.half === "bottom" && inn === hp.innings - 1) {
    const add = -diff;
    S.runs.home += add; S.runsThisInning.home += add;
    S.lineScore.home[inn - 1] = S.runsThisInning.home;
  } else if (diff > 3) {
    const cut = diff - 3;
    S.runs.home -= cut; S.runsThisInning.home = Math.max(0, S.runsThisInning.home - cut);
    S.lineScore.home[inn - 1] = S.runsThisInning.home;
  } else if (diff < -3) {
    const cut = -diff - 3;
    S.runs.away -= cut; S.runsThisInning.away = Math.max(0, S.runsThisInning.away - cut);
    S.lineScore.away[inn - 1] = S.runsThisInning.away;
  }
}
function hlpOnTopHalfEnd() {
  const hp = S.hlPitch; if (!hp) return;
  if (hp.role === "SP") {
    if (!hp.finished && hp.entered && S.inning >= HLP_SP_LAST_INN) hlpEndOuting();
  } else if (hp.role === "RP") {
    if (!hp.finished && hp.entered && S.inning >= HLP_RP_LAST_INN) hlpEndOuting();
  } else if (hp.role === "CP" && hp.entered) {
    if (hp.leadAtEntry > 0 && S.runs.home <= S.runs.away) hp.lostLead = true;
  }
}
// 하프 이닝 종료 → 다음 하프(양 팀 공격 모두 하이라이트 흐름으로 진행) · 경기 종료 판정
//   · 스킵 중에도 프레임이 흘러 오버레이의 점수·이닝이 눈에 보이도록 하프 전환은 짧은 대기(0.10초) 뒤에 잇는다
function hlpAdvanceHalf(fromSim) {
  const hp = S.hlPitch; if (!hp) return;
  const bt = battingTeam();
  S.lineScore[bt][S.inning - 1] = S.runsThisInning[bt];
  if (hp.role === "CP" && !hp.entered) hlpCpTuneScore();
  if (S.half === "top") hlpOnTopHalfEnd();
  S.phase = "break";
  setCameraView(false);
  S.ball.visible = false; S.ball.trail = [];
  rttsSimChip(false);
  rttsShowCard(false);
  const gen = S.gen;
  if (S.half === "top") {
    if (S.inning >= hp.innings && S.runs.home > S.runs.away) { finishGame("win"); return; }
    S.half = "bottom";
    commSay(`${S.inning}회말 ${TEAMS.home.kor} 공격 시작!`, "info", { half: "bottom", batter: "" });
  } else {
    if (S.inning >= hp.innings) {
      if (S.runs.home > S.runs.away) { finishGame("walkoff"); return; }
      if (S.runs.home < S.runs.away) { finishGame("loss"); return; }
      if (S.inning >= hp.innings + (hp.extraCap || 0)) { finishGame("draw"); return; }
    }
    S.inning++;
    S.half = "top";
    commSay(`${S.inning}회초 ${TEAMS.away.kor} 공격 시작!`, "info", { half: "top", batter: "" });
  }
  S.outs = 0; S.bases = [false, false, false];   // 다음 하프 표시용(오버레이·HUD 에 직전 하프의 3아웃이 남지 않게)
  updateHUD();
  hlBadgeUpdate();
  if (hlSkip.active) hlCoverUpdate(null);   // 스킵 중 다음 하프 시작 — 오버레이 이닝·점수 갱신
  after(0.10, () => {
    if (S.gen !== gen || S.gameOver) return;
    if (S.phase !== "break") return;
    beginHalf(false);
  });
}
// 직접 투구 중 3아웃으로 하프 종료(finishHalf 훅)
function hlpFinishHalf() {
  const hp = S.hlPitch; if (!hp) return;
  hlpAdvanceHalf(false);
}
function hlpFinishHalfInline(gen) {
  if (S.gen !== gen) return;
  hlpAdvanceHalf(true);
}
// 스킵 루프 — 비-하이라이트 타석(양 팀 공격 · 상대 이닝)을 오버레이와 함께 빠르게 시뮬하고, 다음 직접 투구 타자를 만나면 그때 오버레이를 거두고 투구로 들어간다
function hlpSimStep() {
  const hp = S.hlPitch; if (!hp) return;
  const gen = S.gen;
  for (let guard = 0; guard < 400; guard++) {
    if (S.gen !== gen || S.phase === "over" || S.gameOver || !S.hlPitch) return;
    if (S.half === "top" && hlpShouldDirectNow()) {
      hlCoverNext(hp.role === "CP" ? "🔥 마무리 등판 준비 중…" : "⭐ 다음 핵심 타자로 이동 중…");
      beginAtBat();   // hlpAtBatPlan 이 오버레이 최소 표시 시간을 지키며 직접 투구로 잇는다
      return;
    }
    const bt = battingTeam();
    const bat = currentBatter();
    S.rttsChance = null; S.rttsChanceUsed = null;
    const res = hlpSimOnePA();
    const simLine = `${S.inning}회${S.half === "bottom" ? "말" : "초"} · #${bat.num} ${bat.name} ${res.text}${res.runs > 0 ? ` · ${res.runs}점` : ""}`;
    S.orderIdx[bt] = (S.orderIdx[bt] + 1) % 9;
    S.balls = 0; S.strikes = 0;
    S.phase = "rttsSim";
    S.play = null; S.mitt = null; S.ball.visible = false; S.ball.trail = [];
    rttsResetCat();
    syncRunnersFromBases();
    rttsSimChip(false);
    hlCoverShow();
    updateHUD();
    hlBadgeUpdate();
    hlCoverUpdate(simLine);
    if (S.outs >= 3) { hlpFinishHalfInline(gen); return; }
  }
  after(HL_SIM_DELAY, () => { if (S.gen !== gen || S.phase !== "rttsSim") return; beginAtBat(); });   // 안전장치
}
// beginAtBat 진입 — 직접 투구(return true) 아니면 스킵 시뮬로 대체(return false)
function hlpAtBatPlan() {
  const hp = S.hlPitch; if (!hp) return false;
  if (S.phase === "over" || S.gameOver) return false;
  if (S.half === "top" && hlpShouldDirectNow()) {
    // 스킵 오버레이가 떠 있으면 최소 표시 시간(HL_SKIP_MIN_SHOW)만큼 다음 핵심 타자 안내를 보여 주고 투구로 넘어간다
    if (hlSkip.active) {
      const rem = Math.max(0, hlSkip.minUntil - S.t);
      if (rem > 0.02) {
        hlCoverNext(hp.role === "CP" ? "🔥 마무리 등판 준비 중…" : "⭐ 다음 핵심 타자로 이동 중…");
        const gen = S.gen;
        after(rem, () => {
          if (S.gen !== gen) return;
          if (S.phase === "over" || S.gameOver) return;
          if (S.phase !== "rttsSim" && S.phase !== "break" && S.phase !== "dead") return;
          beginAtBat();
        });
        return false;
      }
    }
    hlpBeginDirect(); return true;
  }
  hlpSimStep();
  return false;
}
function hlpSummaryText() {
  const hp = S.hlPitch; if (!hp) return "";
  const st = hp.stats || {};
  const bits = [hlpRoleLabel(hp.role)];
  if (hp.role === "CP") bits.push("9회 등판");
  else bits.push("직접 투구 " + hp.done + "/" + hp.plan + "명");
  bits.push((st.outs || 0) + "아웃", (st.k || 0) + "K", (st.bb || 0) + "BB", (st.hits || 0) + "피안타", (st.runs || 0) + "실점");
  if (st.saves) bits.push("세이브");
  if (st.holds) bits.push("홀드");
  return bits.join(" · ");
}

// ── 찬스 타구 생성: 실제 타구 물리와 같은 적분으로 '내 구역'에 떨어지는 (exit, launch, spray)를 찾는다 ──
function rttsShotAir(exit, launch, spray) {
  const rad = Math.PI / 180, lr = launch * rad, sr = spray * rad;
  // 실제 타구 접점(S.ball 위치)에서 엔진과 같은 1/60 스텝으로 적분한다
  const bb = S.ball || {};
  const sx0 = isFinite(bb.x) ? bb.x : 0, sy0 = isFinite(bb.y) ? bb.y : 0.92, sz0 = isFinite(bb.z) ? (bb.z < 0.1 ? PLATE_Z : bb.z) : PLATE_Z + 0.02;
  const b = { x: sx0, y: sy0, z: sz0, vx: Math.sin(sr) * Math.cos(lr) * exit, vy: Math.sin(lr) * exit, vz: Math.cos(sr) * Math.cos(lr) * exit,
    backSpin: clamp((launch - 6) * 85 + (exit - 30) * 22, -2200, 2200) * Math.PI / 30, sideSpin: clamp(spray * 9, -420, 420) * Math.PI / 30 };
  const dt = 1 / 60; let t = 0;
  for (let i = 0; i < 420; i++) {
    const airDrag = Math.pow(0.75, dt) * Math.exp(-SPIN_KD * Math.abs(b.backSpin || 0) * dt);
    b.vx *= airDrag; b.vz *= airDrag; b.vy += GRAV * 1.65 * dt; stepSpinAir(b, dt);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; t += dt;
    const d = Math.hypot(b.x, b.z);
    if (d >= FENCE_DIST - 0.55 && b.z > 0) return { fence: true, hr: b.y > fenceHeightAt(b.x, b.z), x: b.x, z: b.z, t: t };
    if (b.y <= 0.14) return { fence: false, hr: false, x: b.x, z: b.z, t: t, b: b };
  }
  return null;
}
// computeGroundChaser와 같은 도달 모델(0.07초 표본 62개 · 직전 chaser -0.15 점수 보정)
function rttsGroundChaserOf(pts, bzNow, prevChaser) {
  let bestIdx = -1, bestScore = 1e9, bestP = null;
  const scores = [];
  for (let i = 0; i < S.fielders.length; i++) {
    const f = S.fielders[i];
    const lateralInf = (i === 1 || i === 2);
    const zBack = lateralInf ? INFIELD_LATERAL_Z : INFIELD_CORNER_Z;
    const zGive = lateralInf ? INFIELD_BACK_GIVEUP : INFIELD_CORNER_GIVEUP;
    if (i < 4 && bzNow > f.hz + zGive) continue;
    const zCap = i < 4 ? f.hz + zBack : 1e9;
    let chosen = null, chosenK = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      if (p.z > zCap) continue;
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      const reach = Math.max(0, p.t - 0.18) * f.speed + 0.55;
      if (d <= reach) { chosen = p; chosenK = k; break; }
    }
    let late = false;
    if (!chosen) {
      if (i < 4) continue;
      chosen = pts[pts.length - 1]; chosenK = pts.length; late = true;
    }
    let score = chosen.t + (late ? 8 : 0) + chosenK * 0.001 + Math.hypot(chosen.x - f.x, chosen.z - f.z) * 0.004;
    if (i === prevChaser) score -= 0.15;
    scores.push({ i: i, s: score });
    if (score < bestScore) { bestScore = score; bestIdx = i; bestP = chosen; }
  }
  if (bestIdx < 0) { bestIdx = 4; bestP = pts[pts.length - 1]; bestScore = 0; }
  scores.sort((a, b) => a.s - b.s);
  const second = scores.length > 1 ? (scores[0].i === bestIdx ? scores[1].s : scores[0].s) : 1e9;
  return { idx: bestIdx, x: bestP.x, z: bestP.z, t: bestP.t, score: bestScore, second: second };
}
// 땅볼 궤적을 엔진과 같은 1/60로 굴리며 play.t 0.5초부터 매 프레임 chaser를 판정(동적 전환·히스테리시스 포함)
function rttsGroundChaserDyn(sh) {
  const b0 = sh.b; if (!b0) return null;
  const gs = groundSurface(b0.x, b0.z);
  const sb = { x: b0.x, y: 0.14, z: b0.z, vx: b0.vx * gs.bounce, vy: -Math.abs(b0.vy) * 0.42, vz: b0.vz * gs.bounce, backSpin: b0.backSpin, sideSpin: b0.sideSpin };
  const dt = 1 / 60; let t = sh.t, prev = -1, guard = 0;
  const seq = [];
  while (t < 2.8 && guard++ < 240) {
    stepGroundBall(sb, dt); t += dt;
    if (Math.hypot(sb.x, sb.z) > FENCE_DIST - 0.8) break;
    if (Math.hypot(sb.vx, sb.vz) < 0.35) break;
    if (t < 0.5) continue;
    const pts = [];
    const s2 = { x: sb.x, y: sb.y, z: sb.z, vx: sb.vx, vy: sb.vy, vz: sb.vz, backSpin: sb.backSpin, sideSpin: sb.sideSpin };
    for (let k = 0; k <= 62; k++) { pts.push({ x: s2.x, z: s2.z, t: k * 0.07 }); stepGroundBall(s2, 0.07); if (Math.hypot(s2.x, s2.z) > FENCE_DIST - 0.8) break; }
    const g = rttsGroundChaserOf(pts, sb.z, prev);
    prev = g.idx;
    seq.push({ t: t, idx: g.idx, x: g.x, z: g.z, score: g.score, second: g.second });
  }
  return seq;
}
function rttsAirChaserOf(x, z) {
  let c = -1, minD = 1e18; const ds = [];
  for (let i = 0; i < 7; i++) {
    if (z > 46 && i < 4) continue;
    const f = S.fielders[i]; const d = Math.hypot(f.x - x, f.z - z);
    ds.push({ i: i, d: d });
    if (d < minD) { minD = d; c = i; }
  }
  if (c < 0) c = 5;
  ds.sort((a, b) => a.d - b.d);
  const second = ds.length > 1 ? ds[1].d : 1e9;
  return { idx: c, d: minD, second: second };
}
// 번트: 포수 rttsReachOnGround와 같은 도달 모델(rttsCatcherGroundReach)
function rttsCatcherReachSim(sh) {
  const b0 = sh.b; if (!b0) return null;
  const gs = groundSurface(b0.x, b0.z);
  const sb = { x: b0.x, y: 0.14, z: b0.z, vx: b0.vx * gs.bounce, vy: -Math.abs(b0.vy) * 0.42, vz: b0.vz * gs.bounce, backSpin: b0.backSpin, sideSpin: b0.sideSpin };
  let t = sh.t, guard = 0;
  while (t < 0.51 && guard++ < 200) { stepGroundBall(sb, 1 / 60); t += 1 / 60; }
  const c = S.rttsCat, step = 0.07, spd = (c.speed || 8.6) * careerStatMul("spd");
  for (let i = 0; i <= 45; i++) {
    const tt = i * step;
    const d = Math.hypot(sb.x - c.x, sb.z - c.z);
    if (d <= Math.max(0, tt - 0.12) * spd + 1.4) return { x: sb.x, z: sb.z, t: t + tt };
    stepGroundBall(sb, step);
    if (Math.hypot(sb.vx, sb.vz) < 0.6) break;
  }
  return null;
}
// startBattedBall의 predictHR(스핀 없는 근사 적분)도 홈런이라고 하면 찬스에서 제외 — willHR 배지/홈런이 섞이지 않게
function rttsShotNoSpinHr(exit, launch, spray) {
  const rad = Math.PI / 180, lr = launch * rad, sr = spray * rad;
  const bb = S.ball || {};
  let x = isFinite(bb.x) ? bb.x : 0, y = isFinite(bb.y) ? bb.y : 0.92, z = isFinite(bb.z) ? (bb.z < 0.1 ? PLATE_Z : bb.z) : PLATE_Z + 0.02;
  let vx = Math.sin(sr) * Math.cos(lr) * exit, vy = Math.sin(lr) * exit, vz = Math.cos(sr) * Math.cos(lr) * exit;
  const dt = 0.06, drag = Math.pow(0.75, dt);
  for (let i = 0; i < 85; i++) {
    vx *= drag; vz *= drag; vy += GRAV * 1.65 * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    const d = Math.hypot(x, z);
    if (d >= FENCE_DIST - 0.55 && z > 0 && Math.abs(Math.atan2(x, z)) <= Math.PI / 4 + 0.01) return y > fenceHeightAt(x, z);
    if (y <= 0.14) return false;
  }
  return false;
}
// 3차: 병살 피벗 타이밍 예측 — 피더 포구 시각·2루 송구 도착 vs 1루 주자(→2루)·타자(→1루) 도달 시각
function rttsPivotTiming(sh, fIdx) {
  const b0 = sh.b; if (!b0) return null;
  const f = S.fielders[fIdx]; if (!f) return null;
  const gs = groundSurface(b0.x, b0.z);
  const sb = { x: b0.x, y: 0.14, z: b0.z, vx: b0.vx * gs.bounce, vy: -Math.abs(b0.vy) * 0.42, vz: b0.vz * gs.bounce, backSpin: b0.backSpin, sideSpin: b0.sideSpin };
  let t = sh.t, guard = 0;
  const t0 = Math.max(0.52, sh.t);
  while (t < t0 && guard++ < 200) { stepGroundBall(sb, 1 / 60); t += 1 / 60; }
  const s2 = { x: sb.x, y: sb.y, z: sb.z, vx: sb.vx, vy: sb.vy, vz: sb.vz, backSpin: sb.backSpin, sideSpin: sb.sideSpin };
  const step = 0.07;
  const lateralInf = (fIdx === 1 || fIdx === 2);
  const zCap = fIdx < 4 ? f.hz + (lateralInf ? INFIELD_LATERAL_Z : INFIELD_CORNER_Z) : 1e9;
  let chosen = null, chosenK = 0;
  for (let k = 0; k <= 62; k++) {
    const p = { x: s2.x, z: s2.z, t: k * step };
    stepGroundBall(s2, step);
    if (fIdx < 4 && p.z > zCap) continue;
    const d = Math.hypot(p.x - f.hx, p.z - f.hz);
    const reach = Math.max(0, p.t - 0.18) * f.speed + 0.55;
    if (d <= reach) { chosen = p; chosenK = k; break; }
    if (Math.hypot(s2.x, s2.z) > FENCE_DIST - 0.8) break;
  }
  if (!chosen) return null;
  const tPick = t0 + chosenK * step + 0.04;
  const chaseDist = Math.hypot(chosen.x - f.hx, chosen.z - f.hz);
  const windup = chaseDist > 9.5 ? 0.42 : 0.34;             // beginThrow: RTTS 피벗 피더는 반 박자 빠른 피드
  const factor = chaseDist > 9.5 ? 0.92 : 0.96;
  const d2 = Math.hypot(chosen.x - BASE_POS[2].x, chosen.z - BASE_POS[2].z);
  const flight = Math.max(0.10, d2 / (31.5 * factor * 1.06));
  const tArr = tPick + windup + flight;
  const _rm = leagueRunMul();   // 4차: 리그별 AI 주자 속도(고교 ×0.92 · MLB ×1.05)
  const runnerEta = ((27.4 - 3.8) / 10.8 + 3.8 / (10.8 * 1.14)) / _rm;   // 1루→2루 (SPRINT_2B 10.8 + 슬라이딩 가속)
  const batterEta = 0.06 + Math.hypot(BASE_POS[1].x - BATTER_BOX.x, BASE_POS[1].z - BATTER_BOX.z) / (9.3 * _rm);
  const pivotThrow = 0.20 + 27.4 / (31.5 * 1.16 * 1.06);                  // 피벗 후 1루 송구 (선입력 0.16~즉시 0.24 윈드업 + 레이저)
  const ok = tPick <= 1.50 && tArr >= 1.05 && tArr <= runnerEta - 0.10 && tArr + pivotThrow <= batterEta - 0.01;
  return { ok: ok, tPick: tPick, tArr: tArr, runnerEta: runnerEta, batterEta: batterEta, pivotThrow: pivotThrow };
}
// 8차 후속: 내야 땅볼이 '처음부터 내가 잡을 수 있는지' — 바운드 직후부터 내 도달 모델로 첫 포획 지점을 찾는다.
//   (강한 원바운드 땅볼은 0.5초 무렵 이미 내 뒤로 지나가 0.5~1.02초 chaser 창만으로는 전부 탈락했음)
function rttsGroundReach(sh, ent) {
  const b0 = sh.b; if (!b0) return null;
  const gs = groundSurface(b0.x, b0.z);
  const sb = { x: b0.x, y: 0.14, z: b0.z, vx: b0.vx * gs.bounce, vy: -Math.abs(b0.vy) * 0.42, vz: b0.vz * gs.bounce, backSpin: b0.backSpin, sideSpin: b0.sideSpin };
  const spd = (ent.speed || 9.0) * careerStatMul("spd");
  let t = sh.t; let lastSpd = Math.hypot(sb.vx, sb.vz);
  for (let i = 0; i < 240; i++) {
    const d = Math.hypot(sb.x - ent.x, sb.z - ent.z);
    const reach = Math.max(0, t - 0.18) * spd + 1.3;
    lastSpd = Math.hypot(sb.vx, sb.vz);
    if (d <= reach) return { x: sb.x, z: sb.z, t: t, speed: lastSpd };
    stepGroundBall(sb, 1 / 60); t += 1 / 60;
    if (lastSpd < 0.5) break;
    if (Math.hypot(sb.x, sb.z) > FENCE_DIST - 1.0) break;
  }
  return null;
}
function rttsGroundPickSpeed(sh, ent) {
  const g = rttsGroundReach(sh, ent);
  if (g) return g.speed;
  const b0 = sh.b; if (!b0) return 0;
  const gs = groundSurface(b0.x, b0.z);
  const sb = { x: b0.x, y: 0.14, z: b0.z, vx: b0.vx * gs.bounce, vy: -Math.abs(b0.vy) * 0.42, vz: b0.vz * gs.bounce, backSpin: b0.backSpin, sideSpin: b0.sideSpin };
  let t = sh.t;
  for (let i = 0; i < 240; i++) {
    if (Math.hypot(sb.vx, sb.vz) < 0.5) break;
    stepGroundBall(sb, 1 / 60); t += 1 / 60;
  }
  return Math.hypot(sb.vx, sb.vz);
}
function rttsChanceAccept(exit, launch, spray, pos, meIdx, kind, ch) {
  const sh = rttsShotAir(exit, launch, spray);
  if (!sh || sh.fence || sh.hr) return false;
  if (Math.hypot(sh.x, sh.z) > FENCE_DIST - 9) return false;   // 펜스 직격·홈런 경계는 찬스에서 제외
  if (rttsShotNoSpinHr(exit, launch, spray)) return false;
  if (kind === "assist") {
    // 3차: 외야 보살 — 깊은 뜬공(태그업 조건: 3루 주자 catchDist≥66 · 2루 주자 catchDist≥76)이 내 구역으로
    if (launch < 19.5) return false;
    const dist = Math.hypot(sh.x, sh.z);
    const need = (ch && ch.dest === 3) ? 78.0 : 68.0;
    if (dist < need) return false;
    const ac = rttsAirChaserOf(sh.x, sh.z);
    if (ac.idx !== meIdx) return false;
    return ac.d <= 13.0 && ac.d + 1.2 <= ac.second;
  }
  if (kind === "pivot") {
    // 3차: 병살 피벗 — 창(0.5~1.02초) 내내 피더가 내야 추격자 + 피드 도착 전 주자 아웃 + 빠른 피벗으로 병살 가능
    const fIdx = (ch && ch.feeder != null) ? ch.feeder : -1;
    if (fIdx < 0 || fIdx === meIdx) return false;
    if (launch >= 8) return false;
    if (Math.hypot(sh.x, sh.z) > 26) return false;   // 내야 땅볼만 — 외야로 빠지거나 라이너로 공중 포구되지 않게
    const seq = rttsGroundChaserDyn(sh);
    if (!seq || !seq.length) return false;
    const f = S.fielders[fIdx];
    let ok = false;
    for (let k = 0; k < seq.length; k++) {
      const g = seq[k];
      if (g.t > 1.02) break;
      if (g.idx !== fIdx) return false;
      if (g.second - g.score < 0.02) return false;
      ok = true;
    }
    if (!ok) return false;
    if (Math.hypot(seq[0].x - f.hx, seq[0].z - f.hz) > 12.0) return false;
    const tm = rttsPivotTiming(sh, fIdx);
    return !!(tm && tm.ok);
  }
  if (pos === "C") {
    if (kind === "bunt") {
      if (launch >= 4 || sh.t > 0.55) return false;
      const g = rttsCatcherReachSim(sh);
      return !!g && Math.hypot(g.x, g.z - 0.26) <= 11.0 && Math.hypot(g.x - S.rttsCat.x, g.z - S.rttsCat.z) <= 9.5;
    }
    // 홈 근처 팝플라이: updateFieldersAI의 포수 chaser 조건(낙하점이 홈 반경 9.5m 안)을 넉넉히 만족
    return launch >= 34 && Math.hypot(sh.x, sh.z - 0.26) <= 8.6;
  }
  if (meIdx <= 3) {
    if (ch.kind === "texas") {
      // 20차: 텍사스 블룹 — 내야수 뒤쪽·내외야 사이에 떨어지는 느린 뜬공(뒤로 달려가 잡는 손맛). 기존 AI/수동 감속·포구 반경과 그대로 호환
      // 45차: "받기 어렵게" — 출발 위치에서 낙하점까지 5.5~12.8m(기존 4.6~11.5m) · 옆·뒤 범위 확대(dz≤둘18.0 · |dx|≤12.5) · 2번째 야수와의 여유도 축소(ac.d+0.3≤second)
      if (launch < 28 || launch > 52) return false;
      const rad = Math.hypot(sh.x, sh.z);
      if (rad > 46.0 || rad < 26) return false;                     // 내외야 사이(내야수가 뒤로 쫓을 수 있는 범위)
      if (sh.z > 44.0) return false;                                 // 46m 경계(외야수 추격 전환)와 여유 — 챠서가 내야수로 고정되게
      const ac = rttsAirChaserOf(sh.x, sh.z);
      if (ac.idx !== meIdx) return false;
      const me = S.fielders[meIdx];
      const dz = sh.z - me.hz, dx = sh.x - me.hx;
      if (dz < 1.0 || dz > 18.0) return false;                       // 내야수 뒤쪽
      if (Math.abs(dx) > 12.5) return false;
      // 45차: 출발 위치에서 낙하점까지 5.5~12.8m — 전력질주나 다이빙으로 쫓아가야 닿는 아슬아슬한 원거리 뜬공만
      const d0 = Math.hypot(sh.x - me.x, sh.z - me.z);
      if (d0 < 5.5 || d0 > 12.8) return false;
      return ac.d <= 13.2 && ac.d + 0.3 <= ac.second;
    }
    if (launch >= 8) {
      const ac = rttsAirChaserOf(sh.x, sh.z);
      if (ac.idx !== meIdx) return false;
      return ac.d <= 7.5 && ac.d + 0.8 <= ac.second;
    }
    const me = S.fielders[meIdx];
    // 8차 후속: 강한 원바운드 땅볼은 0.5초 무렵 이미 내 뒤로 지나가 chaser가 외야수로 넘어간다 —
    //   '바운드 직후부터 내가 잡을 수 있는 첫 지점'으로 판정해 강한 바운드·옆으로 빠지는 땅볼도 내 찬스로 인정한다.
    const gp = rttsGroundReach(sh, me);
    if (!gp) return false;
    if (gp.t > (ch.weak ? 2.4 : 1.25)) return false;   // 느린 땅볼(ch.weak, ~6%)만 늦게 잡히는 것 허용
    if (Math.hypot(gp.x - me.x, gp.z - me.z) > 10.5) return false;
    // 8차 후속: 수비수 앞에서 힘없이 멈추는 약한 땅볼 제외 — 내가 잡는 지점의 타구 수평 속도가 11 m/s 이상이어야 한다 (ch.weak ~6%만 허용)
    if (!ch.weak && gp.speed < 11.0) return false;
    return true;
  }
  // 외야수: 낙하점이 내 구역이고 다른 야수보다 확실히 가까워야 한다
  const ac = rttsAirChaserOf(sh.x, sh.z);
  if (ac.idx !== meIdx) return false;
  return ac.d <= 13.0 && ac.d + 1.2 <= ac.second;
}
function rttsChanceBall(ch) {
  const pos = S.rttsPos, meIdx = rttsMyIdx();
  const j = () => (Math.random() * 2 - 1);
  const ang = RTTS_BASE_ANGLE[pos] || 0;
  let mk;
  if (pos === "C") {
    if (ch.kind === "bunt") mk = () => ({ exit: 6.0 + Math.random() * 5.0, launch: -18 + Math.random() * 10, spray: j() * 40 });
    else mk = () => ({ exit: 10 + Math.random() * 10, launch: 50 + Math.random() * 20, spray: j() * 40 });
  } else if (meIdx <= 3) {
    if (ch.kind === "pivot") {
      if (ch.feeder == null) ch.feeder = pos === "SS" ? 1 : (Math.random() < 0.5 ? 2 : 3);
      const fh = S.fielders[ch.feeder];
      const fAng = Math.atan2(fh.hx, fh.hz) * 180 / Math.PI;
      mk = () => ({ exit: 35 + Math.random() * 9, launch: -8 + Math.random() * 10, spray: fAng + j() * 10 });
    } else if (ch.weak) {
      // 8차 후속: 드물게 나오는 느린 내야안타성 약한 땅볼(~6%) — 수비수 앞에서 힘없이 죽는 공은 여기서만
      mk = () => ({ exit: 24 + Math.random() * 8, launch: -11 + Math.random() * 10, spray: ang + j() * 12 });
    } else if (ch.kind === "hard") {
      // 8차 후속: 강한 하드 찹퍼 — 음의 발사각(-18°~-8°)으로 바닥을 강하게 때려 높게 튀는 원바운드(표시 115~155 km/h), 좌우로 넓게 빠지는 코스
      mk = () => ({ exit: 45 + Math.random() * 16, launch: -18 + Math.random() * 10, spray: clamp(ang + j() * 24, -42, 42) });
    } else if (ch.kind === "texas") {
      // 20차: 텍사스 블룹 — 똑 떨어지는 느린 뜬공(실제 타구 시작 z≈0.5 기준: SS/2B exit 32~36.2 → 낙하 z 38~46 · 3B exit 28~32.6 → z 24~31)
      // 45차: 옆·뒤로 더 넓게(±10° · launch 33~46) — rttsChanceAccept 의 5.5~12.8m 안에 드는 아슬아슬한 원거리 뜬공만 채택된다
      if (pos === "3B") mk = () => ({ exit: 28 + Math.random() * 4.6, launch: 33 + Math.random() * 13, spray: clamp(ang + j() * 10, -45, 45) });
      else mk = () => ({ exit: 32 + Math.random() * 4.2, launch: 33 + Math.random() * 13, spray: clamp(ang + j() * 10, -45, 45) });
    } else if (ch.kind === "liner") mk = () => ({ exit: 30 + Math.random() * 12, launch: 3 + Math.random() * 12, spray: clamp(ang + j() * 20, -42, 42) });
    else if (ch.kind === "pop") mk = () => ({ exit: 26 + Math.random() * 10, launch: 47 + Math.random() * 15, spray: ang + j() * 14 });
    // ground / dp: 하드 원바운드 땅볼 — 음의 발사각(-16°~-2°) + 출구속도 33~46 m/s(표시 95~132 km/h), 3-유간·유-2간·선상까지 좌우로 넓게
    else mk = () => ({ exit: 39 + Math.random() * 14, launch: -16 + Math.random() * 14, spray: clamp(ang + j() * 26, -42, 42) });
  } else {
    if (ch.kind === "assist") {
      const d3 = ch.dest === 3;
      mk = () => d3
        ? ({ exit: 49.5 + Math.random() * 2.2, launch: 22 + Math.random() * 12, spray: ang + j() * (pos === "CF" ? 12 : 8) })
        : ({ exit: 44.5 + Math.random() * 6.5, launch: 22 + Math.random() * 12, spray: ang + j() * (pos === "CF" ? 12 : 8) });
    }
    else if (ch.kind === "gap") mk = () => ({ exit: 43 + Math.random() * 9, launch: 15 + Math.random() * 11, spray: ang + j() * 18 });
    else if (ch.kind === "dive") mk = () => ({ exit: 40 + Math.random() * 10, launch: 12 + Math.random() * 14, spray: ang + j() * 16 });
    else if (ch.kind === "deep") mk = () => ({ exit: 44 + Math.random() * 9, launch: 27 + Math.random() * 9, spray: ang + j() * 10 });
    else mk = () => ({ exit: 42 + Math.random() * 8, launch: 24 + Math.random() * 9, spray: ang + j() * 9 });
  }
  const tries = (ch.kind === "assist" || ch.kind === "pivot") ? 220 : (ch.kind === "texas" ? 320 : 70);   // 24차: texas 거리 제한으로 후보가 줄어 160→280 · 45차 5.5~12.8m 로 넓히며 320
  const _pm = leaguePowerMul();   // 4차: 리그별 AI 타자 파워 — 도달 판정도 같은 출구속도로
  for (let n = 0; n < tries; n++) {
    const c = mk();
    c.exit *= _pm;
    // 24차: 텍사스 블룹은 리그 파워 배율로 낙하 거리가 흔들리지 않게 보정 — 모든 리그에서 출발 5.5~12.8m 유지
    if (ch.kind === "texas") c.exit /= _pm;
    if (rttsChanceAccept(c.exit, c.launch, c.spray, pos, meIdx, ch.kind, ch)) return c;
  }
  return null;
}
// 찬스 타석: AI 타자가 반드시 공을 맞춰 내 구역으로 보낸다(도루 찬스는 타자가 지켜본다) — 투수 모드·일반 타석은 원래 decideAiBatter 결과 그대로
function rttsChanceOverridePlan() {
  if (S.mode !== "rtts" || !S.rttsChance) return;
  const ch = S.rttsChance;
  if (ch.kind === "steal") S.aiPlan = { swing: false, inZ: inZone(S.pitchInfo.px, S.pitchInfo.py), borderDist: 0 };
  else S.aiPlan = { swing: true, contact: true, foul: false, q: 0.55 + Math.random() * 0.2, inZ: true };
}

// ── 포수(C) 도루 저지: 투구가 투수 손을 떠난 순간 주자가 스타트 → 미트 포구 → 2루/3루 원터치 송구 → 아웃/세이프 ──
function rttsStealBegin() {
  const ch = S.rttsChance; if (!ch || ch.kind !== "steal") return;
  const from = ch.from, base = ch.base;
  const runner = (S.runners || []).find((r) => !r.isBatter && (r.cur === from || r.orig === from) && (r.state === "hold" || r.state === "lead"));
  if (!runner) { S.rttsChance = null; return; }
  const lead = leadPoint(from);
  const tp = basePos(base);
  runner.x = lead.x; runner.z = lead.z; runner.cur = from; runner.orig = from; runner.dest = base; runner.state = "run"; runner.delay = 0;
  runner.slideOn = false; runner.slideWp = null; runner.runPh = 0; runner.speed = (8.06 + Math.random() * 0.8) * leagueRunMul();
  const dist = Math.hypot(tp.x - runner.x, tp.z - runner.z);
  S.rttsSteal = {
    from: from, base: base, runner: runner, phase: "run", t: 0,
    x0: runner.x, z0: runner.z, tx: tp.x, tz: tp.z, dist: dist,
    spd: runner.speed, eta: dist / runner.speed,
    verdict: null, throwBase: 0, windupDur: 0.50, anim: 0,
    bx: runner.x, by: 1, bz: runner.z, ballShow: false,
    flightT: 0, flightDur: 0, vx: 0, vy: 0, vz: 0, arrivedT: null,
    result: null, afterT: 0, safeT: 0, coverIdx: base === 2 ? 1 : 3, coverReady: false
  };
  S.rttsChance = null; S.rttsPending = 0; S.rttsPendingUntil = 0;
  rttsShowToast("도루! " + baseName(base) + "로 뛴다!", "gold");
  showCallout("도루!", baseName(base) + " 도루 시도!", "#ffd166", 620);
  playSound("whoosh"); buzz(18);
}
function rttsStealCatHand() {
  const cat = RIGS.catcher;
  if (cat && cat._handW) return cat._handW;
  return { x: 0.22, y: 1.52, z: CATCHER_Z + 0.34 };
}
function rttsStealCatGlove() {
  const cat = RIGS.catcher;
  if (cat && cat._gloveW) return cat._gloveW;
  return { x: 0.0, y: 0.92, z: CATCHER_Z + 0.5 };
}
function rttsStealThrowInput(base) {
  const st = S.rttsSteal; if (!st) return;
  if (st.phase === "run") {
    S.rttsPending = base; S.rttsPendingUntil = S.t + 2.2;
    playSound("tick"); buzz(8);
    rttsShowToast("송구 예약 → " + baseName(base), "gold");
    return;
  }
  if (st.phase === "ready") rttsStealStartThrow(base);
}
function rttsStealStartThrow(base) {
  const st = S.rttsSteal; if (!st || st.phase !== "ready") return;
  st.phase = "windup"; st.throwBase = base; st.anim = 0; st.windupDur = 0.50;
  const tp = basePos(base);
  st.throwYaw = Math.atan2(tp.x - 0, tp.z - CATCHER_Z);
  S.throwAnim = 0;
  const gl0 = rttsStealCatGlove();
  st.bx = gl0.x; st.by = gl0.y; st.bz = gl0.z + 0.06;
  st.ballShow = true;
  rttsShowToast("송구 → " + baseName(base), "gold");
  playSound("throw"); buzz(14);
}
function rttsStealRelease() {
  const st = S.rttsSteal; if (!st) return;
  const tp = basePos(st.throwBase);
  const hd = rttsStealCatHand();
  st.bx = hd.x; st.by = Math.max(1.25, hd.y); st.bz = hd.z + 0.05;
  const dx = tp.x - st.bx, dz = tp.z - st.bz; const dist = Math.hypot(dx, dz);
  const ft = Math.max(0.12, dist / (33.2 * careerStatMul("arm")));   // 5차: 커리어 어깨
  st.flightDur = ft; st.flightT = 0;
  st.vx = dx / ft; st.vz = dz / ft; st.vy = (1.02 - st.by - 0.5 * GRAV * ft * ft) / ft;
  st.phase = "throw";
  S.throwAnim = 0;
  if (S.mitt) S.mitt.hold = false;
  S.ball.visible = true; S.ball.trail = [];
  S.ball.x = st.bx; S.ball.y = st.by; S.ball.z = st.bz;
  playSound("whoosh");
}
function rttsStealArrive() {
  const st = S.rttsSteal; if (!st) return;
  const tb = st.throwBase, r = st.runner;
  const correct = tb === st.base;
  const rf = tb === 1 ? S.fielders[0] : (tb === 3 ? S.fielders[3] : (tb === 2 ? S.fielders[1] : null));
  if (rf) {
    rf.receiveT = 0.62; rf.receiveYaw = Math.atan2(0 - rf.x, CATCHER_Z - rf.z);
    rf.postGazeT = 1.05; rf.postGazeSrc = { x: 0, z: CATCHER_Z };
  }
  S.ball.visible = false; S.ball.trail = [];
  if (correct) {
    if (r && r.state === "run") rttsStealOutcome("out", false);
    else rttsStealOutcome("safe", false);
  } else rttsStealOutcome("safe", true);
}
function rttsStealOutcome(res, wrong) {
  const st = S.rttsSteal; if (!st || st.result) return;
  st.result = res; st.phase = "after"; st.afterT = 0; st.ballShow = false;
  const r = st.runner;
  rttsStat("chances");
  if (res === "out") {
    if (r) { r.state = "out"; r.outAt = st.base; r.outT = 0; r.dest = st.base; }
    S.outs++;
    S.shake = Math.max(S.shake, 3.6); buzz([22, 18, 34]); hitStop = Math.max(hitStop, 0.02);
    showCallout("도루 저지!", baseName(st.base) + " 송구 아웃!", "#ff6b6b", 950);
    rttsShowToast("도루 저지! 아웃!", "gold");
    commSay(commPick([`도루 저지! 포수가 ${baseName(st.base)}로 총알 송구! ${commBatter()} 아웃! ${S.outs}아웃.`, `잡았다! ${baseName(st.base)} 송구로 도루 시도 아웃! ${S.outs}아웃.`]), "out");
    playSound("out");
    if (S.rttsStats) S.rttsStats.stealsCaught = (S.rttsStats.stealsCaught || 0) + 1;
  } else {
    S.shake = Math.max(S.shake, 1.4);
    showCallout("세이프!", wrong ? "다른 베이스로 송구!" : baseName(st.base) + " 도루 성공", "#4ade80", 850);
    rttsShowToast(wrong ? "세이프! 도루 허용" : "세이프! 도루 성공", "red");
    commSay(wrong ? `세이프! 송구가 빗나가며 ${commBatter()} 도루 성공.` : `세이프! ${commBatter()}, ${baseName(st.base)} 도루에 성공합니다.`, "hit");
    playSound("safe");
  }
  updateHUD();
}
function rttsStealFinish() {
  const st = S.rttsSteal; if (!st) return;
  const res = st.result || "safe";
  const v = st.verdict || { type: "ball" };
  S.rttsSteal = null; S.rttsPending = 0; S.rttsPendingUntil = 0;
  if (S.mitt) S.mitt.hold = false;
  S.mitt = null;
  S.ball.visible = false; S.ball.trail = []; S.ball.vx = 0; S.ball.vy = 0; S.ball.vz = 0;
  S.throwAnim = 0;
  const nb = [!!S.bases[0], !!S.bases[1], !!S.bases[2]];
  nb[st.from - 1] = false;
  if (res === "safe") nb[st.base - 1] = true;
  S.bases = nb;
  const cf = S.fielders[st.coverIdx];
  if (cf) { cf.x = cf.hx; cf.z = cf.hz; cf.tx = cf.hx; cf.tz = cf.hz; cf.vx = 0; cf.vz = 0; cf.receiveT = 0; cf.postGazeT = 0; cf._coverSprint = false; }
  syncRunnersFromBases();
  updateHUD();
  // 일시정지·모드 변경으로 판정이 바뀌지 않게 현재 phase를 확인하고 이어 간다 (phase는 아직 "play")
  if (S.outs >= 3) {
    S.phase = "dead"; S.balls = 0; S.strikes = 0;
    after(1.15, () => { if (S.phase === "dead") afterPlay(); });
  } else if (v.type === "strike") {
    after(0.30, () => { if (S.phase === "play" && !S.rttsSteal) resolveStrike(v.title || "스트라이크!", v.sub || null); });
  } else {
    after(0.30, () => { if (S.phase === "play" && !S.rttsSteal) resolveBall(); });
  }
}
function rttsStealAbort() {
  const st = S.rttsSteal; if (!st) return;
  if (st.result == null) { st.result = "safe"; }
  rttsStealFinish();
}
function rttsStealOnCatch(mt, v) {
  const st = S.rttsSteal; if (!st) return;
  if (S.mitt) S.mitt.hold = true;
  S.ball.trail = [];
  st.verdict = { type: v, title: (mt && mt.vTitle) ? mt.vTitle : null, sub: (mt && mt.vSub) ? mt.vSub : null };
  if (st.phase === "run") {
    st.phase = "ready"; st.safeT = 0;
    S.play = null; S.phase = "play";   // 수비 컨트롤 구간(필더 고정 · rttsStealTick이 직접 굴린다)
    rttsShowToast("도루! " + baseName(st.base) + " 송구!", "gold");
    updateHUD();
  }
  if (S.rttsPending && S.t <= S.rttsPendingUntil) {
    const base = S.rttsPending; S.rttsPending = 0;
    rttsStealStartThrow(base);
  }
}
function rttsStealTick(dt) {
  const st = S.rttsSteal; if (!st) return;
  st.t += dt;
  const r = st.runner;
  if (r && r.state === "run") {
    const dx = st.tx - r.x, dz = st.tz - r.z; const d = Math.hypot(dx, dz); const step = st.spd * dt;
    if (d <= step || d < 0.04) { r.x = st.tx; r.z = st.tz; r.cur = st.base; r.dest = st.base; r.state = "hold"; st.arrivedT = st.t; }
    else { r.x += dx / d * step; r.z += dz / d * step; }
  }
  const cf = S.fielders[st.coverIdx];
  if (cf && !st.coverReady) {
    const dx = st.tx - cf.x, dz = st.tz - cf.z, d = Math.hypot(dx, dz);
    if (d <= 0.3) { cf.x = st.tx; cf.z = st.tz; st.coverReady = true; cf.vx = 0; cf.vz = 0; }
    else { const step = Math.min(d, 9.4 * dt); cf.x += dx / d * step; cf.z += dz / d * step; }
    cf.tx = st.tx; cf.tz = st.tz; cf.runPh = (cf.runPh || 0) + dt * 12.5;
  }
  if (cf && st.coverReady && (st.phase === "ready" || st.phase === "windup" || st.phase === "throw")) {
    cf.receiveYaw = Math.atan2(0 - cf.x, CATCHER_Z - cf.z);
    cf.receiveT = Math.max(cf.receiveT || 0, 0.25);
  }
  if (st.phase === "ready") {
    const gl = rttsStealCatGlove();
    st.bx = gl.x; st.by = gl.y; st.bz = gl.z + 0.065;
    st.ballShow = true;
    if (st.arrivedT != null) { st.safeT += dt; if (st.safeT > 0.28) rttsStealOutcome("safe", false); }
  } else if (st.phase === "windup") {
    st.anim += dt / st.windupDur;
    S.throwAnim = clamp(st.anim, 0, 1.02);
    const gl = rttsStealCatGlove(), hd = rttsStealCatHand();
    const k = clamp((st.anim - 0.22) / 0.3, 0, 1);
    st.bx = lerp(gl.x, hd.x, k); st.by = lerp(gl.y, hd.y, k); st.bz = lerp(gl.z, hd.z, k);
    st.ballShow = true;
    if (st.anim >= 1) rttsStealRelease();
  } else if (st.phase === "throw") {
    st.flightT += dt;
    S.ball.vy += GRAV * dt;
    st.bx += st.vx * dt; st.by += st.vy * dt; st.bz += st.vz * dt;
    st.ballShow = true;
    S.ball.visible = true; S.ball.x = st.bx; S.ball.y = st.by; S.ball.z = st.bz;
    S.ball.trail.push({ x: st.bx, y: st.by, z: st.bz }); if (S.ball.trail.length > 12) S.ball.trail.shift();
    const tx = basePos(st.throwBase);
    const d = Math.hypot(st.bx - tx.x, st.bz - tx.z);
    if (d < 1.5 || st.by < 0.22 || st.flightT > 2.4) rttsStealArrive();
  } else if (st.phase === "after") {
    st.afterT += dt;
    if (st.result === "out" && cf && cf._gloveW) { st.bx = cf._gloveW.x; st.by = cf._gloveW.y; st.bz = cf._gloveW.z; st.ballShow = true; }
    else st.ballShow = false;
    if (st.afterT >= 1.25) rttsStealFinish();
  }
}
// ── 다이빙 후 기상(get-up): 실제 야구 템포로 일어선다 ──
//   기존 0.34초(순간이동처럼 튐) → 기본 0.96초 (수비력 fld 연동: 저스텟 ≈1.10초 · 60 → 0.96초 · 고스텟 ≈0.85초)
//   기상 중에는 이동(조이스틱)을 묶고, 송구 버튼은 선입력 버퍼로 받아 기상이 끝나면 던진다.
const RTTS_GETUP_BASE = 0.96, RTTS_GETUP_MIN = 0.85, RTTS_GETUP_MAX = 1.10;
function rttsGetupDur() { return clamp(RTTS_GETUP_BASE / careerStatMul("fld"), RTTS_GETUP_MIN, RTTS_GETUP_MAX); }
function rttsBeginGetup(ent) {
  if (!ent) return;
  // 13차: 다이빙 도중에 공을 잡아 기상이 시작되면 그 순간의 다이빙 포즈 진행도(dp0)를 기억 —
  //   기상 첫 프레임이 무릎 자세(1.0)로 뚝 튀지 않고 남은 슬라이드에서 이어 일어선다. (다이빙을 끝냈으면 1.0)
  ent._rttsGetDp0 = (ent.diveT > 0 && ent.diveDur > 0) ? clamp(1 - ent.diveT / ent.diveDur, 0, 1) : 1.0;
  ent.diveT = 0;
  ent._rttsGetUpDur = rttsGetupDur();
  ent._rttsGetUp = ent._rttsGetUpDur;
  ent.vx = 0; ent.vz = 0; ent._rttsMove = false;
  S.rttsDiveCd = Math.max(S.rttsDiveCd || 0, S.t + ent._rttsGetUpDur);
}
// 13차: 기상 중 다이빙 포즈 진행도 — 다이빙을 끝냈으면(1.0) 1.0→1.35(기립), 도중 포구(dp0<1)면 남은 슬라이드→무릎(1.0)→기립(1.35)
function rttsGetupDp(ent, guIn) {
  const dur = ent._rttsGetUpDur || 0.96;
  const gu = guIn != null ? guIn : (1 - clamp((ent._rttsGetUp || 0) / dur, 0, 1));
  const ge = gu * gu * (3 - 2 * gu);
  const dp0 = (ent._rttsGetDp0 != null) ? ent._rttsGetDp0 : 1.0;
  if (dp0 >= 0.999) return 1.0 + ge * 0.35;
  const g1 = smooth(0, 0.62, gu);      // 남은 다이빙(슬라이드·스키드) → 무릎 기립(1.0)
  const g2 = smooth(0.55, 1.0, gu);    // 1.0 → 1.35 (선 자세)
  return dp0 + (1.0 - dp0) * g1 + 0.35 * g2;
}
// 50차: '앉아서 송구(무릎 송구)' 해금을 수비(fld) 스텟으로 — 점프 스로우와 동일 규칙(§ throw-styles.js)
//   fld < 75 잠김(일어서서 기본기 송구) · 75~84 해금 Lv.1(기존 무릎 송구 그대로) · 85~99 마스터 Lv.2(강한 무릎 송구 릴리스)
//   · 비커리어(!S.careerOn)는 항상 0(기존과 동일) → careerOn 필수.
function rttsKneelThrowTier() {
  if (!(typeof S !== "undefined" && S.careerOn && S.career && S.career.stats)) return 0;
  const fldTier = (typeof specialThrowFldTier === "function") ? specialThrowFldTier(S.career.stats.fld) : 0;
  const sk = !!(S.career.kneelThrowUnlocked || (S.career.skills && S.career.skills.kneelThrowUnlocked));   // 85차(v0.82): 스킬 트리 「앉아서 송구」 노드(d_kneel) 해금 시 수비 스텟과 무관하게 Lv.1 이상
  return sk ? Math.max(1, fldTier) : fldTier;
}
function rttsKneelThrowSkill() { return rttsKneelThrowTier() >= 1; }
// 기상이 끝난 순간: 기상 중 눌러 둔 송구(선입력)가 있으면 이제 던진다
function rttsFinishGetup(ent) {
  const play = S.play;
  if (!play || play.ended || play.kind !== "hit") { S.rttsPending = 0; return; }
  const my = rttsMyIdx();
  if (play.holder !== my) return;
  if (S.rttsPending && S.t <= S.rttsPendingUntil) {
    const base = S.rttsPending; S.rttsPending = 0;
    // 13차: 기상이 끝난 순간 바로 송구 윈드업 — 기상이 마무리된 자세(공중 포구=wait_catch / 땅볼 포구=ready)에서
    //   가슴 gather→송구로 자연스럽게 잇는 전용 전환(fromGetup). 기상 시간(0.83~1.08초)은 그대로다.
    //   (예전엔 0.12초 땅볼 scoop을 다시 재생하거나 0.28초 만에 150° 돌아 몸이 뚝 튀었다.)
    //   50차: 커리어 내 선수 수비(fld) 75+ 해금 시(rttsKneelThrowSkill) 빨리 누른 송구를 무릎/앉은 송구(throw_seated 계열)로 잇는다
    const getupReady = !(play.stage === "air");   // 14차: 공중 포구(caught)도 이제 기상이 가슴 높이 ready로 끝난다 — 하늘로 든 wait_catch는 공이 아직 공중(air)일 때만
    const kneelHook = rttsKneelThrowSkill();
    // 39차 긴급 수정: 기상이 끝난 순간 눌러 둔 예약 송구도 정밀 송구 ON 이면 정밀 송구(일어선 자세에서 조준 시작)로 진입
    if (rttsPreciseThrowEnabled() && !(play.rttsPivot && play.rttsPivot.received)) {
      if (rttsAimBegin(base, play.stage === "caught", false, { getupReady: getupReady })) return;
    }
    rttsStartThrow(my, base, { fromAir: play.stage === "caught", ground: false, prebuffered: true, fromGetup: true, getupReady: getupReady, kneelThrow: kneelHook, pivot: !!(play.rttsPivot && play.rttsPivot.received) });
  } else if (S.rttsPending && S.t > S.rttsPendingUntil) S.rttsPending = 0;
}
// 다이빙이 끝난 내 선수의 기상(get-up) 전환: dive 포즈 1.00(무릎) → 1.35(기립)를 기상 시간에 걸쳐 ease-in-out 으로 이어 준다
function rttsDiveRecoverTick(dt) {
  const ent = rttsEntity(); if (!ent) return;
  if (ent.diveT > 0) { S.rttsWasDiving = true; return; }
  if (S.rttsWasDiving) {
    S.rttsWasDiving = false;
    // 공중 다이빙 캐치(RTTS 내 선수)는 onCatch에서 _diveRecover = 1 로 AI용 회복 분기를 끄고, 여기서 같은 기상 타이머를 시작한다
    // 30차: 기상 중 정밀 송구 조준(S.rttsAim.fromGetup)은 rttsAimTick 이 실시간으로 기상을 진행하므로 여기서 다시 시작하지 않는다
    if (!(S.rttsAim && S.rttsAim.fromGetup) && !(ent._diveRecover != null && ent._diveRecover < 1) && !((ent._rttsGetUp || 0) > 0) && !(S.play && S.play.kneelThrow)) rttsBeginGetup(ent);   // 13차: 다이빙 도중 포구로 이미 기상이 시작됐으면(dp0 보존) 다시 시작하지 않는다 · 18차: 앉아서 송구(무릎 송구) 중이면 기상 시작 금지
  }
  if (S.rttsAim && S.rttsAim.fromGetup) return;   // 30차: 기상 중 정밀 송구 조준 중에는 rttsAimTick(실시간 rawDt)이 기상 타이머를 진행
  if (ent._rttsGetUp > 0) {
    ent._rttsGetUp = Math.max(0, ent._rttsGetUp - dt);
    if (ent._rttsGetUp <= 0) rttsFinishGetup(ent);
  }
}
// 포수(내 선수) 도루 저지 송구 포즈 — syncCatcherAndUmp에서 호출
function rttsStealCatcherPose(now, dtc, cat) {
  const st = S.rttsSteal; if (!st) return false;
  if (st.phase !== "windup" && st.phase !== "throw" && st.phase !== "after") return false;
  const tp = basePos(st.base);
  const destYaw = Math.atan2(tp.x - 0, tp.z - CATCHER_Z);
  let yaw = destYaw, armVal = 1.0;
  if (st.phase === "windup") {
    const tu = clamp(st.anim / 0.82, 0, 1); const te = tu * tu * (3 - 2 * tu);
    yaw = destYaw * te;
    armVal = clamp(st.anim, 0, 1);
  } else {
    // 59차: 릴리스 직후 팔로우스루 방향 수정 — 기존엔 릴리스 순간 armVal 이 곧바로 1.35(팔로우스루 끝)로 튀었다가 0.34초 동안 1.0 으로 되감겨
    //   릴리스 프레임에 1프레임 스냅 + 역재생이 보였다. 이제 윈드업 끝(arm=1.0)에서 이어 0.34초 동안 1.0→1.35 로 자연스럽게 팔로우스루한다.
    const fk = clamp((st.flightT || 0) / 0.34, 0, 1);
    armVal = 1.0 + fk * 0.35;
  }
  cat.root.position.set(0, 0, CATCHER_Z);
  cat.root.rotation.set(0, yaw, 0);
  poseFielder(cat, "throw", { arm: armVal, now: now, dt: dtc, seed: 5.3, infield: true, gaze: 0, windupDur: st.windupDur || 0.5 });
  if (cat.handLocalL) { rigWorld(cat, cat.handLocalL[0], cat.handLocalL[1], cat.handLocalL[2], _V7); cat._gloveW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
  if (cat.handLocalR) { rigWorld(cat, cat.handLocalR[0], cat.handLocalR[1], cat.handLocalR[2], _V7); cat._handW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
  return true;
}
// 버튼 눌림 즉각 피드백(짧은 눌림 scale)
function rttsBtnPressFx(el) {
  if (!el || !el.classList) return;
  el.classList.add("press");
  try { clearTimeout(el._pressT); el._pressT = setTimeout(() => { try { el.classList.remove("press"); } catch (e) {} }, 120); } catch (e) {}
}
