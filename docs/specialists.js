/* DanioType Compact. Serialized, aggregate-only v0.28 and v0.29 specialist heads.
 * Each call receives native counts in fit.ids order and full-library RNA depth.
 */
(() => {
  "use strict";
  const SKIN = "epidermal_cell", ION = "epidermal_ionocyte", CREST = "neural_crest";
  const NP = "neural_progenitor", PE = "pharyngeal_endoderm";
  const early = "insufficient_family_lead", partial = "family_only";

  function largest(a) {
    let best = 0;
    for (let i = 1; i < a.length; i++) if (a[i] > a[best]) best = i;
    return best;
  }

  function probabilities(z) {
    const top = z[largest(z)];
    const vals = z.map(v => Math.exp(v - top));
    const den = vals.reduce((a, b) => a + b, 0);
    return vals.map(v => v / den);
  }

  // The 48 features common to the two panels contribute once to each panel.
  // Only the first 880 columns use fixed-length scaling.
  function vectors(fit, raw, total) {
    const values = new Float64Array(994), nonzero = [];
    const scale = 10000 / total;
    let length2 = 0;
    for (let j = 0; j < 994; j++) {
      const v = raw[j < 880 ? fit.core[j] : fit.markers[j - 880]];
      if (!v) continue;
      nonzero.push(j);
      values[j] = Math.log1p(v * scale);
      if (j < 880) length2 += values[j] * values[j];
    }
    const norm = Math.sqrt(length2) || 1;
    for (const j of nonzero) {
      if (j >= 880) break;
      values[j] = values[j] / norm * 8;
    }
    const present = 8 / (Math.sqrt(nonzero.length) || 1);
    function scores(head, detection = false) {
      const width = head.w[0].length;
      const offset = width === 114 ? 880 : 0;
      return head.w.map((weights, i) => {
        let sum = 0;
        for (const j of nonzero) {
          if (j < offset) continue;
          if (j >= offset + width) break;
          sum += weights[j - offset] * (detection ? present : values[j]);
        }
        return sum + head.b[i];
      });
    }
    function best(head) {
      const p = probabilities(scores(head)), j = largest(p);
      return {label:head.labels[j], confidence:p[j]};
    }
    return {scores, best};
  }

  function create(fit) {
    if (fit.ids.length !== 947 || new Set(fit.ids).size !== 947 ||
        fit.core.length !== 880 || fit.markers.length !== 114) {
      throw new Error("Incorrect specialist panel.");
    }
    const g = fit.groups, idx = fit.index;
    const pigmentLabels = fit.triplet.wide.labels;
    const skin = [SKIN, ION, "periderm"];
    const epithelial = [...skin, PE];
    function assign(label, action) {
      return {family:fit.families[label], label, status:"assigned", action};
    }
    function withhold(action) {
      return {family:"", label:"", status:"unresolved", action};
    }

    return function predict(base, raw, total, detected) {
      if (raw.length !== 947) throw new Error("Expected a 947-gene specialist vector.");
      if (detected < 300) return {family:"", label:"", status:"low_quality", action:"low_quality"};
      if (!(total > 0) || !Number.isFinite(total)) throw new Error("Invalid RNA total.");
      const count = key => raw[idx[key]];
      const sum = group => group.reduce((n, j) => n + raw[j], 0);
      const hits = group => group.reduce((n, j) => n + Number(raw[j] > 0), 0);
      const counts = (...names) => names.reduce((n, s) => n + count(s), 0);
      let {family, label, status} = base;
      let action = "unchanged";
      let x, wide, core;
      const ambiguous = status === early || status === partial;
      const ear = sum(g.ear), earHits = hits(g.ear);
      const floor = sum(g.floor), hatch = sum(g.hatch), hatchHits = hits(g.hatch);

      // v0.28 protects previous specific calls except for these progenitor checks.
      if (label === NP) {
        if (floor >= 4 && hits(g.floor) >= 2) return withhold("floor_review");
        if (hatch >= 4 && count("he1.1") && count("he1.2")) return withhold("hatching_review");
      }
      if (pigmentLabels.includes(label)) {
        x = vectors(fit, raw, total);
        const pigment = x.best(fit.parent.pigment);
        if (pigment.label !== label && pigment.confidence >= 0.8 &&
            pigment.label === x.best(fit.parent.wide).label) action = "pigment_review";
      } else if ([SKIN, "periderm", PE, "neuron"].includes(label) && earHits >= 2 && ear >= 4) {
        action = "otic_review";
      }
      const fox = counts("foxi3a", "foxi3b");
      if (ambiguous) {
        x = vectors(fit, raw, total);
        wide = x.best(fit.parent.wide);
        core = x.best(fit.parent.core);
        const expected = wide.label;
        const compatible = status === partial && family === fit.families[expected];
        if ((status === early || compatible) && expected === core.label &&
            !(hatchHits === 3 && hatch >= 9)) {
          const eligible =
            (expected === "neuron" && count("elavl3") >= 2 && (compatible || hits(g.neurons) > 0)) ||
            (expected === CREST && counts("foxd3", "crestin", "sox10") >= 4) ||
            (expected === ION && fox >= 1 && status !== partial) ||
            (["erythrocyte", "lens_cell"].includes(expected) && wide.confidence >= 0.5) ||
            (expected === SKIN && compatible && counts("tp63", "krt5") >= 2);
          if (eligible) {
            label = expected;
            family = fit.families[label];
            status = "assigned";
            action = "recovered";
          }
        }
      }

      // v0.29 tests each proposal against the same v0.28 call.
      if (label === "neuron" && earHits >= 3 && ear >= 50) return withhold("ear_deferral");
      if (label === NP && (floor >= 4 ||
          (hatchHits >= 2 && hatch >= 3 && (hatch >= 4 || hatch * 10000 >= 6 * total)))) {
        return withhold("progenitor_deferral");
      }
      if (status !== early && !(status === partial && family === "epidermal")) {
        return {family, label, status, action};
      }

      let pigment = "";
      if (status === early && hits(g.pigment) >= 2 && x.scores(fit.gate)[0] >= Math.log(4)) {
        const a = probabilities(x.scores(fit.triplet.wide));
        const b = probabilities(x.scores(fit.triplet.marker));
        const joint = a.map((v, i) => Math.min(v, b[i]));
        const j = largest(joint);
        if (joint[j] > 0.5 && pigmentLabels[j] !== CREST) pigment = pigmentLabels[j];
      }
      const proposals = [];
      const heart = hits(g.heart);
      const quiet = ear === 0 && counts("he1.1", "he1.2") === 0 && heart < 2 && count("elavl3") < 2;
      const epi = status === early && quiet && !fox && count("epcam") >= 2 &&
        count("krt4") > 0 && count("krt8") > 0 && counts("pax2a", "pax8", "eya1") < 4 &&
        counts("ctsl.1", "ctsba", "ctsbb") < 3 && counts("tp63", "foxi1", "grhl3") > 0;
      if (epi || fox) {
        const names = fit.recover.labels;
        const logits = x.scores(fit.recover, true);
        if (epi) {
          const sibling = names.filter(name => skin.includes(name));
          const top = sibling[largest(sibling.map(name => logits[names.indexOf(name)]))];
          const max = Math.max(...epithelial.map(name => logits[names.indexOf(name)]));
          if (top === SKIN && max > logits[names.indexOf("rest")]) proposals.push(SKIN);
        }
        if (fox) {
          const marker = x.best(fit.parent.markers).label;
          if ((marker === ION && core.label === "periderm") ||
              (marker !== ION && names[largest(logits)] === ION && hits(g.pumps) >= 3)) proposals.push(ION);
        }
      }
      if (status === early && wide.label === CREST && core.label === CREST && quiet && heart === 0 &&
          !counts("mitfa", "dct", "tyr", "pmela", "xdh") && hits(g.blood) < 2 &&
          (hits(g.crest) > 0 || counts("crestin", "foxd3") > 0 || wide.confidence >= 0.8)) {
        proposals.push(CREST);
      }
      const recovery = proposals.length === 1 ? proposals[0] : "";
      if (pigment && recovery && pigment !== recovery) {
        return {family, label, status, action:"conflicting_proposals"};
      }
      if (recovery) return assign(recovery, "recovery");
      if (pigment) return assign(pigment, "pigment_recovery");
      return {family, label, status, action};
    };
  }
  globalThis.DanioSpecialists = Object.freeze({create});
})();
