/* Run from the release root with Node >=20 and Python >=3.10.
 * No dependencies, patient data, real cell profiles or online services.
 */
"use strict";
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const {gzipSync, gunzipSync} = require("node:zlib");
const root = process.cwd();
const kit = path.join(root, "classifier");
const read = name => fs.readFileSync(path.join(kit,"example",name),"utf8");
const sample = { matrix:read("matrix.mtx"), features:read("features.tsv"), barcodes:read("barcodes.tsv") };
const expected = read("expected.csv").trimEnd().replaceAll("\r\n","\n");
const model = JSON.parse(gunzipSync(fs.readFileSync(path.join(kit,"portable024.json.gz"))));
const calls = [];
function deny() { calls.push("attempt"); throw Error("Network access forbidden in local inference"); }
const context = vm.createContext({
  TextDecoder, DecompressionStream, fetch:deny, XMLHttpRequest:deny, WebSocket:deny,
  importScripts:deny, navigator:{sendBeacon:deny}
});
for (const name of ["matrix.js","engine.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root,"docs",name),"utf8"),context,{filename:name});
}
const {DanioTypeMatrix, DanioTypeEngine} = context;

function asFile(name, contents) {
  const blob = new Blob([contents]);
  blob.name = name;
  return blob;
}
async function classify(edits={}, gzip=false) {
  const files = {};
  for (const [key, text] of Object.entries({...sample,...edits})) {
    const name = key + (key==="matrix" ? ".mtx" : ".tsv");
    files[key] = text instanceof Blob ? text :
      asFile(name + (gzip ? ".gz" : ""), gzip ? gzipSync(text) : text);
  }
  DanioTypeEngine.checkSource(model,"synthetic",Object.values(files).map(file=>file.name));
  const {featureIds,barcodes,column} = await DanioTypeMatrix.read(files);
  const engine = DanioTypeEngine.create(model,featureIds);
  return Array.from(barcodes,(barcode,i)=>{
    const {indices,values}=column(i);
    return {sample_id:"synthetic",barcode,...engine.predict(indices,values)};
  });
}
function csv(rows) {
  const keys=DanioTypeEngine.columns;
  return [keys.join(","),...rows.map(row=>keys.map(key=>row[key]).join(","))].join("\n");
}
async function test() {
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),"daniotype-check-"));
  try {
    const out=path.join(scratch,"demo.csv");
    execFileSync(process.env.PYTHON || (process.platform==="win32"?"python":"python3"),
      ["-I","-B","-S",path.join(kit,"daniotype.py"),"--demo","--csv",out],{cwd:scratch});
    assert.equal(fs.readFileSync(out,"utf8").trimEnd().replaceAll("\r\n","\n"),expected);
  } finally { fs.rmSync(scratch,{recursive:true,force:true}); }

  assert.equal(csv(await classify()),expected);
  assert.equal(csv(await classify({},true)),expected);
  const lines=sample.matrix.trimEnd().split(/\r?\n/);
  const start=lines.findIndex(line=>!line.startsWith("%"))+1;
  const head=lines.slice(0,start);
  const coords=lines.slice(start);
  const matrix=entries=>[...head,...entries].join("\r\n");
  assert.equal(csv(await classify({matrix:matrix(coords.slice().reverse())},true)),expected);
  const features=sample.features.trimEnd().split(/\r?\n/);
  const drop=n=>features.map((f,i)=>i<n?"ENSDARG99977"+String(i).padStart(6,"0"):f).join("\n");
  const partial=await classify({features:drop(44)});
  assert.equal(partial[0].matched_genes,837);
  assert.ok(partial.every(r=>r.review_needed==="" && r.compact_label===r.v014_label));
  const badCases=[
    [{features:drop(45)},/837/],
    [{features:sample.features+features[0].replace(".1\t",".2\t")+"\n"},/duplicate/i],
    [{barcodes:"X1\nX1\n"},/duplicate/i],
    [{barcodes:"X1\n"},/dimensions/i],
    [{features:sample.features.replace("Gene Expression","Antibody Capture")},/Gene Expression/i],
    [{matrix:asFile("matrix.mtx.gz",sample.matrix)},/gzip/i],
    [{matrix:asFile("matrix.mtx.gz",gzipSync(sample.matrix).subarray(0,-12))},/gzip/i],
    [{matrix:matrix([coords[0],...coords.slice(0,-1)])},/duplicate/i],
    [{matrix:matrix(coords.slice(0,-1))},/incomplete/i],
    [{matrix:matrix([...coords,"1 1 4"])},/extra/i],
    [{matrix:matrix(["1 1 0.5",...coords.slice(1)])},/integer/i],
    [{matrix:matrix(["1 1 16777217",...coords.slice(1)])},/range/i],
    [{matrix:asFile(model.blocked[0]+".mtx",sample.matrix)},/reserved/i]
  ];
  for (const [changes,pattern] of badCases) await assert.rejects(classify(changes),pattern);
  assert.equal(calls.length,0);
  console.log("PASS: Python demo, all 25 CSV fields, plain/gzip/shuffled 10x, partial panel, "+
    badCases.length+" negative cases, no network calls from parser or engine.");
}
test().catch(err=>{console.error(err); process.exitCode=1;});
