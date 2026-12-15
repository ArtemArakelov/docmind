const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  vm = require("node:vm");
const { documentData, compareFields } = vm.runInNewContext(
  ["comparison", "extract"]
    .map((n) => fs.readFileSync(__dirname + "/../src/" + n + ".js", "utf8"))
    .join("\n") + "\n;({documentData,compareFields})",
);
// Reproduce the original duration-only comparison on the same extracted values.
// "365 days" is intentionally distinct: the contract has no specific start date.
const pairs = [
  ["1 год", "12 месяцев", false],
  ["2 года", "24 месяца", false],
  ["5 лет", "60 месяцев", false],
  ["1 год", "18 месяцев", true],
  ["12 месяцев", "12 месяцев", false],
  ["365 дней", "1 год", true],
];
test("Сверка с исходным построчным сравнением на шести парах", () => {
  let baseline = 0,
    now = 0;
  for (const [a, b, expected] of pairs) {
    const docs = [a, b].map((s, i) =>
      documentData(String(i), [
        {
          label: "Стр. 1",
          text: "Гарантия составляет " + s + " с даты приёмки.",
        },
      ]),
    );
    const r = compareFields(docs)[0];
    const [left, right] = r.groups.map((g) =>
      g[0].value.toLowerCase().replace(/ё/g, "е").replace(/\s/g, ""),
    );
    const before = left !== right;
    baseline += Number(before === expected);
    now += Number(!r.review && r.changed === expected);
    console.log(
      a,
      "/",
      b,
      "| до",
      before === expected ? "✓" : "×",
      "| после",
      !r.review && r.changed === expected ? "✓" : "×",
    );
  }
  assert.equal(baseline, 3);
  assert.equal(now, 6);
});
