const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { documentData, compareFields } = vm.runInNewContext(
  ["comparison", "extract"]
    .map((n) => fs.readFileSync(__dirname + "/../src/" + n + ".js", "utf8"))
    .join("\n") + "\n;({documentData,compareFields})",
);
const compare = (a, b) =>
  compareFields(
    [a, b].map((text) => documentData("Условия", [{ text, label: "1" }])),
  )[0];
const base = "Гарантия составляет 1 год с даты приёмки.";
test("1 год и 12 месяцев", () =>
  assert.equal(compare(base, "Гарантия 12 месяцев с приёмки.").diff, false));
test("разные события при равных сроках", () => {
  const r = compare(base, base.replace("приёмки", "отгрузки"));
  assert.ok(r.changed && !r.review);
});
test("два ограничения в одной фразе", () => {
  const r = compare(
    base,
    "Гарантия 12 месяцев с приёмки, но не более 15 месяцев с отгрузки.",
  );
  assert.ok(r.review && r.groups[1][0].ambiguous);
});
test("повтор не меняет сравнение и обе цитаты сохранены", () => {
  const r = compare("Аванс 20%", "Аванс 20%\nАванс 20%");
  assert.equal(r.diff, false);
  assert.equal(r.groups[1].length, 2);
});
test("перенос срока и события", () => {
  const r = compare(base, "Гарантия составляет\n12 месяцев\nс даты приёмки.");
  assert.equal(r.diff, false);
  assert.equal(r.groups[1][0].end, 2);
});
test("нет точки отсчёта", () =>
  assert.ok(compare(base, "Гарантия 12 месяцев.").review));
test("отсутствие значения требует проверки", () =>
  assert.ok(compare(base, "Предмет договора").review));
test("две разные гарантии", () =>
  assert.ok(
    compare(base, base + "\nГарантия на детали 3 года с даты поставки.").review,
  ));
test("разные сроки при одном событии", () =>
  assert.ok(compare(base, "Гарантия 18 месяцев с приёмки").changed));
test("не склеивает разные страницы", () =>
  assert.equal(
    documentData("тест", [
      { text: "Гарантия составляет" },
      { text: "12 месяцев" },
    ]).values[3].length,
    0,
  ));
