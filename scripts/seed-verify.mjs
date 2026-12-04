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

// Requirement 11：預覽的初始資料涵蓋。位置的推導照 src/server/line/place.ts 的簡化版，
// 這裡只要分得出框、跑中、等廠主、等多久，邊界條件（兩個狀態標籤、spec.json 壞掉）不在這裡。
const nowText = existsSync(join(seed, "now.txt")) ? readFileSync(join(seed, "now.txt"), "utf8").trim() : "";
const nowOk = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(nowText) && !Number.isNaN(Date.parse(nowText));
need(nowOk, `seed/now.txt 讀不到或不是 ISO 8601：${JSON.stringify(nowText)}`);
const now = Date.parse(nowText);

const specByIssue = new Map();
if (existsSync(specsDir)) {
  for (const f of readdirSync(specsDir).sort()) {
    const p = join(specsDir, f, "spec.json");
    if (!existsSync(p)) continue;
    const s = JSON.parse(readFileSync(p, "utf8"));
    if (!specByIssue.has(s.issue)) specByIssue.set(s.issue, s);
  }
}
const GATE_NAMES = ["requirements", "design", "tasks"];
const openGate = (s) => GATE_NAMES.some((g) => s?.approvals?.[g]?.generated === true && s.approvals[g].approved !== true);
const WAITING_LABELS = ["fac-needs-info", "fac-needs-decision", "fac-evidence", "fac-wont-do"];
const readOptional = (rel) => (existsSync(join(seed, rel)) ? readJson(rel) : {});
const sigState = readOptional("dispatch-state.json");
const outcomes = readOptional("dispatch-outcome.json");
const lastLabeled = (i, label) =>
  i.timeline.filter((e) => e.type === "labeled" && e.label === label).map((e) => Date.parse(e.at)).sort((a, b) => b - a)[0] ?? null;

const placed = issues
  .filter((i) => i.state === "open")
  .map((i) => {
    const sl = i.labels.filter(isStatus);
    const label = sl.length === 1 ? sl[0] : undefined;
    const spec = specByIssue.get(i.number);
    let box;
    if (sl.length > 1) box = "異常";
    else if (i.labels.includes("ui-branch")) box = "畫面分支";
    else if (label === undefined) box = "入口";
    else if (label === "fac-needs-spec" && openGate(spec)) box = "規格關卡";
    else if (label === "fac-review-flagged") box = "審查關卡";
    else if (label === "fac-evidence") box = "驗證關卡";
    else if (label === "fac-needs-info") box = "補資訊";
    else if (label === "fac-needs-decision") box = "待決定";
    else if (label === "fac-wont-do") box = "不做";
    else box = { "fac-triage": "分辨", "fac-needs-spec": "規格", "fac-ready": "實作", "fac-in-pr": "審查", "fac-review-clean": "驗證" }[label] ?? "異常";
    const marks = GATE_NAMES.map((g) => (spec?.approvals?.[g]?.generated ? "g" : "-") + (spec?.approvals?.[g]?.approved ? "a" : "-")).join("");
    const sig = label === "fac-needs-spec" && spec ? `${label}|${spec.phase}|${marks}` : (label ?? "（沒有）");
    const gateBox = ["規格關卡", "審查關卡", "驗證關卡", "畫面分支"].includes(box);
    const waits = sl.some((l) => WAITING_LABELS.includes(l)) || openGate(spec);
    let state = "queued";
    if (sl.length <= 1 && sigState[i.number] === sig && outcomes[i.number]?.signature !== sig) state = "running";
    else if (waits || gateBox) state = "waiting";
    let since = label !== undefined ? lastLabeled(i, label) : lastLabeled(i, "ui-branch");
    if (state === "waiting" && box === "規格關卡" && spec?.updated_at && !Number.isNaN(Date.parse(spec.updated_at))) {
      since = Math.max(since ?? -Infinity, Date.parse(spec.updated_at));
    }
    return { number: i.number, box, state, since };
  });

const ROWS = {
  上排: ["規格關卡", "審查關卡", "驗證關卡", "畫面分支"],
  中排: ["入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控"],
  下排: ["補資訊", "待決定", "不做"],
};
const ROW_NOTE = { 上排: "上排（關卡）", 中排: "中排（站）", 下排: "下排（等廠主補話或決定）" };
for (const [row, boxes] of Object.entries(ROWS)) {
  need(placed.some((p) => boxes.includes(p.box)), `${ROW_NOTE[row]}沒有任務`);
}
// design B6 寫死實作框放 6 筆，要多過它才會出現「＋N 筆」。
const IMPLEMENT_LIMIT = 6;
const implementCount = placed.filter((p) => p.box === "實作").length;
need(implementCount > IMPLEMENT_LIMIT, `實作框的任務不到 ${IMPLEMENT_LIMIT + 1} 筆（現在 ${implementCount} 筆），不會出現「＋N 筆」`);
need(placed.some((p) => p.state === "running"), "沒有跑中的任務");
// 異常框的任務不算排隊：它是兩個狀態標籤貼壞了，不是在等工人。
need(placed.some((p) => p.state === "queued" && p.box !== "異常"), "沒有排隊的任務");
const HOUR = 3600 * 1000;
const age = (p) => (p.since === null ? null : now - p.since);
const waiting = placed.filter((p) => p.state === "waiting");
need(waiting.some((p) => age(p) !== null && age(p) > 24 * HOUR), "沒有等超過一天的 waiting");
need(waiting.some((p) => age(p) !== null && age(p) > 4 * HOUR && age(p) <= 24 * HOUR), "沒有等 4 小時到一天的 waiting");
for (const [box, name] of [["規格關卡", "規格關卡"], ["審查關卡", "審查關卡"], ["驗證關卡", "驗證關卡"], ["補資訊", "補資訊"], ["畫面分支", "畫面分支"]]) {
  need(waiting.some((p) => p.box === box), `沒有${name}等廠主的任務`);
}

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
