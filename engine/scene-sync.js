/**
 * engine/scene-sync.js — 매 프레임 동기화: 리그(투수·포수·심판·타자·야수·주자)·공/궤적·파티클·오버레이·스파크를 게임 상태에서 계산
 *   + 2D FX 오버레이(타이밍 링·ABS 판정·조준선)
 *   · 주요 진입점: syncEngine(dt) → syncFielders/syncPitcher/syncCatcherAndUmp/syncBatter/syncRunners/
 *     syncBallAndTrail/syncParticles/syncOverlays/syncSparks → drawFxOverlay(now)
 * · 의존성: engine/objects-camera.js, engine/poses-anim.js, engine/gameplay-sim.js, engine/app-shell.js.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// Per-frame sync: drive every rig, ball, trail, particles & overlays from game state
// ─────────────────────────────────────────────────────────────
let engLastNow = 0;
let syncAnimDtFloor = 0.008;   // 51차: syncFielders/syncCatcherAndUmp 의 dt 최소 클램프 — 평시 0.008(기존 그대로) · 슬로우 모션에선 ×timeScale 만큼 작아진 dtA 를 살리도록 0.0005
let metricsState = { t0: -99, kmh: 0, launch: 0, show: false, frozenDist: null };   // 52차: frozenDist — 첫 착지·아웃(포구)·홈런 순간 비거리 고정값
// ── 22차: 투구 연출 공용 상수·스크래치 (구종별 PERFECT 트레일 색 · FX 투영 임시점) ──
const PITCH_TRAIL_RGB = { four: [1.0, 0.95, 0.78], two: [0.86, 1.0, 0.86], slider: [0.30, 0.94, 1.0], curve: [0.36, 0.60, 1.0], change: [0.38, 1.0, 0.68], fork: [1.0, 0.74, 0.30] };
const _aimDotP = { x: 0, y: 0, z: 0 };
const _pvP = { x: 0, y: 0, z: 0 };
const _scrP = { x: 0, y: 0 }; const _scrQ = { x: 0, y: 0 };
function onBattedBallFx(params, kmh) {
  metricsState.t0 = S.t; metricsState.kmh = kmh; metricsState.launch = params.launch; metricsState.show = true;
  metricsState.frozenDist = null;   // 52차: 새 타구가 시작되면 비거리 고정 해제
  // camera punch: FOV kick (zoom in) + short decaying micro-shake, scaled by exit velo & contact grade
  const isBarrel = !!params.barrel;
  const exitN = clamp(params.exit / 48, 0, 1.15);
  ENG.fovKick = isBarrel ? -(4.6 + exitN * 1.6) : (params.exit >= 33 ? -(2.8 + exitN * 1.0) : -1.3);
  ENG.camPunch = { t: 0, dur: isBarrel ? 0.42 : (params.exit >= 33 ? 0.30 : 0.20), amp: (isBarrel ? 1.0 : (params.exit >= 33 ? 0.55 : 0.28)) * (0.55 + 0.45 * exitN), seed: 1.3 + Math.random() * 8 };
  if (!ui.metrics) return;
  ui.metrics.innerHTML = '<span><b>' + kmh + '</b>km/h</span><span><b>' + Math.round(params.launch) + '°</b>발사각</span><span id="met-dist"><b>0</b>m</span>';
  ui.metrics.classList.add("show");
}
function hideMetrics() {
  if (!metricsState.show) return;
  metricsState.show = false;
  if (ui.metrics) ui.metrics.classList.remove("show");
}

function rigWorld(rig, lx, ly, lz, out) {
  const yaw = rig.root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), p = rig.root.position;
  out.set(p.x + lx * c + lz * s, p.y + ly, p.z - lx * s + lz * c);
  return out;
}
function setRigVisible(rig, vis) { rig.root.visible = vis; }

// after a catch, the receiver keeps his eyes on the play: ball/thrower in motion, else the nearest runner
function postCatchFocus(f, self) {
  const play = S.play;
  if (play && (play.stage === "throw" || play.stage === "windup" || play.stage === "after") && play.holder !== self && S.ball.visible) {
    return { x: S.ball.x, z: S.ball.z };
  }
  let best = null, bd = 1e9;
  for (let i = 0; i < S.runners.length; i++) {
    const r = S.runners[i];
    if (r.state === "score" || (r.scoreT || 0) > 1.2) continue;
    if ((r.outT || 0) > 1.25) continue;
    const d = Math.hypot(r.x - f.x, r.z - f.z);
    if (d < bd) { bd = d; best = r; }
  }
  if (best) return { x: best.x, z: best.z };
  if (f.postGazeSrc) return f.postGazeSrc;
  if (S.ball.visible) return { x: S.ball.x, z: S.ball.z };
  return null;
}

function syncFielders(now, dt) {
  const fieldT = TEAMS[fieldingTeam()];
  const p = S.play;
  for (let i = 0; i < 7; i++) {
    const f = S.fielders[i], rig = RIGS.fielders[i];
    const ent = lineupEntry(fieldT, FIELDER_POS_NAMES[i]);
    if (rig.teamKey !== fieldT.key + ":" + ent.num + ":" + ent.name) dressRig(rig, fieldT, ent.num, ent.name);
    const dtm = Math.max(syncAnimDtFloor, dt || 0.016);
    const moveSpd = (f._px != null) ? Math.hypot(f.x - f._px, f.z - f._pz) / dtm : 0;
    f._px = f.x; f._pz = f.z;
    // 17차: 실제로 화면에 그려지는 루트 이동 속도(realSpeed) — f.x/f.z 차이·_coverFrom 글라이드·직접 보정까지 모두 반영한다.
    //   f.vx/vz(물리)나 f.x 델타만 믿으면 스냅·보정 이동에서 0으로 남아 '다리 멈춘 자세로 이동(관성 미끄러짐)'이 생긴다.
    //   → wait_catch·ready_field 같은 정지 자세는 realSpeed가 0.20m/s 이하일 때만, 달리기 주기·보폭은 spdNow 기준.
    const _rigPX = rig.root.position.x, _rigPZ = rig.root.position.z;
    let drawX = f.x, drawZ = f.z;
    if (f._coverFrom) {
      f._coverT = (f._coverT || 0) + dtm;
      const cu = clamp(f._coverT / 0.25, 0, 1);
      const ce = 1 - (1 - cu) * (1 - cu);
      drawX = lerp(f._coverFrom.x, f.x, ce);
      drawZ = lerp(f._coverFrom.z, f.z, ce);
      if (cu >= 1) f._coverFrom = null;
    }
    const realSpeed = f._rgSeen ? Math.hypot(drawX - _rigPX, drawZ - _rigPZ) / dtm : moveSpd;
    f._rgSeen = true;
    const spdNow = Math.max(realSpeed, moveSpd);
    const caughtKey = !!(p && p.kind === "hit" && p.stage === "caught" && p.caughtBy === i);
    if (!caughtKey) { f._caughtT = 0; f._catchPoseSel = null; }   // 14차: 포구 직후 자세 전환 타이머/선택 리셋
    let pose = (S.phase === "play") ? "idle" : "ready";
    let yaw = Math.atan2(-f.x, -f.z);
    let armVal = S.throwAnim, diveT = 0, runPhase = null, stride = 1.0, infieldThrow = false, holdBlend = 0, holdPose = "wait_catch", gazeOff = null, tagProg = null, runGaze = null;
    let runGazePitch = null, runGazeLim = 1.05, gloveUpRun = 0;
    let groundThrow = false, scoopEntry = 0;   // 땅볼 scoop→송구 연속 포즈(ground_throw) + 진입 블렌드 가중치
    let aimPose = false;   // 39차: 정밀 송구 조준 중 천천히 재생하는 송구 준비 동작(throw 포즈 · arm = am.arm)
    let diveReady = false;   // RTTS 다이빙 기상(땅볼·미처리): 글러브를 하늘로 들지 않고 가슴 높이 ready 자세로 일어선다
    let catchRetime = false, recvRetime = false, ftFollow = false, fadeFrom = null, fadeW = 1;   // fly 포구·컷오프 수신 재타이밍·팔로스루 후 블렌드아웃
    const isHolder = p && p.kind === "hit" && p.stage === "windup" && p.holder === i;
    const isRecvThrow = p && p.kind === "hit" && p.stage === "throw" && p.throwTarget && (
      (p.throwTarget === 200 && i === (p.cutoffIdx != null ? p.cutoffIdx : 2)) ||
      (p.throwTarget === 1 && i === 0) ||
      (p.throwTarget === 2 && ((p.holder !== 1 && i === 1) || (p.holder === 1 && i === 2))) ||
      (p.throwTarget === 3 && i === 3)
    );
    if (f.receiveT > 0) f.receiveT = Math.max(0, f.receiveT - (dt || 0.016));
    if (f.tagDelay > 0) f.tagDelay = Math.max(0, f.tagDelay - dtm);
    if (f.diveT > 0) {
      pose = "dive"; yaw = f.diveYaw; diveT = 1 - f.diveT / (f.diveDur || 0.62);
      if (p && p.kind === "hit" && p.divingStop && p.stage === "windup" && p.holder === i) {
        // dive-stop windup: the dive/slide sweeps dp 0 → 0.74 over the first 38% (push-off → airborne → grass skid),
        // then hands off seamlessly to the throw_seated gather pose
        const prog0 = clamp(1 - p.throwTimer / p.windupDur, 0, 1);
        diveT = clamp(prog0 / DIVE_STOP_DIVE_FRAC, 0, 1) * DIVE_STOP_DP_END;
      }
    }
    else if (S.mode === "rtts" && (f._rttsGetUp || 0) > 0) {
      // RTTS 내 선수: 다이빙 종료 후 기상 — dive 포즈 1.00(무릎·손 짚고) → 1.35(무릎 세워 기립)를 ease-in-out 으로 이어서 일어선다
      // (타이머는 rttsDiveRecoverTick 이 감소. 기상 중에는 보유 중이어도 이 자세를 유지해 서 있는 자세로 튀지 않는다)
      // 13차: 다이빙 도중 포구해 기상이 시작된 경우(_rttsGetDp0<1)엔 현재 다이빙 자세에서 끊지 않고 남은 슬라이드→기립으로 연속 재생
      const gu = 1 - clamp(f._rttsGetUp / (f._rttsGetUpDur || 0.96), 0, 1);
      pose = "dive";
      yaw = (p && p.kind === "hit" && p.diveCatch && p.caughtBy === i && p.diveCatchYaw != null) ? p.diveCatchYaw : (f.diveYaw != null ? f.diveYaw : yaw);
      diveT = rttsGetupDp(f, gu);
      // 14차: 공중 포구는 이제 글러브를 든 wait_catch 대신 가슴 높이 ready 로 일어선다 — 땅볼 포구·미처리 기상도 동일하게 ready.
      //   (공이 아직 공중이면 stage === "air" 라 기존처럼 wait_catch 로 끝난다)
      diveReady = !(p && p.kind === "hit" && p.stage === "air");
    }
    else if (S.mode === "rtts" && i === rttsMyIdx() && S.rttsWasDiving && !(f._diveRecover != null && f._diveRecover < 1)) {
      // 13차: 다이빙이 끝난 프레임과 기상 타이머가 시작되는 다음 프레임 사이의 1프레임 빈틈 —
      //   여기서 caught 분기로 떨어지면 기상 도중 wait_catch(글러브 1.8m) 자세가 한 프레임 번쩍였다.
      //   다이빙 마지막 자세(dp 1.0)를 그대로 이어 그려 기상으로 끊김 없이 넘긴다.
      pose = "dive";
      yaw = (p && p.kind === "hit" && p.diveCatch && p.caughtBy === i && p.diveCatchYaw != null) ? p.diveCatchYaw : (f.diveYaw != null ? f.diveYaw : yaw);
      diveT = 1.0;
      diveReady = !(p && p.kind === "hit" && p.stage === "air");
    }
    else if (p && p.kind === "hit" && p.caughtBy === i && p.diveCatch && (f._diveRecover || 0) < 1 &&
             (p.stage === "caught" || (p.stage === "windup" && p.holder === i))) {
      // air-dive catch: after the dive ends, continue dp 1.0→1.35 — push up off the knee and stand into the
      // glove-up hold (its last keyframe equals the wait_catch pose, so the hand-off to wait_catch is seamless);
      // when a tag-up throw is coming (diveTag) keep going to 1.55 = throw arm 0 gather so the windup starts without a pop
      f._diveRecover = Math.min(1, (f._diveRecover || 0) + dtm / 0.42);
      pose = "dive"; yaw = p.diveCatchYaw != null ? p.diveCatchYaw : (f.diveYaw != null ? f.diveYaw : yaw);
      diveT = 1.0 + f._diveRecover * (p.diveTag ? 0.55 : 0.35);
    }
    else if (S.mode === "rtts" && S.rttsAim && i === rttsMyIdx() && p && p.kind === "hit" && !p.ended && ((p.stage === "hold" && p.holder === i) || (p.stage === "caught" && p.caughtBy === i))) {
      // ── 39차: 정밀 송구 조준 중 송구 준비 동작 ──
      //   공을 잡고 그냥 서 있지 않고 ×0.16 슬로우 모션으로 천천히 공을 빼어(가슴 gather → 백스윙·코킹) 던지기 직전까지 재생한다.
      //   amort = 0 → 0.64 (AIM_ARM_CAP). 대상 베이스 쪽으로 몸을 돌리고, 그 자리에서 자세만 변한다(위치 잠금은 rttsAimFielder).
      //   확정(rttsAimCommit)하면 이 진행도(arm)에서 이어 윈드업→릴리스→팔로우스루로 자연스럽게 넘어간다.
      const amA = S.rttsAim;
      const tbA = basePos(amA.base);
      const destYawA = Math.atan2(tbA.x - f.x, tbA.z - f.z);
      const syA = f.catchYaw != null ? f.catchYaw : destYawA;
      const dyawA = Math.atan2(Math.sin(destYawA - syA), Math.cos(destYawA - syA));
      const armA = clamp(amA.arm || 0, 0, 1);
      const tuA = clamp((armA - 0.14) / 0.56, 0, 1);
      const teA = tuA * tuA * (3 - 2 * tuA);
      yaw = syA + dyawA * teA;
      pose = "throw"; aimPose = true;
      infieldThrow = (i <= 3 || i === 7 || i === -2);   // rttsStartThrow 의 인필드 판정과 동일(인필드=3/4 콤팩트 · 외야=오버핸드)
      armVal = armA;
      gazeOff = Math.atan2(Math.sin(destYawA - f.drawYaw), Math.cos(destYawA - f.drawYaw));
    }
    else if (isHolder && p.throwTarget) {
      const tp = throwDestPos(p);
      const destYaw = Math.atan2(tp.x - f.x, tp.z - f.z);
      const sy = f.catchYaw != null ? f.catchYaw : destYaw;
      const dyaw = Math.atan2(Math.sin(destYaw - sy), Math.cos(destYaw - sy));
      // Real athletic pivot-turn (smooth S-curve transfer → hip turn → plant → throw)
      // (seated dive-stop throw turns from the dive heading to the target during the gather/coil, prog 0.34–0.66)
      const gsHold = !!p.groundScoop && p.groundScoop.owner === p.holder && !f.seatedThrow;
      const tlHold = gsHold ? (p.groundScoop.tl || GS_TL.fast) : null;
      const tu = clamp(f.seatedThrow ? (S.throwAnim - 0.34) / 0.32
        : (gsHold ? (S.throwAnim - tlHold.turnA) / (tlHold.turnB - tlHold.turnA)
          : p.recvThrow ? (S.throwAnim - RECV_TURN_A) / (RECV_TURN_B - RECV_TURN_A)
            : p.getupHoldPose ? (S.throwAnim - 0.05) / 0.80   // 13차: 기상→송구 — 하체(루트)가 먼저 열리고 어깨가 뒤따라 도는 완만한 회전
              : (S.throwAnim - 0.14) / 0.56), 0, 1);
      const te = tu * tu * (3 - 2 * tu);
      yaw = sy + dyaw * te;
      if (f.seatedThrow) {
        pose = "throw_seated";
        armVal = diveStopSeatedSp(S.throwAnim);
      } else if (gsHold) {
        // 인필드 땅볼: scoop → gather → plant/stride 발놀림 → 릴리스 (전용 포즈, 기존 throw 포즈와 완전히 분리)
        pose = "ground_throw";
        groundThrow = true;
        infieldThrow = !!p.quickThrow;
        gazeOff = Math.atan2(Math.sin(destYaw - f.drawYaw), Math.cos(destYaw - f.drawYaw));
        scoopEntry = clamp(1 - smooth(0, tlHold.entryEnd, S.throwAnim), 0, 1);
      } else {
        // Brief footwork shuffle/step while pivoting more than ~20°
        // (컷오프 릴레이 수신은 오픈 스탠스에서 약 55°만 도므로 셔플 대신 포즈 키프레임의 plant·stride 발놀림만 쓴다)
        if (!p.recvThrow && Math.abs(dyaw) > 0.35 && tu > 0.04 && tu < 0.90) {
          f.runPh = (f.runPh || 0) + (dt || 0.016) * 6.2;
          runPhase = f.runPh + i * 1.3;
        }
        // late cover arrival: quick footwork while the draw glides him the last step onto the bag
        if (f._coverFrom) {
          f.runPh = (f.runPh || 0) + (dt || 0.016) * 13.0;
          runPhase = f.runPh + i * 1.3;
        }
        // 32차: 러닝 스로우 — 달리는 발놀림을 송구 내내 유지
        if (p.throwStyle && p.throwStyle.id === "running" && runPhase == null) {
          f.runPh = (f.runPh || 0) + (dt || 0.016) * 11.0;
          runPhase = f.runPh + i * 1.3;
        }
        pose = "throw";
        infieldThrow = !!p.quickThrow;
        // where the head has to look (relative to the body draw heading) to stay on the throw target while the body pivots
        gazeOff = Math.atan2(Math.sin(destYaw - f.drawYaw), Math.cos(destYaw - f.drawYaw));
        // hold → throw blend (linear so the glove comes down at an even pace over the first windup frames):
        //   catchHold: routine fly tag-up from the glove-up wait_catch hold — 포구 프레임 이후 경과 시간 기준:
        //     포구 프레임은 wait_catch와 정확히 일치(holdBlend 1)하고, 이후 0.08초 동안 글러브가 가슴 gather로 내려온다
        //   recvThrow: relay / cutoff reception from receive_glove (glove 1.44 → chest gather over prog 0–0.24)
        if (p.catchHold) {
          const elC = (p.windupDur - p.throwTimer) - (p._catchEl0 || 0);
          holdBlend = 1 - clamp(elC / (p.getupDrop || CATCH_DROP_TIME), 0, 1);
          holdPose = p.getupHoldPose || "wait_catch";
          catchRetime = true;
        }
        else if (p.recvThrow) {
          // 컷오프/릴레이 수신: 전환(p=0.16)에서 가슴 gather의 두 손이 만나도록 블렌드를 마치고, 자세는 recvWarpPose로 재타이밍
          holdBlend = clamp(1 - recvWarpPose(S.throwAnim) / RECV_XFER_A, 0, 1); holdPose = "receive_glove";
          recvRetime = true;
        }
      }
    }
    else if (p && p.kind === "hit" && p.stage === "hold" && p.holder === i) {
      // 11차: 공을 쥔 채 달리는 중이면 ready 대신 run 포즈 — 글러브·공(_gloveW)이 달리는 손을 따라간다
      // 14차: 내 선수든 AI든 조금이라도 움직이면(moveSpd > 0.10) 즉시 run — 다리 멈춘 자세로 미끄러지지 않는다
      const dxH = f.tx - f.x, dzH = f.tz - f.z, dH = Math.hypot(dxH, dzH);
      const movingH = (S.mode === "rtts" && i === rttsMyIdx()) ? (!!f._rttsMove || spdNow > 0.10) : (spdNow > 0.10);
      if (movingH) {
        pose = "run";
        yaw = dH > 0.12 ? Math.atan2(dxH, dzH) : Math.atan2(-f.x, -f.z);
        stride = clamp(spdNow / 5.5, 0.38, 1.0);
      } else { pose = "ready"; yaw = Math.atan2(-f.x, -f.z); }
    }
    else if (f.tagDur > 0 && f.tagDelay <= 0 && (f.tagT || 0) < f.tagDur && p && (p.stage === "after" || p.stage === "hold")) {
      // 슬라이딩 태그: 송구를 받은(receive_glove) 수비수가 글러브를 낮게 주자 쪽으로 찍고 돌아온다 (시각 전용 — 판정 불변)
      f.tagT = Math.min(f.tagDur, (f.tagT || 0) + dtm);
      tagProg = f.tagT / f.tagDur;
      pose = "tag_slide";
      const ry = f.receiveYaw != null ? f.receiveYaw : yaw;
      const dyT = Math.atan2(Math.sin(f.tagYaw - ry), Math.cos(f.tagYaw - ry));
      yaw = ry + dyT * Math.min(1, tagProg * 2.2);
    }
    else if (f.receiveT > 0) { pose = "receive_glove"; yaw = f.receiveYaw != null ? f.receiveYaw : Math.atan2(S.ball.x - f.x, S.ball.z - f.z); }
    else if (isRecvThrow && (Math.hypot(f.tx - f.x, f.tz - f.z) <= 0.35 || Math.hypot(S.ball.x - f.x, S.ball.z - f.z) <= 1.6)) {
      pose = "receive_glove";
      const _bYaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z);
      if (i === (p.cutoffIdx != null ? p.cutoffIdx : 2)) {
        // 컷오프수: 몸은 목표(홈/3루) 쪽으로 열어 두고(최대 ±CUTOFF_OPEN) 고개만 뒤로 공을 본다 — 포구 후 회전이 55°면 끝
        // 오픈 스탠스 방향은 포구 순간(resolveThrowArrival)과 같이 '던진 외야수' 위치로 계산한다. 공 위치로 계산하면
        // 공이 바로 뒤에서 오는 태그업 릴레이에서 좌/우 부호가 포구 프레임에 뒤집혀 몸이 109° 홱 돌아 버린다.
        const _th = (p.holder != null && p.holder >= 0 && p.holder < 7) ? S.fielders[p.holder] : null;
        yaw = cutoffStanceYaw(f.x, f.z, _th ? _th.x : S.ball.x, _th ? _th.z : S.ball.z, p.cutoffTarget || 4);
        const _gRaw = Math.atan2(Math.sin(_bYaw - (f.drawYaw != null ? f.drawYaw : yaw)), Math.cos(_bYaw - (f.drawYaw != null ? f.drawYaw : yaw)));
        // 공이 글러브 앞으로 들어오는 마지막 1~3m에서는 고개를 공 쪽(뒤)에서 글러브/가슴 앞(0.08)으로 미리 돌려
        // 포구 프레임(receive_glove hold: headYaw 0.08)과 연속으로 잇는다 (기존 1.05→0.08 한 프레임 스냅 제거)
        const _bDist = Math.hypot(S.ball.x - f.x, S.ball.z - f.z);
        const _gw = smooth(1.4, 6.5, _bDist);
        runGaze = _gRaw * _gw + 0.08 * (1 - _gw);
        runGazeLim = 1.05;
      } else yaw = _bYaw;
    }
    else if (f.throwFollowT > 0) {
      ftFollow = true;
      const gsFollow = !!f.groundScoopThrow && !f.seatedThrow && p && p.kind === "hit" && !!p.groundScoop && p.groundScoop.owner === i;
      pose = f.seatedThrow ? "throw_seated" : (gsFollow ? "ground_throw" : "throw"); yaw = f.throwYaw != null ? f.throwYaw : yaw;
      const ftArm = 1.0 + (1 - f.throwFollowT / 0.30) * 0.35;
      armVal = f.seatedThrow ? diveStopSeatedSp(ftArm) : ftArm;
      infieldThrow = !f.seatedThrow && !!(p && p.quickThrow);
      if (gsFollow) {
        // 땅볼 송구 팔로스루: 뒷발이 따라 나오는 만큼 루트도 실제로 앞으로 이동(1.00 → 1.35)
        groundThrow = true;
        const gpos = groundScoopPos(p, ftArm);
        if (gpos) { f.x = gpos.x; f.z = gpos.z; clampToStadium(f); }
        gazeOff = 0;
      }
    } else {
      if (f.seatedThrow && !isHolder) f.seatedThrow = false;
      if (p && p.kind === "hit" && p.stage === "caught" && p.caughtBy === i) {
        // 11차: 공중 포구 뒤에도 이동 가능 — 달리는 중이면 run 포즈(공은 글러브 속을 따라간다)
        // 14차: 공을 잡은 순간부터 글러브·양손을 가슴 높이(ready)로 내린다 — 만세(wait_catch) 자세를 caught 동안 유지하지 않는다.
        //   직전 wait_catch 스냅샷에서 0.12초 cross-fade 로 자연스럽게 내리고, 조금이라도 이동 중이면 즉시 run(다리 뛰는 자세).
        //   외야 뜬공(ofFly)을 내가 잡은 경우엔 얼굴 정면 노출 0 — 잡을 때 보던 방향(p._ofCatchYaw)을 그대로 유지한다.
        f._waitCatch = false;
        f._caughtT = (f._caughtT || 0) + dtm;
        const dxC = f.tx - f.x, dzC = f.tz - f.z, dC = Math.hypot(dxC, dzC);
        const isMineC = S.mode === "rtts" && i === rttsMyIdx();
        if (isMineC && p._ofCatchYaw == null && p._ofChaseA != null) p._ofCatchYaw = p._ofChaseA;
        const movingC = isMineC ? (!!f._rttsMove || spdNow > 0.10) : (spdNow > 0.10);
        const poseC = movingC ? "run" : "ready";
        if (f._catchPoseSel !== poseC) { f._wcSnap = rig._localPose; f._wcT = 0; f._wcDur = CATCH_DOWN_FADE; f._catchPoseSel = poseC; }
        if (movingC) {
          pose = "run";
          yaw = dC > 0.12 ? Math.atan2(dxC, dzC) : (isMineC && p._ofCatchYaw != null ? p._ofCatchYaw : Math.atan2(-f.x, -f.z));
          stride = clamp(spdNow / 5.5, 0.38, 1.0);
        } else {
          pose = "ready";
          yaw = (isMineC && p._ofCatchYaw != null) ? p._ofCatchYaw : Math.atan2(-f.x, -f.z);
        }
      }
      else {
        const dx = f.tx - f.x, dz = f.tz - f.z, distToTgt = Math.hypot(dx, dz);
        const isAirChaser = p && p.kind === "hit" && p.stage === "air" && !p.foul && p.chaserIdx === i;
        // 낮은 직선타(launch <= 15)는 글러브를 위로 든 wait_catch 대신 낮은 ready_field 자세로 기다린다
        const lowWait = !!p && p.kind === "hit" && p.launch <= 15;
        // ── 13차: 외야 뜬공 wait_catch 미끄러짐 수정 ("관성의 법칙" 현상) ──
        //   예전엔 낙구 링 1.25m 안이면 속도와 무관하게 wait_catch 가 켜져, 6~9m/s 로 달리던 선수가 글러브만 든 채
        //   다리가 멈춘 포구 자세로 잔디 위를 미끄러졌다. 이제 달리는 동안은 run 추격 자세(고개·글러브 살짝 위)를 유지하고,
        //   링 근처에서 실제로 속도가 꺾여(1.35m/s 미만) 멈출 때만 포구 대기 자세로 0.22초 cross-fade 한다.
        const nearRing = distToTgt <= 1.25 && S.ball.y > 0.9 && !lowWait;
        // 14차: wait_catch(글러브 업 · 다리 멈춤)는 실제 이동 속도가 거의 0(< 0.10 m/s)일 때만 — 조금이라도 움직이면(moveSpd >= 0.10)
        //   반드시 run(다리 뛰는 자세)으로 그린다. → "뜬공 잡는 자세로 다리 안 움직이고 이동" 0프레임.
        const wcSlow = spdNow < 0.20;
        const wcPrev = !!f._waitCatch;
        if (!isAirChaser || lowWait || S.ball.y <= 0.9) f._waitCatch = false;
        else if (wcPrev) f._waitCatch = (distToTgt <= 1.9 && wcSlow);   // 히스테리시스(깜빡임 방지) — 속도 검사는 항상 유지
        else f._waitCatch = (nearRing && wcSlow);
        if (f._waitCatch !== wcPrev) { f._wcSnap = rig._localPose; f._wcT = 0; f._wcDur = 0.18; }   // 자세 전환 cross-fade 스냅샷
        if (f._waitCatch) {
          // 14차: 담장 쪽 깊은 뜬공 — 공이 등 뒤(또는 머리 위)에서 떨어질 땐 몸을 홈 쪽으로 180° 돌지 않고
          //   뛰던 방향(=_ofChaseA)을 유지한 채 오버숄더로 잡는다 → 등 뒤 3/4 카메라가 얼굴 정면을 비추지 않는다.
          let wcYaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z);
          if (isAirChaser && p && p._ofChaseA != null) {
            const dY = Math.atan2(Math.sin(wcYaw - p._ofChaseA), Math.cos(wcYaw - p._ofChaseA));
            const kY = clamp((Math.abs(dY) - 1.9) / 0.45, 0, 1);   // 공 방향이 뛰는 방향에서 ±109° 넘게 벌어지면(공이 등 뒤) 뛰던 방향 유지
            wcYaw = p._ofChaseA + dY * (1 - kY);
          }
          pose = "wait_catch"; yaw = wcYaw;
          // 14차: 혹시라도 발밑이 움직이면(moveSpd > 0.02) 잔발 스텝(runPhase)을 전달해 다리가 고정되지 않게 한다 — 17차: spdNow(realSpeed) 기준
          if (spdNow > 0.02) { f.runPh = (f.runPh || 0) + dtm * clamp(3.8 + spdNow * 2.0, 4.2, 7.6); runPhase = f.runPh + i * 1.3; }
        }
        else if (distToTgt > 0.18 || spdNow > 0.20) {
          pose = "run";
          yaw = distToTgt > 0.12 ? Math.atan2(dx, dz) : Math.atan2(-f.x, -f.z);
          stride = clamp(spdNow / 5.5, 0.38, 1.0);
          // 13차: 뜬공을 쫓아 달리는 동안 — 몸은 달리는 방향, 고개는 하늘의 공을 향해 들고(±1.05), 글러브를 살짝 들어 추격한다
          if (isAirChaser && !lowWait) {
            const ballYawA = Math.atan2(S.ball.x - f.x, S.ball.z - f.z);
            runGaze = Math.atan2(Math.sin(ballYawA - (f.drawYaw != null ? f.drawYaw : yaw)), Math.cos(ballYawA - (f.drawYaw != null ? f.drawYaw : yaw)));
            const bdA = Math.max(1.2, Math.hypot(S.ball.x - f.x, S.ball.z - f.z));
            runGazePitch = clamp(Math.atan2(1.4 - S.ball.y, bdA), -0.55, 0.10);
            gloveUpRun = 0.62;
          }
          // 땅볼을 옆으로 쫓아 달릴 때: 몸은 목표 지점(달리는 방향)으로 두고 고개는 공을 계속 따라간다
          if (((f._chase || f._rttsMove) && p && p.kind === "hit" && p.stage === "ground" && (!p.foul || f._foulChase)) || f._cutoffRun) {
            const ballYaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z);
            runGaze = Math.atan2(Math.sin(ballYaw - (f.drawYaw != null ? f.drawYaw : yaw)), Math.cos(ballYaw - (f.drawYaw != null ? f.drawYaw : yaw)));
            if (f._chase && p && p.wallHit) {
              // 담장 직격 반동구: 펜스에 맞은 공 쪽으로 고개를 더 크게 돌리고(±1.3), 공 높낮이에 맞춰 올려/내려 본다.
              const bd = Math.hypot(S.ball.x - f.x, S.ball.z - f.z);
              runGazePitch = clamp(Math.atan2(1.45 - S.ball.y, Math.max(1.0, bd)), -0.55, 0.55);
              runGazeLim = 1.3;
            }
          }
        }
        else if (p && p.kind === "hit" && p.foul && f._foulWatch) { pose = "ready_field"; yaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z); }
        else if (p && p.kind === "hit" && !p.foul && (p.chaserIdx === i || (p.stage === "throw" && p.throwTarget && Math.hypot(f.x - throwDestPos(p).x, f.z - throwDestPos(p).z) < 1.5))) {
          // 담장 반동구가 아직 높이(>0.9m) 떠서 바로 밑에 서게 되는 순간엔 움츠리는 ready_field 대신 선 채로 공을 올려다본다
          if (p.wallHit && p.stage === "ground" && S.ball.y > 0.9) {
            const ballYaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z);
            runGaze = Math.atan2(Math.sin(ballYaw - (f.drawYaw != null ? f.drawYaw : yaw)), Math.cos(ballYaw - (f.drawYaw != null ? f.drawYaw : yaw)));
            const bd = Math.hypot(S.ball.x - f.x, S.ball.z - f.z);
            runGazePitch = clamp(Math.atan2(1.45 - S.ball.y, Math.max(1.0, bd)), -0.55, 0.55);
            runGazeLim = 1.3;
            pose = "ready"; yaw = ballYaw;
          }
          else { pose = "ready_field"; yaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z); }
        }
        else if (p && p.kind === "hit" && (i === 1 || i === 5) && (p.stage === "air" || p.stage === "ground")) { pose = "ready_field"; yaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z); }
        // 17차: 외야수가 2루로 송구하는 동안(윈드업·비행) 2루 베이스에서 기다리는 2루수(또는 컷오프맨)도 글러브 대고 공을 바라보며 대기
        else if (p && p.kind === "hit" && (p.stage === "windup" || p.stage === "throw") &&
                 ((p.throwTarget === 2 && i === (p.holder !== 1 ? 1 : 2)) || (p.throwTarget === 200 && i === (p.cutoffIdx != null ? p.cutoffIdx : 2)))) {
          pose = "ready_field"; yaw = Math.atan2(S.ball.x - f.x, S.ball.z - f.z);
        }
      }
    }
    f._px0 = f.x; f._pz0 = f.z;
    // post-catch gaze: once receive_glove ends, keep watching the runner / ball / thrower smoothly
    // instead of instantly snapping back toward home plate (never overrides throw/dive/catch poses)
    if (f.postGazeT > 0 && f.receiveT <= 0 && pose !== "throw" && pose !== "ground_throw" && pose !== "dive" && pose !== "wait_catch"
        && !(S.mode === "rtts" && i === rttsMyIdx() && p && p.kind === "hit" && ((p.stage === "hold" && p.holder === i) || (p.stage === "caught" && p.caughtBy === i)))) {
      f.postGazeT = Math.max(0, f.postGazeT - (dt || 0.016));
      const gp = postCatchFocus(f, i);
      if (gp && Math.hypot(gp.x - f.x, gp.z - f.z) > 0.4) yaw = Math.atan2(gp.x - f.x, gp.z - f.z);
      if (pose === "run" || pose === "idle") pose = "ready";
    }
    // 17차: 실제 이동 중(spdNow > 0.20m/s)에는 wait_catch·ready_field·ready·idle 같은 '다리 멈춘 자세'를 절대 그리지 않는다 — 무조건 run.
    if (p && p.kind === "hit" && (p.stage === "air" || p.stage === "ground") && spdNow > 0.20 &&
        !(S.mode === "rtts" && S.rttsAim && i === rttsMyIdx()) &&
        (pose === "wait_catch" || pose === "ready_field" || pose === "ready" || pose === "idle")) {
      f._waitCatch = false;
      pose = "run";
      const _mvx = drawX - _rigPX, _mvz = drawZ - _rigPZ;
      yaw = Math.hypot(_mvx, _mvz) > 0.002 ? Math.atan2(_mvx, _mvz) : (Math.hypot(f.tx - f.x, f.tz - f.z) > 0.05 ? Math.atan2(f.tx - f.x, f.tz - f.z) : yaw);
      stride = clamp(spdNow / 5.5, 0.38, 1.0);
    }
    rig.root.position.set(drawX, 0, drawZ);
    // smoothly damped facing angle (natural human pivot speeds — no robotic 180° instant snaps)
    if (f.drawYaw == null) f.drawYaw = yaw;
    else {
      const dyawS = Math.atan2(Math.sin(yaw - f.drawYaw), Math.cos(yaw - f.drawYaw));
      const turnSpd = (pose === "dive") ? 18
        : (pose === "receive_glove") ? 10.0
        : (pose === "tag_slide") ? 10.0
        : (pose === "throw_seated") ? 10.0
        : (pose === "ground_throw") ? (groundThrow && p && p.relaxedThrow ? 14.0 : 18.0)
        : (pose === "throw") ? (((p && p.recvThrow && p.stage === "windup") || (S.mode === "rtts" && p && p.stage === "windup" && p.holder === i)) ? 12.5 : 6.5)
        : (pose === "run") ? 8.0
        : 3.5;
      f.drawYaw += dyawS * (1 - Math.exp(-(dt || 0.016) * turnSpd));
    }
    rig.root.rotation.set(0, f.drawYaw, 0);
    rig.root.scale.setScalar(1);
    if (pose === "run") {
      const freq = clamp(3.6 + spdNow * 1.15, 4.4, 13.5);   // 17차: 실제 이동 속도 기준(전력질주 9m/s → 상한 13.5rad/s ≈ 4.3보/s) — 발이 지면을 차는 속도가 몸 속도와 맞는다
      f.runPh = (f.runPh || 0) + dtm * freq;
      runPhase = f.runPh + i * 1.3;
    }
    // ground_throw: 포구 자리(공 로컬 좌표)를 현재 그려질 루트 회전(drawYaw) 기준으로 역변환 — 글러브가 정확히 공 위에 내려앉는다
    let scoopBall = null;
    if (groundThrow && p && p.groundScoop && p.groundScoop.owner === p.holder && p.pickupStart && S.throwAnim < 0.36) {
      const yawR = f.drawYaw != null ? f.drawYaw : yaw;
      const cs = Math.cos(yawR), sn = Math.sin(yawR);
      const dxb = p.pickupStart.x - f.x, dzb = p.pickupStart.z - f.z;
      scoopBall = { x: dxb * cs - dzb * sn, y: p.pickupStart.y, z: dxb * sn + dzb * cs };
    }
    // 팔로스루(throw 1.00→1.35)가 끝나는 순간 다음 자세(ready_field/run/idle)로 1프레임에 튀던 것을
    // 직전 팔로스루 포즈 스냅샷에서 0.30초 cross-fade로 이어 준다 (시각 전용 — 판정·루프 불변)
    if (!ftFollow && f._ftSnap) {
      if (pose === "run" && spdNow > 0.20) { f._ftSnap = null; f._ftT = null; }   // 17차: 이미 달리는 중이면 투구 스냅샷 블렌드로 다리를 얼리지 않는다
      else {
        if (f._ftT == null) f._ftT = 0;
        f._ftT += dtm;
        const kfT = clamp(f._ftT / 0.30, 0, 1);
        fadeFrom = f._ftSnap; fadeW = kfT * kfT * (3 - 2 * kfT);
        if (kfT >= 1) { f._ftSnap = null; f._ftT = null; }
      }
    }
    // 13차: run ↔ wait_catch 전환 cross-fade — 14차: caught 직후 글러브 내림은 0.12초(CATCH_DOWN_FADE), 달리기↔포구 대기는 0.22초
    // 17차: 달리기(run)로 넘어가면서 이미 움직이는 중(spdNow > 0.20)이면 정지 스냅샷 블렌드를 버리고 즉시 달리기 사이클을 돌린다
    //   (기존엔 wait_catch 스냅샷이 0.18초 동안 다리를 붙잡고 있어 몸만 미끄러졌다)
    if (f._wcSnap) {
      if (pose === "run" && spdNow > 0.20) { f._wcSnap = null; f._wcT = null; f._wcDur = 0; }
      else {
        f._wcT = (f._wcT || 0) + dtm;
        const wcDur = f._wcDur || 0.22;
        const kW = clamp(f._wcT / wcDur, 0, 1);
        fadeFrom = f._wcSnap; fadeW = kW * kW * (3 - 2 * kW);
        if (kW >= 1) { f._wcSnap = null; f._wcT = null; f._wcDur = 0; }
      }
    }
    // ── 61차: 자세 전환 1프레임 스냅 제거 — 포구/스쿱→송구→대기/이동 경계에서 직전 프레임 로컬 포즈 스냅샷으로 짧게 cross-fade ──
    //   · 시각 전용(판정·물리 0-diff): 로컬 포즈 값만 보간한다. 루트 이동·회전(drawYaw)은 기존 그대로.
    //   · 송구 윈드업(throw/ground_throw/throw_seated)은 초반 0.10~0.12초만(윈드업 62%·seated 45% 상한) — S.throwAnim 0.70 가드에 닿기 전에
    //     fadeW=1 로 끝나므로 릴리스 직전 releaseThrow 가 읽는 _handW·키 포즈가 0-diff 로 유지된다.
    //   · 달리기 중(run, spdNow>0.20)엔 fadeLegs=false 로 상체·팔만 잇고 다리는 새 달리기 사이클(17차 규칙 유지).
    //   · 기존 전용 fade(_ftSnap 팔로스루 종료·_wcSnap 포구 대기)가 켜진 프레임에서는 그쪽이 우선한다.
    if (fadeFrom != null) { f._trSnap = null; f._trT = null; f._trWind = false; }
    else {
      if (!aimPose && rig._poseName && rig._poseName !== pose && rig._localPose) {
        const isThrowWind = !!(isHolder && p && p.throwTarget && (pose === "throw" || pose === "ground_throw" || pose === "throw_seated"));
        const wdur = (p && p.windupDur) || 0.42;
        let tdur;
        if (isThrowWind) tdur = (pose === "throw_seated") ? Math.min(0.12, wdur * 0.45) : Math.min(0.12, wdur * 0.62);
        else if (pose === "receive_glove" || pose === "dive" || pose === "wait_catch") tdur = 0.10;
        else tdur = 0.12;
        tdur = Math.max(0.04, tdur);
        if (isThrowWind && S.throwAnim > 0.70) tdur = 0;   // 이미 릴리스 가드 구역이면 시작하지 않는다
        if (tdur > 0) { f._trSnap = rig._localPose; f._trT = 0; f._trDur = tdur; f._trWind = isThrowWind; }
      }
      if (f._trSnap) {
        f._trT = (f._trT || 0) + dtm;
        const kTr = clamp(f._trT / (f._trDur || 0.12), 0, 1);
        if (kTr >= 1 || (f._trWind && S.throwAnim > 0.70)) { f._trSnap = null; f._trT = null; f._trWind = false; }
        else { fadeFrom = f._trSnap; fadeW = kTr * kTr * (3 - 2 * kTr); }
      }
    }
    // 61차: ground_throw 진입 scoopEntry(직전 프레임 재귀 블렌드)와 새 스냅샷 fade 가 겹치면 이중 보간으로 떨린다 → fade 구간엔 entry=0
    const entryUse = (f._trSnap && fadeFrom === f._trSnap) ? 0 : scoopEntry;
    let recvStretch = 0;
    if (pose === "receive_glove" && S.mode === "rtts" && p && p.kind === "hit" && p.rttsUserThrow) {
      const bdS = Math.hypot(S.ball.x - f.x, S.ball.z - f.z);
      const closeK = clamp(1 - bdS / 13, 0, 1);
      recvStretch = (f.receiveT > 0) ? closeK * clamp(f.receiveT / 0.40, 0, 1) : closeK * closeK * 0.55;
    }
    poseFielder(rig, pose, { arm: armVal, dive: diveT, diveReady: diveReady, tagUp: pose === "dive" && !!p && !!p.diveTag, now: now, seed: i * 1.7, dt: dt, runPhase: runPhase, stride: stride, infield: infieldThrow, throwStyle: !aimPose && (pose === "throw" || pose === "ground_throw") && p && p.throwStyle ? p.throwStyle : null, holdBlend: holdBlend, holdPose: holdPose, recvRetime: recvRetime, stretch: recvStretch, gaze: ((pose === "throw" && infieldThrow) || pose === "ground_throw") ? gazeOff : runGaze, gazePitch: runGazePitch, gazeLim: runGazeLim, gloveUp: gloveUpRun, tag: tagProg, groundScoop: groundThrow, scoopBall: scoopBall, scoopTl: groundThrow && p && p.groundScoop ? p.groundScoop.tl : null, entry: entryUse, prevPose: rig._localPose, hipSep: groundThrow ? 0.85 : 0.20, catchRetime: catchRetime, windupDur: (p && p.windupDur) || 0.42, catchEl0: (p && p._catchEl0) || 0, fadeFrom: fadeFrom, fadeW: fadeW, fadeLegs: !(pose === "run" && spdNow > 0.20) });   // 17차: 달리기 중엔 cross-fade에서 다리(하체)만 빼고 상체·팔만 블렌드 — 다리 얼어붙은 이동 0
    if (ftFollow) f._ftSnap = rig._localPose;
    // cache the rendered glove & throwing-hand world positions (keeps the ball glued to the hand on dive-stop throws)
    if (rig.handLocalL) { rigWorld(rig, rig.handLocalL[0], rig.handLocalL[1], rig.handLocalL[2], _V7); f._gloveW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
    if (rig.handLocalR) { rigWorld(rig, rig.handLocalR[0], rig.handLocalR[1], rig.handLocalR[2], _V7); f._handW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
  }
}

// world-space release point of the posed delivery (the ball leaves the throwing hand at PITCH_RELEASE_A)
// 34차: 손 좌표를 포즈 수식만으로 계산한다(순수 함수 pitcherReleaseHand) — 라이브 RIGS.pitcher 자세를 덮어쓰지 않는다.
//   form 을 넘기면 그 폼(예: 미리보기는 홈 투수의 폼)으로, 생략하면 현재 마운드 투수(수비팀)의 시그니처 폼으로 계산한다.
function pitcherReleasePoint(form) {
  const p = S.pitcher;
  let pf = form;
  if (pf === undefined) {
    const pe = (typeof pitcherOf === "function") ? pitcherOf(fieldingTeam()) : null;
    pf = (typeof sigPitcherFormFor === "function" && pe) ? sigPitcherFormFor(pe.name) : null;
  }
  const ph = (typeof pitcherReleaseHand === "function") ? pitcherReleaseHand(pf) : { x: 0.13, y: 1.7276, z: 0.76 };
  // root sits at (p.x, 0.265, p.z) rotated yaw π → local +x maps to world −x, local +z to world −z
  return { x: p.x - ph.x, y: 0.265 + ph.y, z: p.z - ph.z };
}

function syncPitcher(now, dt) {
  const p = S.pitcher, rig = RIGS.pitcher;
  const fieldT = TEAMS[fieldingTeam()];
  const pe = pitcherOf(fieldingTeam());
  if (rig.teamKey !== fieldT.key + "~" + pe.num + ":" + pe.name) dressRig(rig, fieldT, pe.num, pe.name);
  const moving = Math.hypot(p.tx - p.x, p.tz - p.z) > 0.5 || Math.hypot(p.vx || 0, p.vz || 0) > 0.10;
  const onMound = Math.hypot(p.x, p.z - MOUND_Z) < 2.6;
  const gy = onMound ? 0.265 : 0;
  let mode = "field", pose = "ready", yaw = Math.PI, anim = 0.03;
  if (S.phase === "windup" || S.phase === "pitch") { mode = "pitch"; yaw = Math.PI; anim = clamp(S.pitchAnim, 0, PITCH_RECOVER_END); }
  else if (S.phase === "dead" && S.pitchAnim > 0.001 && !S.play) { mode = "pitch"; yaw = Math.PI; anim = clamp(S.pitchAnim, 0, PITCH_RECOVER_END); }
  else if (S.phase === "pre" || S.phase === "aim" || S.phase === "gauge") { mode = "pitch"; yaw = Math.PI; anim = S.pitchAnim > 0.001 ? clamp(S.pitchAnim, 0, PITCH_RECOVER_END) : 0.02; }
  else if (p.diveT > 0) { mode = "field"; pose = "dive"; yaw = p.diveYaw; }
  else if (S.phase === "play" && S.play && S.play.kind === "hit" && S.play.stage === "caught" && S.play.caughtBy === 7) {
    // 14차: 포구 후 만세(wait_catch) 대신 가슴 높이 ready — 움직이면 즉시 run (다리 고정 이동 0)
    mode = "field";
    const mvC = Math.hypot(p.tx - p.x, p.tz - p.z) > 0.5 || Math.hypot(p.vx || 0, p.vz || 0) > 0.10;
    if (mvC) { pose = "run"; yaw = Math.atan2(p.tx - p.x, p.tz - p.z); } else { pose = "ready"; yaw = Math.atan2(-p.x, -p.z); }
  }
  else if (S.phase === "play" && S.mode === "rtts" && S.rttsAim && S.rttsPos === "P" && S.play && S.play.kind === "hit" && !S.play.ended && ((S.play.stage === "hold" && S.play.holder === 7) || (S.play.stage === "caught" && S.play.caughtBy === 7))) {
    // 39차: 투수(내 선수) 정밀 송구 조준 중 천천히 송구 준비 동작
    mode = "field"; pose = "throw";
    const tbP = basePos(S.rttsAim.base); yaw = Math.atan2(tbP.x - p.x, tbP.z - p.z);
  }
  else if (S.phase === "play" && S.play && S.play.kind === "hit" && S.play.stage === "hold" && S.play.holder === 7) { mode = "field"; if (moving && S.mode === "rtts") { pose = "run"; yaw = Math.atan2(p.tx - p.x, p.tz - p.z); } else { pose = "ready"; yaw = Math.atan2(-p.x, -p.z); } }
  else if (S.phase === "play" && S.play && S.play.stage === "windup" && S.play.holder === 7) {
    mode = "field"; pose = "throw";
    const tp = basePos(S.play.throwTarget); yaw = Math.atan2(tp.x - p.x, tp.z - p.z);
  } else if (p.throwFollowT > 0) {
    // need to keep the quick-throw follow-through on screen for 0.30s after release (no snap back to idle at release)
    mode = "field"; pose = "throw"; yaw = p.throwYaw != null ? p.throwYaw : yaw;
  } else if (moving) { mode = "field"; pose = "run"; yaw = Math.atan2(p.tx - p.x, p.tz - p.z); }
  else { mode = "field"; pose = (S.phase === "play") ? "idle" : "ready"; }
  rig.root.position.set(p.x, gy, p.z);
  rig.root.rotation.set(0, yaw, 0);
  if (mode === "pitch") {
    posePitcher(rig, anim, { now: now, form: (typeof sigPitcherFormFor === "function") ? sigPitcherFormFor(pe.name) : null });
  } else {
    if (pose === "run") p.runPh = (p.runPh || 0) + (dt || 0.016) * 9.6;
    const _pAimP = !!(S.mode === "rtts" && S.rttsAim && S.rttsPos === "P" && S.play && ((S.play.stage === "hold" && S.play.holder === 7) || (S.play.stage === "caught" && S.play.caughtBy === 7)));
    const pThrowArm = (pose === "throw")
      ? (_pAimP ? clamp(S.rttsAim.arm || 0, 0, 1)
        : ((S.phase === "play" && S.play && S.play.stage === "windup" && S.play.holder === 7)
          ? S.throwAnim : 1.0 + (1 - clamp(p.throwFollowT / 0.30, 0, 1)) * 0.35))
      : 0;
    // 14차: 투수 포구 직후 자세 전환(wait_catch → ready) 짧은 cross-fade (시각 전용)
    let pFadeFrom = null, pFadeW = 1;
    const _pCaught = !!(S.phase === "play" && S.play && S.play.kind === "hit" && S.play.stage === "caught" && S.play.caughtBy === 7);
    if (_pCaught) { if (p._pitCatchPose !== pose) { p._pitCatchPose = pose; p._wcSnap = rig._localPose; p._wcT = 0; p._wcDur = CATCH_DOWN_FADE; } }
    else p._pitCatchPose = null;
    if (p._wcSnap) {
      p._wcT = (p._wcT || 0) + (dt || 0.016);
      const kP = clamp(p._wcT / (p._wcDur || CATCH_DOWN_FADE), 0, 1);
      pFadeFrom = p._wcSnap; pFadeW = kP * kP * (3 - 2 * kP);
      if (kP >= 1) { p._wcSnap = null; p._wcT = null; }
    }
    poseFielder(rig, pose, { arm: pThrowArm, dive: p.diveT > 0 ? 1 - p.diveT / (p.diveDur || 0.62) : 0, now: now, seed: 3.1, dt: dt, runPhase: pose === "run" ? p.runPh : null, infield: pose === "throw" && (_pAimP || !!(S.play && S.play.quickThrow)), throwStyle: (pose === "throw" && !_pAimP && S.play && S.play.holder === 7) ? S.play.throwStyle : null, fadeFrom: pFadeFrom, fadeW: pFadeW });
    if (rig.glove) rig.glove.visible = true;
    // cache the pitcher's posed glove / throwing-hand world positions too (holdBallAtFielder glues the ball to them while he is the throw holder)
    if (rig.handLocalL) { rigWorld(rig, rig.handLocalL[0], rig.handLocalL[1], rig.handLocalL[2], _V7); p._gloveW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
    if (rig.handLocalR) { rigWorld(rig, rig.handLocalR[0], rig.handLocalR[1], rig.handLocalR[2], _V7); p._handW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
  }
  // remember where the ball is while it is still in the throwing hand
  rig.handWorldR.set(p.x, gy, p.z);
  if (mode === "pitch" && rig.pitchHand) {
    rigWorld(rig, rig.pitchHand.x, rig.pitchHand.y, rig.pitchHand.z, rig.handWorldR);
  }
}

// ── pitch 모드 홈 플레이: CATCHER_Z 크라우치 ↔ 홈플레이트 앞 수신 자세(receive_glove/tag_slide, z=0.42) 크로스페이드 ──
//   poseCrouch와 poseFielder는 리그의 모든 노드 변환을 직접 덮어쓰므로, 전환(PITCH_HOME_STEP) 동안만 두 포즈를
//   각각 계산해 노드별 position/quaternion/scale을 보간한다(시각 전용 — 판정·물리·Math.random 무관).
const HOME_RECV_Z = 0.42;      // bat 모드 홈 수신 자세와 같은 자리
const PITCH_HOME_STEP = 0.34;  // 크라우치 → 홈 수신 자세로 올라와 걸어 나가는 시간(초)
function catSnapInit(rig) {
  if (rig._snapNodes) return;
  rig._snapNodes = [];
  rig.root.traverse((o) => { rig._snapNodes.push(o); });
  const n = rig._snapNodes.length;
  rig._snapA = { pos: new Float32Array(n * 3), quat: new Float32Array(n * 4), scale: new Float32Array(n * 3), hl: [0, 0, 0], hr: [0, 0, 0] };
  rig._snapB = { pos: new Float32Array(n * 3), quat: new Float32Array(n * 4), scale: new Float32Array(n * 3), hl: [0, 0, 0], hr: [0, 0, 0] };
}
function catSnap(rig, dst) {
  const nodes = rig._snapNodes;
  for (let i = 0; i < nodes.length; i++) {
    const o = nodes[i], i3 = i * 3, i4 = i * 4;
    dst.pos[i3] = o.position.x; dst.pos[i3 + 1] = o.position.y; dst.pos[i3 + 2] = o.position.z;
    dst.quat[i4] = o.quaternion.x; dst.quat[i4 + 1] = o.quaternion.y; dst.quat[i4 + 2] = o.quaternion.z; dst.quat[i4 + 3] = o.quaternion.w;
    dst.scale[i3] = o.scale.x; dst.scale[i3 + 1] = o.scale.y; dst.scale[i3 + 2] = o.scale.z;
  }
  const hl = rig.handLocalL, hr = rig.handLocalR;
  if (hl) { dst.hl[0] = hl[0]; dst.hl[1] = hl[1]; dst.hl[2] = hl[2]; }
  if (hr) { dst.hr[0] = hr[0]; dst.hr[1] = hr[1]; dst.hr[2] = hr[2]; }
}
function catSnapBlend(rig, w) {   // w=0 → _snapA, w=1 → _snapB
  const nodes = rig._snapNodes, A = rig._snapA, B = rig._snapB;
  for (let i = 0; i < nodes.length; i++) {
    const o = nodes[i], i3 = i * 3, i4 = i * 4;
    o.position.set(lerp(A.pos[i3], B.pos[i3], w), lerp(A.pos[i3 + 1], B.pos[i3 + 1], w), lerp(A.pos[i3 + 2], B.pos[i3 + 2], w));
    let bx = B.quat[i4], by = B.quat[i4 + 1], bz = B.quat[i4 + 2], bw = B.quat[i4 + 3];
    const ax = A.quat[i4], ay = A.quat[i4 + 1], az = A.quat[i4 + 2], aw = A.quat[i4 + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    o.quaternion.set(lerp(ax, bx, w), lerp(ay, by, w), lerp(az, bz, w), lerp(aw, bw, w)).normalize();
    o.scale.set(lerp(A.scale[i3], B.scale[i3], w), lerp(A.scale[i3 + 1], B.scale[i3 + 1], w), lerp(A.scale[i3 + 2], B.scale[i3 + 2], w));
  }
  rig.handLocalL = [lerp(A.hl[0], B.hl[0], w), lerp(A.hl[1], B.hl[1], w), lerp(A.hl[2], B.hl[2], w)];
  rig.handLocalR = [lerp(A.hr[0], B.hr[0], w), lerp(A.hr[1], B.hr[1], w), lerp(A.hr[2], B.hr[2], w)];
}

function syncCatcherAndUmp(now, dt) {    const pl = S.play;
  const dtc = Math.max(syncAnimDtFloor, dt || 0.016);
  const homePlay = !!(pl && pl.kind === "hit" && !pl.ended && (pl.throwTarget === 4 || pl.cutoffToHome || (pl.stage === "hold" && pl.throwTarget === 4)));
  const showCatcher = S.mode === "pitch" || S.mode === "rtts" || homePlay;
  const showUmp = S.mode === "pitch";
  const cat = RIGS.catcher;
  setRigVisible(cat, showCatcher);
  setRigVisible(RIGS.ump, showUmp);
  // pitch 모드 홈 플레이 전환 계수(_hpK: 0=크라우치, 1=홈 수신 자세). 홈 플레이가 끝나면 남은 태그 상태도 정리한다.
  let hpK = cat._hpK || 0;
  if (S.mode === "pitch") {
    if (homePlay) hpK = Math.min(1, hpK + dtc / PITCH_HOME_STEP);
    else hpK = Math.max(0, hpK - dtc / PITCH_HOME_STEP);
  } else hpK = 0;
  cat._hpK = hpK;
  if (!homePlay) cat._tag = null;
  const hpW = smooth(0, 1, hpK);
  if (showCatcher) {
    const fieldT = TEAMS[fieldingTeam()];
    const cnum = fieldT.lineup[8].num;
    const cname = fieldT.lineup[8].name;
    if (cat.teamKey !== fieldT.key + ":" + cnum + ":" + cname) dressRig(cat, fieldT, cnum, cname);
    if (S.mode === "rtts" && S.rttsPos === "C" && S.phase === "play" && pl && pl.kind === "hit" && !pl.ended && !homePlay) {
      syncRttsCatcherActive(now, dtc);
    } else if (homePlay) {
      // stand just in front of home plate facing the incoming throw with glove out
      const cx = 0, cz = HOME_RECV_Z;
      const fromF = (pl.holder != null && pl.stage !== "throw") ? getDefender(pl.holder) : null;
      const fx = fromF ? fromF.x : S.ball.x;
      const fz = fromF ? fromF.z : S.ball.z;
      const yaw = Math.atan2(fx - cx, fz - cz);
      cat._hpYaw = yaw;
      // 홈 슬라이딩 태그(시각 전용): 송구 도착 후 주자가 들어올 때 포수가 글러브를 낮게 주자 쪽으로 찍고 돌아온다
      let ctag = null, cyaw = yaw;
      const htg = cat._tag;
      if (htg) {
        if (htg.delay > 0) htg.delay = Math.max(0, htg.delay - dtc);
        else {
          htg.t += dtc;
          if (htg.t >= htg.dur) cat._tag = null;
          else {
            ctag = htg.t / htg.dur;
            const dTy = Math.atan2(Math.sin(htg.yaw - yaw), Math.cos(htg.yaw - yaw));
            cyaw = yaw + dTy * Math.min(1, ctag * 2.2);
          }
        }
      }
      // bat 모드는 기존 그대로(w=1). pitch 모드는 홈 플레이 진입 시 크라우치→홈 수신 자세로 크로스페이드한다.
      const w = (S.mode === "pitch") ? hpW : 1;
      // 3차: RTTS 내 선수가 홈으로 송구하면 포수가 홈(베이스) 쪽으로 글러브를 길게 뻗는 스트레치 수신
      let hst = 0;
      if (S.mode === "rtts" && pl.rttsUserThrow) {
        if (pl.stage === "throw" || pl.stage === "after") hst = clamp(1 - Math.hypot(S.ball.x, S.ball.z - HOME_RECV_Z) / 15, 0, 1);
        else if (pl.stage === "windup") hst = 0.45;
      }
      if (w < 1) {
        catSnapInit(cat);
        cat.root.position.set(0, 0, CATCHER_Z); cat.root.rotation.set(0, 0, 0);
        poseCrouch(cat, "catcher", { now: now, dt: dt });
        catSnap(cat, cat._snapA);
        cat.root.position.set(cx, 0, cz); cat.root.rotation.set(0, cyaw, 0);
        if (ctag != null) poseFielder(cat, "tag_slide", { now: now, dt: dt, tag: ctag });
        else poseFielder(cat, "receive_glove", { now: now, dt: dt, stretch: hst });
        catSnap(cat, cat._snapB);
        catSnapBlend(cat, w);
      } else {
        cat.root.position.set(cx, 0, cz);
        cat.root.rotation.set(0, cyaw, 0);
        if (ctag != null) poseFielder(cat, "tag_slide", { now: now, dt: dt, tag: ctag });
        else poseFielder(cat, "receive_glove", { now: now, dt: dt, stretch: hst });
      }
      if (cat.handLocalL) { rigWorld(cat, cat.handLocalL[0], cat.handLocalL[1], cat.handLocalL[2], _V7); cat._gloveW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
      if (cat.handLocalR) { rigWorld(cat, cat.handLocalR[0], cat.handLocalR[1], cat.handLocalR[2], _V7); cat._handW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
    } else {
      const prevYaw = cat._hpYaw != null ? cat._hpYaw : 0;
      const _rttsPitchLike = S.mode === "pitch" || (S.mode === "rtts" && S.phase !== "play");
      const aimTgt = (isPitchCtrl() && (S.phase === "aim" || S.phase === "gauge" || S.phase === "windup")) ? S.aim : null;
      const tossP = (S.mode === "pitch" && S.toss) ? clamp(S.toss.t / S.toss.wind, 0, 1.15) : null;
      // 투구 모드 파울/파울팁 반응: 타구 순간부터 0.46초 동안 포수 미트·고개·상체가 짧게 반응한다 (시각 전용)
      const foulOn = (_rttsPitchLike && pl && pl.kind === "hit" && pl.foulContact && pl.t < 0.46);
      // 파울 타구가 날아가는 동안 포수는 고개를 돌려 공을 따라간다 (시각 전용)
      const foulWatchYaw = (_rttsPitchLike && pl && pl.kind === "hit" && !pl.ended && (pl.foulContact || pl.foul) && !pl.caught && !pl.foulFlyOut)
        ? clamp(Math.atan2(S.ball.x, S.ball.z - CATCHER_Z), -1.15, 1.15) : 0;
      if (S.mode === "pitch" && hpW > 0) {
        // 홈 플레이 종료 후 복귀: 홈 수신 자세(0.42, prevYaw) → CATCHER_Z 크라우치 크로스페이드 (w: 1→0)
        catSnapInit(cat);
        cat.root.position.set(0, 0, HOME_RECV_Z); cat.root.rotation.set(0, prevYaw, 0);
        poseFielder(cat, "receive_glove", { now: now, dt: dt });
        catSnap(cat, cat._snapA);
        cat.root.position.set(0, 0, CATCHER_Z); cat.root.rotation.set(0, 0, 0);
        poseCrouch(cat, "catcher", { now: now, dt: dt, mitt: S.mitt, aim: aimTgt, toss: tossP, foulT: foulOn ? pl.t : null, foulSide: foulOn ? (pl.spray >= 0 ? 1 : -1) : 0, watchYaw: foulWatchYaw });
        catSnap(cat, cat._snapB);
        catSnapBlend(cat, 1 - hpW);
      } else if (S.mode === "rtts" && S.rttsSteal && (S.rttsSteal.phase === "windup" || S.rttsSteal.phase === "throw" || S.rttsSteal.phase === "after") && rttsStealCatcherPose(now, dtc, cat)) {
        // 포수(내 선수) 도루 저지 송구 포즈 — rttsStealCatcherPose가 cat을 직접 구동
        // 59차: 진입 1프레임 스냅 제거 — 도루 윈드업 첫 0.15초(anim 0→0.30) 동안 직전 크라우치 자세에서 가슴 gather 로 cross-fade (시각 전용)
        const stS = S.rttsSteal;
        const eIn = stS.phase === "windup" ? smooth(0, 0.30, stS.anim) : 1;
        catSnapInit(cat);
        if (eIn < 1) {
          cat.root.position.set(0, 0, CATCHER_Z); cat.root.rotation.set(0, 0, 0);
          poseCrouch(cat, "catcher", { now: now, dt: dt });
          catSnap(cat, cat._snapA);
          rttsStealCatcherPose(now, dtc, cat);
          catSnap(cat, cat._snapB);
          catSnapBlend(cat, eIn);
        }
        cat._wasSteal = true;
      } else {
        // 59차: 도루 저지 송구 종료(phase after → S.rttsSteal 해제) 뒤 크라우치로 1프레임에 돌아가던 스냅 — 직전 송구 자세에서 0.18초 cross-fade (시각 전용)
        if (cat._wasSteal) { catSnapInit(cat); catSnap(cat, cat._snapA); cat._stealExitT = 0; cat._wasSteal = false; }
        cat.root.position.set(0, 0, CATCHER_Z);
        cat.root.rotation.set(0, 0, 0);
        poseCrouch(cat, "catcher", { now: now, dt: dt, mitt: S.mitt, aim: aimTgt, toss: tossP, foulT: foulOn ? pl.t : null, foulSide: foulOn ? (pl.spray >= 0 ? 1 : -1) : 0, watchYaw: foulWatchYaw });
        if (cat._stealExitT != null) {
          cat._stealExitT += dtc;
          const kw = clamp(cat._stealExitT / 0.18, 0, 1);
          if (kw >= 1) cat._stealExitT = null;
          else { catSnap(cat, cat._snapB); catSnapBlend(cat, kw * kw * (3 - 2 * kw)); }
        }
      }
      if (cat.handLocalL) { rigWorld(cat, cat.handLocalL[0], cat.handLocalL[1], cat.handLocalL[2], _V7); cat._gloveW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
      if (cat.handLocalR) { rigWorld(cat, cat.handLocalR[0], cat.handLocalR[1], cat.handLocalR[2], _V7); cat._handW = { x: _V7.x, y: _V7.y, z: _V7.z }; }
    }
  }
  if (!showUmp) return;
  // umpire sets up in the inside slot (batter's side, between catcher and batter) so his mask
  // never stacks dead-centre on top of the catcher's mask from the centre-field camera
  RIGS.ump.root.position.set(-0.44, 0, -2.12); RIGS.ump.root.rotation.set(0, 0.17, 0);
  poseCrouch(RIGS.ump, "ump", { now: now, dt: dt });
}

function syncBatter(now, dt) {
  const rig = RIGS.batter;
  const wu = S.walkup;
  if (wu && wu.role !== "runner") {
    // ── 31차: 타석 등장·퇴장 연출 — 더그아웃↔타석을 걸어 들어오고(배트 들고) / 고개 숙이고 걸어 나간다 ──
    const team = TEAMS[wu.teamKey] || TEAMS[battingTeam()];
    const info = wu.info || { num: 0, name: "", avg: ".000" };
    if (rig.teamKey !== team.key + ":" + info.num + ":" + info.name) dressRig(rig, team, info.num, info.name);
    const u = clamp(wu.t / wu.dur, 0, 1);
    const e = u * u * (3 - 2 * u);
    rig.root.position.set(lerp(wu.from.x, wu.to.x, e), 0, lerp(wu.from.z, wu.to.z, e));
    rig.root.rotation.set(0, wu.yaw, 0);
    rig.root.scale.setScalar(1);
    rig.root.visible = true;
    // 45차: 입장(wu.headDown=false)은 야수 전력질주 대신 느긋한 걷기 리듬 + 배트 캐리 자세(carryBat).
    //   퇴장(wu.headDown=true)은 기존 그대로(고개 숙임 + 배트 숨김 · runPh 7.4 · stride 0.36).
    wu.runPh = (wu.runPh || 0) + (dt || 0.016) * (wu.headDown ? 7.4 : 6.3);
    poseFielder(rig, "run", { now: now, seed: 1.3, runPhase: wu.runPh, dt: dt, showGlove: false, stride: wu.headDown ? 0.36 : 0.42, gazePitch: wu.headDown ? 0.62 : null, carryBat: !wu.headDown });
    if (rig.glove) rig.glove.visible = false;
    if (wu.headDown) hideBat(rig);
    else if (rig.handLocalR) {
      // 45차: 배트는 오른손이 그립 중간(손에서 9cm 위)을 쥐고 오른 어깨 앞에서 위·뒤로 비스듬히 세워진 자세 — 손과 배트가 한 몸으로 안정적으로 움직인다
      const bdx = 0.14, bdy = 0.94, bdz = -0.31;
      const bl = Math.hypot(bdx, bdy, bdz) || 1;
      const ux = bdx / bl, uy = bdy / bl, uz = bdz / bl;
      placeBat(rig, rig.handLocalR[0] - ux * 0.09, rig.handLocalR[1] - uy * 0.09, rig.handLocalR[2] - uz * 0.09, ux, uy, uz);
    }
    return;
  }
  // keep the batter rig visible through contact, extension & follow-through (and the bat drop at 0.30s)
  // before the runner rig takes over — so the full swing is always on screen, even on regular hits
  const plHold = S.play;
  const followHold = !!(plHold && plHold.kind === "hit" && !plHold.batFlip && plHold.t < 0.32 && !plHold.ended);
  const show = !S.batterLeftBox || followHold;
  setRigVisible(rig, show);
  if (!show) { hideBat(rig); return; }
  const bt = TEAMS[battingTeam()];
  const bat = currentBatter();
  if (rig.teamKey !== bt.key + ":" + bat.num + ":" + bat.name) dressRig(rig, bt, bat.num, bat.name);
  const walk = (S.play && S.play.batFlip) ? batterWalk(S.play.batFlipT) : null;
  const wx = BATTER_BOX.x + (walk ? walk.x : 0), wz = BATTER_BOX.z + (walk ? walk.z : 0), wyaw = walk ? walk.yaw : 0;
  rig.root.position.set(wx, 0, wz);
  rig.root.rotation.set(0, wyaw, 0);
  rig.root.scale.setScalar(1);
  poseBatter(rig, { now: now, dt: dt, form: (typeof sigBatterFormFor === "function") ? sigBatterFormFor(bat.name) : null });
}

// 슬라이딩으로 들어가는 베이스(2·3·홈)별 주루 방향(yaw) — 터치 후 유지·기립 자세에서도 같은 방향을 쓴다
function slideYawFor(base) {
  const from = base === 2 ? BASE_POS[1] : (base === 3 ? BASE_POS[2] : BASE_POS[3]);
  const to = base === 4 ? HOME_POS : BASE_POS[base];
  return Math.atan2(to.x - from.x, to.z - from.z);
}
// 슬라이딩 허용 조건: 인플레이 타구 주루 중에만, 홈런 산책(hrTrot)·볼넷 조깅·파울은 제외.
// 이 엔진의 인플레이 타구 주루는 모두 전력질주(10.3m/s)라 송구가 살아 있는 한 2·3루·홈에서 슬라이딩한다.
function canSlideToBase(r, wp) {
  if (r.hrTrot) return false;
  if ((r.speed || 0) >= 15) return false;   // 홈런 트롯 등 여유 주루 제외
  if (r.delay > 0) return false;
  const play = S.play;
  const isHit = !!(play && play.kind === "hit" && !play.ended && !play.hr && !play.foulContact && !play.foul);
  if (!isHit) return false;
  if (wp === 2) return r.cur === 1 && r.dest >= 2;      // 기존 1B→2B 슬라이딩 유지
  if (wp === 3) return r.cur === 2 && r.dest === 3;      // 2B→3B
  if (wp === 4) return r.cur === 3 && r.dest === 4;      // 3B→홈
  return false;
}
function syncRunners(now, dt) {
  let slot = 0;
  for (let i = 0; i < ENG.rings.length; i++) ENG.rings[i].visible = false;
  for (let i = 0; i < S.runners.length && slot < RIGS.runners.length; i++) {
    const r = S.runners[i];
    const plNow = S.play;
    const holdBatter = !!(plNow && plNow.kind === "hit" && !plNow.batFlip && plNow.t < 0.32 && !plNow.ended);
    if (r.isBatter && (!S.batterLeftBox || holdBatter)) continue;
    if (r.state === "out" && (r.outT || 0) > 0.85) continue;
    if (r.state === "score" && r.slideOn && r.slideWp === 4) {
      // 홈 슬라이딩은 도착 후 0.50s 유지 + 0.25s 기립 + 0.20s 여유(합 0.95s) 뒤 사라짐 — 플레이가 끝난 dead 구간에서도 같은 벽시계로 진행
      r.scoreAnimT = (r.scoreAnimT || 0) + (dt || 0.016);
      if (r.scoreAnimT > 0.95) continue;
    } else if (r.state === "score" && (r.scoreT || 0) > 0.6) continue;
    const rig = RIGS.runners[slot];
    const team = TEAMS[r.team];
    const ent = team.lineup[(r.isBatter ? S.orderIdx[r.team] : (r.orig * 3)) % 9];
    if (rig.teamKey !== team.key + ":" + ent.num + ":" + ent.name) dressRig(rig, team, ent.num, ent.name);
    let pose = "idle", yaw = Math.PI, runPhase = null, slideVal = null, slideRise = 0, sprintVal = 0, slideEntry = 1, slideRun = null;
    let drawX = r.x, drawZ = r.z;
    if (r.state === "run") {
      pose = "run";
      const wp = r.cur + 1; const tgt = wp === 4 ? HOME_POS : BASE_POS[wp];
      yaw = Math.atan2(tgt.x - r.x, tgt.z - r.z);
      // 2루 도전 구간(1B→2B, dest 2 이상)은 전력질주 리듬(12.2)으로 달리고,
      // 2·3루·홈 모두 베이스 3.8m 전부터 피트퍼스트 슬라이딩 진입(3루·홈은 canSlideToBase로 홈런/볼넷 제외)
      const to2B = wp === 2 && r.dest >= 2 && canSlideToBase(r, 2);
      const slideHere = to2B || canSlideToBase(r, wp);
      // time-accumulated stride phase (distance-based (x+z) froze on the 1B→2B diagonal)
      r.runPh = (r.runPh || 0) + (dt || 0.016) * (to2B ? 12.2 : 10.4);
      runPhase = r.runPh + i * 1.7;
      if (slideHere) {
        const dBase = Math.hypot(tgt.x - r.x, tgt.z - r.z);
        if (r.slideOn && (r.slideWp !== wp || dBase > SLIDE_2B_ZONE)) { r.slideOn = false; r.slideDust = false; r.slideDust2 = false; r.slideT = 0; }
        if (!r.slideOn && dBase <= SLIDE_2B_ZONE) {
          r.slideOn = true; r.slideWp = wp;
          // 진입 블렌드용: 슬라이딩으로 바꾸기 직전 달리기 자세(그 프레임의 스트라이드 위상 그대로)
          r.slideRun = evalRunPose(r.runPh + i * 1.7, 1.0, to2B ? 1 : 0);
        }
        if (r.slideOn) {
          r.slideT = clamp((SLIDE_2B_ZONE - dBase) / SLIDE_2B_ZONE, 0, 1);
          if (!r.slideDust) {
            r.slideDust = true;
            // 슬라이딩 시작 흙먼지: 흙 위에 낮게 깔렸다가 퍼지며 사라진다 (이전엔 위로 2~8m/s 튀어 공중에 떴다)
            const dl = Math.hypot(tgt.x - r.x, tgt.z - r.z) || 1;
            spawnSlideDust(r.x, r.z, (tgt.x - r.x) / dl, (tgt.z - r.z) / dl, 14);
          }
          if (!r.slideDust2 && dBase <= 1.15) {
            r.slideDust2 = true;
            // 베이스에 닿는 순간 한 번 더: 베이스 주변 흙 위로 낮게 퍼지는 먼지
            const dl2 = Math.hypot(tgt.x - r.x, tgt.z - r.z) || 1;
            spawnSlideDust(tgt.x - (tgt.x - r.x) / dl2 * 0.15, tgt.z - (tgt.z - r.z) / dl2 * 0.15, (tgt.x - r.x) / dl2, (tgt.z - r.z) / dl2, 8);
          }
          pose = "slide"; slideVal = r.slideT; runPhase = null;
          slideEntry = clamp(r.slideT / 0.42, 0, 1); slideRun = r.slideRun || null;
        } else if (to2B) sprintVal = 1;
      } else if (r.slideOn && r.slideWp !== wp) {
        r.slideOn = false; r.slideWp = null; r.slideDust = false; r.slideDust2 = false; r.slideT = 0;
      }
    } else if (r.state === "retreat") {
      pose = "run"; const bp = BASE_POS[r.cur]; yaw = Math.atan2(bp.x - r.x, bp.z - r.z);
      r.runPh = (r.runPh || 0) + (dt || 0.016) * 9.8;
      runPhase = r.runPh + i * 1.7;
    } else if (r.state === "lead") {
      const nb2 = r.cur === 3 ? HOME_POS : BASE_POS[r.cur + 1];
      yaw = Math.atan2(nb2.x - r.x, nb2.z - r.z);
      pose = "ready";
    } else if (r.state === "hold" && r.slideOn && r.slideWp === r.cur && (r.cur === 2 || r.cur === 3)) {
      // 2·3루 슬라이딩 도착: 베이스 터치 자세(sp=1.0)를 0.50초 유지했다가 0.25초에 걸쳐 일어선다
      if (r.slideHoldT == null) r.slideHoldT = 0.50;
      r.slideHoldT -= (dt || 0.016);
      const slideYaw = slideYawFor(r.cur);
      if (r.slideHoldT > 0) {
        pose = "slide"; slideVal = 1.0; yaw = slideYaw;
      } else {
        r.slideRiseT = (r.slideRiseT || 0) + (dt || 0.016);
        const w = clamp(r.slideRiseT / 0.25, 0, 1);
        if (w >= 1) {
          r.slideOn = false; r.slideWp = null; r.slideDust = false; r.slideDust2 = false; r.slideT = 0; r.slideHoldT = null; r.slideRiseT = 0;
          pose = "idle"; yaw = Math.PI;
        } else {
          pose = "slide"; slideVal = 1.0; slideRise = w; runPhase = null;
          const dyaw = Math.atan2(Math.sin(Math.PI - slideYaw), Math.cos(Math.PI - slideYaw));
          yaw = slideYaw + dyaw * (w * w * (3 - 2 * w));
        }
      }
    } else if (r.state === "score" && r.slideOn && r.slideWp === 4) {
      // 홈 슬라이딩 도착: 0.50초 터치 자세 유지 → 0.25초 기립 → 0.20초 서 있다가 사라짐(합 0.95s)
      // 득점 콜아웃은 그 위에 뜨고, 플레이 종료·다음 타석 전환보다 먼저 끝나 끊기지 않는다
      if (r.scoreHoldT == null) r.scoreHoldT = 0.50;
      r.scoreHoldT -= (dt || 0.016);
      const slideYaw = slideYawFor(4);
      if (r.scoreHoldT > 0) {
        pose = "slide"; slideVal = 1.0; yaw = slideYaw;
      } else {
        r.scoreRiseT = (r.scoreRiseT || 0) + (dt || 0.016);
        const w = clamp(r.scoreRiseT / 0.25, 0, 1);
        if (w >= 1) {
          pose = "idle"; yaw = Math.PI;
        } else {
          pose = "slide"; slideVal = 1.0; slideRise = w; runPhase = null;
          const dyaw = Math.atan2(Math.sin(Math.PI - slideYaw), Math.cos(Math.PI - slideYaw));
          yaw = slideYaw + dyaw * (w * w * (3 - 2 * w));
        }
      }
    } else if (r.state === "out") {
      if (r.slideOn && r.slideWp != null && r.outAt === r.slideWp) {
        // 2·3루·홈 태그 아웃: 송구가 먼저 도착해 슬라이딩 초반(예: 베이스 3.7m 밖)에 아웃이 나도 슬라이딩을 멈추지 않고
        // 베이스까지 미끄러져 들어가 태그를 당하는 모습으로 이어 간다 (시각 전용 — r.x/r.z·판정은 그대로).
        // 이전엔 아웃 순간 slideVal이 1.0으로 튀어 달리던 자세에서 곧바로 터치 자세로 끊겼다.
        if (r.outSlideT == null) { r.outSlideT = r.slideT || 0; r.outFrom = { x: r.x, z: r.z }; }
        r.outSlideT = Math.min(1, r.outSlideT + (dt || 0.016) * 2.7);
        pose = "slide"; slideVal = r.outSlideT;
        yaw = slideYawFor(r.outAt);
        const bx = r.outAt === 4 ? HOME_POS : BASE_POS[r.outAt];
        const pu = clamp((r.outSlideT - (r.slideT || 0)) / Math.max(0.05, 1 - (r.slideT || 0)), 0, 1);
        drawX = lerp(r.outFrom.x, bx.x, pu); drawZ = lerp(r.outFrom.z, bx.z, pu);
      } else {
        yaw = r.outAt != null ? Math.atan2(-r.x, -r.z) : Math.PI; pose = "idle";
      }
    }
    rig.root.position.set(drawX, 0, drawZ);
    rig.root.rotation.set(0, yaw, 0);
    rig.root.scale.setScalar(1);
    rig.root.visible = true;
    poseFielder(rig, pose, { now: now, seed: i * 2.3, runPhase: runPhase, dt: dt, showGlove: false, carryLoose: true, slide: slideVal, rise: slideRise, sprint: sprintVal, slideEntry: slideEntry, slideRun: slideRun });
    hideGlove(rig);
    if (rig.glove) rig.glove.visible = false;
    if (r.state === "run" || r.state === "lead" || r.state === "retreat") {
      const ring = ENG.rings[slot];
      if (ring) { ring.visible = true; ring.position.set(r.x, 0.035, r.z); ring.material.color.set(team.main); }
    }
    slot++;
  }
  for (let j = slot; j < RIGS.runners.length; j++) RIGS.runners[j].root.visible = false;
}

function syncBallAndTrail(now, dt) {
  const b = S.ball;
  // ball visible: real flight or held in the pitcher's throwing hand during the windup
  let bx = b.x, by = b.y, bz = b.z, show = b.visible;
  let inHand = false;
  // 31차: REPLAY — 기록된 궤적을 슬로우로 재생(보유/토스/글러브 보정을 끄고 기록 좌표 그대로)
  if (S.replay) {
    const rb = (typeof replayBallNow === "function") ? replayBallNow() : null;
    if (rb) { bx = rb.x; by = rb.y; bz = rb.z; show = rb.vis; b.x = bx; b.y = by; b.z = bz; b.visible = show; }
    b.vx = 0; b.vy = 0; b.vz = 0;
  }
  // strikeout return toss (catcher → pitcher): in the right hand during the wind-up, then a short arc to the mound
  const ts0 = S.toss, tossOn = !!(ts0 && !ts0.done && !S.replay);
  // caught fly ball: keep the ball glued in the fielder's glove (dive catch recovery / wait_catch hold)
  const _pl0 = S.play;
  const _cf0 = (!S.replay && _pl0 && _pl0.kind === "hit" && _pl0.stage === "caught" && _pl0.caught && _pl0.caughtBy != null && (S.phase === "play" || S.phase === "dead")) ? getDefender(_pl0.caughtBy) : null;
  // 송구 도착 이후(after/dead): 공은 받은 수비수(홈은 포수) 글러브 속에서 글러브와 함께 움직인다.
  // 이전에는 도착 순간의 고정 좌표(1.44m)에 공이 떠 있어, 3루·홈 낮은 태그 스와이프(receive_glove→tag_slide) 동안
  // 글러브가 내려가도 공만 허공에 붕 떠 있는 어긋남이 있었다. (시각 전용 — 판정·물리·Math.random 불변)
  let _holdH = null;
  if (!S.replay && _pl0 && _pl0.kind === "hit" && _pl0.stage === "hold" && _pl0.holder != null && (S.phase === "play" || S.phase === "dead")) {
    const _hEnt = getDefender(_pl0.holder);
    if (_hEnt && _hEnt._gloveW) _holdH = _hEnt._gloveW;
  }
  let _afterHeld = null;
  if (!S.replay && !_cf0 && _pl0 && _pl0.kind === "hit" && _pl0.stage === "after" && !_pl0.cutoffToHome && !_pl0.rttsThrowErr && (S.phase === "play" || S.phase === "dead")) {
    const _tb0 = _pl0.throwTarget;
    if (_tb0 === 4) {
      if (RIGS.catcher && RIGS.catcher.root.visible && RIGS.catcher._gloveW) _afterHeld = RIGS.catcher._gloveW;
    } else if (_tb0 === 3) {
      if (S.fielders[3] && S.fielders[3]._gloveW) _afterHeld = S.fielders[3]._gloveW;
    } else if (_tb0 === 2) {
      const _f2 = S.fielders[_pl0.holder === 1 ? 2 : 1];
      if (_f2 && _f2._gloveW) _afterHeld = _f2._gloveW;
    } else if (_tb0 === 1) {
      if (S.fielders[0] && S.fielders[0]._gloveW) _afterHeld = S.fielders[0]._gloveW;
    }
  }
  const _stealVis = (!S.replay && S.mode === "rtts" && S.rttsSteal && S.rttsSteal.ballShow) ? S.rttsSteal : null;
  // 39차: 정밀 송구 조준 중 — 미리 재생하는 송구 준비 동작(am.arm)에 맞춰 공을 글러브 → (0.04~0.18) 오른손 전환 → 오른손에 붙인다
  let _aimBall = null;
  if (!S.replay && S.mode === "rtts" && S.rttsAim && _pl0 && _pl0.kind === "hit" && !_pl0.ended && (S.phase === "play" || S.phase === "dead") && _pl0.holder === rttsMyIdx() && (_pl0.stage === "hold" || _pl0.stage === "caught")) {
    const _ah = getDefender(_pl0.holder);
    if (_ah && (_ah.diveT || 0) <= 0 && _ah._gloveW && _ah._handW) {
      const _armA = clamp(S.rttsAim.arm || 0, 0, 1);
      const _g = _ah._gloveW, _h = _ah._handW;
      if (_armA < 0.04) _aimBall = { x: _g.x, y: _g.y, z: _g.z };
      else if (_armA < 0.18) { const _u = (_armA - 0.04) / 0.14, _e = _u * _u * (3 - 2 * _u); _aimBall = { x: lerp(_g.x, _h.x, _e), y: lerp(_g.y, _h.y, _e), z: lerp(_g.z, _h.z, _e) }; }
      else _aimBall = { x: _h.x, y: _h.y, z: _h.z };
    }
  }
  if (_aimBall) { bx = _aimBall.x; by = _aimBall.y; bz = _aimBall.z; show = true; }
  else if (_stealVis) { bx = _stealVis.bx; by = _stealVis.by; bz = _stealVis.bz; show = true; }
  else if (tossOn) {
    if (ts0.released) {
      if (ts0.p0Pending) {
        // the catcher has just been posed for this frame — take the release point from the live hand, not last frame's cache
        const hwP = RIGS.catcher && RIGS.catcher._handW;
        if (hwP) ts0.p0 = { x: hwP.x, y: hwP.y + 0.02, z: hwP.z + 0.05 };
        ts0.p0Pending = false;
      }
      const u = clamp(ts0.flyT / ts0.fly, 0, 1);
      bx = lerp(ts0.p0.x, ts0.p1.x, u); bz = lerp(ts0.p0.z, ts0.p1.z, u);
      by = lerp(ts0.p0.y, ts0.p1.y, u) + 4 * 0.36 * u * (1 - u);
    } else if (RIGS.catcher && RIGS.catcher._handW && RIGS.catcher._gloveW) {
      const kk = clamp(ts0.t / (ts0.wind * ts0.relK), 0, 1);
      const hr = RIGS.catcher._handW, gl = RIGS.catcher._gloveW, e = smooth(0, 0.45, kk);
      bx = lerp(gl.x, hr.x, e); by = lerp(gl.y, hr.y, e) + 0.02; bz = lerp(gl.z, hr.z, e) + 0.04;
    }
    b.x = bx; b.y = by; b.z = bz; show = true;
  } else if (_afterHeld) {
    bx = _afterHeld.x; by = _afterHeld.y; bz = _afterHeld.z; show = true;
  } else if (_holdH) {
    bx = _holdH.x; by = _holdH.y; bz = _holdH.z; show = true;
  } else if (_cf0 && _cf0._gloveW) {
    // sit the ball in the glove pocket: glove centre + the glove's pocket normal (local +z rotated to world)
    const ci = _pl0.caughtBy;
    const rigC = (ci === 7) ? RIGS.pitcher : RIGS.fielders[ci];
    if (rigC && rigC.glove) {
      const gp = rigC.glove.position, gq = rigC.glove.quaternion;
      const yw = rigC.root.rotation.y, cw = Math.cos(yw), sw = Math.sin(yw);
      const gxw = rigC.root.position.x + gp.x * cw + gp.z * sw;
      const gyw = rigC.root.position.y + gp.y;
      const gzw = rigC.root.position.z - gp.x * sw + gp.z * cw;
      const qx = gq.x, qy = gq.y, qz = gq.z, qw = gq.w;
      const nlx = 2 * (qx * qz + qw * qy), nly = 2 * (qy * qz - qw * qx), nlz = 1 - 2 * (qx * qx + qy * qy);
      const nxw = nlx * cw + nlz * sw, nyw = nly, nzw = -nlx * sw + nlz * cw;
      bx = gxw + nxw * 0.050; by = gyw + nyw * 0.050; bz = gzw + nzw * 0.050;
    } else {
      const cg0 = _cf0._gloveW, cyaw0 = _cf0.drawYaw != null ? _cf0.drawYaw : _cf0.yaw;
      bx = cg0.x + Math.sin(cyaw0) * 0.06; by = cg0.y + 0.02; bz = cg0.z + Math.cos(cyaw0) * 0.06;
    }
    // 18차: 포구 직후 공이 순간이동하지 않고 잡힌 자리(_catchFrom)에서 글러브 포켓까지 ~0.12초 활주해 꽂힌다
    if (_pl0._catchFrom && _pl0._catchS != null) {
      const _cfT = Math.max(0, (typeof S.t === "number" ? S.t : 0) - _pl0._catchS);
      if (_cfT < 0.12) {
        const u = clamp(_cfT / 0.12, 0, 1), e = u * u * (3 - 2 * u);
        bx = _pl0._catchFrom.x + (bx - _pl0._catchFrom.x) * e;
        by = _pl0._catchFrom.y + (by - _pl0._catchFrom.y) * e;
        bz = _pl0._catchFrom.z + (bz - _pl0._catchFrom.z) * e;
      }
    }
    b.x = bx; b.y = by; b.z = bz; show = true;
  } else if (!S.replay && S.mitt && (S.mitt.state === "caught" || S.mitt.state === "done") && S.mitt.hold && (S.phase === "pitch" || S.phase === "dead") && RIGS.catcher && RIGS.catcher.root.visible && RIGS.catcher._gloveW) {
    const cg = RIGS.catcher._gloveW;
    bx = cg.x; by = cg.y; bz = cg.z + 0.065; show = true;
  } else if (!show && S.phase === "windup") {
    const h = RIGS.pitcher.handWorldR;
    bx = h.x; by = h.y; bz = h.z; show = true; inHand = true;
  } else if (!show && (S.phase === "pre" || S.phase === "aim" || S.phase === "gauge") && S.mode === "pitch") {
    const h = RIGS.pitcher.handWorldR;
    if (h.lengthSq() > 0.01) { bx = h.x; by = h.y; bz = h.z; show = true; inHand = true; }
  }
  if (show) {
    if (b.visible) ENG.lastBall.set(b.x, b.y, b.z);
    const d = camera3.position.distanceTo(_V1.set(-bx, by, bz));
    const pxPerRad = (H * 0.5) / Math.tan(camera3.fov * Math.PI / 360);
    const minPx = b.visible ? (S.phase === "pitch" ? 4.2 : 3.4) : 2.4;
    const rWorld = Math.min(0.085, Math.max(0.038, minPx * d / pxPerRad));
    ENG.ball.visible = true;
    ENG.ball.position.set(bx, by, bz);
    ENG.ball.scale.setScalar(rWorld);
    if (b.qSpin) {
      // 타구 스핀: 실제 각속도 벡터 ω(rad/s) × SPIN_VIS(0.3)만큼 공 메시를 회전(축·방향은 실제 스핀 그대로, 기존 공 메시 그대로, 드로우콜 0).
      // worldGroup이 X 미러(scale.x=-1)라 로컬 축은 (ωx, −ωy, −ωz)로 넣어야 화면상 회전 방향이 물리와 일치한다.
      const wm = Math.hypot(b.wx, b.wy, b.wz);
      if (wm > 1e-3 && _bSpinQ) { _bSpinAxis.set(b.wx / wm, -b.wy / wm, -b.wz / wm); _bSpinQ.setFromAxisAngle(_bSpinAxis, wm * SPIN_VIS * (dt || 0.016)); ENG.ball.quaternion.premultiply(_bSpinQ); }
    } else {
      const sp = b.spin || 0.5;
      ENG.ball.rotation.set(sp * 2.4, sp * 0.8, sp * 1.1);
    }
  } else {
    ENG.ball.visible = false;
  }
  // trail ribbon
  const tr = b.trail, n = tr.length;
  const pos = ENG.trailPos, col = ENG.trailCol;
  let tn = 0;
  if (b.visible && n >= 2) {
    const isHot = (S.phase === "play" || !!S.replay) && S.play && (S.play.hr || S.play.barrel || S.play.exit >= 31);
    const isPitch = S.phase === "pitch";
    const isRttsThrow = S.mode === "rtts" && S.phase === "play" && S.play && (S.play.stage === "throw" || (S.play.stage === "after" && S.play.rttsThrowErr));
    // 21차: 정밀 송구 등급별 트레일 — 완벽=밝은 골드/화이트 레이저 · 벗어남=빨간 악송구 · 보통=시원한 화이트
    const _tGrade = isRttsThrow && S.play ? S.play.throwGrade : null;
    // 22차: 투구 트레일 — 구종별 색(포심 화이트-골드 · 슬라이더 시안 · 커브 블루 · 체인지업 에메랄드 · 포크 앰버 · 투심 그린), PERFECT 릴리스는 더 밝고 굵게
    const _pInfo = isPitch ? S.pitchInfo : null;
    const _pKey = _pInfo ? _pInfo.key : null;
    const _pPerfect = !!(_pInfo && _pInfo.by === "user" && _pInfo.grade === "perfect");
    const _pRgb = _pPerfect ? (PITCH_TRAIL_RGB[_pKey] || [1.0, 0.95, 0.80])
      : ({ four: [0.90, 0.86, 0.68], two: [0.70, 0.90, 0.70], slider: [0.30, 0.84, 0.92], curve: [0.30, 0.52, 0.94], change: [0.32, 0.90, 0.62], fork: [0.90, 0.66, 0.30] }[_pKey] || [0.74, 0.90, 1.0]);
    const rgb = isRttsThrow
      ? (_tGrade === "perfect" ? [1.0, 0.88, 0.46] : (_tGrade === "miss" ? [1.0, 0.30, 0.24] : (_tGrade === "good" ? [0.84, 0.96, 1.0] : [1.0, 1.0, 1.0])))
      : (isHot ? [1.0, 0.80, 0.38] : (isPitch ? _pRgb : [0.86, 0.93, 1.0]));
    const baseW = isRttsThrow ? (_tGrade === "perfect" ? 0.118 : (_tGrade === "miss" ? 0.102 : 0.085))
      : (isHot ? 0.085 : (isPitch ? (_pPerfect ? 0.094 : 0.064) : 0.065));
    const cam = { x: -camera3.position.x, y: camera3.position.y, z: camera3.position.z };
    const count = Math.min(n, TRAIL_MAX);
    const start = n - count;
    for (let i = 0; i < count; i++) {
      const p0 = tr[start + i];
      const p1 = i < count - 1 ? tr[start + i + 1] : { x: bx, y: by, z: bz };
      _V1.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
      _V2.set(p0.x - cam.x, p0.y - cam.y, p0.z - cam.z);
      _V3.crossVectors(_V1, _V2);
      if (_V3.lengthSq() < 1e-8) _V3.set(0, 1, 0);
      _V3.normalize();
      const fr = (i + 1) / count;
      const w0 = baseW * (0.25 + 0.75 * fr), w1 = baseW * (0.25 + 0.75 * Math.min(1, (i + 2) / count));
      pos[tn * 3] = p0.x + _V3.x * w0; pos[tn * 3 + 1] = p0.y + _V3.y * w0; pos[tn * 3 + 2] = p0.z + _V3.z * w0; tn++;
      pos[tn * 3] = p0.x - _V3.x * w0; pos[tn * 3 + 1] = p0.y - _V3.y * w0; pos[tn * 3 + 2] = p0.z - _V3.z * w0; tn++;
      const a0 = Math.pow(fr, 1.5) * (isHot ? 1.0 : 0.9) * (_tGrade === "perfect" ? 1.12 : 1.0) * (_pPerfect ? 1.16 : 1.0);
      for (let k = 0; k < 2; k++) {
        const vi = (tn - 2 + k) * 3;
        col[vi] = rgb[0] * a0; col[vi + 1] = rgb[1] * a0; col[vi + 2] = rgb[2] * a0;
      }
    }
    ENG.trailGeo.setDrawRange(0, Math.max(0, (tn / 2 - 1)) * 6);
    ENG.trailGeo.attributes.position.needsUpdate = true;
    ENG.trailGeo.attributes.color.needsUpdate = true;
    ENG.trail.visible = true;
  } else {
    ENG.trail.visible = false;
  }
}

function syncParticles() {
  const gs = ENG.pSmall.geometry, gb = ENG.pBig.geometry;
  const ps = gs.attributes.position.array, pc = gs.attributes.color.array;
  const pb = gb.attributes.position.array, pbc = gb.attributes.color.array;
  const pdG = ENG.pDust ? ENG.pDust.geometry : null;
  const pd = pdG ? pdG.attributes.position.array : null, pdc = pdG ? pdG.attributes.color.array : null;
  let ns = 0, nb = 0, nd = 0;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const col = _colCache[p.color] || (_colCache[p.color] = new T3.Color(p.color));
    if (p.dust && pd) {
      if (nd >= 240) continue;
      // 비가산(NormalBlending) 무광 먼지: RGB는 고정된 흙 톤(베이지 틴트), 수명 페이드는 알파(vColor.a)로만 처리한다.
      // (Additive처럼 RGB를 검게 죽이면 NormalBlending에서는 검은 얼룩이 되므로 RGB는 유지하고 A를 줄인다)
      pd[nd * 3] = p.x; pd[nd * 3 + 1] = p.y; pd[nd * 3 + 2] = p.z;
      const dl = clamp(p.life, 0, 1), dA = Math.pow(dl, 0.85) * (0.40 + 0.60 * dl);
      pdc[nd * 4] = col.r; pdc[nd * 4 + 1] = col.g; pdc[nd * 4 + 2] = col.b; pdc[nd * 4 + 3] = dA;
      nd++;
    } else if ((p.size || 0.12) >= 0.1) {
      if (nb >= 600) continue;
      pb[nb * 3] = p.x; pb[nb * 3 + 1] = p.y; pb[nb * 3 + 2] = p.z;
      pbc[nb * 3] = col.r * p.life; pbc[nb * 3 + 1] = col.g * p.life; pbc[nb * 3 + 2] = col.b * p.life;
      nb++;
    } else {
      if (ns >= 900) continue;
      ps[ns * 3] = p.x; ps[ns * 3 + 1] = p.y; ps[ns * 3 + 2] = p.z;
      pc[ns * 3] = col.r * p.life; pc[ns * 3 + 1] = col.g * p.life; pc[ns * 3 + 2] = col.b * p.life;
      ns++;
    }
  }
  gs.setDrawRange(0, ns); gs.attributes.position.needsUpdate = true; gs.attributes.color.needsUpdate = true;
  gb.setDrawRange(0, nb); gb.attributes.position.needsUpdate = true; gb.attributes.color.needsUpdate = true;
  ENG.pSmall.visible = ns > 0; ENG.pBig.visible = nb > 0;
  if (pdG) {
    pdG.setDrawRange(0, nd); pdG.attributes.position.needsUpdate = true; pdG.attributes.color.needsUpdate = true;
    ENG.pDust.visible = nd > 0;
  }
}

function syncOverlays(now, dt) {
  if (titleActive) {
    // 4차: 타이틀 배경에서는 인게임 3D 오버레이(존·에임 점·링·배트 궤적)를 모두 숨긴다
    if (ENG.zoneBat) ENG.zoneBat.visible = false;
    if (ENG.zonePitch) ENG.zonePitch.visible = false;
    if (ENG.aimDots) for (let _ti = 0; _ti < ENG.aimDots.length; _ti++) ENG.aimDots[_ti].visible = false;
    if (ENG.rttsMarker) ENG.rttsMarker.visible = false;
    if (ENG.rttsRingOuter) ENG.rttsRingOuter.visible = false;
    if (ENG.rttsSelfRing) ENG.rttsSelfRing.visible = false;
    if (ENG.swingTrail) ENG.swingTrail.visible = false;
    return;
  }
  // strike-zone overlay
  const zoneOn = S.phase === "pre" || S.phase === "windup" || S.phase === "pitch" || S.phase === "aim" || S.phase === "gauge";
  ENG.zoneBat.visible = zoneOn && S.mode === "bat";
  ENG.zonePitch.visible = zoneOn && S.mode === "pitch";
  // aim trajectory preview (pitch mode) — 22차: 현재 구종의 실제 무브먼트(가속도·구속)로 곡선을 그린다
  const aimOn = isPitchCtrl() && (S.phase === "aim" || S.phase === "gauge" || S.phase === "windup");
  const pvDot = (aimOn && typeof pitchPreviewParams === "function") ? pitchPreviewParams(S.selectedPitch) : null;   // 34차: 조준 중에만 계산(사용하지 않을 때 호출 0)
  const def = pvDot ? pvDot.def : (PITCH_BOOK[S.selectedPitch] || PITCH_BOOK.four);
  const dotCol = (typeof PITCH_FX_COL !== "undefined" && PITCH_FX_COL[S.selectedPitch]) || def.col;
  const col = _colCache[dotCol] || (_colCache[dotCol] = new T3.Color(dotCol));
  for (let i = 0; i < ENG.aimDots.length; i++) {
    const m = ENG.aimDots[i];
    m.visible = aimOn;
    if (!aimOn) continue;
    const s = (i / (ENG.aimDots.length - 1)) * 0.96;
    const wp = pitchPreviewPoint(pvDot || S.selectedPitch, S.aim.x, S.aim.y, s, _aimDotP);
    m.position.set(wp.x, wp.y, wp.z);
    m.material.color.copy(col);
    m.material.opacity = 0.34 + 0.56 * s;
    m.scale.setScalar(0.026 + s * 0.020);
  }
  // ── bat swing arc trail: sample the barrel tip while the swing is live, Catmull-smooth it, fade over 0.14s (짧고 매끄럽게) ──
  const batRig0 = RIGS.batter;
  if (batRig0 && batRig0.root.visible && S.batSwing > 0.001 && !batRig0.batReleased && batRig0.batDir) {
    const tx0 = batRig0.batKnob[0] + batRig0.batDir[0] * 0.80;
    const ty0 = batRig0.batKnob[1] + batRig0.batDir[1] * 0.80;
    const tz0 = batRig0.batKnob[2] + batRig0.batDir[2] * 0.80;
    rigWorld(batRig0, tx0, ty0, tz0, _V6);
    rigWorld(batRig0, batRig0.batKnob[0], batRig0.batKnob[1], batRig0.batKnob[2], _V4);
    const kxw = _V4.x, kyw = _V4.y, kzw = _V4.z;
    const bwx = _V6.x - _V4.x, bwy = _V6.y - _V4.y, bwz = _V6.z - _V4.z;   // 배트 방향(0.80·bd, 월드)
    const sp = ENG.swingPts, last = sp.length ? sp[sp.length - 1] : null;
    if (!last || Math.hypot(_V6.x - last.x, _V6.y - last.y, _V6.z - last.z) > 0.026) {
      // 프레임 간 팁 이동이 크므로(빠른 스윙) 직전 샘플과의 사이를 손(노브) 보간 + 배트 방향 보간(nlerp)으로 채워
      // '매 프레임 보간된 매끄러운 배럴 경로'를 만든다 — 꺾인 폴리곤·지그재그 없음
      if (last && last.kx != null) {
        const dist = Math.hypot(_V6.x - last.x, _V6.y - last.y, _V6.z - last.z);
        const nSub = Math.min(4, Math.floor(dist / 0.14));
        for (let k = 1; k <= nSub; k++) {
          const f = k / (nSub + 1);
          const kx = last.kx + (kxw - last.kx) * f, ky = last.ky + (kyw - last.ky) * f, kz = last.kz + (kzw - last.kz) * f;
          const bx = last.bx + (bwx - last.bx) * f, by = last.by + (bwy - last.by) * f, bz = last.bz + (bwz - last.bz) * f;
          const bl = Math.hypot(bx, by, bz) || 1, sc = 0.80 / bl;
          sp.push({ x: kx + bx * sc, y: ky + by * sc, z: kz + bz * sc, t: last.t + (S.t - last.t) * f });
        }
      }
      sp.push({ x: _V6.x, y: _V6.y, z: _V6.z, t: S.t, kx: kxw, ky: kyw, kz: kzw, bx: bwx, by: bwy, bz: bwz });
      while (sp.length > 26) sp.shift();
    }
  }
  while (ENG.swingPts.length && S.t - ENG.swingPts[0].t > 0.14) ENG.swingPts.shift();
  if (ENG.swingPts.length >= 2 && ENG.swingTrail) {
    const sw = ENG.swingPts, swn = sw.length;
    const hotSwing = S.play && S.play.kind === "hit" && (S.play.barrel || S.play.exit >= 30);
    const sposA = ENG.swingPos, scolA = ENG.swingCol;
    const camS = { x: -camera3.position.x, y: camera3.position.y, z: camera3.position.z };
    // Catmull-Rom resample → silky arc with no blocky polygon corners
    const SUB = 3, out = [];
    const at = (i) => sw[i < 0 ? 0 : (i > swn - 1 ? swn - 1 : i)];
    for (let i = 0; i < swn - 1; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      for (let k = 0; k < SUB; k++) {
        const u = k / SUB, u2 = u * u, u3 = u2 * u;
        out.push({
          x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
          y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
          z: 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3),
          t: p1.t + (p2.t - p1.t) * u
        });
      }
    }
    out.push({ x: sw[swn - 1].x, y: sw[swn - 1].y, z: sw[swn - 1].z, t: sw[swn - 1].t });
    const on = Math.min(out.length, 72);
    let stn = 0;
    const hotMul = hotSwing ? 1.18 : 0.95;
    for (let i = 0; i < on; i++) {
      const p0 = out[i];
      const pa = out[i > 0 ? i - 1 : 0], pb = out[i < on - 1 ? i + 1 : on - 1];
      _V1.set(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z);
      if (_V1.lengthSq() < 1e-8) _V1.set(0, 1, 0);
      _V2.set(p0.x - camS.x, p0.y - camS.y, p0.z - camS.z);
      _V3.crossVectors(_V1, _V2);
      if (_V3.lengthSq() < 1e-8) _V3.set(0, 1, 0);
      _V3.normalize();
      const u = on > 1 ? i / (on - 1) : 0; // 0 = tail (oldest) → 1 = barrel-tip head
      const age = clamp(1 - (S.t - p0.t) / 0.14, 0, 1);
      // sleek taper: needle-thin & translucent at the tail, widest & brightest at the barrel tip
      const w = (0.005 + 0.055 * Math.pow(u, 1.35)) * hotMul * (0.35 + 0.65 * age);
      sposA[stn * 3] = p0.x + _V3.x * w; sposA[stn * 3 + 1] = p0.y + _V3.y * w; sposA[stn * 3 + 2] = p0.z + _V3.z * w; stn++;
      sposA[stn * 3] = p0.x - _V3.x * w; sposA[stn * 3 + 1] = p0.y - _V3.y * w; sposA[stn * 3 + 2] = p0.z - _V3.z * w; stn++;
      const a0 = Math.pow(u, 1.55) * (0.25 + 0.75 * age) * (hotSwing ? 1.0 : 0.88);
      const cr = 1.0, cg = 0.60 + 0.36 * u, cb = 0.16 + 0.62 * Math.pow(u, 1.6);
      for (let k = 0; k < 2; k++) {
        const vi = (stn - 2 + k) * 3;
        scolA[vi] = cr * a0; scolA[vi + 1] = cg * a0; scolA[vi + 2] = cb * a0;
      }
    }
    ENG.swingGeo.setDrawRange(0, Math.max(0, (stn / 2 - 1)) * 6);
    ENG.swingGeo.attributes.position.needsUpdate = true;
    ENG.swingGeo.attributes.color.needsUpdate = true;
    ENG.swingTrail.visible = true;
  } else if (ENG.swingTrail) {
    ENG.swingTrail.visible = false;
  }
  // ── barrel contact flash: 32차 완전 꺼짐 — 타격·담장 임팩트 화이트 글로우 플래시 제거 (사용자 "스파크 같은거 없애") ──
  if (ENG.flash) { ENG.flashState = null; ENG.flash.visible = false; }

  // flying bat after a home-run flip OR gentle bat drop beside home plate on regular hits
  const p = S.play, batRig = RIGS.batter;
  const isDropHit = p && p.kind === "hit" && !p.batFlip && !p.foulContact && p.t >= 0.30 && !p.ended;
  const isFlipBat = p && p.batFlip && batRig.root.visible && batRig.batReleased;
  if (isFlipBat || isDropHit) {
    if (!ENG.flipState || ENG.flipState.play !== p) {
      const knob = (batRig.batKnob && isFlipBat)
        ? rigWorld(batRig, batRig.batKnob[0], batRig.batKnob[1], batRig.batKnob[2], _V1.clone())
        : new T3.Vector3(BATTER_BOX.x + 0.35, 1.0, BATTER_BOX.z + 0.15);
      const dirW = (batRig.batDir && isFlipBat)
        ? _V2.set(batRig.batDir[0], batRig.batDir[1], batRig.batDir[2]).applyAxisAngle(UPV, batRig.root.rotation.y).clone().normalize()
        : new T3.Vector3(-0.62, 0.30, -0.46).normalize();
      const axis = new T3.Vector3().crossVectors(dirW, UPV); if (axis.lengthSq() < 1e-4) axis.set(1, 0, 0); axis.normalize();
      const vel = isFlipBat
        ? new T3.Vector3(dirW.x * 1.55 + 0.80, 3.15 + dirW.y * 0.95, dirW.z * 1.55 + 1.05)
        : new T3.Vector3(-0.32, 0.25, -0.46);
      // regular-hit drop: fixed clean resting spot flat on the dirt just behind the batter's box (away from the plate/runner lane)
      const dropDir = isFlipBat ? null : new T3.Vector3(-0.80, 0, -0.60).normalize();
      const dropKnob = isFlipBat ? null : new T3.Vector3(BATTER_BOX.x - 0.18 - dropDir.x * 0.43, 0.045, BATTER_BOX.z - 0.64 - dropDir.z * 0.43);
      ENG.flipState = {
        play: p, isDrop: !isFlipBat, pos: knob, vel: vel,
        axis: axis, spin: isFlipBat ? 12.0 : -0.95,
        q: new T3.Quaternion().setFromUnitVectors(UPV, dirW), age: 0, rest: false,
        tipT: 0, tipFrom: null, tipTo: null, tipPosFrom: null, dropDir: dropDir, dropKnob: dropKnob
      };
      ENG.flipBat.visible = true;
    }
    const st = ENG.flipState;
    if (!st.rest) {
      st.age += dt;
      if (st.isDrop) {
        // fixed sub-steps so a slow frame (large dt) can never skip the ground or leave the bat hovering
        const n = Math.max(1, Math.min(10, Math.ceil(dt / 0.02)));
        const h = dt / n;
        for (let si = 0; si < n; si++) {
          st.pos.x += st.vel.x * h; st.pos.y += st.vel.y * h; st.pos.z += st.vel.z * h;
          st.vel.y -= 14.0 * h;
          _Q1.setFromAxisAngle(st.axis, st.spin * h);
          st.q.premultiply(_Q1);
          if (st.pos.y <= 0.045) { st.pos.y = 0.045; break; }
        }
        if (st.pos.y <= 0.045 || st.age >= 0.50) {
          // landed (or timed out low/slow) → smoothly tip over to lie strictly flat on the dirt
          st.rest = true; st.tipT = 0; st.vel.set(0, 0, 0); st.spin = 0;
          st.tipFrom = st.q.clone();
          st.tipTo = new T3.Quaternion().setFromUnitVectors(UPV, st.dropDir);
          st.tipPosFrom = st.pos.clone();
        }
      } else {
        st.pos.x += st.vel.x * dt; st.pos.y += st.vel.y * dt; st.pos.z += st.vel.z * dt;
        st.vel.y -= 9.0 * dt;
        _Q1.setFromAxisAngle(st.axis, st.spin * dt);
        st.q.premultiply(_Q1);
        if (st.pos.y < 0.045) {
          st.pos.y = 0.045; st.vel.y = Math.abs(st.vel.y) * 0.28;
          st.vel.x *= 0.45; st.vel.z *= 0.45; st.spin *= 0.42;
          if (st.vel.y < 0.45) {
            st.rest = true; st.vel.set(0, 0, 0); st.spin = 0;
            // settle the bat flat on the dirt
            const flat = new T3.Vector3(0, 1, 0).applyQuaternion(st.q);
            flat.y = 0;
            if (flat.lengthSq() > 1e-4) flat.normalize(); else flat.set(1, 0, 0);
            st.q.setFromUnitVectors(UPV, flat);
          }
        }
      }
    } else if (st.isDrop && st.tipT < 1) {
      st.tipT = Math.min(1, st.tipT + dt / 0.18);
      const u = st.tipT * st.tipT * (3 - 2 * st.tipT);
      st.q.copy(st.tipFrom).slerp(st.tipTo, u);
      st.pos.x = st.tipPosFrom.x + (st.dropKnob.x - st.tipPosFrom.x) * u;
      st.pos.y = st.tipPosFrom.y + (st.dropKnob.y - st.tipPosFrom.y) * u;
      st.pos.z = st.tipPosFrom.z + (st.dropKnob.z - st.tipPosFrom.z) * u;
      if (st.tipT >= 1) { st.q.copy(st.tipTo); st.pos.copy(st.dropKnob); st.pos.y = 0.045; }
    }
    ENG.flipBat.position.copy(st.pos);
    ENG.flipBat.quaternion.copy(st.q);
    if (st.age > 8 || !p || p.ended) ENG.flipBat.visible = false;
  } else if (!p || p.kind !== "hit" || p.foulContact || p.ended) {
    // play over / not a live hit: clear the bat so it can never freeze mid-air (e.g. upright) after the play ends
    ENG.flipState = null;
    ENG.flipBat.visible = false;
  }
  // hit metrics chip (live distance)
  if (metricsState.show) {
    if (ui.metrics) {
      const el = document.getElementById("met-dist");
      if (el) {
        const b = S.ball;
        const play = (S.play && S.play.kind === "hit") ? S.play : null;
        // 52차: 비거리(m)는 첫 착지(땅·파울·관중석·담장)·아웃(공중 포구)·홈런 순간에 즉시 고정 — 굴러가거나 송구돼도 숫자가 뛰지 않는다
        if (metricsState.frozenDist == null && play) {
          if (play.landDist != null) metricsState.frozenDist = play.landDist;
          else if (play.caught) metricsState.frozenDist = play.catchDist;
          else if (play.hr) metricsState.frozenDist = play.hrDist;
          else if (play.stage !== "air") metricsState.frozenDist = play.maxDist;
        }
        const dist = (metricsState.frozenDist != null) ? metricsState.frozenDist : Math.hypot(b.x, b.z);
        el.innerHTML = "<b>" + Math.round(dist) + "</b>m";
      }
    }
    if (S.phase !== "play" || S.t - metricsState.t0 > 6) hideMetrics();
  }
  // hide the in-field ball stat when nothing visible
  if (!ENG.ball.visible && !metricsState.show) { /* noop */ }
  if (S.mode === "rtts") syncRttsWorld(now, dt);
  else {
    if (ENG.rttsMarker && ENG.rttsMarker.visible) ENG.rttsMarker.visible = false;
    if (ENG.rttsSelfRing && ENG.rttsSelfRing.visible) ENG.rttsSelfRing.visible = false;
  }
}

function syncSparks() {
  // 32차: 타격·포구 순간의 흰 스파크 선(LineSegments) 완전 제거 (사용자 "스파크 같은거 없애") — 남은 스파크가 있어도 0개로 그린다
  if (!ENG.sparks) return;
  if (ENG.sparkList && ENG.sparkList.length) ENG.sparkList.length = 0;
  ENG.sparkGeo.setDrawRange(0, 0);
  ENG.sparks.visible = false;
}

// ═════════════════════════════════════════════════════════════
// 31차: 캐주얼 3D 정밀 송구 타깃 존 동기화 — 3D 원판·스윗스팟·앵커 빔·조준점 위치/색/펄스
// 38차: 구간별 색상 구분 — PERFECT 초록 · GOOD 노랑 · OK 주황 · MISS 빨강 (3D 존·조준점·안내 pill 공용 팔레트)
// ═════════════════════════════════════════════════════════════
const AIM_GRADE_HEX = { perfect: 0x22c55e, good: 0xfacc15, ok: 0xf97316, miss: 0xef4444 };
const AIM_DOT_HEX = { perfect: 0x4ade80, good: 0xfde047, ok: 0xfb923c, miss: 0xef4444 };
const AIM_GRADE_CSS = { perfect: "#22c55e", good: "#facc15", ok: "#f97316", miss: "#ef4444" };
const AIM_GRADE_LABEL = { perfect: "PERFECT", good: "GOOD", ok: "OK", miss: "MISS" };
// 38차: 이 엔진은 r128 + outputEncoding=sRGBEncoding(레거시 컬러 관리)라 hex 를 그대로 넣으면 화면에서 더 밝고 파스텔톤으로 뜬다.
//   구간 색은 의도한 sRGB 값(#22c55e · #facc15 · #f97316 · #ef4444)이 그대로 보이도록 선형으로 변환해 넣는다.
function aimSetHex(mat, hex) {
  const c = mat.color;
  c.setHex(hex);
  if (c.convertSRGBToLinear) c.convertSRGBToLinear();
}
const _aimM4 = T3 ? new T3.Matrix4() : null;
const _aimQ = T3 ? new T3.Quaternion() : null;
const _aimV1 = T3 ? new T3.Vector3() : null, _aimV2 = T3 ? new T3.Vector3() : null, _aimV3 = T3 ? new T3.Vector3() : null;
function aimZoneHide() {
  const z = ENG.aimZone; if (!z) return;
  z.grp.visible = false; z.beam.visible = false; z.groundRing.visible = false; z.dot.visible = false; z.dotRing.visible = false;
}
// 38차: 리그별 존 경계(T.perfect/T.good/T.ok)에 맞춰 구간 메시 스케일·도넛 띠 반지름 비율을 맞춘다(리그가 바뀔 때만 지오메트리 재생성)
function aimZoneShape(z, T) {
  const key = T.perfect + "/" + T.good + "/" + T.ok;
  if (z.shapeKey === key) return;
  z.shapeKey = key;
  if (z.goodBand.geometry) z.goodBand.geometry.dispose();
  if (z.okBand.geometry) z.okBand.geometry.dispose();
  z.goodBand.geometry = new T3.RingGeometry(T.perfect / T.good, 1, 48);
  z.okBand.geometry = new T3.RingGeometry(T.good / T.ok, 1, 48);
  z.backing.scale.setScalar(T.ok);
  z.perfDisc.scale.setScalar(T.perfect);
  z.goodBand.scale.setScalar(T.good);
  z.okBand.scale.setScalar(T.ok);
  z.perfRing.scale.setScalar(T.perfect);
  z.goodRing.scale.setScalar(T.good);
  z.okRing.scale.setScalar(T.ok);
}
function syncAimZone(now) {
  const z = ENG.aimZone; if (!z) return;
  if (!(S.rttsAim && S.mode === "rtts" && !titleActive)) { if (z.grp.visible) aimZoneHide(); return; }
  const fr = (typeof rttsAimZoneFrame === "function") ? rttsAimZoneFrame() : null;
  if (!fr) { aimZoneHide(); return; }
  const am = S.rttsAim;
  const rr = Math.hypot(am.ax, am.ay);
  const grade = (typeof rttsAimGradeOf === "function") ? rttsAimGradeOf(rr) : "good";
  const Z = (typeof rttsDefenseTuning === "function") ? rttsDefenseTuning() : { perfect: 0.32, good: 0.68, ok: 0.95 };
  aimZoneShape(z, Z);
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
  const perfect = grade === "perfect", miss = grade === "miss", good = grade === "good", ok = grade === "ok";
  const ghex = AIM_GRADE_HEX[grade] || 0xfacc15;
  // 3D 존 자세: 위치 C + 기저(rv, uv, -nv) + 세계 반지름 Rw (스케일 = 원근 그대로 반영)
  // 37차: 시뮬 좌표(rv=화면 오른쪽 · uv=화면 위)는 worldGroup.scale.x=-1 미러 때문에 수치상 왼손계라서
  //   makeBasis(rv, uv, nv) 는 det=-1(반사) → setFromRotationMatrix 가 잘못된 회전을 만들어 존이 가로로 찌그러졌다.
  //   제3축만 -nv 로 뒤집어 정상 회전(det=+1)으로 만든다(링은 DoubleSide 라 법선 부호는 무관 · 평면은 rv-uv 그대로).
  z.grp.visible = true;
  z.grp.position.set(fr.C.x, fr.C.y, fr.C.z);
  _aimV1.set(fr.rv.x, fr.rv.y, fr.rv.z); _aimV2.set(fr.uv.x, fr.uv.y, fr.uv.z); _aimV3.set(-fr.nv.x, -fr.nv.y, -fr.nv.z);
  _aimM4.makeBasis(_aimV1, _aimV2, _aimV3);
  _aimQ.setFromRotationMatrix(_aimM4);
  z.grp.quaternion.copy(_aimQ);
  z.grp.scale.setScalar(fr.Rw);
  // 38차: 구간 색(선형 변환) — 채움/테두리 링. MISS 면 외곽 테두리·빔이 빨강으로 바뀐다
  z.okRing.material.color.setHex(miss ? 0xef4444 : 0xf97316);
  if (z.okRing.material.color.convertSRGBToLinear) z.okRing.material.color.convertSRGBToLinear();
  // 39차(v0.37): 구간별 채움(초록/노랑/주황) — NormalBlending 반투명, 불투명도를 대폭 낮춰(기본 0.13~0.16 · 활성 0.24~0.27) 뒤 야수·베이스가 선명하게 비친다
  z.backing.material.opacity = miss ? 0.06 : 0.08;
  z.perfDisc.material.opacity = (perfect ? 0.24 : 0.13) + 0.03 * pulse;
  z.goodBand.material.opacity = (good ? 0.24 : 0.13) + 0.03 * pulse;
  z.okBand.material.opacity = (ok ? 0.24 : 0.13) + 0.03 * pulse;
  // 경계 테두리 링 — 39차에도 0.86~0.92 로 또렷하게 유지(구간 색 구분 100% 담당). MISS 면 맨 바깥 외곽 테두리가 빨강으로 즉시 반응
  z.perfRing.material.opacity = perfect ? 0.92 : 0.86;
  z.goodRing.material.opacity = good ? 0.92 : 0.86;
  z.okRing.material.opacity = miss ? 0.78 + 0.14 * pulse : 0.90;
  // 앵커 빔(베이스 바닥 → 존 중심) + 바닥 링 — 현재 구간 색을 따라간다
  const gy = 0.04;
  z.beam.visible = true;
  z.beam.material.color.setHex(ghex);
  if (z.beam.material.color.convertSRGBToLinear) z.beam.material.color.convertSRGBToLinear();
  z.beam.position.set(fr.C.x, (gy + fr.C.y) / 2, fr.C.z);
  z.beam.scale.set(Math.max(0.5, fr.Rw * 0.85), Math.max(0.2, fr.C.y - gy), Math.max(0.5, fr.Rw * 0.85));
  z.groundRing.visible = true;
  z.groundRing.material.color.setHex(ghex);
  if (z.groundRing.material.color.convertSRGBToLinear) z.groundRing.material.color.convertSRGBToLinear();
  z.groundRing.position.set(fr.C.x, 0.05, fr.C.z);
  z.groundRing.scale.setScalar(Math.max(0.55, fr.Rw * 0.62));
  // 조준점(3D 존 평면 위 ax·ay 위치) — 37차: am.ax/am.ay 는 화면 기준(오른쪽 +x · 아래쪽 +y)이고 fr.uv 는 '화면 위' 벡터라
  //   ay 는 uv 를 빼는 방향(-uv)으로 적용해야 입력 방향 == 조준점 화면 이동 방향이 된다(이전엔 상하 반전!).
  const dx = fr.C.x + fr.rv.x * am.ax * fr.Rw - fr.uv.x * am.ay * fr.Rw;
  const dy = fr.C.y + fr.rv.y * am.ax * fr.Rw - fr.uv.y * am.ay * fr.Rw;
  const dz = fr.C.z + fr.rv.z * am.ax * fr.Rw - fr.uv.z * am.ay * fr.Rw;
  // 37차: 원거리(Rw 큼)에서도 조준점 화면 반경이 일정하도록 상한 제거 — dotR*pxPerM = 0.085*Rpx (약 7~12px)
  const dotR = Math.max(0.04, fr.Rw * 0.085);
  z.dot.visible = true; z.dot.position.set(dx, dy, dz); z.dot.scale.setScalar(dotR);
  // 38차: 조준점 = 현재 구간 색(초록/노랑/주황/빨강) + 흰 테두리 링 대비
  aimSetHex(z.dot.material, AIM_DOT_HEX[grade] || 0xffffff);
  z.dot.material.opacity = 1.0;
  z.dotRing.visible = true; z.dotRing.position.set(dx, dy, dz);
  z.dotRing.quaternion.copy(_aimQ);
  //   dotRing 원형 지오메트리(1.25~1.55)×scale — 조준점 바로 바깥을 감싀는 흰 테두리(1.05~1.30 × dotR)
  z.dotRing.scale.setScalar(dotR * (perfect ? 0.86 + 0.04 * pulse : (miss ? 0.85 : 0.82)));
  aimSetHex(z.dotRing.material, 0xffffff);
  z.dotRing.material.opacity = 0.95;
}

function syncEngine(now) {
  if (!engineOK) return;
  const dt = Math.min(0.05, Math.max(0.0001, (now - engLastNow) / 1000));
  engLastNow = now;
  // 51차: 슬로우 모션(S.timeScale < 1) 팔·다리 애니메이션 속도 동기화
  //   · 애니메이션 시각 aNow(ms) = 벽시계 now − tick 이 누적한 지연(S.animLagMs) → timeScale=1 이면 aNow === now (0-diff)
  //   · 애니메이션 dtA(s) = 벽시계 dt × timeScale → runPh·크로스페이드·방향 보간이 게임 속도와 같은 배율로 흐른다
  //   · 카메라·HUD·조준 반응(FX 오버레이·syncAimZone·fovKick 등)은 기존 벽시계 dt/now 유지
  const _tsA = (S.timeScale != null && S.timeScale > 0) ? S.timeScale : 1;
  const dtA = (_tsA === 1) ? dt : dt * _tsA;
  syncAnimDtFloor = (_tsA === 1) ? 0.008 : 0.0005;
  const aNow = (_tsA === 1 && !(S.animLagMs > 0)) ? now : (now - (S.animLagMs || 0));
  S.animNow = aNow;
  syncFielders(aNow, dtA);
  syncPitcher(aNow, dtA);
  syncCatcherAndUmp(aNow, dtA);
  syncBatter(aNow, dtA);
  syncRunners(aNow, dtA);
  // re-attach the held ball to THIS frame's posed glove/hand (syncFielders / syncPitcher cached _gloveW/_handW above):
  // holdBallAtFielder in tick ran before the pose was updated, so without this the ball trails the glove/hand by one frame
  const _plGlue = S.play;
  if (_plGlue && _plGlue.kind === "hit" && _plGlue.stage === "windup" && _plGlue.holder != null && _plGlue.holder >= 0 && _plGlue.throwTarget) {
    const _hfGlue = getDefender(_plGlue.holder);
    if (_hfGlue) placeHeldBall(_hfGlue, clamp(S.throwAnim, 0, 1));
  }
  syncBallAndTrail(now, dtA);
  syncAimZone(now);   // 31차: 3D 정밀 송구 타깃 존
  syncParticles();
  updateFenceShake(dt);
  updateHitSparks(dt);
  syncSparks();
  syncOverlays(now, dt);
  ENG.fovKick = (ENG.fovKick || 0) * Math.exp(-dt * 13);
  if (ENG.camPunch) { ENG.camPunch.t += dt; if (ENG.camPunch.t >= ENG.camPunch.dur) ENG.camPunch = null; }
  // 31차: REPLAY 프레임 기록(30Hz) · 재생 중엔 기록된 스냅샷 포즈/위치를 리그에 덮어 그린다
  if (typeof replayRecordFrame === "function") { if (!S.replay) replayRecordFrame(); replayApplyFrame(); }
}

// ─────────────────────────────────────────────────────────────
// 2D FX overlay: timing ring, ABS verdict, aim reticle
// ─────────────────────────────────────────────────────────────
let fxDirty = false;
function resetFxCanvas() {
  // Hard-reset the overlay buffer (also wipes any stale compositor frame on SwiftShader/headless).
  fxCanvas.width = Math.floor(W * DPR); fxCanvas.height = Math.floor(H * DPR);
  fxCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

// ─────────────────────────────────────────────────────────────
// 21차: 정밀 송구 연출 헬퍼 — 시네마틱 비네트(캐시) · 알약 텍스트 · 등급 연속 색상
// ─────────────────────────────────────────────────────────────
let _aimVigKey = "", _aimVigCanvas = null;
function aimVignetteCanvas() {
  const key = W + "x" + H;
  if (_aimVigKey === key && _aimVigCanvas) return _aimVigCanvas;
  const c = document.createElement("canvas");
  c.width = Math.max(2, Math.floor(W)); c.height = Math.max(2, Math.floor(H));
  const g = c.getContext("2d");
  const cx = W * 0.5, cy = H * 0.5, rr = Math.hypot(cx, cy);
  const gr = g.createRadialGradient(cx, cy, rr * 0.30, cx, cy, rr);
  gr.addColorStop(0, "rgba(2,8,16,0)");
  gr.addColorStop(0.50, "rgba(2,8,16,0.16)");
  gr.addColorStop(0.78, "rgba(1,5,10,0.46)");
  gr.addColorStop(1, "rgba(0,2,6,0.78)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  _aimVigKey = key; _aimVigCanvas = c;
  return c;
}
function fxRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
function fxPillText(ctx, text, cx, cyCenter, font, textCol, bgFill, borderCol) {
  ctx.save();
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const padX = 9, h = 20;
  const w = tw + padX * 2;
  const x = clamp(cx - w * 0.5, 4, Math.max(4, W - w - 4));
  const y = clamp(cyCenter - h * 0.5, 2, Math.max(2, H - h - 2));
  fxRoundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = bgFill; ctx.fill();
  ctx.strokeStyle = borderCol; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.fillStyle = textCol; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, x + w * 0.5, y + h * 0.5 + 0.6);
  ctx.restore();
  return { x: x, y: y, w: w, h: h, cx: x + w * 0.5 };
}
// 24차: 조준 반경 r(0~1.15)에 따른 연속 색 — 존 경계(PERFECT/GOOD/OK)가 리그별 rttsDefenseTuning() 값에 비례해 이동
//   골드(중앙) → 옐로우/화이트(GOOD 안쪽) → 앰버(OK 안쪽) → 레드(OK 바깥)
function aimColStops() {
  const T = (typeof rttsDefenseTuning === "function") ? rttsDefenseTuning() : { perfect: 0.32, good: 0.68, ok: 0.95 };
  const p = T.perfect, g = T.good, o = T.ok;
  return [
    [0.00, 255, 226, 120], [p, 255, 209, 102], [p + (g - p) * 0.46, 255, 244, 190], [g, 255, 250, 232],
    [g + (o - g) * 0.50, 255, 170, 86], [o, 255, 104, 92], [1.15, 255, 64, 68]
  ];
}
function aimColAt(r) {
  const s = aimColStops();
  if (r <= s[0][0]) return [s[0][1], s[0][2], s[0][3]];
  for (let i = 0; i < s.length - 1; i++) {
    if (r <= s[i + 1][0]) {
      const a = s[i], b = s[i + 1], u = (r - a[0]) / (b[0] - a[0]);
      return [Math.round(a[1] + (b[1] - a[1]) * u), Math.round(a[2] + (b[2] - a[2]) * u), Math.round(a[3] + (b[3] - a[3]) * u)];
    }
  }
  const e = s[s.length - 1]; return [e[1], e[2], e[3]];
}
function aimCss(c, a) { return (a == null) ? ("rgb(" + c[0] + "," + c[1] + "," + c[2] + ")") : ("rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"); }

function drawFxOverlay(now) {
  if (!fxCtx) return;
  const b = S.ball;
  // pitch timing ring: batter mode only, live pitch flight only — never once contact is made (stage !== "pitch")
  const pitchLive = S.phase === "pitch" && !(S.play && S.play.kind === "hit");
  const tRem = (S.pitchInfo && Math.abs(b.vz) > 0.01) ? (b.z - PLATE_Z) / Math.abs(b.vz) : 9;
  const timingOn = S.mode === "bat" && pitchLive && !S.userSwung && !S.pendingContact && S.batSwing <= 0.001 && S.pitchInfo && !S.pitchInfo.crossed && tRem <= 0.52 && tRem >= -0.06;
  const absOn = !!(S.zoneMark && S.t < S.zoneMark.until);
  const reticleOn = isPitchCtrl() && (S.phase === "aim" || S.phase === "gauge" || S.phase === "windup");
  // 21차: ABS 투구 자국 — 현재 타석 + 직전 타석 잔상(새 타자 첫 투구 통과 전까지). 타격/투수 모드의 모든 진행 단계에서 유지
  const curMarks = (S.pitchMarks && S.pitchMarks.length) ? S.pitchMarks : null;
  const prevMarks = (S.pitchMarksPrev && S.pitchMarksPrev.length) ? S.pitchMarksPrev : null;
  const marksPhase = S.phase === "pre" || S.phase === "windup" || S.phase === "pitch" || S.phase === "aim" || S.phase === "gauge" || S.phase === "dead" || S.phase === "play" || S.phase === "break";
  const marksOn = !titleActive && (S.mode === "bat" || S.mode === "pitch") && marksPhase && !!(curMarks || prevMarks);
  // 21차: 더쇼 스타일 정밀 송구 — 조준 레티클 + 확정 플래시/배지 + 베이스 임팩트 피드백
  const aimMode = S.mode === "rtts" && !titleActive;
  const aimOn = !!(S.rttsAim && aimMode);
  const aimFx = (S.preciseFx && aimMode) ? S.preciseFx : null;
  const aimImpact = (S.preciseImpact && aimMode) ? S.preciseImpact : null;
  // 22차: 투구 연출 상태 — 포수 사인 마크 · 궤적 미리보기 · 릴리스 플래시/실투 경고 (31차: 삼진 K 팝 배지 제거)
  const pFx = (S.pitchFx && (S.t - S.pitchFx.t0) < S.pitchFx.dur) ? S.pitchFx : null;
  const signOn = !titleActive && reticleOn && !!S.catcherSign;
  const previewOn = !titleActive && reticleOn;
  let _pvLbl = null;   // 23차: 궤적 미리보기 라벨 사각형 — 조준 안내 필이 라벨과 겹치지 않게 배치하는 데 쓴다
  if (!timingOn && !absOn && !reticleOn && !marksOn && !aimOn && !aimFx && !aimImpact && !pFx) {
    if (fxDirty) { fxDirty = false; resetFxCanvas(); }
    return;
  }
  if (!fxDirty) { fxDirty = true; resetFxCanvas(); }
  else fxCtx.clearRect(0, 0, W, H);

  // ── 21차: 정밀 송구 시네마틱 다크 비네트(조준 중 진해지고, 확정 순간 부드럽게 사라짐) ──
  if (aimOn || aimFx) {
    const vigA = aimOn ? clamp(0.35 + 0.65 * (S.aimCamK || 0), 0, 1) : clamp(1 - aimFx.t / aimFx.dur, 0, 1);
    if (vigA > 0.01) {
      fxCtx.save(); fxCtx.globalAlpha = vigA;
      fxCtx.drawImage(aimVignetteCanvas(), 0, 0, W, H);
      fxCtx.restore();
    }
  }

  // ── 21차: 정밀 송구 베이스 임팩트 피드백 — 포구/악송구 순간의 링 펄스·스파크·짧은 배지 ──
  if (aimImpact) {
    const im = aimImpact;
    const u = clamp(im.t / im.dur, 0, 1);
    const sp = projectToScreen(im.x, im.y, im.z, _scr1);
    if (sp) {
      fxCtx.save();
      const icol = im.grade === "miss" ? [255, 92, 92] : (im.grade === "perfect" ? [255, 224, 102] : [220, 240, 255]);
      const icss = (a) => "rgba(" + icol[0] + "," + icol[1] + "," + icol[2] + "," + a + ")";
      const R0 = clamp(Math.min(W, H) * 0.028, 12, 22);
      const rr = R0 * (0.5 + 2.2 * u);
      fxCtx.strokeStyle = icss((1 - u) * 0.95); fxCtx.lineWidth = 4 * (1 - u * 0.7);
      fxCtx.shadowColor = icss(1); fxCtx.shadowBlur = 14 * (1 - u);
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, rr, 0, Math.PI * 2); fxCtx.stroke();
      fxCtx.shadowBlur = 0;
      fxCtx.strokeStyle = icss((1 - u) * 0.6); fxCtx.lineWidth = 2;
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, rr * 0.55, 0, Math.PI * 2); fxCtx.stroke();
      for (let q = 0; q < 8; q++) {
        const a = q * Math.PI / 4 + 0.39;
        fxCtx.strokeStyle = icss((1 - u) * 0.8); fxCtx.lineWidth = 1.6;
        fxCtx.beginPath(); fxCtx.moveTo(sp.x + Math.cos(a) * (rr + 3), sp.y + Math.sin(a) * (rr + 3));
        fxCtx.lineTo(sp.x + Math.cos(a) * (rr + 9 + 6 * u), sp.y + Math.sin(a) * (rr + 9 + 6 * u)); fxCtx.stroke();
      }
      // 31차: 포구/악송구 팝업 배지 텍스트 제거 — 임팩트 링 펄스만
      fxCtx.restore();
    }
  }

  // ── 22차: 포수 사인 타겟 마크(다이아·미트) — ABS 존 위 은은한 펄스, 조준/게이지/윈드업 중 표시 ──
  // 23차: 조준점이 사인 코스(17cm 반경) 안 + 사인 구종 선택 중이면(실시간 일치) 마크가 에메랄드로 밝아진다
  if (signOn) {
    const sg = S.catcherSign;
    const sp = projectToScreen(sg.x, sg.y, PLATE_Z, _scrP);
    if (sp) {
      const ed = projectToScreen(sg.x + 0.055, sg.y, PLATE_Z, _scrQ);
      const rpx = ed ? clamp(Math.hypot(ed.x - sp.x, ed.y - sp.y), 5.5, 20) : 9;
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
      const signLive = S.phase === "aim" && (typeof aimSignState === "function") && aimSignState().both;
      const scol = signLive ? "#4ade80" : (sg.chase ? "#ffb454" : "#7cffcb");
      if (signLive) {
        // 일치 펄스 링 — 사인 마크 바깥으로 에메랄드 링이 퍼졌다 사라진다
        const pr = rpx * (2.0 + 0.7 * pulse);
        fxCtx.save();
        fxCtx.globalAlpha = 0.55 * (1 - pulse * 0.5);
        fxCtx.strokeStyle = "#4ade80"; fxCtx.lineWidth = 1.8; fxCtx.shadowColor = "#4ade80"; fxCtx.shadowBlur = 10;
        fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, pr, 0, Math.PI * 2); fxCtx.stroke();
        fxCtx.restore();
      }
      fxCtx.save();
      fxCtx.translate(sp.x, sp.y); fxCtx.rotate(Math.PI / 4);
      fxCtx.shadowColor = scol; fxCtx.shadowBlur = (signLive ? 11 : 7) + 5 * pulse;
      fxCtx.strokeStyle = scol; fxCtx.lineWidth = signLive ? 2.5 : 2.0;
      fxCtx.globalAlpha = signLive ? 1 : 0.86;
      const d = rpx * (1 + 0.08 * pulse);
      fxCtx.strokeRect(-d, -d, d * 2, d * 2);
      fxCtx.globalAlpha = (signLive ? 0.26 : 0.14) + 0.10 * pulse; fxCtx.fillStyle = scol; fxCtx.fillRect(-d, -d, d * 2, d * 2);
      fxCtx.restore();
      // 미트 아이콘(중앙 다크 원 + 포켓)
      fxCtx.save();
      fxCtx.globalAlpha = 0.94;
      fxCtx.fillStyle = "rgba(6,16,26,0.74)";
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, rpx * 0.64, 0, Math.PI * 2); fxCtx.fill();
      fxCtx.fillStyle = scol;
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, rpx * 0.30, 0, Math.PI * 2); fxCtx.fill();
      fxCtx.restore();
      // 작은 라벨: 포수 사인
      fxCtx.save();
      fxCtx.font = "800 " + Math.round(clamp(Math.min(W, H) * 0.0135, 9, 12)) + "px Pretendard, sans-serif";
      fxCtx.textAlign = "center"; fxCtx.textBaseline = "alphabetic";
      const ly = sp.y - rpx - 7;
      fxCtx.lineWidth = 3.0; fxCtx.strokeStyle = "rgba(4,10,18,0.86)";
      fxCtx.strokeText("포수 사인", sp.x, ly);
      fxCtx.fillStyle = scol; fxCtx.fillText("포수 사인", sp.x, ly);
      fxCtx.restore();
    }
  }

  // ── 22차: 구종 궤적(무브먼트) 미리보기 — 릴리스→예상 도착점 곡선 점선 화살표 + 구종·변화량 라벨 ──
  // 29차: 꺾임이 큰 구종(커브·포크·슬라이더)은 굵은 점선·강한 글로우로 '파란 포물선' 느낌을 살리고 라벨을 더 선명하게
  if (previewOn) {
    const pv = pitchPreviewParams(S.selectedPitch);
    const pdef = pv.def, pcol = (typeof PITCH_FX_COL !== "undefined" && PITCH_FX_COL[S.selectedPitch]) || pdef.col;
    const bigArc = clamp(Math.max(Math.abs(pv.breakY), Math.abs(pv.breakX)) / 0.5, 0, 1);   // 0(밋밋) ~ 1(폭포수)
    const N = 22, pts = [];
    for (let i = 0; i < N; i++) {
      const s = (i / (N - 1)) * 0.955;
      const wp = pitchPreviewPoint(pv, S.aim.x, S.aim.y, s, _pvP);
      const sp = projectToScreen(wp.x, wp.y, wp.z, _scrP);
      if (sp) pts.push({ x: sp.x, y: sp.y });
    }
    if (pts.length >= 4) {
      fxCtx.save();
      fxCtx.lineCap = "round";
      fxCtx.setLineDash(bigArc > 0.6 ? [11, 6] : [7, 6]);
      fxCtx.strokeStyle = "rgba(4,10,18,0.55)"; fxCtx.lineWidth = 5.4 + 1.4 * bigArc;
      fxCtx.beginPath(); fxCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) fxCtx.lineTo(pts[i].x, pts[i].y);
      fxCtx.stroke();
      fxCtx.strokeStyle = pcol; fxCtx.lineWidth = 2.6 + 1.0 * bigArc; fxCtx.shadowColor = pcol; fxCtx.shadowBlur = 8 + 6 * bigArc;
      fxCtx.beginPath(); fxCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) fxCtx.lineTo(pts[i].x, pts[i].y);
      fxCtx.stroke();
      fxCtx.setLineDash([]); fxCtx.shadowBlur = 0;
      // 화살촉(도착점 바로 앞)
      const h = pts[pts.length - 1], h0 = pts[pts.length - 2];
      const ang = Math.atan2(h.y - h0.y, h.x - h0.x);
      const acs = 8 + 2 * bigArc;
      fxCtx.fillStyle = pcol;
      fxCtx.beginPath();
      fxCtx.moveTo(h.x + Math.cos(ang) * acs, h.y + Math.sin(ang) * acs);
      fxCtx.lineTo(h.x + Math.cos(ang + 2.5) * acs, h.y + Math.sin(ang + 2.5) * acs);
      fxCtx.lineTo(h.x + Math.cos(ang - 2.5) * acs, h.y + Math.sin(ang - 2.5) * acs);
      fxCtx.closePath(); fxCtx.fill();
      // 시작점 링
      fxCtx.strokeStyle = pcol; fxCtx.lineWidth = 1.8;
      fxCtx.beginPath(); fxCtx.arc(pts[0].x, pts[0].y, 3.4, 0, Math.PI * 2); fxCtx.stroke();
      // 구종·변화량 라벨(시작점 위)
      const lbx = clamp(pts[0].x, 84, Math.max(84, W - 84));
      const lby = clamp(pts[0].y - 20, 16, Math.max(16, H - 16));
      const eX = pv.breakX >= 0 ? "+" : "−", eY = pv.breakY >= 0 ? "+" : "−";
      const lbl = pdef.name + " · 횡 " + eX + Math.abs(pv.breakX * 100).toFixed(0) + "cm · 종 " + eY + Math.abs(pv.breakY * 100).toFixed(0) + "cm";
      const lblFont = "900 " + Math.round(clamp(Math.min(W, H) * 0.0152, 10.5, 13.5)) + "px Pretendard, sans-serif";
      fxCtx.save(); fxCtx.font = lblFont; const _lw = fxCtx.measureText(lbl).width + 20; fxCtx.restore();
      _pvLbl = { x: clamp(lbx - _lw * 0.5, 4, Math.max(4, W - _lw - 4)), y: lby - 13, w: _lw, h: 26 };
      fxPillText(fxCtx, lbl, lbx, lby, lblFont, pcol, "rgba(4,12,22,0.86)", "rgba(255,255,255,0.30)");
      fxCtx.restore();
    }
  }

  // ── 54차: ABS 판정 링 — 기존의 큰 라벨(STRIKE/BALL)·굵은 링·글로우를 없애고 얇고 옅은 원만 남긴다(날아오는 공을 가리지 않는다) ──
  //    자국 색 통일: 스트라이크·파울 노랑 #facc15 · 볼 초록 #4ade80
  const absFlightK = (S.phase === "pitch" && !(S.pitchInfo && S.pitchInfo.crossed)) ? 0.55 : 1;   // 54차: 공이 날아오는 동안에는 기존 자국을 한 번 더 옅게
  if (absOn) {
    const m = S.zoneMark;
    const sp = projectToScreen(m.x, m.y, PLATE_Z, _scr1);
    if (sp) {
      const mcol = m.strike ? "#facc15" : "#4ade80";
      const al = clamp((S.zoneMark.until - S.t) / 0.4, 0, 1);
      const age = clamp(1 - (S.zoneMark.until - S.t) / 0.95, 0, 1);
      const vs = clamp(Math.min(W, H) / 720, 0.72, 1.14);
      fxCtx.save();
      fxCtx.globalAlpha = al * 0.42 * absFlightK;
      fxCtx.strokeStyle = mcol; fxCtx.lineWidth = 1.3;
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, (9 + age * 7) * vs, 0, Math.PI * 2); fxCtx.stroke();
      fxCtx.restore();
    }
  }

  // ── 21차→54차→55차: ABS 투구 자국 — 반투명하고 단순한 얇은 원 + 옅은 채움(스트라이크·파울 노랑 · 볼 초록) + 작고 은은한 번호, 직전 타석 잔상은 번호 없는 흐린 점 / 55차: 모든 원(이전·현재·최근) 반지름을 하나로 동일화(9.4×ms) ──
  if (marksOn) {
    const ms = clamp(Math.min(W, H) / 720, 0.72, 1.14);
    const fk = absFlightK;   // 공 비행 중에는 자국 전체를 한 번 더 투명하게 — 공 궤적 시야 우선
    const markR = 9.4 * ms;  // 55차: prevMarks·curMarks·최근(last) 모두 같은 반지름(기존 최신 원 8.0 → +17.5%)
    const absCol = function (m) { return (m.strike || m.kind === "foul" || m.foul) ? "#facc15" : "#4ade80"; };
    if (prevMarks) {
      for (let pi = 0; pi < prevMarks.length; pi++) {
        const pm = prevMarks[pi];
        const sp = projectToScreen(pm.x, pm.y, PLATE_Z, _scr1);
        if (!sp) continue;
        const pcol = absCol(pm);
        fxCtx.save();
        fxCtx.globalAlpha = 0.30 * fk;
        fxCtx.strokeStyle = pcol; fxCtx.lineWidth = 1.2;
        fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, markR, 0, Math.PI * 2); fxCtx.stroke();
        fxCtx.globalAlpha = 0.12 * fk; fxCtx.fillStyle = pcol; fxCtx.fill();
        fxCtx.restore();
      }
    }
    if (curMarks) {
      for (let mi = 0; mi < curMarks.length; mi++) {
        const mk = curMarks[mi], last = mi === curMarks.length - 1;
        const sp = projectToScreen(mk.x, mk.y, PLATE_Z, _scr1);
        if (!sp) continue;
        const col = absCol(mk);
        const r = markR;
        fxCtx.save();
        // 아주 연한 채움
        fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        fxCtx.fillStyle = col; fxCtx.globalAlpha = (last ? 0.24 : 0.16) * fk; fxCtx.fill();
        // 얇은 외곽선(글로우·이중 링·어두운 배경 원 없음)
        fxCtx.globalAlpha = (last ? 0.62 : 0.46) * fk;
        fxCtx.strokeStyle = col; fxCtx.lineWidth = last ? 1.6 : 1.3;
        fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, r, 0, Math.PI * 2); fxCtx.stroke();
        // 번호(1, 2, 3…) — 작고 은은하게, 같은 색 글씨 + 미세한 어두운 그림자만
        const num = String(mi + 1);
        fxCtx.globalAlpha = (last ? 0.80 : 0.62) * fk;
        fxCtx.font = "800 " + Math.max(7, Math.round((last ? 9.5 : 8.5) * ms)) + "px Pretendard, sans-serif";
        fxCtx.textAlign = "center"; fxCtx.textBaseline = "middle";
        fxCtx.shadowColor = "rgba(4,10,18,0.75)"; fxCtx.shadowBlur = 2.4;
        fxCtx.fillStyle = col;
        fxCtx.fillText(num, sp.x, sp.y + 0.5);
        fxCtx.restore();
      }
    }
  }

  // ── timing ring ──
  if (timingOn) {
    const sp = projectToScreen(b.x, b.y, b.z, _scr1);
    if (sp) {
      const d = camera3.position.distanceTo(_V1.set(b.x, b.y, b.z));
      const pxPerRad = (H * 0.5) / Math.tan(camera3.fov * Math.PI / 360);
      const ballR = Math.max(5.2, 0.055 * pxPerRad / d);
      const ringR = ballR + Math.max(0, tRem) * 100;
      const a = Math.abs(tRem);
      // read the EXACT same timing windows the swing judgment uses (PERFECT green / GREAT gold / GOOD cyan)
      const crNow = predictCross();
      const winsNow = swingWindows(isGuessHit(crNow.px, crNow.py), inZone(crNow.px, crNow.py));
      const perfect = a <= winsNow.wPerf, great = a <= winsNow.wGreat, good = a <= winsNow.wGood;
      fxCtx.save();
      // faint outer guide ring
      fxCtx.strokeStyle = "rgba(255,255,255,0.22)";
      fxCtx.lineWidth = 1.4;
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, ringR + 9, 0, Math.PI * 2); fxCtx.stroke();
      // main closing ring
      fxCtx.strokeStyle = perfect ? "#4ade80" : (great ? "#ffd166" : (good ? "#7dd3fc" : "rgba(255,255,255,0.94)"));
      fxCtx.lineWidth = perfect ? 4.4 : (great ? 3.2 : (good ? 2.6 : 2.2));
      if (perfect) { fxCtx.shadowColor = "#4ade80"; fxCtx.shadowBlur = 18; }
      else if (great) { fxCtx.shadowColor = "#ffd166"; fxCtx.shadowBlur = 10; }
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, ringR, 0, Math.PI * 2); fxCtx.stroke();
      fxCtx.shadowBlur = 0;
      // contact sweet-spot ring hugging the ball
      fxCtx.strokeStyle = perfect ? "#86efac" : (great ? "rgba(255,209,102,0.9)" : (good ? "rgba(125,211,252,0.85)" : "rgba(255,255,255,0.55)"));
      fxCtx.lineWidth = 1.6;
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, ballR + 3.5, 0, Math.PI * 2); fxCtx.stroke();
      if (good) {
        fxCtx.font = "800 13px Pretendard, sans-serif"; fxCtx.textAlign = "center";
        fxCtx.fillStyle = perfect ? "#4ade80" : (great ? "#ffd166" : "#7dd3fc");
        fxCtx.fillText(perfect ? "PERFECT!" : (great ? "GREAT!" : "GOOD"), sp.x, sp.y - ringR - 16);
      }
      fxCtx.restore();
    }
  }

  // ── 31차: 캐주얼 정밀 송구 안내 한 줄 — 타깃 존·조준점은 3D 메시(syncAimZone)로 표시, 복잡한 2D 눈금·브래킷·점선·시간 호 없음 ──
  //   38차: pill 텍스트·테두리가 현재 구간 색(초록/노랑/주황/빨강)을 따라가고 구간 이름(PERFECT/GOOD/OK/MISS)을 표시
  if (aimOn) {
    const fr = (typeof rttsAimZoneFrame === "function") ? rttsAimZoneFrame() : null;
    if (fr) {
      const fh = "800 " + Math.round(clamp(Math.min(W, H) * 0.0148, 10, 12.5)) + "px Pretendard, sans-serif";
      const amP = S.rttsAim;
      const gP = (typeof rttsAimGradeOf === "function") ? rttsAimGradeOf(Math.hypot(amP.ax, amP.ay)) : "good";
      const gLabel = AIM_GRADE_LABEL[gP] || "GOOD";
      const gCss = AIM_GRADE_CSS[gP] || "#facc15";
      const hint = gLabel + " · → " + baseName(S.rttsAim.base) + " · 가운데 맞추고 탭/클릭/Space";
      fxCtx.save();
      fxPillText(fxCtx, hint, fr.sx, Math.min(H - 20, fr.sy + fr.Rpx * 1.05 + 24), fh, gCss, "rgba(6,16,28,0.82)", gCss);
      fxCtx.restore();
    }
  }

  // ── 21차: 조준 확정 순간 — 짧은 플래시 + 링 수축 펄스 + LASER!/GOOD!/WILD! 배지 ──
  if (aimFx) {
    const fx = aimFx;
    const u = clamp(fx.t / fx.dur, 0, 1);
    const cx = clamp(fx.cx, 0, W), cy = clamp(fx.cy, 0, H), R = fx.R;
    const gcol = fx.grade === "perfect" ? [255, 224, 102] : (fx.grade === "good" ? [255, 250, 232] : (fx.grade === "ok" ? [255, 190, 120] : [255, 86, 86]));
    const gcss = (a) => "rgba(" + gcol[0] + "," + gcol[1] + "," + gcol[2] + "," + a + ")";
    fxCtx.save();
    // 짧은 플래시(전체의 ~22%) — 조준점 중심에서 퍼지는 빛
    if (u < 0.22) {
      const fu = u / 0.22;
      const fl = fxCtx.createRadialGradient(cx, cy, 0, cx, cy, R * (1.1 + fu * 1.2));
      fl.addColorStop(0, "rgba(255,255,255," + (0.62 * (1 - fu)) + ")");
      fl.addColorStop(0.45, gcss(0.42 * (1 - fu)));
      fl.addColorStop(1, gcss(0));
      fxCtx.fillStyle = fl; fxCtx.beginPath(); fxCtx.arc(cx, cy, R * (1.1 + fu * 1.2), 0, Math.PI * 2); fxCtx.fill();
    }
    // 링 수축 펄스: R*1.55 → R*0.18
    const ru = clamp(u / 0.55, 0, 1);
    const ringR = R * (1.55 - 1.37 * (1 - Math.pow(1 - ru, 2.2)));
    const ra = (1 - ru) * 0.95;
    if (ra > 0.01) {
      fxCtx.strokeStyle = gcss(ra); fxCtx.lineWidth = 4.2 * (1 - ru * 0.6);
      fxCtx.shadowColor = gcss(0.9); fxCtx.shadowBlur = 16 * (1 - ru);
      fxCtx.beginPath(); fxCtx.arc(cx, cy, Math.max(2, ringR), 0, Math.PI * 2); fxCtx.stroke();
      fxCtx.shadowBlur = 0;
      fxCtx.strokeStyle = "rgba(255,255,255," + (ra * 0.7) + ")"; fxCtx.lineWidth = 1.4;
      fxCtx.beginPath(); fxCtx.arc(cx, cy, Math.max(2, ringR * 0.72), 0, Math.PI * 2); fxCtx.stroke();
    }
    // 31차: 팝업 배지(LASER!/GOOD!/OK!/WILD!) 제거 — 짧은 링 펄스만 조용히 남긴다
    fxCtx.restore();
  }

  // ── 22차: 릴리스 플래시(PERFECT 골드-에메랄드 / GOOD / HANGER 레드 경고) ──
  if (pFx) {
    const u = clamp((S.t - pFx.t0) / pFx.dur, 0, 1);
    const sp = projectToScreen(pFx.x, pFx.y, PLATE_Z, _scrP);
    if (sp) {
      const gcol = pFx.hanger ? [255, 86, 86] : (pFx.grade === "perfect" ? [255, 224, 102] : (pFx.grade === "great" ? [134, 239, 172] : [125, 211, 252]));
      const gcss = (a) => "rgba(" + gcol[0] + "," + gcol[1] + "," + gcol[2] + "," + a + ")";
      const R = clamp(Math.min(W, H) * 0.050, 16, 42);
      fxCtx.save();
      if (u < 0.30) {
        const fu = u / 0.30;
        const fl = fxCtx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R * (0.9 + fu * 1.8));
        fl.addColorStop(0, "rgba(255,255,255," + (0.52 * (1 - fu)) + ")");
        fl.addColorStop(0.5, gcss(0.5 * (1 - fu)));
        fl.addColorStop(1, gcss(0));
        fxCtx.fillStyle = fl; fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, R * (0.9 + fu * 1.8), 0, Math.PI * 2); fxCtx.fill();
      }
      const ru = clamp(u / 0.60, 0, 1);
      const rr = R * (0.4 + 1.1 * (1 - Math.pow(1 - ru, 2)));
      fxCtx.strokeStyle = gcss((1 - ru) * 0.9); fxCtx.lineWidth = 3.2 * (1 - ru * 0.5);
      fxCtx.shadowColor = gcss(0.9); fxCtx.shadowBlur = 12 * (1 - ru);
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, Math.max(2, rr), 0, Math.PI * 2); fxCtx.stroke();
      fxCtx.shadowBlur = 0;
      if (pFx.hanger || pFx.grade === "perfect") {
        const txt = pFx.hanger ? "HANGER! 실투 주의" : "PERFECT!";
        fxCtx.globalAlpha = u < 0.70 ? 1 : clamp((1 - u) / 0.30, 0, 1);
        const py = clamp(sp.y - R * 1.15 - 18, 18, Math.max(18, H - 18));
        fxPillText(fxCtx, txt, sp.x, py, "900 " + Math.round(clamp(Math.min(W, H) * 0.016, 11, 14)) + "px Pretendard, sans-serif", pFx.hanger ? "#ffb3b3" : "#ffe680", pFx.hanger ? "rgba(48,10,12,0.88)" : "rgba(28,26,6,0.86)", pFx.hanger ? "rgba(255,96,96,0.95)" : "rgba(255,224,102,0.95)");
      }
      fxCtx.restore();
    }
  }

  // ── aim reticle (pitch mode, aim/gauge/windup only — hidden once the ball is in flight) ──
  if (reticleOn) {
    const sp = projectToScreen(S.aim.x, S.aim.y, PLATE_Z, _scr1);
    if (sp) {
      const pulse = 1 + Math.sin(now * 0.008) * 0.12;
      // 22차: 커진 ABS 존 화면에 맞춰 조준 링 반경도 화면 크기에 비례
      const R = Math.max(10, clamp(Math.min(W, H) * 0.0165, 10, 19) * pulse);
      // 23차: 실시간 포수 사인 일치 하이라이트 — 사인 코스(17cm) 안 + 사인 구종이면 레티클이 골드→에메랄드로 변한다
      const signLive = S.phase === "aim" && (typeof aimSignState === "function") && aimSignState().both;
      const rcol = signLive ? "#4ade80" : "#ffd166";
      const rcolSoft = signLive ? "rgba(74,222,128,0.32)" : "rgba(255,209,102,0.30)";
      fxCtx.save();
      fxCtx.strokeStyle = rcolSoft; fxCtx.lineWidth = 1.4;
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, R + 7, 0, Math.PI * 2); fxCtx.stroke();
      fxCtx.strokeStyle = rcol; fxCtx.lineWidth = 2.4;
      if (signLive) { fxCtx.shadowColor = "#4ade80"; fxCtx.shadowBlur = 8; }
      fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, R, 0, Math.PI * 2); fxCtx.stroke();
      fxCtx.beginPath();
      fxCtx.moveTo(sp.x - R - 5, sp.y); fxCtx.lineTo(sp.x - R + 2, sp.y);
      fxCtx.moveTo(sp.x + R - 2, sp.y); fxCtx.lineTo(sp.x + R + 5, sp.y);
      fxCtx.moveTo(sp.x, sp.y - R - 5); fxCtx.lineTo(sp.x, sp.y - R + 2);
      fxCtx.moveTo(sp.x, sp.y + R - 2); fxCtx.lineTo(sp.x, sp.y + R + 5);
      fxCtx.stroke();
      fxCtx.shadowBlur = 0;
      fxCtx.fillStyle = rcol; fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, 2.6, 0, Math.PI * 2); fxCtx.fill();
      fxCtx.restore();
      // 23차: 조준 중 은은한 안내 힌트 — "화면을 드래그해 코스 조준 · [투구]"(드래그 중엔 더 흐리게 · 사인 일치 시 에메랄드로 교체)
      if (S.phase === "aim") {
        const ht = signLive ? "◈ 포수 사인 일치! · [투구]" : "화면을 드래그해 코스 조준 · [투구]";
        const hf = "800 " + Math.round(clamp(Math.min(W, H) * 0.0135, 9.5, 12)) + "px Pretendard, sans-serif";
        const R0 = Math.max(10, clamp(Math.min(W, H) * 0.0165, 10, 19));
        fxCtx.save(); fxCtx.font = hf; const hw = fxCtx.measureText(ht).width + 18; fxCtx.restore();
        const hx = clamp(sp.x - hw * 0.5, 4, Math.max(4, W - hw - 4));
        // 기본은 레티클 아래 · 궤적 라벨과 겹치면 레티클 위로 (세로·가로 모두 텍스트가 겹치지 않게)
        // 가로 폰처럼 높이가 낮은 화면(H<500)은 상단 HUD 아래·존 위의 빈 띄를 고정 위치로 쓴다(사인 마크·미리보기 라벨과 겹침 0)
        const rectAt = (yc) => ({ x: hx, y: clamp(yc - 10, 2, Math.max(2, H - 22)), w: hw, h: 20 });
        const hitsLabel = (r) => !!_pvLbl && !(r.x + r.w + 10 < _pvLbl.x || _pvLbl.x + _pvLbl.w + 10 < r.x || r.y + r.h + 10 < _pvLbl.y || _pvLbl.y + _pvLbl.h + 10 < r.y);
        let pr;
        if (H < 500) pr = rectAt(clamp(H * 0.24, 70, 100));
        else {
          pr = rectAt(sp.y + R0 + 22);
          if (hitsLabel(pr)) { const up = rectAt(sp.y - R0 - 22); if (!hitsLabel(up)) pr = up; }
        }
        fxCtx.save();
        fxCtx.globalAlpha = (typeof AIM_DRAG !== "undefined" && AIM_DRAG.active) ? 0.34 : 0.84;
        fxPillText(fxCtx, ht, pr.x + pr.w * 0.5, pr.y + pr.h * 0.5, hf, signLive ? "#c9ffd9" : "#ffe7a8", signLive ? "rgba(6,34,18,0.82)" : "rgba(8,16,26,0.72)", signLive ? "rgba(74,222,128,0.85)" : "rgba(255,209,102,0.36)");
        fxCtx.restore();
      }
    }
  }
}
