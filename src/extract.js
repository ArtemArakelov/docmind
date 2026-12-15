const norm = (v) =>
  v.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
const fields = [
  [
    "Сумма",
    /(?:стоимость|общая цена|сумма|итого|цена (?:договора|контракта)|цена(?=\s*[:—-]?\s*\d))[^.\n]{0,40}?(\d[\d \u00a0\u202f]*(?:[.,]\d{1,2})?\s*(?:₽|руб(?:лей|ля|ль)?|RUB|USD|EUR))/i,
  ],
  [
    "Аванс",
    /(?:предоплат[а-я]*|аванс[а-я]*)[^.\n]{0,38}?(\d+(?:[.,]\d+)?\s*%)/i,
  ],
  [
    "Срок поставки",
    /(?:поставк[а-я]*|поставить|отгрузк[а-я]*|доставк[а-я]*)[^.\n]{0,50}?(\d+\s*(?:рабочих|календарных|рабочий|календарный|рабочие|календарные)?\s*(?:дней|день|дня|недели|недель|месяцев|месяца|месяц)|\d{2}\.\d{2}\.\d{4})/i,
  ],
  [
    "Гарантия",
    /гаранти[а-я]*[^.\n]{0,48}?(\d+\s*(?:год[а]?|лет|мес(?:яц(?:ев|а)?)?|дней))/i,
  ],
  [
    "Неустойка",
    /(?:неустойк[а-я]*|штраф[а-я]*|пен[ия])[^\n]{0,50}?(\d+(?:[.,]\d+)?\s*%)/i,
  ],
  [
    "Срок действия",
    /(?:действует до|действител[а-я]* до|срок действия[^.\n]{0,25}?)(?:\s|:)*(\d{2}\.\d{2}\.\d{4})/i,
  ],
  [
    "НДС",
    /(?:[Бб]ез\s+(НДС)|(?:НДС)\s*(?:включ[её]н\s*)?[:—-]?\s*(\d+(?:[.,]\d+)?\s*%))/i,
  ],
];

function documentData(name, pages, demo = false) {
  const fragments = [];
  pages.forEach(({ label, text }, page) => {
    const lines = text
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    lines.forEach((s, i) => fragments.push({ s, label, page, i }));
  });
  if (!fragments.length) throw Error("Нет читаемого текста.");
  if (
    fragments.length > 100000 ||
    pages.reduce((n, p) => n + p.text.length, 0) > 5000000
  )
    throw Error("Сократите документ до 100 000 строк и 5 млн символов.");
  const values = fields.map(([title, reg]) => {
    const hits = [];
    fragments.forEach(({ s }, i) => {
      let end = i;
      if (
        (title === "Гарантия" && /гаранти/i.test(s)) ||
        (title === "Срок поставки" &&
          /поставк|поставить|отгрузк|доставк/i.test(s)) ||
        (title === "Аванс" && /аванс|предоплат/i.test(s))
      ) {
        // Only attach a direct continuation on the same page. Never join separate clauses.
        for (let n = 1; n <= 2; n++) {
          const next = fragments[i + n];
          if (
            !next ||
            next.page !== fragments[i].page ||
            /[.!?]$/.test(s) ||
            !/^(?:[—:-]?\s*\d+\s*(?:год|лет|мес|дней|рабоч|календар|%)|с |со дня |после |но не |не более |до \d+\s*%)/i.test(
              next.s,
            )
          )
            break;
          s += " " + next.s;
          end = i + n;
        }
      }
      for (const m of s.matchAll(new RegExp(reg, "gi"))) {
        const value = title === "НДС" ? m[2] || "без НДС" : m[1];
        hits.push({
          value: value.trim(),
          i,
          end,
          quote: s,
          ...(title === "Гарантия" ? warrantyInfo(s) : {}),
          ...(title === "Аванс" ? advanceInfo(s, value) : {}),
          ...(title === "Срок поставки" ? deliveryInfo(s, value) : {}),
          ...(title === "Сумма" &&
          /за единиц|ориентировоч|не более|не менее|стоимость (?:монтажа|доставки)|от \d+ до|за штуку/i.test(
            s,
          )
            ? { review: true }
            : {}),
        });
      }
    });
    return hits;
  });
  return { name, pages, fragments, values, demo };
}
