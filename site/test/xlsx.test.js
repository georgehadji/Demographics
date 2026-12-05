import assert from "node:assert/strict";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import { xlsx } from "../src/xlsx.js";

/** The entries of a zip written by src/xlsx.js: {name: text}, read from the central directory. */
function entries(buf) {
  const out = {};
  const end = buf.length - 22;
  assert.equal(buf.readUInt32LE(end), 0x06054b50);
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    const [packed, name, , offset] = [buf.readUInt32LE(at + 20), buf.readUInt16LE(at + 28), 0, buf.readUInt32LE(at + 42)];
    const file = buf.toString("utf8", at + 46, at + 46 + name);
    const start = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
    out[file] = inflateRawSync(buf.subarray(start, start + packed)).toString("utf8");
    at += 46 + name;
  }
  return out;
}

test("an Excel file is a zip of the workbook parts, the CSV as its one sheet", () => {
  const parts = entries(xlsx('metric,period,value,note\nfertility,1961,2.5,"a & b"\ncode,007,,x\n', "Δεδομένα"));
  assert.deepEqual(Object.keys(parts), ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/worksheets/sheet1.xml"]);
  assert.match(parts["xl/workbook.xml"], /<sheet name="Δεδομένα" sheetId="1" r:id="rId1"\/>/);
  const sheet = parts["xl/worksheets/sheet1.xml"];
  // the header is text; a plain number is a number; a code with a leading zero, an empty cell and a & stay as they are
  assert.match(sheet, /<c r="A1" t="inlineStr"><is><t>metric<\/t><\/is><\/c>/);
  assert.match(sheet, /<c r="B2"><v>1961<\/v><\/c><c r="C2"><v>2\.5<\/v><\/c>/);
  assert.match(sheet, /<c r="D2" t="inlineStr"><is><t>a &#38; b<\/t><\/is><\/c>/);
  assert.match(sheet, /<c r="B3" t="inlineStr"><is><t>007<\/t><\/is><\/c><c r="D3"/);
  assert.doesNotMatch(sheet, /r="C3"/);
});
