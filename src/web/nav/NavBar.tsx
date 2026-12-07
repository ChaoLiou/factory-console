import { List } from "@mantine/core";
import type { Route } from "../route.ts";
import { navModel, type Crumb, type NavKey } from "./navModel.ts";

const ITEMS: { key: NavKey; label: string; href: string }[] = [
  { key: "home", label: "首頁", href: "#/" },
  { key: "specs", label: "規格列表", href: "#/specs" },
];

export function MainNav({ current }: { current: NavKey | null }) {
  return (
    <nav aria-label="主導覽" className="main-nav">
      {ITEMS.map((i) => (
        <a
          key={i.key}
          href={i.href}
          className={i.key === current ? "main-nav-item current" : "main-nav-item"}
          aria-current={i.key === current ? "page" : undefined}
        >
          {i.label}
        </a>
      ))}
    </nav>
  );
}

export function Breadcrumb({ crumbs }: { crumbs: Crumb[] }) {
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label="麵包屑">
      <List type="ordered" listStyleType="none" className="breadcrumb">
        {crumbs.map((c, i) => (
          <List.Item key={i}>{c.href === null ? c.label : <a href={c.href}>{c.label}</a>}</List.Item>
        ))}
      </List>
    </nav>
  );
}

export function NavBar({ route }: { route: Route }) {
  const v = navModel(route);
  return (
    <div className="nav-bar">
      <MainNav current={v.current} />
      <Breadcrumb crumbs={v.crumbs} />
    </div>
  );
}
