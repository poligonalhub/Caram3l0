# 10: Rodar sozinho, com alerta e backup

Status: ready-for-agent

## O que construir
Agendamento (coleta 6h, lembretes diários, envio 5 min) e aviso quando um coletor quebra.

## Bloqueado por
06, 07, 08

## Critérios de aceite
- [ ] Alerta na 3ª falha ou queda para zero, uma vez por incidente
- [ ] Backup restaurado passa em `integrity_check`
- [ ] Teste ponta a ponta repetido sem duplicatas
- [ ] README e `docs/operacao.md` atualizados
