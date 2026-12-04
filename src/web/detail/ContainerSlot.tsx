import { Card, Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import { Heading } from "../heading/Heading.tsx";

// 只留位置。不呼叫任何容器或 log 的資料。
export function ContainerSlot(): ReactNode {
  return (
    <section data-block="container" aria-label="容器">
      <Heading title="容器" sub="狀態與 log 還沒接" />
      <Card withBorder>
        <MText>容器狀態與 log 在 #59</MText>
      </Card>
    </section>
  );
}
