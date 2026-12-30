# DanioType · Zebrafish cell classifier

**[Open the interactive classifier →](https://brookx77.github.io/zebrafish-classifier/)** &nbsp; · &nbsp; [Download the offline website](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-Offline-Web.zip) &nbsp; · &nbsp; [Download the Python classifier](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-Python-024.zip)

DanioType v0.24 compact predicts 14 broad cell types from single-cell RNA counts. It is designed for untreated, wild-type, unsorted whole zebrafish embryos at **24 hours post-fertilization**. Each barcode gets a prediction or a reason the model withheld one, plus flags for review.

**Research preview.** Independent validation is pending. In retrospective testing, the model gave a type or family to 21.99% of cells outside its vocabulary. Review predictions before using them for biological analysis.

<a href="https://brookx77.github.io/zebrafish-classifier/"><img src="media/landing.png" width="49%" alt="Open the classifier to choose a 10x library or try a synthetic example"></a>
<a href="media/results.png"><img src="media/results.png" width="49%" alt="Expand a screenshot of per-cell predictions and review flags"></a>

## Which version am I using?

| Version | Access | Supported accuracy | Macro F1 | Rare-cell F1 | Unfamiliar cells assigned |
|---|---|---:|---:|---:|---:|
| v0.24 Compact | [Run in your browser](https://brookx77.github.io/zebrafish-classifier/) or offline | 86.75% | 0.8116 | 0.7361 | 21.99% |
| v0.29 research | [Explore recorded results](https://brookx77.github.io/zebrafish-classifier/research.html) | 90.12% | 0.8314 | 0.7477 | 11.19% |

Both rows summarize the same four development studies. v0.29 compares some inputs with individual reference profiles. We keep those profiles out of the public release. **All live predictions and both classifier downloads use v0.24 Compact.**

## Try it without a dataset

1. Open the [classifier](https://brookx77.github.io/zebrafish-classifier/#analysis) and choose **Quick start**. The five artificial profiles include three specific calls, a hatching-gland deferral and a low-quality cell.
2. Select a barcode to compare the baseline and compact decisions. Filter by **Review flagged** to see which cells need closer inspection.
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
    D --> E[Specialist checks]
    E --> F[CSV with calls and flags]
    B -->|Low quality| F
```

The v0.14 baseline normalizes each cell to log counts per 10,000 and scales its expression vector. Class-balanced logistic regression chooses a family, then a type within that family. The model can withhold a call when scores are too close or the profile differs from reference averages.

The v0.24 compact specialists can recover an epidermal or pigment call, defer a prediction or flag a possible mismatch. Both versions appear in the CSV. A blank exact label can still have a family prediction. Review flags indicate checks that fired. They do not give calibrated probabilities.

- **Assay coverage** requires at least 837 of 881 fitted genes. With 837–880 matches, the compact result retains the baseline. All 881 enable the specialists. The hatching-gland check requires three additional genes. Never fill in an unmeasured gene with zeros.
- **Cell quality** requires 300 or more detected genes across the transcriptome. A measured gene can have zero counts in an individual cell.
- **Label resolution** stops at broad pigment and muscle calls. A prediction alone cannot identify a melanoblast or distinguish head from trunk muscle.

<details>
<summary>All 14 supported labels</summary>

Epidermal cell, periderm, epidermal ionocyte, erythrocyte, neutrophil, neural progenitor, neuron, neural crest, muscle, lens cell, notochord, pigment cell, retinal pigment epithelium and pharyngeal endoderm.

</details>

## Retrospective performance

Each evaluation fit excluded one entire study and scored it afterward. All four studies informed development. The downloadable weights use the available development references. **Performance in a new laboratory remains unknown.**

| Procedure | Correct among 12,010 supported cells | Macro F1 | Rare-cell F1 | Unfamiliar cells assigned ↓ |
|---|---:|---:|---:|---:|
| v0.14 baseline | 10,325 (85.97%) | 0.7940 | 0.7134 | 725 / 2,860 (25.35%) |
| v0.24 compact | 10,419 (86.75%) | 0.8116 | 0.7361 | 629 / 2,860 (21.99%) |

[![Rare-cell F1 ranged from 0.3137 in Zebrahub to 0.9176 in Sur. Farnsworth had the highest rate of assignments to unfamiliar cells at 41.65%.](media/performance.svg)](https://brookx77.github.io/zebrafish-classifier/#evidence)

Accuracy pools supported cells and counts withheld exact labels as misses. F1 gives equal weight to represented types within each study, then to each study. Rare-cell F1 uses eight prespecified types. Only 12 of the 14 labels had positive examples across these panels. Neural progenitor and pharyngeal endoderm had none.

See the [model and data sources](MODEL.md) for the rare group, reference studies and annotation limitations.

## Run with Python

Use Python 3.10 or newer. The classifier needs only the standard library. In this repository, open `classifier/`. For the [Python ZIP](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-Python-024.zip), extract it and open the folder containing `daniotype.py`.

```sh
python3 -I -S daniotype.py --demo --csv demo.csv
python3 -I -S daniotype.py --whole-24h matrix.mtx features.tsv barcodes.tsv --sample embryo1 --csv predictions.csv
```

Use a fresh output filename each time. On Windows, replace `python3` with `py -3`. The [Python guide](classifier/README.md) explains the CSV columns. Compare the demo with [the expected output](classifier/example/expected.csv).

### Verify the release

From the repository root, run `node tests/verify-kit.cjs` with Node.js 20+ and Python 3.10+. The checks compare Python and JavaScript results on the synthetic example and exercise compressed files, gene matching and malformed inputs. The [browser source](docs/) and [Python implementation](classifier/) are included for inspection.

Check the [SHA-256 sums for all five downloads](docs/downloads/SHA256SUMS). Run `python3 tools/build-downloads.py` to rebuild both runnable packages and update the checksums.

## Results and research drafts

[![Explore v0.29 results by study and cell type](media/research.png)](https://brookx77.github.io/zebrafish-classifier/research.html)

- [Inspect the v0.29 decision logic](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-v0.29-Source.zip). This ZIP includes the top-level prediction module, selected source excerpts and synthetic format checks. It excludes the fitted resources and cannot run predictions.
- [Cell-type scores by study](research/per-type.csv) lists the baseline and compact model counts, precision, recall and F1. Blank metrics are undefined. Pooled class scores combine counts across studies. The headline macro F1 instead averages study scores.
- The [manuscript draft](research/manuscript.pdf) and [research poster](research/poster.pdf) describe **v0.29**, a separate model that relies on individual reference profiles. This public release excludes those profiles. The [research notes](research/) explain which results apply to each version.

For feedback, please open an [issue](https://github.com/brookx77/zebrafish-classifier/issues) with a synthetic example. Keep private data, real barcodes and unpublished results out of public issues.
