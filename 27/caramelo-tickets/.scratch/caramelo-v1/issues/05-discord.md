# 05: Edital aprovado chega ao Discord

Status: ready-for-agent

## O que construir
`dispatch` envia os eventos pendentes. Com este ticket existe o primeiro fluxo completo.

## Bloqueado por
04

## Critérios de aceite
- [ ] 2xx, falha repetida, 429, evento obsoleto e queda entre envio e gravação testados
- [ ] Sem menções vindas do conteúdo; mensagem dentro do limite
- [ ] Dois `dispatch` simultâneos não duplicam
- [ ] ✋ Smoke em webhook de teste
