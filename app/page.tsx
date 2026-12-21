import Link from "@/components/Link";
import type { Metadata } from "next";
import { HomeCover, HomeLibrary, HomeMenu, HomePanels } from "@/components/home/HomeControls";
import { fetchSeasonPopular } from "@/lib/anilist";
import { listOsusume } from "@/lib/osusume";
import { latestSeasonKeyWithData, getPublishedEntries } from "@/lib/seasonStreamingServer";
import { adjacentSeasonKey, currentSeasonKey, seasonInfo } from "@/lib/season";
import { seasonSchedule } from "@/lib/upcoming";
import { seasonSongs } from "@/lib/songs";
import { serviceNameOf, STREAM_SERVICES } from "@/lib/streaming";
import { getTonight, lateNightTime, type Tonight } from "@/lib/tonight";
import { GAME } from "@/lib/game";
import { OG_IMAGE } from "@/lib/seo";
import "@/components/home/home.css";

// ISR：1時間ごとに再生成
export const revalidate = 3600;

const TITLE = "アニミル！（Animiru）｜アニメの放送・配信を自動で新着通知";
const DESC =
  "登録した作品の新話放送・配信入りを自動でお知らせ。今夜の放送・今期アニメの配信サービス一覧・過去のアニメも。アニメ好きのための新着通知サービス「アニミル！」。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESC, url: "/", type: "website", images: [OG_IMAGE] },
};

const icons = {
  "moon": "M21 14.4A9.3 9.3 0 0 1 9.6 3 9.2 9.2 0 1 0 21 14.4ZM16 2v6m-3-3h6m1.5 3v3m-1.5-1.5h3",
  "next": "M9 5l7 7-7 7",
  "tv": "M5 4h14q3 0 3 3v9q0 3-3 3H5q-3 0-3-3V7q0-3 3-3M10 8.5l5 3-5 3z",
  "compare": "M3 7h17l-4.5-4.5M21 17H4l4.5 4.5",
  "search": "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  "right": "M3 12h17M14 5l7 7-7 7",
  "cal": "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4M16 3v4M3 11h18M8 15h1M13 15h1",
  "save": "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z",
  "bell": "M6 10a6 6 0 1 1 12 0v3l2 4H4l2-4ZM10 20q2 3 4 0M12 2v2",
  "snow": "M12 1v22M8.5 4L12 7l3.5-3M8.5 20l3.5-3 3.5 3M2.5 6.5l19 11M3 11l4.5-1.6L7 5M21 13l-4.5 1.6L17 19M2.5 17.5l19-11M7 19l.5-4.4L3 13M17 5l-.5 4.4L21 11",
  "news": "M3 3h15v18H5q-2 0-2-2zM18 9h3v10q0 2-2 2h-1M7 8h7M7 12h7M7 16h4",
  "grid": "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "music": "M9 18V6l12-3v12M9 18a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0",
  "arrow": "M6 18L18 6H7M18 6v11"
};
function Icon({ name }: { name: keyof typeof icons }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[name]} /></svg>;
}

const weekly = "/streaming/weekly";
const winter = "2027-winter";
// 表紙の選定だけを指定し、題名・初回日時・画像は公式発表を確認済みの一覧に合わせる。
const winterPicks = [204363, 213360, 202564, 204747];
const brands: Record<string, [string, string, string]> = {
  "prime-video": ["prime", "#79d8ff", "#103958"],
  netflix: ["N", "#fa3143", "#090d16"],
  "u-next": ["U", "#58d1fa", "#123448"],
  "d-anime": ["d", "#ffad60", "#432c24"],
  abema: ["ABEMA", "#fff", "#0b1019"],
  "dmm-tv": ["DM", "#ff7ba6", "#402538"],
};

function cardDate(start: string, slot: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const date = new Date(start + "T00:00:00Z");
  const day = "日月火水木金土"[date.getUTCDay()];
  const time = slot.includes(day + "曜") ? slot.match(/\d{1,2}:\d\d/)?.[0] : null;
  return <time className="date" dateTime={start}>
    {date.getUTCMonth() + 1}/{date.getUTCDate()}<small>（{day}）</small>{time && <span>{time}</span>}
  </time>;
}

function CoverTitle({ title }: { title: string }) {
  const part = title.match(/\s(第\d+期.*)$/)?.[1];
  const base = part ? title.slice(0, -part.length).trim() : title;
  return <h3>{base === "描くなるうえは" ? <><span className="keep">描くなる</span><wbr /><span className="keep">うえは</span></>
    : base.length <= 5 ? <span className="keep">{base}</span> : base}
    {part && <><br /><span className="part">{part}</span></>}
  </h3>;
}

function TonightList({ tonight, label }: { tonight: Tonight; label: string }) {
  return <>
    <div className="heading">
      <h2><Icon name="moon" />{label}</h2>
      <span>{tonight.dateLabel.replace(/^(\d+)\/(\d+)/, "$1月$2日")}</span>
      <Link href={weekly}>今週の予定 <Icon name="next" /></Link>
    </div>
    <div className="guide">
      {tonight.items.slice(0, 6).map(it => {
        const key = it.title + it.st;
        const content = <>
          <time>{lateNightTime(it.st)}</time>
          <span className="poster">{it.cover ? <HomeCover src={it.cover} /> : <Icon name="tv" />}</span>
          <div>
            <h3>{it.title.split(" ").map((word, i) => <span key={i}>{i > 0 && " "}<span className={word.length < 10 ? "keep" : undefined}>{word}</span></span>)}</h3>
            <small>{it.ch}{it.chCount > 1 && "　ほか" + (it.chCount - 1) + "局"}
              {it.ep != null && <em>第{it.ep}話</em>}
            </small>
          </div>
        </>;
        return it.workId
          ? <Link key={key} href={"/work/" + it.workId} className="row">{content}<Icon name="next" /></Link>
          : <div key={key} className="row">{content}</div>;
      })}
      {!tonight.items.length && <p className="empty">これから翌朝までのテレビ放送は見つかりませんでした。</p>}
    </div>
    <Link href={weekly} className="full">放送スケジュールを見る <Icon name="next" /></Link>
  </>;
}

export default async function HomePage() {
  const now = currentSeasonKey();
  const next = adjacentSeasonKey(now, 1);
  const [popular, key] = await Promise.all([
    fetchSeasonPopular().catch(() => []),
    latestSeasonKeyWithData().catch(() => seasonSchedule(next) ? next : now),
  ]);
  const [entries, tonight] = await Promise.all([
    getPublishedEntries(key).catch(() => []),
    getTonight(popular).catch((): Tonight => ({ label: "今夜", dateLabel: "", items: [] })),
  ]);
  const season = seasonInfo(key);
  const schedule = seasonSchedule(key)?.works ?? [];
  const path = "/streaming/" + key;
  const label = season.label.replace(/^\d+年/, "");
  const winterView = key === winter;
  const airing = tonight.label === "今夜" ? "今夜の放送" : "このあとの放送";
  const articles = listOsusume().slice(0, 3);
  const songsKey = [next, now].find(k => seasonSongs(k));

  const cards = new Map(schedule.map(w => [w.id, { id: w.id, title: w.title, cover: w.cover, start: w.start, slot: w.slot }]));
  const countBy = new Map<string, Set<number>>();
  for (const e of entries) {
    if (!cards.has(e.anilistId)) cards.set(e.anilistId, {
      id: e.anilistId, title: e.title, cover: e.coverImage, start: "", slot: "",
    });
    if (!countBy.has(e.serviceKey)) countBy.set(e.serviceKey, new Set());
    countBy.get(e.serviceKey)!.add(e.anilistId);
  }
  const picks = winterView ? winterPicks : popular.map(a => a.id);
  const covers = [...new Set([...picks, ...cards.keys()])]
    .map(id => cards.get(id)).filter(w => w !== undefined).filter(w => w.cover).slice(0, 4);
  const priority = Object.keys(brands);
  const services = [...new Set([...priority, ...STREAM_SERVICES.map(s => s.key)])]
    .filter(k => countBy.has(k)).slice(0, 6);
  const menu = [
    [label + "一覧", path],
    ...(key !== now ? [[seasonInfo(now).label.replace(/^\d+年/, "") + "一覧", "/streaming/" + now]] : []),
    ["今週の放送", weekly], ["過去のアニメ", "/streaming/archive"],
    ["配信サービス", "/streaming/services"], ["視聴表メーカー", "/streaming/shichohyo"],
    ["サブスク診断", "/streaming/planner"],
    ...(songsKey ? [["主題歌一覧", "/streaming/" + songsKey + "/songs"]] : []),
    ["特集・記事", "/osusume"], ["使い方", "/guide"], ["マイカレンダー", "/calendar"], ["設定", "/settings"],
  ];

  const servicePanel = <>
    <div className="heading">
      <h2><Icon name="tv" />配信先で探す</h2>
      <Link href="/streaming/services">すべて <Icon name="next" /></Link>
    </div>
    <p className="hint">{season.label}の{key === next ? "配信予定" : "配信作品"} <span>レンタルなどを含む</span></p>
    <div className="services">
      {services.map(k => {
        const name = serviceNameOf(k);
        const [marker, color, background] = brands[k] ?? [name.slice(0, 1), "#fff", "#344765"];
        return <Link key={k} href={path + "/" + k} className="service">
          <b aria-hidden="true" data-k={k} style={{ color, background }}>{marker}</b>
          <div><h3>{name}</h3><small><strong>{countBy.get(k)?.size}</strong>作品</small></div>
          <Icon name="next" />
        </Link>;
      })}
    </div>
    {!services.length && <p className="empty">配信情報を取得できませんでした。</p>}
    {winterView && services.length >= 2
      ? <Link className="compare" href={path + "?view=compare&svc=" + services[0] + "&other=" + services[1]}>
          <Icon name="compare" /> 2つの配信先を比較する <Icon name="next" />
        </Link>
      : <Link className="compare" href={path}>{label}一覧を見る <Icon name="next" /></Link>}
  </>;

  return <main>
    <div className="animiru-home">
      <header><div className="wrap bar">
        <Link href="/" className="brand" aria-label="アニミル！ トップへ">
          アニミル<b>！</b>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mascot/w/stand.webp" alt="" />
        </Link>
        <form action="/search" role="search">
          <Icon name="search" />
          <input type="search" enterKeyHint="search" autoComplete="off" name="q" required aria-label="作品名で検索" placeholder="作品名で検索" />
          <button aria-label="検索する"><Icon name="right" /></button>
        </form>
        <nav>
          <Link href={weekly}><Icon name="cal" />放送予定</Link>
          <Link href="/me"><Icon name="save" />マイリスト</Link>
          <Link className="bell" aria-label="通知" href="/notifications"><Icon name="bell" /></Link>
        </nav>
        <HomeMenu>{menu.map(([text, href]) => <Link href={href} key={href}>{text}<Icon name="next" /></Link>)}</HomeMenu>
      </div></header>
      <section className={"hero " + season.season}>
        <div className="wrap head">
          <div className="intro">
            <h1><span className="sr-only">アニミル！ アニメの放送・配信を、見逃さない。</span>
              <span>{season.season === "winter" && <Icon name="snow" />} {season.year}年</span>{label}
            </h1>
            <Link className="mainbtn" href={path}>
              <span>{cards.size ? "全" + cards.size + "作品を見る" : "一覧を見る"}</span><Icon name="right" />
            </Link>
            {winterView && <Link className="jump" href={path + "?view=dates"}>
              <Icon name="cal" />初回放送日から探す<Icon name="next" />
            </Link>}
          </div>
          <div className="covers">
            {covers.map(w => <Link key={w.id} href={"/work/" + w.id} className="cover">
              <div className="art"><HomeCover src={w.cover} eager /></div>
              {cardDate(w.start, w.slot)}
              <CoverTitle title={w.title} />
            </Link>)}
          </div>
        </div>
      </section>
      <div className="wrap">
        <HomePanels label={airing} moon={<Icon name="moon" />} screen={<Icon name="tv" />}
          tonight={<TonightList tonight={tonight} label={airing} />} services={servicePanel} />
      </div>
    </div>
    <HomeLibrary>
      <div className="animiru-home"><div className="wrap">
        <section className="notice">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" src="/mascot/w/device.webp" loading="lazy" />
          <div><h2>見たいアニメを、見逃さない。</h2><p>マイリストに登録すると、放送前や配信開始時にお知らせ。</p></div>
          <Link className="full" href="/guide"><Icon name="bell" /> 通知の使い方 <Icon name="next" /></Link>
        </section>
      </div></div>
    </HomeLibrary>
    <div className="animiru-home"><div className="wrap">
      {popular.length > 0 && <section className="season">
        <div className="heading"><h2>今期の注目作品</h2>
          <Link href={"/streaming/" + now}>{seasonInfo(now).label.replace(/^\d+年/, "")}一覧 <Icon name="next" /></Link>
        </div>
        <div className="autumn">
          {popular.slice(0, 4).map(a => <Link key={a.id} href={"/work/" + a.id} className="cover">
            <div className="art"><HomeCover src={a.coverUrl} /></div><h3>{a.title}</h3>
          </Link>)}
        </div>
      </section>}
      <div className="split lower">
        <section>
          <div className="heading"><h2><Icon name="news" />特集・記事</h2><Link href="/osusume">記事一覧 <Icon name="next" /></Link></div>
          {articles.map(o => <Link key={o.slug} href={"/osusume/" + o.slug} className="article">
            <small>{o.title.match(/\d{4}年([春夏秋冬]アニメ)/)?.[1] || "特集"}</small>
            <h3>{o.title}</h3><Icon name="next" />
          </Link>)}
        </section>
        <section>
          <div className="heading"><h2>便利な機能</h2></div>
          <Link href="/streaming/shichohyo" className="utility"><Icon name="grid" /><div><h3>視聴表メーカー</h3><small>見たい作品を曜日ごとに整理</small></div><Icon name="next" /></Link>
          <Link href="/streaming/planner" className="utility"><Icon name="compare" /><div><h3>サブスク診断</h3><small>見たい作品で料金を比較</small></div><Icon name="next" /></Link>
          {songsKey && <Link href={"/streaming/" + songsKey + "/songs"} className="utility"><Icon name="music" />
            <div><h3>主題歌一覧</h3><small>{seasonInfo(songsKey).label.slice(5)}のオープニング・エンディング</small></div><Icon name="next" /></Link>}
        </section>
      </div>
      <a href={GAME.url("top")} target="_blank" rel="noopener" className="game">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/promo/onlyarms-top.webp" alt="" loading="lazy" />
        <div><small>運営者が作ったゲーム</small><h3>{GAME.name}</h3><span>Steam で見る <Icon name="arrow" /></span></div>
      </a>
    </div></div>
  </main>;
}
