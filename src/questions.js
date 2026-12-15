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
function answerQuestion(question, documents) {
  const q = norm(question);
  const unknown = (
    reason = "В загруженных документах не найдено достаточно подтверждений.",
    rows = [],
  ) => ({ status: "unknown", title: "Недостаточно данных", reason, rows });
  if (!q || !documents.length)
    return unknown("Добавьте документы и задайте вопрос.");
  const scopes = documents.map((d, j) => ({ d, j })),
    specific = scopes.filter(({ d }) => {
      const name = norm(d.name)
        .split(" · ")[0]
        .replace(/^\d+-/, "")
        .replace(/\.[a-z]+$/, "");
      return name.length >= 3 && q.includes(name);
    });
  const selected = specific.length ? specific : scopes;
  const kind = classifyQuestion(q);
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
  if (
    /(?:более|менее|свыше|ниже|выше|от |до |больше|меньше)\s*\d|(?:\d+|два|тр[ие])\s*(?:дн|лет|год|месяц|%)/.test(
      q,
    )
  )
    return unknown(
      "Для такого условия нужен отдельный расчёт. Проверьте формулировку по источнику.",
    );
  const needMoney = kind === "advance" && !/процент|дол[яю]|ставк|%/.test(q);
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
      (needMoney && !one(prices, "Сумма"))
    )
      return { ...row, text: "Требуется сверка" };
    const h = hits[0];
    if (!needMoney) return { ...row, text: displayValue(h), ok: true };
    const price = prices[0];
    const n = Number(
      price.value
        .replace(/\s/g, "")
        .replace(",", ".")
        .replace(/(?:₽|руб(?:лей|ля)?|rub)$/i, ""),
    );
    const pct = Number(h.value.replace("%", "").trim().replace(",", "."));
    if (
      !(n > 0 && Number.isFinite(n) && pct >= 0 && pct <= 100) ||
      /не менее|не более|отдельн|этап|транш|не предусмотр|за единиц|возможно|частями|остатка|доставки|монтажа|по согласован/i.test(
        price.quote + " " + h.quote,
      )
    )
      return { ...row, text: "Проверьте базу расчёта" };
    const amount = Math.round(n * pct) / 100;
    return {
      ...row,
      ok: true,
      amount,
      text: rubles(amount),
      formula: rubles(n) + " × " + h.value,
    };
  });
  if (rows.some((r) => !r.ok))
    return unknown(
      "Не все значения однозначны. Проверьте отмеченные документы перед сравнением.",
      rows,
    );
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
