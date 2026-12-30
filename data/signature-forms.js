/**
 * data/signature-forms.js — 33차: KBO 시그니처 타격폼 6종 · 투구폼 5종 (경량 델타 오버레이)
 *   · 기본 타자 폼 '마크 3' 과 기본 투수 폼 '704b38e' 위에 얹는 '델타(오프셋) 숫자'만 담는다.
 *   · 새 3D 메시/지오메트리 0 · 숫자 파라미터 몇 KB — 런타임 비용 사실상 0 (기본 폼은 델타 전부 0 → 0.000 오차).
 *   · 근거: /workspace/tmp/kbo-forms-research.md — 봄데연구소 2026 실측(팔 각도·릴리스 높이·좌우) 23명 +
 *     기사·분석·나무위키 기반 타격폼 22명 → 대표 아키타입 6종(A~F) / 5종(①~⑤).
 *     · 타자 파라미터(개폐 각도·폭·손 높이·배트 틸트·레그리프트·스트라이드·힙턴·팔로스루)는 조사된 특징을
 *       3D로 옮기기 위한 설계 제안값이며 실측 인체 계측값이 아니다(확인된 선수만 사실 기반).
 *     · 투수 팔 각도·릴리스 높이·좌우(cm)는 실측값. 기본 모델의 릴리스 손 고도는 몸통 로컬 71.6°(실측 좌표 기준 172.8cm) —
 *       아키타입의 팔 각도로 어깨→손 각도를 돌리고, 실측 릴리스 높이에 맞춰 hip 높이를 보정한다.
 *   · 의존성: 없음(순수 데이터·해석 함수). 로드 순서: data/kbo-stadiums.js 다음 · engine/ 첫 스크립트 앞.
 */
"use strict";

const SIG_FORMS_VERSION = "v0.31";
const SIG_DEG = Math.PI / 180;
const SIG_ARM0_ELEV_DEG = 71.6;   // 기본 704b38e 릴리스(0.80) 순간 어깨→손 고도(몸통 로컬) — 기본 포즈는 여기서 출발
const SIG_SIDE0_CM = 30;          // 기본 릴리스 좌우 기준(cm)
const SIG_SIDE_SHIFT_K = 0.12;    // releaseSideCm 1cm당 몸통 로컬 x 이동(m) — 1.8m 모델 스케일

// ─────────────────────────────────────────────────────────────
// 타격폼 6종 — A(기본 마크 3) + B~F 델타 오버레이 5종
//   delta 단위: openDeg(개폐 +오픈/−클로즈드) · widthM(스탠스 폭) · handM(손 높이) · tiltDeg(배트 틸트)
//               liftM(레그리프트 정점) · strideM(스트라이드) · crouchM(하체 낮춤) · turnDeg(팔로우스루 덜 도는 각) · loftDeg(팔로우스루 배트 고도)
//   ※ delta 는 모델 기본 마크 3 을 기준으로 조사 아키타입 차이(아키타입 − A)를 모델 스케일로 옮긴 값.
// ─────────────────────────────────────────────────────────────
const SIG_BATTER_ORDER = ["default", "slugger", "closed", "line_drive", "crouch", "spray"];
const SIG_BATTER_FORMS = {
  default: {
    id: "default", chip: "기본 (마크 3)", name: "하이레그킥 · 폭발 힙턴형", arch: "A", players: "김도영 · 허인서",
    ref: "스탠스 -3° · 폭 0.48m · 손 1.20m · 틸트 84° · 레그리프트 0.38m · 스트라이드 0.20m · 스윙면 18° · 힙턴 60°",
    note: "기본 타자 폼 마크 3 그대로 — 델타 없음(기존 좌표 0.000)", delta: null
  },
  slugger: {
    id: "slugger", chip: "오픈 어퍼컷", name: "오픈 · 어퍼컷 거포형", arch: "B",
    players: "노시환 · 강백호 · 디아즈 · 힐리어드 · 카스트로 · 데이비슨",
    ref: "스탠스 20° 오픈 · 폭 0.52m · 손 1.45m · 틸트 52° · 레그리프트 0.25m · 스트라이드 0.18m · 스윙면 28° · 힙턴 55°",
    note: "스탠스를 20° 열고 손을 눈높이까지 — 배트를 머리 뒤로 눕히고 레그리프트는 줄이며 어퍼컷 팔로스루를 키운다",
    delta: { openDeg: 23, widthM: 0.04, handM: 0.25, tiltDeg: -16, liftM: -0.0195, strideM: -0.02, crouchM: 0, turnDeg: 4, loftDeg: 8 }
  },
  closed: {
    id: "closed", chip: "클로즈드 풀스윙", name: "클로즈드 · 홈플레이트 밀착 풀스윙형", arch: "C", players: "최정",
    ref: "스탠스 -14° 클로즈드 · 폭 0.46m · 손 1.25m · 틸트 68° · 레그리프트 0.22m · 스트라이드 0.15m · 스윙면 27° · 힙턴 55°",
    note: "스탠스를 14° 닫고 상체를 감아 놓은 클로즈드 — 좁은 스탠스·짧은 스트라이드·큰 풀스윙 팔로스루",
    delta: { openDeg: -11, widthM: -0.02, handM: 0.05, tiltDeg: -8, liftM: -0.024, strideM: -0.05, crouchM: 0, turnDeg: 4, loftDeg: 9 }
  },
  line_drive: {
    id: "line_drive", chip: "레벨 라인드라이브", name: "레벨 라인드라이브 컨택형", arch: "D",
    players: "구자욱 · 오스틴 · 박성한 · 최원준 · 나성범",
    ref: "스탠스 6° · 폭 0.55m · 손 1.16m · 틸트 72° · 레그리프트 0.16m · 스트라이드 0.12m · 스윙면 10° · 힙턴 50°",
    note: "발을 어깨보다 넓게(1.3×) 디디고 손은 어깨 높이 — 낮은 레그리프트·짧은 스트라이드·평탄한 레벨 스윙",
    delta: { openDeg: 9, widthM: 0.07, handM: -0.04, tiltDeg: -6, liftM: -0.033, strideM: -0.08, crouchM: 0, turnDeg: 8, loftDeg: -8 }
  },
  crouch: {
    id: "crouch", chip: "오픈 크라우치", name: "오픈 · 크라우치 출루형 (테이블세터·포수)", arch: "E",
    players: "박해민 · 홍창기 · 양의지 · 박동원",
    ref: "스탠스 18° 오픈 · 폭 0.50m · 하체 −0.06m · 손 1.02m · 틸트 62° · 레그리프트 0.07m · 스트라이드 0.09m · 스윙면 6° · 힙턴 44°",
    note: "스탠스를 18° 열고 고관절(힌지)을 접어 하체를 6cm 낮춘 크라우치 — 손은 가슴 높이, 토탭처럼 낮은 레그리프트, 간결한 스윙",
    delta: { openDeg: 21, widthM: 0.02, handM: -0.18, tiltDeg: -11, liftM: -0.0465, strideM: -0.11, crouchM: -0.06, turnDeg: 12.8, loftDeg: -12 }
  },
  spray: {
    id: "spray", chip: "스위치 스프레이", name: "스위치 · 배드볼 스프레이형", arch: "F",
    players: "레이예스 · 김주원 · 박민우 · 문현빈",
    ref: "스탠스 5° · 폭 0.50m · 손 1.10m · 틸트 76° · 레그리프트 0.09m · 스트라이드 0.10m · 스윙면 12° · 힙턴 46°",
    note: "간결한 스윙으로 존을 가리지 않는 스프레이 — 낮은 손 높이·거의 토탭 수준의 레그리프트·짧은 스트라이드·작은 힙턴",
    delta: { openDeg: 8, widthM: 0.02, handM: -0.10, tiltDeg: -4, liftM: -0.0435, strideM: -0.10, crouchM: 0, turnDeg: 11.2, loftDeg: -6 }
  }
};

// ─────────────────────────────────────────────────────────────
// 투구폼 5종 — 기본 704b38e(정석 하이 쓰리쿼터) + 실측 델타 4종
//   params: armAngleDeg(어깨→손 고도, 실측 팔 각도) · releaseHeightCm(실측 릴리스 높이) · releaseSideCm(실측 릴리스 좌우)
//           leanDeltaRad(릴리스 구간 상체 기울기) · hipDeltaM(릴리스 구간 hip 높이) · reachScale(팔 신전 배율)
//           liftDeltaM(레그리프트 정점) · strideDeltaM(스트라이드 앞발 거리)
//   ※ releaseHeightCm 는 실제 모델 릴리스 손 높이(마운드 위)로 그대로 맞춘다(posePitcher 가 hip 높이를 보정).
// ─────────────────────────────────────────────────────────────
const SIG_PITCHER_ORDER = ["default", "top", "overhand", "low3q", "submarine"];
const SIG_PITCHER_FORMS = {
  default: {
    id: "default", chip: "하이 쓰리쿼터", name: "정석 하이 쓰리쿼터 (기본 704b38e)", arch: "②",
    players: "류현진 · 양현종 · 문동주 · 후라도 · 아빌라 · 전상현 · 이영하 · 손주영 · 알칸타라 · 임찬규",
    ref: "팔 각도 42~69° · 릴리스 172~194cm · 좌우 33~54cm · 레그리프트 0.45m · 스트라이드 0.80×신장",
    note: "기본 투수 폼 704b38e 그대로 — 델타 없음(기존 좌표 0.000)", params: null
  },
  top: {
    id: "top", chip: "탑 오버핸드 105°", name: "익스트림 오버핸드(탑) · 포크/커터형", arch: "⑤", players: "신민혁 · 조병현",
    ref: "팔 각도 92~105° · 릴리스 177~193cm · 좌우 13~18cm · 레그리프트 0.50m · 스트라이드 0.85×신장",
    note: "팔을 머리 꼭대기 위로 — 상체를 세우고(lean −) hip 을 높여 릴리스 높이를 최고로 올린다",
    params: { armAngleDeg: 105, releaseHeightCm: 180, releaseSideCm: 15, leanDeltaRad: -0.30, hipDeltaM: 0.08, reachScale: 1.02, liftDeltaM: 0.05, strideDeltaM: 0.06 }
  },
  overhand: {
    id: "overhand", chip: "오버핸드 72°", name: "정통 오버핸드 파워", arch: "①", players: "곽빈 · 안우진 · 최민석",
    ref: "팔 각도 72° · 릴리스 176~184cm · 좌우 28~31cm · 레그리프트 0.55m · 스트라이드 0.85×신장",
    note: "어깨 위 정통 오버핸드 — 상체를 살짝 세우고 릴리스 높이를 기본보다 올린다",
    params: { armAngleDeg: 72, releaseHeightCm: 178, releaseSideCm: 30, leanDeltaRad: -0.05, hipDeltaM: 0.03, reachScale: 1.0, liftDeltaM: 0.05, strideDeltaM: 0.05 }
  },
  low3q: {
    id: "low3q", chip: "로우3Q·사이드암 28°", name: "로우 쓰리쿼터 / 사이드암 스위퍼·싱커형", arch: "③",
    players: "원태인 · 김택연 · 네일 · 올러 · 박영현 · 구창모 · 김재윤",
    ref: "팔 각도 26~41° · 릴리스 159~179cm · 좌우 38~70cm · 레그리프트 0.40m · 스트라이드 0.75×신장",
    note: "어깨선 수평 바깥에서 나오는 로우 슬롯 — 팔을 28°로 내리고 몸 옆으로 더 벌려 릴리스한다",
    params: { armAngleDeg: 28, releaseHeightCm: 164, releaseSideCm: 52, leanDeltaRad: 0.06, hipDeltaM: 0.06, reachScale: 1.05, liftDeltaM: -0.03, strideDeltaM: -0.06 }
  },
  submarine: {
    id: "submarine", chip: "잠수함 -42°", name: "언더핸드 잠수함", arch: "④", players: "고영표",
    ref: "팔 각도 -42° · 릴리스 97cm · 좌우 82cm · 레그리프트 0.35m · 스트라이드 0.70×신장",
    note: "무릎~허벅지 높이에서 아래→위로 떠오르는 잠수함 — 팔을 -42°로 내리고 hip 을 낮춰 릴리스 높이 97cm",
    params: { armAngleDeg: -42, releaseHeightCm: 97, releaseSideCm: 82, leanDeltaRad: 0.0, hipDeltaM: -0.05, reachScale: 1.0, liftDeltaM: -0.10, strideDeltaM: -0.12 }
  }
};

// ─────────────────────────────────────────────────────────────
// KBO 스타 선수 → 아키타입 자동 매칭 (KBO_ROSTERS 실제 등록 이름 + 기사 표기 풀네임 별칭)
//   미등록 선수 = 기본 폼. 커리어 내 선수 본인(이름 일치)은 허브에서 고른 선택(c.batForm/c.pitchForm)이 우선.
// ─────────────────────────────────────────────────────────────
const SIG_BATTER_BY_PLAYER = {};
(function () {
  const reg = { default: "김도영,허인서", slugger: "노시환,강백호,디아즈,르윈 디아즈,힐리어드,샘 힐리어드,카스트로,해럴드 카스트로,데이비슨,맷 데이비슨",
    closed: "최정", line_drive: "구자욱,오스틴,오스틴 딘,박성한,최원준,나성범", crouch: "박해민,홍창기,양의지,박동원", spray: "문현빈,박민우,김주원,레이예스,빅터 레이예스" };
  for (const id in reg) reg[id].split(",").forEach(function (n) { SIG_BATTER_BY_PLAYER[n.trim()] = id; });
})();

// 투수 23명 — 실측(팔 각도°, 릴리스 높이cm, 좌우cm). form "default" 는 측정값만 기록하고 델타는 적용하지 않는다(기본 0.000).
const SIG_PITCHER_BY_PLAYER = {};
(function () {
  const rows = [
    ["곽빈", "overhand", 72, 184, 31], ["안우진", "overhand", 72, 176, 28], ["최민석", "overhand", 72, 176, 28],
    ["신민혁", "top", 105, 177, 13], ["조병현", "top", 92, 193, 18],
    ["원태인", "low3q", 28, 165, 50], ["김택연", "low3q", 41, 171, 47], ["네일", "low3q", 30, 179, 61], ["제임스 네일", "low3q", 30, 179, 61],
    ["올러", "low3q", 26, 179, 67], ["아담 올러", "low3q", 26, 179, 67], ["박영현", "low3q", 30, 159, 38], ["구창모", "low3q", 28, 175, 70], ["김재윤", "low3q", 26, 171, 63],
    ["고영표", "submarine", -42, 97, 82],
    ["류현진", "default", 42, 183, 53], ["양현종", "default", 46, 182, 53], ["문동주", "default", 42, 181, 53], ["후라도", "default", 69, 183, 33],
    ["아리엘 후라도", "default", 69, 183, 33], ["아빌라", "default", 57, 172, 37], ["전상현", "default", 56, 173, 38], ["이영하", "default", 50, 194, 54],
    ["손주영", "default", 53, 188, 46], ["알칸타라", "default", 42, 175, 42], ["임찬규", "default", null, null, null]
  ];
  rows.forEach(function (r) { SIG_PITCHER_BY_PLAYER[r[0]] = { form: r[1], armAngleDeg: r[2], releaseHeightCm: r[3], releaseSideCm: r[4] }; });
})();

// ─────────────────────────────────────────────────────────────
// 정규화(캐시) — poses-anim 이 매 프레임 재사용. 기본 폼은 active:false (아무 델타도 적용되지 않음).
// ─────────────────────────────────────────────────────────────
const _SIG_BAT_CACHE = {};
function sigBatterForm(id) {
  const f = SIG_BATTER_FORMS[id] ? SIG_BATTER_FORMS[id] : SIG_BATTER_FORMS.default;
  if (_SIG_BAT_CACHE[f.id]) return _SIG_BAT_CACHE[f.id];
  const d = f.delta;
  const n = d ? {
    id: f.id, active: true,
    openRad: d.openDeg * SIG_DEG, widthHalf: d.widthM * 0.5, handDelta: d.handM, tiltRad: d.tiltDeg * SIG_DEG,
    liftDelta: d.liftM, strideDelta: d.strideM, crouch: d.crouchM, turnBack: d.turnDeg * SIG_DEG, followLoftRad: d.loftDeg * SIG_DEG
  } : { id: "default", active: false, openRad: 0, widthHalf: 0, handDelta: 0, tiltRad: 0, liftDelta: 0, strideDelta: 0, crouch: 0, turnBack: 0, followLoftRad: 0 };
  _SIG_BAT_CACHE[f.id] = n;
  return n;
}

const _SIG_PITCH_CACHE = {};
const _SIG_PITCH_ZERO = { id: "default", active: false, armAngleDeg: SIG_ARM0_ELEV_DEG, targetReleaseY: 1.7276, releaseSideCm: SIG_SIDE0_CM, sideShiftM: 0,
  leanDeltaRad: 0, hipDeltaM: 0, reachScale: 1, liftDeltaM: 0, strideDeltaM: 0 };
function sigPitcherForm(id, armAngleDeg, releaseHeightCm, releaseSideCm) {
  const f = SIG_PITCHER_FORMS[id] ? SIG_PITCHER_FORMS[id] : SIG_PITCHER_FORMS.default;
  if (!f.params) return _SIG_PITCH_ZERO;
  const arm = (armAngleDeg != null) ? armAngleDeg : f.params.armAngleDeg;
  const relH = (releaseHeightCm != null) ? releaseHeightCm : f.params.releaseHeightCm;
  const side = (releaseSideCm != null) ? releaseSideCm : f.params.releaseSideCm;
  const key = f.id + "|" + arm + "|" + relH + "|" + side;
  if (_SIG_PITCH_CACHE[key]) return _SIG_PITCH_CACHE[key];
  const p = f.params;
  const n = { id: f.id, active: true, armAngleDeg: arm, targetReleaseY: relH / 100, releaseSideCm: side, sideShiftM: (side - SIG_SIDE0_CM) * SIG_SIDE_SHIFT_K / 100,
    leanDeltaRad: p.leanDeltaRad, hipDeltaM: p.hipDeltaM, reachScale: p.reachScale, liftDeltaM: p.liftDeltaM, strideDeltaM: p.strideDeltaM,
    baseArmAngleDeg: p.armAngleDeg, baseReleaseHeightCm: p.releaseHeightCm, baseReleaseSideCm: p.releaseSideCm };
  _SIG_PITCH_CACHE[key] = n;
  return n;
}

// ─────────────────────────────────────────────────────────────
// 이름 → 폼 해석
//   · 커리어 내 선수(이름 == S.career.name && S.careerOn): 허브에서 고른 폼(c.batForm / c.pitchForm)
//   · KBO 실명 로스터: 자동 매칭 / 미등록·고교·MLB 가상 선수: 기본 폼
// ─────────────────────────────────────────────────────────────
function sigCareerSelf(name) {
  if (typeof S === "undefined" || !S || !S.careerOn || !S.career || !name) return null;
  return (S.career.name === name) ? S.career : null;
}
function sigBatterFormIdFor(name) {
  const self = sigCareerSelf(name);
  if (self) return SIG_BATTER_FORMS[self.batForm] ? self.batForm : "default";
  const id = SIG_BATTER_BY_PLAYER[name];
  return (id && SIG_BATTER_FORMS[id]) ? id : "default";
}
function sigBatterFormFor(name) { return sigBatterForm(sigBatterFormIdFor(name)); }

function sigPitcherLine(name) {
  const self = sigCareerSelf(name);
  if (self) {
    const id = SIG_PITCHER_FORMS[self.pitchForm] ? self.pitchForm : "default";
    const f = SIG_PITCHER_FORMS[id];
    return f.params ? { form: id, armAngleDeg: f.params.armAngleDeg, releaseHeightCm: f.params.releaseHeightCm, releaseSideCm: f.params.releaseSideCm, self: true }
      : { form: "default", self: true };
  }
  const row = SIG_PITCHER_BY_PLAYER[name];
  if (!row) return { form: "default", unregistered: true };
  return { form: row.form, armAngleDeg: row.armAngleDeg, releaseHeightCm: row.releaseHeightCm, releaseSideCm: row.releaseSideCm };
}
function sigPitcherFormIdFor(name) { return sigPitcherLine(name).form; }
function sigPitcherFormFor(name) {
  const ln = sigPitcherLine(name);
  if (ln.form === "default") return _SIG_PITCH_ZERO;
  return sigPitcherForm(ln.form, ln.armAngleDeg, ln.releaseHeightCm, ln.releaseSideCm);
}
// 테스트·훅 편의: 폼 id 또는 선수 이름 중 아무거나 받아 정규화 폼 반환
function sigPitcherFormByRef(ref) {
  if (SIG_PITCHER_FORMS[ref]) return SIG_PITCHER_FORMS[ref].params ? sigPitcherForm(ref) : _SIG_PITCH_ZERO;
  return sigPitcherFormFor(ref);
}
function sigBatterFormByRef(ref) {
  if (SIG_BATTER_FORMS[ref]) return sigBatterForm(ref);
  return sigBatterForm(SIG_BATTER_BY_PLAYER[ref] || "default");
}
