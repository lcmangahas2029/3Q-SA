(function () {
  const yearEl = document.getElementById("footerYear");
  if (yearEl) {
    const now = new Date();
    yearEl.textContent = `© ${now.getFullYear()} Boba Bounce!`;
  }

  const soundBtn = document.getElementById("toggleSound");
  const key = "bpp_sound_on";
  const defaultOn = true;

  function safeGetItem(k) {
    try {
      return window.localStorage ? localStorage.getItem(k) : null;
    } catch (_) {
      return null;
    }
  }

  function safeSetItem(k, v) {
    try {
      if (window.localStorage) localStorage.setItem(k, v);
    } catch (_) {}
  }

  function getSoundPref() {
    const raw = safeGetItem(key);
    if (raw === null) return defaultOn;
    return raw === "true";
  }

  function setSoundPref(value) {
    safeSetItem(key, String(value));
  }

  function syncSoundUI() {
    if (!soundBtn) return;
    const on = getSoundPref();
    soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
    soundBtn.textContent = on ? "🔊 Sound" : "🔇 Sound";
    soundBtn.title = on ? "Sound on" : "Sound off";
  }

  function dispatchSoundChanged(on) {
    try {
      const evt = new CustomEvent("bpp-sound-changed", { detail: { on } });
      window.dispatchEvent(evt);
    } catch (_) {
      const evt = document.createEvent("CustomEvent");
      evt.initCustomEvent("bpp-sound-changed", false, false, { on });
      window.dispatchEvent(evt);
    }
  }

  if (soundBtn) {
    syncSoundUI();
    soundBtn.addEventListener("click", function () {
      const next = !getSoundPref();
      setSoundPref(next);
      syncSoundUI();
      dispatchSoundChanged(next);
    });
  } else {
    if (safeGetItem(key) === null) setSoundPref(defaultOn);
  }

  window.BPP = window.BPP || {};
  window.BPP.getSoundOn = getSoundPref;
})();

