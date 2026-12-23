# 01: Fundação do projeto e portão de testes

Status: done

## O que construir
Um clone limpo instala, compila e roda o portão. Substitui o `package.json` inválido (hoje é texto Markdown) e o `pote/mapacultura.json` inválido.

## Bloqueado por
Nada, pode começar.

## Critérios de aceite
- [x] `npm ci` e `npm run typecheck` passam em Node 24
- [x] `npm run gate -- 01` falha com teste falhando, `skip`, `todo` ou pasta vazia
- [x] `.env.example` existe; configuração ausente gera erro sem expor segredos
- [x] CI roda o portão
- [x] Novo ADR em `docs/DDD.md` registra: sem ORM, WhatsApp fora da v1, ciclo de 6h, curadoria antes de publicar
