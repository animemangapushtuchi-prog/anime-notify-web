"use client";

// 運営者（シンさん）が作った Steam のゲームの紹介（2026-12-07〜）。広告ではなく運営者自身の作品なので「運営者が作ったゲーム」と明記する。
// 置き場所：全ページのフッター（動画）・トップ（画像）・/about。ポップアップなど画面を覆う出し方はしない。
// どこから何人来たかは Steamworks の UTM の集計で見る（utm_source=animiru、utm_medium=footer/top/about）。
// 紹介文は Steam のストアページの短い説明（運営者が書いたもの）。価格は変わるので書かない。
// 素材は public/promo/（元の動画 670KB を 640px・音なしで 200KB に縮めた。画面に入ったときだけ読み込む）
import { useEffect, useRef } from "react";

import { GAME } from "@/lib/game";

// フッターの小さな枠（動画）
export function FooterGamePromo() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // 動きを減らす設定の人には止めた絵だけ
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          if (v.preload === "none") {
            v.preload = "auto";
            v.src = "/promo/onlyarms-footer.mp4";
          }
          v.play().catch(() => {});
        } else v.pause();
      },
      { rootMargin: "200px" }
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <a
      href={GAME.url("footer")}
      target="_blank"
      rel="noopener"
      className="group block w-full max-w-[360px] overflow-hidden rounded-2xl border border-white/15 bg-white/5 transition hover:border-bell"
    >
      <span className="flex items-center justify-between px-3 py-2 text-[11px]">
        <span className="font-bold text-bell">運営者が作ったゲーム</span>
        <span className="text-white/60">{GAME.status}</span>
      </span>
      <video
        ref={ref}
        muted
        loop
        playsInline
        preload="none"
        poster="/promo/onlyarms-footer-poster.webp"
        aria-label="Only Arms のプレイ映像"
        width={640}
        height={408}
        className="block aspect-[640/408] w-full bg-black object-cover"
      />
      <span className="block px-3 py-2.5">
        <span className="block text-[13.5px] font-bold text-white group-hover:text-bell">{GAME.name}</span>
        <span className="mt-0.5 block text-[11.5px] leading-relaxed text-white/65">腕だけの生き物になって、崖を登る。</span>
        <span className="mt-1.5 inline-block text-[12px] font-bold text-bell">Steam で見る ↗</span>
      </span>
    </a>
  );
}

// トップの紹介カード（画像。便利な道具の下）
export function TopGamePromo({ className = "" }: { className?: string }) {
  return (
    <a
      href={GAME.url("top")}
      target="_blank"
      rel="noopener"
      className={`group grid overflow-hidden rounded-2xl border border-line bg-panel transition hover:border-bell sm:grid-cols-[minmax(0,300px)_minmax(0,1fr)] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/promo/onlyarms-top.webp" alt="Only Arms: Grab, Sometimes Fall" width={960} height={636} loading="lazy" decoding="async" className="aspect-[960/636] w-full object-cover" />
      <span className="flex flex-col justify-center gap-1.5 p-4 sm:p-5">
        <span className="text-[11.5px] font-bold text-amber-ink">運営者が作ったゲーム ・ {GAME.status}</span>
        <span className="text-[18px] font-black leading-snug text-ink group-hover:text-bell sm:text-[20px]">{GAME.name}</span>
        <span className="text-[13px] leading-relaxed text-ink-2">{GAME.desc}</span>
        <span className="mt-1 inline-block self-start rounded-lg bg-bell px-3.5 py-1.5 text-[13px] font-black text-night">Steam で見る ↗</span>
      </span>
    </a>
  );
}
