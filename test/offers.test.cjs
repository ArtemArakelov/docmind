const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const { documentData, answerQuestion, compareFields, offerMetrics } =
  vm.runInNewContext(
    ["comparison", "extract", "questions"]
      .map((x) => fs.readFileSync(__dirname + "/../src/" + x + ".js", "utf8"))
      .join("\n") +
      "\n;({documentData,answerQuestion,compareFields,offerMetrics})",
  );
const make = (text, name = "Пример") =>
  documentData(name, [{ text, label: "Стр. 1" }]);
const fixture = ["07-Liniya", "08-Fakel", "09-Bereg"].map((n) =>
  make(
    fs.readFileSync(__dirname + "/../examples/" + n + ".txt", "utf8"),
    n + ".txt",
  ),
);
const pair = ["01-Atlas.pdf", "02-Ritm.pdf"].map((n, i) =>
  make(
    "Цена договора " +
      [480000, 465000][i] +
      " рублей.\nАванс " +
      [20, 40][i] +
      "%\nСрок поставки " +
      [14, 20][i] +
      " рабочих дней после оплаты аванса.",
    n,
  ),
);
const row = (docs, t) => compareFields(docs).find((r) => r.title === t);
test("Разговорное сравнение сумм с цитатами", () => {
  for (const q of ["где больше денег", "У кого денег больше?", "Где дороже?", "Где сумма выше?"]) {
    const a = answerQuestion(q, pair);
    assert.match(a.title, /480\s000.*Atlas/);
    assert.match(a.reason, /15\s000/);
    assert.ok(a.rows.every(r => r.refs.length));
  }
  assert.match(answerQuestion("где меньше денег", pair).title, /465\s000.*Ritm/);
  assert.match(answerQuestion("где больше денег на аванс", pair).rows[1].text, /186\s000/);
});
test("Одинаковые цены, неполные данные и разные валюты", () => {
  const ask = docs => answerQuestion("где больше денег", docs);
  assert.match(ask(fixture.slice(0, 2)).title, /совпадают/);
  assert.match(ask(fixture).title, /108\s000,5.*Bereg/);
  for (const docs of [[pair[0]], [...pair, make("Аванс 20%")], [...pair, make("Сумма 100000 USD")]])
    assert.equal(ask(docs).status, "unknown");
});
for (const term of [
  "Аванс от 20% до 40%",
  "Аванс 20–40%",
  "Аванс 20% - 40%",
  "Аванс до 30%",
  "Аванс не менее 20%",
  "Аванс 20% от стоимости оборудования",
  "Аванс от 20%\nдо 40%",
]) {
  test("Без ложной точности — " + term, () => {
    const docs = [make("Цена договора 100000 рублей.\n" + term)];
    assert.ok(row(docs, "Аванс").review);
    assert.equal(answerQuestion("Какой аванс?", docs).status, "unknown");
  });
}
test("Поставка ограничена разными событиями", () => {
  const r = row(fixture.slice(0, 2), "Срок поставки");
  assert.ok(r.changed && !r.review);
  assert.match(r.groups[1][0].start, /подписания/);
  assert.ok(
    !offerMetrics(compareFields(fixture)).some(
      (m) => m.title === "Срок поставки",
    ),
  );
});
test("Совпадают суммы с разными обозначениями рубля", () => {
  const docs = [
    "100 000 рублей",
    "100000 ₽",
    "100000,00 RUB",
    "100 000 руб.",
  ].map((x) => make("Цена договора " + x));
  assert.ok(!row(docs, "Сумма").diff);
  assert.ok(row([...docs, make("Сумма 100000 USD")], "Сумма").diff);
});
test("Разные дни нельзя ранжировать", () => {
  const docs = ["5 рабочих дней", "6 календарных дней"].map((x) =>
    make("Поставка " + x + " после оплаты."),
  );
  assert.equal(offerMetrics(compareFields(docs)).length, 0);
});
for (const [query, cents] of [
  ["Аванс у Ритма?", 186000],
  ["Сколько аванс у Атласа?", 96000],
  ["Аванс у Ritm", 186000],
]) {
  test(query, () => {
    const r = answerQuestion(query, pair);
    assert.equal(r.rows.length, 1);
    assert.equal(r.rows[0].amount, cents);
  });
}
test("Компания в тексте и округление до копеек", () =>
  assert.equal(
    answerQuestion("Какой аванс у Берега?", fixture).rows[0].amount,
    37800.18,
  ));
test("Неизвестный поставщик", () =>
  assert.equal(
    answerQuestion("Какой аванс у Меридиана?", pair).status,
    "unknown",
  ));
for (const [condition, indices] of [
  ["выше 30%", "1"],
  ["выше 40%", ""],
  ["не менее 40%", "1"],
  ["ниже 40%", "0"],
  ["не выше 20%", "0"],
  [">= 20%", "0,1"],
  ["свыше 39,5%", "1"],
]) {
  test("Порог " + condition, () => {
    const r = answerQuestion("У кого аванс " + condition + "?", pair);
    assert.equal(r.status, "evidence");
    assert.equal(r.rows.map((x) => x.j).join(","), indices);
  });
}
test("Спорные не входят в отфильтрованные", () => {
  const r = answerQuestion("У кого аванс выше 30%?", fixture);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].j, 2);
  assert.match(r.reason, /07-Liniya/);
});
test("Разные победители по цене, авансу и сроку", () => {
  const m = offerMetrics(compareFields(pair));
  assert.equal(m.map((v) => v.winners.join()).join(","), "1,0,0");
  assert.equal(
    m
      .map((v) => v.delta)
      .join(",")
      .replace(/\s/g, ""),
    "15000₽,90000₽,6раб.дн.",
  );
});
test("Не ранжируем гарантии с разными событиями", () =>
  assert.ok(
    !offerMetrics(compareFields(fixture)).some((m) => m.title === "Гарантия"),
  ));
