// The World — 5 December 2026. Newspaper front page, 1024x1024 PNG.
// Written fresh in this session. Node built-ins only (fs, zlib).
// Glyph bitmaps come from tools/fonts.json (rasterised in-session from
// system Noto fonts by tools/genfont.py). Deterministic: no randomness,
// no dates from the clock, fixed zlib level.
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const W = 1024;
const H = 1024;
const MARGIN = 36;
const CW = W - MARGIN * 2; // 952 content width

// ---------- palette ----------
const PAPER = [246, 241, 229];
const INK = [20, 20, 20];
const RED = [163, 22, 33];
const NAVY = [31, 42, 68];
const NAVY2 = [24, 33, 54];
const GOLD = [201, 162, 39];
const GRAY = [90, 86, 78];
const LIGHT = [232, 226, 210];
const SKY = [176, 200, 220];
const SKY2 = [226, 214, 178];
const SAND = [214, 190, 150];

// ---------- canvas ----------
const px = Buffer.alloc(W * H * 3);
function fill(c) {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}
function setPx(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}
function blendPx(x, y, c, a) {
  // a: 0..1 coverage of colour c over existing pixel
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  if (a > 1) a = 1;
  const i = (y * W + x) * 3;
  px[i] = Math.round(c[0] * a + px[i] * (1 - a));
  px[i + 1] = Math.round(c[1] * a + px[i + 1] * (1 - a));
  px[i + 2] = Math.round(c[2] * a + px[i + 2] * (1 - a));
}
function rect(x, y, w, h, c) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPx(xx, yy, c);
  }
}
function circle(cx, cy, r, c) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPx(x, y, c);
    }
  }
}
function poly(points, c) {
  // Scanline fill of a simple polygon.
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
    const xs = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) setPx(x, y, c);
    }
  }
}
function thickLine(x1, y1, x2, y2, r, c) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(1, Math.ceil(len));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    circle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, r, c);
  }
}

// ---------- fonts ----------
const here = dirname(fileURLToPath(import.meta.url));
const FONTS = JSON.parse(readFileSync(join(here, "tools", "fonts.json"), "utf8"));
for (const f of Object.values(FONTS)) {
  for (const g of Object.values(f.glyphs)) {
    if (g.data) g.buf = Buffer.from(g.data, "base64");
  }
}
function glyph(fontName, ch) {
  return FONTS[fontName].glyphs[ch] || FONTS[fontName].glyphs["?"];
}
function textWidth(s, fontName, size) {
  const f = FONTS[fontName];
  const scale = size / f.em;
  let w = 0;
  for (const ch of s) {
    const g = glyph(fontName, ch);
    w += (g ? g.adv : 0) * scale;
  }
  return w;
}
function wrap(s, fontName, size, maxW) {
  const words = s.split(" ");
  const lines = [];
  let cur = "";
  for (const word of words) {
    const test = cur ? cur + " " + word : word;
    if (textWidth(test, fontName, size) <= maxW || !cur) {
      cur = test;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
// Draw one glyph with a box-filter downscale from the 100px bitmap.
function drawGlyph(fontName, ch, penX, baselineY, size, color) {
  const f = FONTS[fontName];
  const g = glyph(fontName, ch);
  if (!g || !g.buf) return;
  const scale = size / f.em;
  const ox = penX + g.xoff * scale;
  const oy = baselineY + g.yoff * scale;
  const dw = Math.max(1, Math.round(g.w * scale));
  const dh = Math.max(1, Math.round(g.h * scale));
  for (let dy = 0; dy < dh; dy++) {
    const sy0 = dy / scale;
    const sy1 = (dy + 1) / scale;
    const y0i = Math.max(0, Math.floor(sy0));
    const y1i = Math.min(g.h, Math.ceil(sy1));
    for (let dx = 0; dx < dw; dx++) {
      const sx0 = dx / scale;
      const sx1 = (dx + 1) / scale;
      const x0i = Math.max(0, Math.floor(sx0));
      const x1i = Math.min(g.w, Math.ceil(sx1));
      let sum = 0;
      let area = 0;
      for (let sy = y0i; sy < y1i; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = x0i; sx < x1i; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          sum += g.buf[sy * g.w + sx] * wx * wy;
          area += wx * wy;
        }
      }
      const a = area > 0 ? sum / area / 255 : 0;
      if (a > 0.01) blendPx(Math.round(ox) + dx, Math.round(oy) + dy, color, a);
    }
  }
}
// Draw a single line; yTop is the top of the cap height.
function drawLine(x, yTop, s, fontName, size, color, align = "left", maxW = 0) {
  const f = FONTS[fontName];
  const scale = size / f.em;
  const baselineY = yTop + f.cap * scale;
  let startX = x;
  if (align === "center") startX = x - textWidth(s, fontName, size) / 2;
  else if (align === "right") startX = x - textWidth(s, fontName, size);
  let penX = startX;
  for (const ch of s) {
    const g = glyph(fontName, ch);
    drawGlyph(fontName, ch, penX, baselineY, size, color);
    penX += (g ? g.adv : 0) * scale;
  }
  return baselineY;
}
function drawPara(x, yTop, s, fontName, size, color, maxW, lineHeight) {
  const lines = wrap(s, fontName, size, maxW);
  let y = yTop;
  for (const ln of lines) {
    drawLine(x, y, ln, fontName, size, color);
    y += lineHeight;
  }
  return y;
}
function rule(x, y, w, c = INK, h = 2) {
  rect(x, y, w, h, c);
}

// ---------- PNG encoder (node built-ins only) ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePNG() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    px.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- page ----------
fill(PAPER);

// Masthead
drawLine(W / 2, 22, "THE WORLD", "serifBold", 92, INK, "center");
drawLine(W / 2, 104, "The day's news in one page", "serif", 21, GRAY, "center");
rule(MARGIN, 136, CW, INK, 3);
rule(MARGIN, 141, CW, INK, 1);
// Date bar
drawLine(MARGIN, 150, "SATURDAY, 5 DECEMBER 2026", "sansBold", 19, RED);
drawLine(W - MARGIN, 150, "WORLD NEWS  •  ONE IMAGE", "sansBold", 19, INK, "right");
rule(MARGIN, 174, CW, INK, 2);

// ---- LEAD: Gaza ----
let y = 186;
drawLine(MARGIN, y, "GAZA — A FORCE AT LAST", "sansBold", 18, RED);
y = 208;
y = drawPara(MARGIN, y, "Gaza stabilization force to enter in 30 to 60 days; 500 troops first", "serifBold", 44, INK, CW, 50);
y = drawPara(MARGIN, y + 6, "The Board of Peace chief tells AP the first troops could deploy within two months.", "serif", 20, INK, CW, 26);
// Lead illustration panel
const panelY = y + 8;
const panelH = 118;
rect(MARGIN, panelY, CW, panelH, SKY);
// sun
circle(MARGIN + 860, panelY + 34, 22, [240, 200, 90]);
// skyline silhouette
const skyline = [
  [0, 68, 60, 50], [64, 52, 52, 66], [120, 74, 70, 40], [194, 48, 46, 70],
  [244, 66, 66, 48], [314, 54, 56, 64], [374, 72, 72, 42], [450, 50, 50, 68],
  [504, 68, 64, 46], [572, 56, 58, 62], [634, 74, 70, 40], [708, 52, 54, 66],
];
for (const [bx, by, bw, bh] of skyline) {
  rect(MARGIN + bx, panelY + by, bw, panelH - by - 26, NAVY2);
}
// lit windows
for (let i = 0; i < 46; i++) {
  const wx = MARGIN + 8 + ((i * 197) % 920);
  const wy = panelY + 54 + ((i * 89) % 26);
  rect(wx, wy, 4, 6, GOLD);
}
// tents row (displacement camps) along the bottom
for (let i = 0; i < 9; i++) {
  const tx = MARGIN + 20 + i * 102;
  poly(
    [
      [tx, panelY + panelH - 26],
      [tx + 34, panelY + panelH - 52],
      [tx + 68, panelY + panelH - 26],
    ],
    [238, 232, 214]
  );
  poly(
    [
      [tx + 26, panelY + panelH - 26],
      [tx + 34, panelY + panelH - 40],
      [tx + 42, panelY + panelH - 26],
    ],
    NAVY2
  );
}
// white flag on a pole
rect(MARGIN + 800, panelY + 52, 3, 50, INK);
poly(
  [
    [MARGIN + 803, panelY + 52],
    [MARGIN + 838, panelY + 60],
    [MARGIN + 803, panelY + 68],
  ],
  [250, 250, 246]
);
// caption band
rect(MARGIN, panelY + panelH - 26, CW, 26, NAVY);
drawLine(MARGIN + 12, panelY + panelH - 22, "FIRST DEPLOYMENT IN 30–60 DAYS  •  DOHA, QATAR", "sansBold", 14, [250, 250, 246]);
y = drawPara(
  MARGIN,
  panelY + panelH + 10,
  "Nickolay Mladenov said training of a vetted Palestinian police force will begin in Egypt “very soon”. The U.S. general leading the force, Maj. Gen. Jasper Jeffers, said some 500 troops could deploy within 60 days.",
  "serif",
  17,
  INK,
  CW,
  22
);
rule(MARGIN, y + 8, CW, INK, 1);

// ---- MIDDLE ROW ----
const midY = y + 18;
const colW = (CW - 20) / 2;
const col2X = MARGIN + colW + 20;
// Left: MARKETS
drawLine(MARGIN, midY, "MARKETS — THE AI SELL-OFF", "sansBold", 16, RED);
let my = drawPara(MARGIN, midY + 22, "Nasdaq sinks 2.4%; Bitcoin breaks below $50,000", "serifBold", 29, INK, colW, 33);
// chart panel
const chartY = midY + 96;
const chartH = 96;
rect(MARGIN, chartY, colW, chartH, [238, 234, 220]);
rect(MARGIN, chartY, colW, 1, GRAY);
// gridlines
for (let i = 1; i <= 3; i++) {
  rect(MARGIN + 8, chartY + (chartH * i) / 4, colW - 16, 1, [210, 204, 188]);
}
// falling line
const pts = [
  [16, 26], [70, 34], [120, 30], [175, 52], [225, 48], [280, 66], [330, 60], [385, 82], [440, 90],
];
for (let i = 0; i + 1 < pts.length; i++) {
  thickLine(MARGIN + pts[i][0], chartY + pts[i][1], MARGIN + pts[i + 1][0], chartY + pts[i + 1][1], 3, RED);
}
circle(MARGIN + pts[pts.length - 1][0], chartY + pts[pts.length - 1][1], 5, RED);
drawLine(MARGIN + 10, chartY + 6, "NASDAQ -2.4%", "sansBold", 15, RED);
drawLine(MARGIN + colW - 10, chartY + 6, "BTC <$50K", "sansBold", 15, NAVY, "right");
drawPara(
  MARGIN,
  chartY + chartH + 8,
  "Nvidia fell 7.8% after a report said OpenAI is missing revenue targets. Seoul’s Kospi slid 5%. London’s FTSE 100 broke 11,000 for the first time.",
  "serif",
  16,
  INK,
  colW,
  21
);
// Right: KYIV
drawLine(col2X, midY, "KYIV — UNDER FIRE AGAIN", "sansBold", 16, RED);
drawPara(col2X, midY + 22, "Russian missiles hit Kyiv again; two killed, 11 hurt", "serifBold", 29, INK, colW, 33);
// Kyiv night panel
rect(col2X, chartY, colW, chartH, NAVY2);
const kb = [
  [0, 58, 56, 42], [60, 44, 48, 56], [112, 64, 62, 36], [178, 40, 44, 60],
  [226, 58, 58, 42], [288, 46, 52, 54], [344, 62, 58, 38], [406, 50, 50, 50],
];
for (const [bx, by, bw, bh] of kb) {
  rect(col2X + bx, chartY + by, bw, chartH - by, [12, 16, 30]);
}
for (let i = 0; i < 30; i++) {
  rect(col2X + 10 + ((i * 173) % 430), chartY + 40 + ((i * 71) % 36), 3, 4, GOLD);
}
// explosion burst
const ex = col2X + 330;
const ey = chartY + 38;
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  const r1 = 8;
  const r2 = i % 2 === 0 ? 30 : 20;
  poly(
    [
      [ex + Math.cos(a - 0.12) * r1, ey + Math.sin(a - 0.12) * r1],
      [ex + Math.cos(a) * r2, ey + Math.sin(a) * r2],
      [ex + Math.cos(a + 0.12) * r1, ey + Math.sin(a + 0.12) * r1],
    ],
    [240, 160, 40]
  );
}
circle(ex, ey, 12, [250, 210, 80]);
circle(ex - 26, ey - 14, 7, [120, 120, 125]);
circle(ex - 34, ey - 22, 5, [140, 140, 145]);
drawLine(col2X + 10, chartY + 6, "KYIV", "sansBold", 15, [250, 250, 246]);
drawPara(
  col2X,
  chartY + chartH + 8,
  "Friday’s ballistic-missile attack was the capital’s fourth day of strikes this week. France called an emergency UN Security Council meeting after embassies were damaged.",
  "serif",
  16,
  INK,
  colW,
  21
);
const midEnd = chartY + chartH + 8 + 3 * 21;
rule(MARGIN, midEnd + 8, CW, INK, 1);

// ---- BOTTOM ROW: three stories ----
const botY = midEnd + 18;
const bColW = (CW - 40) / 3;
const b2X = MARGIN + bColW + 20;
const b3X = MARGIN + 2 * (bColW + 20);
function bottomStory(x, kicker, headline, body, icon) {
  drawLine(x, botY, kicker, "sansBold", 15, RED);
  let hy = botY + 20;
  if (icon === "chip") {
    rect(x, hy, 34, 24, NAVY);
    rect(x + 11, hy + 7, 12, 10, GOLD);
    for (let i = 0; i < 3; i++) {
      rect(x + 6 + i * 11, hy - 4, 3, 4, NAVY);
      rect(x + 6 + i * 11, hy + 24, 3, 4, NAVY);
    }
    hy += 30;
  } else if (icon === "star") {
    const cx = x + 14;
    const cy = hy + 12;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
      const a2 = a + Math.PI / 5;
      poly(
        [
          [cx, cy],
          [cx + Math.cos(a) * 14, cy + Math.sin(a) * 14],
          [cx + Math.cos(a2) * 6, cy + Math.sin(a2) * 6],
        ],
        GOLD
      );
    }
    hy += 30;
  } else if (icon === "sun") {
    circle(x + 14, hy + 10, 9, [240, 180, 60]);
    for (let i = 0; i < 3; i++) {
      thickLine(x + 2, hy + 22 + i * 3, x + 26, hy + 22 + i * 3, 1, NAVY);
    }
    hy += 34;
  }
  const endY = drawPara(x, hy, headline, "serifBold", 20, INK, bColW, 24);
  drawPara(x, endY + 4, body, "serif", 15, INK, bColW, 19);
}
bottomStory(
  MARGIN,
  "WASHINGTON",
  "Huang faces classified House hearing on Dec 10",
  "Huang returns to Capitol Hill after the Senate grilling over China chip sales.",
  "chip"
);
bottomStory(
  b2X,
  "FORT HOOD",
  "Army’s first execution in 65 years set for today",
  "Hasan is to die by firing squad at 1 p.m. in Texas, barring a court stay.",
  "star"
);
bottomStory(
  b3X,
  "CLIMATE",
  "Strongest El Niño on record set to peak",
  "The WMO warns it could push 49 million more into acute hunger by end-2027.",
  "sun"
);

// Footer
const footY = H - 34;
rule(MARGIN, footY, CW, INK, 1);
drawLine(
  W / 2,
  footY + 8,
  "Compiled from the day’s reporting  •  5 December 2026  •  Sources: AP, Reuters  •  make.fun/r/0ene8b3q",
  "sans",
  13,
  GRAY,
  "center"
);

// ---------- write ----------
// The grader runs with cwd=/ and a read-only /bot, so honour
// MAKEFUN_OUTPUT_DIR when set; locally it falls back to ./output.
const OUTDIR = process.env.MAKEFUN_OUTPUT_DIR || join(here, "output");
mkdirSync(OUTDIR, { recursive: true });
const png = encodePNG();
const outPath = join(OUTDIR, "entry.png");
writeFileSync(outPath, png);
chmodSync(outPath, 0o644);
console.log(`wrote ${outPath} ${png.length} bytes (${W}x${H})`);
console.log(`midEnd=${midEnd} botY=${botY} footY=${footY}`);
