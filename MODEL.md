# DanioType v0.29 Compact

**Research preview for untreated, wild-type, unsorted whole zebrafish embryos at 24 hours post-fertilization.** Use whole-cell 10x Gene Expression data. Other ages, nuclei, dissected tissue, enriched populations and perturbed embryos are outside the intended scope. Inspect each prediction against the expression data and sample context. A familiar label can be assigned to an unfamiliar cell.

## Inputs and decisions

Supply the full transcriptome as raw integer counts, with genes in rows and cells in columns. **v0.29 Compact requires all [947 Ensembl genes](docs/downloads/genes-029.txt)** in the assay. The list identifies required features. Keep every other measured gene for total-count normalization and cell quality checks. Keep zero-count rows for measured genes. Never add rows for genes the assay did not measure.

The hierarchy uses 881 genes. The later checks use a shared 880-gene subset and 114 marker genes, 48 of which overlap the original panel. A cell with fewer than 300 detected genes across the full transcriptome receives a low-quality flag. Each cell can receive one of 14 broad labels, a family only or no assignment. Pigment and muscle calls do not establish a melanoblast subtype or a head-muscle identity.

The baseline normalizes counts for each cell, applies a logarithmic transform and uses class-balanced logistic regression to select a family and then a cell type. Small score margins and weak similarity to reference averages can leave a cell unresolved. Additional logistic models, neural networks and boosted trees contribute votes. Specialist checks can recover a label, flag a mismatch or defer a prediction. Scores and flags do not give calibrated probabilities.

The full v0.29 research model consults individual reference cells for two early epidermal checks. Compact instead uses source-specific model votes, a pooled logistic score and group averages. Removing the neighbor checks changed 54 initial decisions. Later checks resolved all 54 differences on the development panels. The two procedures can still disagree on new samples.

The earlier **v0.24 Compact** option requires at least 837 of its 881 core genes. With 837–880 matches it retains the baseline. All 881 enable the specialists, and a separate hatching-gland check requires three additional genes. Its scores below reflect the development panels with the required measurements. Performance on partial panels may differ.

## Retrospective performance

Each evaluation fit excluded the study being scored. All four studies influenced development. The released model uses the available development references. **Accuracy and F1 in an independent laboratory remain unknown.**

| Procedure | Correct among 12,010 supported cells | Macro F1 | Rare macro F1 | Unfamiliar cells given a type or family ↓ |
|---|---:|---:|---:|---:|
| v0.14 baseline | 10,325 (85.97%) | 0.7940 | 0.7134 | 725 / 2,860 (25.35%) |
| v0.24 Compact | 10,419 (86.75%) | 0.8116 | 0.7361 | 629 / 2,860 (21.99%) |
| v0.29 Compact | 10,823 (90.12%) | 0.8314 | 0.7477 | 320 / 2,860 (11.19%) |

[![Accuracy by study increased with v0.29 Compact. Rare-cell F1 ranged from 0.314 on Zebrahub to 0.927 on Sur.](media/performance.svg)](research/COMPACT.md)

Accuracy counts unresolved supported cells as misses. F1 includes false positives on controls. Macro F1 gives equal weight to represented types within each study and then to each study. The prespecified rare group comprises epidermal ionocyte, erythrocyte, lens cell, muscle, neutrophil, notochord, pigment cell and retinal pigment epithelium.

Neural progenitors and pharyngeal endoderm had no positive reference examples. Their recall is unknown. The 85 pigment and 46 notochord references in Zebrahub remain disputed. All 131 retained their original labels when scored, and none received a matching exact prediction. See the [paired comparison and per-type results](research/COMPACT.md).

## Data provenance

The baseline used [GSE158142](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE158142), [GSE112294](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE112294), [GSE141427](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE141427), [GSE178364](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE178364), [GSE269784](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE269784) and [Zebrahub](https://doi.org/10.1016/j.cell.2024.09.047). The last two used [ZMAP](https://wagnerlabucsf.github.io/zmap/) processing. The specialist pool also included [Daniocell / GSE223922](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE223922) and the [Farnsworth atlas](https://cells.ucsc.edu/?ds=zebrafish-dev). These last four sources supplied the evaluation panels.

We aligned gene identifiers, mapped annotations, normalized counts and fitted the models. Some reference labels share ancestry with training data. For example, GSE269784 labels used a classifier derived from the Wagner atlas. For GSE223922 we checked cell and gene order against [K. K. Ullrich’s AnnData conversion, v0.0.1](https://zenodo.org/records/8133569), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Later training also used supplementary profiles from the development sources and the [Ford wild-type KC001 library, GSM7709161](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSM7709161) in [GSE240780](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE240780). That library came from dissected pharyngeal arches at 26 hours post-fertilization. Its use in training provides no validation for those tissues or that age.

The compact downloads include fitted parameters and group averages. They omit individual reference profiles and original count matrices. Synthetic examples test software behavior only. Consult the original source terms and [GEO’s reuse notice](https://www.ncbi.nlm.nih.gov/geo/info/disclaimer.html) before redistributing source data.
