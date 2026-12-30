# DanioType 0.24 compact

Run the zebrafish cell classifier locally with Python 3.10 or newer. The ZIP includes the program, fitted weights, a synthetic 10x example and its expected output. It uses only the Python standard library and makes no network requests. No installation, account or reference cache is needed.

**Exploratory research only.** Use unreserved, untreated, whole-embryo zebrafish RNA at 24 hours post-fertilization. Keep independent validation cohorts separate. The model often gives an unsupported population a familiar name. Review the tissue, stage and supporting evidence before interpreting any call. No independent performance estimate is available.

## Try the five artificial profiles

Extract `DanioType-Python-024.zip`, open the extracted folder in a terminal and run

```sh
python3 -I -S daniotype.py --demo --csv demo.csv
```

On Windows, use `py -3` in place of `python3`. Choose a fresh output name each time. The first three experimental calls should be epidermal cell, muscle and pigment cell. The fourth profile tests a hatching-gland warning and deferral. The fifth tests low-quality handling. Compare the output with `example/expected.csv`. The example uses invented counts based on class averages and artificial background genes. It tests the software and provides no evidence of accuracy.

## Classify one RNA library

Run from the same folder. Replace the example paths with your own three files, in matrix, features and barcodes order.

```sh
python3 -I -S daniotype.py --whole-24h example/matrix.mtx example/features.tsv example/barcodes.tsv --sample trial1 --csv trial1.csv
```

- Supply raw, whole-transcriptome 10x Gene Expression counts, plain or gzipped. The Matrix Market file must contain integer coordinates with genes in rows and cells in columns. Retain all RNA genes for normalization and quality checks.
- Put a distinct zebrafish Ensembl gene ID in the first column of each feature row. Numeric version suffixes are stripped. Optional columns are the symbol and `Gene Expression`. Two historical custom features, `ENSGNP5` and `ENSGNP33`, are excluded from RNA totals. Use one unique barcode per line. Omit headers from both tables.
- Use at most 100,000 features, 100,000 cells and 20 million stored entries per library. Duplicate coordinates, negative or fractional counts and values above 16,777,216 are rejected. Count normalization, scaling and feature matching are automatic.
- Give each library a short sample ID beginning with a letter or digit. It may also contain periods, hyphens and underscores. Keep the CSV private when barcodes or sample IDs are sensitive. A local name check blocks some reserved sources and cannot establish provenance after renaming.

## Interpret the CSV

Each row preserves the source barcode. `v014_label` is the unchanged baseline decision. `compact_label` is the experimental decision. These fields share the same 14 broad identities. Muscle and pigment calls do not resolve head versus trunk muscle or melanoblast subtypes.

| Field | Interpretation |
| --- | --- |
| `v014_family`, `compact_family` | Broader assignment. A family can remain available when the exact label is blank. |
| `v014_status`, `compact_status` | `assigned` gives a specific label. `family_only` leaves the subtype unresolved. `insufficient_family_lead` and `weak_reference_match` indicate uncertain evidence. `unresolved` indicates a specialist deferral. `low_quality` means fewer than 300 detected genes. |
| `matched_genes`, `panel` | At least 837 of 881 fitted genes must be measured. With 837–880 matches the baseline is retained and specialists stay off. Low-quality cells also skip specialists. |
| `skin_recovered`, `pigment_recovered`, `immune_withheld`, `hatching_deferred` | Whether a specialist changed the baseline decision. |
| `hatching_panel`, `hatching_review` | An available check needs all three extra genes ENSDARG00000023656, ENSDARG00000019122 and ENSDARG00000039173. Missing features leave both hatching flags blank. |
| `review_needed` | At least one available review flag fired. A zero only covers the checks that ran. Blank flags mean unavailable. These flags are advisory and do not provide calibrated probabilities. |
| `ear_review`, `pigment_review`, `pigment_crest_review`, `notochord_review`, `additional_skin_review` | Inspect possible inner-ear confusion, pigment ambiguity, crest disagreement, notochord ambiguity or an additional epidermal candidate. |

The classifier transforms full-library counts to log counts per 10,000 and scales the 881-gene vector to length eight. Logistic models choose a family and then a cell type within it. Class averages and score margins allow abstention. Compact specialists can fill certain blank predictions or withhold a call. The ZIP contains fitted coefficients and group averages. Individual reference profiles stay outside the ZIP. Consequently, compact mode omits the full v0.23 nearest-neighbor skin recovery and nearest-neighbor floor-plate and inner-ear alerts. It retains a separate inner-ear regression alert.

## Development results and limitations

Each comparison used the same four previously studied panels and refit the model while excluding each target study. The shipped coefficients use the available development reference. The scores below evaluate the fitting procedure on those panels. Earlier results influenced method selection.

| Method | Correct among 12,010 supported cells | Accuracy | Macro F1 | Rare macro F1 | Unsupported calls among 2,860 controls |
| --- | ---: | ---: | ---: | ---: | ---: |
| v0.14 baseline | 10,325 | 85.97% | 0.7940 | 0.7134 | 725 |
| 0.24 compact | 10,419 | 86.75% | 0.8116 | 0.7361 | 629 |
| Full v0.23 | 10,473 | 87.20% | 0.8152 | 0.7361 | 629 |

The compact route lost 54 correct labels compared with the full reference. Accuracy counts abstentions as misses. F1 includes false positives on unsupported controls and averages the study-level scores equally. The rare set covers ionocytes, erythrocytes, lens cells, muscle, neutrophils, notochord, pigment cells and retinal pigment epithelium. The unsupported count includes 624 specific calls and five additional family-only calls for compact mode.

| Compact study | Supported accuracy | Macro F1 | Rare macro F1 | Unsupported calls |
| --- | ---: | ---: | ---: | ---: |
| Sur | 81.87% | 0.8620 | 0.9176 | 1 / 200 |
| Farnsworth | 89.37% | 0.9100 | 0.9138 | 379 / 910 |
| Kukreja 2024 | 85.32% | 0.8340 | 0.7992 | 27 / 707 |
| Lange 2023 | 85.16% | 0.6404 | 0.3137 | 222 / 1,043 |

Rare-cell performance varied considerably. In Farnsworth, 41.6% of controls received a family or exact call. These failure rates make automatic annotation of mixed or unfamiliar tissues risky.

## Integrity and reproducibility

The program verifies its weights before inference. The file `SHA256SUMS` lists hashes for the script, model, guide and example. When available, run `shasum -a 256 -c SHA256SUMS` or `sha256sum -c SHA256SUMS` inside the extracted folder to check for accidental changes.

In the original development checkout, maintainers with the verified public reference inputs can run `python3 -m scripts.package024_fit` to reproduce the four-study comparison and `python3 -m scripts.package024` to rebuild and test the archive. The latter compares output from an isolated Python process with the original implementation on a 3,600-cell Raj training library. This checks software compatibility only. Aggregate verification results are recorded in `reports/portable024.json` and `reports/portable024-scores.json` in the checkout.
