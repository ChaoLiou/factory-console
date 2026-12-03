// 讀取來源的介面。github.ts 與 seed.ts 各實作一份，回一樣的形狀。

export interface IssueRef {
  number: number;
  title: string;
  body: string;
  state: "open" | "closed";
  labels: string[];
  created_at: string;
  closed_at?: string;
}

export type TimelineEvent =
  | { type: "labeled" | "unlabeled"; label: string; at: string; actor: string }
  | { type: "commented"; body: string; at: string; actor: string }
  | { type: "cross-referenced"; pull_number: number; at: string }
  | { type: "closed" | "reopened"; at: string; actor: string };

export interface Review {
  state: string;
  body: string;
  at: string;
  actor: string;
}

export interface PullComment {
  body: string;
  at: string;
  actor: string;
}

export type CiState = "success" | "failure" | "pending" | "none";

export interface PullInfo {
  number: number;
  title: string;
  body: string;
  branch: string;
  state: "open" | "closed" | "merged";
  head_sha: string;
  ci: CiState;
  reviews: Review[];
  comments: PullComment[];
}

export interface SpecFile {
  path: string; // 例：specs/console/design.md
  content: string;
  sha: string;
}

export interface EvidenceFile {
  name: string; // 相對於 .factory/evidence/pr-<編號>/
  size: number;
}

export interface EvidenceBlob {
  name: string;
  data: Uint8Array;
}

export interface ReadSource {
  listTasks(): Promise<IssueRef[]>;
  getTimeline(number: number): Promise<TimelineEvent[]>;
  listPulls(): Promise<PullInfo[]>;
  getPull(number: number): Promise<PullInfo | undefined>;
  getDiff(number: number): Promise<string | undefined>;
  // 預設分支上 specs/ 底下的檔案
  listSpecFiles(): Promise<SpecFile[]>;
  // PR head commit 上 .factory/evidence/pr-<編號>/ 底下的檔案
  listEvidence(number: number): Promise<EvidenceFile[]>;
  readEvidence(number: number, path: string): Promise<EvidenceBlob | undefined>;
}
