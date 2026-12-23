# Caram3l0: regras de trabalho

Leia `PLANO.md`, `schema.sql` e o ticket atual antes de codar.

## Ciclo de cada ticket
1. Pegue o primeiro ticket `ready-for-agent` cujos bloqueios estejam `done`.
2. Escreva os testes em `test/NN-slug/`, veja-os falhar, implemente.
3. Rode `npm run gate -- NN` (typecheck + testes deste ticket e de todos os `done`, sem skip/todo).
4. Só se passar: marque `Status: done`, registre em `PROGRESS.md`, faça commit (`NN: título`) e `git push` na branch `v1`.
5. Se o push falhar, avise e pare. Nunca use `--force`.

## Limites
- Nunca apague ou afrouxe teste para passar.
- Testes não acessam a internet. Não invente seletor, endpoint ou campo.
- Falta de acesso ou credencial: `Status: blocked (motivo)`, nunca `done`.
- Pare nos pontos com ✋. Sem segredos no Git.
