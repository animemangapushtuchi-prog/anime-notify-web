import { test } from "node:test";
import assert from "node:assert/strict";
import { toOffer, groupOffers, lineup, bestDay, dayOrder, calendar } from "../components/winter/model.ts";
import fs from "node:fs";

const season = JSON.parse(fs.readFileSync(new URL("../content/upcoming/2027-winter.json",import.meta.url)));
const evidence = JSON.parse(fs.readFileSync(new URL("../scripts/upcoming/2027-winter.evidence.json",import.meta.url)));
const entries = evidence.streaming.map(x => ({
  anilistId:x.id, serviceKey:x.serviceKey, availability:x.availability,
  firstAvailableAt:x.firstDate ? Date.parse(x.firstDate+"T00:00:00+09:00")/1000 : null,
  weeklyTime:x.weeklyTime, title:String(x.id), coverImage:"",
}));
const works = lineup(season.works,entries,{});

test("放送が未発表の配信作品は配信日に分け、日付の件数に混ぜない",()=>{
  assert.equal(works.filter(w=>w.kind!=="stream").length,season.works.length);
  assert.equal(works.reduce((n,w)=>n+Object.keys(w.services).length,0),entries.length);
  assert.equal(bestDay([{start:"2027-01-09"},{start:"2027-01-01"},{start:"2027-01-09"}]),"2027-01-09");
  assert.equal(calendar("2027-02").length,28);
  assert.ok(dayOrder({slot:"8:00〜"})<dayOrder({slot:"24:00〜"}));
});
test("配信なしを推測せず、比較対象を重複なく集計する",()=>{
  const keys=[...new Set(entries.map(e=>e.serviceKey))];
  for(const k of keys)for(const l of keys)if(k!==l){
    const g=groupOffers(works,k,l);
    assert.equal(g.all.length,works.filter(w=>w.services[k]||w.services[l]).length);
    assert.equal(g.first.length,g.left.length+g.both.length);
    assert.equal(g.second.length,g.right.length+g.both.length);
    assert.equal(g.any.length,g.first.length+g.second.length-g.both.length);
    assert.equal(g.unknown.length,g.all.filter(w=>[w.services[k]?.fee,w.services[l]?.fee].includes("unknown")).length);
    assert.equal(g.different.length,g.all.filter(w=>w.services[k]?.fee!==w.services[l]?.fee).length);
  }
});
test("新しい明示情報を優先し、チャンネルとPrime Video本体を混同しない",()=>{
  const e={anilistId:204363,serviceKey:"prime-video",availability:"unknown"};
  assert.equal(toOffer(e).fee,"unknown");
  assert.equal(toOffer({...e,serviceKey:"anime-times"}).fee,"included");
  assert.equal(toOffer({...e,serviceKey:"netflix",availability:"rental"}).fee,"rental");
  assert.equal(toOffer({...e,serviceKey:"abema"}).fee,"free");
  assert.equal(toOffer({...e,weeklyTime:"25:00",firstAvailableAt:Date.parse("2027-01-31T00:00:00+09:00")/1000}).check,"2/1");
});
