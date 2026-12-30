'use strict';
if(!self.DanioTypeEngine) importScripts('engine.js','matrix.js');
const names=['matrix.mtx','features.tsv','barcodes.tsv'];
const fields=['matrix','features','barcodes'];
const prog=(text,p)=>postMessage({type:'progress',text,p});
const checksum='ecb9eb23bbcd14a3fabe7b6daaaa053ffd34bc9623221d1622daf5962049a095';
async function resource(path){
  const res=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok) throw Error('Could not load a website resource. Refresh the page or try the offline download.');
  return res;
}
async function modelData(local){
  if(typeof DecompressionStream==='undefined') throw Error('Please use a current browser with gzip support, or use the Python download.');
  const bin=local ? Uint8Array.from(atob(local),c=>c.charCodeAt(0)):new Uint8Array(await (await resource('assets/model.bin')).arrayBuffer());
  if(!crypto.subtle) throw Error('Open the secure HTTPS site or the offline HTML file to verify the model.');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bin)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==checksum)throw Error('The model file failed its integrity check. Reload or download a fresh copy.');
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
onmessage=async({data})=>{
 try{
   prog('Verifying model',.02);
   let files=data.files;
   const model=await modelData(data.model);
   if(data.example){
     if(!['starter','survey'].includes(data.example))throw Error('Unknown example.');
     const raw=data.fixture||await (await resource('examples/'+data.example+'.json')).json();
     files=Object.fromEntries(fields.map((k,i)=>[k,new File([raw[names[i]]],names[i])]));
   }
   DanioTypeEngine.checkSource(model,data.sample,Object.values(files).map(f=>f.name));
   const input=await DanioTypeMatrix.read(files,(text,p)=>prog(text,.08+.4*p));
   const clf=DanioTypeEngine.create(model,input.featureIds), count=input.barcodes.length;
   const headers=DanioTypeEngine.columns, rows=[];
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
