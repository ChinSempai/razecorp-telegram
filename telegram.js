(() => {
  function connectTelegram() {
    const app = window.Telegram?.WebApp;
    if (!app?.platform || app.platform === "unknown") return;
    app.ready();
    app.expand();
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
