import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCsv,
  importRows,
  exportCsv,
} from "../src/modules/products/transfer.js";
import { productSchema } from "../src/modules/products/validation.js";
const org = "11111111-1111-4111-8111-111111111111";
test("CSV preserves Unicode, multiline, commas and escaped quotes", () => {
  const csv =
    'code,name,quantity,unit,price,description\r\nT01,"Gạc, y tế",2,Hộp,12.50,"Dòng 1\nDòng ""2"""\r\n';
  const [r] = importRows(Buffer.from(csv), "demo.csv");
  assert.equal(r.name, "Gạc, y tế");
  assert.equal(r.quantity, 2);
  assert.equal(r.description, 'Dòng 1\nDòng "2"');
  assert.equal(parseCsv('a,b\r\n"c,d",e').length, 2);
});
test("import rejects malformed quotes, empty quantities, privileged fields and excessive batches", () => {
  for (const text of [
    'code,name,quantity,unit,price,description\nX,"unclosed,1,H,1,x',
    'code,name,quantity,unit,price,description\nX,Name,1,H,1,"x"oops',
  ])
    assert.throws(() => importRows(Buffer.from(text), "x.csv"));
  assert.throws(() =>
    importRows(Buffer.from(JSON.stringify([{ id: org }])), "x.json"),
  );
  assert.throws(() =>
    importRows(Buffer.from(JSON.stringify(Array(101).fill({}))), "x.json"),
  );
  assert.throws(() =>
    productSchema.parse({
      organizationId: org,
      code: "X",
      name: "Test",
      quantity: "",
      unit: "Hộp",
      price: "1",
    }),
  );
});
test("validation rejects unsafe numbers and preserves exact decimal prices", () => {
  const p = {
    organizationId: org,
    code: "x01",
    name: "Test",
    quantity: 0,
    unit: "Viên",
    price: "9999999999999.99",
  };
  assert.equal(productSchema.parse(p).price, p.price);
  assert.equal(productSchema.parse(p).code, "X01");
  for (const value of [-1, 1.234, 1e15, "1e2", "NaN"])
    assert.throws(() => productSchema.parse({ ...p, price: value }));
  assert.throws(() => productSchema.parse({ ...p, quantity: 1.5 }));
});
test("CSV export neutralizes spreadsheet formula injection", () => {
  const csv = exportCsv([
    {
      organizationId: org,
      code: "T",
      name: '=HYPERLINK("x")',
      quantity: 1,
      unit: "Hộp",
      price: "1.20",
      description: "  @SUM(1)",
    },
  ]);
  const rows = parseCsv(csv);
  assert.ok(rows[1][2].startsWith("'="));
  assert.ok(rows[1][6].startsWith("'  @"));
});
