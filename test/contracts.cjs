const { chromium } = require("playwright-core");
const fs = require("node:fs"),
  path = require("node:path"),
  { pathToFileURL } = require("node:url"),
  assert = require("node:assert/strict"),
  Excel = require("exceljs");
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 920 } });
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    p.setDefaultTimeout(process.argv[2] ? 210000 : 75000);
    await p.goto(
      process.argv[2] || pathToFileURL(path.resolve("index.html")).href,
    );
    const files = fs
      .readdirSync("examples")
      .filter((x) => /^\d\d-/.test(x))
      .sort();
    async function upload(...ids) {
      if (await p.locator(".doc").count()) {
        await p.click("#empty");
        if (await p.isVisible("#replaceDocs")) await p.click("#replaceDocs");
      }
      await p.setInputFiles(
        "#files",
        ids.map((id) => "examples/" + files[id - 1]),
      );
      await p.waitForFunction(() => !document.querySelector("#add").disabled);
      assert.equal(
        await p.locator(".doc").count(),
        ids.length,
        await p.innerText("#progress"),
      );
      console.log(
        ids.join("/"),
        (await p.innerText("#quick")).replace(/\n/g, " "),
      );
    }
    async function ask(q) {
      await p.fill("#question", q);
      await p.click("#ask button");
      return p.innerText("#answer");
    }
    await upload(1, 2);
    assert.match(await ask("где больше денег"), /480\s000.*Atlas/);
    assert.equal(await p.locator(".better").count(), 3);
    assert.match(await p.innerText("#benefits"), /90\s000/);
    const answer = await ask("Какой аванс у Ритма?");
    assert.ok(/186\s000/.test(answer) && !answer.includes("Atlas"), answer);
    assert.match(await ask("У кого аванс выше 30%?"), /1 из 2/);
    await p.click(".refLink");
    assert.match(await p.innerText("#target"), /40%/);
    await p.click("#close");
    await p.click('[data-ask*="выгоднее"]');
    assert.match(await p.innerText("#answer"), /Быстрее/);
    await p.locator("#benefits").scrollIntoViewIfNeeded();
    if (!process.argv[2])
      await p.locator("#benefits").screenshot({ path: "docs/offers.png" });
    const wait = p.waitForEvent("download");
    await p.click("#export");
    const file = await wait;
    const wb = new Excel.Workbook();
    await wb.xlsx.readFile(await file.path());
    assert.equal(wb.worksheets[1].rowCount, 15);
    assert.match(
      wb.getWorksheet("Для покупателя").getCell("E3").text,
      /90\s000/,
    );
    for (const id of [3, 4, 5, 6]) {
      await upload(1, id);
      assert.equal(await p.locator("#result tbody tr").count(), 7);
      assert.match(
        await p.innerText("#diff"),
        new RegExp("· " + (id === 5 ? 1 : 0) + "$"),
      );
      assert.equal(await p.isVisible("#review"), id === 6);
    }
    await upload(7, 8);
    assert.equal(await p.locator(".better").count(), 0);
    assert.match(await p.innerText("#result"), /20–40%/);
    assert.match(await p.innerText("#diff"), /· 1$/);
    assert.match(await ask("Какой аванс у Линии?"), /Недостаточно/);
    await upload(7, 8, 9);
    assert.match(await ask("У кого аванс выше 30%?"), /1 из 3/);
    assert.match(await p.innerText("#answer"), /09-Bereg/);
    await p.setViewportSize({ width: 375, height: 720 });
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= 375),
    );
    await upload(1, 2, 3, 4, 5, 6, 7, 8);
    assert.equal(await p.locator("tbody tr").count(), 7);
    assert.deepEqual(errors, []);
    console.log("PASS 9 files, 8 comparisons, citations, Excel, mobile");
  } finally {
    await b.close();
  }
})();
