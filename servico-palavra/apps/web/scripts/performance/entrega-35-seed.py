#!/usr/bin/env python3
"""Massa idêntica por usuário, exclusiva do laboratório rotulado."""
from pathlib import Path
import runpy

lab=runpy.run_path(str(Path(__file__).with_name("entrega-35-lab.py")))
sql=lab["sql"]
if sql('SELECT count(*) FROM "Conteudos"') != "0":
    raise SystemExit("A massa exige conteúdos vazios.")
seed=(lab["ROOT"]/"tools/benchmark/conteudos-344-seed.sql").read_text()
sql(seed.replace('TRUNCATE "Conteudos" CASCADE;','').replace("sp344-admin@example.invalid","sp35-admin@example.invalid").replace(":size","24"))
sql('''BEGIN;
INSERT INTO "Usuarios"
SELECT (jsonb_populate_record(NULL::"Usuarios",to_jsonb(u) || jsonb_build_object(
 'Id',md5('sp35-user-'||i)::uuid::text,'Email','sp35-user-'||i||'@example.invalid',
 'NormalizedEmail',upper('sp35-user-'||i||'@example.invalid'),
 'UserName','sp35-user-'||i||'@example.invalid','NormalizedUserName',upper('sp35-user-'||i||'@example.invalid'),
 'SecurityStamp',md5('sp35-stamp-'||i),'ConcurrencyStamp',md5('sp35-concurrency-'||i)))).*
FROM "Usuarios" u CROSS JOIN generate_series(1,12) i WHERE u."Email"='sp35-admin@example.invalid';
INSERT INTO "AspNetUserRoles" ("UserId","RoleId")
SELECT md5('sp35-user-'||i)::uuid,r."RoleId" FROM "AspNetUserRoles" r
JOIN "Usuarios" u ON u."Id"=r."UserId" CROSS JOIN generate_series(1,12) i
WHERE u."Email"='sp35-admin@example.invalid';
INSERT INTO "PlanosBiblicosUsuario"
SELECT (jsonb_populate_record(NULL::"PlanosBiblicosUsuario",to_jsonb(p) || jsonb_build_object(
 'Id',md5('sp35-plan-'||i)::uuid::text,'UsuarioId',md5('sp35-user-'||i)::uuid::text))).*
FROM "PlanosBiblicosUsuario" p CROSS JOIN generate_series(1,12) i WHERE p."Id"=md5('sp35-plan')::uuid;
INSERT INTO "PlanosBiblicosDias"
SELECT (jsonb_populate_record(NULL::"PlanosBiblicosDias",to_jsonb(d) || jsonb_build_object(
 'Id',md5('sp35-day-'||i||'-'||d."DiaNumero")::uuid::text,
 'PlanoBiblicoUsuarioId',md5('sp35-plan-'||i)::uuid::text))).*
FROM "PlanosBiblicosDias" d CROSS JOIN generate_series(1,12) i WHERE d."PlanoBiblicoUsuarioId"=md5('sp35-plan')::uuid;
INSERT INTO "ProgressosLeitura" ("Id","UsuarioId","PlanoBiblicoDiaId","Concluido","ConcluidoEm","CriadoEm","AtualizadoEm")
SELECT md5('sp35-progress-'||i||'-'||d)::uuid,md5('sp35-user-'||i)::uuid,
 md5('sp35-day-'||i||'-'||d)::uuid,true,now(),now(),now()
FROM generate_series(1,12) i CROSS JOIN generate_series(1,31) d;
UPDATE "Conteudos" SET "UrlThumbnail"='/sentinelas-da-manha.png';
INSERT INTO "Favoritos" ("Id","UsuarioId","ConteudoId","CriadoEm")
SELECT md5('sp35-fav-'||i||'-'||d)::uuid,md5('sp35-user-'||i)::uuid,
 md5('sp344-content-'||d)::uuid,now()
FROM generate_series(1,12) i CROSS JOIN generate_series(1,6) d;
COMMIT;''')
sql("""INSERT INTO "PlanosBiblicosUsuario"
SELECT (jsonb_populate_record(NULL::"PlanosBiblicosUsuario",to_jsonb(p) || jsonb_build_object(
 'Id',md5('sp35-history-'||i)::uuid::text,'Ativo',false,'Status',5,
 'Nome','Plano histórico sintético','DuracaoDias',30,'DuracaoAnos',0,'DuracaoMeses',1,
 'DataInicio',(CURRENT_DATE-70)::text,'DataFimPrevista',(CURRENT_DATE-41)::text))).*
FROM "PlanosBiblicosUsuario" p CROSS JOIN generate_series(1,12) i WHERE p."Id"=md5('sp35-plan-'||i)::uuid;
INSERT INTO "PlanosBiblicosDias" ("Id","PlanoBiblicoUsuarioId","DiaNumero","MesNumero","DataPrevista","LeiturasTexto","CriadoEm")
SELECT md5('sp35-history-day-'||i||'-'||d)::uuid,md5('sp35-history-'||i)::uuid,d,1,CURRENT_DATE-71+d,'Leitura histórica '||d,now()
FROM generate_series(1,12) i CROSS JOIN generate_series(1,30) d;
""")
print("Massa preparada",sql('SELECT (SELECT count(*) FROM "Usuarios"),(SELECT count(*) FROM "Conteudos"),(SELECT count(*) FROM "PlanosBiblicosDias")'))
