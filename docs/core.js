/* DanioType Compact. Aggregate middle-stage decisions on length-eight log-CP10K
 * vectors. Full panel: 881 features. Limited panel: 880 features, renormalized.
 * No individual reference profiles, training or network access.
 */
(() => {
  "use strict";
  const ambiguous = "insufficient_family_lead";
  const assigned = (family, label) => ({ family, label, status: "assigned" });
  const defer = () => ({ family: "", label: "", status: "unresolved" });

  // Keep the dense axis for tree splits and a list of measured nonzero indices
  // for the much larger linear layers.
  function vector(x, length) {
    if (x.length !== length) throw Error("Incorrect DanioType panel width");
    const index = [];
    let square = 0;
    for (let i = 0; i < length; i++) {
      if (!x[i]) continue;
      index.push(i);
      square += x[i] * x[i];
    }
    return { x, index, norm: Math.sqrt(square) || 1 };
  }

  function dot(v, w) {
    const { x, index } = v;
    let s = 0;
    for (let j = 0; j < index.length; j++) {
      const i = index[j];
      s += x[i] * w[i];
    }
    return s;
  }

  function linear(v, w, b) {
    return w.map((row, i) => dot(v, row) + b[i]);
  }

  const score = (v, fit) => dot(v, fit.w[0]) + fit.b[0];
  const logits = (v, fit) => linear(v, fit.w, fit.b);
  const sigmoid = x => 1 / (1 + Math.exp(-x));

  function softmax(raw) {
    const max = Math.max(...raw);
    const exps = raw.map(x => Math.exp(x - max));
    const sum = exps.reduce((a, b) => a + b, 0);
    return exps.map(x => x / sum);
  }

  function winner(x) {
    let i = 0;
    for (let j = 1; j < x.length; j++) if (x[j] > x[i]) i = j;
    return i;
  }

  function second(x, top) {
    let other = 0;
    for (let j = 0; j < x.length; j++) if (j !== top && x[j] > other) other = x[j];
    return other;
  }

  function highRisk(v, fit) {
    const p = softmax(logits(v, fit));
    const known = p.slice(1).sort((a, b) => b - a);
    const entropy = p.reduce((s, x) => x > 0 ? s - x * Math.log(x) : s, 0);
    let pos = 0, neg = 0;
    for (let i = 0; i < fit.centers.length; i++) {
      const sim = dot(v, fit.centers[i]) / v.norm;
      if (fit.neg[i]) neg = Math.max(neg, sim);
      else pos = Math.max(pos, sim);
    }
    const features = [known[0], p[0], known[0] - known[1], entropy, pos, neg, pos - neg];
    let value = fit.meta_b[0];
    for (let i = 0; i < features.length; i++) {
      value += ((features[i] - fit.mean[i]) / fit.scale[i]) * fit.meta_w[0][i];
    }
    return sigmoid(value) > fit.limit;
  }

  function boosts(v, model) {
    const result = Float32Array.from(model.initial);
    for (let t = 0; t < model.forest.length; t++) {
      const nodes = model.forest[t];
      let offset = 0;
      while (nodes[offset + 2] !== -1) {
        // The fitted model uses CSR inputs. Zeros are absent and follow the
        // learned missing branch. Feature values and cuts are single precision.
        const value = Math.fround(v.x[nodes[offset]]);
        const branch = value === 0 ? 4 : value < Math.fround(nodes[offset + 1]) ? 2 : 3;
        offset = 5 * nodes[offset + branch];
      }
      result[t % result.length] += Math.fround(nodes[offset + 1]);
    }
    return result;
  }

  function vote(v, model) {
    if (model.forest) return winner(boosts(v, model));
    if (model.layers) {
      const [a, b, c] = model.layers;
      const relu = x => Math.max(x, 0);
      const first = logits(v, a).map(relu);
      const next = logits(vector(first, first.length), b).map(relu);
      const final = logits(vector(next, next.length), c);
      return winner(softmax(final).map(Math.fround));
    }
    return winner(softmax(logits(v, model)).map(Math.fround));
  }

  function confirm(v, h) {
    const p = softmax(linear(v, h.weight, h.intercept));
    const group = p.slice(0, h.families.length);
    const i = winner(group);
    const controls = p.slice(group.length).reduce((a, b) => a + b, 0);
    if (group[i] - Math.max(controls, second(group, i)) <= 0.15) return null;
    const family = h.families[i];
    const children = [];
    for (let j = 0; j < h.classes.length; j++) {
      if (h.member[j] === family) children.push(j);
    }
    const child = softmax(children.map(k => dot(v, h.child_weight[k]) + h.child_intercept[k]));
    const leaf = winner(child);
    if (child[leaf] - second(child, leaf) <= 0.15) return null;
    const label = h.classes[children[leaf]];
    // Only the selected leaf needs a matching prototype. The original
    // contrast floor is -1 and never excludes nonnegative cosine similarities.
    for (let j = 0; j < h.protos.length; j++) {
      if (h.labels[j] === label && dot(v, h.protos[j]) / v.norm >= 0.35)
        return assigned(family, label);
    }
    return null;
  }

  function revise(base, v, limited, m) {
    if (base.status === "assigned") {
      if (!highRisk(v, m.risk)) return base;
      let other = 0;
      for (let j = 0; j < m.voters.length; j++) {
        if (vote(v, m.voters[j]) === 0 && ++other >= 4) return defer();
        if (other + m.voters.length - j - 1 < 4) break;
      }
      return base;
    }
    // Rescue requires a weak family margin, low risk and an exact, separately
    // confirmed type. A disagreement between the two rescue paths blocks it.
    if (base.status !== ambiguous) return base;
    const candidate = confirm(limited, m.hierarchy);
    if (!candidate || highRisk(v, m.risk)) return base;
    const first = vote(v, m.voters[0]);
    const ensemble = first && m.voters.slice(1).every(model => vote(v, model) === first)
      ? m.names[first] : "";
    const name = m.names[vote(v, m.broad)];
    const rows = m.rare[name];
    let rare = "";
    if (rows) {
      let yes = 0;
      for (const row of rows) if (dot(v, row) + row[v.x.length] > 0) yes++;
      if (yes >= 2 && 2 * yes > rows.length) rare = name;
    }
    if (ensemble && rare && ensemble !== rare) return base;
    return (ensemble || rare) === candidate.label ? candidate : base;
  }

  function skinProposal(v, skin) {
    if (score(v, skin.pooled) <= 0 || score(v, skin.family) <= Math.log(9)) return false;
    const broad = logits(v, skin.broad);
    if (3 * broad.filter(x => x > 0).length < 2 * broad.length) return false;
    const ear = logits(v, skin.ear);
    return 2 * ear.filter(x => x > Math.log(9)).length > ear.length;
  }

  function pigmentProposal(v, m) {
    if (sigmoid(score(v, m.gate)) < 0.8) return null;
    const p = softmax(logits(v, m.triad));
    const i = winner(p);
    const label = m.triad.names[i];
    return label !== "neural_crest" && p[i] >= 0.8 ? assigned("pigment_related", label) : null;
  }

  function reject(result, limited, m) {
    if (!result.family || result.label === "pharyngeal_endoderm") return false;
    if (result.label === "neural_progenitor" &&
        score(limited, m.progenitor) >= m.progenitor.cut) return false;
    const d = m.detector;
    let known = -Infinity, control = -Infinity;
    for (let i = 0; i < d.w.length; i++) {
      const value = dot(limited, d.w[i]) + d.b[i];
      if (d.supported[i]) known = Math.max(known, value);
      else control = Math.max(control, value);
    }
    // Exact fixed critical margin for the one-percent conservative rank rule.
    return control - known > d.critical;
  }

  function create(fit) {
    if (fit.voters.length !== 6 || fit.names.length !== 15 ||
        fit.names[0] !== "__other__") throw Error("Unexpected aggregate model axes");
    return function predict(base, q, limited, detected) {
      if (detected < 300) return { family: "", label: "", status: "low_quality" };
      const v = vector(q, 881);
      const small = vector(limited, 880);
      const before = revise(base, v, small, fit);
      const weak = before.status === ambiguous;
      const skin = weak && skinProposal(v, fit.skin);
      const pigment = (weak || before.family === "pigment_related") && pigmentProposal(v, fit);
      let result = before;
      if (skin && !pigment) result = assigned("epidermal", "epidermal_cell");
      if (pigment && !skin) result = pigment;
      return reject(result, small, fit) ? defer() : result;
    };
  }
  globalThis.DanioCore = Object.freeze({ create });
})();
