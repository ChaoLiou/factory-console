import { describe, expect, it } from "vitest";
import { parseContext } from "./glossary.ts";
import { parseBlockHelp } from "./blockHelp.ts";

const FRAGMENT = `# CONTEXT.md

## 工廠運作

### 工廠 (factory)

工廠是產出產品的地方。

_避免_：作坊

## 這個產品

### 等級 (grade)

等級是格的別名。

<!-- 註解 -->

### 區塊說明

#### 待決定

##### 這一區是什麼

列出等廠主決定的任務。

##### 名詞與筆數

**待決定**：筆數是 \`fac-needs-decision\` 的任務數。

##### 你該怎麼做

先看最舊的那一筆，再回答。

想了解更多：等級

#### 狀態

##### 這一區是什麼

工廠現在的狀態。

##### 名詞與筆數

每個數字是任務數。

#### 壞掉的

##### 名詞與筆數

沒有說明那一節。

### 學習順序

1. 工廠
2. 等級
3. 不存在的名詞
`;

describe("parseBlockHelp", () => {
  const r = parseBlockHelp(FRAGMENT);

  it("三節都有：what、terms、todo、learn", () => {
    const b = r.blocks.find((x) => x.name === "待決定");
    expect(b).toEqual({
      name: "待決定",
      what: "列出等廠主決定的任務。",
      terms: "**待決定**：筆數是 `fac-needs-decision` 的任務數。",
      todo: "先看最舊的那一筆，再回答。",
      learn: "等級",
    });
  });

  it("沒有『你該怎麼做』時 todo 是 undefined，learn 也省略", () => {
    const b = r.blocks.find((x) => x.name === "狀態")!;
    expect(b.todo).toBeUndefined();
    expect(b.learn).toBeUndefined();
    expect("todo" in b).toBe(false);
  });

  it("缺『這一區是什麼』的區塊不出現在 blocks", () => {
    expect(r.blocks.map((x) => x.name)).toEqual(["待決定", "狀態"]);
  });

  it("學習順序：順序、內文去掉 _避免_ 與註解，找不到的名詞 body 是 null 且不丟例外", () => {
    expect(r.lessons).toEqual([
      { order: 1, name: "工廠", body: "工廠是產出產品的地方。" },
      { order: 2, name: "等級", body: "等級是格的別名。" },
      { order: 3, name: "不存在的名詞", body: null },
    ]);
  });

  it("沒有這兩節時回空陣列", () => {
    expect(parseBlockHelp("# x\n")).toEqual({ blocks: [], lessons: [] });
  });

  it("同名區塊先到的算", () => {
    const t = "### 區塊說明\n\n#### A\n\n##### 這一區是什麼\n\n一\n\n#### A\n\n##### 這一區是什麼\n\n二\n";
    expect(parseBlockHelp(t).blocks.map((b) => b.what)).toEqual(["一"]);
  });

  it("『區塊說明』底下的條目不會被 parseContext 當成名詞", () => {
    const terms = parseContext(FRAGMENT).map((e) => e.term);
    expect(terms).toContain("工廠");
    expect(terms).not.toContain("區塊說明");
    expect(terms).not.toContain("學習順序");
    expect(terms).not.toContain("待決定");
  });
});
