#!/usr/bin/env python3
"""Inventário dos scripts iniciais entregues pelo HTML local e chunks do build."""
from html.parser import HTMLParser
from pathlib import Path
import gzip
import json
import ssl
import sys
from urllib.request import urlopen
from urllib.parse import urlsplit

root=Path(__file__).resolve().parents[2]
out=root.parents[1]/"docs/evidencias/entrega-3.5"
cfg=json.loads(Path("/private/tmp/sp35-lab/private.json").read_text())
version=sys.argv[1]
assert version in ("baseline","candidate")
class Scripts(HTMLParser):
    def __init__(self):
        super().__init__();self.paths=[]
    def handle_starttag(self,tag,attrs):
        if tag=="script":
            src=dict(attrs).get("src","")
            if ".js" in src and src.startswith("/_next/"):self.paths.append(urlsplit(src).path)
def sizes(paths):
    data=[]
    for p in sorted(set(paths)):
        f=root/".next"/p.removeprefix("/_next/")
        if f.is_file():
            b=f.read_bytes();data.append({"path":p,"bytes":len(b),"gzip_bytes":len(gzip.compress(b,mtime=0))})
    return data
routes=["/","/login","/app/dashboard","/app/plano-biblico","/app/cronograma",
 "/app/plano-biblico/historico","/app/formacoes","/app/formacoes/sp344-item-000001","/app/favoritos","/admin/conteudos"]
data={}
for route in routes:
    with urlopen("https://127.0.0.1:"+str(cfg["web"])+route,context=ssl._create_unverified_context(),timeout=30) as r:
        parser=Scripts();parser.feed(r.read().decode())
    scripts=sizes(parser.paths)
    data[route]={"scripts":scripts,"bytes":sum(x["bytes"] for x in scripts),
                 "gzip_bytes":sum(x["gzip_bytes"] for x in scripts)}
chunks=list((root/".next/static/chunks").rglob("*.js"))
data["build"]={"chunks":len(chunks),"bytes":sum(p.stat().st_size for p in chunks)}
(out/(version+"-bundles.json")).write_text(json.dumps(data,indent=2)+"\n")
