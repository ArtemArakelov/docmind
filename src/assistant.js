"use strict";
const aiElement = (id) => document.getElementById(id);
const aiState = aiElement("aiState"),
  startAi = aiElement("startAi"),
  stopAi = aiElement("stopAi"),
  explainAi = aiElement("explain"),
  aiOutput = aiElement("aiOutput");
let engine = null,
  ready = false,
  busy = false,
  sequence = 0,
  active = null,
  watchdog;
function resetExplanation(question, answer) {
  sequence++;
  aiOutput.hidden = true;
  aiOutput.textContent = "";
  active = null;
  if (
    answer &&
    answer.status !== "unknown" &&
    answer.rows.length &&
    answer.rows.length <= 4 &&
    answer.rows.every((row) => row.refs.length)
  ) {
    const context = answer.rows
      .map(
        (row) =>
          row.name.slice(0, 100) +
          "\n" +
          row.refs
            .slice(0, 3)
            .map((hit) => hit.label + " — " + hit.quote.slice(0, 300))
            .join("\n"),
      )
      .join("\n\n");
    if (context.length <= 3200) active = { context, question };
  }
  if (ready && !busy) aiInfo();
}
function aiInfo() {
  explainAi.hidden = !ready;
  explainAi.disabled = busy || !active;
  aiState.textContent = active
    ? "Модель готова. Для расчётов используйте точные значения выше."
    : "Сначала получите ответ с цитатами для 1–4 документов. Без надёжного источника генерация отключена.";
}
function haltAi(text) {
  clearTimeout(watchdog);
  engine?.terminate();
  engine = null;
  ready = false;
  busy = false;
  stopAi.hidden = true;
  startAi.hidden = false;
  explainAi.hidden = true;
  aiState.textContent = text;
  aiOutput.hidden = true;
  aiOutput.textContent = "";
}
function timeoutAi() {
  clearTimeout(watchdog);
  watchdog = setTimeout(
    () =>
      haltAi("Нет ответа от модели. Проверьте соединение и доступную память."),
    ready ? 150000 : 480000,
  );
}
stopAi.onclick = () => haltAi("Модель остановлена.");
startAi.onclick = () => {
  if (location.protocol === "file:") {
    aiState.textContent =
      "Для подключения модели откройте сайт DocMind. В автономном файле доступны расчёты и цитаты.";
    return;
  }
  try {
    engine = new Worker("src/assistant-worker.js", { type: "module" });
    startAi.hidden = true;
    stopAi.hidden = false;
    aiState.textContent = "Подключаем модель…";
    timeoutAi();
    engine.onerror = () =>
      haltAi("Браузер не смог запустить модель. Доступны расчёты и цитаты.");
    engine.onmessage = ({ data }) => {
      if (data.type === "progress") {
        aiState.textContent =
          "Загружено " +
          data.mb +
          " МБ. После загрузки потребуется время на запуск.";
        timeoutAi();
        return;
      }
      clearTimeout(watchdog);
      if (data.type === "error") {
        haltAi(
          "Модель недоступна. Проверьте подключение и свободную память. Основные функции работают без модели.",
        );
        return;
      }
      if (data.type === "ready") {
        ready = true;
        aiInfo();
        return;
      }
      busy = false;
      aiInfo();
      if (data.id !== sequence || !active) return;
      const answer = String(data.text || "").trim();
      const numbers = (s) =>
        s.replace(/(\d)\s+(?=\d)/g, "$1").match(/\d+(?:[.,]\d+)?/g) || [];
      if (
        !answer ||
        numbers(answer).some((n) => !numbers(active.context).includes(n))
      ) {
        aiState.textContent =
          "Черновик не прошёл проверку чисел. Используйте подтверждённые данные выше.";
        return;
      }
      aiOutput.textContent = "Черновик ИИ · сверьте по цитатам\n" + answer;
      aiOutput.hidden = false;
    };
    engine.postMessage({ type: "start" });
  } catch {
    haltAi("Не удалось запустить локальную модель.");
  }
};
explainAi.onclick = () => {
  if (!active || !ready || busy) return;
  busy = true;
  explainAi.disabled = true;
  aiOutput.hidden = true;
  aiState.textContent = "Модель читает цитаты…";
  timeoutAi();
  engine.postMessage({ ...active, id: sequence });
};
