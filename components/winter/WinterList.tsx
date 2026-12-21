"use client";

import { useEffect,useState } from "react";
import { useAuth } from "@/lib/auth";
import { getUserPrefs,isSubscribedService } from "@/lib/subscriptions";
import { trackEvent } from "@/lib/track";
import Calendar from "./Calendar";
import Compare from "./Compare";
import { Icon } from "./icons";
import { Tiles,Dialog,WorkDetails,PlanNotes,nameOf,plans,brand } from "./ui";
import { bestDay,fees,feeKeys,groupOffers,normalize,orders,sortList,type Filter,type Order,type View,type Work } from "./model";
import type { Availability } from "@/lib/seasonStreaming";
import "./winter.css";

type State={
  view:View; svc:string; day:string; sort:Order; fee:Availability|"all"; other:string;
  filter:Filter; mine:boolean; marked:boolean; query:string; scoped:boolean;
};
type DialogType="a"|"b"|"all"|"order"|"guide"|Work;
const storage="animiru:winter:2027:bookmarks";
const views=[["covers","表紙","grid"],["dates","日付","cal"],["services","配信先","tv"]] as const;
const firstFee=(list:Work[],k:string)=>feeKeys.find(f=>list.some(w=>w.services[k]?.fee===f))||"all";
const aliases:Record<number,string>={204363:"サカモトデイズ",177704:"マッシュル"};
function restore(base:State,keys:string[],works:Work[]){
  const sp=new URLSearchParams(location.search);
  const next={...base};
  const view=sp.get("view");
  if(view==="dates"||view==="services"||view==="compare")next.view=view;
  const svc=sp.get("svc")||"";
  if(keys.includes(svc))next.svc=svc;
  const primary=next.svc||keys[0];
  const other=sp.get("other");
  next.other=keys.find(k=>k===other&&k!==primary)||keys.find(k=>k!==primary)||"";
  next.day=sp.get("day")||base.day;
  next.sort=(Object.keys(orders) as Order[]).find(o=>o===sp.get("sort"))||"pick";
  const fee=sp.get("fee");
  next.fee=fee==="all"?"all":feeKeys.find(f=>f===fee)||firstFee(works,primary);
  const filter=sp.get("filter");
  if(filter&&Object.hasOwn(groupOffers([],primary,next.other),filter))next.filter=filter as Filter;
  next.mine=sp.get("mine")==="1";
  next.scoped=sp.get("scoped")==="1";
  next.marked=sp.get("marked")==="1";
  next.query=sp.get("q")||"";
  return next;
}
function remember(state:State){
  const params=new URLSearchParams(location.search);
  const fields={...state,view:state.view==="covers"?"":state.view,sort:state.sort==="pick"?"":state.sort,
    mine:state.mine?"1":"",marked:state.marked?"1":"",scoped:state.scoped?"1":"",filter:state.filter==="all"?"":state.filter,
    day:state.day,other:state.other,
    fee:state.fee,query:"",q:state.query};
  for(const [key,v] of Object.entries(fields)) {if(v)params.set(key,v);else params.delete(key)}
  const qs=params.toString();
  history.replaceState(history.state,"",location.pathname+(qs?"?"+qs:"")+location.hash);
}

export default function WinterList({works,label,checked}:{works:Work[];label:string;checked:string}){
  const keys=[...new Set([...Object.keys(plans),...works.flatMap(w=>Object.keys(w.services))])].filter(k=>works.some(w=>w.services[k]));
  const scheduled=works.filter(w=>w.kind!=="stream");
  const base:State={view:"covers",svc:"",other:keys[1]||"",day:bestDay(scheduled),sort:"pick",query:"",filter:"all",
    marked:false,mine:false,scoped:false,fee:firstFee(works,keys[0])};
  const [state,setState]=useState(base);
  const {view,svc,other,day,sort,query,marked,mine,fee,filter,scoped}=state;
  const [dialog,setDialog]=useState<DialogType|null>(null);
  const [searching,setSearching]=useState(false);
  const [saved,setSaved]=useState<number[]>([]);
  const [temporary,setTemporary]=useState(false);
  const [subscriptions,setSubscriptions]=useState<string[]>([]);
  const {user}=useAuth();
  const a=svc||keys[0]||"",b=other||"";
  const compare=view==="compare",service=view==="services",dates=view==="dates";
  const feeView=service||compare;
  useEffect(()=>{
    function read(){
      const next=restore(base,keys,works);
      setState(next);setSearching(!!next.query);
      try {
        const ids:unknown=JSON.parse(localStorage.getItem(storage)||"[]");
        if(Array.isArray(ids))setSaved(ids.filter(Number.isInteger));
      }catch{setTemporary(true)}
    }
    read();window.addEventListener("popstate",read);
    return ()=>window.removeEventListener("popstate",read);
    // Only restore on navigation, never overwrite a selection during rendering.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[works]);
  useEffect(()=>{
    let active=true;
    if(user)getUserPrefs(user.uid).then(p=>{if(active)setSubscriptions(p.services)}).catch(()=>{});
    return ()=>{active=false};
  },[user]);
  function change(patch:Partial<State>,scroll=true){
    setDialog(null);
    const next={...state,...patch};
    setState(next);remember(next);
    if(scroll)window.scrollTo(0,0);
  }
  function choose(key:string,side:"a"|"b"|"all"){
    if(side==="b"){change({other:key,filter:"all"});return}
    const primary=key||keys[0];
    const peer=keys.find(k=>k===other&&k!==primary)||keys.find(k=>k!==primary)||"";
    if(key)trackEvent("filter");
    change({svc:key,other:peer,filter:"all",scoped:false,fee:firstFee(works,primary),mine:false});
  }
  const actions={
    saved,save:(id:number)=>{
      const ids=saved.includes(id)?saved.filter(v=>v!==id):[...saved,id];
      setSaved(ids);
      try{localStorage.setItem(storage,JSON.stringify(ids))}catch{setTemporary(true)}
    },
    detail:(w:Work)=>setDialog(w),
  };
  const needle=normalize(query);
  const visible=works.filter(w=>(!needle||normalize(w.title+(aliases[w.id]||"")).includes(needle))&&(!marked||saved.includes(w.id))&&
    (!mine||!user||!subscriptions.length||Object.keys(w.services).some(k=>isSubscribedService(nameOf(k),subscriptions))));
  const list=sortList(visible.filter(w=>!feeView?
    (!dates||w.start)&&(!svc||w.services[svc]):
    compare&&!scoped?true:w.services[a]&&(fee==="all"||w.services[a].fee===fee)),sort);
  const count=compare?list.filter(w=>w.services[a]||w.services[b]).length:list.length;
  const reset=()=>{setSearching(false);change({...base,view,svc:feeView?a:"",fee:feeView?"all":base.fee,other:b})};
  const sorting=<button className="w-button w-sort" onClick={()=>setDialog("order")}><Icon name="sort"/>{orders[sort]}<Icon name="down"/></button>;
  const picker=<button className="w-button w-picker" onClick={()=>setDialog("all")}><Icon name="tv"/>{mine?"契約中の配信先":svc?nameOf(svc):"すべての配信先"}<Icon name="down"/></button>;
  return <section className="winter27" data-view={view}>
    <div className="w-head">
      <div className="w-heading"><h1>{label}<span className="sr-only">一覧</span></h1>
        {!feeView&&<small>{count}作品</small>}</div>
      <div className="w-actions">
        <button aria-pressed={searching} aria-label="一覧から検索" onClick={()=>{setSearching(!searching);if(searching)change({query:""})}}><Icon name="search"/><span>一覧を検索</span></button>
        <button aria-pressed={marked} aria-label="この端末に保存した作品" onClick={()=>change({marked:!marked})}><Icon name="save"/><span>保存</span>{saved.length||null}</button>
      </div>
      <nav aria-label="冬アニメの表示方法">{views.map(([id,title,icon])=>
        <button key={id} aria-pressed={view===id||(id==="services"&&compare)}
          onClick={()=>change({view:id,filter:"all",scoped:false})}><Icon name={icon}/>{title}</button>)}</nav>
    </div>
    {searching&&<div className="w-search"><input type="search" aria-label="冬アニメを検索" placeholder="作品名で絞り込み" autoFocus value={query} onChange={e=>change({query:e.target.value},false)}/><button aria-label="検索を閉じる" onClick={()=>{setSearching(false);change({query:""})}}><Icon name="x"/></button></div>}
    {(marked||temporary)&&<p className="w-notice">{temporary?"この画面を閉じると保存が消えます。":"この端末に保存した作品です。通知登録は作品ページから行えます。"}</p>}
    {!feeView&&<div className="w-controls">
      {dates&&<h2>放送・配信の開始日</h2>}{picker}
      {!dates&&<>{keys.slice(0,3).map(k=><button key={k} className="w-quick" style={brand(k)} aria-pressed={svc===k} onClick={()=>choose(svc===k?"":k,"all")}><i/>{nameOf(k)}</button>)}{sorting}</>}
    </div>}
    {view==="covers"&&<Tiles list={list} actions={actions} service={svc} showSites/>}
    {dates&&list.length>0&&<Calendar date={day} list={list} service={svc} actions={actions} choose={d=>change({day:d})}/>}
    {service&&a&&<>
      <div className="w-controls w-services">
        <button className="w-provider" style={brand(a)} onClick={()=>setDialog("a")}><i/>{nameOf(a)}<Icon name="down"/></button>
        {b&&<button className="w-button" onClick={()=>change({view:"compare",scoped:fee!=="all"&&scoped,filter:"all"})}><Icon name="compare"/>配信先を比較</button>}
      </div>
      <div className="w-fees">{(["all",...feeKeys] as const).map(f=>{
        const n=visible.filter(w=>w.services[a]&&(f==="all"||w.services[a].fee===f)).length;
        if(!n&&f!=="all"&&f!==fee)return null;
        return <button key={f} data-fee={f} aria-pressed={f===fee} onClick={()=>change({fee:f,scoped:f!=="all"})}>
          {f!=="all"&&<Icon name={f}/>}<span>{f==="all"?"すべて":fees[f]}</span><b>{n}<small> 作品</small></b></button>;
      })}</div>
      <div className="w-controls w-caption"><h2>{fee==="included"?(plans[a]?.plan||"会員")+"で見放題":fee==="unknown"?"配信開始後に料金を確認":fee==="all"?"配信予定":fees[fee]}</h2>{sorting}</div>
      <Tiles list={list} service={a} actions={actions} showFee={fee==="all"||fee==="unknown"}/>
    </>}
    {compare&&a&&b&&<>
      <div className="w-controls w-compare-top"><h2>どこで見放題？</h2><button onClick={()=>setDialog("guide")}><Icon name="info"/>料金の見方</button>
        <button onClick={()=>change({view:"services",scoped:false,filter:"all"})}><Icon name="back"/>比較を閉じる</button>
      </div>
      {scoped&&fee!=="all"&&<button className="w-tag w-scope" aria-pressed={scoped} onClick={()=>change({scoped:!scoped,filter:"all"})}>{scoped?<>{nameOf(a)}の{fees[fee]}に限定 <Icon name="x"/></>:"比較範囲を絞る"}</button>}
      <Compare a={a} b={b} list={list} filter={filter} select={f=>change({filter:f})} scopeLabel={!scoped&&fee!=="all"?nameOf(a)+"の"+fees[fee]+"に限定":""} limit={()=>change({scoped:true,filter:"all"})} choose={setDialog} actions={actions} sort={sorting} reset={reset}/>
    </>}
    {((!compare&&!list.length)||(feeView&&!a)||(compare&&!b))&&<div className="w-empty"><h2>{feeView&&!a?"配信情報は確認中です":compare&&!b?"比較できる配信先がありません":marked&&!saved.length?"この端末に保存した作品はありません":"条件に合う作品がありません"}</h2><button className="w-button" onClick={()=>{setSearching(false);change(base)}}>表紙の一覧に戻る</button></div>}
    <p className="w-credit">放送・公開日を{checked}に確認　｜　表紙はAniList</p>
    {dialog&&<Dialog close={()=>setDialog(null)} title={typeof dialog==="object"?"配信先と料金":dialog==="order"?"並べ替え":dialog==="guide"?"見放題の数え方":"配信先を選ぶ"}>
      {typeof dialog==="object"?<WorkDetails w={dialog} keys={compare?[a,b]:service?[a]:Object.keys(dialog.services)}/>:dialog==="guide"?<PlanNotes keys={[a,b]}/>:dialog==="order"?
        (Object.keys(orders) as Order[]).map(o=><button className="w-choice" key={o} aria-pressed={sort===o} onClick={()=>change({sort:o})}>{orders[o]}{o===sort&&<Icon name="check"/>}</button>):
        <>
          {dialog==="all"&&<button className="w-choice" aria-pressed={!svc&&!mine} onClick={()=>choose("","all")}>すべての配信先</button>}
          {dialog==="all"&&user&&!!subscriptions.length&&<button className="w-choice" aria-pressed={mine} onClick={()=>{trackEvent("filter");change({mine:!mine,svc:"",other:keys[1]||"",fee:firstFee(works,keys[0])})}}>契約中の配信先</button>}
          <p>数字は配信予定の作品数です。</p>
          {keys.filter(k=>!compare||k!==(dialog==="a"?b:a)).map(k=><button key={k} className="w-choice" style={brand(k)} aria-pressed={k===(dialog==="all"?svc:dialog==="a"?a:b)} onClick={()=>choose(k,dialog)}><i/>{nameOf(k)}<b>{works.filter(w=>w.services[k]).length}作品</b></button>)}
        </>}
    </Dialog>}
  </section>;
}
