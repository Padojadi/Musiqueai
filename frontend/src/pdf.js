const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const MARGIN = 32;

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
    const drawWidth = PAGE_WIDTH - MARGIN * 2;
    const drawHeight = drawWidth * (page.height / page.width);
    const fitted = Math.min(drawWidth, drawHeight > PAGE_HEIGHT - MARGIN * 2 ? (PAGE_HEIGHT - MARGIN * 2) * (page.width / page.height) : drawWidth);
    const height = fitted * (page.height / page.width);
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

export async function renderScorePdf(svg) {
  const width = Number(svg.getAttribute("width")) || svg.getBoundingClientRect().width || 800;
  const height = Number(svg.getAttribute("height")) || svg.getBoundingClientRect().height || 400;
  const clone = svg.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  try {
    const image = await loadImage(url);
    const scale = Math.min(2, 3600 / Math.max(width, height));
    const pixelWidth = Math.max(1, Math.round(width * scale));
    const pixelHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fffaf2";
    context.fillRect(0, 0, pixelWidth, pixelHeight);
    context.drawImage(image, 0, 0, pixelWidth, pixelHeight);
    const pageWidth = PAGE_WIDTH - MARGIN * 2;
    const pageHeight = PAGE_HEIGHT - MARGIN * 2;
    const sliceHeight = Math.max(1, Math.floor(pixelWidth * (pageHeight / pageWidth)));
    const pages = [];
    for (let top = 0; top < pixelHeight; top += sliceHeight) {
      const slice = Math.min(sliceHeight, pixelHeight - top);
      const piece = document.createElement("canvas");
      piece.width = pixelWidth;
      piece.height = slice;
      const pieceContext = piece.getContext("2d");
      pieceContext.fillStyle = "#fffaf2";
      pieceContext.fillRect(0, 0, pixelWidth, slice);
      pieceContext.drawImage(canvas, 0, top, pixelWidth, slice, 0, 0, pixelWidth, slice);
      const jpeg = new Uint8Array(await new Promise((resolve) => {
        piece.toBlob(async (blob) => resolve(new Uint8Array(await blob.arrayBuffer())), "image/jpeg", 0.92);
      }));
      pages.push({ width: pixelWidth, height: slice, jpeg });
    }
    return buildPdf(pages);
  } finally {
    URL.revokeObjectURL(url);
  }
}
