/**
 * data/kbo-stadiums.js — 19차: KBO 10개 구단 홈구장 프리셋 (실제 규격·색상·랜드마크·Wikimedia Commons 사진 기반)
 *   · KBO_STADIUMS: 10개 프리셋 배열 (광주-기아 챔피언스 필드 + 잠실 LG/두산 스킨 분리 9곳)
 *   · 각 프리셋: 실제 규격(dim) · 구장 색상(colors) · 좌석 팔레트(seats) · 전광판 배치(boards) · 외야/지붕/배경(render)
 *   · KBO_CLUB_STADIUM: KBO 구단 id → 홈구장 프리셋 id (커리어 모드 홈 경기 구장 자동 연결)
 *   · 기본값(바로 한 판·타이틀) = gwangju-kia (기존 챔피언스 필드 구현 100% 보존)
 * · 의존성: 없음 (순수 데이터). 로드 순서: data/ (kbo-full-roster.js 뒤, app-shell.js 앞).
 */
"use strict";

const KBO_STADIUM_DEFAULT = "gwangju-kia";

const KBO_STADIUMS = [
  {
    id: "gwangju-kia", clubId: "kbo-kia", team: "KIA 타이거즈", name: "광주-기아 챔피언스 필드", shortName: "챔필",
    city: "광주", cityEn: "GWANGJU", skinKey: null, skinOf: null, capacity: 20500, opened: "2014-03-08", homeDugout: "3루(홈) / 1루(원정)",
    dim: { lf: 99, lcf: 117, cf: 121, rcf: 117, rf: 99, fenceH: 3.4 },
    fenceH: 3.2, wordmark: "TIGERS", wallWord: "KIA TIGERS",
    colors: { fence: "#101f33", fencePad: "#1b3554", seat: "#a8242f", grass: "#1a5a2c", dirt: "#8d5f39", roof: "#8a95a2", bannerAccent: "#ea0029", scoreboardBg: "#04101c" },
    shape: "standard", turf: "natural",
    landmarks: ["MLB 남색 패딩 펜스(2020년 교체)·노란 파울 폴", "파울 폴~파울 폴 연속 2단 그랜드스탠드(하부 16°·상부 32°)와 얇은 캔틸레버 지붕", "중앙 외야 35m×15m 대형 LED 전광판", "외야 잔디광장(잔디석)과 그 뒤 어두운 수림 실루엣 — 국내 최초 개방형 야구장"],
    scoreboard: "중앙 외야 35m×15m (2014)",
    seatDetail: { main: "#a8242f", note: "전 좌석 KIA 레드 접이식 의자, 계단·일부 구역 차콜/네이비" },
    seats: null,   // KIA 원본 페인터 그대로 사용
    boards: null,  // KIA 원본 buildStadium 경로 그대로 사용
    render: null   // KIA 원본 buildStadium 경로 그대로 사용
  },
  {
    id: "jamsil-lg", clubId: "kbo-lg", team: "LG 트윈스", name: "잠실 야구장 (서울종합운동장 야구장)", shortName: "잠실",
    city: "서울", cityEn: "SEOUL", skinKey: "lg", skinOf: "jamsil", capacity: 23750, opened: "1982-07-15", homeDugout: "1루(공동 홈) / 3루(원정)",
    dim: { lf: 100, lcf: 120, cf: 125, rcf: 120, rf: 100, fenceH: 2.6 },
    fenceH: 2.6, wordmark: "TWINS", wallWord: "LG TWINS",
    colors: { fence: "#1b3157", fencePad: "#284b7c", seat: "#1b5ea8", grass: "#2b6e35", dirt: "#a66b3e", roof: "#1a1f26", bannerAccent: "#c40037", scoreboardBg: "#07162e" },
    shape: "standard", turf: "natural",
    skin: { key: "lg", primary: "#c40037", secondary: "#000000", accent: "#c40037", teamLabel: "LG TWINS", bannerText: "LG TWINS · 1982 SEOUL", note: "LG 트윈스 상징색 크림슨(#c40037)과 검정(#000000)." },
    landmarks: ["국내 최대 외야(좌우 100m·좌우중간 120m·중앙 125m)로 홈런이 가장 어려운 투수 친화 구장", "1·2·3층 좌석이 끊김 없이 이어진 연속 스탠드", "외야 그린석 + 내야 블루/레드/네이비/오렌지 응원석 멀티 컬러", "중앙 31.2m×9.9m LED 전광판과 좌우 조명탑", "44년 역사의 개장(1982) 구장 — 2026 시즌 후 폐장"],
    scoreboard: "중앙 외야 31.2m×9.9m LED",
    seatDetail: { blue: "#1b5ea8", red: "#c63a4a", navy: "#1d3a6b", orange: "#e8762c", outfieldGreen: "#2e5c45", note: "2013~14년 블루/레드/네이비 교체, 2018년 1·3루 일부 응원석 오렌지, 2019년 외야석 짙은 녹색." },
    seats: { infield: [["#1b5ea8", 52], ["#1d3a6b", 16], ["#c63a4a", 18], ["#e8762c", 14]], outfield: [["#2e5c45", 70], ["#27503c", 18], ["#356a51", 12]] },
    boards: [
      { live: true, angle: 0, dist: 101.2, w: 30, ratio: 3.1515, yc: 14.6 },
      { live: false, angle: -24.5, dist: 101.0, w: 10, h: 11.4, yc: 15.0, text: "LG TWINS", sub: "SEOUL", bg: "#c40037", fg: "#ffffff" },
      { live: false, angle: 24.5, dist: 101.0, w: 10, h: 11.4, yc: 15.0, text: "LG TWINS", sub: "TWINS WIN", bg: "#141414", fg: "#ffffff" }
    ],
    render: { be: true, outfield: "stands", roof: true, roofColor: null, bg: "city", towers: 4, towerColor: "#1c3145", poleColor: "#ffd21f", seatTint: { conc: "#262d36" } }
  },
  {
    id: "jamsil-doosan", clubId: "kbo-doosan", team: "두산 베어스", name: "잠실 야구장 (서울종합운동장 야구장)", shortName: "잠실",
    city: "서울", cityEn: "SEOUL", skinKey: "doosan", skinOf: "jamsil", capacity: 23750, opened: "1982-07-15", homeDugout: "1루(공동 홈) / 3루(원정)",
    dim: { lf: 100, lcf: 120, cf: 125, rcf: 120, rf: 100, fenceH: 2.6 },
    fenceH: 2.6, wordmark: "BEARS", wallWord: "DOOSAN BEARS",
    colors: { fence: "#1b3157", fencePad: "#284b7c", seat: "#1b5ea8", grass: "#2b6e35", dirt: "#a66b3e", roof: "#1a1f26", bannerAccent: "#ed1c24", scoreboardBg: "#0b1830" },
    shape: "standard", turf: "natural",
    skin: { key: "doosan", primary: "#131230", secondary: "#ed1c24", accent: "#ed1c24", teamLabel: "DOOSAN BEARS", bannerText: "DOOSAN BEARS · 1982 SEOUL", note: "두산 베어스 상징색 남색(#131230)과 레드(#ed1c24)." },
    landmarks: ["국내 최대 외야(좌우 100m·좌우중간 120m·중앙 125m)로 홈런이 가장 어려운 투수 친화 구장", "1·2·3층 좌석이 끊김 없이 이어진 연속 스탠드", "외야 그린석 + 내야 블루/레드/네이비/오렌지 응원석 멀티 컬러", "중앙 31.2m×9.9m LED 전광판과 좌우 조명탑", "44년 역사의 개장(1982) 구장 — 2026 시즌 후 폐장"],
    scoreboard: "중앙 외야 31.2m×9.9m LED",
    seatDetail: { blue: "#1b5ea8", red: "#c63a4a", navy: "#1d3a6b", orange: "#e8762c", outfieldGreen: "#2e5c45", note: "jamsil-lg와 동일(물리 좌석)." },
    seats: { infield: [["#1b5ea8", 52], ["#1d3a6b", 16], ["#c63a4a", 18], ["#e8762c", 14]], outfield: [["#2e5c45", 70], ["#27503c", 18], ["#356a51", 12]] },
    boards: [
      { live: true, angle: 0, dist: 101.2, w: 30, ratio: 3.1515, yc: 14.6 },
      { live: false, angle: -24.5, dist: 101.0, w: 10, h: 11.4, yc: 15.0, text: "DOOSAN BEARS", sub: "SINCE 1982", bg: "#131230", fg: "#ffffff" },
      { live: false, angle: 24.5, dist: 101.0, w: 10, h: 11.4, yc: 15.0, text: "BEARS", sub: "SEOUL", bg: "#131230", fg: "#ed1c24" }
    ],
    render: { be: true, outfield: "stands", roof: true, roofColor: null, bg: "city", towers: 4, towerColor: "#1c3145", poleColor: "#ffd21f", seatTint: { conc: "#262d36" } }
  },
  {
    id: "daegu-samsung", clubId: "kbo-samsung", team: "삼성 라이온즈", name: "대구 삼성 라이온즈 파크", shortName: "라팍",
    city: "대구", cityEn: "DAEGU", skinKey: null, skinOf: null, capacity: 24000, opened: "2016-03-19", homeDugout: "3루(홈) / 1루(원정)",
    dim: { lf: 99.5, lcf: 107, cf: 122.5, rcf: 107, rf: 99.5, fenceH: 3.6 },
    fenceH: 3.6, wordmark: "LIONS", wallWord: "SAMSUNG LIONS",
    colors: { fence: "#17284f", fencePad: "#24396b", seat: "#1e6db3", grass: "#2c7b38", dirt: "#a96c3f", roof: "#c3cbd3", bannerAccent: "#074ca1", scoreboardBg: "#071a33" },
    shape: "octagon", turf: "natural",
    landmarks: ["국내 유일 팔각형 직선 외야 펜스(좌우중간 107m로 짧고 코너 123.4m로 깊음)", "시티즌스 뱅크 파크를 모델로 한 팔각 다이아몬드형 외야 + 3루 편중(55:45) 비대칭 캐노피", "외야 중앙이 아닌 1루쪽 좌익수 뒤 36m×20m 대형 전광판", "1루 내야 뒤 착석 잔디그린존·캠핑존, 3루 측 루프탑 테이블석", "외야 뒤 연호산 산세를 살린 개방형 배경"],
    scoreboard: "1루(우측) 외야 36m×20m + 3루 띠 전광판",
    seatDetail: { blueDark: "#1b5fa8", blueMid: "#2a86cc", blueLight: "#57a8d8", note: "3가지 블루 톤. 2024년 블루존·내야지정석 등 의자 전면 교체." },
    seats: { infield: [["#2a86cc", 44], ["#1b5fa8", 32], ["#57a8d8", 24]], outfield: [["#2a86cc", 44], ["#1b5fa8", 32], ["#57a8d8", 24]] },
    boards: [
      { live: true, angle: -32, dist: 103.2, w: 25.5, ratio: 1.8, yc: 16.4 }
    ],
    render: { octagon: true, be: false, outfield: "stands", roof: true, roofColor: null, bg: "hill", towers: 4, towerColor: "#d7dbe0", poleColor: "#ffd21f" }
  },
  {
    id: "suwon-kt", clubId: "kbo-kt", team: "kt wiz", name: "수원 kt wiz 파크", shortName: "위팍",
    city: "수원", cityEn: "SUWON", skinKey: null, skinOf: null, capacity: 18700, opened: "1989-04-02 (2013~14 리모델링, 2015 kt 홈)", homeDugout: "1루(홈) / 3루(원정)",
    dim: { lf: 98, lcf: 115, cf: 120, rcf: 115, rf: 98, fenceH: 4.0 },
    fenceH: 4.0, wordmark: "KT WIZ", wallWord: "KT WIZ",
    colors: { fence: "#132444", fencePad: "#1e3660", seat: "#141414", grass: "#2c7b38", dirt: "#a86a3d", roof: "#d5d8d8", bannerAccent: "#ed2024", scoreboardBg: "#0b1d3f" },
    shape: "standard", turf: "natural",
    landmarks: ["외야 계단식 잔디자유석(잔디 언덕)과 1루 외야 증축 외야 테이블석", "여름 워터페스티벌 — kt 창단 시즌부터 시작한 대표 축제", "4m 높은 외야 펜스와 다채로운 광고판", "우측 외야 전광판 위 수원 화성 성곽·봉수대 조명 조형물", "5층 스카이존 + 2025년 좌중간 8m AI 전광판"],
    scoreboard: "우측 외야 메인 전광판 + 2025년 좌중간 8m AI 전광판",
    seatDetail: { main: "#141414", legacyRed: "#b3262e", note: "2026년 응원지정석 빨강 → 검정 교체. 테이블석도 검정." },
    seats: { infield: [["#141414", 68], ["#1c1c1c", 16], ["#0c0c0c", 12], ["#b3262e", 4]], outfield: [["#141414", 72], ["#1b1b1b", 18], ["#0d0d0d", 10]] },
    boards: [
      { live: true, angle: 27, dist: 103.4, w: 22.5, ratio: 2.25, yc: 16.2 },
      { live: false, angle: -21, dist: 102.0, w: 9, h: 5.2, yc: 14.8, text: "KT WIZ AI", sub: "SUWON", bg: "#0b1d3f", fg: "#ffffff" }
    ],
    render: { be: true, outfield: "stands", roof: true, roofColor: null, bg: "cityhill", towers: 4, towerColor: "#c9cdc9", poleColor: "#ffd21f" }
  },
  {
    id: "incheon-ssg", clubId: "kbo-ssg", team: "SSG 랜더스", name: "인천 SSG 랜더스필드", shortName: "랜필",
    city: "인천", cityEn: "INCHEON", skinKey: null, skinOf: null, capacity: 23000, opened: "2002-03-29", homeDugout: "1루(홈) / 3루(원정)",
    dim: { lf: 95, lcf: 115, cf: 120, rcf: 115, rf: 95, fenceH: 2.8 },
    fenceH: 2.8, wordmark: "LANDERS", wallWord: "SSG LANDERS",
    colors: { fence: "#0f4a38", fencePad: "#0c3a2c", seat: "#c8cdd0", grass: "#2b7a3a", dirt: "#a66a3e", roof: "#d8dce0", bannerAccent: "#ce0e2d", scoreboardBg: "#0a1220" },
    shape: "standard", turf: "natural",
    landmarks: ["세계 최대급 빅보드 전광판(가로 63.398m×세로 17.962m, 1,138.75㎡)", "외야 바비큐존과 3루 외야 몰리스 그린존(잔디석)", "국내 최초 외야 불펜과 성큰 보울", "홈런 시 W자 분수·뱃고동, 8회 연안부두 떼창", "내야 상층 전부와 하층 일부를 덮는 지붕"],
    scoreboard: "중앙 외야 빅보드 63.4m×18.0m (2016 설치, 세계 최대급)",
    seatDetail: { grey: "#c8cdd0", lightGreen: "#7fb89a", darkGreen: "#1f5c45", note: "일반석 회색·응원지정석 옅은 녹색·일부 짙은 녹색으로 색이 섞여 있음." },
    seats: { infield: [["#c8cdd0", 55], ["#7fb89a", 28], ["#1f5c45", 17]], outfield: [["#c8cdd0", 60], ["#7fb89a", 26], ["#1f5c45", 14]] },
    boards: [
      { live: true, angle: 0, dist: 102.4, w: 42, ratio: 3.5222, yc: 15.6 }
    ],
    render: { be: true, outfield: "stands", roof: true, roofColor: null, bg: "cityhill", towers: 4, towerColor: "#262c33", poleColor: "#ffd21f" }
  },
  {
    id: "busan-sajik", clubId: "kbo-lotte", team: "롯데 자이언츠", name: "사직 야구장", shortName: "사직",
    city: "부산", cityEn: "BUSAN", skinKey: null, skinOf: null, capacity: 23200, opened: "1985-10-14", homeDugout: "1루(홈) / 3루(원정)",
    dim: { lf: 95.8, lcf: 113, cf: 120.5, rcf: 113, rf: 95.8, fenceH: 4.8 },
    fenceH: 4.8, wordmark: "GIANTS", wallWord: "LOTTE GIANTS",
    colors: { fence: "#17423c", fencePad: "#23544c", seat: "#2f6b55", grass: "#2d7a3a", dirt: "#9a5b36", roof: "none", bannerAccent: "#d00f31", scoreboardBg: "#0b1a2c" },
    shape: "standard", turf: "natural",
    landmarks: ["국내 최고 수준의 높은 외야 펜스(4.8m, 중앙·폴 부근 6m)", "중앙 35m×15m FHD 전광판(전광판 구간 펜스 6m)", "3루 외야 글램핑존과 1루·3루 외야 응원단상", "중앙 상단석 주황 좌석 포인트(나머지 내·외야 녹색 좌석)", "요코하마 스타디움을 모델로 한 개방형 스탠드(1985)"],
    scoreboard: "중앙 외야 35m×15m FHD (2014 교체)",
    seatDetail: { green: "#2f6b55", centerUpperOrange: "#d97a2a", note: "2018년 외야 파랑→녹색, 2019년 내야 주황→녹색, 중앙 상단석만 주황 유지." },
    seats: { infield: [["#2f6b55", 82], ["#376f5b", 9], ["#276049", 5], ["#d97a2a", 4]], outfield: [["#2f6b55", 86], ["#376f5b", 10], ["#276049", 4]] },
    boards: [
      { live: true, angle: 0, dist: 102.0, w: 30, ratio: 2.3333, yc: 15.4 }
    ],
    render: { be: true, outfield: "stands", roof: false, roofColor: null, bg: "city", towers: 4, towerColor: "#9aa4ad", poleColor: "#ffd21f" }
  },
  {
    id: "daejeon-hanwha", clubId: "kbo-hanwha", team: "한화 이글스", name: "대전 한화생명 볼파크", shortName: "볼파크",
    city: "대전", cityEn: "DAEJEON", skinKey: null, skinOf: null, capacity: 20007, opened: "2025-03-05 (2025년 신구장 개장)", homeDugout: "1루(홈) / 3루(원정)",
    dim: { lf: 99, lcf: 115, cf: 122, rcf: 112, rf: 95, fenceH: 2.4 },
    fenceH: 2.4, wordmark: "EAGLES", wallWord: "HANWHA EAGLES",
    colors: { fence: "#15171b", fencePad: "#22262b", seat: "#1b2b4d", grass: "#2c7a3a", dirt: "#ad6f3e", roof: "#cdd3d8", bannerAccent: "#fc4e00", scoreboardBg: "#08101e" },
    shape: "asymmetric", turf: "natural",
    landmarks: ["우익수 '몬스터월'(높이 8m·길이 32~35m, 반투명 미디어 글라스 — KBO 최고 높이)", "아시아 최초 복층 불펜(몬스터월 뒤)", "3루 4층 인피니티풀(15m×3m)과 카라반존", "오렌지 파울 폴대(세계 2곳뿐)·검정 펜스·스톰 네이비 좌석", "좌측 외야 전광판(외야 중앙 전광판 없음), 밤켈존(외야 잔디석)"],
    scoreboard: "좌측 외야 메인 전광판 + 우중간 보조 전광판(외야 중앙 없음)",
    seatDetail: { stormNavy: "#1b2b4d", accentOrange: "#fc4e00", note: "좌석 기본색 스톰 네이비, 오렌지 포인트." },
    seats: { infield: [["#1b2b4d", 84], ["#22365e", 10], ["#14213c", 4], ["#fc4e00", 2]], outfield: [["#1b2b4d", 88], ["#22365e", 9], ["#fc4e00", 3]] },
    boards: [
      { live: true, angle: -33, dist: 103.4, w: 24, ratio: 2.0, yc: 16.0 },
      { live: false, angle: 17, dist: 103.0, w: 9.5, h: 4.2, yc: 14.4, text: "EAGLES", sub: "HOME RUN ZONE", bg: "#08101e", fg: "#fc4e00" }
    ],
    render: { be: false, outfield: "split", splitGap: 13, monster: { a1: 24, a2: 45, h: 8.0 }, roof: true, roofColor: null, bg: "hill", towers: 4, towerColor: "#2a2d33", poleColor: "#fc4e00" }
  },
  {
    id: "changwon-nc", clubId: "kbo-nc", team: "NC 다이노스", name: "창원 NC 파크", shortName: "엔팍",
    city: "창원", cityEn: "CHANGWON", skinKey: null, skinOf: null, capacity: 18128, opened: "2019-03-18", homeDugout: "1루(홈) / 3루(원정)",
    dim: { lf: 101, lcf: 123, cf: 122, rcf: 123, rf: 101, fenceH: 3.3 },
    fenceH: 3.3, wordmark: "DINOS", wallWord: "NC DINOS",
    colors: { fence: "#13294b", fencePad: "#1d3a66", seat: "#21406e", grass: "#2c7a3a", dirt: "#a86b3e", roof: "#d3d7da", bannerAccent: "#315288", scoreboardBg: "#0a1a3a" },
    shape: "standard", turf: "natural",
    landmarks: ["내외야를 한 바퀴 도는 360도 개방형 콘코스", "길이 200m 리본 전광판(국내 야구장 최장)과 33.1m×18m UHD 주전광판", "외야 잔디석(2,407석)과 외야 뒤 공원, 옥상 정원", "내야 1열이 필드보다 약 30cm 낮은 MLB식 근접 좌석", "32실 스카이박스·프리미엄석, 20m×5m 보조 전광판"],
    scoreboard: "중앙 외야 33.1m×18m UHD + 3루 외야 20m×5m 보조 + 200m 리본보드",
    seatDetail: { navy: "#21406e", note: "남색 계열 단일 톤 + 외야 잔디석 2,407석." },
    seats: { infield: [["#21406e", 82], ["#2a4c7e", 12], ["#1a345c", 6]], outfield: [["#21406e", 86], ["#2a4c7e", 10], ["#1a345c", 4]] },
    boards: [
      { live: true, angle: 0, dist: 101.8, w: 28, ratio: 1.8389, yc: 16.0 },
      { live: false, angle: -30, dist: 101.4, w: 13, h: 3.4, yc: 13.8, text: "NC DINOS", sub: "CHANGWON", bg: "#0a1a3a", fg: "#ffffff" }
    ],
    render: { be: true, outfield: "stands", roof: true, roofColor: null, bg: "city", towers: 4, towerColor: "#5b6570", poleColor: "#ffd21f" }
  },
  {
    id: "gocheok-kiwoom", clubId: "kbo-kiwoom", team: "키움 히어로즈", name: "고척 스카이돔", shortName: "고척돔",
    city: "서울", cityEn: "GOCHEOK", skinKey: null, skinOf: null, capacity: 16601, opened: "2015-11-04", homeDugout: "1루(홈) / 3루(원정)",
    dim: { lf: 99, lcf: null, cf: 122, rcf: null, rf: 99, fenceH: 4.0 },
    fenceH: 4.0, wordmark: "HEROES", wallWord: "KIWOOM HEROES",
    colors: { fence: "#1f2e66", fencePad: "#2b3d7d", seat: "#2d455e", grass: "#70a95a", dirt: "#b5794a", roof: "#b8b6c2", bannerAccent: "#570514", scoreboardBg: "#071a33" },
    shape: "dome", turf: "artificial",
    landmarks: ["국내 유일 완전 돔구장 — 그라운드에서 지붕까지 67.59m", "철골 트러스 + 테프론막·투명 차음막·흡음 내막 3중 지붕(자연 채광, 흰 천장)", "돔 전용 인조잔디 그라운드(천연잔디 없음)", "하늘색 좌석 + 2층 외야석(1층·2층·3층·4층), 지하 1층 불펜", "중앙 전광판 철거 후 좌우 2면 전광판(중앙 타자 시야 확보를 위해 가림)"],
    scoreboard: "좌우 2면 전광판(중앙 없음; 개장 당시 중앙 22.4m×7.68m)",
    seatDetail: { slate: "#2d455e", slateLight: "#385470", navyDark: "#21354a", note: "56차: 밝은 하늘색(#8fc7d9)이 흰 돔 천장과 겹쳐 눈부시고 도트 격자가 어지러워 차분한 딥 슬레이트 블루/다크 네이비 3톤으로 교체(연속 티어 스트라이프). '다크버건디석/버건디석'은 좌석 등급명(키움 상징색)." },
    seats: { infield: [["#2d455e", 76], ["#385470", 14], ["#21354a", 10]], outfield: [["#2d455e", 78], ["#385470", 12], ["#21354a", 10]] },
    boards: [
      { live: true, angle: -24, dist: 101.2, w: 19, ratio: 2.26, yc: 14.8 },
      { live: true, angle: 24, dist: 101.2, w: 19, ratio: 2.26, yc: 14.8 }
    ],
    render: { be: false, outfield: "stands", roof: false, roofColor: null, bg: "dome", dome: true, towers: 0, towerColor: "#1c3145", poleColor: "#ffd21f" }
  }
];

const KBO_STADIUM_BY_ID = {};
KBO_STADIUMS.forEach(function (s) { KBO_STADIUM_BY_ID[s.id] = s; });

// KBO 10구단 → 홈구장 프리셋 (잠실은 LG/두산 스킨 분리)
const KBO_CLUB_STADIUM = {
  "kbo-kia": "gwangju-kia",
  "kbo-lg": "jamsil-lg",
  "kbo-doosan": "jamsil-doosan",
  "kbo-samsung": "daegu-samsung",
  "kbo-kt": "suwon-kt",
  "kbo-ssg": "incheon-ssg",
  "kbo-lotte": "busan-sajik",
  "kbo-hanwha": "daejeon-hanwha",
  "kbo-nc": "changwon-nc",
  "kbo-kiwoom": "gocheok-kiwoom"
};

function kboStadiumById(id) {
  return (id && KBO_STADIUM_BY_ID[id]) ? KBO_STADIUM_BY_ID[id] : KBO_STADIUM_BY_ID[KBO_STADIUM_DEFAULT];
}
function kboStadiumOfClub(clubId) {
  return kboStadiumById(KBO_CLUB_STADIUM[clubId] || KBO_STADIUM_DEFAULT);
}
