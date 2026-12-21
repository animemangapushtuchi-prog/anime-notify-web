import { useState } from "react";
import Link from "@/components/Link";
import { bestDay,calendar,days,dayOrder,hour,shortDay,weekday, type Work } from "./model";
import { Icon } from "./icons";
import { Bookmark,Cover,Platforms,Title,workLink,type Actions } from "./ui";

type Props={list:Work[];date:string;choose:(d:string)=>void;service:string;actions:Actions};
// 一覧には代表局だけを表示。放送局の全表記は作品の詳細に残す。
function channelLabel(tv:string){
  const [main,...others]=tv.split("・");
  const name=main.replace(/[（「].*$/,"").replace(/(系(?:列)?)(?:全国)?(?:\d+局)?(?:ネット)?$/,"$1").replace(/ほか.*$/,"");
  return name+(others.length||tv.includes("ほか")?"ほか":"");
}
export default function Calendar({list,date,choose,service,actions}:Props){
  const [expand,setExpand]=useState(false);
  const available=new Set(list.map(w=>w.start).filter(Boolean).sort());
  const months=[...new Set([...available].map(d=>d.slice(0,7)))];
  const day=available.has(date)?date:date==="all"?"":bestDay(list);
  const month=(day||months[0]||"").slice(0,7);
  const choices=calendar(month);
  const [year,m]=month.split("-");
  const mi=months.indexOf(month);
  const dates=[...available].filter(d=>d.length===10);
  const index=dates.indexOf(day);
  const first=day||dates[0];
  const week=first?.length===10?Array.from({length:7},(_,i)=>{
    const d=new Date(first+"T00:00:00Z");
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7+i);
    return d.toISOString().slice(0,10);
  }):[];
  const rows=list.filter(w=>!day||w.start===day).sort((a,b)=>a.start.localeCompare(b.start)||dayOrder(a).localeCompare(dayOrder(b)));
  function select(d:string){choose(d);setExpand(false)}
  const changeMonth=(delta:number)=>{
    const next=months[mi+delta];
    const d=[...available].find(v=>v.startsWith(next));
    if(d)choose(d);
  };
  const dateButton=(iso:string,strip=false)=><button key={iso} disabled={!available.has(iso)} onClick={()=>select(iso)}
    aria-label={shortDay(iso)} aria-pressed={iso===day} data-weekday={weekday(iso)}>
    {strip&&<small>{days[weekday(iso)]}</small>}{strip&&iso.slice(0,7)!==month?Number(iso.slice(5,7))+"/":""}{Number(iso.slice(8))}
  </button>;
  return <div className="w-dates">
    <aside>
      <div className="w-week">
        <button aria-label="前の開始日" disabled={index<=0} onClick={()=>select(dates[index-1])}><Icon name="back"/></button>
        <button onClick={()=>setExpand(!expand)} aria-expanded={expand}><Icon name="cal"/>{year}年{Number(m)}月<Icon name="down"/></button>
        <button aria-label="次の開始日" disabled={index>=dates.length-1} onClick={()=>select(dates[index+1])}><Icon name="next"/></button>
      </div>
      {!expand&&<div className="w-strip">{week.map(d=>dateButton(d,true))}</div>}
      <div className="w-month" data-expanded={expand}>
        <div className="w-month-top">
          <button aria-label="前の月" onClick={()=>changeMonth(-1)} disabled={mi<=0}><Icon name="back"/></button>
          <strong>{year}年{Number(m)}月</strong>
          <button aria-label="次の月" onClick={()=>changeMonth(1)} disabled={mi>=months.length-1}><Icon name="next"/></button>
        </div>
        <div className="w-days">
          {[..."月火水木金土日"].map(s=><span key={s}>{s}</span>)}
          {choices.length>0&&Array.from({length:(weekday(choices[0])+6)%7},(_,i)=><i key={i}/>)}
          {choices.map(d=>dateButton(d))}
        </div>
        <p>● 放送・配信・公開が始まる日</p>
        <button className="w-button" onClick={()=>select("all")}>日付を絞らずに見る</button>
      </div>
    </aside>
    <section>
      <h2 className="w-dayheading" aria-live="polite">{day?shortDay(day).replace("/","月").replace("（","日（"):"すべての開始日"} <small>{rows.length}作品</small></h2>
      {rows.map(w=><article className="w-row" key={w.id}>
        <Link className="w-agenda" href={workLink(w.id)}>
          <div className="w-thumb"><Cover w={w}/></div>
          <div className="w-time"><b>{!day&&shortDay(w.start)+" "}{hour(w)}</b><span title={w.tv}>{channelLabel(w.tv)}</span></div>
          <h3><Title w={w}/></h3>
        </Link>
        <Platforms service={service} w={w} onOpen={()=>actions.detail(w)}/>
        <Bookmark w={w} actions={actions}/>
      </article>)}
    </section>
  </div>;
}
