# DanioType v0.29 Compact

Run this research preview locally with Node.js 22 or newer. No npm installation or network connection is required. Unzip the full folder and open a terminal in the directory containing `daniotype.cjs`.

## Try the five artificial profiles

```sh
node daniotype.cjs --demo --csv demo.csv
```

Expect three specific labels (epidermal cell, muscle, pigment cell), an unresolved call and a low-quality cell. Two profiles have review flags. Use a fresh output filename each time. Demo results demonstrate software behavior only.

## Classify one library

Use a single untreated, unselected, wild-type whole zebrafish embryo 10x whole-cell RNA library at 24 hours post-fertilization. Keep reserved validation data separate. Other stages, dissected tissues, nuclei and perturbations are outside the intended scope.

```sh
node daniotype.cjs --whole-24h matrix.mtx.gz features.tsv.gz barcodes.tsv.gz --sample embryo1 --csv predictions.csv
```

- Give the paths in matrix, features, barcodes order. Plain or gzip-compressed files work. Acceptable sample IDs begin with a letter or digit and use at most 80 letters, digits, dots, underscores and hyphens.
- Use Matrix Market integer coordinates with genes in rows and cells in columns. Supply each unique zebrafish Ensembl gene ID in column one of the feature table. Optional columns give the symbol and `Gene Expression`. Use one unique cell barcode per line. Both tables must be headerless.
- Keep every measured RNA gene for normalization. Check coverage against `docs/downloads/genes-029.txt`. All 947 genes must be measured. Do not add rows for unmeasured genes. At least 300 detected genes are required per cell. The two legacy custom identifiers ENSGNP5 and ENSGNP33 do not contribute to totals.
- A run accepts at most 100,000 cells, 100,000 features and 20 million stored entries, subject to available memory. Use a separate output directory for private data. CSV files contain barcodes.

## Interpret the CSV

Read `compact_label`, `compact_family` and `compact_status` for the selected model. Only `assigned` gives a specific prediction. A family-only result retains the group. Other cells can remain unresolved when the two best groups are close, similarity is weak, the cell has low quality, or later checks withhold the prediction.

The model reports the v0.14 baseline and v0.24 Compact calls alongside v0.29 Compact. `changed_from_v024` marks any change in type, family or status. `action` describes the latest specialist checks. An unchanged final step can follow a change earlier in the pipeline. The individual skin, immune, ear, pigment, hatching and notochord flags describe the v0.24 stage. `review_needed` also flags later actions and any decision change. Blank flags indicate that a check could not run. None of these fields represents a calibrated probability.

The model assigned a familiar label or group to 11.19% of unfamiliar controls in retrospective testing. Check every result against the expression data. Independent validation is pending. See the [model card](MODEL.md) and [development benchmark](research/COMPACT.md).

## Verify the installation

```sh
node tests/test-compact.cjs
```

This runs synthetic regression tests without requiring biological samples. The classifier verifies both model files before inference.
