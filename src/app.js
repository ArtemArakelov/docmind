"use strict";
const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (k) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        k
      ],
  );
let docs = [],
  mode = "all",
  pdf,
  loading = false;
function example() {
  docs = [
    ["Север · договор 14", "246 000", "30", "10", "18", "0,1"],
    ["Вектор · договор 21", "232 000", "50", "15", "12", "0,1"],
  ].map(([name, n, p, d, g, k]) =>
    documentData(
      name,
      [
        {
          label: "Стр. 1",
          text:
            "Договор поставки оборудования · учебный пример\n1. Предмет договора\nПоставщик передаёт покупателю 20 комплектов оборудования по спецификации.\n2. Стоимость и порядок расчётов\nОбщая стоимость договора составляет " +
            n +
            " рублей.\nАванс составляет " +
            p +
            "% от суммы заказа. Оставшаяся часть оплачивается после приёмки.\n3. Срок поставки — " +
            d +
            " рабочих дней после получения аванса.",
        },
        {
          label: "Стр. 2",
          text:
            "4. Гарантия и ответственность\nГарантия составляет " +
            g +
            " месяцев с даты приёмки оборудования.\nНеустойка — " +
            k +
            "% за каждый день просрочки поставки.\n5. Срок действия договора\nДоговор действует до 31.12.2027.",
        },
      ],
      true,
    ),
  );
  mode = "all";
  $("q").value = "";
  $("progress").hidden = true;
  render();
}
function message(s) {
  $("progress").hidden = !s;
  $("progress").textContent = s;
}
function searchHits() {
  const tokens = norm($("q").value).split(" ").filter(Boolean);
  if (!tokens.length) return [];
  return docs.flatMap((d, j) =>
    d.fragments.flatMap((f, i) =>
      tokens.every((w) => norm(f.s).includes(w)) ? [{ ...f, i, j }] : [],
    ),
  );
}
function render() {
  refreshQuestions(docs);
  const demoMode = docs.length === 2 && docs.every((d) => d.demo);
  const warranty = demoMode && docs[0].name.includes("Атлас");
  $("demo").setAttribute("aria-pressed", String(demoMode && !warranty));
  $("edge").setAttribute("aria-pressed", String(warranty));
  $("empty").disabled = loading || !docs.length;
  $("list").innerHTML = docs
    .map(
      (d, i) =>
        '<div class="doc"><button data-open="' +
        i +
        '">' +
        esc(d.name) +
        "<small>" +
        d.pages.length +
        " разд. · " +
        d.fragments.length +
        ' строк</small></button><button data-remove="' +
        i +
        '" aria-label="Убрать документ">×</button></div>',
    )
    .join("");
  $("number").textContent = docs.length;
  const data = summary(),
    different = data.filter((r) => r.changed && !r.review).length,
    attention = data.filter((r) => r.review).length;
  renderInsight(data);
  const metrics = offerMetrics(data);
  const overview = $("benefits");
  overview.hidden = !metrics.length || mode === "matches" || mode === "review";
  overview.innerHTML =
    '<div class="buyerTitle">Выгода для покупателя</div><div class="benefitList">' +
    metrics
      .map((m, i) => {
        const names = m.winners.map((j) => docs[j].name).join(", ");
        const difference = m.tie
          ? "Одинаково"
          : docs.length === 2
            ? "На " + m.delta
            : "Разброс · " + m.delta;
        return (
          '<button data-metric="' +
          i +
          '"><small>' +
          esc(m.label) +
          "</small><strong>" +
          esc(m.tie ? m.values[0] : names) +
          "</strong><span>" +
          esc(difference) +
          "</span></button>"
        );
      })
      .join("") +
    "</div><small>Сравниваем только сопоставимые показатели. Аванс рассчитан от полной цены. Нажмите на показатель для проверки.</small>";
  overview.querySelectorAll("button").forEach(
    (btn) =>
      (btn.onclick = () => {
        const m = metrics[Number(btn.dataset.metric)];
        if (m.title === "Аванс") {
          askDocuments("У кого меньше аванс в рублях?");
          $("qa").scrollIntoView({ block: "start" });
        } else compare(data.find((r) => r.title === m.title));
      }),
  );
  $("subtitle").textContent = docs.length
    ? (docs.every((d) => d.demo) ? "Учебный пример. " : "") +
      "Откройте значение для проверки источника или сравните цитаты по одному условию."
    : "Добавьте файлы или вставьте текст. Перетаскивание файлов поддерживается.";
  $("quick").hidden = !data.length || docs.length < 2;
  const plural = (n, a, b, c) => (n === 1 ? a : n >= 2 && n <= 4 ? b : c);
  $("quick").innerHTML =
    "<div><b>" +
    docs.length +
    "</b> " +
    plural(docs.length, "документ", "документа", "документов") +
    "</div><div><b>" +
    data.length +
    "</b> " +
    plural(data.length, "условие", "условия", "условий") +
    "</div><div><b>" +
    different +
    "</b> " +
    plural(different, "различие", "различия", "различий") +
    '</div><button id="compareFirst" ' +
    (!data.length ? "disabled" : "") +
    ">Сравнить цитаты</button>";
  $("compareFirst").onclick = () =>
    compare(data.find((r) => r.diff) || data[0]);
  $("diff").textContent = "Различия · " + different;
  $("review").textContent = "Проверить · " + attention;
  $("review").hidden = !attention;
  if (!attention && mode === "review") mode = "all";
  if (attention)
    $("quick").insertAdjacentHTML(
      "beforeend",
      "<b>Проверить · " + attention + "</b>",
    );
  for (const m of ["all", "diff", "review", "matches"])
    $(m).classList.toggle("on", m === mode);
  $("crumb").textContent = mode === "matches" ? "Поиск" : "Сравнение";
  const set = data.filter((r) =>
    mode === "review" ? r.review : mode !== "diff" || (r.diff && !r.review),
  );
  if (mode === "diff" && attention)
    $("subtitle").textContent =
      "Отдельно проверьте спорные условия на вкладке «Проверить».";
  $("export").disabled = !set.length;
  if (!docs.length) {
    $("result").innerHTML =
      '<div class="blank">Перетащите до 8 файлов · PDF, DOCX, XLSX, TXT, CSV, PNG или JPEG. Для сканов используется локальное распознавание текста.</div>';
    return;
  }
  if (mode === "matches") {
    const hits = searchHits();
    $("export").disabled = !hits.length;
    $("result").innerHTML = hits.length
      ? "<p>Совпадений — " +
        hits.length +
        (hits.length > 100 ? " · показаны первые 100" : "") +
        "</p>" +
        hits
          .slice(0, 100)
          .map(
            (h) =>
              '<button class="hit" data-open="' +
              h.j +
              '" data-line="' +
              h.i +
              '">' +
              esc(h.s) +
              '<span class="source">' +
              esc(docs[h.j].name) +
              "　 /　 " +
              esc(h.label) +
              "</span></button>",
          )
          .join("")
      : '<div class="blank">Введите слова, которые встречаются в одной строке документа.</div>';
    return;
  }
  $("result").innerHTML = set.length
    ? '<div class="table"><table style="min-width:' +
      (180 + docs.length * 198) +
      'px"><thead><tr><th style="width:172px">Условие</th>' +
      docs.map((d) => "<th>" + esc(d.name) + "</th>").join("") +
      "</tr></thead><tbody>" +
      set
        .map(
          (r) =>
            "<tr><td>" +
            r.title +
            (r.diff ? '<br><span class="flag">Различается</span>' : "") +
            "</td>" +
            r.groups
              .map(
                (g, j) =>
                  "<td>" +
                  (g.length
                    ? g
                        .map(
                          (v) =>
                            '<button data-open="' +
                            j +
                            '" data-line="' +
                            v.i +
                            '" data-end="' +
                            v.end +
                            '">' +
                            esc(displayValue(v)) +
                            "<small>" +
                            esc(docs[j].fragments[v.i].label) +
                            "　↗</small></button>",
                        )
                        .join("")
                    : "<small>Не найдено</small>") +
                  "</td>",
              )
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table></div>"
    : '<div class="blank">' +
      (mode === "diff"
        ? "Нет подтверждённых различий. Сверьте исходные формулировки."
        : "Типовые условия не найдены. Проверьте текст через поиск или выберите документ слева.") +
      "</div>";
  for (const [i, row] of [
    ...$("result").querySelectorAll("tbody tr"),
  ].entries()) {
    if (docs.length < 2) continue;
    const first = row.cells[0];
    first.innerHTML =
      '<button class="condition" title="Сравнить цитаты">' +
      esc(set[i].title) +
      " ↗</button>" +
      (set[i].diff ? '<span class="flag">' + set[i].reason + "</span>" : "");
    first.querySelector("button").onclick = () => compare(set[i]);
    const metric = metrics.find((m) => m.title === set[i].title);
    for (let n = 1; n < row.cells.length; n++) {
      row.cells[n].dataset.name = docs[n - 1].name;
      if (metric && !metric.tie && metric.winners.includes(n - 1))
        row.cells[n].insertAdjacentHTML(
          "beforeend",
          '<span class="better">' +
            esc(
              metric.label +
                (metric.title === "Аванс" ? " · " + metric.values[n - 1] : ""),
            ) +
            "</span>",
        );
    }
  }
}
function compare(r) {
  if (!r) return;
  const html =
    (r.review
      ? "<p>Проверьте все упоминания и соседние строки в контексте.</p>"
      : "") +
    '<div class="sources">' +
    r.groups
      .map(
        (g, j) =>
          "<article><h3>" +
          esc(docs[j].name) +
          "</h3>" +
          (g.length
            ? g
                .map((v) => {
                  const f = docs[j].fragments[v.i];
                  return (
                    "<strong>" +
                    esc(displayValue(v)) +
                    "</strong><p>" +
                    highlight(v.quote) +
                    '</p><button data-open="' +
                    j +
                    '" data-line="' +
                    v.i +
                    '" data-end="' +
                    v.end +
                    '">' +
                    esc(f.label) +
                    " · В контексте ↗</button>"
                  );
                })
                .join("")
            : "<p>Значение не найдено</p>") +
          "</article>",
      )
      .join("") +
    '</div><div class="switches">' +
    summary()
      .filter((q) => q.diff)
      .map(
        (q, i) =>
          '<button data-compare="' +
          i +
          '" class="' +
          (r.title === q.title ? "chosen" : "") +
          '">' +
          esc(q.title) +
          "</button>",
      )
      .join("") +
    "</div>";
  openDialog(r.title, html);
  $("body")
    .querySelectorAll("[data-compare]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          compare(summary().filter((q) => q.diff)[+b.dataset.compare])),
    );
}
function openDialog(title, html) {
  $("title").textContent = title;
  $("body").innerHTML = html;
  if (!$("modal").open) $("modal").showModal();
  $("modal").scrollTop = 0;
}
function showDoc(j, line, end = line) {
  const d = docs[j],
    frag = d.fragments[line],
    ids = frag ? [frag.page] : d.pages.map((_, i) => i);
  let html = "";
  for (const id of ids) {
    html += "<h3>" + esc(d.pages[id].label) + "</h3>";
    for (const [i, s] of d.pages[id].text
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .entries()) {
      html +=
        i === frag?.i
          ? '<p><mark id="target">' + esc(s) + "</mark></p>"
          : frag && i > frag.i && i <= d.fragments[end].i
            ? "<p><mark>" + esc(s) + "</mark></p>"
            : "<p>" + esc(s) + "</p>";
    }
  }
  openDialog(d.name, html);
  $("target")?.scrollIntoView({ block: "center" });
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const { open, line, remove } = button.dataset;
  if (open !== undefined)
    showDoc(
      +open,
      line === undefined ? -1 : +line,
      button.dataset.end === undefined ? undefined : +button.dataset.end,
    );
  if (remove !== undefined && !loading) {
    docs.splice(+remove, 1);
    render();
  }
});
$("close").onclick = () => $("modal").close();
let noticeTimer;
function notifyUser(text) {
  const note = $("notice");
  clearTimeout(noticeTimer);
  note.textContent = text;
  note.hidden = false;
  noticeTimer = setTimeout(() => (note.hidden = true), 2600);
}
function switchSet(next) {
  if (loading) return;
  function applySet() {
    if (loading) return;
    if (next) {
      next();
      const edge = next === warrantyExample;
      const target = $(edge ? "insight" : "qa");
      target.scrollIntoView({ block: "start", behavior: "instant" });
      notifyUser(
        edge
          ? "Открыт пример с гарантией · 2 договора"
          : "Открыт пример с авансом · 2 договора",
      );
    } else {
      docs = [];
      mode = "all";
      $("q").value = "";
      message("");
      render();
      window.scrollTo(0, 0);
      notifyUser("Список очищен. Добавьте файлы или выберите пример.");
    }
  }
  if (!docs.some((d) => !d.demo)) return applySet();
  openDialog(
    next ? "Открыть пример?" : "Очистить список?",
    '<p>Загруженные документы будут убраны из вкладки. Исходные файлы останутся на устройстве.</p><div class="decision"><button id="stay">Отмена</button><button id="replaceDocs">' +
      (next ? "Открыть пример" : "Очистить") +
      "</button></div>",
  );
  $("stay").onclick = () => $("modal").close();
  $("replaceDocs").onclick = () => {
    $("modal").close();
    applySet();
  };
}
$("demo").onclick = () => switchSet(example);
$("edge").onclick = () => switchSet(warrantyExample);
$("empty").onclick = () => switchSet(null);
for (const m of ["all", "diff", "review", "matches"])
  $(m).onclick = () => {
    mode = m;
    render();
    if (m === "matches") $("q").focus();
  };
$("search").onsubmit = (e) => {
  e.preventDefault();
  mode = "matches";
  render();
};
$("q").oninput = () => {
  if (mode === "matches") render();
};
function addDoc(d) {
  if (docs.length >= 8 && !docs.every((x) => x.demo))
    throw Error("Одновременно можно сравнить до 8 документов.");
  if (docs.every((x) => x.demo)) {
    docs = [];
    $("q").value = "";
  }
  docs.push(d);
  mode = "all";
  render();
}
$("paste").onclick = () => {
  if (loading) return;
  openDialog(
    "Новый документ",
    '<input id="name" placeholder="Название"><textarea id="input" placeholder="Вставьте текст документа"></textarea><button id="confirm">Добавить к сравнению</button><p id="issue"></p>',
  );
  $("confirm").onclick = () => {
    try {
      addDoc(
        documentData($("name").value.trim() || "Текст " + (docs.length + 1), [
          { label: "Текст", text: $("input").value },
        ]),
      );
      $("modal").close();
      message("");
    } catch (e) {
      $("issue").textContent = e.message;
    }
  };
};
$("files").onchange = (e) => {
  load([...e.target.files]);
  e.target.value = "";
};
$("add").onclick = () => $("files").click();
document.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add("drag");
};
document.ondragleave = () => document.body.classList.remove("drag");
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove("drag");
  load([...e.dataTransfer.files]);
};

example();
