// Search suggestions only; strength conflicts are never silently corrected.
export const normalize = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
const stop = new Set([
  "y",
  "te",
  "vo",
  "trung",
  "khong",
  "dung",
  "chi",
  "de",
  "thu",
  "nghiem",
  "du",
  "lieu",
  "gia",
  "nhan",
  "thuoc",
  "vat",
  "tu",
  "san",
  "pham",
  "ma",
  "ten",
  "ngay",
  "han",
  "luong",
  "so",
  "co",
  "lo",
  "hop",
  "vien",
  "goi",
  "chai",
  "ong",
  "bo",
  "cai",
  "cuon",
  "mg",
  "mcg",
  "ug",
  "g",
  "ml",
  "iu",
  "ui",
  "cm",
  "mm",
  "do",
  "demo",
]);
function words(text) {
  return (
    normalize(text)
      .replace(/(\d+(?:[.,]\d+)?)\s*(mcg|mg|ug|ml|iu|ui|g|%|do)\b/g, " $1 $2 ")
      .match(/[a-z0-9]+/g) || []
  );
}
export function strengths(text) {
  return [
    ...normalize(text).matchAll(
      /(\d+(?:[.,]\d+)?)\s*(mcg|mg|ug|ml|iu|ui|g|%|do)(?![a-z])/g,
    ),
  ].map((m) => ({
    number: String(Number(m[1].replace(",", "."))),
    unit: m[2] === "ug" ? "mcg" : m[2] === "ui" ? "iu" : m[2],
  }));
}
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = 0,
    edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (i < a.length || j < b.length ? 1 : 0) <= 1;
}
function compactCode(line) {
  return normalize(line)
    .replace(/^(?:ma(?: san pham)?|code|sku)\s*[:：]?\s*/, "")
    .replace(/[^a-z0-9]/g, "");
}
export function rankProducts(products, variants) {
  const matches = [];
  let conflictCount = 0;
  for (const product of products) {
    const terms = [
      ...new Set(
        words(product.name).filter(
          (t) => t.length >= 3 && !stop.has(t) && /[a-z]/.test(t),
        ),
      ),
    ];
    const dose = strengths(product.name);
    let best = null;
    for (const variant of variants) {
      const text = String(variant.text || "").slice(0, 10000);
      const query = [...new Set(words(text))].slice(0, 200);
      const set = new Set(query);
      const code = text
        .split(/\r?\n/)
        .some((line) => compactCode(line) === compactCode(product.code));
      const exact = terms.filter((t) => set.has(t));
      const fuzzy = terms.filter(
        (t) =>
          !set.has(t) &&
          /^[a-z]{5,}$/.test(t) &&
          query.some((q) => q.length >= 4 && near(t, q)),
      );
      if (!code && (!terms.length || (!exact.length && !fuzzy.length)))
        continue;
      const read = strengths(text);
      const conflict = dose.some((expected) => {
        const sameUnit = read.filter((r) => r.unit === expected.unit);
        return (
          sameUnit.length > 0 &&
          !sameUnit.some((r) => r.number === expected.number)
        );
      });
      if (conflict) {
        conflictCount++;
        continue;
      }
      const doseKnown =
        dose.length > 0 &&
        dose.every((d) =>
          read.some((r) => r.unit === d.unit && r.number === d.number),
        );
      const fraction = terms.length
        ? (exact.length + 0.72 * fuzzy.length) / terms.length
        : 0;
      if (!code && fraction < 0.45) continue;
      const score = Math.min(
        100,
        Math.round(
          code ? 98 : Math.min(0.9, fraction) * 85 + (doseKnown ? 18 : 0),
        ),
      );
      const reasons = [
        ...(code ? ["Trùng mã sản phẩm"] : []),
        ...(exact.length ? ["Tên có từ khớp"] : []),
        ...(fuzzy.length ? ["Tên gần khớp — cần kiểm tra OCR"] : []),
        ...(doseKnown
          ? ["Hàm lượng/dung tích đọc được khớp"]
          : dose.length
            ? ["Chưa đủ hàm lượng/dung tích để xác nhận"]
            : []),
      ];
      const candidate = {
        product,
        score,
        reasons,
        matchedVariant: variant.name,
        strengthChecked: doseKnown,
      };
      if (!best || candidate.score > best.score) best = candidate;
    }
    if (best) matches.push(best);
  }
  matches.sort(
    (a, b) =>
      b.score - a.score || a.product.name.localeCompare(b.product.name, "vi"),
  );
  return { matches: matches.slice(0, 10), conflictCount };
}
