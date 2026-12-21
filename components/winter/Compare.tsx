import { useState,useRef,useEffect } from "react";
import Link from "@/components/Link";
import { Icon } from "./icons";
import { feeLabels,groupOffers,type Filter,type Work } from "./model";
import { Bookmark,Cover,DateLabel,Dialog,Tiles,Title,brand,plans,nameOf,workLink,type Actions } from "./ui";
import type { ReactNode } from "react";

type Props={
  scopeLabel:string;limit:()=>void;list:Work[];a:string;b:string;filter:Filter;select:(filter:Filter)=>void;
  choose:(which:"a"|"b")=>void;actions:Actions;sort:ReactNode;reset:()=>void;
};
function Mark({w,k,actions}:{w:Work;k:string;actions:Actions}){
  const s=w.services[k],f=s?.fee||"absent";
  const timing=f==="unknown"?(s?.check?s.check+" 配信後":"配信開始後")+"に確認":"";
  return <button className="w-mark" data-fee={f} onClick={()=>actions.detail(w)} aria-label={w.title+" "+nameOf(k)+" "+feeLabels[f]+timing}>
    <span><Icon name={f}/><span className="w-mark-label">{feeLabels[f]}</span></span>{timing&&<small>{timing}</small>}
  </button>;
}

export default function Compare({list,a,b,filter,select,choose,actions,sort,reset,scopeLabel,limit}:Props){
  const [panel,setPanel]=useState<"filters"|"counts"|null>(null);
  const brands=useRef<HTMLDivElement>(null);
  const [pinned,setPinned]=useState(false);
  useEffect(()=>{
    if(!brands.current)return;
    const observer=new IntersectionObserver(([entry])=>setPinned(entry.boundingClientRect.bottom<1));
    observer.observe(brands.current);
    return ()=>observer.disconnect();
  },[]);
  const groups=groupOffers(list,a,b);
  const names:Record<Filter,string>={all:"配信予定",first:nameOf(a)+"で見放題",second:nameOf(b)+"で見放題",any:"見放題",both:"両方で見放題",left:nameOf(a)+"のみ",right:nameOf(b)+"のみ",unknown:"料金未確認",different:"確認状況が違う作品",free:"無料枠",rental:"都度課金"};
  const visible=groups[filter];
  const both=filter==="both";
  const overlap=groups.unknown.filter(w=>[w.services[a]?.fee,w.services[b]?.fee].includes("included")).length;
  function pick(id:Filter){setPanel(null);select(filter===id?"all":id)}
  function company(k:string,side:"a"|"b",compact=false){
    const key=side==="a"?"first":"second";
    return <div className="w-brand" style={brand(k)} key={side}>
      <button className="w-brand-btn" onClick={()=>choose(side)} aria-label={nameOf(k)+" 配信先を変更"}>
        <b>{nameOf(k)}<Icon name="down"/></b><small>{plans[k]?.plan}</small>
      </button>
      {!compact&&<button className="w-total" aria-pressed={filter===key} onClick={()=>pick(key)}><span>見放題</span><b>{groups[key].length}</b>作品</button>}
    </div>;
  }
  function row(k:Filter){
    return <button className="w-bucket" key={k} onClick={()=>pick(k)} aria-pressed={filter===k}>
      {k==="both"||k==="left"||k==="right"?<span className="w-venn" data-side={k}/>:k==="unknown"?<Icon name="unknown"/>:null}
      {names[k]}<b>{groups[k].length}<small> 作品</small></b></button>;
  }
  const summary=<>
    {row("any")}{row("left")}{row("both")}{row("right")}
    <p>「のみ」は片方で見放題を確認した作品です。独占配信とは限りません。</p>
    {row("unknown")}{overlap>0&&<p>うち{overlap}作品はもう一方で見放題です。</p>}
  </>;
  return <section className="w-comparison">
    <aside className="w-summary">
      <div ref={brands} className="w-brands">{company(a,"a")}{company(b,"b")}</div>
      <div className="w-mobile-count">{row("both")}<button onClick={()=>setPanel("counts")}>内訳<Icon name="next"/></button></div>
      <div className="w-count-card">{summary}{row("all")}</div>
    </aside>
    <div className="w-results">
      <div className="w-controls">
        <h2 aria-live="polite">{filter==="all"?"配信予定":"該当"} <b>{visible.length}</b>作品</h2>
        <button onClick={()=>setPanel("filters")} aria-pressed={filter!=="all"}><Icon name="filter"/>絞り込み</button>
        {sort}
      </div>
      {filter!=="all"&&<button className="w-tag" onClick={()=>pick("all")}>{names[filter]} <Icon name="x"/></button>}
      <div className="w-table">
        <div className="w-columns" data-pinned={pinned}>
          <strong className="w-key">{(Object.keys(feeLabels) as (keyof typeof feeLabels)[]).filter(f=>visible.some(w=>[a,b].some(k=>(w.services[k]?.fee||"absent")===f))).map(f=><span data-fee={f} key={f}><Icon name={f}/>{feeLabels[f]}</span>)}</strong>
          {company(a,"a",true)}{company(b,"b",true)}
          <span>保存</span>
        </div>
        {!visible.length?<div className="w-empty">該当する作品はありません<button className="w-button" onClick={reset}>条件を解除</button></div>
        :both?<Tiles list={visible} actions={actions} service={a}/>:
        visible.map(w=><article className="w-compare-row" key={w.id}>
          <Link className="w-row-link" href={workLink(w.id)}>
            <div className="w-thumb"><Cover w={w}/></div><div><h3><Title w={w}/></h3><DateLabel w={w}/></div>
          </Link>
          <Mark w={w} k={a} actions={actions}/><Mark w={w} k={b} actions={actions}/>
          <Bookmark w={w} actions={actions}/>
        </article>)}
      </div>
    </div>
    {panel&&<Dialog title={panel==="counts"?"見放題の内訳":"作品を絞り込む"} close={()=>setPanel(null)}>
      {panel==="counts"?<>{summary}{row("all")}</>:<>
        {scopeLabel&&<button className="w-choice" onClick={()=>{setPanel(null);limit()}}>{scopeLabel}</button>}{row("all")}{row("different")}{row("first")}{row("second")}{row("both")}{row("unknown")}
        {groups.free.length>0&&row("free")}{groups.rental.length>0&&row("rental")}
        <p>「確認状況が違う作品」には、片方の料金や配信が未確認の作品も含みます。</p>
      </>}
    </Dialog>}
  </section>;
}
