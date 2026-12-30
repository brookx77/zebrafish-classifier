'use strict';
if(!self.DanioTypeEngine) importScripts('engine.js','matrix.js','bundles.js');
const names=['matrix.mtx','features.tsv','barcodes.tsv'];
const fields=['matrix','features','barcodes'];
const prog=(text,p)=>postMessage({type:'progress',text,p});

async function resource(path){
  const res=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok) throw Error('Could not load a website resource. Refresh the page or try the offline download.');
  return res;
}
async function modelData(local,name){
  if(typeof DecompressionStream==='undefined') throw Error('Please use a current browser with gzip support, or use the Python download.');
  const bin=local ? Uint8Array.from(atob(local),c=>c.charCodeAt(0)):new Uint8Array(await (await resource('assets/'+name)).arrayBuffer());
  if(!crypto.subtle) throw Error('Open the secure HTTPS site or the offline HTML file to verify the model.');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bin)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==DanioHashes[name])throw Error('The model file failed its integrity check. Reload or download a fresh copy.');
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
onmessage=async({data})=>{
 try{
   prog('Verifying model',.02);
   let files=data.files;
   const newer = data.version==='029';
   if (!newer && data.version!=='024') throw Error('Choose a classifier version.');
   if(newer && !self.DanioCompact) importScripts('core.js','specialists.js','compact.js');
   const model=await modelData(data.model,'model.bin');
   if(data.example){
     if(!['starter','survey'].includes(data.example))throw Error('Unknown example.');
     const raw=data.fixture||await (await resource('examples/'+data.example+'.json')).json();
     files=Object.fromEntries(fields.map((k,i)=>[k,new File([raw[names[i]]],names[i])]));
   }
   DanioTypeEngine.checkSource(model,data.sample,Object.values(files).map(f=>f.name));
   const input=await DanioTypeMatrix.read(files,(text,p)=>prog(text,.08+.4*p));
   let clf;
   if(newer){
     prog('Checking 947 measured genes and loading specialist models',.48);
     const extra=await modelData(data.extra,'compact029.bin');
     clf=DanioCompact.create(model,extra,input.featureIds);
   }else clf=DanioTypeEngine.create(model,input.featureIds);
   const count=input.barcodes.length;
   const headers=clf.columns, rows=[];
   for(let i=0;i<count;i++){
     const {indices,values}=input.column(i);
     const out=clf.predict(indices,values);
     rows.push({sample_id:data.sample,barcode:input.barcodes[i],...out});
     if(i%128===0)prog('Classifying cell '+(i+1).toLocaleString()+' of '+count.toLocaleString(),.48+.5*(i+1)/count);
     if(rows.length===1000||i===count-1)postMessage({type:'rows',rows:rows.splice(0)});
   }
   postMessage({type:'done',headers,matches:clf.matches,hasMarkers:clf.hasMarkers,count});
 }catch(e){postMessage({type:'error',text:e.message||'Please check the three input files and try again.'})}
};
