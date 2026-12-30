# Where zebrafish cell labels diverge across studies

[Explore study results](https://brookx77.github.io/zebrafish-classifier/research.html) · [Read the manuscript draft](manuscript.pdf) · [View the research poster](poster.pdf)

These working drafts describe **research model v0.29** and follow-up experiments. The [public app](../README.md) defaults to **v0.29 Compact**, with v0.24 Compact also available. The Python package remains v0.24 Compact. Use the [model documentation](../MODEL.md) for the public classifier's scope and limitations.

The drafts report 90.12% exact agreement on 12,010 supported cells and a mean rare-cell F1 of 0.7477 for v0.29. All four studies influenced development. Results varied by study, and some pigment and notochord annotations remain disputed. Performance on an independent laboratory cohort is unknown.

The manuscript discloses AI assistance. Human scientific review is pending.

## Inspect the research code

The [source inspection ZIP](https://brookx77.github.io/zebrafish-classifier/downloads/DanioType-v0.29-Source.zip) includes the complete top-level v0.29 prediction module as text and selected functions from five related modules. It excludes fitted parameters, private resources and data. It cannot produce new predictions. Unzip and run `python3 -I -B -S verify.py` to check the included source and synthetic file formats.

Two epidermal decisions compare a cell to a library of 35,992 individual profiles using nearest-neighbor votes. The compact version uses pooled averages and fitted votes. [New paired testing](COMPACT.md) found no final differences on the four development studies. There is no guarantee of agreement elsewhere.
