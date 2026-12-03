import { Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import type { RelationView } from "./useRelations.ts";

export const LOADING = "讀取關係中";
export const UNREADABLE = "關係讀不到";
export const NO_CREDENTIAL_RELATIONS = "沒有憑證，讀不到關係";

// 關係區的那一行字。ok 時不畫，由後面的呈現接手。
export function RelationNotice({ relation }: { relation: RelationView }): ReactNode {
  if (relation.status === "ok") return null;
  if (relation.status === "loading") {
    return <MText className="relation-notice loading">{LOADING}</MText>;
  }
  if (relation.status === "no-credential") {
    return <MText className="relation-notice no-credential">{NO_CREDENTIAL_RELATIONS}</MText>;
  }
  return (
    <MText className="relation-notice unreadable" c="red">
      {UNREADABLE}
      {relation.reason ? `：${relation.reason}` : ""}
    </MText>
  );
}
