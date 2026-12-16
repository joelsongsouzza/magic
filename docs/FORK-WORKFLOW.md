# Como subir mudanças sem o CI quebrar

Este repositório é um fork do Phase (`phase-rs/phase`) com regras próprias. O CI
herdado do Phase tem 30+ jobs, e quase toda quebra vem de um destes três motivos:

1. Os hooks do git estavam **desligados** em sessões novas (nuvem, Codex, máquina nova).
2. Uma regra sua mudou um padrão e algum teste do Phase ainda esperava o antigo.
3. A sincronização com o Phase trouxe centenas de arquivos de uma vez.

Os três têm remédio abaixo.

## 1. Antes de subir (todo PR)

Rode estes passos, **nesta ordem**, na pasta do projeto:

1. Garanta que os hooks estão ligados (só precisa uma vez por clone; sessões do
   Claude fazem isso sozinhas):

   ```bash
   scripts/ensure-git-hooks.sh
   ```

2. Se você alterou o **padrão de alguma coisa** (preferência, configuração, formato
   de dado), descubra quais testes dependem dela. Troque `nomeDoPadrao` pelo nome
   real (exemplo: `fullCardArtCrop`):

   ```bash
   scripts/find-dependents.sh nomeDoPadrao
   ```

   Abra cada teste de `client/e2e` que aparecer e confira se ele continua válido
   com o novo padrão. Se não, ajuste o **teste** para ligar/desligar a opção
   explicitamente, em vez de mexer na sua regra.

3. Rode as checagens baratas do que você mudou (formatação, tipos, lint e testes
   unitários relacionados):

   ```bash
   scripts/preflight.sh
   ```

4. Faça o commit. Em máquina nova, o gate `CR citation anchors` exige o `gawk`
   (`sudo apt-get install -y gawk`; as sessões do Claude instalam sozinhas). O hook `pre-commit` repete formatação e tipos nos arquivos que
   você mudou. Para pular em emergência: `SKIP_FAST_CHECKS=1 git commit ...`.

5. Suba a branch. O hook `pre-push` agora roda **só o que o envio mudou**
   (Rust só se mexeu em Rust/Cargo/dados; client só se mexeu no `client/`). Para
   forçar tudo: `FULL_PREPUSH=1 git push`. Depois, **espere o CI**. Depois veja o que falhou:

   ```bash
   scripts/preflight.sh --ci
   ```

   Só diga que está pronto quando essa lista vier vazia e os jobs terminarem.

O que só o CI consegue verificar: os testes de navegador (`client/e2e`, precisam do
motor compilado em WASM), os testes Rust em 5 partes, o clippy e o coverage-gate.

## 2. Regra de ouro: mudou um padrão, procure quem depende dele

Foi assim que quebrou o teste `p2pDraftFoil`: o padrão `fullCardArtCrop` virou
`true`, mas o teste só fornecia a imagem do tipo `normal`. O script
`scripts/find-dependents.sh` existe exatamente para achar isso **antes** do CI.

## 3. Sincronizar com o Phase em pedaços pequenos

Merge de 1.900 arquivos de uma vez mistura os erros do Phase com os seus e vira
caça ao tesouro. Faça assim:

1. Uma vez só, registre o Phase como `upstream`:

   ```bash
   git remote add upstream https://github.com/phase-rs/phase.git
   ```

2. A cada **1 semana** (no máximo), traga as novidades:

   ```bash
   git fetch upstream
   git checkout -b sync/phase-$(date +%Y-%m-%d) origin/main
   git merge upstream/main
   ```

3. Se `git diff --stat origin/main upstream/main | tail -1` mostrar **mais de 300
   arquivos**, não faça o merge inteiro. Escolha um commit do meio do caminho e
   faça o merge dele (`git merge <hash-do-commit>`), repetindo até chegar no fim,
   um PR por etapa.

4. Resolva os conflitos, rode `scripts/preflight.sh`, suba e espere o CI **antes**
   de começar a próxima etapa.

5. Se um teste do Phase quebrar por causa de uma regra sua, corrija o **teste**
   (como no `p2pDraftFoil`), nunca o código do Phase, para o próximo merge não
   dar conflito.

## 4. Regras próprias deste fork (confira ao sincronizar)

Estas são as áreas onde o fork difere do Phase. Depois de cada sincronização, rode
`scripts/find-dependents.sh` com o nome de cada uma:

| Regra | Onde mora | Nome para buscar |
|-------|-----------|------------------|
| Embaralhamento balanceado (5 magias + 2 terrenos, sem 3 iguais seguidos) | `crates/engine/src/game/balanced_shuffle.rs`, preferência `shuffleMode` | `shuffleMode` |
| Arte recortada nas cartas da mão e do campo | preferência `fullCardArtCrop` em `preferencesStore.ts` | `fullCardArtCrop` |
| Jumpstart | `crates/engine/src/game/jumpstart.rs`, `JumpstartPage.tsx` | `jumpstart` |
| Campanha | `client/src/pages/Campaign*`, `docs/CAMPANHA_*.md` | `campaign` |
| Filtros da coleção (CMC, tipo, cor, P/T) | `cardFactsSync` em `scryfall.ts` | `cardFactsSync` |

Ao criar uma regra nova, **acrescente uma linha nesta tabela**.
