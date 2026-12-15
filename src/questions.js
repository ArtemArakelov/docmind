"use strict";
// A small nearest-neighbour classifier over character trigrams. Each class
// chooses a retrieval strategy, never a factual answer.
const questionExamples = {
  advance: [
    "какой размер аванса",
    "какова предоплата",
    "авансовый платеж",
    "какую сумму нужно заплатить заранее",
    "сколько нужно внести до поставки",
    "сумма предоплаты",
    "сколько платить вперед",
    "сколько денег нужно в начале",
    "первоначальный взнос",
    "сколько составит аванс",
    "авансом",
  ],
  price: [
    "кто дешевле",
    "цена договора",
    "сколько стоит заказ",
    "стоимость товара",
    "общая сумма контракта",
    "где дороже",
    "цены",
    "разница в цене",
    "стоимость договора",
  ],
  delivery: [
    "срок поставки",
    "как быстро доставят товар",
    "когда отгрузят",
    "через сколько дней привезут",
    "кто быстрее поставит",
    "сколько ждать поставку",
    "условия доставки",
    "время доставки",
  ],
  warranty: [
    "какой срок гарантии",
    "с какого момента действует гарантия",
    "где гарантия дольше",
    "когда начинается гарантийный срок",
    "гарантийные условия",
    "гарантия на оборудование",
  ],
  penalty: [
    "какая неустойка за просрочку",
    "размер штрафа",
    "процент пени",
    "санкции за задержку",
    "пеня за день",
    "штрафные санкции",
  ],
  expiry: [
    "до какого числа действует договор",
    "срок действия контракта",
    "когда истекает договор",
    "дата окончания договора",
    "когда заканчивается договор",
  ],
  vat: ["ставка ндс", "включен ли ндс", "налог на добавленную стоимость"],
};
function grams(s) {
  const out = new Set();
  const words = norm(s).match(/[а-яa-z]+/g) || [];
  for (const word of words) {
    if (
      word.length < 3 ||
      /^(кто|где|что|как|како[йяе]|или|для|при|чем|кому|кого|какая|меньше|больше|есть|договор[аеу]?|сколько|уже|рублях|рублей)$/.test(
        word,
      )
    )
      continue;
    const w = " " + word;
    for (let i = 0; i < w.length - 2; i++) out.add(w.slice(i, i + 3));
  }
  return out;
}
function similarity(a, b) {
  let same = 0;
  for (const x of a) if (b.has(x)) same++;
  return same / Math.sqrt(a.size * b.size || 1);
}
const samples = Object.entries(questionExamples).flatMap(([key, examples]) =>
  examples.map((s) => ({ key, features: grams(s) })),
);
function classifyQuestion(s) {
  if (/аванс|предоплат|первоначальн.+взнос/.test(s)) return "advance";
  if (/сумм[ауые] (договора|контракта)|общая стоимость|дешевле|дороже/.test(s))
    return "price";
  if (/привезут|доставят/.test(s)) return "delivery";
  if (/ндс/.test(s)) return "vat";
  const features = grams(s);
  let score = 0,
    kind = null;
  for (const item of samples) {
    const x = similarity(features, item.features);
    if (x > score) {
      score = x;
      kind = item.key;
    }
  }
  return score >= 0.5 ? kind : null;
}
const rubles = (n) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(n) + " ₽";
// Match the exact supplier or a common inflected form, including transliterated filenames.
function partyTokens(s) {
  const rus = "абвгдежзийклмнопрстуфхцчшщъыьэюя";
  const latin =
    "a b v g d e zh z i y k l m n o p r s t u f h ts ch sh sch _ y _ e yu ya".split(
      " ",
    );
  return (
    norm(s)
      .replace(/[а-я]/g, (c) => latin[rus.indexOf(c)].replace("_", ""))
      .match(/[a-z0-9]+/g) || []
  );
}
function partyNames(d) {
  const names = [
    d.name
      .split(" · ")[0]
      .replace(/^\d+[-_]/, "")
      .replace(/\.[a-z]+$/i, ""),
  ];
  for (const { s } of d.fragments.slice(0, 40)) {
    const found = s.match(
      /(?:поставщик|исполнитель|продавец|подрядчик)\s*[:—-]?\s*(?:(?:ООО|АО|ПАО)\s*)?[«"“]([^»"”]{2,60})[»"”]/i,
    );
    if (found) names.push(found[1]);
  }
  return names.map(partyTokens).filter((words) => words.join("").length >= 3);
}
function resolveScope(q, documents) {
  const tokens = partyTokens(q);
  const all = documents.map((d, j) => ({ d, j }));
  const selected = all.filter(({ d }) =>
    partyNames(d).some((words) =>
      tokens.some((_, i) =>
        words.every((word, k) => {
          const t = tokens[i + k];
          return (
            t === word ||
            (!!t &&
              word.length >= 3 &&
              ["a", "u", "e", "om", "ya", "y", "i", "oy"].some(
                (end) =>
                  t === word + end ||
                  (/[ay]$/.test(word) && t === word.slice(0, -1) + end),
              ))
          );
        }),
      ),
    ),
  );
  if (selected.length) return selected;
  if (
    /(?:^|\s)у\s+(?!(?:кого|какого|какой|каких|каких-либо|поставщиков|обоих|всех|них|нас|кого-то)(?:\s|[?.,!]|$))[а-яa-z«"]|(?:компании|поставщика|фирмы)\s+[«"]/i.test(
      q,
    )
  )
    return [];
  return all;
}
function threshold(q) {
  const match = q.match(
    /(не выше|не ниже|не более|не менее|не больше|не меньше|выше|ниже|более|менее|больше|меньше|свыше|превышает|равен|от|до|>=|<=|>|<|=|≥|≤)\s*(\d+(?:[.,]\d+)?)\s*(%|процент[а-я]*)/,
  );
  if (!match) return null;
  const v = Number(match[2].replace(",", "."));
  const op = match[1];
  const test = ["не выше", "не больше", "не более", "<=", "≤"].includes(op)
    ? (x) => x <= v
    : ["не ниже", "не меньше", "не менее", "от", ">=", "≥"].includes(op)
      ? (x) => x >= v
      : ["выше", "более", "больше", "свыше", "превышает", ">"].includes(op)
        ? (x) => x > v
        : ["равен", "="].includes(op)
          ? (x) => x === v
          : (x) => x < v;
  return { label: match[0], test };
}
function answerQuestion(question, documents) {
  const q = norm(question);
  const unknown = (
    reason = "В загруженных документах не найдено достаточно подтверждений.",
    rows = [],
  ) => ({ status: "unknown", title: "Недостаточно данных", reason, rows });
  if (!q || !documents.length)
    return unknown("Добавьте документы и задайте вопрос.");
  const selected = resolveScope(q, documents);
  if (!selected.length)
    return unknown(
      "Не удалось определить поставщика. Укажите название из документа или имя файла.",
    );
  if (/выгодн|лучше|лучший|предпочтительн|кого выбрать/.test(q)) {
    const metrics = offerMetrics(compareFields(selected.map((x) => x.d)));
    if (!metrics.length)
      return unknown(
        "Нужны хотя бы два предложения с сопоставимыми условиями.",
      );
    return {
      status: "evidence",
      title: "Сравнение для покупателя",
      reason:
        "Цена, аванс, поставка и гарантия сравниваются отдельно. Проверьте комплектность и условия по цитатам.",
      rows: selected.map(({ d, j }, idx) => {
        const wins = metrics.filter((m) => !m.tie && m.winners.includes(idx));
        return {
          j,
          name: d.name,
          text:
            wins.map((m) => m.label + " · " + m.values[idx]).join(" / ") ||
            "Нет преимущества по сопоставимым полям",
          refs: metrics.flatMap((m) =>
            d.values[fields.findIndex(([title]) => title === m.title)].map(
              (h) => ({ ...h, label: d.fragments[h.i].label }),
            ),
          ),
        };
      }),
    };
  }
  const rankPrice =
    !/аванс|предоплат|заранее|вперед|начал|взнос|штраф|пен[ия]|неустойк|ндс|прибыл|заработ|эконом|остаток|скидк|процент|%/.test(q) &&
    /дороже|дешевле|(?:больше|меньше|выше|ниже) (?:всего )?(?:денег|сумма|цена|стоимость)|(?:денег|сумма|цена|стоимость)(?: договора| контракта)? (?:больше|меньше|выше|ниже)|(?:максимальная|минимальная|самая большая|самая маленькая) (?:сумма|цена|стоимость)/.test(q);
  const kind = rankPrice ? "price" : classifyQuestion(q);
  const index = [
    "price",
    "advance",
    "delivery",
    "warranty",
    "penalty",
    "expiry",
    "vat",
  ].indexOf(kind);
  const ref = (d, h) => ({ ...h, label: d.fragments[h.i].label });
  // Arbitrary questions outside the known fields return verbatim passages only.
  function retrieve() {
    const stop =
      /^(кто|что|како[ейя]|какая|какие|сколько|когда|где|указан[оаы]?|каком|входит|договор[аеу]?|какую|есть|будет|кому|для|чего|должен|должна|между|каких|каким|этот|этом)$/;
    const terms = [
      ...new Set(
        (q.match(/[а-яa-z0-9]{3,}/g) || [])
          .filter((w) => !stop.test(w))
          .map((w) => w.slice(0, w.length > 5 ? w.length - 2 : w.length)),
      ),
    ];
    if (!terms.length) return unknown();
    const rows = [];
    for (const { d, j } of selected) {
      const refs = [];
      for (const [i, f] of d.fragments.entries()) {
        const s = norm(f.s);
        if (terms.every((t) => s.includes(t)))
          refs.push({ quote: f.s, label: f.label, i, end: i });
        if (refs.length === 3) break;
      }
      if (refs.length)
        rows.push({ j, name: d.name, refs, text: "Совпадения в тексте" });
    }
    return rows.length
      ? {
          status: "quotes",
          title: "Найдены фрагменты",
          reason: "Это совпадения по словам. Проверьте ответ в контексте.",
          rows,
        }
      : unknown();
  }
  if (
    index < 0 ||
    /адрес|телефон|директор|реквизит|подписа[лн]|почт|фамили|страхов|суд|банк|контакт|почему|обязан|уведом|расторж|компенсац|причин|продл|возврат|порядок|штраф за отказ|кто платит|кто оплач|куда |счет|рассроч|кто несет|без аванса|когда (?:нужно |надо )?(?:внести|платить|оплатить)|срок (?:оплаты|аванс|предоплат)/.test(
      q,
    )
  )
    return retrieve();
  if (
    /(?:аванс|предоплат)/.test(q) &&
    /гаранти|неустойк|поставк[аи] и|ндс|штраф|срок поставки/.test(q)
  )
    return unknown(
      "В запросе несколько условий. Задайте их по отдельности, чтобы проверить источники каждого значения.",
    );
  const limit = kind === "advance" && threshold(q);
  if (limit && (q.match(/\d+(?:[.,]\d+)?/g) || []).length !== 1)
    return unknown("Укажите один процентный порог за раз.");
  if (
    !limit &&
    /(?:более|менее|свыше|ниже|выше|от |до |больше|меньше)\s*\d|(?:\d+|два|тр[ие])\s*(?:дн|лет|год|месяц|%)/.test(
      q,
    )
  )
    return unknown(
      "Для такого условия нужен отдельный расчёт. Проверьте формулировку по источнику.",
    );
  const needMoney =
    kind === "advance" && !limit && !/процент|дол[яю]|ставк|%/.test(q);
  const target = fields[index][0];
  const rows = selected.map(({ d, j }) => {
    const hits = d.values[index];
    const prices = needMoney ? d.values[0] : [];
    const refs = [...prices, ...hits].map((h) => ref(d, h));
    const row = { name: d.name, j, refs, text: "Не найдено" };
    const one = (list, title) =>
      new Set(list.map((v) => keyFor(title, v))).size === 1;
    if (!hits.length || (needMoney && !prices.length)) return row;
    if (
      !one(hits, target) ||
      hits.some((h) => h.review) ||
      (needMoney && (!one(prices, "Сумма") || prices.some((v) => v.review)))
    )
      return { ...row, text: "Требуется сверка" };
    const h = hits[0];
    if (!needMoney)
      return { ...row, text: displayValue(h), ok: true, rate: h.rate };
    const price = prices[0];
    const cents = advanceCents(price, h);
    if (cents === null) return { ...row, text: "Проверьте базу расчёта" };
    const amount = cents / 100;
    return {
      ...row,
      ok: true,
      amount,
      text: rubles(amount),
      formula: rubles(moneyParts(price.value).cents / 100) + " × " + h.value,
    };
  });
  if (limit) {
    const good = rows.filter((r) => r.ok && limit.test(r.rate));
    const check = rows.filter((r) => !r.ok);
    if (check.length === rows.length)
      return unknown(
        "Не удалось однозначно определить проценты аванса.",
        check,
      );
    return {
      status: "evidence",
      title:
        "Аванс " +
        limit.label +
        " · найдено " +
        good.length +
        " из " +
        rows.length,
      reason:
        (good.length
          ? good.map((r) => r.name).join(", ")
          : "Среди проверенных условий совпадений нет.") +
        (check.length
          ? " Требуют проверки — " + check.map((r) => r.name).join(", ")
          : ""),
      rows: good,
    };
  }
  if (rows.some((r) => !r.ok))
    return unknown(
      "Не все значения однозначны. Проверьте отмеченные документы перед сравнением.",
      rows,
    );
  if (rankPrice) {
    if (rows.length < 2)
      return unknown("Для сравнения сумм нужны хотя бы два договора.", rows);
    const amounts = selected.map(({ d }) => moneyParts(d.values[0][0].value));
    if (amounts.some((m) => !m || m.currency !== amounts[0].currency))
      return unknown("Для сравнения нужны суммы в одной валюте.", rows);
    const cents = amounts.map((m) => m.cents);
    const low = Math.min(...cents), high = Math.max(...cents);
    const smaller = /меньше|дешевле|ниже|минимальная|самая маленькая/.test(q);
    const best = smaller ? low : high;
    const names = rows.filter((_, i) => cents[i] === best).map((r) => r.name);
    const format = (n) => (n / 100).toLocaleString("ru-RU") + " " +
      (amounts[0].currency === "rub" ? "₽" : amounts[0].currency.toUpperCase());
    return {
      status: "calculation",
      title: low === high ? "Суммы договоров совпадают — " + format(low)
        : (smaller ? "Наименьшая" : "Наибольшая") + " сумма договора — " +
          format(best) + " (" + names.join(", ") + ")",
      reason: low === high ? "Сравниваем полную стоимость договоров."
        : "Разница между максимальной и минимальной суммой — " + format(high - low) + ".",
      rows,
    };
  }
  if (needMoney) {
    const ordered = [...rows].sort((a, b) => a.amount - b.amount);
    const low = ordered[0],
      high = ordered.at(-1),
      delta = high.amount - low.amount;
    const title =
      rows.length === 1
        ? "Аванс — " + low.text
        : delta < 0.005
          ? "Суммы аванса совпадают"
          : rows.length === 2
            ? low.name + " требует на " + rubles(delta) + " меньше аванса"
            : "Разница между наибольшим и наименьшим авансом — " +
              rubles(delta);
    return {
      status: "calculation",
      title,
      reason:
        "Расчёт при условии, что процент аванса применяется ко всей сумме договора.",
      rows,
    };
  }
  if (kind === "penalty" && /сколько|посчита|рубл|потеря|сумм/.test(q))
    return unknown(
      "Ставки недостаточно. Для расчёта нужны база начисления, срок и ограничения.",
      rows,
    );
  return {
    status: "evidence",
    title: target + " по документам",
    reason: "Откройте цитату, чтобы сверить значение с исходной строкой.",
    rows,
  };
}
