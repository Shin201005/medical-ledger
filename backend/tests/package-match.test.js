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
