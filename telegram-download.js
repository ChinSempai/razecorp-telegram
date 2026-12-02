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

  async function part(start) {
    const end = Math.min(start + partSize, size) - 1;
    const partUrl = splitPack ? new URL(`packs/${razecorpBuild}/${start / partSize}.bin`, url) : url;
    for (let attempt = 0; attempt < 3; attempt++) {
      const controller = new AbortController();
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
        if (attempt === 2) throw new Error(`Не удалось загрузить ${file}. Обновите страницу и попробуйте снова.`, { cause: error });
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error(`Не удалось загрузить ${file}. Получена неполная часть файла.`);
  }

  const first = await part(0);
  if (first instanceof Response) return first;

  let next = first.byteLength;
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(first);
    },
    async pull(controller) {
      if (next >= size) {
        controller.close();
        return;
      }
      try {
        const bytes = await part(next);
        if (cancelled) return;
        next += bytes.byteLength;
        controller.enqueue(bytes);
      } catch (error) {
        if (cancelled) return;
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
    }
  });
  return new Response(stream, {
    headers: {
      "Content-Length": String(size),
      "Content-Type": file.endsWith(".wasm") ? "application/wasm" : "application/octet-stream",
    },
  });
};
