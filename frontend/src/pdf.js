const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 16;

function concat(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function text(value) {
  return new TextEncoder().encode(value);
}

export function buildPdf(images) {
  const pages = images.length ? images : [{ width: 1, height: 1, jpeg: Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]) }];
  const chunks = [];
  let size = 0;
  const push = (value) => {
    const data = typeof value === "string" ? text(value) : value;
    chunks.push(data);
    size += data.length;
  };
  const offsets = [0];
  const object = (body) => {
    offsets.push(size);
    push(body);
  };
  push("%PDF-1.4\n");
  const count = pages.length;
  const kids = pages.map((_, index) => `${3 + index * 3} 0 R`).join(" ");
  object("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  object(`2 0 obj\n<< /Type /Pages /Count ${count} /Kids [${kids}] >>\nendobj\n`);
  pages.forEach((page, index) => {
    const pageId = 3 + index * 3;
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    const contentWidth = PAGE_WIDTH - MARGIN * 2;
    const contentHeight = PAGE_HEIGHT - MARGIN * 2;
    const scale = Math.min(contentWidth / page.width, contentHeight / page.height);
    const fitted = page.width * scale;
    const height = page.height * scale;
    const x = (PAGE_WIDTH - fitted) / 2;
    const y = PAGE_HEIGHT - MARGIN - height;
    const stream = `q\n${fitted.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im${index} Do\nQ\n`;
    object(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /XObject << /Im${index} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`);
    object(`${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`);
    offsets.push(size);
    push(text(`${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`));
    push(page.jpeg);
    push(text("\nendstream\nendobj\n"));
  });
  const xref = size;
  const total = 2 + count * 3;
  let table = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= total; index += 1) {
    table += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  push(table);
  push(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return concat(chunks);
}

/** Découpe entre les systèmes, pour qu'une page ne coupe pas une portée. */
/** Écarte les systèmes pour remplir la page, sans étirer les notes. */
export function spreadPage(systems, limit, fill) {
  const list = systems.filter((span) => span.height > 0);
  const used = list.reduce((sum, span) => sum + span.height, 0);
  const target = fill && list.length > 1 && limit > used ? limit : Math.max(used, 1);
  const gap = list.length > 1 ? (target - used) / (list.length - 1) : 0;
  let y = 0;
  return {
    height: target,
    systems: list.map((span, index) => {
      const placed = { sourceTop: span.top, sourceHeight: span.height, y };
      y += span.height + (index < list.length - 1 ? gap : 0);
      return placed;
    }),
  };
}

export function pageBreaks(spans, limit) {
  const list = spans.filter((span) => span.height > 0).sort((a, b) => a.top - b.top);
  if (!list.length || !(limit > 0)) return [];
  const pages = [];
  let top = list[0].top;
  let bottom = top;
  for (const span of list) {
    const next = span.top + span.height;
    if (bottom > top && next - top > limit) {
      pages.push({ top, height: bottom - top });
      top = span.top;
    }
    bottom = next;
  }
  if (bottom > top) pages.push({ top, height: bottom - top });
  return pages;
}

export function attachScore(pdf, xml) {
  if (!xml) return pdf;
  return concat([pdf, text(`\n%LUTRIN\n${xml}\n`)]);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image"));
    image.src = url;
  });
}

function systemSpans(svg, totalHeight) {
  const spans = [...svg.querySelectorAll("[data-system]")].map((el) => ({
    top: Number(el.getAttribute("data-top")) || 0,
    height: Number(el.getAttribute("data-height")) || 0,
  })).filter((span) => span.height > 0);
  return spans.length ? spans : [{ top: 0, height: totalHeight }];
}

export async function renderScorePdf(svg) {
  const width = Number(svg.getAttribute("width")) || svg.getBoundingClientRect().width || 800;
  const height = Number(svg.getAttribute("height")) || svg.getBoundingClientRect().height || 400;
  const clone = svg.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.style.width = "";
  clone.style.height = "";
  clone.querySelectorAll("[data-caret]").forEach((el) => el.remove());
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = "text{font-family:Georgia,'Liberation Serif','Times New Roman',serif}";
  clone.insertBefore(style, clone.firstChild);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  try {
    const image = await loadImage(url);
    const scale = 2;
    const spans = systemSpans(clone, height);
    const sourcePageHeight = width * ((PAGE_HEIGHT - MARGIN * 2) / (PAGE_WIDTH - MARGIN * 2));
    const slices = pageBreaks(spans, sourcePageHeight);
    const pages = [];
    const pageSlices = slices.length ? slices : [{ top: 0, height }];
    for (let index = 0; index < pageSlices.length; index += 1) {
      const slice = pageSlices[index];
      const inside = spans.filter((span) => span.top >= slice.top - 0.5 && span.top < slice.top + slice.height - 0.5);
      const placed = spreadPage(
        inside.length ? inside : [{ top: slice.top, height: slice.height }],
        sourcePageHeight,
        index < pageSlices.length - 1,
      );
      const pixelWidth = Math.max(1, Math.round(width * scale));
      const pixelHeight = Math.max(1, Math.round(placed.height * scale));
      const piece = document.createElement("canvas");
      piece.width = pixelWidth;
      piece.height = pixelHeight;
      const pieceContext = piece.getContext("2d");
      pieceContext.fillStyle = "#fffaf2";
      pieceContext.fillRect(0, 0, pixelWidth, pixelHeight);
      for (const system of placed.systems) {
        pieceContext.drawImage(
          image,
          0,
          system.sourceTop,
          width,
          system.sourceHeight,
          0,
          system.y * scale,
          pixelWidth,
          system.sourceHeight * scale,
        );
      }
      const jpeg = new Uint8Array(await new Promise((resolve) => {
        piece.toBlob(async (blob) => resolve(new Uint8Array(await blob.arrayBuffer())), "image/jpeg", 0.94);
      }));
      pages.push({ width: pixelWidth, height: pixelHeight, jpeg });
    }
    return buildPdf(pages);
  } finally {
    URL.revokeObjectURL(url);
  }
}
