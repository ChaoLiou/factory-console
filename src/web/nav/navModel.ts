import type { Route } from "../route.ts";

export type NavKey = "home" | "specs";
// href 是 null 的是最後一段，畫純文字。
export interface Crumb {
  label: string;
  href: string | null;
}
export interface NavView {
  current: NavKey | null;
  crumbs: Crumb[];
}

const HOME: Crumb = { label: "首頁", href: "#/" };
const SPECS: Crumb = { label: "規格列表", href: "#/specs" };

// 名稱與編號原字照 Route 給的，不編碼、不截斷。換行靠樣式。
export function navModel(route: Route): NavView {
  switch (route.page) {
    case "home":
    case "m-home":
    case "m-spec":
    case "m-answer":
      return { current: "home", crumbs: [] };
    case "specs":
      return { current: "specs", crumbs: [] };
    case "spec":
      return { current: "specs", crumbs: [HOME, SPECS, { label: route.name, href: null }] };
    case "done":
      return { current: null, crumbs: [HOME, { label: "已完成", href: null }] };
    case "task":
      return {
        current: null,
        crumbs: [HOME, { label: `#${route.number ?? route.raw}`, href: null }],
      };
  }
}
