$("export").onclick = async () => {
  try {
    await ensureVendor();
    const wb = new ExcelJS.Workbook(),
      ws = wb.addWorksheet("Условия"),
      src = wb.addWorksheet("Цитаты");
    ws.addRow(["Поле", ...docs.map((d) => d.name), "Статус"]);
    src.addRow(["Поле", "Файл", "Источник", "Цитата"]);
    for (const r of summary().filter((r) =>
      mode === "review" ? r.review : mode !== "diff" || (r.diff && !r.review),
    )) {
      ws.addRow([
        r.title,
        ...r.groups.map((g) => g.map(displayValue).join(" / ") || "Не найдено"),
        r.reason || "",
      ]);
      if (mode !== "matches")
        r.groups.forEach((g, j) =>
          g.forEach((v) => {
            const f = docs[j].fragments[v.i];
            src.addRow([
              r.title,
              docs[j].name,
              f.label,
              v.quote.slice(0, 32000),
            ]);
          }),
        );
    }
    if (mode === "matches")
      for (const h of searchHits())
        src.addRow([
          $("q").value,
          docs[h.j].name,
          h.label,
          h.s.slice(0, 32000),
        ]);
    for (const sh of [ws, src]) {
      sh.columns.forEach(
        (col, i) => (col.width = sh === src && i === 3 ? 85 : 32),
      );
      sh.views = [{ state: "frozen", ySplit: 1 }];
      sh.eachRow((row, i) => {
        row.height = 54;
        row.alignment = { wrapText: true, vertical: "middle" };
        if (i === 1) {
          row.font = { bold: true, color: { argb: "FFFFFFFF" } };
          row.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF086654" },
          };
        }
      });
    }
    const metrics = offerMetrics(summary());
    if (metrics.length && mode === "all") {
      const sheet = wb.addWorksheet("Для покупателя");
      sheet.addRow([
        "Показатель",
        ...docs.map((d) => d.name),
        "Преимущество",
        "Разброс",
      ]);
      for (const m of metrics)
        sheet.addRow([
          m.label,
          ...m.values,
          m.tie ? "Одинаково" : m.winners.map((j) => docs[j].name).join(", "),
          m.delta,
        ]);
      sheet.addRow([
        "Аванс от полной суммы договора. Условия и комплектность проверьте отдельно.",
      ]);
      sheet.mergeCells(sheet.rowCount, 1, sheet.rowCount, docs.length + 3);
      sheet.columns.forEach((c) => (c.width = 32));
      sheet.eachRow((row, i) => {
        row.height = 42;
        row.alignment = { wrapText: true, vertical: "middle" };
        if (i === 1) row.font = { bold: true, color: { argb: "FF086654" } };
      });
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()]));
    a.download = "DocMind.xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) {
    message(e.message);
    notifyUser(e.message);
  }
};
