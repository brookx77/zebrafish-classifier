/* Local 10x RNA reader for the DanioType compact classifier. No uploads or dependencies. */
(() => {
  "use strict";

  const MAX_AXIS = 100_000;
  const MAX_ENTRIES = 20_000_000;
  const MAX_COUNT = 2 ** 24;
  const MAX_COMMENTS = 8 * 1024 * 1024;
  const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const custom = new Set(["ENSGNP5", "ENSGNP33"]);
  const invalidField = /[\p{C}\p{Zl}\p{Zp}\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/u;
  const whitespace = c => c === 32 || (c >= 9 && c <= 13);

  // Decode one bounded line at a time, even if a gzip block has no newlines.
  // Offsets exclude LF. The raw length includes LF to match the Python reader.
  async function lines(file, label, limit, maxBytes, visit) {
    if (!file || typeof file.stream !== "function" || typeof file.slice !== "function")
      throw new Error("Select the " + label + " file.");
    if (!file.size) throw new Error("The " + label + " file is empty.");
    const signature = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const gzip = signature[0] === 31 && signature[1] === 139;
    if (!gzip && /\.gz$/i.test(file.name || ""))
      throw new Error("Invalid gzip header in the " + label + " file. Choose a valid .gz or plain file.");
    let stream = file.stream();
    if (gzip) {
      if (typeof DecompressionStream !== "function")
        throw new Error("This browser cannot decompress gzip. Extract the files first.");
      stream = stream.pipeThrough(new DecompressionStream("gzip"));
    }
    const reader = stream.getReader();
    const carry = new Uint8Array(limit);
    let used = 0, size = 0, complete = false;
    try {
      for (;;) {
        let chunk;
        try { chunk = await reader.read(); }
        catch {
          throw new Error("Could not read the " + label + " file. " +
            (gzip ? "Check the gzip file for corruption or truncation." : "Check local file access."));
        }
        if (chunk.done) {
          complete = true;
          if (used) visit(carry, 0, used, used);
          return;
        }
        const data = chunk.value;
        size += data.length;
        if (size > maxBytes) throw new Error("The expanded " + label + " file exceeds the size limit.");
        let start = 0;
        while (start < data.length) {
          const nl = data.indexOf(10, start);
          const end = nl < 0 ? data.length : nl;
          const len = used + end - start + (nl < 0 ? 0 : 1);
          if (len > limit) throw new Error("A line in the " + label + " file exceeds the length limit.");
          if (used || nl < 0) {
            carry.set(data.subarray(start, end), used);
            used += end - start;
            if (nl < 0) break;
            visit(carry, 0, used, len);
            used = 0;
          } else visit(data, start, end, len);
          start = end + 1;
        }
      }
    } finally {
      if (!complete) {
        try { await reader.cancel(); } catch { /* Preserve the original error. */ }
      }
      reader.releaseLock();
    }
  }

  function decode(data, start, end, label) {
    try { return utf8.decode(data.subarray(start, end)); }
    catch { throw new Error("Invalid UTF-8 in " + label + ". Use a plain text or gzip file."); }
  }

  async function table(file, features) {
    const label = features ? "features" : "barcodes";
    const seen = new Set();
    const rows = [];
    await lines(file, label, 1024, MAX_AXIS * 1024, (data, start, end) => {
      const line = rows.length + 1;
      if (line > MAX_AXIS) throw new Error("At most 100,000 " + label + " are supported.");
      const fields = decode(data, start, end, label).replace(/\r+$/, "").split("\t");
      if (fields.some(s => s.trim() !== s || invalidField.test(s)))
        throw new Error("Invalid whitespace or text on " + label + " line " + line + ".");
      let key = fields[0];
      if (features) {
        if (fields.length > 3 || (fields.length === 3 && fields[2] !== "Gene Expression"))
          throw new Error("Expected RNA Gene Expression features only. Check features line " + line + ".");
        const match = /^(ENSDARG[0-9]+)(?:\.[0-9]+)?$/.exec(key);
        if (match) key = match[1];
        else if (!custom.has(key))
          throw new Error("Expected a zebrafish Ensembl ID in the first column of features line " + line + ".");
      } else if (fields.length !== 1 || !/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(key)) {
        throw new Error("Invalid barcode on line " + line + ". Use one barcode per line with no header.");
      }
      if (seen.has(key)) throw new Error("Duplicate ID on " + label + " line " + line + ".");
      seen.add(key);
      rows.push(key);
    });
    if (!rows.length) throw new Error("The " + label + " file has no rows.");
    return rows;
  }

  // Avoid per-entry string allocations when parsing millions of coordinates.
  function triple(bytes, i, end, out) {
    for (let k = 0; k < 3; k++) {
      while (i < end && whitespace(bytes[i])) i++;
      const first = i;
      let value = 0;
      while (i < end && bytes[i] >= 48 && bytes[i] <= 57) {
        value = value * 10 + (bytes[i++] - 48);
        if (value > MAX_ENTRIES) return false;
      }
      if (i === first) return false;
      out[k] = value;
    }
    while (i < end && whitespace(bytes[i])) i++;
    return i === end;
  }

  // In-place bucket partition for out-of-order input. Ordinary 10x column
  // order does not need the additional 4-byte cell index per nonzero entry.
  function group(genes, counts, cells, offsets) {
    const next = offsets.slice();
    for (let c = 0; c < offsets.length - 1; c++) {
      while (next[c] < offsets[c + 1]) {
        const i = next[c], dest = cells[i], j = next[dest]++;
        if (i === j) continue;
        let tmp = genes[i]; genes[i] = genes[j]; genes[j] = tmp;
        tmp = counts[i]; counts[i] = counts[j]; counts[j] = tmp;
        cells[i] = cells[j]; cells[j] = dest;
      }
    }
  }

  async function matrix(file, remap, columns, progress) {
    const rows = remap.length;
    const offsets = new Uint32Array(columns + 1);
    const fields = [0, 0, 0];
    let header = false, comments = 0, nnz = 0, seen = 0, tail = 0, prev = -1;
    let genes, counts, cells;
    await lines(file, "matrix", 4096, MAX_ENTRIES * 127 + MAX_COMMENTS + 16384, (data, start, end, len) => {
      if (!header) {
        const text = decode(data, start, end, "matrix header").toLowerCase()
          .replace(/[\x09-\x0d ]+/g, " ").replace(/^ | $/g, "");
        if (len >= 256 || text !== "%%matrixmarket matrix coordinate integer general")
          throw new Error("Expected a 10x Matrix Market integer count file with genes in rows and cells in columns.");
        header = true;
      } else if (!nnz) {
        if (len >= 4096) throw new Error("Matrix header line too long.");
        if (data[start] === 37) {
          comments += len;
          if (comments > MAX_COMMENTS) throw new Error("Matrix comments exceed 8 MiB.");
          return;
        }
        if (!triple(data, start, end, fields))
          throw new Error("Invalid matrix dimensions. Use three integers and at most 20 million entries.");
        if (fields[0] !== rows || fields[1] !== columns)
          throw new Error("Matrix dimensions do not match the tables. Expected " + rows + " feature rows and " + columns + " cell columns.");
        nnz = fields[2];
        if (!nnz || nnz > rows * columns)
          throw new Error("Invalid number of stored entries for these matrix dimensions.");
        genes = new Uint32Array(nnz);
        counts = new Uint32Array(nnz);
      } else if (seen < nnz) {
        if (len >= 128 || !triple(data, start, end, fields))
          throw new Error("Expected three nonnegative integers at matrix entry " + (seen + 1) + ".");
        const g = fields[0] - 1, c = fields[1] - 1;
        if (g < 0 || g >= rows || c < 0 || c >= columns || fields[2] > MAX_COUNT)
          throw new Error("Coordinate or count out of range at matrix entry " + (seen + 1) + ".");
        if (c < prev && !cells) {
          cells = new Uint32Array(nnz);
          for (let j = 0, k = 0; j <= prev; j++) {
            const next = k + offsets[j + 1];
            if (next > k) cells.fill(j, k, next);
            k = next;
          }
        }
        if (cells) cells[seen] = c;
        if (++offsets[c + 1] > rows) throw new Error("Duplicate gene and cell coordinate in the matrix.");
        prev = c;
        genes[seen] = g;
        counts[seen++] = fields[2];
        if ((seen & 65535) === 0) progress("Reading RNA counts", 0.10 + 0.70 * seen / nnz);
      } else {
        tail += len;
        if (tail > 4096) throw new Error("Extra data after the declared matrix entries.");
        for (let i = start; i < end; i++) if (!whitespace(data[i]))
          throw new Error("Extra data after the declared matrix entries.");
      }
    });
    if (!nnz || seen !== nnz) throw new Error("Incomplete matrix. Check dimensions and that all entries were saved.");
    progress("Grouping cells", 0.81);
    for (let c = 1; c <= columns; c++) offsets[c] += offsets[c - 1];
    if (cells) group(genes, counts, cells, offsets);
    cells = null;

    // Reuse one scratch vector, at most 100k entries. Integer packing is
    // exact in a JS Number since the largest possible value is below 2^42.
    const stride = 2 ** 25;
    let packed, write = 0;
    for (let c = 0; c < columns; c++) {
      const a = offsets[c], b = offsets[c + 1];
      offsets[c] = write;
      for (let i = a + 1; i < b; i++) {
        if (genes[i] >= genes[i - 1]) continue;
        if (!packed) packed = new Float64Array(rows);
        for (let j = a; j < b; j++) packed[j - a] = genes[j] * stride + counts[j];
        packed.subarray(0, b - a).sort();
        for (let j = a; j < b; j++) {
          genes[j] = Math.floor(packed[j - a] / stride);
          counts[j] = packed[j - a] % stride;
        }
        break;
      }
      let previous = -1;
      for (let i = a; i < b; i++) {
        const gene = genes[i];
        if (gene === previous) throw new Error("Duplicate gene and cell coordinate in column " + (c + 1) + ".");
        previous = gene;
        if (counts[i] && remap[gene] >= 0) {
          genes[write] = remap[gene];
          counts[write++] = counts[i];
        }
      }
      if ((c & 4095) === 0) progress("Checking cell columns", 0.86 + 0.13 * c / columns);
    }
    offsets[columns] = write;
    return i => {
      if (!Number.isInteger(i) || i < 0 || i >= columns) throw new RangeError("Invalid cell index.");
      const start = offsets[i], end = offsets[i + 1];
      return { indices: genes.subarray(start, end), values: counts.subarray(start, end) };
    };
  }

  async function read(files, onProgress = () => {}) {
    onProgress("Reading features", 0);
    const ids = await table(files.features, true);
    const featureIds = [], remap = new Int32Array(ids.length);
    for (let j = 0; j < ids.length; j++) {
      remap[j] = custom.has(ids[j]) ? -1 : featureIds.push(ids[j]) - 1;
    }
    if (!featureIds.length) throw new Error("The features file contains no zebrafish RNA genes.");
    onProgress("Reading barcodes", 0.05);
    const barcodes = await table(files.barcodes, false);
    onProgress("Reading RNA counts", 0.10);
    const column = await matrix(files.matrix, remap, barcodes.length, onProgress);
    onProgress("RNA counts ready", 1);
    return { featureIds, barcodes, column };
  }
  globalThis.DanioTypeMatrix = Object.freeze({ read });
})();
