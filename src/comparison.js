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
function moneyParts(value) {
  const parsed = norm(value)
    .replace(/\s/g, "")
    .match(/^(\d+(?:[.,]\d{1,2})?)(₽|руб(?:ль|ля|лей)?\.?|rub|usd|eur)$/);
  if (!parsed) return null;
  const currency = /^(usd|eur)$/.test(parsed[2]) ? parsed[2] : "rub";
  const [whole, fraction = ""] = parsed[1].split(/[.,]/);
  const cents = Number(whole + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? { currency, cents } : null;
}
function advanceInfo(text, value) {
  const s = norm(text);
  const range = s.match(
    /(\d+(?:[.,]\d+)?)\s*%?\s*(?:до|[-–—])\s*(\d+(?:[.,]\d+)?)\s*%/,
  );
  const rate = Number(value.replace(/\s|%/g, "").replace(",", "."));
  const unsure =
    !!range ||
    rate > 100 ||
    /от\s+\d|до\s+\d|не (?:менее|более|ниже|превыш|предусмотр)|миним|максим|отдельн|этап|транш|за единиц|возможно|частями|остатка|доставки|монтажа|по согласован|либо|в пределах|ориентир|аванс[а-я]*\s+не\s|без ндс|(?:от|из)\s+(?:стоимости|цены|суммы)\s+(?!договора|контракта|заказа|сделки)|от\s+(?!суммы|цены|стоимости|общей|полной)|\d\s*%.*\d\s*%/.test(
      s,
    );
  return {
    rate,
    review: unsure,
    ambiguous: unsure,
    range: range ? range[1] + "–" + range[2] + "%" : null,
  };
}
function deliveryInfo(text, value) {
  if (/^\d\d\.\d\d\.\d{4}$/.test(value)) return { start: "", absolute: true };
  const events = [
    ...norm(text).matchAll(
      /(?:с момента|со дня|от даты|с даты|после|с)\s+((?:получения |поступления |перечисления |внесения |полной |частичной )?(?:оплаты(?: аванса| счета| товара)?|аванса|предоплаты|заявки|заказа|платежа|подписания(?: договора| контракта| акта| спецификации)?|заключения договора|согласования спецификации))/g,
    ),
  ];
  const uncertain =
    events.length > 1 ||
    /либо|или |но не|не более|не менее|от \d+ до|\d+\s*[-–—]\s*\d+/.test(
      norm(text),
    );
  return {
    start: events.length === 1 && !uncertain ? events[0][1] : "",
    ambiguous: uncertain,
    review: uncertain || events.length !== 1,
  };
}
function keyFor(title, hit) {
  const s = norm(hit.value).replace(/\s/g, "");
  if (title === "Сумма") {
    const m = moneyParts(s);
    if (m) return m.currency + "|" + m.cents;
  }
  if (title === "Срок поставки") return s + "|" + (hit.start || "?");
  if (title === "Аванс") return hit.range || String(hit.rate);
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
  if (v.range) return v.range + " · диапазон";
  return v.ambiguous
    ? "Проверить по цитате"
    : v.value + (v.start ? " с " + v.start : "");
}
// Compare buyer-facing criteria only when all documents share a meaningful basis.
function advanceCents(price, rate) {
  const money = moneyParts(price.value);
  if (
    price.review ||
    rate.review ||
    money?.currency !== "rub" ||
    !(money.cents > 0) ||
    !(rate.rate >= 0 && rate.rate <= 100)
  )
    return null;
  return Number(
    (BigInt(money.cents) * BigInt(Math.round(rate.rate * 100)) + 5000n) /
      10000n,
  );
}
function offerMetrics(rows) {
  const out = [];
  const get = (title) => rows.find((r) => r.title === title);
  const money = (n) =>
    new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(
      n / 100,
    ) + " ₽";
  function add(title, label, units, format, preferLarge = false) {
    const r = get(title);
    if (!r || r.review || r.groups.length < 2) return;
    const numbers = r.groups.map(([h], j) => units(h, j));
    if (!numbers.every(Number.isFinite)) return;
    const min = Math.min(...numbers),
      max = Math.max(...numbers);
    const winners = numbers.flatMap((n, i) =>
      n === (preferLarge ? max : min) ? [i] : [],
    );
    out.push({
      title,
      label,
      values: numbers.map(format),
      winners,
      tie: min === max,
      delta: format(max - min),
    });
  }
  add(
    "Сумма",
    "Ниже цена",
    (h) => {
      const m = moneyParts(h.value);
      return m?.currency === "rub" ? m.cents : null;
    },
    money,
  );
  const price = get("Сумма");
  if (price && !price.review)
    add(
      "Аванс",
      "Меньше аванс",
      (h, j) => advanceCents(price.groups[j][0], h),
      money,
    );
  const delivery = get("Срок поставки");
  if (delivery && !delivery.review) {
    const parts = delivery.groups.map(([h]) =>
      norm(h.value).match(
        /^(\d+)\s*(рабоч|календар)?[а-я]*\s*(?:дней|день|дня)$/,
      ),
    );
    const unit = parts[0]?.[2];
    if (
      parts.every((m) => m && m[2] === unit) &&
      new Set(delivery.groups.map(([h]) => h.start)).size === 1
    )
      add(
        "Срок поставки",
        "Быстрее поставка",
        (_, j) => Number(parts[j][1]),
        (n) =>
          n + (unit === "рабоч" ? " раб. дн." : unit ? " кал. дн." : " дн."),
      );
  }
  const warranty = get("Гарантия");
  if (
    warranty &&
    !warranty.review &&
    new Set(warranty.groups.map(([h]) => h.start)).size === 1
  ) {
    add(
      "Гарантия",
      "Дольше гарантия",
      (h) => {
        const m = keyFor("Гарантия", h).match(/^(\d+)мес\|/);
        return m ? Number(m[1]) : null;
      },
      (n) => n + " мес.",
      true,
    );
  }
  return out;
}
