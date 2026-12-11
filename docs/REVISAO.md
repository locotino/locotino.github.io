# Revisão do código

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
