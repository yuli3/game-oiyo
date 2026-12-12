// Loaded in the <head> of every Unity WebGL build (public/prototypes/*-unity/index.html).
// When the build runs inside the game.oiyo.net page (UnityMainShell), it reports load
// progress, readiness and load errors to the page, so the page can show its own loading
// screen and a retry button instead of Unity's bar and a browser alert().
// Standalone (opened directly) it does nothing. Inserted by scripts/unity/patch-unity-index.mjs.
(function () {
  // Touch controls for keyboard-only builds (standalone too): public/prototypes/unity-touch-pad.js.
  var pad = document.createElement("script");
  pad.src = "../unity-touch-pad.js";
  document.head.appendChild(pad);
  if (window.parent === window) return;
  var post = function (message) {
    try { window.parent.postMessage(message, window.location.origin); } catch (e) {}
  };
  window.alert = function (message) {
    post({ type: "oiyo:unity-error", message: String(message).slice(0, 300) });
  };
  var style = document.createElement("style");
  style.textContent = "#unity-loading-container,#unity-loading-bar{visibility:hidden!important}";
  document.head.appendChild(style);
  // Prevent Arrow/Space keys from scrolling the host page while the Unity iframe has focus (2026-12-13).
  window.addEventListener("keydown", function (e) {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "ArrowLeft" || e.code === "ArrowRight") {
      e.preventDefault();
    }
  }, { passive: false });
  // Beat Slice 3D C# listens to A/S/K/L; mirror D/F/J and Arrow keys so players never hit dead keys (2026-12-13).
  if (/\/beat-slice-unity\//.test(window.location.pathname)) {
    var alias = {
      KeyD: [65, "a", "KeyA"], KeyF: [83, "s", "KeyS"], KeyJ: [75, "k", "KeyK"],
      ArrowLeft: [65, "a", "KeyA"], ArrowDown: [83, "s", "KeyS"], ArrowUp: [75, "k", "KeyK"], ArrowRight: [76, "l", "KeyL"]
    };
    ["keydown", "keyup"].forEach(function (type) {
      window.addEventListener(type, function (e) {
        if (e.__oiyoAlias || !alias[e.code]) return;
        var t = alias[e.code];
        var ev = new KeyboardEvent(type, { key: t[1], code: t[2], bubbles: true, cancelable: true });
        Object.defineProperty(ev, "keyCode", { get: function () { return t[0]; } });
        Object.defineProperty(ev, "which", { get: function () { return t[0]; } });
        ev.__oiyoAlias = true;
        (document.getElementById("unity-canvas") || window).dispatchEvent(ev);
      });
    });
  }
  var last = -1;
  var tick = function () {
    var container = document.getElementById("unity-loading-container");
    var bar = document.getElementById("unity-loading-bar");
    var full = document.getElementById("unity-progress-bar-full");
    if ((container || bar) && full) {
      var value = Math.max(0, Math.min(1, (parseFloat(full.style.width) || 0) / 100));
      if (value !== last) { last = value; post({ type: "oiyo:unity-progress", value: value }); }
      var done = (container && container.style.display === "none") || (bar && bar.style.display === "none");
      if (done) {
        var canvas = document.getElementById("unity-canvas");
        if (canvas && canvas.focus) { try { canvas.focus(); } catch (err) {} }
        post({ type: "oiyo:unity-ready" });
        return;
      }
    }
    setTimeout(tick, 120);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tick);
  else tick();
})();
