import { BoxIcon } from "../icons/index.ts";

export type StationIcon = (typeof BoxIcon)[keyof typeof BoxIcon];

export interface StationOf {
  station: string;
  label: string;
  icon: StationIcon | null;
}

// gates.json 的格名是「站名：格名」。以全形冒號切開；沒有冒號時站名為空、整個名字當格名。
// 站名對得到 BoxIcon 才有圖示。站名不另存一份，都從格名來。
export function stationOf(name: string): StationOf {
  const at = name.indexOf("：");
  if (at < 0) return { station: "", label: name, icon: null };
  const station = name.slice(0, at);
  const label = name.slice(at + 1);
  const icon = Object.hasOwn(BoxIcon, station) ? BoxIcon[station as keyof typeof BoxIcon] : null;
  return { station, label, icon };
}
