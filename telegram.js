(() => {
  const loopback = ["localhost", "127.0.0.1"].includes(location.hostname);
  window.razecorpDuelServer = document.currentScript?.dataset.duelServer ||
    (loopback ? `ws://${location.hostname}:8787` : "");
  const query = () => new URL(location.href);
  window.razecorpDuelInvite = () => {
    const url = query();
    const hash = new URLSearchParams(url.hash.slice(1));
    const invite = url.searchParams.get("duel") || url.searchParams.get("tgWebAppStartParam") ||
      hash.get("tgWebAppStartParam") || window.Telegram?.WebApp?.initDataUnsafe?.start_param || "";
    return window.razecorpDuelInviteConsumed ? "" : invite;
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
    if (!app?.platform || app.platform === "unknown") return;
    app.ready();
    if (app.isVersionAtLeast("8.0") && typeof app.requestFullscreen === "function") {
      app.setHeaderColor("#151b20");
      app.onEvent("fullscreenFailed", () => app.expand());
      if (!app.isFullscreen) app.requestFullscreen();
    } else {
      app.expand();
    }
    if (app.isVersionAtLeast("7.7")) app.disableVerticalSwipes();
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
