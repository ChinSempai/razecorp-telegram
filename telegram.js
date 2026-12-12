(() => {
  const loopback = ["localhost", "127.0.0.1"].includes(location.hostname);
  const duelServer = document.currentScript?.dataset.duelServer ||
    (loopback ? `ws://${location.hostname}:8787` : "");
  const rewardBlocks = new Map([
    ["revive", document.currentScript?.dataset.adsgramReward || ""],
    ["weapon", document.currentScript?.dataset.adsgramWeapon || ""],
    ["chest", document.currentScript?.dataset.adsgramChest || ""],
  ]);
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
  let rewardShowing = false;
  let adsGramLoad;
  const canShowReward = (kind = "revive") =>
    /^\d{1,48}$/.test(rewardBlocks.get(kind) || "") && Boolean(telegramApp?.initData);

  function loadAdsGram() {
    if (typeof window.Adsgram?.init === "function") return Promise.resolve(window.Adsgram);
    adsGramLoad ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://sad.adsgram.ai/js/sad.min.js";
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error("AdsGram SDK unavailable"));
      };
      const timeout = setTimeout(fail, 10000);
      script.onload = () => {
        clearTimeout(timeout);
        if (typeof window.Adsgram?.init === "function") resolve(window.Adsgram);
        else fail();
      };
      script.onerror = fail;
      document.head.append(script);
    }).catch(error => {
      adsGramLoad = undefined;
      throw error;
    });
    return adsGramLoad;
  }

  async function showReward(kind) {
    if (!canShowReward(kind) || rewardShowing) return "unavailable";
    rewardShowing = true;
    let controller;
    let timeout;
    let noBanner = false;
    let skipped = false;
    const onNoBanner = () => { noBanner = true; };
    const onSkip = () => { skipped = true; };
    try {
      const sdk = await loadAdsGram();
      controller = sdk.init({ blockId: rewardBlocks.get(kind) });
      controller.addEventListener?.("onBannerNotFound", onNoBanner);
      controller.addEventListener?.("onSkip", onSkip);
      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("AdsGram show timed out")), 120000);
      });
      const result = await Promise.race([controller.show(), deadline]);
      if (noBanner) return "no-fill";
      if (skipped || (result?.done === false && result.error === false)) return "cancelled";
      return result?.done === true && result.error === false ? "completed" : "error";
    } catch (error) {
      return noBanner ? "no-fill" : skipped || error?.error === false ? "cancelled" : "error";
    } finally {
      clearTimeout(timeout);
      try {
        controller?.removeEventListener?.("onBannerNotFound", onNoBanner);
        controller?.removeEventListener?.("onSkip", onSkip);
        controller?.destroy?.();
      } catch {
        // Cleanup failures do not change the result of the view.
      }
      rewardShowing = false;
    }
  }

  window.razecorpRewarded = Object.freeze({
    available: canShowReward,
    show(callback, kind = "revive") { void showReward(kind).then(callback); },
  });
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

  let cheatCodeDialog;
  window.razecorpCheatCode = {
    open(handle) {
      if (cheatCodeDialog || !document.body || typeof handle !== "function") return false;
      const dialog = document.createElement("dialog");
      dialog.id = "cheat-code-dialog";
      dialog.setAttribute("aria-labelledby", "cheat-code-title");
      dialog.setAttribute("aria-modal", "true");
      dialog.innerHTML = `
        <form>
          <h2 id="cheat-code-title">Чит-коды</h2>
          <label for="cheat-code-input">Чит-код</label>
          <input id="cheat-code-input" name="code" type="text" inputmode="text" maxlength="32"
            autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">
          <p role="status" hidden></p>
          <div class="cheat-code-actions">
            <button type="button">Отмена</button>
            <button type="submit">Открыть</button>
          </div>
        </form>`;
      const input = dialog.querySelector("input");
      const feedback = dialog.querySelector("p");
      const viewport = window.visualViewport;
      const align = () => {
        if (!viewport) return;
        dialog.style.setProperty("--cheat-visible-top", `${viewport.offsetTop}px`);
        dialog.style.setProperty("--cheat-visible-height", `${viewport.height}px`);
      };
      const close = () => {
        viewport?.removeEventListener("resize", align);
        viewport?.removeEventListener("scroll", align);
        dialog.remove();
        cheatCodeDialog = undefined;
        document.querySelector("#canvas")?.focus({ preventScroll: true });
      };
      const cancel = event => {
        event.preventDefault();
        close();
        handle("cancel");
      };
      dialog.addEventListener("cancel", cancel);
      dialog.querySelector('button[type="button"]').addEventListener("click", cancel);
      const submit = event => {
        event.preventDefault();
        handle("submit", input.value);
      };
      dialog.querySelector("form").addEventListener("submit", submit);
      dialog.addEventListener("keydown", event => {
        event.stopPropagation();
        if (event.target === input && event.key === "Enter" && !event.isComposing && !event.repeat) {
          submit(event);
        }
      });
      input.addEventListener("input", () => { feedback.hidden = true; });
      cheatCodeDialog = { input, feedback, close };
      viewport?.addEventListener("resize", align);
      viewport?.addEventListener("scroll", align);
      align();
      document.body.append(dialog);
      try {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
        input.focus({ preventScroll: true });
      } catch {
        close();
        return false;
      }
      return true;
    },
    close() { cheatCodeDialog?.close(); },
    showError() {
      if (!cheatCodeDialog) return;
      const { feedback, input } = cheatCodeDialog;
      feedback.textContent = "Код не подошёл.";
      feedback.hidden = false;
      input.focus({ preventScroll: true });
      input.select();
    },
  };

  function launchValue() {
    const url = query();
    const hash = new URLSearchParams(url.hash.slice(1));
    return url.searchParams.get("duel") || url.searchParams.get("tgWebAppStartParam") ||
      hash.get("tgWebAppStartParam") || window.Telegram?.WebApp?.initDataUnsafe?.start_param || "";
  }
  const cheatLinks = new Set(["efdd_solo_test", "efdd_codes_r2", "efdd_codes_r3", "efdd_codes_r4"]);
  let cheatLinkConsumed = false;
  window.razecorpDuelServer = duelServer;
  window.razecorpConsumeCheatLink = () => {
    if (cheatLinkConsumed || !cheatLinks.has(launchValue())) return false;
    cheatLinkConsumed = true;
    return true;
  };
  window.razecorpDuelInvite = () => {
    if (window.razecorpDuelInviteConsumed) return "";
    const value = launchValue();
    return cheatLinks.has(value) ? "" : value;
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
