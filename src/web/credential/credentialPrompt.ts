import type { VersionInfo } from "../../shared/model.ts";
import { versionLabel } from "../version/versionLabel.ts";

// 輸入型別裡沒有任何憑證欄位：複製出去的話不可能帶 token。
export interface CredentialPromptInput {
  repo: string;
  source: string;
  version: VersionInfo | null;
  startedAt: string;
}

// 組出「複製給 agent」的那段話。
export function credentialPrompt({ repo, source, version, startedAt }: CredentialPromptInput): string {
  const ver =
    version === null || version.commit === null
      ? "版本未知"
      : `${versionLabel(version.merged_at)}（commit ${version.commit}）`;
  return [
    "控制台沒有 GitHub 憑證，請幫我處理。",
    `repo：${repo}`,
    `資料來源：${source}`,
    `控制台版本：${ver}`,
    `server 啟動時間：${versionLabel(startedAt)}`,
    "憑證從哪裡拿：server 啟動時跑一次 gh auth token（src/server/credential.ts）",
    "修好之後要重啟控制台。憑證只在啟動時讀一次，只重新整理頁面不會好。",
  ].join("\n");
}
