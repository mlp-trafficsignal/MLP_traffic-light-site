const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const inputPath = process.argv[2];

if (!inputPath) {
  console.error("公開用データ一式のJSONファイルを指定してください。");
  process.exit(1);
}

const resolvedInput = path.resolve(process.cwd(), inputPath);
const bundle = JSON.parse(fs.readFileSync(resolvedInput, "utf8"));

if (!bundle.files || typeof bundle.files !== "object") {
  console.error("公開用データ一式ではありません。");
  process.exit(1);
}

const dataDir = path.join(root, "data");
fs.mkdirSync(dataDir, { recursive: true });

const allowedFiles = new Set([
  "entries.json",
  "makers.json",
  "categories.json",
  "top-images.json",
  "pref-images.json",
  "terms.json",
  "photo-tags.json"
]);

for (const [fileName, value] of Object.entries(bundle.files)) {
  if (!allowedFiles.has(fileName)) continue;
  const target = path.join(dataDir, fileName);
  fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  console.log(`updated data/${fileName}`);
}

console.log("公開用データを反映しました。");
