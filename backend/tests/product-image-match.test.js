import test from "node:test";
import assert from "node:assert/strict";
import {
  rankProducts,
  strengths,
} from "../src/modules/products/image-match.js";
const products = [
  { id: "1", code: "TH001", name: "Paracetamol 500 mg" },
  { id: "2", code: "TH002", name: "Paracetamol 250 mg" },
  { id: "3", code: "VT003", name: "Băng gạc y tế" },
  { id: "4", code: "TH004", name: "Natri clorid 0,9%" },
];
const search = (text) =>
  rankProducts(products, [{ name: "Ảnh gốc", text }]).matches;
test("Find a slightly misread name, but exclude conflicting strength", () => {
  assert.deepEqual(
    search("PARACETAM0L 500mg").map((m) => m.product.id),
    ["1"],
  );
  assert.equal(search("PARACETAMOL 250 mg")[0].product.id, "2");
});
test("Accent folding and exact code line match", () => {
  assert.equal(search("BANG GAC Y TE")[0].product.id, "3");
  assert.equal(search("Ma: VT003")[0].product.id, "3");
  assert.equal(search("random unknown words").length, 0);
});
test("Never turn ranking into dosage confirmation when strength missing", () => {
  const hits = search("paracetamol");
  assert.equal(hits.length, 2);
  assert.ok(hits.every((m) => !m.strengthChecked));
  assert.equal(search("paracetamol 750mg").length, 0);
});
test("Decimal strengths and original OCR preserved across processed passes", () => {
  assert.deepEqual(strengths("0,9%"), [{ number: "0.9", unit: "%" }]);
  const hits = rankProducts(products, [
    { name: "Ảnh gốc", text: "PARACETAMOL 500mg" },
    { name: "Làm nét", text: "unreadable" },
  ]).matches;
  assert.equal(hits[0].product.id, "1");
  assert.equal(hits[0].matchedVariant, "Ảnh gốc");
});
