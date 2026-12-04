import { serviceAccent } from "@/components/ServiceIcon";
import { rankServices, serviceNameOf, type ListWork } from "@/lib/animeList";

// 配信サービスを色の点で並べる（季節のページの表紙カード・上部）。読み上げと検索エンジン向けにサービス名も入れる
export default function Dots({ w, max = 6, size = 8, preferred }: { w: ListWork; max?: number; size?: number; preferred?: Set<string> }) {
  const list = rankServices(w.services, preferred);
  if (!list.length) return null;
  return (
    <span className="flex items-center gap-1" title={list.map((s) => serviceNameOf(s.key)).join("・")}>
      {list.slice(0, max).map((s) => (
        <span key={s.key} aria-hidden="true" className="block rounded-full" style={{ width: size, height: size, backgroundColor: serviceAccent(s.key) }} />
      ))}
      {list.length > max && <span aria-hidden="true" className="num ml-0.5 text-[11px] text-[#8f98ab]">+{list.length - max}</span>}
      <span className="sr-only">配信：{list.map((s) => serviceNameOf(s.key)).join("・")}</span>
    </span>
  );
}
