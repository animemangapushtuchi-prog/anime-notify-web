import type { Availability, PublicEntry } from "@/lib/seasonStreaming";
import type { ScheduledWork } from "@/lib/upcoming";

export const fees = {
  included: "見放題", free: "無料枠", unknown: "料金未確認", rental: "都度課金", channel: "別契約",
};
export type Fee = Availability | "absent";
export const feeLabels = { ...fees, absent: "配信未確認" };
export const feeKeys = Object.keys(fees) as Availability[];
export type Offer = { fee: Availability; check?: string; source?: string; url?: string; note?: string };
export type Work = Omit<ScheduledWork, "kind"> & {
  kind: ScheduledWork["kind"] | "stream";
  services: Partial<Record<string, Offer>>;
};
export type View = "covers" | "dates" | "services" | "compare";
export const orders = { pick: "注目作から", old: "開始日順", new: "新しい順", name: "作品名順" };
export type Order = keyof typeof orders;
export type Filter = "all" | "first" | "second" | "both" | "left" | "right" | "any" | "unknown" | "different" | "free" | "rental";
export const days = "日月火水木金土";
export function weekday(iso: string) {
  return new Date(iso + "T00:00:00Z").getUTCDay();
}
export function shortDay(iso: string) {
  if (!iso) return "開始日未定";
  const [, m,d] = iso.split("-").map(Number);
  return d ? m + "/" + d + "（" + days[weekday(iso)] + "）" : m + "月予定";
}
export function hour(w: Work) {
  if(w.kind==="movie") return "映画公開";
  if(w.kind==="stream") return "配信開始";
  return w.slot.match(/\d{1,2}:\d\d/)?.[0] ?? "時刻未定";
}
export function dayOrder(w:Work) {
  return hour(w).includes(":") ? hour(w).padStart(5,"0") : "99:99";
}
export function bestDay(list: Work[]) {
  const counts = new Map<string, number>();
  for(const w of list) if(w.start.length===10) counts.set(w.start,(counts.get(w.start)??0)+1);
  return [...counts.keys()].sort((a,b)=>counts.get(b)!-counts.get(a)!||a.localeCompare(b))[0] || "";
}
export function calendar(month: string) {
  const [y,m] = month.split("-").map(Number);
  if(!y||!m) return [];
  return Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>month+"-"+String(i+1).padStart(2,"0"));
}
export function normalize(s: string) {
  return s.normalize("NFKC").toLowerCase().replace(/[\s・！!]/g,"").replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
}
export function sortList(list: Work[], order: Order) {
  if(order==="pick") return list;
  return [...list].sort((a,b)=>order==="name"?a.title.localeCompare(b.title,"ja"):
    !a.start||!b.start?Number(!a.start)-Number(!b.start):
    (a.start.localeCompare(b.start)||dayOrder(a).localeCompare(dayOrder(b)))*(order==="new"?-1:1));
}
export function groupOffers(list: Work[], first: string, second: string) {
  const result:Record<Filter,Work[]>={all:[], first:[],second:[],both:[],left:[],right:[],any:[],unknown:[],different:[],free:[],rental:[]};
  for(const w of list) {
    const a=w.services[first]?.fee,b=w.services[second]?.fee;
    if(!a&&!b) continue;
    result.all.push(w);
    if(a!==b)result.different.push(w);
    if(a==="included")result.first.push(w);
    if(b==="included")result.second.push(w);
    if(a==="included"||b==="included") {
      result.any.push(w);
      result[a===b?"both":a==="included"?"left":"right"].push(w);
    }
    for(const k of ["unknown","free","rental"] as const) if(a===k||b===k)result[k].push(w);
  }
  return result;
}
export type Groups=ReturnType<typeof groupOffers>;

// 作品別の明記を優先。配信予定があるだけでは会員特典に含めない。
const announcements:Record<string,[Availability,string,string]> = {
  "204363:abema":["free","第2期の放送期間中、最新話まで全話無料。","https://times.abema.tv/articles/-/10297579"],
  "213360:abema":["free","新作配信期間中、最新話まで全話無料。","https://www.aniplex.co.jp/lineup/akane-banashi_2/"],
  "204363:telasa":["included","見放題プランとレンタルの両方で配信予定。","https://sakamotodays.jp/onair/"],
  "209224:telasa":["included","見放題プランで配信予定。","https://dankatsu.com/onair/"],
  "209661:telasa":["included","見放題プランで配信予定。","https://zatsuyofuyo-pr.com/"],
};
const http=(s?:string|null)=>s&&/^https?:\/\//i.test(s)?s:undefined;
export function toOffer(e:PublicEntry):Offer {
  const {anilistId:id, serviceKey:key}=e;
  const offer:Offer={fee:e.availability,source:http(e.sourceUrl),url:http(e.watchUrl)};
  if(offer.fee!=="unknown")return offer;
  const specific=announcements[id+":"+key];
  if(specific){
    [offer.fee,offer.note,offer.source]=specific;
  }else if(["netflix","disney-plus","anime-times"].includes(key)){
    // Netflix は広告なし、アニメタイムズは独立したチャンネル契約での判定。
    offer.fee="included";
  }else if(e.firstAvailableAt){
    const batch=id===174427&&(key==="prime-video"||key==="fod");
    const at=new Date((e.firstAvailableAt+9*3600)*1000);
    if(batch||Number(e.weeklyTime?.split(":")[0])>=24)at.setUTCDate(at.getUTCDate()+1);
    offer.check=(at.getUTCMonth()+1)+"/"+at.getUTCDate();
  }
  return offer;
}
export function lineup(scheduled:ScheduledWork[],entries:PublicEntry[],pop:Record<number,number>):Work[]{
  const map=new Map<number,Work>();
  for(const w of scheduled)map.set(w.id,{...w,services:{}});
  for(const e of entries){
    let w=map.get(e.anilistId);
    if(!w) {
      w={id:e.anilistId,title:e.title,kind:"stream",start:"",slot:"",tv:"",sourceUrl:http(e.sourceUrl)??"",cover:e.coverImage,services:{}};
      map.set(w.id,w);
    }
    if(w.kind==="stream"&&e.firstAvailableAt){
      const day=new Date((e.firstAvailableAt+9*3600)*1000).toISOString().slice(0,10);
      if(!w.start||day<w.start)w.start=day;
    }
    if(!w.services[e.serviceKey]) w.services[e.serviceKey]=toOffer(e);
  }
  return [...map.values()].sort((a,b)=>(pop[b.id]||0)-(pop[a.id]||0));
}
