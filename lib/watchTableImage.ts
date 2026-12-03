// 視聴表の画像を、ブラウザの中（canvas）で描く。サーバーは使わないので、作る人が増えても費用は増えない。
//
// - 表紙の絵は入れない（利用者が X に投稿する画像に公式の絵を載せると転載になるため）。文字と色だけで作る
// - 配信サービスは名前と「サービスの色」（serviceAccent。ロゴではない）で表す
// - 横長 1200×675（X のタイムラインで切れない比率）と、縦長 1080×1350 の2種類。2倍の解像度で描く
import { serviceAccent } from "@/components/ServiceIcon";
import { serviceNameOf } from "@/lib/streaming";
import { DAY_JA, groupByDay, type MakerWork } from "@/lib/watchTable";

export type ImageFormat = "wide" | "tall";

export type ImageInput = {
  seasonTag: string; // "2027 WINTER"
  seasonName: string; // "冬アニメ"
  seasonColor: string;
  works: MakerWork[];
  plan: { services: string[]; total: number; covered: number } | null;
  format: ImageFormat;
};

const C = {
  bg: "#10151f",
  panel: "#1c2432",
  panel2: "#222b39",
  line: "#404958",
  ink: "#f3f4f8",
  ink2: "#c0c7d4",
  amber: "#ffca74",
  red: "#ff4958",
  sat: "#9ccbff",
  sun: "#ffa8cb",
};
const BODY = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", "Noto Sans JP", sans-serif';
const SCALE = 2;

function displayFamily(): string {
  const v =
    getComputedStyle(document.documentElement).getPropertyValue("--font-zen").trim() ||
    getComputedStyle(document.body).getPropertyValue("--font-zen").trim();
  return v ? `${v}, ${BODY}` : BODY;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 文字を幅に合わせて折り返す。maxLines を超える分は「…」で切る
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const chars = [...text];
  const lines: string[] = [];
  let cur = "";
  let i = 0;
  for (; i < chars.length; i++) {
    const next = cur + chars[i];
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = chars[i];
      if (lines.length === maxLines) break;
    } else cur = next;
  }
  if (lines.length < maxLines) {
    if (cur) lines.push(cur);
    return lines;
  }
  // 入りきらなかった
  let last = lines[maxLines - 1];
  while (last.length > 1 && ctx.measureText(last + "…").width > maxW) last = [...last].slice(0, -1).join("");
  lines[maxLines - 1] = last + "…";
  return lines;
}

function ellipsis(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  return wrap(ctx, text, maxW, 1)[0] ?? "";
}

// 星（毎回同じ位置になるよう、決まった数列で置く）
function stars(ctx: CanvasRenderingContext2D, w: number, h: number) {
  let s = 7;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.15 + rnd() * 0.45;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const dayColor = (day: number | null) => (day === 6 ? C.sat : day === 0 ? C.sun : C.ink2);

function serviceDots(ctx: CanvasRenderingContext2D, w: MakerWork, x: number, y: number, r: number, max: number) {
  const list = w.services.slice(0, max);
  list.forEach((s, i) => {
    ctx.fillStyle = serviceAccent(s.key);
    ctx.beginPath();
    ctx.arc(x + r + i * (r * 2 + 3), y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  return list.length ? list.length * (r * 2 + 3) : 0;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// 見出し・下の帯（横長・縦長で共通）
function header(ctx: CanvasRenderingContext2D, input: ImageInput, W: number, pad: number, display: string) {
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = input.seasonColor;
  ctx.font = `700 15px ${BODY}`;
  ctx.fillText(input.seasonTag, pad, pad + 14);
  ctx.fillStyle = C.ink;
  ctx.font = `900 34px ${display}`;
  const head = `わたしの${input.seasonName}`;
  ctx.fillText(head, pad, pad + 56);
  const hw = ctx.measureText(head).width;
  ctx.fillStyle = C.amber;
  ctx.font = `900 34px ${display}`;
  const count = String(input.works.length);
  ctx.fillText(count, pad + hw + 12, pad + 56);
  const cw = ctx.measureText(count).width;
  ctx.fillStyle = C.ink;
  ctx.font = `900 24px ${display}`;
  ctx.fillText("作品", pad + hw + 12 + cw + 4, pad + 56);
  ctx.fillStyle = C.ink2;
  ctx.font = `500 14px ${BODY}`;
  ctx.textAlign = "right";
  ctx.fillText("#今期何見る", W - pad, pad + 14);
  ctx.textAlign = "left";
}

function footer(
  ctx: CanvasRenderingContext2D,
  input: ImageInput,
  W: number,
  H: number,
  pad: number,
  display: string,
  mascot: HTMLImageElement | null
) {
  const y = H - pad - 44;
  // いちばん安い組み合わせ
  const plan = input.plan;
  ctx.font = `700 15px ${BODY}`;
  let text: { t: string; color: string; font?: string }[];
  if (plan && plan.services.length) {
    text = [{ t: "全部見るなら  ", color: C.ink2 }];
    plan.services.forEach((k, i) => {
      if (i) text.push({ t: " ＋ ", color: C.ink2 });
      text.push({ t: "● ", color: serviceAccent(k) });
      text.push({ t: serviceNameOf(k), color: C.ink });
    });
    text.push({ t: `   月額 ${plan.total.toLocaleString()}円`, color: C.amber, font: `900 22px ${display}` });
    if (plan.covered < input.works.length) text.push({ t: `  （${input.works.length - plan.covered}作品は配信先の発表待ち）`, color: C.ink2, font: `500 12px ${BODY}` });
  } else {
    text = [{ t: "配信サービスは発表され次第、アニミル！で確認して追加します", color: C.ink2 }];
  }
  const maxW = W - pad * 2 - 250;
  let width = 0;
  for (const p of text) {
    ctx.font = p.font ?? `700 15px ${BODY}`;
    width += ctx.measureText(p.t).width;
  }
  const boxW = Math.min(maxW, width + 32);
  ctx.fillStyle = C.panel2;
  roundRect(ctx, pad, y, boxW, 44, 12);
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, y, boxW - 12, 44);
  ctx.clip();
  let x = pad + 16;
  for (const p of text) {
    ctx.font = p.font ?? `700 15px ${BODY}`;
    ctx.fillStyle = p.color;
    ctx.fillText(p.t, x, y + 28);
    x += ctx.measureText(p.t).width;
  }
  ctx.restore();

  // 右下：アニミル！
  ctx.textAlign = "right";
  ctx.font = `900 22px ${display}`;
  ctx.fillStyle = C.red;
  ctx.fillText("！", W - pad, y + 22);
  const ex = ctx.measureText("！").width;
  ctx.fillStyle = C.ink;
  ctx.fillText("アニミル", W - pad - ex, y + 22);
  const lw = ctx.measureText("アニミル").width + ex;
  ctx.font = `500 12px ${BODY}`;
  ctx.fillStyle = C.ink2;
  ctx.fillText("animiru.com で視聴表をつくる", W - pad, y + 42);
  ctx.textAlign = "left";
  if (mascot) ctx.drawImage(mascot, W - pad - lw - 40, y - 6, 34, 34);
}

// 横長：月〜日の7列
function drawWide(ctx: CanvasRenderingContext2D, input: ImageInput, W: number, H: number, display: string) {
  const pad = 40;
  const groups = groupByDay(input.works);
  const undated = groups.find((g) => g.day == null)!.works;
  const top = pad + 76;
  const bottom = H - pad - 44 - 14 - (undated.length ? 42 : 0);
  const gap = 8;
  const colW = (W - pad * 2 - gap * 6) / 7;
  const inner = colW - 16;

  // 文字の大きさは、いちばん混んでいる曜日が入りきる大きさ（18px〜10px）
  const timeSize = (f: number) => Math.max(12, Math.round(f * 0.85));
  const layout = (f: number) => {
    ctx.font = `700 ${f}px ${BODY}`;
    return groups.slice(0, 7).map((g) =>
      g.works.map((w) => {
        const lines = wrap(ctx, w.title, inner, 3);
        return { w, lines, h: timeSize(f) + 4 + lines.length * f * 1.32 + (w.services.length ? 12 : 0) + 10 };
      })
    );
  };
  let f = 18;
  let cols = layout(f);
  const need = (c: typeof cols) => Math.max(...c.map((col) => 34 + col.reduce((n, e) => n + e.h, 0)));
  while (f > 10 && need(cols) > bottom - top) cols = layout(--f);

  groups.slice(0, 7).forEach((g, i) => {
    const x = pad + i * (colW + gap);
    ctx.fillStyle = C.panel;
    roundRect(ctx, x, top, colW, bottom - top, 10);
    ctx.fill();
    ctx.fillStyle = dayColor(g.day);
    roundRect(ctx, x, top, colW, 3, 1.5);
    ctx.fill();
    ctx.font = `900 15px ${display}`;
    ctx.fillText(DAY_JA[g.day!], x + 9, top + 24);
    let y = top + 34;
    const entries = cols[i];
    for (let j = 0; j < entries.length; j++) {
      const e = entries[j];
      const rest = entries.length - j;
      if (y + e.h > bottom - 6 && rest > 0) {
        ctx.fillStyle = C.ink2;
        ctx.font = `700 12px ${BODY}`;
        ctx.fillText(`ほか ${rest}作品`, x + 9, Math.min(y + 14, bottom - 8));
        break;
      }
      const tf = timeSize(f);
      ctx.fillStyle = C.amber;
      ctx.font = `700 ${tf}px ${BODY}`;
      ctx.fillText(e.w.time ?? "時刻未定", x + 9, y + tf - 1);
      ctx.fillStyle = C.ink;
      ctx.font = `700 ${f}px ${BODY}`;
      const ty = y + tf + 4;
      e.lines.forEach((l, k) => ctx.fillText(l, x + 9, ty + (k + 1) * f * 1.32 - f * 0.3));
      if (e.w.services.length) serviceDots(ctx, e.w, x + 9, ty + e.lines.length * f * 1.32 + 5, 4, 8);
      y += e.h;
    }
  });

  if (undated.length) {
    ctx.font = `500 13px ${BODY}`;
    ctx.fillStyle = C.ink2;
    const label = "曜日未定：";
    ctx.fillText(label, pad, bottom + 18);
    ctx.fillStyle = C.ink;
    const lw = ctx.measureText(label).width;
    wrap(ctx, undated.map((w) => w.title).join("、"), W - pad * 2 - lw, 2).forEach((l, k) => ctx.fillText(l, pad + lw, bottom + 18 + k * 19));
  }
}

// 縦長：曜日ごとの行。行の中は2列で「時刻　作品名　●●」
function drawTall(ctx: CanvasRenderingContext2D, input: ImageInput, W: number, H: number, display: string) {
  const pad = 48;
  const groups = groupByDay(input.works).filter((g) => g.day != null || g.works.length);
  const top = pad + 80;
  const bottom = H - pad - 44 - 18;
  const labelW = 64;
  const gap = 8;
  // 1列で入りきるなら1列（題名を切らずに大きく）、入らなければ2列。文字は入る中でいちばん大きく
  const fit = (subCols: number, from: number, to: number) => {
    const linesOf = (n: number) => Math.max(1, Math.ceil(n / subCols));
    const height = (size: number) => groups.reduce((n, g) => n + linesOf(g.works.length) * size * 1.75 + 18 + gap, 0);
    for (let size = from; size >= to; size--) if (height(size) <= bottom - top) return { subCols, f: size, linesOf };
    return null;
  };
  const best = fit(1, 26, 16) ?? fit(2, 22, 12) ?? { subCols: 2, f: 12, linesOf: (n: number) => Math.max(1, Math.ceil(n / 2)) };
  const { subCols, f, linesOf } = best;
  const colW = (W - pad * 2 - labelW - 12 - 16) / subCols;
  const lineH = f * 1.75;
  let y = top;
  for (const g of groups) {
    const rows = linesOf(g.works.length);
    const h = rows * lineH + 18;
    if (y + h > bottom + 1) break;
    ctx.fillStyle = C.panel;
    roundRect(ctx, pad, y, W - pad * 2, h, 12);
    ctx.fill();
    ctx.fillStyle = dayColor(g.day);
    roundRect(ctx, pad, y, 4, h, 2);
    ctx.fill();
    ctx.font = `900 ${g.day == null ? 15 : 24}px ${display}`;
    ctx.textBaseline = "middle";
    ctx.fillText(g.day == null ? "未定" : DAY_JA[g.day], pad + 20, y + h / 2);
    g.works.forEach((w, i) => {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const x = pad + labelW + 12 + col * colW;
      const cy = y + 9 + row * lineH + lineH / 2;
      ctx.fillStyle = C.amber;
      ctx.font = `700 ${Math.round(f * 0.8)}px ${BODY}`;
      const t = w.time ?? "—";
      ctx.fillText(t, x, cy);
      const tw = Math.max(ctx.measureText("25:00").width, ctx.measureText(t).width) + 10;
      const dots = Math.min(w.services.length, 4);
      const dotsW = dots ? dots * 11 + 6 : 0;
      ctx.fillStyle = C.ink;
      ctx.font = `700 ${f}px ${BODY}`;
      const title = ellipsis(ctx, w.title, colW - tw - dotsW - 14);
      ctx.fillText(title, x + tw, cy);
      if (dots) serviceDots(ctx, w, x + tw + ctx.measureText(title).width + 8, cy, 4, 4);
    });
    ctx.textBaseline = "alphabetic";
    y += h + gap;
  }
}

export async function renderWatchTable(input: ImageInput): Promise<Blob | null> {
  const [W, H] = input.format === "wide" ? [1200, 675] : [1080, 1350];
  const display = displayFamily();
  const allText = `わたしの${input.seasonName}作品0123456789月火水木金土日未定アニミル！全部見るなら月額円`;
  await Promise.all([
    document.fonts?.load(`900 34px ${display}`, allText).catch(() => null),
    document.fonts?.load(`700 16px ${BODY}`, input.works.map((w) => w.title).join("")).catch(() => null),
  ]);
  const mascot = await loadImage("/mascot/w/face.webp");
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  stars(ctx, W, H);
  header(ctx, input, W, input.format === "wide" ? 40 : 48, display);
  if (input.format === "wide") drawWide(ctx, input, W, H, display);
  else drawTall(ctx, input, W, H, display);
  footer(ctx, input, W, H, input.format === "wide" ? 40 : 48, display, mascot);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}
