/* Offline inference for the DanioType 0.24 compact model. No network or storage.
 * Input gene IDs are version-stripped zebrafish Ensembl IDs. The full RNA
 * library, including genes outside the panel, determines depth and quality.
 */
(() => {
  "use strict";
  const VERSION = "0.24-compact";
  const LOG3 = Math.log(3), LOG9 = Math.log(9);
  const PIG = "pigment_cell", CREST = "neural_crest", RPE = "retinal_pigment_epithelium";
  const columns = Object.freeze([
    "sample_id", "barcode", "version", "detected_genes", "total_counts", "matched_genes",
    "panel", "hatching_panel", "v014_family", "v014_label", "v014_status",
    "compact_family", "compact_label", "compact_status", "skin_recovered",
    "pigment_recovered", "immune_withheld", "ear_review", "pigment_review",
    "pigment_crest_review", "notochord_review", "additional_skin_review", "review_needed",
    "hatching_review", "hatching_deferred"
  ]);

  function checkSource(model, sampleId, filenames = []) {
    if (typeof sampleId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(sampleId)) {
      throw Error("Use a sample ID of 1–80 letters, digits, dots, dashes or underscores, starting with a letter or digit.");
    }
    for (const name of [sampleId, ...filenames]) {
      let raw = String(name);
      try { raw = decodeURIComponent(raw); } catch { /* retain malformed percent sequences */ }
      const key = raw.normalize("NFKC").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
      if (model.blocked.some(token => key.includes(token))) {
        throw Error("Source reserved for validation or outside the supported workflow.");
      }
    }
    return true;
  }

  // A sparse signal stores the sorted panel positions and a dense lookup for each.
  function dot(w, x) {
    let sum = 0;
    const { subs, data } = x;
    for (let i = 0; i < subs.length; i++) {
      const j = subs[i];
      sum += w[j] * data[j];
    }
    return sum;
  }

  function logits(W, b, x) {
    return W.map((w, i) => dot(w, x) + b[i]);
  }

  function softmax(z) {
    const high = Math.max(...z);
    const exps = z.map(v => Math.exp(v - high));
    const total = exps.reduce((sum, n) => sum + n, 0);
    return exps.map(n => n / total);
  }

  function leader(scores) {
    let first = 0, second = -Infinity;
    for (let i = 1; i < scores.length; i++) {
      if (scores[i] > scores[first]) {
        second = scores[first];
        first = i;
      } else second = Math.max(second, scores[i]);
    }
    return [first, scores[first] - second];
  }

  function separation(scores, positive, mask) {
    let pos = -Infinity, neg = -Infinity;
    for (let i = 0; i < scores.length; i++) {
      if (mask && !mask[i]) continue;
      if (positive[i]) pos = Math.max(pos, scores[i]);
      else neg = Math.max(neg, scores[i]);
    }
    return pos - neg;
  }

  function makeBranches(h, geneSet, matches) {
    const measured = h.ids.map(id => geneSet.has(id));
    return h.families.map(family => {
      const leaves = [];
      h.classes.forEach((label, k) => {
        if (h.member[k] !== family) return;
        const centers = [];
        h.protos.forEach((row, i) => {
          if (h.proto_labels[i] !== label) return;
          if (matches === h.ids.length) centers.push(row);
          else {
            const norm = Math.sqrt(row.reduce((s, v, j) => measured[j] ? s + v*v : s, 0)) || 1;
            centers.push(row.map(v => v/norm));
          }
        });
        leaves.push({ label, centers, w: h.child_weight[k], b: h.child_intercept[k] });
      });
      return { family, leaves };
    });
  }

  function parent(h, branches, x, detected) {
    const probs = softmax(logits(h.weight, h.intercept, x));
    const nf = h.families.length;
    const [i, gap] = leader(probs.slice(0, nf));
    const margin = Math.min(gap, probs[i] - probs.slice(nf).reduce((s,n) => s+n, 0));
    const { family, leaves } = branches[i];
    const [j, child] = leaves.length === 1 ? [0, 1] :
      leader(softmax(leaves.map(l => dot(l.w, x) + l.b)));
    const leaf = leaves[j].label;
    const sims = leaves.map(({centers}) => Math.max(...centers.map(r => dot(r,x))) / 8);
    const similarity = sims[j];
    let status = "assigned";
    if (detected < 300) status = "low_quality";
    else if (margin <= .15) status = "insufficient_family_lead";
    else if (Math.max(...sims) < .35) status = "weak_reference_match";
    else if (child <= .15 || similarity < .35) status = "family_only";
    return {
      family: ["assigned", "family_only"].includes(status) ? family : "",
      label: status === "assigned" ? leaf : "", status, leaf, margin, child, similarity
    };
  }

  function skin(a, norms, x) {
    if (dot(a.w, x) + a.b[0] <= LOG9) return [false, false];
    const scores = a.centers.map(center => dot(center, x) / 8);
    const lead = separation(scores, a.positive);
    const votes = logits(a.weights, a.bias, x).filter((logit,j) =>
      logit > LOG3 && separation(scores, a.positive, a.local[j]) > 0).length;
    if (votes < 2 || lead <= 0) return [false, false];
    if (lead > .02) return [true, false];
    const weighted = { subs: x.subs, data: x.data.map((v, j) => v * Math.abs(a.w[j])) };
    const adjusted = a.centers.map((center,j) => dot(center, weighted) / norms[j]);
    return [false, separation(adjusted, a.positive) > 0];
  }

  function pigment(model, x, base) {
    const a = model.pigment;
    const { leaf, label, margin } = base;
    if (![PIG, CREST].includes(leaf) && ![PIG, CREST, RPE].includes(label)) return [false, false, false];
    const crest = logits(a.cw, a.cb, x);
    const retinal = logits(a.rw, a.rb, x);
    const minRetinal = Math.min(...retinal);
    const votes = crest.map((c,j) => c > LOG3 && dot(a.cp[j], x)/8 >= .35);
    const count = votes.filter(Boolean).length;
    const majority = count >= 2 && 2 * count > votes.length && minRetinal > 0;
    let rescue = false;
    if (!label && [PIG, CREST].includes(leaf) && majority && minRetinal > LOG3 && dot(a.sw,x)+a.sb[0] > LOG3) {
      let local = 0;
      votes.forEach((vote, j) => {
        if (!vote) return;
        const sims = a.prototypes.slice(a.offsets[j], a.offsets[j+1]).map(w => dot(w,x));
        if (sims[0] > Math.max(...sims.slice(1))) local++;
      });
      rescue = local >= 2;
    }
    const review = (label === CREST && majority && margin <= .30) || (rescue && leaf !== PIG)
      || (label === RPE && Math.max(...retinal) >= -LOG3) || (label === PIG && minRetinal <= LOG3);
    let alert = false;
    if (label === CREST && minRetinal > LOG3) {
      const p = model.panel;
      const reduced = { data:p.cols.map(j => x.data[j]), subs:[] };
      reduced.data.forEach((v,j) => { if (v > 0) reduced.subs.push(j); });
      const narrow = logits(p.weights, p.bias, reduced);
      alert = narrow[narrow.length-1] > LOG9 && 2 * votes.filter((v,j) => v && narrow[j] > LOG3).length > votes.length;
    }
    return [rescue, review, alert];
  }

  function create(model, featureIds) {
    if (typeof model === "string") model = JSON.parse(model);
    if (!model || model.version !== VERSION || model.hierarchy?.ids?.length !== 881) {
      throw Error("Expected DanioType 0.24 compact model.");
    }
    const h = model.hierarchy;
    const features = new Set(featureIds);
    if (features.size !== featureIds.length || features.size > 100000) {
      throw Error("Choose at most 100,000 unique RNA features.");
    }
    const lookup = new Map(h.ids.map((id,j) => [id,j]));
    const positions = Int32Array.from(featureIds, id => {
      if (id === "ENSGNP5" || id === "ENSGNP33") return -2;
      if (!/^ENSDARG[0-9]+$/.test(id)) throw Error("Expected version-stripped zebrafish Ensembl IDs.");
      return lookup.get(id) ?? -1;
    });
    const matches = h.ids.filter(id => features.has(id)).length;
    if (matches < 837) throw Error("Only " + matches + " of 881 genes matched. At least 837 are required.");
    const hasMarkers = model.markers.every(id => features.has(id));
    const markers = Int8Array.from(featureIds, id => model.markers.indexOf(id));
    const branches = makeBranches(h, features, matches);
    const skinNorms = model.skin.centers.map(c =>
      Math.sqrt(c.reduce((sum,v,j) => sum + v*v*Math.abs(model.skin.w[j]), 0)) || 1);
    const seen = new Uint32Array(positions.length);
    let run = 0;

    function predict(indices, values) {
      if (indices.length !== values.length || indices.length > positions.length) {
        throw Error("Unexpected number of entries in this cell.");
      }
      if (++run > 0xffffffff) { seen.fill(0); run = 1; }
      let detected = 0, total = 0, hit = 0, mass = 0;
      const x = { subs: [], data: new Float64Array(h.ids.length) };
      for (let k = 0; k < indices.length; k++) {
        const i = indices[k], value = values[k];
        if (!Number.isInteger(i) || i < 0 || i >= positions.length ||
            !Number.isInteger(value) || value < 0 || value > 16777216) throw Error("Invalid coordinate or count.");
        if (seen[i] === run) throw Error("Duplicate gene and cell coordinate.");
        seen[i] = run;
        const j = positions[i];
        if (!value || j === -2) continue;
        total += value;
        detected++;
        if (j >= 0) { x.subs.push(j); x.data[j] = value; }
        if (markers[i] >= 0) { hit++; mass += value; }
      }
      x.subs.sort((a,b) => a-b);
      const factor = 10000/Math.max(total,1);
      let squared = 0;
      for (const j of x.subs) {
        const z = Math.log1p(x.data[j]*factor);
        squared += z*z;
        x.data[j] = z;
      }
      const norm = Math.sqrt(squared) || 1;
      for (const j of x.subs) x.data[j] = 8*x.data[j]/norm;
      const base = parent(h, branches, x, detected);
      const active = matches === 881 && detected >= 300;
      const measured = active && hasMarkers;
      let { family, label, status } = base;
      let skinCall=false, propose=false, pigmentCall=false, review=false, crest=false;
      let immune=false, noto=false, ear=false, warning=false, defer=false;
      if (active) {
        if (status === "insufficient_family_lead" && base.leaf === "epidermal_cell" &&
          base.similarity >= .35 && base.child > .15) [skinCall, propose] = skin(model.skin, skinNorms, x);
        [pigmentCall, review, crest] = pigment(model, x, base);
        const im = model.immune, n = model.noto;
        if (label === "neutrophil") immune = Math.min(...logits(im.weights, im.bias, x)) > 0;
        if (label === "muscle") {
          noto = x.subs.filter(j => n.signature[j] > 0).length >= 3 && dot(n.signature, x) > n.threshold[0];
        } else if (label === "notochord") noto = dot(n.coef, x) + n.intercept[0] <= 0;
        if (measured) {
          warning = hit >= 2 && mass >= 4 && mass >= total*.0005;
          defer = label === "neural_progenitor" && hit === 3 && mass >= 9 && mass >= total*.002;
        }
        if (skinCall) [family,label,status] = ["epidermal","epidermal_cell","assigned"];
        else if (pigmentCall) [family,label,status] = ["pigment_related",PIG,"assigned"];
        else if (immune || defer) [family,label,status] = ["","","unresolved"];
        if (model.ear[label]) {
          const [w,b,t] = model.ear[label];
          ear = dot(w,x) + b > t;
        }
      }
      const bit = flag => active ? Number(flag) : "";
      return {
        version:VERSION, detected_genes:detected, total_counts:total, matched_genes:matches,
        panel:active ? "measured" : detected < 300 ? "low_quality" : "partial",
        hatching_panel:measured ? "measured" : "unavailable",
        v014_family:base.family, v014_label:base.label, v014_status:base.status,
        compact_family:family, compact_label:label, compact_status:status,
        skin_recovered:bit(skinCall), pigment_recovered:bit(pigmentCall), immune_withheld:bit(immune),
        ear_review:bit(ear), pigment_review:bit(review), pigment_crest_review:bit(crest),
        notochord_review:bit(noto), additional_skin_review:bit(propose),
        review_needed:bit(warning || review || crest || noto || ear || propose),
        hatching_review:measured ? Number(warning) : "", hatching_deferred:measured ? Number(defer) : ""
      };
    }
    return Object.freeze({ predict, columns, matches, hasMarkers, version:VERSION });
  }

  globalThis.DanioTypeEngine = Object.freeze({ create, checkSource, columns, version:VERSION });
})();
