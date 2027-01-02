import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  descriptorSchema,
  rankPackages,
} from "../src/modules/products/package-match.js";
const fixture = JSON.parse(
  fs.readFileSync(
    new URL("../../tests/package-ui/fixtures/packages.json", import.meta.url),
  ),
);
const rows = ["blue", "red"].map((id) => ({
  product: { id, name: id },
  descriptor: fixture[id].descriptor,
}));
test("Same package ranks first after resizing and mild blur using actual OpenCV descriptors", () => {
  const hits = rankPackages(fixture.query.descriptor, rows);
  assert.equal(hits[0].product.id, "red");
  assert.ok(hits[0].goodMatches >= 6);
  assert.ok(
    !hits.find((h) => h.product.id === "blue") ||
      hits[0].score > hits.find((h) => h.product.id === "blue").score,
  );
});
test("Identical image ranks 100 and empty catalog returns no suggestions", () => {
  assert.equal(rankPackages(fixture.red.descriptor, [rows[1]])[0].score, 100);
  assert.deepEqual(rankPackages(fixture.red.descriptor, []), []);
});
test("Reject malformed feature payloads rather than accepting non-finite/unbounded arrays", () => {
  assert.equal(
    descriptorSchema.safeParse({ ...fixture.red.descriptor, histogram: [NaN] })
      .success,
    false,
  );
  assert.equal(
    descriptorSchema.safeParse({ ...fixture.red.descriptor, orb: ["bad"] })
      .success,
    false,
  );
});

test("Reject unrelated white-background packages below score threshold 50", () => {
  const queryHist = Array.from({ length: 96 }, (_, i) => (i === 0 ? 0.85 : i === 1 ? 0.15 : 0));
  const otherHist = Array.from({ length: 96 }, (_, i) => (i === 0 ? 0.85 : i === 2 ? 0.15 : 0));
  const queryDesc = {
    version: 1,
    histogram: queryHist,
    dhash: "10101010".repeat(8),
    orb: Array.from({ length: 40 }, () => "00".repeat(32)),
  };
  const unrelatedCard = {
    product: { id: "unrelated", name: "Ibuprofen 200 mg" },
    descriptor: {
      version: 1,
      histogram: otherHist,
      dhash: "11001100".repeat(8),
      orb: Array.from({ length: 40 }, () => "ff".repeat(32)),
    },
  };
  assert.deepEqual(rankPackages(queryDesc, [unrelatedCard]), []);
});
