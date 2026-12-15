let ocrPromise, unitReader;
const bytes64 = (s) => {
  const b = atob(s),
    a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a;
};
async function ocrEngine(single = false) {
  await loadResources("resources");
  if (single && unitReader) return unitReader;
  if (!ocrPromise || single) {
    const script = URL.createObjectURL(
      new Blob([bytes64(DocResources.OCRJS)], { type: "text/javascript" }),
    );
    const langs = [{ code: "rus", data: bytes64(DocResources.RUS) }];
    if (!single) langs.push({ code: "eng", data: bytes64(DocResources.ENG) });
    const ready = Tesseract.createWorker(langs, 1, {
      workerPath: script,
      workerBlobURL: false,
      cacheMethod: "none",
      errorHandler: (e) => console.warn(e),
    }).catch((e) => {
      if (single) unitReader = null;
      else ocrPromise = null;
      throw e;
    });
    if (single) {
      unitReader = ready;
      return ready;
    }
    ocrPromise = ready;
  }
  return ocrPromise;
}
async function scanCanvas(canvas, table = true) {
  const worker = await ocrEngine();
  await worker.setParameters({
    tessedit_pageseg_mode: table ? "6" : "3",
    preserve_interword_spaces: "1",
  });
  const { data } = await worker.recognize(
    canvas,
    {},
    { text: true, blocks: true },
  );
  if (!data.text.trim())
    throw Error("Не удалось найти текст. Попробуйте более чёткий снимок.");
  if (!table) return data.text;
  const words = data.blocks
    .flatMap((b) =>
      b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)),
    )
    .filter((w) => w.text.trim());
  const lines = [];
  for (const w of words.sort((a, b) => a.bbox.y0 - b.bbox.y0)) {
    const { x0, y0, x1, y1 } = w.bbox,
      cy = (y0 + y1) / 2;
    const l = lines.find(
      (r) => Math.abs(r.cy - cy) < Math.max(7, (y1 - y0) * 0.62),
    );
    if (l) l.items.push(w);
    else lines.push({ cy, items: [w] });
  }
  const result = lines
    .map((l) => {
      let row = [],
        right = 0;
      for (const w of l.items.sort((a, b) => a.bbox.x0 - b.bbox.x0)) {
        const { x0, y0, x1, y1 } = w.bbox;
        if (!row.length || x0 - right > Math.max(14, (y1 - y0) * 1.3))
          row.push(w.text);
        else row[row.length - 1] += " " + w.text;
        right = x1;
      }
      return row.join("\t");
    })
    .join("\n");
  if (result && /\t(?:wt|wr|ut|шг|шт\.)\s*$/im.test(result)) {
    const ru = await ocrEngine(true);
    await ru.setParameters({ tessedit_pageseg_mode: "6" });
    const extra = (await ru.recognize(canvas)).data.text.trim().split("\n");
    const primary = result.split("\n");
    if (primary.length === extra.length)
      return primary
        .map((row, i) => {
          const suffix = extra[i].match(/\s(шт|уп|кг|м)\.?\s*$/i);
          return suffix
            ? row.replace(/\t(?:wt|wr|ut|шг|шт\.)\s*$/i, "\t" + suffix[1])
            : row;
        })
        .join("\n");
  }
  return result || data.text;
}
async function photo(data, table = true) {
  const image = await createImageBitmap(new Blob([data]));
  const c = document.createElement("canvas"),
    s = Math.min(2, 2400 / Math.max(image.width, image.height));
  c.width = Math.round(image.width * s);
  c.height = Math.round(image.height * s);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(image, 0, 0, c.width, c.height);
  image.close();
  return scanCanvas(c, table);
}
async function scanPage(page, table = true) {
  const size = page.getViewport({ scale: 1 }),
    vp = page.getViewport({
      scale: Math.min(3, 2600 / Math.max(size.width, size.height)),
    });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp })
    .promise;
  return scanCanvas(canvas, table);
}
