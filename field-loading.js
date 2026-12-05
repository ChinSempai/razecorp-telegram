(() => {
  const overlay = document.getElementById("status");
  const bar = document.getElementById("status-progress");
  const notice = document.getElementById("status-notice");
  if (!overlay || !bar || !notice) return;
  const old = document.getElementById("efdd-loading-title");
  const header = old || document.createElement("section");
  header.id = "efdd-loading-title";
  header.innerHTML = '<div class="efdd-mark">RAZECORP / EFDD</div><h1>ESCAPE FROM<br>THE DEAD <em>DESERT</em></h1><div id="efdd-loading-caption">Подключение…</div>';
  if (!old) overlay.append(header);
  const caption = document.getElementById("efdd-loading-caption");
  const fill = document.createElement("div");
  fill.className = "efdd-load-fill";
  fill.setAttribute("aria-hidden", "true");
  overlay.append(fill);
  bar.setAttribute("aria-label", "Загрузка EFDD");
  function sync() {
    const failed = notice.style.display === "block";
    overlay.classList.toggle("efdd-load-failed", failed);
    if (failed) {
      caption.textContent = "Не удалось запустить игру";
      return;
    }
    const determinate = bar.hasAttribute("value") && bar.hasAttribute("max") && bar.max > 0;
    overlay.classList.toggle("efdd-load-known", determinate);
    if (!determinate) {
      caption.textContent = "Подключение…";
      return;
    }
    const raw = Math.max(0, Math.min(100, 100 * bar.value / bar.max));
    overlay.style.setProperty("--efdd-loading-pct", raw + "%");
    const next = raw >= 100 ? "Данные загружены · 100%" : "Загрузка игры · " + Math.floor(raw) + "%";
    if (caption.textContent !== next) caption.textContent = next;
  }
  const metrics = new MutationObserver(sync);
  metrics.observe(bar, { attributes: true, attributeFilter: ["value", "max"] });
  metrics.observe(notice, { attributes: true, attributeFilter: ["style"] });
  const lifetime = new MutationObserver(() => {
    if (!overlay.isConnected) {
      metrics.disconnect();
      lifetime.disconnect();
    }
  });
  lifetime.observe(overlay.parentNode, { childList: true });
  overlay.classList.add("efdd-field-loading");
  sync();
})();
