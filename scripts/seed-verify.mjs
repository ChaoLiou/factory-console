// 檢查 seed/ 涵蓋 design 第 9 節最後一段列的每一種情況。
// 用法：node scripts/seed-verify.mjs [seed 目錄]
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = resolve(process.argv[2] ?? join(root, "seed"));

const STATUS_LABELS = [
  "fac-triage",
  "fac-ready",
  "fac-needs-spec",
  "fac-needs-info",
  "fac-needs-decision",
  "fac-wont-do",
  "fac-in-pr",
  "fac-review-clean",
  "fac-review-flagged",
  "fac-evidence",
];
const isStatus = (l) => STATUS_LABELS.includes(l);

const readJson = (rel) => JSON.parse(readFileSync(join(seed, rel), "utf8"));
const problems = [];
const need = (ok, msg) => {
  if (!ok) problems.push(msg);
};

const issues = readJson("issues.json").issues;
const pulls = readJson("pulls.json").pulls;

// 每一個狀態標籤至少一筆
for (const l of STATUS_LABELS) {
  need(issues.some((i) => i.labels.includes(l)), `沒有任何一筆任務帶 ${l}`);
}

// 一筆任務走過的狀態串：照 timeline 上貼的順序
const path = (i) => i.timeline.filter((e) => e.type === "labeled" && isStatus(e.label)).map((e) => e.label);

// 走過跳過規格那條路：分辨之後直接到實作，沒有經過規格
need(
  issues.some((i) => {
    const p = path(i);
    return p.includes("fac-triage") && p.includes("fac-ready") && !p.includes("fac-needs-spec") && p.includes("fac-in-pr");
  }),
  "沒有走過跳過規格那條路的任務",
);

// 走過回頭二兩次：審查或驗證的狀態之後回到 fac-ready，兩次以上
need(
  issues.some((i) => {
    const p = path(i);
    let n = 0;
    for (let k = 1; k < p.length; k++) {
      if (p[k] === "fac-ready" && ["fac-review-clean", "fac-review-flagged", "fac-evidence"].includes(p[k - 1])) n++;
    }
    return n >= 2;
  }),
  "沒有走過回頭二兩次的任務",
);

// 走過表外的路：狀態串裡有一個轉換不在 src/server/line/paths.ts 的 REQUIRED_EDGES 裡。
const NODE = {
  "fac-triage": "分辨",
  "fac-needs-spec": "規格",
  "fac-ready": "實作",
  "fac-in-pr": "審查",
  "fac-review-clean": "驗證",
  "fac-review-flagged": "驗證",
  "fac-evidence": "驗證",
};
const REQUIRED = new Set(
  [
    "入口>分辨", "分辨>規格", "規格>實作", "實作>審查", "審查>驗證", "驗證>上線", "上線>監控",
    "分辨>實作", "分辨>fac-needs-info", "分辨>fac-needs-decision", "分辨>fac-wont-do",
    "fac-needs-info>分辨", "審查>實作", "驗證>實作", "監控>入口",
  ],
);
need(
  issues.some((i) => {
    const nodes = ["入口", ...path(i).map((l) => NODE[l] ?? l)];
    return nodes.some((n, k) => k > 0 && n !== nodes[k - 1] && !REQUIRED.has(`${nodes[k - 1]}>${n}`));
  }),
  "沒有走過表外的路的任務",
);

need(issues.some((i) => i.labels.filter(isStatus).length >= 2), "沒有帶兩個狀態標籤的任務");
need(issues.some((i) => i.state === "closed"), "沒有關掉的任務");

// 證據：算數的與過期的。算數是「## 證據 — <七碼>」等於 head 前七碼。
const evidenceSeven = (p) => {
  const m = p.comments.map((c) => /^## 證據 — ([0-9a-f]{7})/.exec(c.body)).find(Boolean);
  return m?.[1];
};
const hasFiles = (n) => {
  const d = join(seed, "evidence", `pr-${n}`);
  return existsSync(d) && readdirSync(d).length > 0;
};
const withEvidence = pulls.filter((p) => evidenceSeven(p) !== undefined && hasFiles(p.number));
need(withEvidence.some((p) => evidenceSeven(p) === p.head_sha.slice(0, 7)), "沒有證據算數的 PR");
need(withEvidence.some((p) => evidenceSeven(p) !== p.head_sha.slice(0, 7)), "沒有證據 commit 過期的 PR");

// 三道各在不同狀態的規格
const specsDir = join(seed, "specs");
const states = new Set();
if (existsSync(specsDir)) {
  for (const f of readdirSync(specsDir)) {
    const p = join(specsDir, f, "spec.json");
    if (!existsSync(p)) continue;
    const a = JSON.parse(readFileSync(p, "utf8")).approvals;
    states.add(["requirements", "design", "tasks"].map((s) => `${a[s].generated ? "g" : "-"}${a[s].approved ? "a" : "-"}`).join(""));
  }
}
need(states.size >= 3, `規格只有 ${states.size} 種狀態，要三種以上`);

// 兩種格式的派工簽名各一筆
const sigs = Object.values(readJson("dispatch-state.json"));
need(sigs.some((s) => !s.includes("|")), "派工簽名沒有只有標籤的那種格式");
need(sigs.some((s) => s.split("|").length === 3), "派工簽名沒有 <標籤>|<phase>|<記號> 那種格式");

// 關係的五種情況：各至少一筆
const byNumber = new Map(issues.map((i) => [i.number, i]));
const rel = (i) => i.relations ?? {};
const list = (v) => (Array.isArray(v) ? v : []);
const isOpen = (n) => byNumber.get(n)?.state === "open";
const isClosed = (n) => byNumber.get(n)?.state === "closed";
const referenced = new Set(issues.flatMap((i) => [rel(i).parent, ...list(rel(i).sub_issues), ...list(rel(i).blocked_by), ...list(rel(i).mentioned_by)]));
need(issues.some((i) => list(rel(i).sub_issues).length > 0), "沒有「有子任務的父任務」");
need(issues.some((i) => list(rel(i).blocked_by).some(isOpen)), "沒有「被還開著的任務擋住」的任務");
need(
  issues.some((i) => list(rel(i).blocked_by).length > 0 && list(rel(i).blocked_by).every(isClosed)),
  "沒有「擋住者全部已關掉」的任務",
);
need(issues.some((i) => list(rel(i).mentioned_by).length > 0), "沒有「被別的任務提到」的任務");
need(
  issues.some((i) => {
    const r = rel(i);
    return r.parent === undefined && list(r.sub_issues).length + list(r.blocked_by).length + list(r.mentioned_by).length === 0 && !referenced.has(i.number);
  }),
  "沒有「沒有任何關係」的任務",
);

// 全部合成：任務與 PR 的標題都以「範例：」開頭，不會是這個 repo 真實任務的標題
for (const x of [...issues, ...pulls]) {
  need(x.title.startsWith("範例："), `#${x.number} 的標題不是合成的（要以「範例：」開頭）：${x.title}`);
}

if (problems.length > 0) {
  for (const p of problems) console.error(`seed 缺：${p}`);
  process.exit(1);
}
console.log("seed 涵蓋 design 第 9 節列的每一種情況。");
