# Revisões do código

## Revisão 3 (quatro pontos de atenção da revisão 2)

| # | Problema | Correção |
|---|---|---|
| 1 | **Fire Ball:** cada vizinho atingido criava um anel de explosão no mesmo lugar (3 vizinhos = 3 anéis empilhados, mais opacos) | `applyFireBall` cria **um anel por tiro**, e nenhum quando não há vizinho. Só muda o visual; dano e alvos são os mesmos |
| 2 | **Bumerangue:** o ponto de saída dependia de `PASSIVE_FX.bumeranguePortLength`, que estava na seção *visual* do config. Mexer num número "de enfeite" mudava a simulação | `portLength` e `portWidth` foram para `BOOMERANG` (seção de efeitos das armas). `PASSIVE_FX` voltou a ser só visual |
| 3 | **Tempo fora da aba:** o `main.js` recuperava todo o tempo perdido. Horas de suspensão = milhões de passos de uma vez | Novo `js/clock.js`, testável no Node: recupera no máximo `SIMULATION.maxCatchUpSeconds` (10 min) e descarta o resto. Medido: 10 min de jogo levam ~0,4 a 0,6 s para simular |
| 4 | **Acessibilidade:** o cartão da loja era `role="button"` com um `<button>` de troca dentro | O cartão é um `<article>` com um **botão de verdade** (`.slot-main`) para comprar/melhorar; o botão de troca é **irmão** dele, não filho. Foco, Enter e Espaço funcionam nativamente. O mouse continua clicando no cartão inteiro (o clique sobe até o `<article>`). O foco aparece no cartão todo (`:has(.slot-main:focus-visible)`) e o teclado também abre os detalhes (`:focus-within`) |

**Conferência de que a jogabilidade não mudou:** a mesma partida de 10 minutos (sorteio fixo, 8 armas, melhorias e troca) dá resultado idêntico antes e depois das quatro correções: abates, ouro, onda, nível, XP e dano de cada arma.

**Testes:** 71 passando (eram 61). Novos: um anel só por tiro da Fire Ball; sem vizinhos, nenhum anel; o bumerangue nasce em `BOOMERANG.portLength`; seis testes do relógio; e um de acessibilidade (o `<article>` não finge ser botão, o botão de troca não fica dentro do principal, o clique no botão principal compra e melhora, e `aria-disabled` acompanha o dinheiro). O DOM falso dos testes agora registra atributos e tipo de elemento.

**Atenção ao subir:** o CSS novo usa `:has()` (Chrome/Edge 105+, Safari 15.4+, Firefox 121+). Em navegador mais antigo só deixa de aparecer o contorno de foco do cartão; tudo continua funcionando.

---

## Revisão 2 (passivas, chefe, ondas, áudio, Fire Ball, Sonic Wave)

### O que mudou na organização

| Antes | Depois |
|---|---|
| `renderer.js` com 742 linhas | `renderer.js` (35 linhas) + `js/render/` com 6 módulos por assunto: `common`, `tower`, `shots`, `enemies`, `ambient`, `overlay`. O código de desenho foi **movido, não reescrito** |
| `config.js` com seções fora de ordem, comentários que sobraram de versões antigas ("11 armas", "era +20% / +15%") e um comentário solto sobre passivas | 9 seções numeradas (jogador/torre, armas, passivas, efeitos, ondas, chefe, loja, mira, visual) com o cabeçalho explicando o que as ferramentas Python esperam do formato. **Os 34 valores exportados são idênticos** (conferido por script) |
| `weapons.js` com cadeia de `if` para cada arma | Tabela `FIRE_HANDLERS`; projétil base em `newProjectile`, usado pela flecha, GATLING, canhão, Fire Ball e bumerangue |
| `projectiles.js`: `updateShots` com dois blocos idênticos para Tesla e explosão e movimento misturado com colisão | `VISUAL_ONLY_TYPES`, `moveProjectile`, `findHitTarget`, `isOutsideArena` |
| `combat.js`: `killTarget` fazia cinco coisas | `payKill`, `removeFromField`, `releaseWeaponLocks`, `advanceWaveAfterKill` |
| `shop.js` repetia o sorteio da arma em comprar e trocar | `pickRandomWeapon` |
| `ui.js`: opção `details` sombreada por uma variável local `details` dentro de `createSlotView` | Opção renomeada para `showDetails`; `renderSlot` dividido em `renderRerollButton`, `weaponSummary`; `renderHud` em `renderStatus` e `renderTowerLevel` |
| `main.js` sem comentários sobre os dois laços | Seções comentadas (som, novo jogo, simulação, quadro) |
| `tower.js`: `NO_BARREL` recriado a cada quadro; o número `8` (nível máximo) escrito à mão no desenho | Constante de módulo e `WEAPON_SLOT_UPGRADE_MAX_LEVEL` |
| `stats.wavesCleared \|\| 0` | Removido (o estado já nasce com 0) |

### Testes: estavam quebrados

Ao abrir o projeto, `npm test` falhava em **todos** os arquivos de teste:

- `smoke.test.mjs` nem carregava: `advanceWave` era importado duas vezes (erro de sintaxe). Isso escondia **16 testes** que já estavam desatualizados depois dos rebalanceamentos.
- `browser-modules.test.mjs` usava um DOM falso **compartilhado** entre os testes: os cartões criados por um teste continuavam na lista do próximo e os cliques iam para o jogo errado. Agora cada teste começa com um DOM novo, e o clique do DOM falso "sobe" para os pais (assim o `stopPropagation` do botão de troca é testado de verdade).

Os testes desatualizados eram consequência das mudanças de balanceamento e de regras, não bugs do jogo: espaço custa R$ 1500 e não 100; as passivas têm `passivePerLevel` diferentes; a onda vencida paga R$ 200 e isso entra no ouro; o chefe ocupa 10 espaços em `aliveTargets`; a Sonic Wave no nível máximo volta; o bumerangue não some no último acerto, volta pela saída ao sul; a Fire Ball dispara a cada ~1,4 s. Cada teste foi ajustado para **ler o valor do `config.js`** em vez de repetir o número. O teste "duas cópias da mesma passiva somam o bônus" deixou de fazer sentido (cada passiva é única) e virou "o sorteio nunca repete uma arma".

Novo: `tests/render.test.mjs` percorre todos os desenhos com um canvas falso (as 9 armas de ataque, as 4 passivas, chefe, veneno, fogo e tela de fim de jogo).

Resultado: **61 testes, todos passando.**

### Pontos de atenção

Os quatro pontos desta revisão foram corrigidos na **Revisão 3** (acima). Ficam em aberto:

- **Marcas do canhão** continuam sem expirar (ver revisão 1).
- **`planilha-stats-armas.xlsx`** fica na raiz porque `tools/dps_table.py` grava lá. Dá para movê-la para `docs/` ajustando o script.

---

## Revisão 1 (primeira organização em módulos)

## O que foi organizado

| Antes | Depois |
|---|---|
| `game.js` com ~500 linhas e tudo dentro de uma função anônima (estado, ondas, armas, loja, dev, loop) | 12 módulos pequenos, cada um com uma responsabilidade (ver README) |
| `STATS_INICIAIS` era "constante" mas guardava o estado vivo (`gold`, `wave`, `kills`...) | `config.js` é imutável; todo estado vive em `state.js` e é criado por `createState()` |
| `WEAPONS` (configuração) era alterado durante o jogo (`w.on`, `slotLevel`...) | Cada partida cria cópias de runtime das armas; o config nunca muda (há teste para isso) |
| Lógica chamava `gameUI.refresh()` direto | Lógica só marca `state.dirty`; o `main.js` atualiza a interface |
| `ui.js` recebia ~20 parâmetros | Recebe só `game` e importa as constantes do `config.js` |
| Números mágicos espalhados (520, 0.18, 0.16, 0.42, 12, 0.12...) | Nomeados e documentados em `config.js` / `effects.js` |
| Textos mágicos `'Tempo esgotado'` / `'Alvos destruidos'` usados como código | `WAVE_END.TIMEOUT` / `WAVE_END.CLEARED` |
| `?v=38` em todos os imports | Removido (ver "Atenção" abaixo) |
| Botão Novo jogo recarregava a página e apagava uma chave de `localStorage` que ninguém grava | `game.reset()` recria o estado sem recarregar |
| Painel DEV visível para todo mundo | Só em `localhost` ou com `?dev` |
| `style.css` com variáveis e blocos repetidos | Reagrupado por seção; `--magic` junto das demais variáveis |
| `target` (um alvo "principal" copiado de `targets[0]`) mantido em paralelo | Removido; a UI usa `state.waveHp` |

## Problemas encontrados e corrigidos

1. **Cliques perdidos na loja.** `renderWeapons()` apagava e recriava todos os botões a cada morte. Se a morte acontecesse entre apertar e soltar o mouse, o clique não valia. Agora os elementos são criados uma vez e só têm texto/estado atualizado.
2. **Desempenho do desenho.** `getComputedStyle` era chamado dezenas de vezes por quadro. Agora as cores são lidas uma vez (e relidas se o tema do sistema mudar).
3. **Desempenho da interface.** O DPS filtrava listas e fazia `getElementById` para todas as armas, 60 vezes por segundo; agora atualiza 4 vezes por segundo. A interface também não modifica mais dados do jogo (antes ela podava o `damageLog`).
4. **Recompensa em dobro (risco).** `damageTarget` podia, em teoria, matar o mesmo alvo duas vezes e pagar duas vezes. Agora ignora alvos que já saíram da lista.
5. **Textos colados no cartão da arma.** Os `<span>` eram inline, então "Rápida e precisa" e "Dano +10%" apareciam na mesma linha, sem espaço. Agora cada informação ocupa uma linha.
6. **Código morto:** `localStorage.removeItem('stacktower_v2')`, `STATS_INICIAIS.cool/angle`, `s.sourceWeapon`, a variável `wave` duplicada de `STATS_INICIAIS.wave`.

## Comportamento preservado

A simulação foi portada sem mudar regras (ordem do `update`, mira, veneno, marcas, Tesla com "todos os alvos" no nível máximo, combo da arma de fogo, etc.). Os testes cobrem cada arma no nível 0 e no máximo, a economia, a troca de ondas e o fim de jogo.

## Atenção / decisões suas

- **Cache:** sem o `?v=38`, o GitHub Pages pode servir arquivos antigos por alguns minutos após um deploy. Se isso incomodar, use um único `?v=` no `<script>` do `index.html` e mantenha os imports internos sem versão (versionar só alguns arquivos cria cópias duplicadas do mesmo módulo e quebra o estado compartilhado).
- **Marcas do canhão nunca expiram.** Se nenhum alvo passar por elas, ficam para sempre (e persistem entre ondas). Hoje isso é raro porque todos orbitam no mesmo raio, mas vale um tempo de vida se quiser.
- **Bumerangue só acerta o alvo original.** Se esse alvo morrer, ele volta sem acertar ninguém.
- **Mortes iguais a `0` de HP:** a vida dos alvos usa `Math.round`, então nunca há vida fracionária, mas o dano mínimo é sempre 1 (inclusive no veneno).
- **Ideias seguintes:** salvar a partida (`localStorage`), pausa, e mover texto da interface para um único arquivo para facilitar traduzir.
