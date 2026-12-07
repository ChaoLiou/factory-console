import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type {
  EvidenceBlob,
  EvidenceFile,
  IssueRef,
  PullInfo,
  RawRelations,
  ReadSource,
  SpecFile,
  TimelineEvent,
} from "./types.ts";

interface SeedIssue extends IssueRef {
  timeline: TimelineEvent[];
  relations?: Partial<RawRelations>;
}
interface SeedPull extends PullInfo {
  diff: string;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function sha1(text: string): string {
  return createHash("sha1").update(text).digest("hex");
}

function walk(dir: string, rel = ""): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const r = rel ? `${rel}/${name}` : name;
    if (statSync(join(dir, name)).isDirectory()) out.push(...walk(join(dir, name), r));
    else out.push(r);
  }
  return out;
}

// 讀 seed/ 的來源。回的形狀跟 github.ts 一樣。每一次呼叫重讀。
// delayMs：預覽用。每讀一筆（PR、規格檔案、時間線、關係）等那麼多毫秒，讀取畫面才錄得到。
export function createSeedSource(seedDir: string, opts: { delayMs?: number } = {}): ReadSource {
  const delayMs = opts.delayMs ?? 0;
  const pause = (): Promise<void> => (delayMs > 0 ? new Promise((r) => setTimeout(r, delayMs)) : Promise.resolve());
  const issues = () => readJson<{ issues: SeedIssue[] }>(join(seedDir, "issues.json")).issues;
  const pulls = () => readJson<{ pulls: SeedPull[] }>(join(seedDir, "pulls.json")).pulls;
  const strip = ({ diff: _diff, ...pull }: SeedPull): PullInfo => pull;

  const source: ReadSource = {
    async listTasks() {
      return issues().map(({ timeline: _t, relations: _r, ...issue }) => ({
        ...issue,
        updated_at: issue.updated_at ?? issue.created_at,
      }));
    },
    async getRelations(number): Promise<RawRelations> {
      await pause();
      const r = issues().find((i) => i.number === number)?.relations;
      const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => typeof n === "number") : []);
      return {
        ...(typeof r?.parent === "number" ? { parent: r.parent } : {}),
        sub_issues: nums(r?.sub_issues),
        blocked_by: nums(r?.blocked_by),
        mentioned_by: nums(r?.mentioned_by),
      };
    },
    async getTimeline(number) {
      await pause();
      return issues().find((i) => i.number === number)?.timeline ?? [];
    },
    async listPulls(onProgress) {
      const all = pulls().map(strip);
      onProgress?.(0, all.length);
      for (let i = 0; i < all.length; i++) {
        await pause();
        onProgress?.(i + 1, all.length);
      }
      return all;
    },
    async getPull(number) {
      const p = pulls().find((x) => x.number === number);
      return p ? strip(p) : undefined;
    },
    async getDiff(number) {
      return pulls().find((x) => x.number === number)?.diff;
    },
    async listSpecFiles(onProgress): Promise<SpecFile[]> {
      const root = join(seedDir, "specs");
      const rels = walk(root);
      onProgress?.(0, rels.length);
      const out: SpecFile[] = [];
      for (const rel of rels) {
        await pause();
        const content = readFileSync(join(root, rel), "utf8");
        out.push({ path: `specs/${rel}`, content, sha: sha1(content) });
        onProgress?.(out.length, rels.length);
      }
      return out;
    },
    // 輪詢用。讀檔，不暫存，所以不看 known。
    async listSpecFilesLight(): Promise<SpecFile[]> {
      return source.listSpecFiles();
    },
    async listEvidence(number): Promise<EvidenceFile[]> {
      const dir = join(seedDir, "evidence", `pr-${number}`);
      return walk(dir).map((name) => ({ name, size: statSync(join(dir, name)).size }));
    },
    async readEvidence(number, path): Promise<EvidenceBlob | undefined> {
      const segments = path.split("/");
      if (segments.some((s) => s === "" || s === "." || s === ".." || s.includes("\\"))) return undefined;
      const dir = join(seedDir, "evidence", `pr-${number}`);
      if (!walk(dir).includes(path)) return undefined;
      return { name: segments[segments.length - 1] as string, data: new Uint8Array(readFileSync(join(dir, path))) };
    },
  };
  return source;
}
