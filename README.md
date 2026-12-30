# DanioType · Zebrafish cell classifier

**[Open the interactive classifier →](https://brookx77.github.io/zebrafish-classifier/)** &nbsp; · &nbsp; [Download the offline website](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-Offline-Web.zip) &nbsp; · &nbsp; [Download the v0.29 CLI](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-CLI-029.zip)

DanioType v0.29 Compact predicts 14 broad cell types from single-cell RNA counts. It is designed for untreated, wild-type, unsorted whole zebrafish embryos at **24 hours post-fertilization**. Each barcode gets a prediction or a reason the model withheld one, plus flags for review.

**Research preview.** Independent validation is pending. In retrospective testing, the model gave a type or family to 11.19% of cells outside its vocabulary. Review predictions before using them for biological analysis.

<a href="https://brookx77.github.io/zebrafish-classifier/"><img src="media/landing.png" width="49%" alt="Open the classifier to choose a 10x library or try a synthetic example"></a>
<a href="media/results.png"><img src="media/results.png" width="49%" alt="Expand a screenshot of per-cell predictions and review flags"></a>

## Choose a model

| Model | Where it runs | Required measurements |
|---|---|---|
| **v0.29 Compact** | Browser default, offline website and [Node.js CLI](CLI.md) | All [947 panel genes](docs/downloads/genes-029.txt) |
| v0.24 Compact | Browser option, offline website and [Python download](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-Python-024.zip) | At least 837 of 881 core genes. Partial panels use only the baseline. |

Use raw counts for **all measured genes**, including those outside the panel. The software checks gene coverage and never switches models automatically. Keep measured genes with zero counts. Do not invent zero rows for unmeasured genes.

## Try it without a dataset

1. Open the [classifier](https://brookx77.github.io/zebrafish-classifier/#analysis) and choose **Quick start**. The five artificial profiles include three specific calls, a hatching-gland deferral and a low-quality cell.
2. Select a barcode to compare v0.29 Compact with v0.24 and the earlier baseline. Filter by **Review flagged** to see which cells need closer inspection.
3. Choose **Export CSV** to save every row, including those hidden by filters. Use **New analysis** and choose **Cell type panel** to explore all 14 labels.

Both examples use synthetic counts to demonstrate the software. [Download the five-cell example](https://brookx77.github.io/zebrafish-classifier/downloads/starter-10x.zip) or the [14-cell panel](https://brookx77.github.io/zebrafish-classifier/downloads/survey-10x.zip) to inspect the file format.

## Classify your own library

Drop all three files from **one 10x whole-cell Gene Expression library** into the browser and select **Classify cells**. Plain text and gzip work. Use raw whole-transcriptome counts. Keep reserved validation samples separate.

| File | Required contents |
|---|---|
| `matrix.mtx` | Matrix Market integer coordinates with genes in rows and cells in columns. Keep every measured RNA feature for normalization. |
| `features.tsv` | One unique zebrafish Ensembl gene ID per row in the first column, in matrix order. Optional columns give the gene symbol and `Gene Expression`. Omit headers. |
| `barcodes.tsv` | One unique barcode per line in matrix column order, without a header. |

The limits per library are 100,000 cells, 100,000 features and 20 million stored entries. Browser memory may impose lower limits. Other developmental stages, sorted tissues, perturbed embryos and single nuclei are outside the intended scope.

**Privacy.** The browser loads the application and model from the host and processes your files on your device. Counts and barcodes stay local. The exported CSV contains your barcodes. For a network-free session, unzip the [offline website](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-Offline-Web.zip) and open `index.html`.

## How it works

```mermaid
flowchart LR
    A[Raw 10x counts] --> B[Check genes and depth]
    B --> C[Score 9 families]
    C --> D[Score cell types]
    D --> E[Combine model votes]
    E --> F[Specialist checks]
    F --> G[Calls and flags]
    B -->|Low quality| G
```

Cells with fewer than 300 detected genes receive a low-quality status. Otherwise, the procedure normalizes counts for each cell and uses class-balanced logistic regression to predict a family and then a broad type. Similarity to group averages and score margins help the model abstain. v0.29 Compact adds checks from logistic models, neural networks, boosted trees and specialists for ambiguous cases.

The full v0.29 research model uses individual reference profiles for two epidermal checks. Compact uses fitted votes and pooled averages. The public downloads omit individual training profiles. Both procedures produced identical final labels, families and statuses across 14,870 study-held-out development cells. They can disagree on new data.

**Reading the CSV.** Use `compact_label` and `compact_status` for the selected model. A blank exact label can still have a family prediction. For v0.29 Compact, compare `v024_label` with the new decision and inspect `changed_from_v024`. The review flags identify calls for further inspection. They do not give calibrated probabilities. See the [field guide](CLI.md#interpret-the-csv) and [model card](MODEL.md).

<details>
<summary>All 14 supported labels</summary>

Epidermal cell, periderm, epidermal ionocyte, erythrocyte, neutrophil, neural progenitor, neuron, neural crest, muscle, lens cell, notochord, pigment cell, retinal pigment epithelium and pharyngeal endoderm.

</details>

## Retrospective performance

Each study was excluded from the fit used to score it. All four studies informed development. The downloadable model was subsequently fitted using the available development references. **Independent accuracy remains unknown.**

| Procedure | Correct among 12,010 supported cells | Macro F1 | Rare-cell F1 | Unfamiliar cells assigned ↓ |
|---|---:|---:|---:|---:|
| v0.24 Compact | 10,419 (86.75%) | 0.8116 | 0.7361 | 629 / 2,860 (21.99%) |
| **v0.29 Compact** | **10,823 (90.12%)** | **0.8314** | **0.7477** | **320 / 2,860 (11.19%)** |

[![Accuracy and rare F1 increased in all four studies. Rare F1 was lowest in Zebrahub at 0.3139.](media/performance.svg)](research/COMPACT.md)

The largest improvement was epidermal F1, from 0.8072 to 0.9028. Pigment remained difficult with pooled F1 of 0.5714. Neither the 85 disputed pigment nor the 46 disputed notochord references in Zebrahub received a matching exact call. Only 12 types had positive examples on these panels. Recall for neural progenitors and pharyngeal endoderm remains unknown.

[Paired comparison and methods](research/COMPACT.md) · [Study scores](research/by-study.csv) · [Scores for every type](research/by-type.csv)

## Run v0.29 Compact locally

Download the [command-line package](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-CLI-029.zip). Extract the folder and use Node.js 22 or newer, with no extra dependencies. These commands also work from the repository root.

```sh
node daniotype.cjs --demo --csv demo.csv
node daniotype.cjs --whole-24h matrix.mtx.gz features.tsv.gz barcodes.tsv.gz --sample embryo1 --csv predictions.csv
```

The [CLI guide](CLI.md) describes file requirements, limits and review flags.

## Run v0.24 Compact with Python

Use Python 3.10 or newer. The classifier needs only the standard library. In this repository, open `classifier/`. For the [Python ZIP](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-Python-024.zip), extract it and open the folder containing `daniotype.py`.

```sh
python3 -I -S daniotype.py --demo --csv demo.csv
python3 -I -S daniotype.py --whole-24h matrix.mtx features.tsv barcodes.tsv --sample embryo1 --csv predictions.csv
```

Use a fresh output filename each time. On Windows, replace `python3` with `py -3`. The [Python guide](classifier/README.md) explains the CSV columns. Compare the demo with [the expected output](classifier/example/expected.csv).

### Verify the release

From the repository root use Node.js 22+ and Python 3.10+. Run `node tests/test-compact.cjs` to check v0.29 Compact, including deliberate changes in decision, missing features and low quality. Run `node tests/verify-kit.cjs` to compare Python and JavaScript v0.24 calls, gzip handling and malformed inputs. The [browser source](docs/) and [Python implementation](classifier/) are included for inspection.

Check the [SHA-256 sums for all seven downloads](docs/downloads/SHA256SUMS). Run `python3 tools/build-downloads.py` to rebuild the web, Node.js and Python packages and update the checksums.

## Results and research drafts

[![Explore v0.29 results by study and cell type](media/research.png)](https://brookx77.github.io/zebrafish-classifier/research.html)

- [Inspect excerpts from the original v0.29 research model](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-v0.29-Source.zip). This ZIP includes the top-level prediction module, selected source excerpts and synthetic format checks. It excludes the fitted resources and cannot run predictions.
- [The original v0.24 comparison](research/per-type.csv) lists the baseline and compact model counts, precision, recall and F1. Blank metrics are undefined. Pooled class scores combine counts across studies. The headline macro F1 instead averages study scores.
- The [manuscript draft](research/manuscript.pdf) and [research poster](research/poster.pdf) describe **v0.29**, a separate model that relies on individual reference profiles. This public release excludes those profiles. The [research notes](research/) explain which results apply to each version.

For feedback, please open an [issue](https://github.com/brookx77/zebrafish-classifier/issues) with a synthetic example. Keep private data, real barcodes and unpublished results out of public issues.
