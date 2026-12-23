# Caram3l0 v1: arquitetura e plano de implementação

Documento de referência para o Claude Code. Acompanha o `schema.sql` e os tickets em `.scratch/caramelo-v1/issues/`.
Onde README, `devplan.md` ou `specs/` divergirem, vale este. **A ordem de execução e os portões são os dos tickets**; as etapas da seção 3 são o detalhamento dos testes.

## 0. Regras de execução

1. Execute as etapas em ordem. Só avance quando `npm run gate -- N` passar (todos os testes das etapas 0 a N, sem `skip` nem `todo`).
2. Escreva os testes de cada etapa **antes** do código e confirme que falham pelo motivo esperado.
3. Nunca apague, pule ou afrouxe um teste para passar. Se o teste estiver errado, explique em `PROGRESS.md` antes de mudá-lo.
4. Testes automáticos não acessam a internet: use fixtures e um servidor HTTP local.
5. Verificações reais (`smoke`) ficam separadas. Se faltar acesso ou credencial, marque a etapa como `BLOQUEADA (motivo)`, nunca como aprovada. Pode seguir em etapas que não dependam dela, registrando isso.
6. Não invente seletor, endpoint ou campo de fonte. Só use o que foi observado em resposta real salva.
7. Ao fim de cada etapa: registre em `PROGRESS.md` o comando, o resultado e as pendências, e faça um commit.
8. Pare e peça aprovação humana nos pontos marcados com ✋.
9. Nenhum segredo no repositório. Use `.env` (ignorado pelo Git) e mantenha `.env.example`.

Se já houver código no repositório, leia-o antes, e reaproveite o que passar nos testes. Não apague trabalho existente sem perguntar.

## 1. Escopo

**Dentro:** coleta de 2 a 3 fontes, deduplicação, curadoria por CLI, lembretes, alertas no Discord, `opportunities.json` para o site, execução agendada em VPS com backup.

**Fora:** WhatsApp, painel web, OCR, extração automática de orçamento e categorias, o site em si.

## 2. Arquitetura

```
ingest (6h)        remind (1x/dia)      dispatch (5 min)
 coletores           encerrar/lembrar     eventos -> Discord
     |                      |                     |
     +----------------- SQLite (WAL) -------------+
                            |
                 CLI de curadoria -> opportunities.json
```

**Stack:** Node.js 24 LTS, TypeScript estrito (ESM, ADR-001), `better-sqlite3`, `cheerio`, `pdfjs-dist`, Vitest, `fetch` nativo. Puppeteer só se uma fonte comprovadamente exigir. Sem ORM e sem framework.

```
src/
  db/          conexão, migrações, repositórios
  http/        cliente com timeout e limites
  collectors/  um arquivo por fonte
  normalizer/  texto, URL, datas, chaves
  validator/
  storage/     ingestão e deduplicação
  notifier/
  cli/         ingest, remind, dispatch, curate, export
migrations/001_init.sql
test/  stage-N/  fixtures/
scripts/gate.js
```

`001_init.sql` é o `schema.sql` sem os três `PRAGMA`. Eles vão para a função única de conexão (`journal_mode` não muda dentro de transação).

### 2.1 Contrato do coletor

```js
export const collector: Collector = {
  id: 'jpcultura',
  strategy: 'api',                 // api | rss | html | browser
  async collect({ source, http, log }) {
    return { items: [], warnings: [] };
  },
};
// item: { sourceItemKey, sourceUrl, title, agency?, editalNumber?, year?,
//         publishedAt?, deadlineRaw?, documentUrls: [], rawText?, metadata: {} }
```

O coletor não escreve no banco e não notifica. Falha total lança erro; falha em um item vira `warning`, e a execução fica `partial`.

### 2.2 Regras de domínio

**Datas**
- Gravar em UTC. Data sem hora significa 23:59:59 em `America/Fortaleza` (ex.: `30/01/2027` -> `2027-01-31T02:59:59Z`).
- Data ambígua ou ilegível: `deadline_type='unknown'` e uma flag. Nunca chutar.

**Validação** (define flags, não descarta)
- Item novo sempre entra em `revisar`, com `review_flags` (`sem_documento`, `sem_prazo`, `prazo_vencido`, `possivel_duplicata`).
- Só a curadoria publica ou rejeita. Item rejeitado que for coletado de novo continua rejeitado.

**Deduplicação**, nesta ordem:
1. `(source_id, sourceItemKey)` já existe: é o mesmo item.
2. Mesma `canonical_key` (`orgao|numero|ano`, normalizados), mesma URL de documento normalizada ou mesmo `sha256` de edital principal: liga ao registro existente.
3. Título parecido (Jaccard >= 0,6), mesmo órgão e prazos a até 3 dias: novo registro com `possible_duplicate_of`. Nunca fundir sozinho.

**Mudanças em publicado:** o coletor não sobrescreve. Grava o diff em `pending_changes` e liga `pending_update_review`. A aprovação aplica o diff e cria o evento na mesma transação. Mesmo `text_hash` com binário diferente não é mudança. Sem texto extraído, vai para revisão.

**Eventos (`dedup_key`)**
- `opp:ID:novo`, `opp:ID:cancelado`
- `opp:ID:prorrogado:PRAZO`, `opp:ID:suspenso:DATA`, `opp:ID:retificado:SHA256`
- `opp:ID:lembrete_7d:PRAZO`, `opp:ID:lembrete_1d:PRAZO`

**Encerramento:** prazo passado, tipo `fixed` ou `multiphase` e sem alteração pendente vira `encerrado`. Prorrogação aprovada reabre.

**Envio**
- Cria `pending` em `notifications_log` antes do POST; `sent` só após 2xx; no máximo 3 tentativas, depois `failed`.
- HTTP 429: respeitar `retry_after`, sem contar tentativa.
- Antes de enviar, reconferir o edital. Evento obsoleto (cancelado, vencido, prazo mudou) vira `failed` com `last_error='obsoleto'`. O evento `cancelado` é enviado normalmente.
- Usar `allowed_mentions: { parse: [] }` e limitar a mensagem a 2000 caracteres.
- A entrega é *at-least-once*: uma repetição rara após queda é aceita.

**Segurança:** todo conteúdo raspado é não confiável. HTTP(S) apenas, bloquear IPs privados (inclusive após redirecionamento), timeout de 15 s, limite de 20 MB por arquivo, SQL sempre parametrizado.

**Educação com as fontes:** respeitar `robots.txt` e termos, User-Agent com contato, uma requisição por vez por site, pausa de pelo menos 1 s.

## 3. Etapas e portões

Cada linha de "Testes" é no mínimo um caso automatizado.

### Etapa 0: fundação
Fazer: `package.json`, estrutura, `scripts/gate.js`, `CLAUDE.md` (resumo da seção 0), `.env.example`, CI que roda o maior portão aprovado.
Testes:
- `gate` falha com um teste que falha, com `skip`, com `todo` e com pasta de etapa vazia.
- Configuração ausente gera erro claro, sem imprimir segredos.

### Etapa 1: banco
Fazer: conexão, migrador, repositórios.
Testes:
- Migrar duas vezes não altera nada.
- Toda conexão tem `foreign_keys=1` e `busy_timeout=5000`; o banco está em WAL.
- `CHECK`, chaves estrangeiras e unicidades rejeitam dados inválidos.
- Gatilhos atualizam `updated_at` e `pending_since`.
- `due_reminders`: dentro e fora da janela, vencido, pendente, não publicado.
- Duas conexões escrevendo não geram `SQLITE_BUSY` em uma disputa curta.

### Etapa 2: normalização e validação
Fazer: funções puras de texto, URL, datas, chave canônica e flags.
Testes (em tabela):
- Formatos `30/01/2027`, `30 de janeiro de 2027`, com hora, inválidos (`31/02`) e ambíguos.
- URL: remove rastreamento e fragmento, preserva parâmetros que identificam o item.
- `Edital nº 008/2025` e `EDITAL 8/2025` geram a mesma chave; faltando um componente, a chave é `NULL`.

### Etapa 3: reconhecimento das fontes ✋
Fazer: para JP Cultura, Funjope e SECULT-PB, conferir `robots.txt`, API, RSS e HTML. Salvar respostas reais em `test/fixtures/<fonte>/` e escrever `docs/fontes.md` (URL, estratégia, campos disponíveis, campos ausentes, data da coleta).
Ponto de partida a verificar, não a presumir: o JP Cultura publica arquivos em `/files/opportunity/<id>/`, padrão do Mapas Culturais, que tem API.
Testes:
- Cada fonte escolhida tem fixture não vazia e que não é página de erro ou bloqueio.
- Fixtures não contêm dados pessoais desnecessários nem segredos.

✋ Humano confirma quais fontes entram.

### Etapa 4: cliente HTTP e coletores
Fazer: cliente HTTP e um coletor por vez, começando pela fonte mais estruturada.
Testes (por coletor):
- Fixture produz itens com valores exatos, conferidos à mão em pelo menos 3 itens.
- Estrutura alterada gera erro, não "zero itens" com sucesso. Lista vazia legítima é aceita.
- Paginação e item malformado.
- Cliente: timeout, 404, 500, arquivo grande demais, redirecionamento para IP privado (o servidor local de teste é liberado por injeção explícita).

Smoke: `npm run smoke -- <fonte>` faz uma coleta real sem gravar e mostra os itens. ✋ Humano compara 5 itens com o site.

### Etapa 5: ingestão e deduplicação
Fazer: `storage`, download e texto de PDF, registro em `scraper_runs`, comando `ingest`.
Testes:
- Rodar a mesma coleta duas vezes não cria nada novo.
- Mesmo edital em duas fontes: um registro, duas origens.
- Caso heurístico: dois registros ligados, sem fusão.
- Prazo alterado em publicado: valor no ar intacto, diff pendente, nenhum evento.
- PDF reexportado com mesmo texto: sem pendência.
- Rejeitado não volta.
- Um coletor que lança erro não impede os outros.
- Falha no meio de um item não deixa registro pela metade.

### Etapa 6: curadoria e exportação
Fazer: `curate list|show|approve|reject|edit|merge|cancel|suspend|apply-update|discard-update` e `export`.
Testes:
- Aprovar cria exatamente um evento `novo`; aprovar de novo não duplica; aprovar vencido não cria evento.
- Fusão move origens e documentos, inclusive repetidos, em uma transação.
- `apply-update` aplica o diff e cria o evento certo; `discard-update` não cria.
- JSON contém só publicados, tem formato validado e é gravado de forma atômica.

### Etapa 7: lembretes e Discord
Fazer: comandos `remind` e `dispatch`, mensagens.
Testes (relógio e Discord falsos):
- Lembretes de 7 e 1 dia saem uma vez; execução perdida é recuperada.
- Encerramento e reabertura conforme 2.2.
- 2xx, 500 três vezes, 429, evento obsoleto e queda entre POST e gravação.
- Título com `@everyone` não menciona ninguém; mensagem longa é cortada.
- Dois `dispatch` simultâneos não enviam em dobro (usar `flock`).

A view `due_reminders` usa o relógio do SQLite: nos testes, crie prazos relativos a agora, ou troque-a por consulta com o instante como parâmetro (em nova migração).

Smoke ✋: envio para um webhook de **teste**.

### Etapa 8: saúde e operação
Fazer: alerta aos mantenedores, units do `systemd` (ou `cron` + `flock`), backup, `docs/operacao.md`.
Testes:
- Alerta na 3ª falha seguida, ou queda para zero, uma vez por incidente.
- Backup com `.backup`, restaurado em arquivo novo, passa em `PRAGMA integrity_check` e mantém as contagens.
- Ponta a ponta local: fixtures -> ingest -> approve -> export -> remind -> dispatch falso; repetir não gera duplicatas.

✋ Implantação no VPS e webhook de produção só com aprovação. Depois, 7 dias em canal de teste, conferindo diariamente execuções e itens perdidos contra os sites.

## 4. O que depende de pessoas

| Item | Necessário na etapa |
| --- | --- |
| Acesso de rede às fontes | 3 e 4 |
| Confirmação das fontes e conferência dos itens | 3 e 4 |
| Webhooks de teste (editais e mantenedores) | 7 e 8 |
| VPS, destino do backup, webhooks de produção | 8 |
| Quem faz a curadoria e onde o site lê o JSON | 8 |

## 5. Pronto significa

Todos os portões passam do zero em um clone limpo, os smokes foram conferidos por uma pessoa, a restauração do backup foi testada e os 7 dias de observação terminaram sem perda ou duplicação não explicada. Testes aprovados mostram que os casos previstos funcionam; só a observação real mostra se as fontes continuam sendo lidas corretamente.
