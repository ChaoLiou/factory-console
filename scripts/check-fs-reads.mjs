// 掃 src/server/ 有沒有直接讀檔，繞過 fs-cache。用法：node scripts/check-fs-reads.mjs src/server
// 不用解析器（不新增依賴），逐字元掃：跳過註解，字串與樣板字串的內容不比對，
// 唯一例外是內容恰好等於那兩個名字（fs["readFileSync"]）。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BANNED = new Set(["readdirSync", "readFileSync"]);
const ID_CHAR = /[A-Za-z0-9_$]/;

export function scanSource(text) {
  const hits = [];
  let line = 1;
  let i = 0;
  // 樣板字串的 ${ 進去之後，用大括號深度找回來。
  const templateDepths = [];
  let braceDepth = 0;

  function readString(quote) {
    // i 在開頭引號上。回傳內容，i 停在結尾引號之後。
    const startLine = line;
    i++;
    let content = "";
    while (i < text.length && text[i] !== quote) {
      if (text[i] === "\\" && i + 1 < text.length) {
        content += text[i] + text[i + 1];
        if (text[i + 1] === "\n") line++;
        i += 2;
        continue;
      }
      if (text[i] === "\n") {
        line++;
        if (quote !== "`") break; // 不合法的換行，當成字串結束，不要吞掉後面
      }
      content += text[i];
      i++;
    }
    if (text[i] === quote) i++;
    return { content, startLine };
  }

  // 樣板字串：回傳 true 表示停在 `${` 之後，要回到程式碼模式
  function readTemplate() {
    // i 在開頭的 ` 或 } 之後的位置（已跳過）。
    while (i < text.length) {
      const c = text[i];
      if (c === "\\") {
        if (text[i + 1] === "\n") line++;
        i += 2;
        continue;
      }
      if (c === "`") {
        i++;
        return false;
      }
      if (c === "$" && text[i + 1] === "{") {
        i += 2;
        return true;
      }
      if (c === "\n") line++;
      i++;
    }
    return false;
  }

  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (c === "\n") {
      line++;
      i++;
    } else if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && next === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") line++;
        i++;
      }
      i += 2;
    } else if (c === '"' || c === "'") {
      const { content, startLine } = readString(c);
      if (BANNED.has(content)) hits.push({ line: startLine, name: content });
    } else if (c === "`") {
      i++;
      if (readTemplate()) {
        templateDepths.push(braceDepth);
        braceDepth = 0;
      }
    } else if (c === "{") {
      braceDepth++;
      i++;
    } else if (c === "}") {
      if (templateDepths.length > 0 && braceDepth === 0) {
        braceDepth = templateDepths.pop();
        i++;
        if (readTemplate()) {
          templateDepths.push(braceDepth);
          braceDepth = 0;
        }
      } else {
        braceDepth = Math.max(0, braceDepth - 1);
        i++;
      }
    } else if (ID_CHAR.test(c)) {
      let j = i;
      while (j < text.length && ID_CHAR.test(text[j])) j++;
      const word = text.slice(i, j);
      if (BANNED.has(word)) hits.push({ line, name: word });
      i = j;
    } else {
      i++;
    }
  }
  return hits;
}

function skipFile(path) {
  return (
    /\.test\.tsx?$/.test(path) || path.replaceAll("\\", "/").endsWith("local/fs-cache.ts")
  );
}

export function scanDir(dir) {
  const hits = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      hits.push(...scanDir(path));
    } else if (entry.isFile() && /\.tsx?$/.test(entry.name) && !skipFile(path)) {
      for (const h of scanSource(readFileSync(path, "utf8"))) {
        hits.push({ file: path, line: h.line, name: h.name });
      }
    }
  }
  return hits;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("用法：node scripts/check-fs-reads.mjs <目錄>");
    process.exit(2);
  }
  let ok = false;
  try {
    ok = statSync(dir).isDirectory();
  } catch {
    // 落到下面
  }
  if (!ok) {
    console.error(`${dir} 不存在。`);
    process.exit(2);
  }
  const hits = scanDir(dir);
  if (hits.length > 0) {
    for (const h of hits) console.error(`${h.file}:${h.line}：直接呼叫 ${h.name}，請走 fs-cache`);
    process.exit(1);
  }
  console.log(`${dir} 裡沒有直接讀檔`);
}
