type ExamReport = {
  patientName: string;
  examDate: string;
  title: string;
  icd10: string;
  result: string;
  notes: string;
};

const width = 1240;
const height = 1754;
const margin = 95;
const lineHeight = 46;

function wrapText(ctx: CanvasRenderingContext2D, text: string) {
  const lines: string[] = [];
  const maxWidth = width - 2 * margin;
  for (const paragraph of text.normalize("NFC").split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? line + " " + word : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      // Chuỗi dài không có khoảng trắng vẫn phải tự ngắt gọn trong lề trang.
      for (const character of word) {
        if (ctx.measureText(line + character).width > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

function renderReport(report: ExamReport) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không thể tạo ảnh cho tài liệu PDF.");

  const font = "Arial, sans-serif";
  const [year, month, day] = report.examDate.split("-");
  const sections = [
    ["Bệnh nhân", report.patientName],
    ["Ngày khám", [day, month, year].join("/")],
    ["Tên hồ sơ", report.title],
    ["Mã ICD-10", report.icd10],
    ["Kết quả khám", report.result],
    ...(report.notes ? [["Ghi chú", report.notes]] : []),
  ];

  ctx.font = `30px ${font}`;
  const lines = sections.flatMap(([label, value]) => [
    { text: label, heading: true },
    ...wrapText(ctx, value).map((text) => ({ text, heading: false })),
    { text: "", heading: false },
  ]);

  const headerBaseline = 143;
  const bodyBaseline = 226;
  const footerBaseline = height - 78;
  const pageLineLimit = Math.floor(
    (footerBaseline - bodyBaseline - 45) / lineHeight,
  );
  const pages: string[] = [];

  for (let start = 0; start < lines.length;) {
    let end = Math.min(start + pageLineLimit, lines.length);
    // Giữ tiêu đề mục đi liền với dòng nội dung đầu tiên của mục đó.
    if (end < lines.length && lines[end - 1].heading) end--;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#17413d";
    ctx.font = `bold 56px ${font}`;
    ctx.fillText("PHIẾU KẾT QUẢ KHÁM", margin, headerBaseline);
    ctx.fillStyle = "#203535";
    for (const [index, line] of lines.slice(start, end).entries()) {
      ctx.font = `${line.heading ? "bold " : ""}30px ${font}`;
      ctx.fillText(line.text, margin, bodyBaseline + index * lineHeight);
    }
    ctx.font = `24px ${font}`;
    ctx.fillText(`Trang ${pages.length + 1}`, margin, footerBaseline);
    // Chụp lại trang hiện tại trước khi xóa và vẽ lại canvas.
    pages.push(canvas.toDataURL("image/jpeg", 0.9));
    start = end;
  }
  return pages;
}

async function renderAttachment(file: File, pageNumber: number) {
  if (
    !["image/jpeg", "image/png"].includes(file.type) ||
    file.size === 0 ||
    file.size > 5 * 1024 * 1024
  ) {
    throw new Error("Chọn ảnh PNG hoặc JPEG có dung lượng tối đa 5 MB.");
  }

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(
      "Không đọc được ảnh đính kèm. Hãy chọn ảnh PNG hoặc JPEG khác.",
    );
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Trình duyệt không thể đưa ảnh vào PDF.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#17413d";
    ctx.font = "bold 56px Arial, sans-serif";
    ctx.fillText("ẢNH ĐÍNH KÈM", margin, 143);

    const imageTop = 205;
    const availableWidth = width - 2 * margin;
    const availableHeight = height - imageTop - 140;
    const scale = Math.min(
      1,
      availableWidth / bitmap.width,
      availableHeight / bitmap.height,
    );
    const imageWidth = bitmap.width * scale;
    const imageHeight = bitmap.height * scale;
    const left = (width - imageWidth) / 2;
    ctx.drawImage(bitmap, left, imageTop, imageWidth, imageHeight);
    ctx.font = "24px Arial, sans-serif";
    ctx.fillText(`Trang ${pageNumber}`, margin, height - 78);
    return canvas.toDataURL("image/jpeg", 0.92);
  } finally {
    bitmap.close();
  }
}

function decodeJpeg(dataUrl: string) {
  const [format, base64] = dataUrl.split(",", 2);
  if (format !== "data:image/jpeg;base64" || !base64) {
    throw new Error(
      "Không thể kết xuất phiếu khám. Hãy thử lại trên trình duyệt khác.",
    );
  }
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/** Tạo tệp PDF khổ A4 từ các trang đã vẽ, giữ nguyên chữ tiếng Việt theo hiển thị trình duyệt. */
export async function createExamPdf(report: ExamReport, attachment?: File) {
  const parts: BlobPart[] = [];
  const offsets = [0];
  let length = 0;

  // Toàn bộ cú pháp PDF bên dưới là ASCII; dữ liệu JPEG được giữ riêng ở dạng nhị phân.
  function append(part: string | Blob) {
    parts.push(part);
    length += typeof part === "string" ? part.length : part.size;
  }
  function object(contents: (string | Blob)[]) {
    const number = offsets.length;
    offsets.push(length);
    append(`${number} 0 obj\n`);
    for (const part of contents) append(part);
    append("\nendobj\n");
  }

  const pages = renderReport(report);
  if (attachment)
    pages.push(await renderAttachment(attachment, pages.length + 1));
  const pageIds = pages.map((_, index) => 3 + index * 3);
  append("%PDF-1.4\n");
  append(new Blob([new Uint8Array([37, 226, 227, 207, 211, 10])]));
  object(["<< /Type /Catalog /Pages 2 0 R >>"]);
  object([
    `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`,
  ]);
  for (const [index, page] of pages.entries()) {
    const pageId = pageIds[index];
    const jpeg = new Blob([decodeJpeg(page)]);
    const drawing = "q 595 0 0 842 0 0 cm /Image0 Do Q\n";
    object([
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Image0 ${pageId + 1} 0 R >> >> /Contents ${pageId + 2} 0 R >>`,
    ]);
    object([
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ]);
    object([`<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`]);
  }

  const xrefOffset = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1))
    append(`${String(offset).padStart(10, "0")} 00000 n \n`);
  append(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );
  const pdf = new File(parts, "ket-qua-kham.pdf", { type: "application/pdf" });
  if (pdf.size > 10 * 1024 * 1024) {
    throw new Error("PDF vượt quá 10 MB. Hãy chọn ảnh nhỏ hơn rồi thử lại.");
  }
  return pdf;
}
