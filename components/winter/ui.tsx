import type { CSSProperties,ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { publicSearchUrl,serviceNameOf } from "@/lib/streaming";
import type { Work, Offer } from "./model";
import { feeLabels,hour,shortDay } from "./model";
import { Icon } from "./icons";
import catalog from "./plans.json";

export const plans: Record<string,typeof catalog.netflix> = catalog;
export const nameOf=(key:string)=>plans[key]?.name||serviceNameOf(key);
export const brand=(key:string)=>({"--brand":plans[key]?.color||"#c6d3ed"} as CSSProperties);
export const workLink=(id:number)=>"/work/"+id;
export type Actions={saved:number[];save:(id:number)=>void;detail:(w:Work)=>void};
export function Title({w}:{w:Work}){
  return <>{w.title.split(/(第[０-９0-9]+期)/).map((t,i)=>i%2?<span className="w-unit" key={i}>{t}</span>:t)}</>;
}
export function Cover({w,priority=false}:{w:Work;priority?:boolean}){
  const [failed,setFailed]=useState(false);
  if(failed||!w.cover)return <span className="w-missing"><Icon name="tv"/></span>;
  // 表紙は既存の配信元から直接表示し、画像変換を増やさない。
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={w.cover} alt="" referrerPolicy="no-referrer" loading={priority?"eager":"lazy"} onError={()=>setFailed(true)}/>;
}
export function Bookmark({w,actions}:{w:Work;actions:Actions}){
  const on=actions.saved.includes(w.id);
  return <button className="w-save" type="button" aria-label={w.title+(on?"をこの端末の保存から外す":"をこの端末に保存")} aria-pressed={on} onClick={()=>actions.save(w.id)}><Icon name="save"/></button>;
}
export function Platforms({w,service,onOpen}:{w:Work;service:string;onOpen:()=>void}){
  const keys=Object.keys(w.services);
  const first=service&&w.services[service]?service:Object.keys(plans).find(k=>w.services[k])||keys[0];
  return first?<button className="w-sites" style={brand(first)} onClick={onOpen} aria-label={w.title+"の配信先と料金"}><i/><span>{nameOf(first)}</span>{keys.length>1&&<b>ほか{keys.length-1}社</b>}<Icon name="next"/></button>:<span className="w-muted">配信先は未確認</span>;
}
export function DateLabel({w}:{w:Work}){
  return <span className="w-date"><b>{shortDay(w.start)}</b> {hour(w)}</span>;
}
export function Tiles({list,service,actions,showSites=false,showFee=false}:{list:Work[];service:string;actions:Actions;showSites?:boolean;showFee?:boolean}){
  return <div className="w-tiles">{list.map((w,i)=><article className="w-tile" key={w.id}>
    <Link href={workLink(w.id)} className="w-link">
      <div className="w-art"><Cover w={w} priority={i<4}/>{showSites&&<DateLabel w={w}/>}</div>
      <h3><Title w={w}/></h3>
    </Link>
    <Bookmark w={w} actions={actions}/>
    {showFee&&w.services[service]&&<button className="w-tile-fee" data-fee={w.services[service].fee} onClick={()=>actions.detail(w)}><Icon name={w.services[service].fee}/>{w.services[service].fee==="unknown"?(w.services[service].check||"")+" 配信後に確認":feeLabels[w.services[service].fee]}</button>}
    {showSites?<Platforms w={w} service={service} onOpen={()=>actions.detail(w)}/>:<button className="w-meta" onClick={()=>actions.detail(w)} aria-label={w.title+"の配信情報"}><Icon name="cal"/><DateLabel w={w}/><Icon name="next"/></button>}
  </article>)}</div>;
}
export function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const d=ref.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  return <dialog ref={ref} className="w-dialog" aria-labelledby="winter-dialog-title" onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <section>
      <div className="w-dialog-head"><h2 id="winter-dialog-title">{title}</h2><button aria-label="閉じる" onClick={close}><Icon name="x"/></button></div>
      {children}
    </section>
  </dialog>;
}
function External({url,children}:{url?:string|null;children:ReactNode}){
  return url?<a href={url} target="_blank" rel="noopener noreferrer">{children}<Icon name="arrow"/></a>:null;
}
export function PlanNotes({keys}:{keys:string[]}){
  return <><p>本編を対象プランの料金だけで見られる場合に見放題と表示します。期間限定の無料枠は別に数えます。</p>
    {keys.map(k=><section className="w-info" key={k} style={brand(k)}><h3>{nameOf(k)} <small>{plans[k]?.plan}</small></h3>
      <p>{plans[k]?.note}</p>{plans[k]?.urls.map((u,i)=><External key={u} url={u}>{i?"補足資料 "+i:"公式案内"}</External>)}</section>)}
    <p>時計は配信予定があり料金が未確認、横線は配信情報が未確認の作品です。配信後の確認日は目安です。</p></>;
}
function Details({w,k}:{w:Work;k:string}){
  const s:Offer|undefined=w.services[k],f=s?.fee||"absent";
  const tip=s?.note||(f==="unknown"?"配信予定あり。追加料金の有無は未確認です。":f==="included"?plans[k]?.note:f==="free"?"無料の対象話数や期間をご確認ください。":f==="absent"?"この配信先での発表は未確認です。":f==="channel"?"別のチャンネル契約が必要です。":"購入またはレンタル料金が必要です。");
  return <section className="w-info" style={brand(k)}>
    <h3>{nameOf(k)} {f==="included"&&<small>{plans[k]?.plan}</small>}</h3>
    <b data-fee={f}><Icon name={f}/>{feeLabels[f]}</b>
    <p>{tip}</p>{f==="unknown"&&<p className="w-amber">料金確認の目安　{s?.check?s.check+" 配信後":"配信開始後"}</p>}
    {s&&<><External url={s.url||publicSearchUrl(k,w.title)}>{s.url?"視聴ページ":"配信先で検索"}</External><External url={s.source}>配信の発表</External><External url={plans[k]?.urls[0]}>プランの条件</External></>}
  </section>;
}
export function WorkDetails({w,keys}:{w:Work;keys:string[]}){
  return <><div className="w-info-title"><div className="w-thumb"><Cover w={w}/></div><div><h3><Title w={w}/></h3><DateLabel w={w}/><p>{w.tv}</p></div></div>
    <Link className="w-linkout" href={workLink(w.id)}>作品ページ・通知登録へ <Icon name="next"/></Link>
    {keys.map(k=><Details key={k} w={w} k={k}/>)}{!keys.length&&<p>配信先は未確認です。</p>}</>;
}
