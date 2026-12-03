(() => {
  const loopback = ["localhost", "127.0.0.1"].includes(location.hostname);
  const duelServer = document.currentScript?.dataset.duelServer ||
    (loopback ? `ws://${location.hostname}:8787` : "");
  const query = () => new URL(location.href);
  const lifecycleListeners = new Set();
  const viewportListeners = new Set();
  const insetSides = ["left", "top", "right", "bottom"];
  const canvasInsets = () => insetSides.map((side, index) => {
    const area = Math.max(0, telegramApp?.safeAreaInset?.[side] || 0,
      telegramApp?.contentSafeAreaInset?.[side] || 0);
    const length = index % 2 === 0 ? window.innerWidth : window.innerHeight;
    return length > 0 ? Math.min(area / length, 0.25) : 0;
  });
  const updateInsets = () => {
    for (const listener of viewportListeners) listener(...canvasInsets());
  };
  window.razecorpViewport = {
    subscribe(listener) {
      viewportListeners.add(listener);
      listener(...canvasInsets());
    },
    unsubscribe(listener) { viewportListeners.delete(listener); },
  };
  window.addEventListener?.("resize", updateInsets);
  let telegramApp;
  const isActive = () => !document.hidden && telegramApp?.isActive !== false;
  const updateActivity = () => {
    for (const listener of lifecycleListeners) listener(isActive());
  };
  window.razecorpLifecycle = {
    subscribe(listener) {
      lifecycleListeners.add(listener);
      listener(isActive());
    },
    unsubscribe(listener) {
      lifecycleListeners.delete(listener);
    },
  };
  document.addEventListener("visibilitychange", updateActivity);
  function launchValue() {
    const url = query();
    const hash = new URLSearchParams(url.hash.slice(1));
    return url.searchParams.get("duel") || url.searchParams.get("tgWebAppStartParam") ||
      hash.get("tgWebAppStartParam") || window.Telegram?.WebApp?.initDataUnsafe?.start_param || "";
  }
  // This public opt-in is a local QA mode, not proof of identity.
  const soloLaunch = "efdd_solo_test";
  let soloChoice = "pending";
  Object.defineProperty(window, "razecorpDuelServer", {
    get: () => soloChoice === "sandbox" ? "" : duelServer,
  });
  window.razecorpSoloTest = Object.freeze({
    offered: () => soloChoice === "pending" && launchValue() === soloLaunch,
    active: () => soloChoice === "sandbox",
    enter: () => {
      soloChoice = "sandbox";
      window.razecorpDuelInviteConsumed = true;
      return true;
    },
    choose: accepted => {
      if (accepted === true && soloChoice === "pending" && launchValue() === soloLaunch) {
        soloChoice = "sandbox";
        return true;
      }
      if (accepted === false) soloChoice = "ordinary";
      return false;
    },
  });
  window.razecorpDuelInvite = () => {
    if (soloChoice === "sandbox" || window.razecorpDuelInviteConsumed) return "";
    const value = launchValue();
    return value === soloLaunch ? "" : value;
  };
  window.razecorpClearDuelInvite = () => {
    window.razecorpDuelInviteConsumed = true;
    const url = query();
    url.searchParams.delete("duel");
    history.replaceState(null, "", url);
  };
  window.razecorpShareDuel = code => {
    if (!/^[A-F0-9]{16}$/.test(code)) return;
    const app = window.Telegram?.WebApp;
    const invite = `https://t.me/EFDD_Game_Bot?startapp=duel_${code}`;
    if (app?.platform && app.platform !== "unknown") {
      app.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(invite)}&text=${encodeURIComponent("Дуэль 1 на 1 в RAZECORP")}`);
    } else {
      navigator.clipboard?.writeText(invite).catch(() => {});
    }
  };

  function connectTelegram() {
    const app = window.Telegram?.WebApp;
    if (!app?.platform || app.platform === "unknown" || telegramApp === app) return;
    telegramApp = app;
    app.ready();
    if (app.isVersionAtLeast("8.0") && typeof app.requestFullscreen === "function") {
      for (const name of ["safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged", "viewportChanged"]) {
        app.onEvent(name, updateInsets);
      }
      for (const event of ["activated", "deactivated"]) app.onEvent(event, updateActivity);
      updateInsets();
      app.setHeaderColor("#151b20");
      app.onEvent("fullscreenFailed", () => app.expand());
      if (!app.isFullscreen) app.requestFullscreen();
    } else {
      app.expand();
    }
    if (app.isVersionAtLeast("7.7")) app.disableVerticalSwipes();
    updateActivity();
  }

  if (window.Telegram?.WebApp) {
    connectTelegram();
  } else {
    document.querySelector("#telegram-sdk")?.addEventListener("load", connectTelegram, { once: true });
  }

  const hint = document.createElement("div");
  hint.id = "rotate-hint";
  hint.innerHTML = "<p>Поверните телефон горизонтально.</p><button type='button'>Продолжить</button>";
  hint.querySelector("button").addEventListener("click", () => hint.remove());
  document.body.append(hint);
})();
