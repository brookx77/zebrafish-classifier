/* DanioType v0.29 Compact. The v0.24 call supplies the pooled epidermal route.
 * All stages run on the same cell. No training examples or neighbors are loaded.
 */
(() => {
  "use strict";
  const version = '0.29-compact';
  const columns = Object.freeze([...DanioTypeEngine.columns, 'v024_family', 'v024_label',
    'v024_status','v024_review_needed','action','changed_from_v024']);
  function normalized(raw, index, total) {
    const z = new Float64Array(index.length);
    let squared = 0;
    const factor = 1e4 / Math.max(total,1);
    for (let k=0;k<index.length;k++) {
      const v = Math.log1p(raw[index[k]] * factor);
      z[k] = v;
      squared += v*v;
    }
    const norm = Math.sqrt(squared) || 1;
    for (let k=0;k<z.length;k++) z[k] = z[k]/norm*8;
    return z;
  }
  function create(parent, fit, featureIds) {
    const ids = fit.specialists.ids;
    const index = new Map(ids.map((id,j)=>[id,j]));
    const original = parent.hierarchy.ids;
    if (fit.version!==version || ids.length!==947 || index.size!==947 ||
        !original.every((id,j)=>id===ids[j]) || original.length!==881)
      throw Error('Unexpected v0.29 Compact model or gene order.');
    const features = new Set(featureIds);
    const matches = ids.filter(id=>features.has(id)).length;
    if (matches!==947) {
      throw Error('v0.29 Compact requires all 947 genes. This file includes '+matches+
        '. Check the Ensembl IDs or select v0.24 Compact for a smaller panel. Never add zeros for unmeasured genes.');
    }
    const initial = DanioTypeEngine.create(parent,featureIds);
    const positions = Int32Array.from(featureIds,id=>index.get(id)??-1);
    const full = original.map((_,i)=>i);
    const limited = full.filter(i=>original[i]!=='ENSDARG00000105154');
    if (limited.length!==880) throw Error('Unexpected normalization axis.');
    const update = DanioCore.create(fit.core);
    const refine = DanioSpecialists.create(fit.specialists);
    function predict(indices,values) {
      const row = initial.predict(indices,values);
      const {detected_genes:detected,total_counts:total} = row;
      const base = {family:row.compact_family,label:row.compact_label,status:row.compact_status};
      let final = {...base,action:'low_quality'};
      if (detected>=300) {
        const raw = new Float64Array(947);
        for (let i=0;i<indices.length;i++) {
          const j=positions[indices[i]];
          if(j>=0) raw[j]=values[i];
        }
        const current = update({...base}, normalized(raw,full,total), normalized(raw,limited,total), detected);
        final = refine(current,raw,total,detected);
        if (!final.action || !final.status || Boolean(final.label)!==(final.status==='assigned') ||
            (final.label && !parent.hierarchy.classes.includes(final.label))) {
          throw Error('Inconsistent compact decision. Please check the model package.');
        }
      }
      const changed = base.label!==final.label || base.family!==final.family || base.status!==final.status;
      const review = detected<300 ? '' : Number(Boolean(row.review_needed) || changed || final.action!=='unchanged');
      return {...row,version,matched_genes:matches,v024_family:base.family,v024_label:base.label,
        v024_status:base.status,v024_review_needed:row.review_needed,compact_family:final.family,
        compact_label:final.label,compact_status:final.status,review_needed:review,
        action:final.action,changed_from_v024:Number(changed)};
    }
    return Object.freeze({predict,matches,hasMarkers:true,columns,version});
  }
  globalThis.DanioCompact=Object.freeze({version,columns,create});
})();
