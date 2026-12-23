# 01: Fundação do projeto e portão de testes

Status: ready-for-agent

## O que construir
Um clone limpo instala, compila e roda o portão. Substitui o `package.json` inválido (hoje é texto Markdown) e o `pote/mapacultura.json` inválido.

## Bloqueado por
Nada, pode começar.

## Critérios de aceite
- [ ] `npm ci` e `npm run typecheck` passam em Node 24
- [ ] `npm run gate -- 01` falha com teste falhando, `skip`, `todo` ou pasta vazia
- [ ] `.env.example` existe; configuração ausente gera erro sem expor segredos
- [ ] CI roda o portão
- [ ] Novo ADR em `docs/DDD.md` registra: sem ORM, WhatsApp fora da v1, ciclo de 6h, curadoria antes de publicar
