import type { MetadataRoute } from "next";

// 作品ページを広く巡回する Meta AI 検索だけを対象にする。SNS のリンクプレビューは従来どおり。
export default function robots(): MetadataRoute.Robots {
  return {
    // /ad-frame/ は広告を出すための小さなページ（AdSlot が iframe で読む）。検索には不要
    rules: [
      { userAgent: "meta-webindexer", disallow: ["/work/", "/ad-frame/"] },
      { userAgent: "*", allow: "/", disallow: "/ad-frame/" },
    ],
    sitemap: "https://www.animiru.com/sitemap.xml",
    host: "https://www.animiru.com",
  };
}
