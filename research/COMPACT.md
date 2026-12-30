# DanioType v0.29 Compact benchmark

**Across 14,870 cells from four development studies, v0.29 Compact and the full v0.29 procedure made the same final decisions.** Each procedure excluded the study being scored from its fit. These studies guided development, so performance on an independent laboratory remains unknown.

[Download study results](by-study.csv) · [Download cell-type results](by-type.csv)

## What changed

The full research model used two neighbor checks for ambiguous epidermal cells. Compact replaces them with a vote from study-specific logistic models, a pooled logistic score and similarities to group averages. It keeps the pigment recovery rule and the later specialist checks.

Removing those two checks changed 54 early calls. Other classifiers resolved 17 differences in the next stage and all 37 remaining differences in the following stage. Each final cell-type label, family and status matched the full procedure on these cells. Other inputs could lead to different decisions.

## Results on the same four studies

| Procedure | Correct exact calls | Accuracy | Macro F1 | Rare-cell F1 | Unfamiliar cells given a type or family |
|---|---:|---:|---:|---:|---:|
| v0.24 Compact | 10,419 / 12,010 | 86.75% | 0.8116 | 0.7361 | 629 / 2,860 (21.99%) |
| v0.29 research | 10,823 / 12,010 | 90.12% | 0.8314 | 0.7477 | 320 / 2,860 (11.19%) |
| v0.29 Compact | 10,823 / 12,010 | 90.12% | 0.8314 | 0.7477 | 320 / 2,860 (11.19%) |

Compared with v0.24 Compact, the newer compact procedure gained 421 correct labels and lost 17. It withheld 315 previously issued assignments on unfamiliar controls and introduced six others. Of the 320 remaining assignments, 317 gave a specific type and three gave only a family. Inner-ear references account for 199 of these 320 assignments.

| Held study | Correct / supported | Accuracy | Macro F1 | Rare-cell F1 | Unfamiliar assigned |
|---|---:|---:|---:|---:|---:|
| Sur | 848 / 982 | 86.35% | 0.8895 | 0.9272 | 1 / 200 |
| Farnsworth | 4,807 / 5,156 | 93.23% | 0.9327 | 0.9232 | 83 / 910 |
| Kukreja | 3,447 / 3,877 | 88.91% | 0.8589 | 0.8265 | 23 / 707 |
| Lange / Zebrahub | 1,721 / 1,995 | 86.27% | 0.6443 | 0.3139 | 213 / 1,043 |

Both v0.29 procedures gave these study scores. Accuracy counts every missing exact label as a miss on supported cells. Each study’s macro F1 gives equal weight to cell types with positive references in that study. The summary F1 scores average those study results equally. False positives on unfamiliar controls count toward F1. The cell-type table instead pools counts for each label in the rows marked **All**. Blank entries are undefined.

## Where the model struggles

- The model identified 3,936 of 4,410 rare cells correctly. Rare F1 gives equal weight to represented rare types within each study. This makes the poor results on Zebrahub particularly important. There were no exact matches among its 85 pigment and 46 notochord reference cells. Their annotations remain disputed and all 131 original labels were kept for scoring.
- Across all studies, epidermal F1 rose from 0.8072 to 0.9028, pigment F1 from 0.5570 to 0.5714 and notochord F1 from 0.8522 to 0.8536. Pigment remained difficult with 274 of 523 correct and 162 false positives.
- Two of the 14 cell types had no positive examples across these panels. Recall for neural progenitors and pharyngeal endoderm remains unknown.

The eight prespecified rare types are epidermal ionocyte, erythrocyte, lens cell, muscle, neutrophil, notochord, pigment cell and retinal pigment epithelium. The comparisons use study-specific fits and previously recorded study-excluded scores. They evaluate a prediction procedure. A model fitted on all available development data must still be tested on untouched data.
