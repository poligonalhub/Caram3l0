# 04: Aprovar um edital e publicar no JSON

Status: ready-for-agent

## O que construir
A curadoria aprova, edita ou rejeita, e `export` gera o `opportunities.json` do site.

## Bloqueado por
03

## Critérios de aceite
- [ ] Aprovar cria um único evento `novo`; vencido não cria
- [ ] Rejeitado recoletado continua rejeitado
- [ ] JSON só com publicados, formato validado, escrita atômica
