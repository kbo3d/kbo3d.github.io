/**
 * data/kbo-rosters.js — KBO 10구단 실제 2026 로스터 핵심 140명 + 구단 키트(KBO_KITS) — 27차(v0.25) 컨센서스 OVR 반영
 *   · 27차: 2026 시즌 실제 소속 기준(2026-27 FA 4명 원복 — 구자욱 삼성 · 홍창기 LG · 김호령 KIA · 박동원 LG)
 *     구단별 핵심 야수 8~11명(삼성 15명 · LG 16명 · SSG/두산/키움 13명) → 경기 선발 9명(lineup)은 항상 9개 수비 포지션 +
 *     부족분은 1군 비핵심 야수 1명으로 보충(fill: true, OVR 없음 — careerKboCoreNames 제외) · 나머지 핵심 야수는 bench
 *   · 컨센서스 OVR: recOvr(2026 정규시즌 WAR 기반) + repDelta(-1~+2) = finalOvr(48~97)
 *     lineup 튜플 = [num, name, pos, con, pow, spd, arm, fld, eye, recOvr, repDelta, finalOvr, ovrNote, fill?]
 *     투수 = { ..., recOvr, repDelta, finalOvr, ovrNote } · finalOvr 은 선수단 모달 · 팀 평균 OVR(careerClubBaseOvr) · 동적 팀 전력에 사용
 *     기존 gameplay 스텟(타자 con/pow/spd/arm/fld/eye · 투수 vel/ctl/brk/sta)은 100% 그대로 보존
 *   · KBO_KITS: { main, trim, cap, pants, sb } — 구단 실제 팀 컬러
 *   · KBO_ROSTERS[clubId].lineup:   [등번호, 이름, 포지션, con, pow, spd, arm, fld, eye]
 *   · KBO_ROSTERS[clubId].pitchers: { num, name, era, velo, role, throws, arsenal, pk, sig, tat{vel,ctl,brk,sta} }
 *   · 로드 직후 lineupObj(야수 객체)·pitchers.tat 기본값 후처리(Object.keys forEach)를 수행.
 * · 의존성: 없음 (순수 데이터). 로드 순서: 데이터 2번째.
 */
"use strict";

// ── KBO 10구단 실제 팀 컬러 · 유니폼 · 대표 선수 로스터 + 스타 스텟 ──
const KBO_KITS = {
  "kbo-kia":     { main: "#EA0029", trim: "#111111", cap: "#111111", pants: "#F3F4F6", sb: "#ff5c6c" },
  "kbo-samsung": { main: "#074CA1", trim: "#C9D6E8", cap: "#074CA1", pants: "#F3F4F6", sb: "#4f8fe8" },
  "kbo-lg":      { main: "#C30452", trim: "#111111", cap: "#C30452", pants: "#F3F4F6", sb: "#ff5c8a" },
  "kbo-doosan":  { main: "#131230", trim: "#E03A3E", cap: "#131230", pants: "#F3F4F6", sb: "#7c7ce0" },
  "kbo-ssg":     { main: "#CE0E2D", trim: "#FFFFFF", cap: "#CE0E2D", pants: "#F3F4F6", sb: "#ff5a6e" },
  "kbo-kt":      { main: "#1F2937", trim: "#E60012", cap: "#111111", pants: "#F3F4F6", sb: "#9aa7b8" },
  "kbo-lotte":   { main: "#041E42", trim: "#D6001C", cap: "#041E42", pants: "#F3F4F6", sb: "#4f7ae0" },
  "kbo-hanwha":  { main: "#FF6600", trim: "#111111", cap: "#FF6600", pants: "#F3F4F6", sb: "#ff8a3d" },
  "kbo-nc":      { main: "#315288", trim: "#C6A15B", cap: "#315288", pants: "#F3F4F6", sb: "#6d9be0" },
  "kbo-kiwoom":  { main: "#570514", trim: "#FFFFFF", cap: "#570514", pants: "#F3F4F6", sb: "#c0506a" }
};
// 15차: KBO 10구단 실제 2026 로스터 — 야수 9명 + 투수 5명(SP1·SP2·SP3·CL·SU) = 140명
//   · 등번호·이름·포지션·좌/우타투·2026 실제 성적 z-score 스텟(30~99, 60 = KBO 평균 ×1.00)
//   · 투수 arsenal = 2026 KBO 공식 구종분석 실제 구사 구종만(양현종 → four/slider/change/curve 뿐, 너클볼·포크 0)
//   · pk = 2026 KBO 공식 구종분석의 구종별 실제 평균 구속(km/h) · velo = 패스트볼 평균 기준 오프셋(pk 없을 때 대체)
//   · 출처: /workspace/tmp/kbo-rosters-2026.json (2026-12-27 기준 · 나무위키/KBO 공식/야구나라 구종분석)
// 라인업: [등번호, 이름, 포지션, con, pow, spd, arm, fld, eye] · 투수: { num, name, era, velo, role, throws, arsenal, pk, sig, tat { vel, ctl, brk, sta } }
const KBO_ROSTERS = {
  "kbo-kia": {
    lineup: [
      [27, "김호령", "중견수", 56, 60, 76, 72, 89, 46, 72, 1, 73, "컨센서스 +1 · 141G 13홈런·커리어하이, 수비 +28.0 리그 최고·중견수 1172이닝(팀 91.6%)·수비상 2위 \"리그 최상급 중견수\", FA…"],
      [3, "김선빈", "2루수", 76, 36, 52, 64, 64, 74, 68, 0, 68, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [5, "김도영", "3루수", 78, 96, 82, 80, 80, 82, 97, 0, 97, "리그 1인자(MVP) · recOvr 97 상한"],
      [26, "카스트로", "1루수", 78, 83, 46, 58, 52, 46, 70, 1, 71, "컨센서스 +1 · 99G .327 21홈런 88타점 OPS .928, 6월 이후 76G .348 19홈런 OPS .992·OPS 상위 4위 \"KBO 폭격\""],
      [47, "나성범", "우익수", 64, 83, 38, 74, 64, 66, 79, 1, 80, "컨센서스 +1 · 4년 만 풀타임 .303 31홈런 97타점·득점권 .353 \"몸값에 걸맞은 활약\"·주장"],
      [15, "박재현", "지명타자", 64, 66, 86, 68, 70, 44, 72, 1, 73, "컨센서스 +1 · 20세 2년차 132G .293 19홈런 21도루 OPS .802·득점권 .342, 2025(.081)→\"2026 KIA 최고 히트상품\""],
      [1, "박정우", "좌익수", 68, 40, 76, 62, 66, 72, 63, 0, 63, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [25, "한준수", "포수", 64, 55, 40, 68, 56, 76, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [16, "하주석", "유격수", 54, 46, 52, 70, 54, 44, 55, 0, 55, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 40, name: "네일", era: "3.49", velo: -4, role: "SP1", throws: "우", arsenal: ["slider", "two", "change"], pk: {slider: 133.9, two: 144.7, change: 136.4}, sig: "스위퍼", tat: {vel: 58, ctl: 78, brk: 68, sta: 95}, recOvr: 75, repDelta: 1, finalOvr: 76, ovrNote: "컨센서스 +1 · 183이닝(리그 최다)·13승 ERA 3.49, PS 3G ERA 1.65, 3시즌 통산 ERA 2.79 — 이닝·큰 경기 모두 증명한…" },
      { num: 33, name: "올러", era: "3.13", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "slider", "change", "curve"], pk: {four: 147.9, slider: 132.9, change: 136.6, curve: 128.3}, sig: "직구", tat: {vel: 74, ctl: 72, brk: 78, sta: 93}, recOvr: 74, repDelta: 1, finalOvr: 75, ovrNote: "컨센서스 +1 · 178이닝·180K ERA 3.13 \"압도적 구위\" 리그 정상급 원투펀치" },
      { num: 54, name: "양현종", era: "4.19", velo: -8, role: "SP3", throws: "좌", arsenal: ["four", "slider", "change", "curve"], pk: {four: 137.3, slider: 130.2, change: 126.4, curve: 115.4}, sig: "직구", tat: {vel: 48, ctl: 62, brk: 52, sta: 78}, recOvr: 55, repDelta: 1, finalOvr: 56, ovrNote: "컨센서스 +1 · 38세, 구속·이닝 하락(ERA 4.19·13년 만 규정이닝 미달)에도 12승·토종 유일 100이닝 \"최강 5선발\" 버팀목" },
      { num: 65, name: "성영탁", era: "3.47", velo: -7, role: "CL", throws: "우", arsenal: ["slider", "two", "change", "curve"], pk: {slider: 133.5, two: 142.3, change: 131.5, curve: 125.3}, sig: "커터", tat: {vel: 50, ctl: 70, brk: 54, sta: 56}, recOvr: 65, repDelta: 0, finalOvr: 65, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 51, name: "전상현", era: "2.33", velo: -6, role: "SU", throws: "우", arsenal: ["four", "slider", "fork", "curve"], pk: {four: 140.8, slider: 132.8, fork: 131.7, curve: 124.1}, sig: "직구", tat: {vel: 56, ctl: 88, brk: 64, sta: 50}, recOvr: 71, repDelta: 2, finalOvr: 73, ovrNote: "컨센서스 +2 · 46.1IP ERA 2.33·WHIP 0.80(구원 1위)·피출루율 .233(1위)·BB/9 1.36, 5년 연속 10홀드·통산 100홀" }
    ]
  },
  "kbo-samsung": {
    lineup: [
      [58, "김지찬", "중견수", 78, 36, 90, 56, 62, 70, 71, 0, 71, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [5, "구자욱", "좌익수", 89, 76, 76, 70, 62, 83, 84, 2, 86, "컨센서스 +2 · 타율·출루 2관왕 + KS MVP(.500)·캡틴, 리그 최고 타자 반열"],
      [0, "디아즈", "1루수", 70, 79, 46, 55, 58, 70, 74, 1, 75, "컨센서스 +1 · 144G .305 26홈런 129타점(2위) OPS .892, 최근 2년 76홈런 287타점, GG 후보 2위(WAR 4.07)"],
      [34, "최형우", "지명타자", 70, 66, 36, 36, 36, 70, 63, 1, 64, "컨센서스 +1 · 43세 137G .301 18홈런 106타점, 3할+100타점 7명 중 1명, GG 142표(비수상자 최다)·통산 기록 갱신…"],
      [47, "강민호", "포수", 62, 64, 36, 78, 66, 62, 62, 0, 62, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [66, "박승규", "우익수", 62, 62, 68, 64, 70, 78, 71, 1, 72, "컨센서스 +1 · 106G .265 13홈런·wRC 123·수비 +5.9, 9~10월 .191→KS .500(16타수 8안타)·PO .294, KS MVP"],
      [7, "이재현", "유격수", 50, 72, 56, 78, 58, 62, 62, 0, 62, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [61, "전병우", "3루수", 54, 64, 48, 66, 64, 68, 63, 0, 63, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [16, "류지혁", "2루수", 66, 42, 76, 62, 60, 64, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    bench: [
      [39, "김성윤", "우익수", 74, 46, 68, 62, 70, 68, 70, 0, 70, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 75, name: "후라도", era: "3.54", velo: -4, role: "SP1", throws: "우", arsenal: ["two", "change", "four", "slider"], pk: {two: 142.6, change: 133.3, four: 143.1, slider: 131.4}, sig: "투심", tat: {vel: 58, ctl: 74, brk: 54, sta: 86}, recOvr: 66, repDelta: 1, finalOvr: 67, ovrNote: "컨센서스 +1 · 정규시즌 150IP 9승 ERA 3.54·QS 17(어깨 부상 7월 이탈)" },
      { num: 18, name: "원태인", era: "4.52", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "change", "slider"], pk: {four: 143.4, change: 128.9, slider: 132.9}, sig: "직구", tat: {vel: 60, ctl: 70, brk: 66, sta: 84}, recOvr: 75, repDelta: 1, finalOvr: 76, ovrNote: "컨센서스 +1 · 정규시즌 커리어로우(ERA 4.52)" },
      { num: 20, name: "최원태", era: "4.68", velo: -5, role: "SP3", throws: "우", arsenal: ["four", "change", "slider", "two"], pk: {four: 143.7, change: 125.0, slider: 136.3, two: 143.7}, sig: "직구", tat: {vel: 58, ctl: 60, brk: 68, sta: 78}, recOvr: 63, repDelta: 0, finalOvr: 63, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 62, name: "김재윤", era: "3.22", velo: -5, role: "CL", throws: "우", arsenal: ["four", "slider", "fork"], pk: {four: 141.3, slider: 125.3, fork: 128.8}, sig: "직구", tat: {vel: 58, ctl: 76, brk: 74, sta: 68}, recOvr: 85, repDelta: -1, finalOvr: 84, ovrNote: "컨센서스 -1 · 세이브왕(35SV)이지만 홈 ERA 5.65/원정 0.00 극심한 편차, PO 직전 부상으로 PS 결장" },
      { num: 28, name: "이승민", era: "2.65", velo: -5, role: "SU", throws: "좌", arsenal: ["four", "slider", "change", "curve"], pk: {four: 139.7, slider: 128.9, change: 122.5, curve: 120.4}, sig: "직구", tat: {vel: 52, ctl: 62, brk: 64, sta: 70}, recOvr: 72, repDelta: 1, finalOvr: 73, ovrNote: "컨센서스 +1 · 74G 68IP ERA 2.65·23홀드(2위), PS 10경기 중 8경기 등판 8.2IP 1자책 ERA 1.04…" }
    ]
  },
  "kbo-lg": {
    lineup: [
      [17, "박해민", "중견수", 70, 46, 85, 64, 78, 62, 73, 1, 74, "컨센서스 +1 · 42도루(2위)·138선발 무실책·수비 +11.3, 중견수 수비상 2년 연속(총점 53.29 1위) \"리그 최고 중견수\""],
      [4, "신민재", "2루수", 58, 36, 72, 64, 64, 58, 58, 0, 58, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [23, "오스틴", "1루수", 82, 93, 58, 52, 46, 80, 88, 1, 89, "컨센서스 +1 · OPS 1위(1.062)·41홈런·127타점 \"타이틀 없는 MVP 후보\""],
      [56, "문정빈", "지명타자", 62, 80, 50, 40, 42, 62, 64, 0, 64, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [51, "홍창기", "좌익수", 52, 38, 58, 58, 58, 86, 62, -1, 61, "컨센서스 -1 · 2026은 본인도 \"실패한 시즌\"(.239·0홈런·출루율 .375)"],
      [2, "문보경", "3루수", 62, 58, 40, 66, 54, 76, 61, -1, 60, "컨센서스 -1 · 2년 연속 20홈런-100타점 뒤 .258 10홈런 60타점·6~7월 1할대·4번 자리 상실·PS 3G .200·3루 수비 불안…"],
      [10, "오지환", "유격수", 58, 62, 54, 80, 72, 56, 62, 0, 62, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [55, "송찬의", "우익수", 64, 74, 52, 62, 56, 64, 69, 0, 69, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [27, "박동원", "포수", 54, 64, 40, 76, 64, 66, 61, 0, 61, "컨센서스 상쇄 · 타격 부진(.225 14홈런·wRC 96, \"LG 입단 후 가장 부진\")"]
    ],
    bench: [
      [52, "이재원", "우익수", 52, 70, 40, 64, 50, 54, 58, 0, 58, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [63, "이주헌", "포수", 46, 40, 46, 62, 58, 36, 56, 0, 56, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 1, name: "임찬규", era: "4.46", velo: -6, role: "SP1", throws: "우", arsenal: ["four", "change", "curve", "slider"], pk: {four: 138.9, change: 122.9, curve: 110.6, slider: 130.3}, sig: "직구", tat: {vel: 46, ctl: 70, brk: 48, sta: 92}, recOvr: 66, repDelta: 1, finalOvr: 67, ovrNote: "컨센서스 +1 · 공동 다승왕(15승, 25년 만 LG 토종·통산 100승), 169.2이닝 로테이션 사수" },
      { num: 30, name: "톨허스트", era: "4.24", velo: -5, role: "SP2", throws: "우", arsenal: ["four", "slider", "curve", "fork"], pk: {four: 147.5, slider: 136.6, curve: 124.4, fork: 131.5}, sig: "직구", tat: {vel: 62, ctl: 72, brk: 60, sta: 90}, recOvr: 67, repDelta: 0, finalOvr: 67, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 68, name: "케네디", era: "3.80", velo: -5, role: "SU", throws: "좌", arsenal: ["four", "change"], pk: {four: 142.3, change: 131.7}, sig: "직구", tat: {vel: 52, ctl: 72, brk: 68, sta: 46}, recOvr: 60, repDelta: 0, finalOvr: 60, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 29, name: "손주영", era: "3.22", velo: -5, role: "CL", throws: "좌", arsenal: ["four", "slider", "curve", "fork"], pk: {four: 146.7, slider: 138.9, curve: 121.9, fork: 132.8}, sig: "직구", tat: {vel: 64, ctl: 52, brk: 64, sta: 62}, recOvr: 61, repDelta: -1, finalOvr: 60, ovrNote: "컨센서스 -1 · 세이브 2위(31SV)지만 WHIP 1.55·BB/9 5.75, 전반기 ERA 1.40→9월 이후 6.08, 목 담으로 WC 엔트리 탈락" },
      { num: 42, name: "김진성", era: "4.94", velo: -6, role: "SU", throws: "우", arsenal: ["fork", "four", "slider"], pk: {fork: 125.7, four: 140.3, slider: 129.7}, sig: "포크", tat: {vel: 52, ctl: 58, brk: 50, sta: 58}, recOvr: 56, repDelta: 0, finalOvr: 56, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" }
    ]
  },
  "kbo-doosan": {
    lineup: [
      [31, "정수빈", "중견수", 64, 48, 78, 62, 72, 62, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [51, "조수행", "우익수", 74, 36, 84, 64, 76, 66, 68, 0, 68, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [52, "박준순", "2루수", 74, 70, 52, 62, 58, 56, 67, 0, 67, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [25, "양의지", "포수", 60, 76, 40, 78, 68, 70, 66, -1, 65, "컨센서스 -1 · 39세 .249·본인 \"커리어 가장 안 좋은 성적\", 노쇠화"],
      [53, "양석환", "지명타자", 54, 52, 56, 55, 55, 54, null, 0, null, "전체 선수단 보충 — 2026 소속 140명 외 1군 야수(비핵심)", true],
      [2, "김민석", "좌익수", 76, 46, 62, 56, 54, 70, 70, 0, 70, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [62, "안재석", "3루수", 66, 58, 58, 68, 64, 50, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [7, "박찬호", "유격수", 68, 46, 80, 78, 78, 58, 72, 0, 72, "컨센서스 상쇄 · 유격수 수비이닝 1위·수비상 2위(24.16점)·33도루"],
      [23, "강승호", "1루수", 64, 56, 56, 58, 50, 56, 61, 0, 61, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 47, name: "곽빈", era: "2.24", velo: -5, role: "SP1", throws: "우", arsenal: ["four", "slider", "change"], pk: {four: 151.4, slider: 141.8, change: 133.6}, sig: "직구", tat: {vel: 88, ctl: 78, brk: 90, sta: 90}, recOvr: 83, repDelta: 2, finalOvr: 85, ovrNote: "컨센서스 +2 · ERA·탈삼진·WHIP 3관왕, 리그 독보적 에이스(197K·내국인 신기록), MVP 2위" },
      { num: 68, name: "최민석", era: "3.20", velo: -5, role: "SP2", throws: "우", arsenal: ["two", "slider", "fork"], pk: {two: 142.3, slider: 134.6, fork: 136.0}, sig: "투심", tat: {vel: 52, ctl: 64, brk: 62, sta: 86}, recOvr: 70, repDelta: 1, finalOvr: 71, ovrNote: "컨센서스 +1 · 20세 14승5패 ERA 3.20·129K \"혜성 같은 신예 에이스\", 커터로 좌타 약점 보완·AG 금메달" },
      { num: 12, name: "타카다", era: "3.21", velo: -5, role: "SU", throws: "좌", arsenal: ["four", "slider", "two", "change"], pk: {four: 142.7, slider: 128.1, two: 139.5, change: 127.5}, sig: "직구", tat: {vel: 58, ctl: 62, brk: 58, sta: 64}, recOvr: 65, repDelta: 0, finalOvr: 65, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 50, name: "이영하", era: "3.18", velo: -4, role: "CL", throws: "우", arsenal: ["four", "slider", "curve", "fork"], pk: {four: 149.3, slider: 134.7, curve: 120.2, fork: 134.9}, sig: "직구", tat: {vel: 78, ctl: 56, brk: 82, sta: 66}, recOvr: 79, repDelta: 0, finalOvr: 79, ovrNote: "컨센서스 상쇄 · 마무리 전환 \"신의 한 수\" 26세이브 ERA 3.18·90K" },
      { num: 63, name: "김택연", era: "2.54", velo: -4, role: "SU", throws: "우", arsenal: ["four", "slider", "fork"], pk: {four: 148.7, slider: 135.2, fork: 135.7}, sig: "직구", tat: {vel: 84, ctl: 58, brk: 80, sta: 62}, recOvr: 62, repDelta: 2, finalOvr: 64, ovrNote: "컨센서스 +2 · ERA 2.54·73K(K% 30.5% 리그 2위)·헛스윙률 33.3% 1위·포심 151.7km, WAR 불펜 4위 \"닥터K\"" }
    ]
  },
  "kbo-kt": {
    lineup: [
      [3, "최원준", "중견수", 87, 58, 82, 68, 62, 75, 85, 1, 86, "컨센서스 +1 · 208안타(국내 단일시즌 신기록)·125득점 1위·WAR 외야 1위, \"올해 최고의 리드오프\""],
      [13, "허경민", "3루수", 82, 46, 48, 68, 58, 68, 65, 0, 65, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [34, "힐리어드", "좌익수", 62, 94, 68, 64, 60, 66, 81, 2, 83, "컨센서스 +2 · \"올 시즌 가장 극적인 반전\", 44홈런(2위)·139타점(1위)·외야 GG·MVP급"],
      [22, "장성우", "지명타자", 46, 68, 36, 66, 48, 80, 58, 0, 58, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [23, "안현민", "우익수", 64, 74, 56, 58, 42, 88, 70, -1, 69, "컨센서스 -1 · 정규시즌 wRC 156.9·출루형 중심타자"],
      [10, "김현수", "1루수", 74, 58, 38, 50, 60, 66, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [52, "권동진", "유격수", 60, 52, 72, 74, 72, 58, 65, 0, 65, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [7, "김상수", "2루수", 68, 36, 40, 70, 86, 70, 68, 0, 68, "컨센서스 상쇄 · 36세 131G .282·출루율 .378(이적 후 최고), 2루 961이닝·수비 +14.1·KT 내야 최다 이닝 \"수비·출루형 베테랑\""],
      [45, "한승택", "포수", 50, 40, 40, 74, 78, 50, 59, 0, 59, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 1, name: "고영표", era: "3.28", velo: -11, role: "SP1", throws: "우", arsenal: ["change", "two", "curve", "four"], pk: {change: 118.1, two: 133.0, curve: 116.4, four: 133.0}, sig: "체인지업", tat: {vel: 38, ctl: 88, brk: 80, sta: 90}, recOvr: 81, repDelta: 2, finalOvr: 83, ovrNote: "컨센서스 +2 · 공동 다승왕(15승)·183K 3위·22볼넷, ABS 시대 잠수함 유일 생존·KT 에이스(투수 WAR 2위)" },
      { num: 30, name: "소형준", era: "3.15", velo: -5, role: "SP2", throws: "우", arsenal: ["two", "slider", "change", "curve"], pk: {two: 144.1, slider: 139.2, change: 130.3, curve: 123.6}, sig: "투심", tat: {vel: 56, ctl: 76, brk: 62, sta: 82}, recOvr: 70, repDelta: 0, finalOvr: 70, ovrNote: "컨센서스 상쇄 · 정규시즌 승률왕(.769)·ERA 3.15 준수" },
      { num: 36, name: "데이비스 대니얼", era: "2.13", velo: -5, role: "SP3", throws: "우", arsenal: ["two", "change", "slider"], pk: {two: 144.2, change: 135.7, slider: 133.3}, sig: "투심", tat: {vel: 58, ctl: 72, brk: 86, sta: 66}, recOvr: 63, repDelta: 1, finalOvr: 64, ovrNote: "컨센서스 +1 · 7월 합류 후 10G 55IP 5승2패 ERA 2.13·K/9 11.29·K% 30.3 \"후반기 에이스\"·KS 1차전 선발승" },
      { num: 60, name: "박영현", era: "2.48", velo: -4, role: "CL", throws: "우", arsenal: ["four", "slider", "change"], pk: {four: 146.8, slider: 133.6, change: 129.5}, sig: "직구", tat: {vel: 70, ctl: 68, brk: 70, sta: 68}, recOvr: 70, repDelta: 1, finalOvr: 71, ovrNote: "컨센서스 +1 · 2년 연속 30세이브·30SV 무패 역대 3번째, KS WPA 최고(+54.6%p)" },
      { num: 41, name: "손동현", era: "3.57", velo: -4, role: "SU", throws: "우", arsenal: ["four", "fork", "curve", "slider"], pk: {four: 142.1, fork: 123.6, curve: 116.7, slider: 130.4}, sig: "직구", tat: {vel: 58, ctl: 66, brk: 58, sta: 68}, recOvr: 60, repDelta: 0, finalOvr: 60, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" }
    ]
  },
  "kbo-ssg": {
    lineup: [
      [2, "박성한", "유격수", 80, 50, 64, 78, 78, 84, 84, 2, 86, "컨센서스 +2 · .330/.429·175안타·269출루(유격수 역대 최다)·수비상·GG 287/337표, WAR 6.72~6.90 — \"논쟁 무의미\"한…"],
      [3, "정준재", "2루수", 66, 40, 74, 64, 68, 64, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [31, "김성욱", "좌익수", 54, 52, 56, 55, 55, 54, null, 0, null, "전체 선수단 보충 — 2026 소속 140명 외 1군 야수(비핵심)", true],
      [14, "최정", "3루수", 64, 93, 50, 72, 66, 74, 71, 1, 72, "컨센서스 +1 · 71G .306 20홈런 OPS 1.013, 11시즌 연속 20홈런 KBO 최초"],
      [32, "김재환", "지명타자", 46, 80, 44, 44, 40, 72, 58, 0, 58, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [35, "한유섬", "우익수", 50, 52, 36, 68, 58, 62, 56, 0, 56, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [54, "최지훈", "중견수", 58, 56, 82, 66, 66, 52, 64, 0, 64, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [47, "전의산", "1루수", 54, 70, 44, 50, 56, 56, 60, 0, 60, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [20, "조형우", "포수", 60, 54, 46, 78, 76, 52, 64, 0, 64, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 33, name: "아빌라", era: "1.44", velo: -4, role: "SP1", throws: "우", arsenal: ["two", "slider", "four", "change"], pk: {two: 151.2, slider: 144.8, four: 152.4, change: 137.1}, sig: "투심", tat: {vel: 80, ctl: 78, brk: 78, sta: 72}, recOvr: 70, repDelta: 1, finalOvr: 71, ovrNote: "컨센서스 +1 · 14G 93.2IP 9승2패 ERA 1.44·QS 13·WHIP 1.00 \"후반기 최고의 투수\", 이강철…" },
      { num: 40, name: "김민준", era: "3.56", velo: -5, role: "SP2", throws: "우", arsenal: ["four", "fork", "slider", "curve"], pk: {four: 142.4, fork: 129.0, slider: 129.1, curve: 118.5}, sig: "직구", tat: {vel: 58, ctl: 68, brk: 58, sta: 70}, recOvr: 60, repDelta: 0, finalOvr: 60, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 39, name: "김건우", era: "6.38", velo: -4, role: "SP3", throws: "좌", arsenal: ["four", "slider", "change", "curve"], pk: {four: 143.0, slider: 133.8, change: 128.8, curve: 116.5}, sig: "직구", tat: {vel: 58, ctl: 42, brk: 56, sta: 82}, recOvr: 52, repDelta: -1, finalOvr: 51, ovrNote: "컨센서스 -1 · 132.2IP ERA 6.38·WHIP 1.73·75볼넷·23피홈런, WAR -0.68 \"2025보다 퇴보\"" },
      { num: 19, name: "조병현", era: "2.33", velo: -4, role: "CL", throws: "우", arsenal: ["four", "fork", "curve"], pk: {four: 143.9, fork: 129.0, curve: 121.9}, sig: "직구", tat: {vel: 62, ctl: 66, brk: 82, sta: 64}, recOvr: 72, repDelta: 1, finalOvr: 73, ovrNote: "컨센서스 +1 · 24세이브 ERA 2.33·WHIP 1.11·피안타율 .169, 2년 연속 20SV·후반기 ERA 1.64" },
      { num: 1, name: "김민", era: "3.36", velo: -4, role: "SU", throws: "우", arsenal: ["two", "slider", "change"], pk: {two: 144.1, slider: 129.6, change: 134.1}, sig: "투심", tat: {vel: 62, ctl: 66, brk: 72, sta: 68}, recOvr: 75, repDelta: 0, finalOvr: 75, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" }
    ]
  },
  "kbo-lotte": {
    lineup: [
      [0, "황성빈", "중견수", 68, 32, 97, 56, 34, 48, 55, 0, 55, "컨센서스 상쇄 · 55도루 1위(31년 만 롯데 도루왕)·주루 기여 1위"],
      [2, "고승민", "2루수", 70, 66, 54, 60, 54, 58, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [29, "레이예스", "좌익수", 91, 66, 48, 52, 38, 58, 70, 1, 71, "컨센서스 +1 · .363·211안타(KBO 단일시즌 신기록)·18홈런 109타점·3년 연속 GG \"안타 기계\""],
      [25, "한동희", "3루수", 74, 81, 36, 68, 54, 62, 65, 1, 66, "컨센서스 +1 · 109G .306·25홈런 81타점 OPS .915, 생애 첫 20홈런 \"포스트 이대호\" 부활"],
      [51, "나승엽", "1루수", 68, 56, 48, 50, 42, 66, 59, 0, 59, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [91, "윤동희", "우익수", 54, 56, 44, 72, 62, 60, 57, 0, 57, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [13, "전민재", "유격수", 64, 50, 56, 78, 86, 50, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [28, "손성빈", "포수", 62, 54, 44, 78, 78, 54, 64, 0, 64, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [8, "전준우", "지명타자", 46, 46, 36, 40, 40, 46, 50, 0, 50, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 31, name: "로드리게스", era: "4.28", velo: -4, role: "SP1", throws: "우", arsenal: ["four", "slider", "curve"], pk: {four: 149.9, slider: 136.2, curve: 129.3}, sig: "직구", tat: {vel: 76, ctl: 62, brk: 84, sta: 86}, recOvr: 68, repDelta: 0, finalOvr: 68, ovrNote: "컨센서스 상쇄 · 159.2IP 10승 186K(2위) 탈삼진형 구위" },
      { num: 21, name: "박세웅", era: "4.64", velo: -3, role: "SP2", throws: "우", arsenal: ["four", "slider", "fork"], pk: {four: 145.0, slider: 131.2, fork: 132.4}, sig: "직구", tat: {vel: 60, ctl: 60, brk: 58, sta: 84}, recOvr: 69, repDelta: 0, finalOvr: 69, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 15, name: "김진욱", era: "4.12", velo: -3, role: "SP3", throws: "좌", arsenal: ["four", "slider", "curve", "change"], pk: {four: 145.0, slider: 133.4, curve: 124.7, change: 131.4}, sig: "직구", tat: {vel: 60, ctl: 64, brk: 60, sta: 84}, recOvr: 64, repDelta: 0, finalOvr: 64, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 56, name: "최준용", era: "3.71", velo: -4, role: "CL", throws: "우", arsenal: ["four", "change", "slider", "curve"], pk: {four: 148.4, change: 135.1, slider: 136.8, curve: 120.1}, sig: "직구", tat: {vel: 76, ctl: 62, brk: 66, sta: 62}, recOvr: 71, repDelta: 0, finalOvr: 71, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 34, name: "김원중", era: "4.91", velo: -4, role: "SU", throws: "우", arsenal: ["four", "fork", "slider", "curve"], pk: {four: 143.3, fork: 131.5, slider: 135.7, curve: 115.0}, sig: "직구", tat: {vel: 58, ctl: 64, brk: 52, sta: 64}, recOvr: 64, repDelta: 0, finalOvr: 64, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" }
    ]
  },
  "kbo-hanwha": {
    lineup: [
      [7, "심우준", "유격수", 64, 46, 76, 74, 64, 56, 62, 0, 62, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [51, "문현빈", "좌익수", 74, 64, 60, 52, 42, 68, 64, 1, 65, "컨센서스 +1 · .297/.375/.457 15홈런 OPS .832·wRC 122~127·삼진율 12.7%·볼넷 60로 선구안 성장, 공격 WAR 3.4"],
      [8, "노시환", "3루수", 58, 82, 52, 76, 72, 60, 73, 0, 73, "컨센서스 상쇄 · 29홈런 96타점 OPS .865·3루 수비 +7.4 \"오스틴 다음\" 4시즌 116홈런"],
      [50, "강백호", "지명타자", 62, 87, 50, 40, 40, 64, 66, 1, 67, "컨센서스 +1 · 이적 첫해 커리어하이 34홈런(4위)·118타점(4위) OPS .883·DH GG(193표), wRC 123"],
      [59, "허인서", "포수", 58, 77, 46, 86, 82, 56, 71, 2, 73, "컨센서스 +2 · .283 20홈런 79타점, 신인왕 92/136표·포수 수비상·도루저지율 32.9% 1위·수비 +13.5·GG 89.9%·올스타 MVP…"],
      [25, "김태연", "1루수", 64, 62, 52, 55, 64, 64, 65, 0, 65, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [41, "최인호", "중견수", 78, 56, 40, 54, 48, 64, 60, 0, 60, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [65, "유민", "우익수", 58, 60, 48, 62, 54, 60, 58, 0, 58, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [5, "이도윤", "2루수", 58, 42, 64, 64, 64, 44, 56, 0, 56, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 99, name: "류현진", era: "3.88", velo: -6, role: "SP1", throws: "좌", arsenal: ["four", "change", "slider", "curve"], pk: {four: 141.8, change: 126.9, slider: 134.1, curve: 110.4}, sig: "직구", tat: {vel: 42, ctl: 86, brk: 68, sta: 82}, recOvr: 74, repDelta: 1, finalOvr: 75, ovrNote: "컨센서스 +1 · 39세 134.2IP ERA 3.88, 볼넷 20개·볼넷율 3.6%(3위)·K/BB 5.75 커리어 최고·QS 11·한미 200승, 로테" },
      { num: 19, name: "왕옌청", era: "3.97", velo: -3, role: "SP2", throws: "좌", arsenal: ["four", "two", "slider"], pk: {four: 144.2, two: 143.7, slider: 123.8}, sig: "직구", tat: {vel: 58, ctl: 54, brk: 52, sta: 82}, recOvr: 60, repDelta: 0, finalOvr: 60, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 29, name: "황준서", era: "5.51", velo: -4, role: "SP3", throws: "좌", arsenal: ["four", "fork", "curve", "slider"], pk: {four: 140.6, fork: 123.1, curve: 108.1, slider: 124.4}, sig: "직구", tat: {vel: 50, ctl: 46, brk: 56, sta: 60}, recOvr: 51, repDelta: 0, finalOvr: 51, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 27, name: "이민우", era: "4.74", velo: -6, role: "CL", throws: "우", arsenal: ["two", "slider", "curve", "four"], pk: {two: 141.9, slider: 136.4, curve: 120.2, four: 141.9}, sig: "투심", tat: {vel: 42, ctl: 60, brk: 40, sta: 58}, recOvr: 59, repDelta: 0, finalOvr: 59, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 58, name: "박상원", era: "4.80", velo: -4, role: "SU", throws: "우", arsenal: ["four", "fork", "slider", "two"], pk: {four: 146.0, fork: 134.4, slider: 135.9, two: 144.9}, sig: "직구", tat: {vel: 70, ctl: 64, brk: 60, sta: 58}, recOvr: 68, repDelta: 0, finalOvr: 68, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" }
    ]
  },
  "kbo-nc": {
    lineup: [
      [2, "박민우", "2루수", 79, 54, 86, 64, 68, 73, 77, 1, 78, "컨센서스 +1 · .320·.405·50도루·2루수 GG(302/337표)·2루 WAR 1위(5.37), 6년 만 GG·11년 만 130경기+…"],
      [7, "김주원", "유격수", 66, 64, 76, 82, 87, 62, 80, 1, 81, "컨센서스 +1 · .280 18홈런(개인 최다) 30도루, 수비 +21.6(리그 최고 유격수 수비), 유일 15홈런+30도루, 10년 310억 KBO 최대"],
      [37, "박건우", "지명타자", 76, 70, 50, 58, 40, 68, 61, 1, 62, "컨센서스 +1 · 36세 129G .301 20홈런 78타점 OPS .863·wRC 123~128, 2025(9홈런)에서 반등"],
      [44, "김휘집", "3루수", 68, 74, 52, 68, 60, 66, 67, 1, 68, "컨센서스 +1 · 90G .279/.371/.485 14홈런 64타점 OPS .856·wRC 126, 3년 연속 두 자릿수 홈런·커리어 하이"],
      [25, "김형준", "포수", 54, 74, 40, 82, 80, 56, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [23, "천재환", "중견수", 74, 60, 68, 66, 62, 58, 67, 0, 67, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [55, "이우성", "좌익수", 72, 52, 48, 60, 60, 52, 62, 0, 62, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [14, "최정원", "우익수", 62, 36, 80, 62, 66, 54, 62, 0, 62, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [5, "서호철", "1루수", 46, 46, 46, 60, 56, 52, 56, 0, 56, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 59, name: "구창모", era: "4.03", velo: -4, role: "SP1", throws: "좌", arsenal: ["four", "slider", "fork", "curve"], pk: {four: 141.2, slider: 129.9, fork: 130.3, curve: 115.6}, sig: "직구", tat: {vel: 46, ctl: 68, brk: 58, sta: 88}, recOvr: 64, repDelta: 1, finalOvr: 65, ovrNote: "컨센서스 +1 · 163IP 12승 ERA 4.03 QS 15, 데뷔 12년차 첫 규정이닝·개인 최다승 \"유리몸 꼬리표 제거\", WAR 3.03 팀 4위" },
      { num: 11, name: "토다", era: "5.03", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "slider", "fork"], pk: {four: 144.9, slider: 132.8, fork: 131.0}, sig: "직구", tat: {vel: 52, ctl: 54, brk: 48, sta: 82}, recOvr: 58, repDelta: 0, finalOvr: 58, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 18, name: "신민혁", era: "4.79", velo: -14, role: "SP3", throws: "우", arsenal: ["slider", "change", "four", "fork"], pk: {slider: 129.6, change: 118.7, four: 135.4, fork: 122.1}, sig: "커터", tat: {vel: 34, ctl: 60, brk: 40, sta: 44}, recOvr: 51, repDelta: 0, finalOvr: 51, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 57, name: "전사민", era: "5.43", velo: -3, role: "CL", throws: "우", arsenal: ["two", "slider", "fork"], pk: {two: 146.4, slider: 127.1, fork: 133.6}, sig: "투심", tat: {vel: 62, ctl: 46, brk: 48, sta: 64}, recOvr: 50, repDelta: 0, finalOvr: 50, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 61, name: "배재환", era: "4.93", velo: -4, role: "SU", throws: "우", arsenal: ["four", "slider", "fork"], pk: {four: 144.8, slider: 133.0, fork: 139.8}, sig: "직구", tat: {vel: 60, ctl: 62, brk: 58, sta: 60}, recOvr: 65, repDelta: 0, finalOvr: 65, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" }
    ]
  },
  "kbo-kiwoom": {
    lineup: [
      [14, "서건창", "2루수", 78, 46, 66, 60, 68, 72, 71, 0, 71, "컨센서스 상쇄 · 37세 99G .308/.395 OPS .786·WAR 2.66, 2025(.136)에서 부활·2년 12억 재계약"],
      [2, "이주형", "중견수", 54, 52, 56, 55, 55, 54, null, 0, null, "전체 선수단 보충 — 2026 소속 140명 외 1군 야수(비핵심)", true],
      [34, "데이비슨", "1루수", 66, 86, 46, 52, 44, 58, 68, 1, 69, "컨센서스 +1 · 124G .297 28홈런 89타점 OPS .907·wRC 141(9위)·WAR 3.48, 이적 후 후반기 57G 20홈런 .311 —…"],
      [22, "히우라", "좌익수", 64, 72, 52, 62, 58, 60, 65, 0, 65, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [43, "박찬혁", "우익수", 54, 64, 40, 60, 44, 60, 56, 0, 56, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [10, "김웅빈", "3루수", 58, 58, 50, 66, 52, 64, 60, 0, 60, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [12, "김건희", "포수", 60, 50, 40, 78, 78, 52, 66, 0, 66, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      [9, "안치홍", "지명타자", 62, 50, 36, 44, 44, 64, 58, 0, 58, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"],
      ["00", "권혁빈", "유격수", 46, 36, 44, 72, 64, 44, 53, 0, 53, "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음"]
    ],
    pitchers: [
      { num: 54, name: "알칸타라", era: "3.87", velo: -2, role: "SP1", throws: "우", arsenal: ["four", "fork", "slider"], pk: {four: 149.1, fork: 133.5, slider: 135.9}, sig: "직구", tat: {vel: 74, ctl: 84, brk: 66, sta: 88}, recOvr: 69, repDelta: 0, finalOvr: 69, ovrNote: "컨센서스 상쇄 · 155.2IP 9승 ERA 3.87 WHIP 1.11 19볼넷 \"꾸준히 1선발·이닝 소화 능력은 여전히 매력적\"" },
      { num: 41, name: "안우진", era: "3.54", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "slider", "curve", "change"], pk: {four: 151.2, slider: 140.6, curve: 126.5, change: 134.3}, sig: "직구", tat: {vel: 90, ctl: 64, brk: 84, sta: 72}, recOvr: 68, repDelta: 2, finalOvr: 70, ovrNote: "컨센서스 +2 · 955일 만 복귀에도 112IP 132K ERA 3.54·최고 160km, \"한국 정상에 올라본 투수\"·곽빈 \"한 수 위의 투수\"…" },
      { num: 50, name: "하영민", era: "4.37", velo: -5, role: "SP3", throws: "우", arsenal: ["four", "fork", "slider"], pk: {four: 143.6, fork: 131.4, slider: 128.8}, sig: "직구", tat: {vel: 48, ctl: 62, brk: 60, sta: 78}, recOvr: 64, repDelta: 0, finalOvr: 64, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 46, name: "원종현", era: "6.19", velo: -3, role: "CL", throws: "우", arsenal: ["four", "slider", "fork", "two"], pk: {four: 145.0, slider: 134.7, fork: 135.1, two: 149.9}, sig: "직구", tat: {vel: 64, ctl: 62, brk: 44, sta: 58}, recOvr: 63, repDelta: 0, finalOvr: 63, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" },
      { num: 94, name: "박정훈", era: "5.71", velo: -4, role: "SU", throws: "좌", arsenal: ["two", "slider", "curve", "change"], pk: {two: 143.4, slider: 129.9, curve: 118.4, change: 131.6}, sig: "투심", tat: {vel: 56, ctl: 46, brk: 46, sta: 64}, recOvr: 56, repDelta: 0, finalOvr: 56, ovrNote: "2026 정규시즌 성적(WAR) 기반 · 컨센서스 보정 없음" }
    ]
  }
};
// 27차: 후처리 — lineupObj(경기 선발 9명) · benchObj(핵심 백업) · fill 표시 · ovr = finalOvr
Object.keys(KBO_ROSTERS).forEach(function (id) {
  const r = KBO_ROSTERS[id];
  const mk = function (a) { return { num: a[0], name: a[1], pos: a[2], avg: ".280", tat: { con: a[3], pow: a[4], spd: a[5], arm: a[6], fld: a[7], eye: a[8] }, recOvr: a[9], repDelta: a[10], finalOvr: a[11], ovr: a[11], ovrNote: a[12] || "", fill: !!a[13] }; };
  r.lineupObj = r.lineup.map(mk);
  r.benchObj = (r.bench || []).map(mk);
  r.pitchers.forEach(function (p) { if (!p.tat) p.tat = { vel: 70, ctl: 70, brk: 70, sta: 70 }; p.ovr = (p.finalOvr != null) ? p.finalOvr : null; });
});
