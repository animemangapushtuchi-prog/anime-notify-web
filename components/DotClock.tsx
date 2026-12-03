// 琥珀色の番組時計（ドット文字の時刻）。トップの「今夜の放送」で使う、レトロゲームらしさの見せ場。
// 5×7 のドットで数字を描く。24:00・25:30 のような深夜の表記もそのまま描ける。画像は使わない（SVG だけ）
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};
const P = 2.4; // ドットの間隔
const R = 1.04; // ドットの半径

export default function DotClock({ time, height = 20, className = "" }: { time: string; height?: number; className?: string }) {
  const dots: [number, number][] = [];
  let x = 1;
  for (const ch of time) {
    if (ch === ":") {
      dots.push([x + P, 1 + 2 * P], [x + P, 1 + 4 * P]);
      x += 4 * P;
      continue;
    }
    const g = GLYPHS[ch];
    if (g) g.forEach((row, r) => [...row].forEach((b, c) => b === "1" && dots.push([x + c * P, 1 + r * P])));
    x += 6 * P;
  }
  const w = x - P;
  const h = 1 + 6 * P + 1;
  return (
    <svg
      role="img"
      aria-label={time}
      viewBox={`0 0 ${w.toFixed(1)} ${h.toFixed(1)}`}
      height={height}
      width={Math.round((w / h) * height)}
      fill="currentColor"
      className={`text-bell ${className}`}
    >
      {dots.map(([cx, cy], i) => (
        <circle key={i} cx={cx.toFixed(1)} cy={cy.toFixed(1)} r={R} />
      ))}
    </svg>
  );
}
