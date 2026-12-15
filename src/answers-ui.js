"use strict";
const qaForm = document.getElementById("ask");
const qaInput = document.getElementById("question");
const qaAnswer = document.getElementById("answer");
let qaDocs = [];
function refreshQuestions(items) {
  const changed =
    items.length !== qaDocs.length || items.some((d, i) => d !== qaDocs[i]);
  qaDocs = items.slice();
  document
    .querySelectorAll("#qa button,#question")
    .forEach((el) => (el.disabled = !items.length));
  if (!changed) return;
  resetExplanation();
  qaInput.value = "";
  qaAnswer.innerHTML = "";
  if (items.length === 2 && items.every((d) => d.demo)) {
    askDocuments(
      items[0].name.includes("Атлас")
        ? "С какого момента начинается гарантия?"
        : "У кого меньше аванс в рублях?",
    );
  }
}
function askDocuments(value) {
  qaInput.value = value;
  const a = answerQuestion(value, qaDocs);
  resetExplanation(value, a);
  const label = {
    unknown: "Нужна проверка",
    quotes: "Поиск",
    calculation: "Расчёт",
    evidence: "По источникам",
  }[a.status];
  qaAnswer.innerHTML =
    '<div class="qaResult ' +
    a.status +
    '"><div class="qaLabel">' +
    label +
    "</div><h2>" +
    esc(a.title) +
    "</h2><p>" +
    esc(a.reason) +
    '</p><div class="qaRows">' +
    a.rows
      .map((row) => {
        const buttons = row.refs
          .slice(0, 8)
          .map(
            (hit) =>
              '<button type="button" class="refLink" data-open="' +
              row.j +
              '" data-line="' +
              hit.i +
              '" data-end="' +
              hit.end +
              '"><span>' +
              esc(hit.label) +
              "</span>" +
              esc(hit.quote) +
              "</button>",
          )
          .join("");
        return (
          '<article><div class="qaName">' +
          esc(row.name) +
          '</div><div class="qaNumber">' +
          (row.formula ? "<small>" + esc(row.formula) + " = </small>" : "") +
          esc(row.text) +
          "</div>" +
          buttons +
          (row.refs.length > 8
            ? "<p>Первые 8 совпадений. Все цитаты доступны в таблице.</p>"
            : "") +
          "</article>"
        );
      })
      .join("") +
    "</div></div>";
}
qaForm.onsubmit = (e) => {
  e.preventDefault();
  askDocuments(qaInput.value);
};
qaInput.oninput = () => {
  qaAnswer.innerHTML = "";
  resetExplanation();
};
document
  .querySelectorAll("[data-ask]")
  .forEach((btn) => (btn.onclick = () => askDocuments(btn.dataset.ask)));
