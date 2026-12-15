const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const { documentData, answerQuestion } = vm.runInNewContext(
  ["comparison", "extract", "questions"]
    .map((n) => fs.readFileSync(__dirname + "/../src/" + n + ".js", "utf8"))
    .join("\n") + "\n;({documentData,answerQuestion})",
);
const dataset = (...texts) =>
  texts.map((text, i) =>
    documentData(["Первый", "Второй"][i], [{ label: "Стр. 1", text }]),
  );
const pair = dataset(
  "Цена договора — 246 000 рублей.\nАванс составляет 30%.\nГарантия 1 год с приёмки.",
  "Цена договора — 232 000 рублей.\nАванс составляет 50%.\nГарантия 12 месяцев с отгрузки.",
);
const ask = (q, d = pair) => answerQuestion(q, d);
test("Аванс в деньгах рассчитан по двум строкам каждого договора", () => {
  const a = ask("Сколько нужно внести авансом?");
  assert.equal(a.status, "calculation");
  assert.equal(a.rows[0].amount, 73800);
  assert.equal(a.rows[1].amount, 116000);
  assert.match(a.title, /42\s200/);
  for (const row of a.rows) {
    assert.equal(row.refs.length, 2);
    for (const hit of row.refs)
      assert.equal(hit.quote, pair[row.j].fragments[hit.i].s);
  }
});
test("Сумма договора отдельно от суммы аванса", () =>
  assert.equal(ask("Какая сумма договора?").rows[0].text, "246 000 рублей"));
test("Процент без умножения", () =>
  assert.equal(ask("Какой процент предоплаты?").rows[1].text, "50%"));
test("Разные события не теряются в ответе", () =>
  assert.match(
    ask("С какого момента начинается гарантия?").rows[1].text,
    /отгрузки/,
  ));
test("Ответ по одному документу", () =>
  assert.equal(ask("Какой аванс у Второй?").rows.length, 1));
test("Нет адреса в документах", () =>
  assert.equal(ask("Какой адрес склада?").status, "unknown"));
test("Вне списка полей выводится точная цитата", () =>
  assert.equal(
    ask("Какой адрес склада?", dataset("Адрес склада — Лесная, 7.")).rows[0]
      .refs[0].quote,
    "Адрес склада — Лесная, 7.",
  ));
test("Не придумывать аванс без цены", () =>
  assert.equal(
    ask("Аванс в рублях?", dataset("Предоплата 50%")).status,
    "unknown",
  ));
test("Не считать по конфликтующим значениям", () =>
  assert.equal(
    ask(
      "Размер аванса",
      dataset("Цена договора 100 рублей.\nАванс 20%\nАванс 50%"),
    ).status,
    "unknown",
  ));
test("Не подменять доллары рублями", () =>
  assert.equal(
    ask("Размер аванса", dataset("Сумма 100 USD\nАванс 20%")).status,
    "unknown",
  ));
test("Не придумывать сумму неустойки", () =>
  assert.equal(
    ask("Сколько заплатим за 17 дней просрочки?", dataset("Пеня 0,1%")).status,
    "unknown",
  ));
test("Не выбирать один срок из двух", () =>
  assert.equal(
    ask(
      "Когда начинается гарантия?",
      dataset(
        "Гарантия 12 месяцев с приёмки, но не более 15 месяцев с отгрузки",
      ),
    ).status,
    "unknown",
  ));
