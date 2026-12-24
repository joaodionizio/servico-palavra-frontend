#!/usr/bin/env python3
"""Gera tabelas comparativas de medianas e intervalos a partir das amostras."""
from pathlib import Path
from statistics import median
import json
out=Path(__file__).resolve().parents[4]/"docs/evidencias/entrega-3.5"
rows={}
for version in ("baseline","candidate"):
    for line in (out/(version+".jsonl")).read_text().splitlines():
        r=json.loads(line)
        key=(version,r["stage"],r["profile"],r.get("route",r.get("action")),r.get("cache",""))
        rows.setdefault(key,[]).append(r)
profiles=("desktop-local","desktop-limitado","mobile-limitado")
routes=("inicial","login","dashboard","plano","cronograma","historico","formacoes","detalhe","favoritos","admin")
def value(version,profile,route,cache,metric):
    samples=rows[(version,"page",profile,route,cache)]
    assert len(samples)==3,(version,profile,route,cache,len(samples))
    return median(r[metric] for r in samples)
def fmt(n,digits=0):return f"{n:.{digits}f}".replace(".",",")
metrics=(("fcp_ms",1,0),("lcp_ms",1,0),("cls",1,3),("blocking_proxy_ms",1,0),
         ("ready_ms",1,0),("js_transfer_bytes",1024,1),("transfer_bytes",1024,1),("resource_count",1,0))
lines=["# Comparação por rota","",
       "Cada célula mostra a mediana da baseline → candidata, com três amostras por versão. Tempos em ms, transferência em KiB. O bloqueio é a aproximação descrita no relatório.",""]
for cache in ("cold","warm"):
    for profile in profiles:
        lines += [f"## {'Cache frio' if cache=='cold' else 'Cache aquecido'} · {profile}","",
          "| Rota | FCP | LCP | CLS | Bloqueio proxy | Pronto | JS KiB | Total KiB | Recursos |",
          "|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
        for route in routes:
            cells=[]
            for metric,scale,digits in metrics:
                cells.append(" → ".join(fmt(value(v,profile,route,cache,metric)/scale,digits) for v in ("baseline","candidate")))
            lines.append("| "+route+" | "+" | ".join(cells)+" |")
        lines.append("")
for version in ("baseline","candidate"):
    for row in json.loads((out/(version+"-navegacao.json")).read_text()):
        rows.setdefault((version,"corrected",row["profile"],row["action"],""),[]).append(row)
lines += ["## Navegação e interação","",
          "| Perfil | Ação | Baseline mediana (mín–máx) | Candidata mediana (mín–máx) |",
          "|---|---|---:|---:|"]
for profile in profiles:
    for stage,action in (("navigation","dashboard-formacoes"),("navigation","formacoes-detalhe"),("interaction","abrir-menu")):
        if ("baseline","corrected",profile,action,"") not in rows:continue
        values=[]
        for version in ("baseline","candidate"):
            samples=[r["ms"] for r in rows[(version,"corrected",profile,action,"")]]
            assert len(samples)==3
            values.append(f"{fmt(median(samples))} ({fmt(min(samples))}–{fmt(max(samples))})")
        lines.append("| "+" | ".join([profile,action,*values])+" |")
(out/"comparacao-rotas.md").write_text("\n".join(lines)+"\n")
