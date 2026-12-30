#!/usr/bin/env node
/* Local DanioType v0.29 Compact CLI. No network calls, third-party packages or uploads. */
'use strict';
const {readFileSync,writeFileSync,openAsBlob}=require('node:fs');
const path=require('node:path');
const {gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const {parseArgs}=require('node:util');
const web=path.join(__dirname,'docs');
for(const moduleName of ['bundles','engine','matrix','core','specialists','compact'])
  require(path.join(web,moduleName+'.js'));

function bundle(name){
  const bytes=readFileSync(path.join(web,'assets',name));
  if(createHash('sha256').update(bytes).digest('hex')!==DanioHashes[name])
    throw Error('Model checksum failed. Extract a fresh DanioType package.');
  return JSON.parse(gunzipSync(bytes).toString('utf8'));
}
const usage = [
  'DanioType v0.29 Compact · Research preview for 24 hpf whole zebrafish embryos',
  'node daniotype.cjs --demo --csv demo.csv',
  'node daniotype.cjs --whole-24h matrix.mtx.gz features.tsv.gz barcodes.tsv.gz --sample embryo1 --csv results.csv',
  'Use all 947 measured genes and retain the full transcriptome. Exclude reserved evaluation samples.'
].join('\n');

async function run(){
  const {values:opts,positionals:paths}=parseArgs({allowPositionals:true,options:{
    'whole-24h':{type:'boolean'},demo:{type:'boolean'},sample:{type:'string'},csv:{type:'string'},help:{type:'boolean'}
  }});
  if(opts.help) return console.log(usage);
  const demo=Boolean(opts.demo);
  if(demo===Boolean(opts['whole-24h']) || !opts.csv || paths.length!==(demo?0:3)) throw Error(usage);
  const sample=opts.sample || (demo?'synthetic':'library');
  const parent=bundle('model.bin');
  DanioTypeEngine.checkSource(parent,sample,paths);
  const files={};
  const names=['matrix.mtx','features.tsv','barcodes.tsv'];
  const fixture=demo && JSON.parse(readFileSync(path.join(web,'examples','starter.json'),'utf8'));
  for (const [i,name] of names.entries()){
    const file=demo?new Blob([fixture[name]]):await openAsBlob(paths[i]);
    file.name=demo?name:path.basename(paths[i]);
    files[name.split('.')[0]]=file;
  }
  const input=await DanioTypeMatrix.read(files);
  const clf=DanioCompact.create(parent,bundle('compact029.bin'),input.featureIds);
  const csv=[clf.columns.join(',')];
  let assigned=0, review=0;
  for (let i=0;i<input.barcodes.length;i++){
    const {indices,values}=input.column(i);
    const row={sample_id:sample,barcode:input.barcodes[i],...clf.predict(indices,values)};
    if(row.compact_label) assigned++;
    if(row.review_needed===1) review++;
    csv.push(clf.columns.map(key=>{
      const value=String(row[key]??'');
      return /[",\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value;
    }).join(','));
  }
  writeFileSync(opts.csv,csv.join('\r\n')+'\r\n',{flag:'wx',mode:0o600});
  console.log(input.barcodes.length+' cells, '+assigned+' exact predictions, '+review+' review flag'+(review===1?'':'s')+'. See compact_label and compact_status.');
}
run().catch(e=>{console.error(e.code==='EEXIST'?'Choose a new CSV filename. Existing files are preserved.':e.message);process.exitCode=1;});
