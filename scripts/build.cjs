const fs = require("fs"),
  p = process.env.DOCMIND_DEPS || "node_modules/";
const read = (f) =>
  fs
    .readFileSync(f.endsWith("tesseract.js/LICENSE") ? f + ".md" : f, "utf8")
    .replace(/\r/g, "");
const b64 = (f) => fs.readFileSync(p + f).toString("base64");
// The v6 worker expects inline language data during loading and language names during initialization.
const embeddedWorker = read(p + "tesseract.js/dist/worker.min.js").replace(
  'typeof t?t:t.data})).join("+"),c="initializing api"',
  'typeof t?t:t.code})).join("+"),c="initializing api"',
);
const worker = Buffer.from(
  "/* Tesseract.js 6.0.1 adapted for embedded language codes */\n" +
    read(p + "tesseract.js-core/tesseract-core-lstm.wasm.js") +
    "\n;\n" +
    embeddedWorker,
).toString("base64");
const pdf = (name) => b64("pdfjs-dist/build/pdf" + name + ".min.mjs");
const lib = (n) => read(p + n).replace(/<\/script/gi, "<\\/script") + "\n;\n";
fs.writeFileSync(
  "assets/vendor.js",
  [
    "exceljs/dist/exceljs.min.js",
    "jszip/dist/jszip.min.js",
    "tesseract.js/dist/tesseract.min.js",
  ]
    .map(lib)
    .join(""),
);
const values = {
  PDF: pdf(""),
  WORKER: pdf(".worker"),
  OCRJS: worker,
  RUS: b64("@tesseract.js-data/rus/4.0.0_best_int/rus.traineddata.gz"),
  ENG: b64("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"),
};
function split(values){
 const {PDF,WORKER,...ocr}=values;
 for(const [name,items] of Object.entries({pdf:{PDF,WORKER},resources:ocr})){
 fs.writeFileSync("assets/"+name+".js","Object.assign(DocResources,"+JSON.stringify(items)+");")
 }
}
split(values);
const license =
  ["exceljs", "pdfjs-dist", "tesseract.js-core", "tesseract.js"]
    .map((x) => x + "\n" + read(p + x + "/LICENSE"))
    .join("\n") +
  "\nTesseract traineddata rus/eng 4.0.0_best_int (Apache 2.0) https://github.com/tesseract-ocr/tessdata_fast\n" +
  read(p + "tesseract.js/dist/worker.min.js.LICENSE.txt");
const notice = license + ("\nJSZip\n" + read(p + "jszip/LICENSE.markdown"));
fs.writeFileSync("assets/NOTICE.txt", notice);
