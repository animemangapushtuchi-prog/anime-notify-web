import type { ReactNode } from "react";
import type { Osusume } from "@/lib/osusume";
import styles from "./SakamotoSchedule.module.css";

const start = "2026-12-22";
const end = "2027-01-19";

function Month({ year, month }: { year: number; month: number }) {
  const offset = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks = Math.ceil((offset + days) / 7);

  return (
    <table className={styles.month}>
      <caption>{year}年 <b>{month}月</b></caption>
      <thead>
        <tr>{[..."日月火水木金土"].map(day => <th key={day} scope="col">{day}</th>)}</tr>
      </thead>
      <tbody>
        {Array.from({ length: weeks }, (_, week) => (
          <tr key={week}>
            {Array.from({ length: 7 }, (_, col) => {
              const day = week * 7 + col - offset + 1;
              if (day < 1 || day > days) return <td key={col} />;
              const iso = [year, month, day].map(n => String(n).padStart(2, "0")).join("-");
              const boundary = iso === start ? "無料開始" : iso === end ? "午前0時30分で無料終了・第2期初回" : "";
              return (
                <td key={col} className={iso === start ? styles.start : iso === end ? styles.end :
                  iso > start && iso < end ? styles.free : undefined}>
                  <time dateTime={iso}>{day}</time>
                  {boundary && <span className="sr-only">{boundary}</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function SakamotoSchedule({ article, children }: { article: Osusume; children: ReactNode }) {
  const [first, second] = article.thumb?.covers ?? [];
  return (
    <header className={styles.guide}>
      <h1>{article.title.split("？ ").map((part, index) =>
        index ? <span key={part}>？ <span className={styles.subtitle}>{part}</span></span> : part
      )}</h1>
      <div className={styles.layout}>
        <div className={styles.seasons}>
          <section className={styles.first}>
            <div className={styles.identity}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {first && <img src={first} alt="SAKAMOTO DAYS 第1期" width="150" height="212" />}
              <div>
                <h2><span>第1期</span> ABEMA</h2>
                <p className={styles.headline}>全22話が無料</p>
                <p className={styles.until}>無料終了 ｜ 2027年</p>
                <time dateTime={end + "T00:30:00+09:00"} className={styles.deadline}>
                  1月19日<small>（火）</small><wbr /><strong>午前0時30分まで</strong>
                </time>
              </div>
            </div>
            <p className={styles.range}>無料開始　<time dateTime={start + "T00:30:00+09:00"}>2026年12月22日（火）午前0時30分</time></p>
            <p className={styles.tip}>年明けの<b>1月18日（月）の夜</b>までに見終えると、第2期の初回に間に合います。</p>
            {children}
          </section>
          <section className={styles.second}>
            <div className={styles.identity}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {second && <img src={second} alt="SAKAMOTO DAYS 第2期" width="110" height="155" />}
              <div>
                <h2><span>第2期</span> 第1話の放送・配信</h2>
                <p className={styles.premiere}>2027年1月19日（火）</p>
                <p><b>午前0時</b>　テレ東系列・Netflix</p>
                <p><b>午前0時30分</b>　ABEMA（無料）</p>
              </div>
            </div>
            <p className={styles.tip}>Netflixでテレビより1話先に見られるのは<b>第2話から</b>です。</p>
          </section>
        </div>
        <section className={styles.calendar}>
          <h2>第1期の無料カレンダー</h2>
          <p><i aria-hidden="true" />無料期間 <i aria-hidden="true" />第2期スタート</p>
          <div className={styles.months}>
            <Month year={2026} month={12} />
            <Month year={2027} month={1} />
          </div>
          <p className={styles.note}>12月22日は午前0時30分から、<br />1月19日は<b>午前0時30分まで</b>無料です。</p>
        </section>
      </div>
      <p className={styles.updated}>時刻は日本時間　更新 {article.updatedAt}</p>
    </header>
  );
}
