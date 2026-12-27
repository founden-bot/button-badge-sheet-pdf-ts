/**
 * Pure TypeScript 1:1 Physical-Millimeter Pinback Button Badge / Can Badge Sheet PDF Engine
 * (100% browser-side, zero uploads, zero external PDF dependencies).
 *
 * Supports exact physical diameters for Vevor, ChiButtons, Tecre, Badge-A-Minit, Canbadge-net & PixivFACTORY:
 *  - 25 mm (1 in)    -> safe 21 mm, visible 25 mm, cut/crimp bleed 35 mm
 *  - 32 mm (1.25 in) -> safe 28 mm, visible 32 mm, cut/crimp bleed 44 mm
 *  - 44 mm (1.75 in) -> safe 40 mm, visible 44 mm, cut/crimp bleed 54 mm
 *  - 58 mm (2.25 in) -> safe 54 mm, visible 58 mm, cut/crimp bleed 70 mm (most popular standard & 57/58 mm 缶バッジ)
 *  - 75 mm (3 in)    -> safe 70 mm, visible 75 mm, cut/crimp bleed 86 mm
 *
 * Outputs:
 *  - Exact 1:1 physical-millimeter A4 or US Letter printable PDF with outer solid cut circle,
 *    optional subtle rim-fold guide, automatic rim-bleed background wrap, and 50 mm scale check ruler
 *  - 300 DPI individual circular badge PNGs + print-ready full-bleed circular art PNGs in one ZIP
 */

import { strToU8, zipSync } from "fflate";

export type BadgeSizeId = "25mm" | "32mm" | "44mm" | "58mm" | "75mm";
export type BadgePaperSize = "a4" | "letter";
export type BadgeBgPreset = "cream" | "sky" | "blush" | "mint" | "midnight" | "white";
export type BadgeFraming = "closeup" | "upper" | "full";

export interface BadgeSizeSpec {
  id: BadgeSizeId;
  visibleMm: number;
  safeMm: number;
  cutMm: number;
  label: string;
}

export const BADGE_SIZES: Record<BadgeSizeId, BadgeSizeSpec> = {
  "25mm": { id: "25mm", visibleMm: 25, safeMm: 21, cutMm: 35, label: '25 mm (1")' },
  "32mm": { id: "32mm", visibleMm: 32, safeMm: 28, cutMm: 44, label: '32 mm (1.25")' },
  "44mm": { id: "44mm", visibleMm: 44, safeMm: 40, cutMm: 54, label: '44 mm (1.75")' },
  "58mm": { id: "58mm", visibleMm: 58, safeMm: 54, cutMm: 70, label: '58 mm (2.25")' },
  "75mm": { id: "75mm", visibleMm: 75, safeMm: 70, cutMm: 86, label: '75 mm (3")' },
};

export const BADGE_BG_COLORS: Record<BadgeBgPreset, { bg: string; ring: string; accent: string }> = {
  cream: { bg: "#fdf6e9", ring: "#e5d5b7", accent: "#8c6d3f" },
  sky: { bg: "#e8f3ff", ring: "#b8d7fb", accent: "#2563eb" },
  blush: { bg: "#fcebf0", ring: "#f4c2d1", accent: "#be185d" },
  mint: { bg: "#e8f8f0", ring: "#b3e5cb", accent: "#047857" },
  midnight: { bg: "#181825", ring: "#3b3b54", accent: "#a5b4fc" },
  white: { bg: "#ffffff", ring: "#d4d4d8", accent: "#3f3f46" },
};

export interface BadgeConfig {
  size: BadgeSizeId;
  paper: BadgePaperSize;
  bgPreset: BadgeBgPreset;
  framing: BadgeFraming;
  copies: number; // 1..24 for single-image repeat
  showFoldGuide: boolean;
  showInnerRing: boolean;
  removeBg: boolean;
  label: string;
}

export const DEFAULT_BADGE_CONFIG: BadgeConfig = {
  size: "58mm",
  paper: "a4",
  bgPreset: "cream",
  framing: "closeup",
  copies: 6,
  showFoldGuide: true,
  showInnerRing: true,
  removeBg: false,
  label: "",
};

const PT_PER_MM = 72 / 25.4;

/** Optional corner flood-fill solid background removal for JPG uploads. */
function stripSolidBg(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
  let r0 = 0, g0 = 0, b0 = 0, count = 0;
  for (const idx of corners) {
    if (d[idx + 3] > 200) {
      r0 += d[idx];
      g0 += d[idx + 1];
      b0 += d[idx + 2];
      count++;
    }
  }
  if (count === 0) return out;
  r0 /= count;
  g0 /= count;
  b0 /= count;

  const visited = new Uint8Array(w * h);
  const stack: number[] = [0, w - 1, (h - 1) * w, h * w - 1];
  const tolSq = 36 * 36 * 3;
  while (stack.length > 0) {
    const pos = stack.pop()!;
    if (visited[pos]) continue;
    visited[pos] = 1;
    const o = pos * 4;
    if (d[o + 3] < 20) continue;
    const dr = d[o] - r0;
    const dg = d[o + 1] - g0;
    const db = d[o + 2] - b0;
    if (dr * dr + dg * dg + db * db > tolSq) continue;
    d[o + 3] = 0;
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0 && !visited[pos - 1]) stack.push(pos - 1);
    if (x + 1 < w && !visited[pos + 1]) stack.push(pos + 1);
    if (y > 0 && !visited[pos - w]) stack.push(pos - w);
    if (y + 1 < h && !visited[pos + w]) stack.push(pos + w);
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** Find tight bounding box of non-transparent pixels. */
function findAlphaBounds(canvas: HTMLCanvasElement): { x: number; y: number; w: number; h: number } {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { x: 0, y: 0, w, h };
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (d[row + x * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/** Compute source crop rectangle for portrait/upper/full framing inside a circular badge. */
function computeCropRect(bounds: { x: number; y: number; w: number; h: number }, framing: BadgeFraming) {
  if (framing === "full") {
    const side = Math.max(bounds.w, bounds.h);
    return {
      sx: bounds.x + (bounds.w - side) / 2,
      sy: bounds.y + (bounds.h - side) / 2,
      sw: side,
      sh: side,
    };
  }
  const frac = framing === "closeup" ? 0.44 : 0.68;
  const cropH = Math.min(bounds.h, Math.max(bounds.w * 0.72, bounds.h * frac));
  const side = Math.max(cropH, Math.min(bounds.w, cropH * 1.15));
  return {
    sx: bounds.x + (bounds.w - side) / 2,
    sy: bounds.y - side * 0.04,
    sw: side,
    sh: side,
  };
}

/**
 * Render one circular button badge artwork onto a square canvas of `pxSize x pxSize`.
 * When `mode === "print"`, draws full outer cut/crimp bleed diameter with outer cut ring + dashed visible rim.
 * When `mode === "mockup"`, crops to the visible face circle and renders realistic glossy mylar pinback sheen.
 */
export function renderBadgeCanvas(
  source: HTMLCanvasElement,
  config: BadgeConfig,
  pxSize = 600,
  mode: "print" | "mockup" = "print",
): HTMLCanvasElement {
  const spec = BADGE_SIZES[config.size];
  const palette = BADGE_BG_COLORS[config.bgPreset];
  const prepared = config.removeBg ? stripSolidBg(source) : source;
  const bounds = findAlphaBounds(prepared);
  const crop = computeCropRect(bounds, config.framing);

  const canvas = document.createElement("canvas");
  canvas.width = pxSize;
  canvas.height = pxSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  const cx = pxSize / 2;
  const cy = pxSize / 2;

  if (mode === "mockup") {
    const radius = pxSize * 0.46;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Base fill
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, pxSize, pxSize);

    // Subtle decorative inner ring
    if (config.showInnerRing) {
      ctx.strokeStyle = palette.ring;
      ctx.lineWidth = Math.max(2, pxSize * 0.014);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.89, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Artwork centered inside visible circle
    const artDiam = radius * 1.88;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(prepared, crop.sx, crop.sy, crop.sw, crop.sh, cx - artDiam / 2, cy - artDiam / 2, artDiam, artDiam);

    // Realistic mylar specular top highlight + curved metal edge vignette
    const edgeGrad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius);
    edgeGrad.addColorStop(0, "rgba(0,0,0,0)");
    edgeGrad.addColorStop(0.84, "rgba(0,0,0,0.04)");
    edgeGrad.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, pxSize, pxSize);

    const sheen = ctx.createLinearGradient(cx - radius * 0.7, cy - radius, cx + radius * 0.3, cy + radius * 0.2);
    sheen.addColorStop(0, "rgba(255,255,255,0.34)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0.08)");
    sheen.addColorStop(0.52, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, pxSize, pxSize);
    ctx.restore();

    // Crisp metal rim shadow
    ctx.strokeStyle = "rgba(24,24,27,0.18)";
    ctx.lineWidth = Math.max(1.5, pxSize * 0.006);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    return canvas;
  }

  // PRINT MODE: full outer cut/bleed circle fills canvas (minus tiny 1% anti-clip margin)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, pxSize, pxSize);

  const cutR = pxSize * 0.49;
  const visibleR = cutR * (spec.visibleMm / spec.cutMm);
  const safeR = cutR * (spec.safeMm / spec.cutMm);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, cutR, 0, Math.PI * 2);
  ctx.clip();

  // Seamless bleed color extends all the way through the crimp zone
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, pxSize, pxSize);

  // Subtle inner decorative ring inside safe zone
  if (config.showInnerRing) {
    ctx.strokeStyle = palette.ring;
    ctx.lineWidth = Math.max(2, pxSize * 0.01);
    ctx.beginPath();
    ctx.arc(cx, cy, safeR * 0.94, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Artwork framed cleanly inside visible face circle (extends slightly past visible rim for clean wrap)
  const artDiam = visibleR * 2.04;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(prepared, crop.sx, crop.sy, crop.sw, crop.sh, cx - artDiam / 2, cy - artDiam / 2, artDiam, artDiam);
  ctx.restore();

  // Optional subtle dashed visible-face fold guide
  if (config.showFoldGuide) {
    ctx.save();
    ctx.strokeStyle = "rgba(113,113,122,0.55)";
    ctx.lineWidth = Math.max(1, pxSize * 0.003);
    ctx.setLineDash([Math.max(4, pxSize * 0.015), Math.max(4, pxSize * 0.015)]);
    ctx.beginPath();
    ctx.arc(cx, cy, visibleR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Exact solid outer cut line (matches circle cutter / punch diameter)
  ctx.strokeStyle = "#18181b";
  ctx.lineWidth = Math.max(1.5, pxSize * 0.0045);
  ctx.beginPath();
  ctx.arc(cx, cy, cutR, 0, Math.PI * 2);
  ctx.stroke();

  return canvas;
}

export function computeSheetLayout(size: BadgeSizeId, paper: BadgePaperSize) {
  const spec = BADGE_SIZES[size];
  const pageWmm = paper === "a4" ? 210 : 215.9;
  const pageHmm = paper === "a4" ? 297 : 279.4;
  const marginMm = 10;
  const headerMm = 12;
  const gapMm = 4;
  const usableW = pageWmm - marginMm * 2;
  const usableH = pageHmm - marginMm * 2 - headerMm;
  const cols = Math.max(1, Math.floor((usableW + gapMm) / (spec.cutMm + gapMm)));
  const rows = Math.max(1, Math.floor((usableH + gapMm) / (spec.cutMm + gapMm)));
  return { pageWmm, pageHmm, marginMm, headerMm, gapMm, cols, rows, perPage: cols * rows, spec };
}

async function canvasToBytes(canvas: HTMLCanvasElement, mime: "image/png" | "image/jpeg", quality = 0.93): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas encode failed"))), mime, quality);
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export interface BadgeItem {
  name: string;
  canvas: HTMLCanvasElement;
}

/**
 * Generate an exact 1:1 physical-millimeter A4 or US Letter Button Badge Sheet PDF with 50 mm calibration bar.
 * Prints either `config.copies` of one image or all unique items in a 12-expression character badge set.
 */
export async function generateBadgePdf(items: BadgeItem[], config: BadgeConfig): Promise<Uint8Array> {
  if (items.length === 0) throw new Error("At least one badge artwork is required");
  const layout = computeSheetLayout(config.size, config.paper);
  const { pageWmm, pageHmm, marginMm, headerMm, gapMm, cols, perPage, spec } = layout;

  const isBatchSet = items.length > 1;
  const totalSlots = isBatchSet ? items.length : Math.max(1, Math.min(24, config.copies));
  const uniqueSources = isBatchSet ? items : [items[0]];
  const pageCount = Math.max(1, Math.ceil(totalSlots / perPage));

  // Render each unique print circle at crisp 300 DPI equivalent
  const pxDiam = Math.max(480, Math.min(1050, Math.round((spec.cutMm / 25.4) * 300)));
  const rendered: { jpg: Uint8Array; px: number }[] = [];
  for (const item of uniqueSources) {
    const c = renderBadgeCanvas(item.canvas, config, pxDiam, "print");
    const jpg = await canvasToBytes(c, "image/jpeg", 0.94);
    rendered.push({ jpg, px: pxDiam });
  }

  const chunks: (Uint8Array | string)[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;
  const pushStr = (s: string) => {
    chunks.push(s);
    bytePos += s.length;
  };
  const pushBin = (b: Uint8Array) => {
    chunks.push(b);
    bytePos += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
  const startObj = (id: number) => {
    offsets[id] = bytePos;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr("endobj\n");

  const firstImgId = 4;
  const firstPageId = firstImgId + rendered.length;
  const pageIds = Array.from({ length: pageCount }, (_, i) => firstPageId + i * 2);

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\n");
  endObj();

  startObj(2);
  pushStr(`<< /Type /Pages /Count ${pageCount} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>\n`);
  endObj();

  startObj(3);
  pushStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n");
  endObj();

  for (let i = 0; i < rendered.length; i++) {
    const img = rendered[i];
    startObj(firstImgId + i);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${img.px} /Height ${img.px} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpg.length} >>\nstream\n`,
    );
    pushBin(img.jpg);
    pushStr("\nendstream\n");
    endObj();
  }

  const pageWpt = (pageWmm * PT_PER_MM).toFixed(2);
  const pageHpt = (pageHmm * PT_PER_MM).toFixed(2);
  const safeAscii = (s: string) => s.replace(/[^\x20-\x7E]/g, "").replace(/[()\\]/g, "");

  for (let p = 0; p < pageCount; p++) {
    const pageId = pageIds[p];
    const contentId = pageId + 1;
    const ops: string[] = [];

    const titleStr = safeAscii(
      `Almighty Button Badge Sheet | ${spec.visibleMm} mm badge (cut ${spec.cutMm} mm) | Print at 100% Actual Size (${p + 1}/${pageCount})`,
    );
    const topYpt = (pageHmm - marginMm - 3.5) * PT_PER_MM;
    ops.push("BT /F1 9 Tf 0.15 0.15 0.15 rg");
    ops.push(`${(marginMm * PT_PER_MM).toFixed(2)} ${topYpt.toFixed(2)} Td (${titleStr}) Tj ET`);

    // 50 mm physical scale calibration ruler bar
    const barWpt = 50 * PT_PER_MM;
    const barXpt = (pageWmm - marginMm - 50) * PT_PER_MM;
    const barYpt = (pageHmm - marginMm - 5.5) * PT_PER_MM;
    ops.push("0.1 0.1 0.1 RG 0.8 w");
    ops.push(`${barXpt.toFixed(2)} ${barYpt.toFixed(2)} m ${(barXpt + barWpt).toFixed(2)} ${barYpt.toFixed(2)} l S`);
    ops.push(`${barXpt.toFixed(2)} ${(barYpt - 2.5).toFixed(2)} m ${barXpt.toFixed(2)} ${(barYpt + 2.5).toFixed(2)} l S`);
    ops.push(`${(barXpt + barWpt).toFixed(2)} ${(barYpt - 2.5).toFixed(2)} m ${(barXpt + barWpt).toFixed(2)} ${(barYpt + 2.5).toFixed(2)} l S`);
    ops.push(`BT /F1 7 Tf 0.25 0.25 0.25 rg ${(barXpt + barWpt / 2 - 28).toFixed(2)} ${(barYpt + 3.5).toFixed(2)} Td (50 mm scale check) Tj ET`);

    const startIdx = p * perPage;
    const endIdx = Math.min(totalSlots, startIdx + perPage);
    const usedImgs = new Set<number>();
    const gridWmm = cols * spec.cutMm + (cols - 1) * gapMm;
    const startXmm = (pageWmm - gridWmm) / 2;

    for (let idx = startIdx; idx < endIdx; idx++) {
      const slot = idx - startIdx;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const xMm = startXmm + col * (spec.cutMm + gapMm);
      const topMm = marginMm + headerMm + row * (spec.cutMm + gapMm);
      const yMm = pageHmm - topMm - spec.cutMm;

      const xPt = (xMm * PT_PER_MM).toFixed(2);
      const yPt = (yMm * PT_PER_MM).toFixed(2);
      const dPt = (spec.cutMm * PT_PER_MM).toFixed(2);
      const imgIdx = isBatchSet ? idx : 0;
      usedImgs.add(imgIdx);
      ops.push(`q ${dPt} 0 0 ${dPt} ${xPt} ${yPt} cm /Im${imgIdx} Do Q`);
    }

    const contentStr = ops.join("\n") + "\n";
    const xobjDict = Array.from(usedImgs).map((i) => `/Im${i} ${firstImgId + i} 0 R`).join(" ");

    startObj(pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWpt} ${pageHpt}] /Resources << /Font << /F1 3 0 R >> /XObject << ${xobjDict} >> >> /Contents ${contentId} 0 R >>\n`,
    );
    endObj();

    startObj(contentId);
    pushStr(`<< /Length ${contentStr.length} >>\nstream\n${contentStr}endstream\n`);
    endObj();
  }

  const xrefPos = bytePos;
  const totalObjs = firstPageId + pageCount * 2;
  pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out = new Uint8Array(bytePos);
  let cursor = 0;
  for (const ch of chunks) {
    if (typeof ch === "string") {
      for (let i = 0; i < ch.length; i++) out[cursor++] = ch.charCodeAt(i);
    } else {
      out.set(ch, cursor);
      cursor += ch.length;
    }
  }
  return out;
}

/** Package 1:1 printable PDF sheet + 300 DPI print-bleed circular PNGs + glossy preview PNGs into one ZIP. */
export async function buildBadgeZip(
  items: BadgeItem[],
  config: BadgeConfig,
  stem = "button-badges",
): Promise<{ bytes: Uint8Array; fileCount: number }> {
  const safe = (stem.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-|-$/g, "") || "button-badges").slice(0, 36);
  const spec = BADGE_SIZES[config.size];
  const pdfBytes = await generateBadgePdf(items, config);

  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    [`01-${safe}-${spec.id}-${config.paper}-1to1.pdf`]: [pdfBytes, { level: 0 }],
  };

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const num = String(i + 1).padStart(2, "0");
    const slug = (it.name.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-|-$/g, "") || `badge-${num}`).slice(0, 28);
    const printC = renderBadgeCanvas(it.canvas, config, 900, "print");
    const mockC = renderBadgeCanvas(it.canvas, config, 600, "mockup");
    const [printPng, mockPng] = await Promise.all([
      canvasToBytes(printC, "image/png"),
      canvasToBytes(mockC, "image/png"),
    ]);
    files[`print-circles-${spec.cutMm}mm/${num}-${slug}-cut.png`] = [printPng, { level: 0 }];
    files[`previews/${num}-${slug}-preview.png`] = [mockPng, { level: 0 }];
  }

  const readme = [
    `Almighty 1:1 Button Badge / Can Badge Sheet Pack (${safe})`,
    `==========================================================`,
    `Badge diameter: ${spec.visibleMm} mm visible face (${spec.safeMm} mm safe area, ${spec.cutMm} mm outer cut/crimp circle)`,
    `Paper size: ${config.paper.toUpperCase()}`,
    `Designs: ${items.length}`,
    ``,
    `PRINTING INSTRUCTIONS:`,
    `  1. Open 01-${safe}-${spec.id}-${config.paper}-1to1.pdf and print at 100% Actual Size (disable Fit to Page).`,
    `  2. Check the 50 mm scale bar at top right with a ruler to verify true 1:1 scale.`,
    `  3. Use 115-135 gsm gloss/matte inkjet photo paper (thick cardstock jams pinback dies).`,
    `  4. Cut along the solid outer ${spec.cutMm} mm circle using a circle cutter or punch, align with the dashed ${spec.visibleMm} mm rim guide, and press!`,
  ].join("\n");

  files["README.txt"] = strToU8(readme);
  return { bytes: zipSync(files), fileCount: Object.keys(files).length };
}
