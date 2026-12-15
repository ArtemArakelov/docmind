"use strict";
function highlight(text) {
  return esc(text).replace(
    /(с даты |с момента |со дня |после |с )(при[её]мки|отгрузки|поставки|передачи|оплаты|ввода в эксплуатацию)/gi,
    "<mark>$1$2</mark>",
  );
}
function renderInsight(rows) {
  const panel = $("insight");
  const warranty = rows.find((r) => r.title === "Гарантия");
  const pending = rows.filter((r) => r.review);
  const target = pending[0] || warranty;
  panel.hidden = !target || mode === "matches" || docs.length < 2;
  if (panel.hidden) return;
  const pair = target.groups.map((group) => group[0]);
  const differentStarts =
    !target.review && new Set(pair.map((x) => x.start)).size > 1;
  const title = target.review
    ? "Сверьте с оригиналом · " + target.title
    : differentStarts
      ? "Гарантия начинается в разные моменты"
      : target.changed
        ? "Сроки гарантии различаются"
        : "Гарантия · сверка оснований";
  const quoteCards = target.groups
    .map(
      (group, i) =>
        "<div><b>" +
        esc(docs[i].name) +
        "</b>" +
        (group.length
          ? group
              .map(
                (v) =>
                  '<button data-open="' +
                  i +
                  '" data-line="' +
                  v.i +
                  '" data-end="' +
                  v.end +
                  '">' +
                  highlight(v.quote) +
                  "</button>",
              )
              .join("")
          : '<button data-open="' +
            i +
            '">Значение не найдено · открыть документ</button>') +
        "</div>",
    )
    .join("");
  const expanded = target.review || differentStarts || mode === "diff";
  panel.innerHTML =
    '<div class="insightHeader"><strong>' +
    title +
    '</strong><button id="evidence">Сверить цитаты</button></div>' +
    (expanded
      ? '<div class="evidenceGrid">' + quoteCards + "</div>"
      : '<div class="periods">' +
        pair
          .map(
            (v, i) =>
              "<span>" +
              esc(docs[i].name) +
              " · <b>" +
              esc(displayValue(v)) +
              "</b></span>",
          )
          .join("") +
        "</div>");
  $("evidence").onclick = () => compare(target);
}
document.getElementById("edge").onclick = () => {
  if (
    loading ||
    (docs.some((d) => !d.demo) &&
      !confirm("Заменить документы учебным примером?"))
  )
    return;
  docs = ["приёмки", "отгрузки"].map((start, i) =>
    documentData(
      "Атлас · редакция " + (i + 1),
      [
        {
          label: "Стр. 1",
          text:
            "Учебный договор поставки мебели\nЦена договора — 480 000 рублей.\nАванс составляет 20%.\nСрок поставки — 14 рабочих дней после оплаты аванса.\nГарантия составляет 1 год с даты " +
            start +
            ".\nНеустойка — 0,1% за каждый день просрочки.\nДоговор действует до 31.12.2027.\nНДС 20% включён в цену.",
        },
      ],
      true,
    ),
  );
  mode = "diff";
  $("q").value = "";
  $("progress").hidden = true;
  render();
};
