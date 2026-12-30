/**
 * ui/rot-button.js — 핸드폰 전용 화면 회전 버튼(가로↔세로)·자동 회전 안내 토스트·body.is-phone 판별
 *   · 주요 진입점: rotToggle/rotUpdateLabel/rotShowToast · window.__BB.rot 훅 추가
 * · 의존성: engine/test-hooks.js (window.__BB). 로드 순서: 마지막 모듈.
 */
"use strict";

// ─────────────────────────────────────────────────────────────
// 10차: 핸드폰 전용 화면 회전 버튼 (가로 ↔ 세로)
//   · 핸드폰 UA + 짧은 변 ≤ 600 + 터치 기기일 때만 body.is-phone (PC·태블릿 숨김)
//   · 탭: 필요 시 전체화면 요청 → screen.orientation.lock(target)
//   · lock 미지원/거부(브라우저 정책)면 토스트로만 조용히 안내 — 콘솔 에러 0
// ─────────────────────────────────────────────────────────────
const IS_PHONE_ROT = (function () {
  try {
    if (typeof navigator === "undefined" || typeof window === "undefined") return false;
    const ua = navigator.userAgent || "";
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return false;          // 태블릿 제외
    if (!/Android|iPhone|iPod|Windows Phone|Mobile/i.test(ua)) return false;   // PC 제외
    const scr = [window.screen && window.screen.width, window.screen && window.screen.height]
      .filter(function (v) { return typeof v === "number" && v > 0; });
    const shortSide = scr.length ? Math.min.apply(null, scr) : Math.min(window.innerWidth || 0, window.innerHeight || 0);
    if (!(shortSide > 0 && shortSide <= 600)) return false;          // 태블릿(≥600) 제외
    const touch = (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
      ("ontouchstart" in window) || (navigator.maxTouchPoints || 0) > 0;
    return !!touch;
  } catch (e) { return false; }
})();
const rotBtnEl = $("rot-btn"), rotHubBtnEl = $("hub-rot-btn"), rotToastEl = $("rot-toast");
const ROT_TOAST_MIN = "기기 자동 회전을 켜고 돌려 주세요";
let rotToastTimer = 0, rotBusy = false;
function rotCurrent() { return (window.innerWidth || 0) > (window.innerHeight || 0) ? "landscape" : "portrait"; }
function rotUpdateLabel() {
  const next = rotCurrent() === "portrait" ? "landscape" : "portrait";
  const txt = next === "landscape" ? "가로" : "세로";
  const aria = next === "landscape" ? "화면 가로로 회전" : "화면 세로로 회전";
  [rotBtnEl, rotHubBtnEl].forEach(function (b) {
    if (!b) return;
    const t = b.querySelector(".rot-txt"); if (t) t.textContent = txt;
    b.setAttribute("aria-label", aria);
  });
}
function rotShowToast(msg) {
  if (!rotToastEl) return;
  rotToastEl.textContent = msg || ROT_TOAST_MIN;
  rotToastEl.classList.add("show");
  if (rotToastTimer) clearTimeout(rotToastTimer);
  rotToastTimer = setTimeout(function () { rotToastEl.classList.remove("show"); rotToastTimer = 0; }, 2400);
}
function rotToggle() {
  if (rotBusy) return;
  const target = rotCurrent() === "portrait" ? "landscape" : "portrait";
  let so = null;
  try { so = (typeof screen !== "undefined") ? screen.orientation : null; } catch (e) { so = null; }
  if (!so || typeof so.lock !== "function") { rotShowToast(ROT_TOAST_MIN); return; }   // iOS Safari 등 lock 미지원
  rotBusy = true;
  (function () {
    let fs = null;
    try { fs = document.fullscreenElement || document.webkitFullscreenElement || null; } catch (e) { fs = null; }
    const root = document.documentElement;
    let pre = Promise.resolve();
    if (!fs && root && typeof root.requestFullscreen === "function") {
      try { const p = root.requestFullscreen({ navigationUI: "hide" }); if (p && typeof p.then === "function") pre = p; } catch (e) { pre = Promise.resolve(); }
    }
    return pre.catch(function () { /* 전체화면 거부돼도 lock 은 시도 */ }).then(function () { return so.lock(target); });
  })().catch(function () {
    rotShowToast(ROT_TOAST_MIN);   // lock 거부·미지원: 조용히 토스트 안내만
  }).then(function () {
    rotBusy = false;
    rotUpdateLabel();
  });
}
if (IS_PHONE_ROT && document.body && document.body.classList) document.body.classList.add("is-phone");
if (rotBtnEl) rotBtnEl.addEventListener("click", rotToggle);
if (rotHubBtnEl) rotHubBtnEl.addEventListener("click", rotToggle);
window.addEventListener("resize", rotUpdateLabel);
window.addEventListener("orientationchange", rotUpdateLabel);
try { if (screen.orientation && typeof screen.orientation.addEventListener === "function") screen.orientation.addEventListener("change", rotUpdateLabel); } catch (e) {}
rotUpdateLabel();
window.__BB.rot = {
  isPhone: function () { return IS_PHONE_ROT; },
  canLock: function () { try { return !!(screen.orientation && typeof screen.orientation.lock === "function"); } catch (e) { return false; } },
  toggle: rotToggle, label: rotUpdateLabel, current: rotCurrent
};
