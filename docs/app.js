'use strict';
const $ = id => document.getElementById(id);
const offline = window.DANIOTYPE_OFFLINE;
const format = n => n.toLocaleString('en-US');
const item = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
};
function svg(name, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [attr,v] of Object.entries(attrs)) el.setAttribute(attr,v);
  return el;
}
function icon(id) {
  const el = svg('svg',{'aria-hidden':'true'});
  el.append(svg('use',{href:'#'+id}));
  return el;
}
for (const [cx,cy,r] of [[15,13,5],[27,10,3],[38,15,6],[8,25,3],[22,25,6],[34,28,4],[47,27,3],[14,38,6],[27,37,3],[40,40,6],[25,47,4]]) {
  $('dots').append(svg('circle',{cx,cy,r,fill:r===3?'#7979b2':'#cbcbf1',stroke:'#6f70aa'}));
}
function nav(open) {
  $('nav').classList.toggle('open',open);
  $('menutoggle').setAttribute('aria-expanded',String(open));
}
$('menutoggle').onclick = () => nav(!$('nav').classList.contains('open'));
$('nav').onclick = () => nav(false);
document.addEventListener('keydown', e => { if(e.key==='Escape') nav(false) });
document.querySelector('a[href="#inputs"]').onclick = () => { $('inputs').open=true };
if(location.hash==='#inputs') $('inputs').open=true;
$('download-open').onclick = () => { nav(false); $('downloads').showModal() };
document.querySelectorAll('[data-close]').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d=>d.onclick=e=>{
  const rect=d.getBoundingClientRect();
  if(e.target===d && (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom)) d.close();
});


// The selected version controls both examples, local files and the benchmark.
const selected = () => document.querySelector('input[name="model"]:checked').value;
const benchmark = {
  '029': [['90.12%', '0.8314', '0.7477', '11.19%'], '10,823', '320',
    ['86.35%', '0.8895', '0.9272', '1 / 200'], ['93.23%', '0.9327', '0.9232', '83 / 910'],
    ['88.91%', '0.8589', '0.8265', '23 / 707'], ['86.27%', '0.6443', '0.3139', '213 / 1,043']],
  '024': [['86.75%', '0.8116', '0.7361', '21.99%'], '10,419', '629',
    ['81.87%', '0.8620', '0.9176', '1 / 200'], ['89.37%', '0.9100', '0.9138', '379 / 910'],
    ['85.32%', '0.8340', '0.7992', '27 / 707'], ['85.16%', '0.6404', '0.3137', '222 / 1,043']]
};
function updateVersion() {
  const newer=selected()==='029';
  const [scores,correct,unfamiliar,...studies]=benchmark[selected()];
  $('requires').querySelector('span').textContent=newer?'Requires 947 measured genes':'Requires at least 837 of 881 core genes';
  $('gene-list').hidden=!newer;
  $('changed').hidden=!newer;
  $('bench-title').textContent='Four development studies · '+(newer?'v0.29':'v0.24')+' Compact';
  document.querySelectorAll('.numbers b').forEach((el,i)=>el.textContent=scores[i]);
  $('study-rows').replaceChildren(...['Sur','Farnsworth','Kukreja','Lange / Zebrahub'].map((name,i)=>{
    const tr=item('tr');
    for (const value of [name,...studies[i]]) tr.append(item('td',value));
    return tr;
  }));
  $('counts-note').textContent=correct+' of 12,010 supported labels matched. On 2,860 unfamiliar controls, '+unfamiliar+' received an exact type or group.';
  problem();
}
document.querySelectorAll('input[name="model"]').forEach(el=>el.onchange=updateVersion);
updateVersion();

let files={}, rows=[], headers=[], filtered=[], page=0, worker, workerUrl, sample, custom, exported;
const pageSize=10;
function problem(message='') {
  $('failure').textContent=message;
  $('failure').hidden=!message;
  if(message) $('failure').scrollIntoView({block:'nearest'});
}
function show(section) {
  for(const id of ['start','load','results']) $(id).hidden=id!==section;
  problem();
}
function listFiles() {
  const n=Object.keys(files).length;
  $('empty').hidden=!!n;
  $('chosen').hidden=!n;
  $('chosen').replaceChildren();
  $('run').hidden=n!==3;
  $('choose').hidden=n===3;
  $('choose').querySelector('span').textContent=n?'Add files':'Choose files';
  for(const key of ['matrix','features','barcodes']) {
    const f=files[key];
    if(!f) continue;
    const li=item('li'), btn=item('button',undefined,'icon-btn');
    btn.append(icon('close'));
    btn.setAttribute('aria-label','Remove '+f.name);
    btn.onclick=()=>{delete files[key]; listFiles(); problem(); $('choose').focus()};
    li.append(icon('check'),item('span',f.name),item('small',f.size>1048576?(f.size/1048576).toFixed(1)+' MB':Math.ceil(f.size/1024)+' KB'),btn);
    $('chosen').append(li);
  }
}
function receive(list) {
  if(!list.length) return;
  const next={};
  for (const file of list) {
    const match=file.name.match(/(?:^|[_.-])(matrix\.mtx|features\.tsv|barcodes\.tsv)(?:\.gz)?$/i);
    if(!match) return problem('Select matrix.mtx, features.tsv and barcodes.tsv, optionally gzipped. Unzip any .zip archive first.');
    const key=match[1].toLowerCase().split('.')[0];
    if(next[key]) return problem('Found two '+match[1]+' files. Select one library at a time.');
    if(!file.size) return problem(file.name+' is empty.');
    next[key]=file;
  }
  if(Object.keys(next).length!==3 && Object.keys(next).some(k=>files[k])) return problem('Remove the existing file before replacing it, or select all three files together.');
  files={...files,...next};
  listFiles();
  problem();
  if(Object.keys(files).length===3) $('run').focus();
}
$('choose').onclick=()=>$('upload-input').click();
$('upload-input').onchange=e=>{receive(e.target.files);e.target.value=''};
for(const event of ['dragover','drop']) window.addEventListener(event, e=>e.preventDefault());
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
$('drop').ondragleave=e=>{if(!$('drop').contains(e.relatedTarget)) $('drop').classList.remove('over')};
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');receive(e.dataTransfer.files)};

function stop() {
  if(worker) worker.terminate();
  if(workerUrl) URL.revokeObjectURL(workerUrl);
  worker=workerUrl=null;
}
function back() {
  stop(); rows=[]; filtered=[]; headers=[];
  $('records').replaceChildren();
  $('cell-info').replaceChildren();
  $('cell-title').textContent='Cell details';
  $('source-name').textContent=$('search').value=$('category').value='';
  show('start');
}
function fail(message) {back(); problem(message)}
function run(example) {
  if(worker) return;
  custom=!example;
  exported=false;
  sample=example==='starter'?'synthetic':example==='survey'?'survey':'library';
  const prefix=custom && files.matrix.name.replace(/(?:[_.-])?matrix\.mtx(?:\.gz)?$/i,'');
  if(prefix && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(prefix)) sample=prefix;
  show('load');
  $('load-label').textContent='Starting classifier…';
  document.querySelector('progress').value=0;
  $('cancel').focus({preventScroll:true});
  try {
    if(offline) workerUrl=URL.createObjectURL(new Blob([offline.worker],{type:'text/javascript'}));
    worker=new Worker(workerUrl||'worker.js');
    worker.onerror=()=>fail('Unable to start the classifier. Use a current browser, the offline website or the Python download.');
    worker.onmessage=({data})=>{
      if(data.type==='progress') {
        $('load-label').textContent=data.text;
        document.querySelector('progress').value=data.p;
      } else if(data.type==='rows') rows.push(...data.rows);
      else if(data.type==='error') fail(data.text);
      else if(data.type==='done') {
        stop();
        if(!data.count||rows.length!==data.count) return fail('No complete results received. Please check the input and run again.');
        headers=data.headers;
        summary(data,example);
      }
    };
    worker.postMessage({sample,example,version:selected(),extra:selected()==='029'?offline?.extra:undefined,files:custom?files:{},model:offline?.model,fixture:offline?.fixtures[example]});
  } catch { fail('Unable to run the browser worker. Try the Python download or a different browser.') }
}
$('run').onclick=()=>run(null);
document.querySelectorAll('.sample').forEach(btn=>btn.onclick=()=>run(btn.dataset.example));
$('cancel').onclick=()=>{back();($('run').hidden?$('choose'):$('run')).focus()};
$('reset').onclick=()=>{
  if(custom&&!exported&&!confirm('Clear predictions and selected files? Export the CSV first to keep your results.')) return;
  back(); files={}; listFiles(); $('choose').focus({preventScroll:true}); $('analysis').scrollIntoView();
};

const human = str => str ? str.replaceAll('_',' ').replace(/^./,s=>s.toUpperCase()) : '—';
const call = row => row.compact_label ? human(row.compact_label) : row.compact_family ? human(row.compact_family)+' (group)' : row.compact_status==='low_quality'?'Low quality':'Unresolved';
const flag = row => Number(row.review_needed)===1;
function summary({matches,hasMarkers},example) {
  $('source-name').textContent=custom?'Your data · '+sample:'Synthetic example · '+(example==='starter'?'Quick start':'Cell type panel');
  const newer=rows[0].version==='0.29-compact';
  $('source-name').textContent+=' · '+(newer?'v0.29':'v0.24')+' Compact';
  const assigned=rows.filter(r=>r.compact_label).length;
  const low=rows.filter(r=>r.compact_status==='low_quality').length;
  const checks=rows.filter(r=>r.review_needed!=='').length;
  const stats=[[format(rows.length),'Cells analyzed'],[format(assigned),'Specific predictions'],[checks?format(rows.filter(flag).length):'—','Review flags'],[matches+(newer?' / 947':' / 881'),'Panel genes matched']];
  $('stats').replaceChildren(...stats.map(([value,label])=>{
    const box=item('div'); box.append(item('b',value),item('span',label)); return box;
  }));
  const spectrum=document.querySelector('.spectrum');
  spectrum.replaceChildren(...[assigned,rows.length-assigned-low,low].map(n=>{
    const bar=item('span'); bar.style.flex=n+' 0 0';bar.hidden=!n;return bar;
  }));
  $('legend').replaceChildren(...[[assigned,'Specific'],[rows.length-assigned-low,'No specific type'],[low,'Low quality']].map(([n,label])=>item('span',format(n)+' '+label.toLowerCase())));
  $('warning').textContent=matches<881?'Partial gene panel. Results use the baseline alone. Specialist checks are unavailable.':!hasMarkers?'Hatching-gland checks are unavailable because some marker genes are missing.':'';
  $('search').value=$('category').value='';
  show('results'); filter();
  $('rtitle').focus({preventScroll:true}); $('analysis').scrollIntoView();
}
function filter() {
  const query=$('search').value.toLowerCase().trim().replaceAll('_',' ');
  const category=$('category').value;
  filtered=rows.filter(r=>{
    if(category==='changed'?!r.changed_from_v024:category==='flag'?!flag(r):category==='other'?!!r.compact_label:category&&r.compact_status!==category) return false;
    return !query || r.barcode.toLowerCase().includes($('search').value.toLowerCase().trim()) || call(r).toLowerCase().includes(query);
  });
  page=0; render();
}
$('category').onchange=$('search').oninput=filter;
$('prev').onclick=()=>{page--;render()};
$('next').onclick=()=>{page++;render()};
function render() {
  const from=page*pageSize,to=Math.min(filtered.length,from+pageSize);
  const table=$('records');
  table.replaceChildren();
  for(const row of filtered.slice(from,to)) {
    const tr=item('tr'), id=item('td'), btn=item('button',row.barcode,'rowopen'), badge=item('td'), arrow=item('td');
    id.append(btn);
    const skip=row.review_needed==='';
    badge.append(item('span',skip?'N/A':flag(row)?'Flagged':'No flag','badge'+(skip?' skipcheck':flag(row)?' alert':'')));
    arrow.append(icon('right'));
    tr.append(id,item('td',call(row)),item('td',format(row.detected_genes)),badge,arrow);
    tr.onclick=()=>details(row);table.append(tr);
  }
  if(!filtered.length) {
    const tr=item('tr',undefined,'empty'),td=item('td','No matching cells. Try another filter or search.');
    td.colSpan=5;tr.append(td);table.append(tr);
  }
  $('range').textContent=filtered.length?format(from+1)+'–'+format(to)+' of '+format(filtered.length)+' cells':'0 cells';
  $('prev').disabled=!page;
  $('next').disabled=to>=filtered.length;
}
function details(r) {
  $('cell-title').textContent=r.barcode;
  const dl=item('dl');
  const info=$('cell-info');
  info.replaceChildren(dl);
  for(const [term,value] of [['Prediction',call(r)],['Group',human(r.compact_family)],['Decision',human(r.compact_status)],...('v024_status' in r ? [['v0.24 Compact',human(r.v024_label||r.v024_family||r.v024_status)],['Last specialist step',human(r.action)]] : []),['Baseline (v0.14)',human(r.v014_label||r.v014_family||r.v014_status)],['Detected genes',format(r.detected_genes)],['Total counts',format(r.total_counts)],['Specialist panel',human(r.panel)],['Hatching-gland panel',human(r.hatching_panel)]]) {
    const div=item('div'); div.append(item('dt',term),item('dd',value)); dl.append(div);
  }
  const flags={skin_recovered:'Epidermal specialist supplied a prediction.',pigment_recovered:'Pigment specialist supplied a prediction.',immune_withheld:'Immune specialist withheld a neutrophil call.',ear_review:'Check for possible inner-ear identity.',pigment_review:'Check pigment identity.',pigment_crest_review:'Compare pigment and neural crest evidence.',notochord_review:'Compare notochord and muscle evidence.',additional_skin_review:'Check for epidermal identity.',hatching_review:'Inspect hatching-gland markers.',hatching_deferred:'Hatching-gland evidence caused a neural progenitor call to be withheld.'};
  const notes=Object.entries(flags).filter(([k])=>Number(r[k])===1);
  if(r.changed_from_v024) info.append(item('p','The prediction, group or decision status changed from v0.24 Compact. Review the expression data.'));
  if(notes.length) {
    if(r.action) info.append(item('p','Earlier checks from the v0.24 stage'));
    const list=item('ul');
    for(const [,note] of notes) list.append(item('li',note));
    info.append(list);
  }
  info.append(item('p',r.panel==='low_quality'?'Fewer than 300 genes were detected. No identity was assigned.':r.panel==='partial'?'Partial panel. Only the baseline could be evaluated.':'Check the expression data before interpreting a prediction. Unfamiliar cells can receive a familiar label even without a review flag.'));
  $('cell').showModal();$('cell').scrollTop=0;
}
$('export').onclick=()=>{
  const escape=v=>/[",\r\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v??'');
  const chunks=[headers.join(',')+'\r\n'];
  for(const row of rows) chunks.push(headers.map(k=>escape(row[k])).join(',')+'\r\n');
  const link=item('a');
  link.href=URL.createObjectURL(new Blob(chunks,{type:'text/csv;charset=utf-8'}));
  link.download='DanioType-'+rows[0].version+'-'+sample+'-predictions.csv';
  document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  exported=true;
};
