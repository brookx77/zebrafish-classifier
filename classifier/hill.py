"""Hill Research 0.24 compact. Local, standard-library inference on raw zebrafish 10x RNA."""
import argparse
from array import array
import csv
import gzip
import hashlib
import json
import math
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import unquote

MODEL_HASH = "ecb9eb23bbcd14a3fabe7b6daaaa053ffd34bc9623221d1622daf5962049a095"
HERE = Path(__file__).resolve().parent
MODEL = (HERE.parent/"artifacts" if __package__ == "zfish" else HERE)/"portable024.json.gz"
LOG3, LOG9 = math.log(3.), math.log(9.)
PIG, CREST, RPE = "pigment_cell", "neural_crest", "retinal_pigment_epithelium"


def load_model(path=MODEL):
    if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != MODEL_HASH:
        raise ValueError("Unexpected model checksum. Extract the original package again.")
    with gzip.open(path, "rt", encoding="utf-8") as f:
        return json.load(f)


def dot(w, x):
    return sum(w[j]*value for j,value in x)


def logits(w, b, x):
    return [dot(row,x)+bias for row,bias in zip(w,b,strict=True)]


def softmax(values):
    mx=max(values)
    exp=[math.exp(v-mx) for v in values]
    total=sum(exp)
    return [v/total for v in exp]


def leader(scores):
    top=sorted(range(len(scores)), key=scores.__getitem__, reverse=True)
    return top[0], scores[top[0]]-scores[top[1]]


def scale(x):
    size=math.sqrt(sum(v*v for _,v in x)) or 1.
    return [(j,8.*v/size) for j,v in x]


def separation(sim, positive, local=None):
    a,b=-math.inf,-math.inf
    for j,val in enumerate(sim):
        if local is not None and not local[j]:
            continue
        if positive[j]:
            a=max(a,val)
        else:
            b=max(b,val)
    return a-b


class Classifier:
    def __init__(self, params, measured):
        self.params=params
        parent=params["hierarchy"]
        self.ids=parent["ids"]
        self.index={key:j for j,key in enumerate(self.ids) if key in measured}
        self.matches=len(self.index)
        if self.matches < math.ceil(.95*len(self.ids)):
            raise ValueError(f"Only {self.matches} of 881 genes matched. At least 837 are required.")
        self.branches={}
        for family in parent["families"]:
            leaves=[(j,lab) for j,(f,lab) in enumerate(zip(parent["member"],parent["classes"])) if f==family]
            prototypes={}
            for _,label in leaves:
                centers=[]
                for row,term in zip(parent["protos"],parent["proto_labels"]):
                    if term!=label:
                        continue
                    if self.matches<len(self.ids):
                        norm=math.sqrt(sum(row[j]**2 for j in self.index.values())) or 1.
                        row=[v/norm for v in row]
                    centers.append(row)
                prototypes[label]=centers
            self.branches[family]=(leaves,prototypes)

    def parent(self,x,detected):
        p=self.params["hierarchy"]
        probs=softmax(logits(p["weight"],p["intercept"],x))
        nf=len(p["families"])
        i,gap=leader(probs[:nf])
        margin=min(gap,probs[i]-sum(probs[nf:]))
        family=p["families"][i]
        leaves,prototypes=self.branches[family]
        if len(leaves)==1:
            leaf,child=leaves[0][1],1.
        else:
            scores=softmax([dot(p["child_weight"][k],x)+p["child_intercept"][k] for k,_ in leaves])
            j,child=leader(scores)
            leaf=leaves[j][1]
        sims={k:max(dot(a,x) for a in centers)/8. for k,centers in prototypes.items()}
        status="assigned"
        if detected<300:
            status="low_quality"
        elif margin<=.15:
            status="insufficient_family_lead"
        elif max(sims.values())<.35:
            status="weak_reference_match"
        elif child<=.15 or sims[leaf]<.35:
            status="family_only"
        base=(family if status in ("assigned","family_only") else "",
              leaf if status=="assigned" else "", status)
        return base,leaf,margin,child,sims[leaf]

    def skin(self,x):
        a=self.params["skin"]
        if dot(a["w"],x)+a["b"][0]<=LOG9:
            return False,False
        scores=[dot(v,x)/8. for v in a["centers"]]
        lead=separation(scores,a["positive"])
        votes=sum(logit>LOG3 and separation(scores,a["positive"],local)>0.
                  for logit,local in zip(logits(a["weights"],a["bias"],x),a["local"]))
        if votes<2 or lead<=0:
            return False,False
        if lead>.02:
            return True,False
        # Evaluate the advisory two-centroid rule without nearest-neighbor rows.
        weighted=[(j,v*abs(a["w"][j])) for j,v in x]
        adjusted=[dot(center,weighted)/(math.sqrt(sum(c*c*abs(w) for c,w in zip(center,a["w"]))) or 1.)
                  for center in a["centers"]]
        return False,separation(adjusted,a["positive"])>0.

    def pigment(self,x,base,leaf,margin):
        a=self.params["pigment"]
        label=base[1]
        if leaf not in (PIG,CREST) and label not in (PIG,CREST,RPE):
            return False, False, False
        crest=logits(a["cw"],a["cb"],x)
        retinal=logits(a["rw"],a["rb"],x)
        votes=[c>LOG3 and dot(w,x)/8.>=.35 for c,w in zip(crest,a["cp"])]
        majority=sum(votes)>=2 and 2*sum(votes)>len(votes) and min(retinal)>0.
        rescue=False
        if not label and leaf in (PIG,CREST) and majority and min(retinal)>LOG3 and dot(a["sw"],x)+a["sb"][0]>LOG3:
            local=0
            for vote,start,end in zip(votes,a["offsets"],a["offsets"][1:]):
                if vote:
                    sims=[dot(w,x) for w in a["prototypes"][start:end]]
                    local+=sims[0]>max(sims[1:])
            rescue=local>=2
        review=((label==CREST and majority and margin<=.30) or (rescue and leaf!=PIG)
                or (label==RPE and max(retinal)>=-LOG3) or (label==PIG and min(retinal)<=LOG3))
        alert=False
        if label==CREST and min(retinal)>LOG3:
            panel=self.params["panel"]
            values=dict(x)
            reduced=[(i,values[j]) for i,j in enumerate(panel["cols"]) if j in values]
            narrow=logits(panel["weights"],panel["bias"],reduced)
            alert=narrow[-1]>LOG9 and 2*sum(ok and v>LOG3 for ok,v in zip(votes,narrow))>len(votes)
        return rescue,review,alert

    def predict(self, x, total, detected, markers):
        """x is the sparse log-CP10K vector rescaled to length eight."""
        base,leaf,margin,child,similarity=self.parent(x,detected)
        compact=base
        active=self.matches==881 and detected>=300
        measured=active and markers is not None
        skin=propose=pigment=review=crest=immune=noto=ear=warning=defer=False
        if active:
            if base[2]=="insufficient_family_lead" and leaf=="epidermal_cell" and similarity>=.35 and child>.15:
                skin,propose=self.skin(x)
            pigment,review,crest=self.pigment(x,base,leaf,margin)
            if base[1]=="neutrophil":
                a=self.params["immune"]
                immune=min(logits(a["weights"],a["bias"],x))>0.
            a=self.params["noto"]
            if base[1]=="muscle":
                noto=sum(a["signature"][j]>0 for j,v in x if v>0)>=3 and dot(a["signature"],x)>a["threshold"][0]
            elif base[1]=="notochord":
                noto=dot(a["coef"],x)+a["intercept"][0]<=0.
            if measured:
                count=sum(v>0 for v in markers)
                mass=sum(markers)
                warning=count>=2 and mass>=4 and mass>=total*.0005
                defer=base[1]=="neural_progenitor" and count==3 and mass>=9 and mass>=total*.002
            if skin:
                compact=("epidermal","epidermal_cell","assigned")
            elif pigment:
                compact=("pigment_related",PIG,"assigned")
            elif immune or defer:
                compact=("","","unresolved")
            if compact[1] in self.params["ear"]:
                w,b,threshold=self.params["ear"][compact[1]]
                ear=dot(w,x)+b>threshold
        row=dict(detected_genes=detected,total_counts=total,matched_genes=self.matches,
                 panel="measured" if active else "low_quality" if detected<300 else "partial",
                 hatching_panel="measured" if measured else "unavailable")
        for prefix,decision in (("v014_",base),("compact_",compact)):
            for field,value in zip(("family","label","status"),decision):
                row[prefix+field]=value
        bits=dict(skin_recovered=skin,pigment_recovered=pigment,immune_withheld=immune,ear_review=ear,
                  pigment_review=review,pigment_crest_review=crest,notochord_review=noto,
                  additional_skin_review=propose,review_needed=(warning or review or crest or noto or ear or propose))
        row.update({k:int(value) if active else "" for k,value in bits.items()})
        row["hatching_review"]=int(warning) if measured else ""
        row["hatching_deferred"]=int(defer) if measured else ""
        return row


def safe_names(params, sample, files):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,79}", sample or ""):
        raise ValueError("Invalid sample identifier")
    names=[sample]
    for path in files:
        names.extend([str(path.absolute()),str(path.resolve())])
    for name in names:
        token=re.sub("[^0-9a-z]","",unicodedata.normalize("NFKC",unquote(name)).casefold())
        if any(s in token for s in params["blocked"]):
            raise ValueError("Source reserved for validation or outside the supported workflow")


def binary(path):
    return gzip.open(path,"rb") if path.suffix.lower()==".gz" else path.open("rb")


def table(path, genes):
    seen=set()
    with binary(path) as stream:
        for n,raw in enumerate(iter(lambda:stream.readline(1025),b""),1):
            if n>100000 or len(raw)>1024:
                raise ValueError("Table exceeds row or line limit")
            fields=raw.decode("utf-8").rstrip("\r\n").split("\t")
            if not all(f.isprintable() and f==f.strip() for f in fields):
                raise ValueError(f"Invalid table contents on line {n}")
            key=fields[0]
            if genes:
                if len(fields)>3 or len(fields)==3 and fields[2]!="Gene Expression":
                    raise ValueError("Only RNA Gene Expression input is supported")
                match=re.fullmatch(r"(ENSDARG[0-9]+)(?:\.[0-9]+)?",key)
                if match:
                    key=match[1]
                elif key not in {"ENSGNP5","ENSGNP33"}:
                    raise ValueError(f"Expected zebrafish Ensembl IDs on feature line {n}")
            elif len(fields)!=1 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]*",key):
                raise ValueError(f"Invalid barcode on line {n}")
            if key in seen:
                raise ValueError(f"Duplicate ID on line {n}")
            seen.add(key)
            yield key
    if not seen:
        raise ValueError("Expected a nonempty table")


def matrix(path, rows, cols):
    # Store one integer per entry while accepting out-of-order sparse coordinates.
    stride=2**25
    with binary(path) as stream:
        head=stream.readline(256)
        if len(head)==256 or head.lower().split()!=b"%%matrixmarket matrix coordinate integer general".split():
            raise ValueError("Expected a 10x integer Matrix Market header")
        line=stream.readline(4096)
        while line.startswith(b"%") and len(line)<4096:
            line=stream.readline(4096)
        dims=line.split()
        if len(line)>=4096 or len(dims)!=3 or not all(map(bytes.isdigit,dims)):
            raise ValueError("Invalid matrix dimensions")
        n,m,nnz=map(int,dims)
        if (n,m)!=(rows,cols) or not 0<nnz<=min(rows*cols,20000000):
            raise ValueError("Incorrect gene-by-cell dimensions or entry count")
        packed=[array("Q") for _ in range(cols)]
        for i in range(nnz):
            line=stream.readline(128)
            fields=line.split()
            if len(line)==128 or len(fields)!=3 or not all(map(bytes.isdigit,fields)):
                raise ValueError(f"Expected three nonnegative integers at entry {i+1}")
            gene,cell,count=map(int,fields)
            if not 1<=gene<=rows or not 1<=cell<=cols or count>2**24:
                raise ValueError(f"Invalid coordinate or count at entry {i+1}")
            packed[cell-1].append((gene-1)*stride+count)
        if stream.read(4096).strip() or stream.read(1):
            raise ValueError("Extra matrix data")
    for column in packed:
        prev=-1
        values=[]
        for value in sorted(column):
            gene,count=divmod(value,stride)
            if gene==prev:
                raise ValueError("Duplicate gene and cell coordinate")
            prev=gene
            if count:
                values.append((gene,count))
        yield values


def library(params,sample,files):
    safe_names(params,sample,files)
    path,features,barcodes=files
    genes=list(table(features,True))
    cells=list(table(barcodes,False))
    clf=Classifier(params,set(genes))
    idx=[clf.index.get(g) for g in genes]
    marker_idx={g:j for j,g in enumerate(params["markers"])}
    available=set(marker_idx).issubset(genes)
    # Only these two historical custom features are allowed, and neither counts as RNA.
    retain=[g.startswith("ENSDARG") for g in genes]
    result=[]
    for barcode,col in zip(cells,matrix(path,len(genes),len(cells)),strict=True):
        markers=[0,0,0] if available else None
        total=detected=0
        raw=[]
        for j,value in col:
            if retain[j]:
                total+=value
                detected+=1
                if idx[j] is not None:
                    raw.append((idx[j],value))
                if available and genes[j] in marker_idx:
                    markers[marker_idx[genes[j]]]=value
        factor=10000./max(total,1)
        x=scale([(j,math.log1p(v*factor)) for j,v in sorted(raw)])
        out=clf.predict(x,total,detected,markers)
        result.append(dict(sample_id=sample,barcode=barcode,version=params["version"],**out))
    return result


def main(argv=None):
    cli=argparse.ArgumentParser(description=__doc__,allow_abbrev=False)
    mode=cli.add_mutually_exclusive_group(required=True)
    mode.add_argument("--demo",action="store_true",help="Run the included artificial triplet")
    mode.add_argument("--whole-24h",type=Path,nargs=3,metavar=("MATRIX","FEATURES","BARCODES"),
                      help="Use raw, unreserved 24 hpf whole-embryo RNA counts for exploratory research")
    cli.add_argument("--sample",help="Library name for --whole-24h")
    cli.add_argument("--csv",required=True,type=Path,help="New local output file")
    args=cli.parse_args(argv)
    if bool(args.whole_24h)!=(args.sample is not None):
        cli.error("Set --sample only with --whole-24h")
    if args.csv.exists() or args.csv.is_symlink():
        cli.error("Choose a new output file")
    sample=args.sample or "synthetic"
    paths=args.whole_24h or [HERE/"example"/name for name in ("matrix.mtx","features.tsv","barcodes.tsv")]
    try:
        params=load_model()
        safe_names(params,sample,[args.csv])
        records=library(params,sample,paths)
        with args.csv.open("x",encoding="utf-8",newline="") as f:
            writer=csv.DictWriter(f,fieldnames=list(records[0]))
            writer.writeheader()
            writer.writerows(records)
    except (OSError,EOFError,ValueError) as error:
        cli.error(str(error))
    print(f"{len(records)} profiles. v014_label is the baseline. compact_label is experimental.")
    print("Compact assignments",sum(bool(r["compact_label"]) for r in records))
    print("Review flags",sum(r["review_needed"]==1 for r in records))
    print("Specialist checks unavailable",sum(r["panel"]!="measured" for r in records))


if __name__=="__main__":
    main()
