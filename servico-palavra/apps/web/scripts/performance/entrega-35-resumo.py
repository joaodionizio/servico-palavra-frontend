#!/usr/bin/env python3
"""Agrega as amostras laboratoriais sem misturar perfis, rotas ou cache."""
from collections import defaultdict
from pathlib import Path
from statistics import median
import csv
import json

out=Path(__file__).resolve().parents[4]/"docs/evidencias/entrega-3.5"
metrics=("fcp_ms","lcp_ms","cls","blocking_proxy_ms","long_tasks","long_task_ms",
         "react_root_commits","resource_count","transfer_bytes","js_transfer_bytes",
         "js_encoded_bytes","api_count","ready_ms","script_duration_ms")
groups=defaultdict(list)
for version in ("baseline","candidate"):
    rows=[json.loads(line) for line in (out/(version+".jsonl")).read_text().splitlines()]
    for row in rows:
        if row["stage"] != "page": continue
        key=(version,row["stage"],row["profile"],row.get("route",row.get("action")),row.get("cache",""))
        groups[key].append(row)
    for row in json.loads((out/(version+"-navegacao.json")).read_text()):
        stage="interaction" if row["action"]=="abrir-menu" else "navigation"
        groups[(version,stage,row["profile"],row["action"],"")].append(row)
with (out/"resumo.csv").open("w",newline="") as f:
    writer=csv.writer(f)
    writer.writerow(["versao","etapa","perfil","rota_ou_acao","cache","n","metrica","mediana","min","max"])
    for key,rows in sorted(groups.items()):
        for metric in metrics if key[1]=="page" else ("ms",):
            values=[r[metric] for r in rows if r.get(metric) is not None]
            if values:writer.writerow([*key,len(values),metric,round(median(values),3),round(min(values),3),round(max(values),3)])
