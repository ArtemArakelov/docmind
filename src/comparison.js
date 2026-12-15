"use strict";
// A comparison is only as precise as the source fragments. Keep the text for audit.
function warrantyInfo(quote) {
  const s = norm(quote);
  const events = [
    ...s.matchAll(
      /(?:с момента|со дня|от даты|с даты|после|с)\s+(приемки|отгрузки|поставки|передачи|оплаты|ввода в эксплуатацию)/g,
    ),
  ];
  const periods = [
    ...s.matchAll(/\d+\s*(?:год(?:а)?|лет|мес(?:яц(?:ев|а)?)?|дней)/g),
  ];
  const ambiguous =
    events.length > 1 ||
    periods.length !== 1 ||
    /не (?:более|менее|позднее)|кроме|исключени|либо|или |но не|однако|[.,]\d+\s*(?:год|лет|мес)/.test(
      s,
    );
  const start =
    events.length === 1 && !ambiguous
      ? events[0][1].replace("приемки", "приёмки")
      : "";
  return { start, review: !start, ambiguous };
}
function keyFor(title, hit) {
  const s = norm(hit.value).replace(/\s/g, "");
  if (title !== "Гарантия") return s;
  const m = s.match(/^(\d{1,7})(год|года|лет|мес|месяц|месяца|месяцев)$/);
  const period = m
    ? String(Number(m[1]) * (m[2].startsWith("мес") ? 1 : 12)) + "мес"
    : s;
  return period + "|" + (hit.start || "?");
}
function compareFields(documents) {
  return fields
    .map(([title], k) => {
      const groups = documents.map((d) => d.values[k]);
      // Repetition does not change the value, but all occurrences stay accessible.
      const keys = groups.map((g) =>
        [...new Set(g.map((v) => keyFor(title, v)))].sort(),
      );
      const missing = groups.some((g) => !g.length);
      const multiple = keys.some((arr) => arr.length > 1);
      const review =
        missing || multiple || groups.some((g) => g.some((v) => v.review));
      const changed = new Set(keys.map((a) => JSON.stringify(a))).size > 1;
      const reason = missing
        ? "Нет значения"
        : multiple
          ? "Несколько значений"
          : review
            ? "Проверить вручную"
            : changed
              ? "Различается"
              : "";
      return {
        title,
        groups,
        review,
        changed,
        reason,
        diff: changed || review,
      };
    })
    .filter((r) => r.groups.some((g) => g.length));
}
function summary() {
  return compareFields(docs);
}
function displayValue(v) {
  return v.ambiguous
    ? "Проверить по цитате"
    : v.value + (v.start ? " с " + v.start : "");
}
