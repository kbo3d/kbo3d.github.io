/**
 * engine/game-loop.js — 이닝/경기 종료 처리와 메인 tick
 *   · simHalfRuns/simHalfHits/finishHalf/afterPlay/finishGame — 이닝·경기 마감(하이라이트 경기 훅 포함)
 *   · tick(dt) — 매 프레임 게임 상태 진행(투구·타구·플레이·주자·타이머)
 * · 의존성: engine/gameplay-sim.js, engine/fielding-play.js, engine/core-scene.js(updateScoreboard3D), ui/hud-comm.js.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Inning / game completion
// ─────────────────────────────────────────────────────────────
function simHalfRuns() {
  const r = Math.random();
  if (r < 0.53) return 0;
  if (r < 0.83) return 1;
  if (r < 0.96) return 2;
  if (r < 0.995) return 3;
  return 4;
}
function simHalfHits(runs) {
  let h = Math.max(0, runs) + Math.floor(Math.random() * 2);
  if (runs === 0) h = Math.random() < 0.55 ? Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3);
  return h;
}

function finishHalf() {
  if (S.phase === "over") return;
  if (hlOn()) { hlFinishHalf(); return; }   // 7차: 커리어 하이라이트 경기 — 초/말 교대·9이닝 종료
  if (hlPitchOn() && typeof hlpFinishHalf === "function") { hlpFinishHalf(); return; }   // 75차: 커리어 투수 하이라이트 — 양 팀 공격 교대·9이닝 종료
  const bt = battingTeam();
  S.lineScore[bt][S.inning - 1] = S.runsThisInning[bt];
  S.phase = "break";
  setCameraView(false);
  S.ball.visible = false;
  updateHUD();
  if (S.mode === "bat") {
    // bottom half just finished (user batting)
    if (S.inning >= MAX_INNINGS) {
      if (S.runs.home > S.runs.away) { finishGame("win"); return; }
      if (S.runs.home < S.runs.away) { finishGame("loss"); return; }
      if (S.inning >= MAX_EXTRA_INNINGS) { finishGame("draw"); return; }
    }
    S.inning++;
    const oppRuns = simHalfRuns();
    S.runs.away += oppRuns;
    S.lineScore.away[S.inning - 1] = oppRuns;
    S.hits.away += simHalfHits(oppRuns);
    S.half = "bottom";
    showBanner(`${S.inning}회초 수비`, oppRuns === 0 ? `${TEAMS.away.name} 무득점!` : `${TEAMS.away.name} ${oppRuns}점`, 1300);
    commSay(`${S.inning}회초 ${TEAMS.away.kor} 공격 · ${oppRuns === 0 ? "무득점" : oppRuns + "점"}! (${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name})`, "info", { half: "top", batter: "" });
    updateHUD();
    after(1.5, () => { if (S.phase === "break") { beginHalf(false); showCallout(`${S.inning}회말 공격`, TEAMS.home.name, "#ffd166", 700); } });
  } else {
    // top half just finished (user pitching)
    if (S.inning >= MAX_INNINGS) {
      if (S.runs.home > S.runs.away) { finishGame("win"); return; }
      if (S.inning >= MAX_EXTRA_INNINGS && S.runs.away > S.runs.home) { finishGame("loss"); return; }
    }
    // home team's bottom half (simulated)
    const homeRuns = simHalfRuns();
    S.runs.home += homeRuns;
    S.lineScore.home[S.inning - 1] = homeRuns;
    S.hits.home += simHalfHits(homeRuns);
    showBanner(`${S.inning}회말 공격`, homeRuns === 0 ? `${TEAMS.home.name} 무득점` : `${TEAMS.home.name} ${homeRuns}점!`, 1300);
    commSay(`${S.inning}회말 ${TEAMS.home.kor} 공격 · ${homeRuns === 0 ? "무득점" : homeRuns + "점"}! (${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name})`, "info", { half: "bottom", batter: "" });
    updateHUD();
    // 3차: RTTS 이닝 종료 — '오늘의 수비 성적' 카드를 잠깐 띄운다(배너·콜아웃은 카드 뒤로 가려짐)
    if (S.mode === "rtts" && !(S.careerOn && S.career && S.career.pos === "P")) {
      rttsShowCard(true);
      after(1.30, () => { if (S.phase === "break" && S.mode === "rtts") rttsShowCard(false); });
    }
    let nextFn = null;
    if (S.inning >= MAX_INNINGS) {
      if (S.runs.home > S.runs.away) nextFn = () => finishGame("win");
      else if (S.runs.home < S.runs.away) nextFn = () => finishGame("loss");
      else if (S.inning >= MAX_EXTRA_INNINGS) nextFn = () => finishGame("draw");
      else { S.inning++; nextFn = () => beginHalf(false); }
    } else {
      S.inning++;
      nextFn = () => beginHalf(false);
    }
    after(1.5, () => { if (S.phase === "break") { if (S.mode === "rtts") rttsShowCard(false); nextFn(); } });
  }
}

function afterPlay() {
  if (S.phase === "over") return;
  retirePitchMarks();   // 21차: 타석 종료 → 이번 타석 ABS 자국을 직전 타석 잔상으로 보존(다음 타자 첫 투구 전까지)
  if (hlBatOn()) hlExitBatting();   // 7차: 내 타석 종료 → 수비/시뮬 흐름(RTTS)으로 복귀
  if (hlPitchOn() && typeof hlpRecordDirect === "function") hlpRecordDirect();   // 75차: 직접 투구 타석 결과를 내 투구 기록에 합산
  const bt = battingTeam();
  // 31차: 퇴장 연출용 — 직전 타자 정보 + 이번 플레이에서 아웃이 났는지 기록 (투수 모드)
  // 71차: RTTS 투수(isRttsP)도 같은 투수 시점이라 직전 타자 퇴장 → 새 타자 입장 연출을 위해 함께 기록한다
  if (S.mode === "pitch" || (typeof isRttsP === "function" && isRttsP())) {
    const pb = currentBatter();
    S.prevBatterInfo = pb ? { num: pb.num, name: pb.name, avg: pb.avg || ".000", teamKey: bt } : null;
    // 71차: 삼진은 S.play 가 없어 기존 (S.outs - S.play.outsBefore) 판정이 항상 false 였다 — 타석 시작 아웃 수(S.outsBeforeAtBat) 폴백
    const _outs0 = (S.play && S.play.outsBefore != null) ? S.play.outsBefore : (S.outsBeforeAtBat != null ? S.outsBeforeAtBat : S.outs);
    S.lastPlayOut = (S.outs - _outs0) > 0;
  }
  S.orderIdx[bt] = (S.orderIdx[bt] + 1) % 9;
  if (S.outs >= 3) { finishHalf(); return; }
  if (hlOn()) {
    if (S.half === "bottom" && S.inning >= S.hl.innings && S.runs.home > S.runs.away) { finishGame("walkoff"); return; }
    beginAtBat();
    return;
  }
  if (S.mode === "bat" && S.inning >= MAX_INNINGS && S.runs.home > S.runs.away) { finishGame("walkoff"); return; }
  beginAtBat();
}

function finishGame(result) {
  if (S.phase === "over") return;
  S.phase = "over"; S.gameOver = true;
  S.timers = [];
  hlCoverHide();   // 8차 후속: 경기 종료 시 스킵 오버레이 정리
  const bt = battingTeam();
  S.lineScore[bt][S.inning - 1] = S.runsThisInning[bt];
  S.bases = [false, false, false];
  S.ball.visible = false;
  S.lastResult = result;
  const best = saveBest(S.mode, S.points);
  let title = "경기 종료", desc = "";
  if (result === "walkoff") { title = "🏆 끝내기 승리!"; desc = `${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name} · 극적인 끝내기 승리!`; }
  else if (result === "win") { title = "🏆 경기 승리!"; desc = `${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name} · 승리!`; }
  else if (result === "loss") { title = "아쉬운 패배"; desc = `${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name} · 한 판 더 도전해요!`; }
  else { title = "무승부"; desc = `${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name} · 연장 승부 끝 무승부`; }
  if (S.st && S.st.maxExitKmh > 0) {
    desc += ` (최고 타구 ${S.st.maxExitKmh}km/h` + (S.st.maxHrDist > 0 ? ` · 최장 홈런 ${S.st.maxHrDist.toFixed(1)}m)` : ")");
  }
  if (S.mode === "rtts") desc += " · " + ((S.hlPitch && S.hlPitch.on && typeof hlpSummaryText === "function") ? hlpSummaryText() : ("수비 성적: " + rttsSummaryText()));   // 75차: 커리어 투수 하이라이트는 투구 요약
  if (ui.modalTitle) ui.modalTitle.textContent = title;
  if (ui.modalDesc) ui.modalDesc.textContent = desc;
  if (ui.boxBody) {
    ui.boxBody.innerHTML =
      `<tr><td class="bs-team home">${commEsc(TEAMS.home.name)}</td><td class="bs-num">${S.runs.home}</td><td class="bs-num">${S.hits.home}</td><td class="bs-num">0</td></tr>` +
      `<tr><td class="bs-team away">${commEsc(TEAMS.away.name)}</td><td class="bs-num">${S.runs.away}</td><td class="bs-num">${S.hits.away}</td><td class="bs-num">0</td></tr>`;
  }
  if (ui.modalPoints) ui.modalPoints.textContent = String(S.points);
  if (ui.modalBest) ui.modalBest.textContent = String(best);
  if (S.careerOn && S.career && S.hlPitch && S.hlPitch.on && typeof hlpFinalize === "function") hlpFinalize(result);   // 75차: 세이브/승리 기록 확정(경기 결과 반영 전)
  if (S.careerOn && S.career && typeof careerApplyGame === "function") {
    // 4차: 커리어 경기 — 일반 종료 모달 대신 커리어 심사(승급/잔류) 결과 카드
    careerApplyGame(result); showCareerResult(); updateCareerHUD();
  } else if (ui.modal) ui.modal.classList.add("show");
  if (result === "win" || result === "walkoff") { playSound("cheer"); playSound("nice"); }
  commSay(`경기 종료! ${TEAMS.home.name} ${S.runs.home} : ${S.runs.away} ${TEAMS.away.name} · ${result === "walkoff" ? "극적인 끝내기 승리!" : result === "win" ? (TEAMS.home.kor + " 승리!") : result === "loss" ? "아쉬운 패배" : "무승부"}`, "score");
  setCameraView(false);
  updateHUD();
}

// ─────────────────────────────────────────────────────────────
// Main update tick
// ─────────────────────────────────────────────────────────────
function tick(dt) {
  if (S.paused) return;
  if (!(dt > 0)) return;
  if (dt > 0.05) dt = 0.05;
  const _rawDt = dt;   // 22차: 정밀 송구 조준 중 카메라 회전은 슬로우 모션에 끌리지 않게 실시간 dt 로 진행
  // 31차: 타석 등장·퇴장 연출 / TV 중계 REPLAY — 실시간 진행(게임 시뮬은 잠시 멈춤), 클릭·탭·Space 즉시 스킵
  if (S.walkup) { walkupTick(dt); updateCamera(dt); updateLiveHUD(); return; }
  if (S.replay) { replayTick(dt); updateCamera(dt); updateLiveHUD(); return; }
  // 20차: 정밀 송구 조준(실시간 dt)을 먼저 진행 — 슬로우 모션 타임스케일 적용 전에 조준 타이머가 실시간으로 흘러야 한다
  if (S.rttsAim && typeof rttsAimTick === "function") rttsAimTick(dt);
  // 21차: 조준 카메라 줌 복귀·확정 플래시/배지·임팩트 피드백은 실시간 dt 로 진행(슬로우 모션 영향 없음)
  if (!S.rttsAim && S.aimCamK > 0) S.aimCamK = Math.max(0, S.aimCamK - dt * 4.5);
  if (S.preciseFx) { S.preciseFx.t += dt; if (S.preciseFx.t >= S.preciseFx.dur) S.preciseFx = null; }
  if (S.preciseImpact) { S.preciseImpact.t += dt; if (S.preciseImpact.t >= S.preciseImpact.dur) S.preciseImpact = null; }
  const _ts = (S.timeScale != null) ? S.timeScale : 1;
  if (_ts !== 1) {
    // 51차: 슬로우 모션(정밀 송구 ×0.16) — 시뮬레이션 dt 뿐 아니라 팔·다리 애니메이션 시계도 같은 배율로 흐르게
    //   이번 프레임에서 '벽시계(rawDt) − 게임 dt' 만큼 애니메이션 시계가 뒤처진다(S.animLagMs). 평시(_ts === 1) 0-diff.
    dt = dt * _ts;
    S.animLagMs = (S.animLagMs || 0) + (_rawDt - dt) * 1000;
  }
  S.t += dt;
  runTimers();
  for (let i = 0; i < S.fielders.length; i++) {
    if (S.fielders[i].throwFollowT > 0) S.fielders[i].throwFollowT = Math.max(0, S.fielders[i].throwFollowT - dt);
  }
  if (S.pitcher.throwFollowT > 0) S.pitcher.throwFollowT = Math.max(0, S.pitcher.throwFollowT - dt);
  if (S.zoneMark && S.t > S.zoneMark.until) S.zoneMark = null;
  if (S.mitt && S.mitt.state === "caught") { S.mitt.ct += dt; if (S.mitt.ct > 0.64) S.mitt.state = "done"; }
  if (S.toss && !S.toss.done) updateToss(dt);
  if (S.mode === "rtts") rttsTick(dt);
  // barrel/HR hitstop: freeze the whole play (ball on the bat, bat mid-swing, shake held at peak) for a crisp impact beat
  if (hitStop > 0) { hitStop -= dt; updateCamera(dt); updateLiveHUD(); return; }
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 26);
  if (S.batSwing > 0) {
    // swing clock: pre-contact rate reaches the flush-contact keyframe near impact (clamped 1.9~3.6/s — brisk real-ball swing tempo);
    // after contact it eases through extension & the high finish at 2.75/s (0.197s tail — total swing 0.33~0.44s)
    const rate = (S.swingRate > 0 && S.swingToContact > 0) ? S.swingRate : 2.75;
    if (S.swingToContact > 0) S.swingToContact = Math.max(0, S.swingToContact - dt);
    S.batSwing = Math.max(0, S.batSwing - dt * rate);
    if (S.batSwing === 0) S.batRecover = 1.0;
  } else if (S.batRecover > 0) {
    // brief finish hold, then smooth return to ready stance (no snap back) — brisk 0.51s recovery
    S.batRecover = Math.max(0, S.batRecover - dt * 0.36);
  }

  if (S.phase === "pre") {
    if (S.mode === "bat") {
      S.preTimer -= dt;
      if (S.preTimer <= 0) { S.phase = "windup"; S.windupDur = 0.90; S.windupT = S.windupDur; S.pitchAnim = 0; updateHUD(); }
    } else if (S.mode === "rtts") {
      S.preTimer -= dt;
      if (S.preTimer <= 0) { S.phase = "windup"; S.windupDur = 0.90; S.windupT = S.windupDur; S.pitchAnim = 0; updateHUD(); }
    }
  } else if (S.phase === "windup") {
    S.windupT -= dt;
    S.pitchAnim = clamp(1 - S.windupT / S.windupDur, 0, 1) * PITCH_RELEASE_A;
    if (S.windupT <= 0) {
      S.pitchAnim = PITCH_RELEASE_A; S.pitchFollow = 0;
      if (S.mode === "pitch" || isRttsP()) releaseUserPitch();
      else if (S.mode === "rtts") releaseRttsPitch();
      else releaseAiPitch();
    }
  } else if (S.phase === "gauge") {
    S.gaugeT += dt;
    if (S.gaugeT > S.gaugeDur * 1.08) finishGauge("miss", 1.08);
  } else if (S.phase === "pitch") {
    updatePitchFlight(dt);
    S.ball.spin = (S.ball.spin || 0) + Math.hypot(S.ball.vx, S.ball.vy, S.ball.vz) * dt * 0.45;
    S.pitchFollow += dt;
    S.pitchAnim = pitchAnimFor(S.pitchFollow);
  } else if (S.phase === "dead") {
    // the delivery finishes its follow-through, then walks back to the rubber while the call is on screen
    if (!S.play && S.pitchFollow > 0 && S.pitchFollow < PITCH_CLOCK_END) {
      S.pitchFollow += dt;
      S.pitchAnim = pitchAnimFor(S.pitchFollow);
    }
    // 파울 콜 이후에도 관중석으로 굴러가는 공의 움직임을 이어 그린다 (시각 전용 · 판정 불변)
    if (S.play && S.play.kind === "hit" && S.play.foul && !S.play.foulStands && S.ball.visible) {
      const fb = S.ball;
      stepGroundBall(fb, dt);
      const syF = foulStandsSurf(fb.x, fb.z);
      if (syF >= 0 && fb.y <= syF + 0.15) { fb.vx = 0; fb.vy = 0; fb.vz = 0; S.play.foulStands = true; }
    }
  } else if (S.phase === "play") {
    updatePlay(dt);
    const st = S.play && S.play.stage;
    if (st === "air" || st === "ground" || st === "throw") {
      const sp = Math.hypot(S.ball.vx || 0, S.ball.vy || 0, S.ball.vz || 0);
      if (sp > 0.35) S.ball.spin = (S.ball.spin || 0) + sp * dt * 0.45;
    }
  }

  // 복귀 동작이 beginAtBat 이후 aim/pre/gauge 로 이어져도 끊기지 않게 마저 재생한다
  if ((S.phase === "pre" || S.phase === "aim" || S.phase === "gauge") && S.pitchFollow > 0) {
    S.pitchFollow += dt;
    if (S.pitchFollow >= PITCH_CLOCK_END) { S.pitchFollow = 0; S.pitchAnim = 0; }
    else S.pitchAnim = pitchAnimFor(S.pitchFollow);
  }
  if (S.phase !== "play") updateFieldersIdle(dt);
  updateParticles(dt);
  updateCamera(S.rttsAim ? _rawDt : dt);
  updateLiveHUD();
}
