# Hill Research v0.24 compact

**Research preview for untreated, unselected whole zebrafish embryos at 24 hours post-fertilization.** Supply a whole-transcriptome 10x Gene Expression matrix of raw integer counts from whole cells. Review predictions alongside the sample context and expression data. The classifier can assign an unfamiliar cell a familiar label.

## What the model does

The v0.14 baseline uses class-balanced logistic regression to select a family, then a broad cell type. Similarity to study-specific class averages and decision thresholds can leave a cell unresolved. The experimental v0.24 column adds specialist checks, including epidermal and pigment decisions. There are 14 broad labels. Melanoblasts and head muscle have no separate label.

The assay must include at least 837 of 881 fitted Ensembl genes. With 837–880 matches the compact result retains the baseline. All 881 enable the specialists, and a separate hatching-gland check requires three additional genes. A cell with fewer than 300 detected genes across the full transcriptome receives a low-quality flag. Keep zero-count rows for measured genes and never add rows for unmeasured genes.

## Retrospective results

Each run excluded the study being scored. All four studies influenced development. The download contains a model fitted using the available development references. **Independent accuracy and F1 remain unknown.**

| Procedure | Correct among 12,010 supported cells | Macro F1 | Rare macro F1 | Unfamiliar cells given a type or family ↓ |
|---|---:|---:|---:|---:|
| v0.14 baseline | 10,325 (85.97%) | 0.7940 | 0.7134 | 725 / 2,860 (25.35%) |
| v0.24 compact | 10,419 (86.75%) | 0.8116 | 0.7361 | 629 / 2,860 (21.99%) |

Accuracy counts unresolved supported cells as misses. F1 includes false positives on controls and weights the four studies equally. The predefined rare group comprised epidermal ionocyte, erythrocyte, lens, muscle, neutrophil, notochord, pigment and retinal pigment epithelium. Compact rare F1 ranged from 0.314 to 0.918 by study.

## Data provenance

The baseline used [GSE158142](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE158142), [GSE112294](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE112294), [GSE141427](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE141427), [GSE178364](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE178364), [GSE269784](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE269784) and [Zebrahub](https://doi.org/10.1016/j.cell.2024.09.047). The last two used [ZMAP](https://wagnerlabucsf.github.io/zmap/) processing. The specialist pool also included [Daniocell / GSE223922](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE223922) and the [Farnsworth atlas](https://cells.ucsc.edu/?ds=zebrafish-dev). These last four sources supplied the evaluation panels.

We aligned gene identifiers, mapped annotations, normalized counts and fitted the models. Some reference labels share ancestry with training data. For example, GSE269784 labels used a classifier derived from the Wagner atlas. For GSE223922 we checked cell and gene order against [K. K. Ullrich’s AnnData conversion, v0.0.1](https://zenodo.org/records/8133569), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The compact package includes fitted coefficients and pooled centroids. It omits individual reference profiles and original count matrices. The five artificial examples test software behavior only. Consult the original source terms and [GEO’s reuse notice](https://www.ncbi.nlm.nih.gov/geo/info/disclaimer.html) before redistributing source data.
