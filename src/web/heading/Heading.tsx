import type { ReactNode } from "react";

// 每一個標題都是主標題加副標題。主標題只放名字，數量、說明、狀態放副標題。
// title 與 sub 都必填：不給 sub 型別檢查就不過。
export function Heading({
  title,
  sub,
  order = 2,
}: {
  title: ReactNode;
  sub: ReactNode;
  order?: 2 | 3 | 4;
}): ReactNode {
  const H = `h${order}` as "h2" | "h3" | "h4";
  return (
    <div className="heading">
      <H className="heading-title">{title}</H>
      <p className="heading-sub">{sub}</p>
    </div>
  );
}
