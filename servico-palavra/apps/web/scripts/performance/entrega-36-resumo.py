#!/usr/bin/env python3
"""Gera tabelas das amostras locais da Entrega 3.6."""
import json
import math
from pathlib import Path
import statistics

OUT = Path(__file__).resolve().parents[4] / "docs/evidencias/entrega-3.6"

def p95(values):
    return sorted(values)[math.ceil(len(values)*.95)-1]

def main():
    lines = ["# Resumo das medições locais", "",
        "Medianas de três repetições por perfil. P95 por posto mais próximo; com n=3 corresponde ao máximo.", "",
        "| Versão | Perfil | Jornada | API | Corpo API B | Transferência página B | Pronto p50 ms | Pronto p95 ms | LCP p50 ms | CLS p50 |",
        "|---|---|---|---:|---:|---:|---:|---:|---:|---:|"]
    for version in ("baseline", "candidate"):
        rows = json.loads((OUT / f"{version}-jornadas.json").read_text())
        groups = {}
        for r in rows:
            if r["journey"] in ("dashboard", "plano", "cronograma", "historico", "formacoes", "detalhe", "favoritos"):
                groups.setdefault((r["profile"], r["journey"]), []).append(r)
        for (profile, journey), group in groups.items():
            median = lambda key: statistics.median(r[key] for r in group)
            api = statistics.median(len(r["api"]) for r in group)
            body = statistics.median(sum(x["body_bytes"] for x in r["api"]) for r in group)
            lines.append(f"| {version} | {profile} | {journey} | {api:g} | {body:.0f} | {median('transfer_bytes'):.0f} | {median('ready_ms'):.0f} | {p95([r['ready_ms'] for r in group]):.0f} | {median('lcp_ms'):.0f} | {median('cls'):.3f} |")
    lines += ["", "## Navegação dashboard → formações", "",
        "| Política | Perfil | Inicial B | RSC inicial | RSC após intenção | Clique p50 ms | Clique p95 ms | Total B | RSC total |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|"]
    for mode in ("automatic", "disabled", "selective", "intent"):
        rows = json.loads((OUT / f"prefetch-{mode}.json").read_text())
        for profile in ("desktop-limitado", "mobile-limitado"):
            group = [r for r in rows if r["profile"] == profile]
            m = lambda key: statistics.median(r[key] for r in group)
            lines.append(f"| {mode} | {profile} | {m('initial_bytes'):.0f} | {m('initial_rsc'):g} | {m('intent_rsc'):g} | {m('navigation_ms'):.0f} | {p95([r['navigation_ms'] for r in group]):.0f} | {m('total_bytes'):.0f} | {m('total_rsc'):g} |")
    (OUT / "resumo.md").write_text("\n".join(lines)+"\n")

if __name__ == "__main__": main()
