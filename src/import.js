// The demo, text comparison and spreadsheet export need no PDF or OCR binaries.
const DocResources = {}, resourcesReady = {};
async function ensureVendor() {
  if (
    typeof ExcelJS !== "undefined" &&
    typeof JSZip !== "undefined" &&
    typeof Tesseract !== "undefined"
  )
    return;
  const vendor = document.querySelector('script[src="assets/vendor.js"]');
  if (!vendor) throw Error("Не найдены библиотеки. Обновите страницу.");
  notifyUser("Загружаем модули для работы с файлами…");
  await new Promise((resolve, reject) => {
    const timer = setTimeout(failed, 120000);
    function failed() {
      clearTimeout(timer);
      reject(
        Error("Модули не загрузились. Обновите страницу и повторите попытку."),
      );
    }
    vendor.addEventListener(
      "load",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
    vendor.addEventListener("error", failed, { once: true });
  });
}
function loadResources(kind) {
  if (kind === "pdf" ? DocResources.PDF : DocResources.OCRJS) return;
  if (resourcesReady[kind]) return resourcesReady[kind];
  message(kind === "pdf" ? "Загружаем модуль PDF…" : "Загружаем модуль распознавания сканов…");
  resourcesReady[kind] = new Promise((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = "assets/" + kind + ".js?v=2";
    const timer = setTimeout(failed, 180000);
    tag.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    function failed() {
      clearTimeout(timer);
      resourcesReady[kind] = null;
      tag.remove();
      reject(
        Error(
          "Не удалось загрузить модули. Проверьте соединение или распакуйте весь архив приложения.",
        ),
      );
    }
    tag.onerror = failed;
    document.head.appendChild(tag);
  });
  return resourcesReady[kind];
}
async function pdfPages(bytes) {
  if (!pdf) {
    const uri = (s) =>
      URL.createObjectURL(new Blob([bytes64(s)], { type: "text/javascript" }));
    pdf = await import(uri(DocResources.PDF));
    pdf.GlobalWorkerOptions.workerSrc = uri(DocResources.WORKER);
  }
  const doc = await pdf.getDocument({
      data: new Uint8Array(bytes),
      isEvalSupported: false,
      useSystemFonts: true,
    }).promise,
    pages = [];
  try {
    if (doc.numPages > 120) throw Error("Лимит PDF — 120 страниц.");
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i),
        items = (await p.getTextContent()).items,
        lines = [];
      for (const v of items) {
        if (!v.str.trim()) continue;
        const y = v.transform[5],
          last = lines.at(-1);
        if (last && Math.abs(last.y - y) < 3) last.s += " " + v.str.trim();
        else lines.push({ y, s: v.str.trim() });
      }
      if (!lines.length)
        message("Распознаём страницу " + i + " из " + doc.numPages + "…");
      pages.push({
        label: "Стр. " + i + (lines.length ? "" : " · OCR"),
        text: lines.length
          ? lines.map((x) => x.s).join("\n")
          : await scanPage(p, false),
      });
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}
async function readFile(file) {
  if (file.size > 35 * 1024 * 1024)
    throw Error("Размер файла превышает 35 МБ.");
  const data = await file.arrayBuffer(),
    n = file.name;
  if (!/\.(csv|txt)$/i.test(n)) await ensureVendor();
  if (/\.pdf$/i.test(n)) await loadResources("pdf");
  if (/\.pdf$/i.test(n)) return pdfPages(data);
  if (/\.(jpg|jpeg|webp|png)$/i.test(n))
    return [{ label: "Фото · OCR", text: await photo(data, false) }];
  if (/\.docx$/i.test(n)) {
    const zip = await JSZip.loadAsync(data),
      xml = await zip.file("word/document.xml").async("text");
    const dom = new DOMParser().parseFromString(xml, "application/xml");
    return [
      {
        label: "Основной текст",
        text: [...dom.getElementsByTagNameNS("*", "p")]
          .map((p) =>
            [...p.getElementsByTagNameNS("*", "t")]
              .map((t) => t.textContent)
              .join(""),
          )
          .join("\n"),
      },
    ];
  }
  if (/\.xlsx$/i.test(n)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(data);
    return wb.worksheets.map((ws) => {
      const a = [];
      ws.eachRow((row) => {
        let cells = [];
        row.eachCell((c) => cells.push(c.text));
        a.push(cells.join(" "));
      });
      return { label: "Лист " + ws.name, text: a.join("\n") };
    });
  }
  if (!/\.(csv|txt)$/i.test(n)) throw Error("Неподдерживаемый тип файла.");
  let text = new TextDecoder().decode(data);
  if (text.includes("\ufffd"))
    text = new TextDecoder("windows-1251").decode(data);
  return [{ label: "Текст", text }];
}
async function load(files) {
  if (loading) return;
  loading = true;
  for (const id of ["empty", "paste", "demo", "edge"]) $(id).disabled = true;
  $("add").disabled = true;
  const failures = [];
  try {
    for (const f of files) {
      message("Читаем " + f.name + "…");
      try {
        addDoc(documentData(f.name, await readFile(f)));
      } catch (e) {
        failures.push(f.name + " — " + e.message);
      }
    }
  } finally {
    message(failures.join("\n"));
    loading = false;
    for (const id of ["empty", "paste", "demo", "edge"]) $(id).disabled = false;
    $("empty").disabled = !docs.length;
    if (failures.length) $("progress").scrollIntoView({ block: "center" });
    $("add").disabled = false;
  }
}
