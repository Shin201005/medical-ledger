import { z } from "zod";
export const descriptorSchema = z
  .object({
    version: z.literal(1),
    histogram: z
      .array(z.number().min(0).max(1))
      .length(96)
      .refine((a) => Math.abs(a.reduce((x, y) => x + y, 0) - 1) < 0.01),
    dhash: z.string().regex(/^[01]{64}$/),
    orb: z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(100),
  })
  .strict();
const bits = Array.from(
  { length: 256 },
  (_, n) => n.toString(2).replace(/0/g, "").length,
);
function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < 32; i++) sum += bits[a[i] ^ b[i]];
  return sum;
}
export function rankPackages(query, rows) {
  const q = descriptorSchema.parse(query);
  const shortlist = rows
    .map((row) => {
      const d = descriptorSchema.parse(row.descriptor);
      const color = q.histogram.reduce(
        (sum, value, i) => sum + Math.sqrt(value * d.histogram[i]),
        0,
      );
      const layout =
        1 - [...q.dhash].filter((v, i) => v !== d.dhash[i]).length / 64;
      return { ...row, d, color, layout };
    })
    .sort(
      (a, b) =>
        b.color * 0.85 + b.layout * 0.15 - (a.color * 0.85 + a.layout * 0.15),
    )
    .slice(0, 30);
  const qa = q.orb.map((s) => Buffer.from(s, "hex"));
  return shortlist
    .map((row) => {
      const target = row.d.orb.map((s) => Buffer.from(s, "hex"));
      const used = new Set();
      let good = 0;
      if (target.length >= 2)
        for (const a of qa) {
          let first = 257,
            second = 257,
            index = -1;
          for (let i = 0; i < target.length; i++) {
            const v = distance(a, target[i]);
            if (v < first) {
              second = first;
              first = v;
              index = i;
            } else if (v < second) second = v;
          }
          if (first < 55 && first < second * 0.75 && !used.has(index)) {
            used.add(index);
            good++;
          }
        }
      const texture = Math.min(
        1,
        good / Math.max(10, Math.min(qa.length, target.length) * 0.3),
      );
      const score = Math.round(
        100 * (row.color * 0.5 + texture * 0.4 + row.layout * 0.1),
      );
      return {
        product: row.product,
        preview: row.preview,
        score,
        goodMatches: good,
        colorScore: Math.round(row.color * 100),
        reasons: [
          `Màu tương tự: ${Math.round(row.color * 100)}/100`,
          `Điểm họa tiết khớp: ${good}`,
          ...(good < 6
            ? ["Ít họa tiết khớp; có thể chỉ giống màu, cần kiểm tra kỹ."]
            : []),
        ],
      };
    })
    .filter((m) => m.score >= 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}
