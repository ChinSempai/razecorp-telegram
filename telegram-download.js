// GitHub Pages supports byte ranges. A slow or interrupted part can be retried
// without starting the entire Godot download from the beginning.
const razecorpBuild = document.currentScript?.dataset.build;
const razecorpPackParts = document.currentScript?.dataset.packParts === "true";

window.razecorpDownload = async function (file, size) {
  const splitPack = razecorpPackParts && file.endsWith(".pck");
  if (splitPack && (!size || !razecorpBuild || typeof ReadableStream === "undefined")) {
    throw new Error("Не удалось запустить загрузку игры. Обновите Telegram или браузер.");
  }
  if (!size || !/\.(pck|wasm)$/.test(file) || typeof ReadableStream === "undefined") {
    return fetch(file);
  }

  const partSize = 4 * 1024 * 1024;
  const url = new URL(file, location.href);
  if (razecorpBuild) url.searchParams.set("build", razecorpBuild);
  const download = new AbortController();

  async function part(start) {
    const end = Math.min(start + partSize, size) - 1;
    const partUrl = splitPack ? new URL(`packs/${razecorpBuild}/${start / partSize}.bin`, url) : url;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (download.signal.aborted) throw download.signal.reason;
      const controller = new AbortController();
      const cancelPart = () => controller.abort(download.signal.reason);
      download.signal.addEventListener("abort", cancelPart, { once: true });
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch(partUrl, {
          headers: splitPack ? {} : { Range: `bytes=${start}-${end}` },
          signal: controller.signal,
          cache: attempt ? "reload" : "default",
        });
        // Local HTTP servers may ignore Range and serve the whole file.
        if (!splitPack && start === 0 && response.status === 200) return response;
        const valid = splitPack ? response.status === 200
          : response.status === 206 && response.headers.get("Content-Range") === `bytes ${start}-${end}/${size}`;
        if (!valid) {
          throw new Error(`Unexpected response for ${file}`);
        }
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength === end - start + 1) return new Uint8Array(bytes);
      } catch (error) {
        if (download.signal.aborted) throw download.signal.reason;
        if (attempt === 2) throw new Error(`Не удалось загрузить ${file}. Обновите страницу и попробуйте снова.`, { cause: error });
      } finally {
        clearTimeout(timer);
        download.signal.removeEventListener("abort", cancelPart);
      }
    }
    throw new Error(`Не удалось загрузить ${file}. Получена неполная часть файла.`);
  }

  const first = await part(0);
  if (first instanceof Response) return first;

  // Keep the response ordered and bound the read-ahead memory on mobile.
  // Leave the WASM/range path at a single queued request after its probe.
  const windowSize = splitPack ? 2 : 1;
  let next = first.byteLength;
  let nextRequest = next;
  let cancelled = false;
  const pending = new Map();

  function fillWindow() {
    while (pending.size < windowSize && nextRequest < size) {
      // Wrap errors now: a later part can fail before the reader reaches it.
      pending.set(nextRequest, part(nextRequest).then(
        bytes => ({ bytes }), error => ({ error }),
      ));
      nextRequest += partSize;
    }
  }

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(first);
      fillWindow();
    },
    async pull(controller) {
      if (next >= size) {
        controller.close();
        return;
      }
      try {
        const { bytes, error } = await pending.get(next);
        if (cancelled) return;
        if (error) throw error;
        pending.delete(next);
        next += bytes.byteLength;
        controller.enqueue(bytes);
        fillWindow();
      } catch (error) {
        if (cancelled) return;
        download.abort();
        pending.clear();
        controller.error(error);
        // Godot's streaming WebAssembly path may not reject its startup promise.
        if (file.endsWith(".wasm")) {
          const notice = document.querySelector("#status-notice");
          if (notice) {
            const retry = document.createElement("button");
            retry.textContent = "Повторить";
            retry.onclick = () => location.reload();
            notice.replaceChildren("Загрузка игры прервалась. ", retry);
            notice.style.display = "block";
          }
        }
      }
    },
    cancel() {
      cancelled = true;
      download.abort();
      pending.clear();
    }
  });
  return new Response(stream, {
    headers: {
      "Content-Length": String(size),
      "Content-Type": file.endsWith(".wasm") ? "application/wasm" : "application/octet-stream",
    },
  });
};
