/* Run node tests/test-compact.cjs from the repository root with Node 22+.
 * All inputs are synthetic and all inference runs in memory.
 */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { createHash } = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");

let attempts = 0;
function deny() {
  attempts++;
  throw Error("Unexpected network request");
}
const scope = vm.createContext({
  TextDecoder, DecompressionStream, fetch: deny, XMLHttpRequest: deny,
  WebSocket: deny, EventSource: deny, importScripts: deny, navigator: { sendBeacon: deny }
});
for (const script of ["matrix", "bundles", "engine", "core", "specialists", "compact"]) {
  const filename = "docs/" + script + ".js";
  vm.runInContext(fs.readFileSync(filename, "utf8"), scope, { filename });
}
function weights(name) {
  const bytes = fs.readFileSync("docs/assets/" + name);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), scope.DanioHashes[name]);
  return JSON.parse(gunzipSync(bytes));
}
const parent = weights("model.bin");
const model = weights("compact029.bin");
const { DanioTypeMatrix, DanioTypeEngine, DanioCompact } = scope;

async function parse(tag, shuffled = false) {
  const data = JSON.parse(fs.readFileSync("docs/examples/" + tag + ".json", "utf8"));
  if (shuffled) {
    const lines = data["matrix.mtx"].trimEnd().split(/\r?\n/);
    const start = lines.findIndex(line => !line.startsWith("%")) + 1;
    data["matrix.mtx"] = [...lines.slice(0, start), ...lines.slice(start).reverse()].join("\r\n");
  }
  const files = {};
  for (const [name, text] of Object.entries(data)) {
    files[name.split(".")[0]] = shuffled ?
      new File([gzipSync(text)], name + ".gz") : new File([text], name);
  }
  DanioTypeEngine.checkSource(parent, "synthetic", Object.values(files).map(f => f.name));
  return DanioTypeMatrix.read(files);
}

function evaluate(input) {
  const {featureIds, barcodes, column} = input;
  const compact = DanioCompact.create(parent, model, featureIds);
  const baseline = DanioTypeEngine.create(parent, featureIds);
  assert.equal(compact.matches, 947);
  return Array.from(barcodes, (barcode, i) => {
    const {indices, values} = column(i);
    const row = compact.predict(indices, values);
    const old = baseline.predict(indices, values);
    assert.equal(row.version, "0.29-compact");
    assert.equal(row.matched_genes, 947);
    for (const key of ["label", "status", "family"]) {
      assert.equal(row["v024_" + key], old["compact_" + key]);
    }
    return {barcode, ...row};
  });
}

async function test() {
  const starter = evaluate(await parse("starter"));
  const survey = await parse("survey");
  const panel = evaluate(survey);
  assert.deepEqual(evaluate(await parse("starter", true)), starter);
  assert.deepEqual(evaluate(await parse("survey", true)), panel);
  assert.deepEqual(starter.map(r => r.compact_label),
    ["epidermal_cell", "muscle", "pigment_cell", "", ""]);
  assert.deepEqual(starter.map(r => r.compact_status),
    ["assigned", "assigned", "assigned", "unresolved", "low_quality"]);
  assert.equal(starter[4].detected_genes, 25);
  assert.equal(starter[4].action, "low_quality");
  assert.deepEqual(panel.map(r => r.compact_label), [
    "epidermal_cell", "epidermal_ionocyte", "erythrocyte", "lens_cell", "muscle",
    "neural_crest", "neural_progenitor", "neuron", "neutrophil", "notochord",
    "periderm", "pharyngeal_endoderm", "pigment_cell", "retinal_pigment_epithelium"
  ]);
  assert.ok(panel.every(r => r.compact_status === "assigned" && r.changed_from_v024 === 0));

  const {featureIds, column} = survey;
  const absent = "ENSDARG00000068567";
  const partial = featureIds.filter(id => id !== absent);
  assert.equal(partial.length, featureIds.length - 1);
  assert.throws(() => DanioCompact.create(parent, model, partial), /947.*946/);
  const compact = DanioCompact.create(parent, model, featureIds);
  const first = column(0);
  const under = compact.predict(first.indices.slice(0, 299), first.values.slice(0, 299));
  assert.equal(under.compact_status, "low_quality");
  assert.equal(under.compact_label, "");

  // Exercise real v0.29 deferrals absent from the ordinary example calls.
  // Keep the measured panel intact and edit only the artificial counts.
  function changed(i, genes, amount, oldLabel, action) {
    const {indices, values} = column(i);
    const counts = new Map(Array.from(indices, (k, j) => [k, values[j]]));
    for (const id of genes) {
      const k = featureIds.indexOf(id);
      assert.ok(k >= 0);
      counts.set(k, amount);
    }
    const keys = [...counts.keys()].sort((a, b) => a - b);
    const row = compact.predict(keys, keys.map(k => counts.get(k)));
    assert.deepEqual([row.v024_family, row.v024_label, row.v024_status],
      ["neural", oldLabel, "assigned"]);
    assert.deepEqual([row.compact_family, row.compact_label, row.compact_status],
      ["", "", "unresolved"]);
    assert.equal(row.action, action);
    assert.equal(row.changed_from_v024, 1);
    assert.equal(row.review_needed, 1);
  }
  changed(6, [absent], 4, "neural_progenitor", "progenitor_deferral");
  changed(7, ["ENSDARG00000035694", "ENSDARG00000001721", "ENSDARG00000040306"],
    18, "neuron", "ear_deferral");
  assert.equal(attempts, 0);
  console.log("PASS: 19 synthetic calls, gzip and unordered coordinates, 946/947 refusal, " +
    "low depth, two changes from v0.24, no network requests.");
}
test().catch(error => { console.error(error); process.exitCode = 1; });
