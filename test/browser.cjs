const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");
const Excel = require("exceljs");
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 930 } });
    const errors = [];
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(process.argv[2] ? 210000 : 75000);
    await p.goto(
      process.argv[2] || pathToFileURL(path.resolve("index.html")).href,
      { timeout: 150000 },
    );
    await p.waitForSelector("#answer .calculation");
    assert.match(await p.innerText("#answer"), /42\s200/);
    assert.equal(await p.locator(".refLink").count(), 4);
    if (!process.argv[2]) await p.screenshot({ path: "docs/answer.png" });
    await p.locator(".refLink").first().click();
    assert.match(await p.innerText("#target"), /246/);
    await p.click("#close");
    await p.locator("[data-ask]").last().click();
    assert.match(await p.innerText("#answer"), /Недостаточно/);
    await p.fill("#question", "Какая сумма договора?");
    await p.click("#ask button");
    assert.match(await p.innerText("#answer"), /Сумма по документам/);
    await p.click("#diff");
    assert.equal(await p.locator("#result tr").count(), 5);
    await p.click("#edge");
    assert.match(await p.innerText("#answer"), /отгрузки/);
    assert.equal(await p.locator(".evidenceGrid mark").count(), 2);
    assert.equal(await p.locator("#result tbody tr").count(), 1);
    if (!process.argv[2]) await p.screenshot({ path: "docs/warranty.png" });
    await p.locator(".evidenceGrid button").last().click();
    assert.match(await p.innerText("#target"), /отгрузки/);
    await p.click("#close");
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= 390),
    );
    await p.click("#demo");
    await p.fill("#q", "срок поставки");
    await p.click("#search button");
    assert.equal(await p.locator(".hit").count(), 2);
    await p.setInputFiles("#files", [
      "examples/01-Atlas.pdf",
      "examples/05-Other-start.txt",
      "examples/06-No-warranty.txt",
    ]);
    await p.waitForFunction(() => !document.querySelector("#add").disabled);
    await p.click("#review");
    assert.equal(await p.locator("tbody tr").count(), 1);
    const wait = p.waitForEvent("download");
    await p.click("#export");
    const file = await wait;
    const wb = new Excel.Workbook();
    await wb.xlsx.readFile(await file.path());
    assert.equal(wb.worksheets[0].rowCount, 2);
    assert.match(wb.worksheets[0].getCell("C2").text, /отгрузки/);
    assert.equal(wb.worksheets[0].getCell("E2").text, "Нет значения");
    assert.equal(wb.worksheets[1].rowCount, 3);
    await p.click("#empty");
    await p.click("#stay");
    assert.equal(await p.locator(".doc").count(), 3);
    await p.click("#edge");
    await p.click("#replaceDocs");
    for (const width of [390, 1200]) {
      await p.setViewportSize({ width, height: 650 });
      for (const [id, target] of [
        ["demo", "#answer h2"],
        ["edge", ".evidenceGrid mark"],
        ["demo", "#answer h2"],
      ]) {
        await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await p.click("#" + id);
        const box = await p.locator(target).first().boundingBox();
        assert.ok(
          box && box.y >= 0 && box.y + box.height < 650,
          id + " result off screen",
        );
        assert.equal(await p.getAttribute("#" + id, "aria-pressed"), "true");
        assert.ok(await p.isVisible("#notice"));
      }
      await p.click("#empty");
      assert.equal(await p.locator(".doc").count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log("Browser checks passed");
  } finally {
    await b.close();
  }
})();
