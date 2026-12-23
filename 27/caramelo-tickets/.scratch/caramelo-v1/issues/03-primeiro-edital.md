# 03: Primeiro edital: da fonte à fila de revisão

Status: ready-for-agent

## O que construir
`ingest` lê o Mapa da Cultura (ou a fonte aprovada no 02) e `curate list` mostra o que entrou como `revisar`. Inclui banco, migrações, cliente HTTP, datas e chaves (PLANO, etapas 1, 2, 4 e 5).

## Bloqueado por
02

## Critérios de aceite
- [ ] Testes das etapas 1 e 2 do PLANO
- [ ] Fixture gera valores exatos; estrutura quebrada dá erro, não zero itens
- [ ] Rodar duas vezes não duplica; execução registrada em `scraper_runs`
- [ ] Timeout, limite de tamanho e bloqueio de IP privado testados
- [ ] `npm run smoke` mostra itens reais sem gravar
- [ ] ✋ Humano confere 5 itens com o site
