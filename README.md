# STACK TOWER

Jogo de torre automática: compre espaços para sortear armas, melhore cada uma e sobreviva às ondas de alvos que orbitam a torre.

## Como rodar

Os arquivos usam módulos ES (`import`), então **não funcionam abrindo o `index.html` com duplo clique** (o navegador bloqueia módulos em `file://`). Use um servidor local:

```bash
npm start          # ou: python3 -m http.server 8000
# abra http://localhost:8000
```

No GitHub Pages funciona normalmente.

## Modo DEV

O painel DEV (equipar arma grátis, +R$ 100.000, +100 de vida nos alvos) só aparece em `localhost` ou com `?dev` na URL, por exemplo `https://seu-usuario.github.io/?dev`.

## Estrutura

```
index.html        estrutura da página
style.css         aparência
js/
  main.js         ponto de entrada: monta tudo e roda o loop
  config.js       TODOS os números de balanceamento (só dados)
  state.js        criação do estado da partida
  game.js         simulação (update) e ações; não toca no DOM
  enemies.js      criação de inimigos e movimento orbital
  waves.js        troca de ondas
  combat.js       dano, mortes e recompensas
  targeting.js    escolha de alvo e mira com antecipação
  weapons.js      torre: giro, recarga e disparo (inclui Tesla)
  projectiles.js  movimento e colisão dos projéteis
  effects.js      efeitos: marcas do canhão, veneno da flecha, combo da arma de fogo
  shop.js         comprar e melhorar espaços de armas
  progression.js  nível e experiência da torre (dano base e curva de XP)
  stats.js        valores derivados (dano das armas, cadência, custos, DPS)
  passives.js     bônus das armas passivas (ouro, dano e cadência)
  ui.js           HUD e loja (HTML)
  renderer.js     desenho no canvas
  dev.js          ferramentas de teste
tests/            testes automáticos (rodam no Node, sem navegador)
tools/            balance_sim.py e check_config.py (Python, leem o config.js)
docs/             revisão do código e análise de balanceamento
```

Regra de ouro: **`game.js` e os módulos de lógica não conhecem o DOM**; `ui.js` e `renderer.js` só **leem** `game.state`. Quando algo importante muda, a lógica marca `state.dirty = true` e o `main.js` manda a interface se atualizar.

Quando a aba fica oculta, a simulação continua em um temporizador independente da renderização. O navegador ou o sistema operacional ainda pode suspender páginas em segundo plano; nesse caso, o jogo recupera o tempo decorrido quando a aba volta a ficar ativa.

## Fórmula de dano

```
dano base da torre  = TOWER.baseDamage + TOWER.damageIncrement × (nível - 1) × nível / 2
dano da arma        = dano da torre × (1 + bônus do Núcleo) × damagePercent/100 × (1 + melhorias × damagePerLevel)
cadência da arma    = INITIAL_STATS.rate × rate × (1 + melhorias × ratePerLevel) × (1 + bônus do Ventilador)
ouro por abate      = MONEY_PER_KILL × (1 + bônus da Mineração)
XP para o próximo nível = round(TOWER_XP.firstLevel × TOWER_XP.growth ^ (nível - 1))
vida do alvo        = ENEMY.baseHp × (1 + ENEMY.hpGrowthLinearPerWave × (onda - 1)) × (1 + ENEMY.hpGrowthPerWave) ^ (onda - 1)
```

O incremento é acumulado: a torre começa com 50 de dano e recebe +2, +4, +6... por nível.
Cada alvo destruído dá `TOWER_XP.perKill` de XP. A vida dos alvos soma uma parte **linear**
(+15% por onda, constante) e uma **composta** leve (+2% por onda, por cima da linear).
Tudo fica em `js/config.js`:

- Para deixar **todas** as armas mais fortes (ou mais fracas): mude `TOWER.baseDamage` / `TOWER.damageIncrement`.
- Para mexer em **uma** arma: mude só o `damagePercent` dela (300 = 3× o dano da torre).
- Para subir de nível mais rápido ou mais devagar: `TOWER_XP`.
- Para os alvos ficarem mais duros: `ENEMY.baseHp`, `hpGrowthLinearPerWave` (começo da partida) ou `hpGrowthPerWave` (fim da partida).

Para ver o efeito de qualquer mudança sem abrir o navegador:

```bash
python tools/balance_sim.py                        # DPS, tempo para matar e custo das melhorias
python tools/balance_sim.py --sim --segundos 1200  # partida simulada (torre automática)
```

## Fire Ball (antiga arma "Raio")

O id interno continua `raio` (desenho, mira e simulador dependem dele); o nome no jogo é
**Fire Ball**. Ao acertar, o tiro faz duas coisas além do dano normal:

- **Explosão:** quem estiver a até **70 px** do alvo leva **50%** do dano do tiro (o alvo
  principal não leva de novo — ele já levou o tiro inteiro).
- **Marca de fogo:** o alvo fica com um **triângulo vermelho** acima do corpo e o núcleo
  avermelhado, e queima **25% do dano do tiro por segundo** (+2 pontos percentuais por
  melhoria) durante **3 s**. O fogo dá dano em pulsos de 0,5 s.
- **Não acumula:** acertar de novo **só reinicia o tempo** e atualiza a força do queimado —
  nunca soma duas queimaduras.

Tudo em `FIREBALL` no `js/config.js`; a lógica em `applyFireBall` e `processFireBurn`
(`js/effects.js`), chamados pelo impacto do projétil e pelo laço principal.

## Layout da tela

A arena é um canvas de **960 × 520** (antes 800 × 450) e os **8 espaços de arma ficam em uma linha
só embaixo dela** (`repeat(8, minmax(0,1fr))` no `style.css`), com cartões mais estreitos. A órbita
dos alvos acompanha o canvas maior (`orbitRadius: 205` em `js/config.js`) e ainda sobra folga para
o corpo do chefe. Em telas estreitas a linha cai para 4 colunas (até 900 px) e 2 colunas (até 600 px).

## Prêmio por onda vencida

**Limpar a onda antes do tempo acabar paga R$ 200** (`WAVE_CLEAR_REWARD` no `js/config.js`).
Só a vitória paga: onda que termina por tempo esgotado ou por limite de abates não dá prêmio.
O valor aparece no aviso flutuante ("Onda N vencida! +R$ 200") e o total de ondas vencidas
fica em `stats.wavesCleared`. O simulador (`tools/balance_sim.py`) também paga o prêmio.

## Trocas de arma

Cada partida começa com **3 trocas** (`WEAPON_REROLLS` no `js/config.js`). Com uma arma equipada,
o cartão mostra o botão **"🔄 Trocar arma (3/3)"** (aparece no hover, como o resto dos detalhes):

- gasta uma troca, **não custa ouro**, e não mexe no nível da torre;
- o sorteio é entre **todas as armas ainda não equipadas, inclusive a que está saindo**, então
  pode cair a mesma arma de novo — e aí ela volta no nível 0;
- a arma que sai volta ao sorteio e pode aparecer em outro espaço depois;
- sem trocas sobrando o botão desaparece, e o HUD mostra `Trocas de arma: N/3`.

A lógica é `rerollWeaponSlot` em `js/shop.js`; o estado (`weaponRerolls`) zera em cada novo jogo.

## Som

O efeito de morte de alvo está em `assets/audio/morte-alvo.m4a` (gravação do próprio autor,
1,4 s). `js/combat.js` só **enfileira** `'morteAlvo'` em `state.sounds`; quem toca é
`js/audio.js`, chamado pelo laço principal em `js/main.js`. Por isso a simulação continua
testável sem DOM e o som nunca atrasa a partida.

- O navegador só libera áudio depois de um gesto: o primeiro clique ou tecla da página
  destrava os sons (antes disso, nada toca).
- No máximo 8 sons por segundo, para o canhão matando vários alvos num quadro só não estourar.
- O botão "Som: ligado/desligado" da barra lateral grava a escolha em `localStorage`.

## Chefe (BOSS)

A cada **5 ondas** (5, 10, 15...) nasce um alvo especial, depois dos comuns:

| | comum | chefe |
|---|---|---|
| Vida | vida da onda | **×12** |
| Corpo | raio 20 | **×2,2** (44) |
| Velocidade | base | **×0,5** |
| Ouro ao morrer | 15 (× passivas) | **×8** |
| XP | 15 | **×5** |
| Espaços de alvos vivos | 1 | **10** |

"Alvos vivos" no HUD passou a contar **espaços**: o chefe ocupa 10 dos 40. Por isso uma onda
com chefe pode encerrar a partida se houver 31 comuns vivos junto com ele. Tudo fica em `BOSS`
no `js/config.js`; `isBossWave` e `liveSlotsUsed` estão em `js/enemies.js`.

## Armas passivas

Além das armas que atiram, existem três **passivas**: não têm cano, não miram e não causam dano.
Elas ficam na mesma pool da loja e dão suporte à torre e às outras armas:

| Passiva | Efeito | Nível 0 | Cada melhoria |
|---|---|---|---|
| Mineração | mais ouro por alvo destruído | +20% | +15% |
| Núcleo | mais dano na torre (todas as armas herdam) | +15% | +12% |
| Ventilador | mais cadência nas outras armas | +10% | +10% |

```
bônus de uma passiva = PASSIVE[efeito] + nível da melhoria × passivePerLevel
```

Os valores ficam em `PASSIVE` e em cada linha de `WEAPONS` com `passive: true`. O bônus é sempre
calculado a partir do estado (`js/passives.js`), então comprar ou melhorar uma passiva já muda o
jogo no quadro seguinte. Se a mesma passiva cair em dois espaços, os bônus se somam.

Como são 10 armas e só 8 espaços (`WEAPON_SLOT_COUNT`), cada partida sorteia um subconjunto: não
dá para ter tudo. Para criar uma passiva nova, acrescente `passive: true`, `effect` e
`passivePerLevel` na arma em `WEAPONS`, some o valor base em `PASSIVE` e use o `effect` em
`js/passives.js`.

## Como adicionar uma arma

1. Em `js/config.js`, acrescente uma linha em `WEAPONS` (id, nome, `damagePercent`, cadência, velocidade...).
   Para uma passiva, use `passive: true`, `effect` e `passivePerLevel` em vez dos campos de tiro.
2. Cor do cano e do projétil: `BARREL_COLORS` e `SHOT_DRAWERS` em `js/renderer.js`.
3. Se tiver comportamento próprio: um efeito em `effects.js` e/ou um caso em `weapons.js` / `projectiles.js`.
4. Texto extra no cartão da arma: `SPECIAL_STATS` em `js/ui.js`.
5. Rode `npm test` (os testes percorrem todas as armas de `WEAPONS` automaticamente).

## Testes

```bash
npm test
```
