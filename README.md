# STACK TOWER

Jogo de torre automática: compre espaços para sortear armas, melhore cada uma e sobreviva às ondas de alvos que orbitam a torre. A partida termina após derrotar todos os inimigos da onda 100.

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
  main.js         ponto de entrada: monta tudo e roda os laços (simulação e quadro)
  config.js       TODOS os números de balanceamento (só dados, organizado em 9 seções)
  state.js        criação do estado da partida
  game.js         simulação (update) e ações; não toca no DOM
  enemies.js      criação de inimigos, fila de aparição e movimento orbital
  waves.js        troca de ondas e prêmio de onda vencida
  combat.js       dano, mortes e recompensas
  targeting.js    escolha de alvo e mira com antecipação
  weapons.js      torre: giro, recarga e disparo de cada arma (tabela FIRE_HANDLERS)
  projectiles.js  movimento e colisão dos projéteis
  effects.js      efeitos: marcas do canhão, veneno da flecha, Fire Ball e combo da GATLING GUN
  shop.js         comprar, melhorar e trocar armas
  progression.js  nível e experiência da torre (dano base e curva de XP)
  stats.js        valores derivados (dano das armas, cadência, custos, DPS)
  passives.js     bônus das armas passivas (ouro, dano e cadência)
  ui.js           HUD e loja (HTML)
  renderer.js     desenho no canvas (monta a cena chamando js/render/*)
  render/         desenho por assunto: common, tower, shots, enemies, ambient, overlay
  audio.js        sons (a simulação só enfileira; o main.js toca)
  clock.js        relógio da simulação: passos fixos e limite de tempo recuperado
  dev.js          ferramentas de teste
tests/            testes automáticos (rodam no Node, sem navegador; ver abaixo)
tools/            balance_sim.py e check_config.py (Python, leem o config.js)
docs/             revisão do código e análise de balanceamento
```

Regra de ouro: **`game.js` e os módulos de lógica não conhecem o DOM**; `ui.js` e `renderer.js` só **leem** `game.state`. Quando algo importante muda, a lógica marca `state.dirty = true` e o `main.js` manda a interface se atualizar.

Quando a aba fica oculta, a simulação continua em um temporizador independente da renderização. O navegador ou o sistema operacional ainda pode suspender páginas em segundo plano; nesse caso, o jogo recupera o tempo decorrido quando a aba volta a ficar ativa.

## Fórmula de dano

```
dano base da torre  = TOWER.baseDamage + TOWER.damageIncrement × (nível - 1) × nível / 2
dano da arma        = dano da torre × (1 + bônus do Núcleo) × fator de classe × damagePercent/100 × (1 + melhorias × damagePerLevel)
fator de classe     = summon: (1 + Arise) × (1 − Ventilador); ativa: (1 − Arise) × (1 − Ventilador)
cadência da arma    = INITIAL_STATS.rate × rate × (1 + melhorias × ratePerLevel) × (1 + bônus do Ventilador, só em ativa)
ouro por abate      = MONEY_PER_KILL × (1 + bônus da Mineração)
XP para o próximo nível = round(TOWER_XP.firstLevel × TOWER_XP.growth ^ (nível - 1))
XP por abate       = round(TOWER_XP.perKill + TOWER_XP.waveGrowthAmount × ((onda - 1) / 100) ^ 4)
vida do alvo comum  = ENEMY.baseHp + ENEMY.hpGrowthAmount × ((onda - 1) / 100) ^ 4
vida do chefe       = BOSS.baseHp + ENEMY.hpGrowthAmount × ((onda - 1) / 100) ^ 4
```

O incremento é acumulado: a torre começa com 50 de dano e recebe +2, +4, +6... por nível.
Cada abate dá XP crescente conforme a onda; chefes mantêm o multiplicador de XP. A torre chega
no máximo nível 200, e o XP excedente é descartado nesse nível. A vida cresce com uma curva
quartica em `i`, onde `i = onda - 1`, até a onda 100.
Tudo fica em `js/config.js`:

- Para deixar **todas** as armas mais fortes (ou mais fracas): mude `TOWER.baseDamage` / `TOWER.damageIncrement`.
- Para mexer em **uma** arma: mude só o `damagePercent` dela (300 = 3× o dano da torre).
- Para subir de nível mais rápido ou mais devagar: `TOWER_XP`.
- Para os alvos ficarem mais duros: `ENEMY.baseHp`, `ENEMY.hpGrowthAmount` ou `BOSS.baseHp`.

Para ver o efeito de qualquer mudança sem abrir o navegador:

```bash
python tools/balance_sim.py                        # DPS, tempo para matar e custo das melhorias
python tools/balance_sim.py --sim --segundos 1200  # partida simulada (torre automática)
```

## Bumerangue: saída fixa ao sul

O Bumerangue não sai mais do meio da torre: ele tem uma **saída fixa ao sul**, um cano preto
ligado ao núcleo, com uma boca oval escura no fim e um anel de energia que pulsa de leve.
O bumerangue nasce nessa boca, e quando ele já usou todos os acertos **volta para ela** e
some ali (antes ele simplesmente desaparecia no meio do voo). Medidas em `BOOMERANG`
(`portLength`, `portWidth`), usadas pelo desenho e pela lógica: `portLength` é **regra de jogo**
(define de onde o bumerangue sai), por isso fica junto das regras do bumerangue e não na seção visual.

## Efeitos visuais das passivas

As passivas não atiram, então ganharam efeitos **bem sutis** no cenário (nada que dispute
atenção com alvos e tiros). Números em `PASSIVE_FX` (`js/config.js`):

- **Ventilador — brisa:** a cada 4 s uma brisa atravessa a tela em 6 s, com 7 linhas curvas
  em alturas e velocidades diferentes, aparecendo e sumindo nas pontas (opacidade 0.22).
  As posições saem do `gameTime`, sem estado guardado: nada para sincronizar.
- **Mineração — moeda no topo:** o topo da torre ganha uma moeda de ouro (`--gold`), com
  aro interno, cifrão e um brilho que gira dentro dela a cada 4,5 s. Cresce um pouco com o
  nível da passiva e fica acima do núcleo (abaixo do mastro da Tesla, se os dois estiverem
  equipados).
- **Núcleo — chão brilhando:** um brilho radial na cor do tema (`--magic`) em volta da torre,
  respirando a cada 3,2 s, com uma linha fina marcando o alcance. Fica desenhado embaixo de
  tudo, então não atrapalha a leitura dos alvos. Cresce um pouco com o nível da passiva.

## Flecha: balestra no meio da torre

A Flecha não usa mais um cano liso: ela é uma **pequena balestra** no **meio** da torre, que
gira no próprio eixo (o desenho é centrado em 0,0, então o giro é perfeito). É **verde**
(`--crossbow` na coronha, `--crossbow-light` no arco e na flecha), com arco curvado na frente
(`armLength`), corda puxada em V e flecha na canaleta.

As outras armas também mudaram de lugar: os canos agora **saem da borda do núcleo**
(`TOWER_CORE_RADIUS * 0.35`), em vez de nascerem no centro. Antes eles se empilhavam em cima
do centro da torre quando várias armas estavam equipadas; agora cada cano aponta para fora e
a balestra fica livre no meio. Números em `CROSSBOW` (`js/config.js`).

## Sonic Wave: base que carrega

A Sonic Wave não tem cano. Quando ela é comprada, a torre ganha uma **base própria**: um anel
em volta da base que vai preenchendo conforme a arma recarrega (0 → 1 do tempo de disparo).
No disparo a base inteira acende na cor da onda e o anel volta a zero — é isso que dá a
sensação de carregar de novo. O núcleo também acende, mais forte quando está prestes a atirar.

A cor fica em `--wave` (`style.css`, claro e escuro) e é a mesma do projétil, então dá para
ligar o tiro à base que o gerou. O preenchimento usa `weaponCooldown` (`js/stats.js`), então
melhorias e passivas de cadência deixam a base carregando mais rápido junto com a arma.

### Nível máximo: a onda volta

No **nível 8** a onda não some no fim do alcance: ela **volta encolhendo** na mesma
velocidade, e a volta **causa dano de novo** em todo mundo que encontra (mesmo dano,
`WAVE_ATTACK.returnDamagePercent`). São dois golpes por disparo, o que faz o nível 8 valer a
pena. Cada alvo pode ser atingido uma vez na ida e uma vez na volta (`hitIds` e
`returnHitIds`). A volta é desenhada mais fina, mais clara e tracejada, para dar para
distinguir os dois golpes.

## Tesla: para-raios no topo da torre

A Tesla não tem cano: ela é um **para-raios** no centro da torre, desenhado por baixo dos
outros canos. Um mastro de metal sobe 46 px (`TESLA_ROD_HEIGHT`) com duas esferas
isolantes, uma ponta em triângulo roxo e um halo que brilha — mais forte enquanto a arma
recarrega, com dois raiozinhos estalando na ponta.

O primeiro salto do choque **sai da ponta do mastro**, não do centro da torre; os demais
continuam saltando de alvo em alvo. Como a arma não tem cano, ela não aparece mais girando
com os outros canos na torre.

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

A cada **10 ondas** (10, 20, 30...) nasce um alvo especial, antes dos comuns:
`i = onda - 1`; vida comum = `200 + 19.800.000 × (i/100)^4` e vida base do chefe =
`99.001 + 19.800.000 × (i/100)^4`.

| | comum | chefe |
|---|---|---|
| Vida | 200 + curva | 99.001 + curva |
| Corpo | raio 20 | **×2,2** (44) |
| Velocidade | base | **×0,5** |
| Ouro ao morrer | 15 (× passivas) | **×8** |
| XP por abate | progressivo | **×5** |
| Espaços de alvos vivos | 1 | **10** |

"Alvos vivos" no HUD passou a contar **espaços**: o chefe ocupa 10 dos 40. Por isso uma onda
com chefe pode encerrar a partida se houver 31 comuns vivos junto com ele. Tudo fica em `BOSS`
no `js/config.js`; `isBossWave` e `liveSlotsUsed` estão em `js/enemies.js`.

## Armas passivas

Além das armas que atiram, existem quatro **passivas**: não têm cano, não miram e não causam dano.
Elas ficam na mesma pool da loja e dão suporte à torre e às outras armas:

| Passiva | Efeito | Nível 0 | Cada melhoria |
|---|---|---|---|
| Mineração | mais ouro por alvo destruído | +10% | +10% |
| Núcleo | mais dano na torre (todas as armas herdam) | +15% | +12% |
| Ventilador | mais cadência ativa; menos dano ativa/summon | +10% / −10% | +10 p.p. / −10 p.p. |
| Arise | mais dano summon; menos dano ativa | +10% / −10% | +5 p.p. / −5 p.p. |

```
bônus de uma passiva = PASSIVE[efeito] + nível da melhoria × passivePerLevel
```

Os valores ficam em `PASSIVE` e em cada linha de `WEAPONS` com `passive: true`. O bônus é sempre
calculado a partir do estado (`js/passives.js`), então comprar ou melhorar uma passiva já muda o
jogo no quadro seguinte. Se a mesma passiva cair em dois espaços, os bônus se somam.

Como são 13 armas e só 8 espaços (`WEAPON_SLOT_COUNT`), cada partida sorteia um subconjunto: não
dá para ter tudo. Para criar uma passiva nova, acrescente `passive: true`, `effect` e
`passivePerLevel` na arma em `WEAPONS`, some o valor base em `PASSIVE` e use o `effect` em
`js/passives.js`.

## Como adicionar uma arma

1. Em `js/config.js`, acrescente uma linha em `WEAPONS` (id, nome, `damagePercent`, cadência, velocidade...).
   Para uma passiva, use `passive: true`, `effect` e `passivePerLevel` em vez dos campos de tiro.
   `class: 'summon'` é uma tag de categoria; cada arma mantém sua lógica de disparo e movimento em `js/weapons.js`.
   Armas sem `class` recebem automaticamente `ativa` (ataque) ou `passiva` (suporte); categorias existentes, como `summon`, são preservadas.
2. Cor do cano e do projétil: `BARREL_COLORS` e `SHOT_DRAWERS` em `js/renderer.js`.
3. Se tiver comportamento próprio: um efeito em `effects.js` e/ou um caso em `weapons.js` / `projectiles.js`.
4. Texto extra no cartão da arma: `SPECIAL_STATS` em `js/ui.js`.
5. Rode `npm test` (os testes percorrem todas as armas de `WEAPONS` automaticamente).

## Tempo fora da aba

A simulação roda em passos fixos de 1/60 s. Se a aba ficar escondida ou o computador suspender, o jogo
**recupera o tempo perdido, até 10 minutos** (`SIMULATION.maxCatchUpSeconds` em `js/config.js`);
o que passar disso é descartado. Recuperar 10 minutos leva cerca de meio segundo de processamento,
então não trava a página (antes, horas fora significavam milhões de passos de uma vez).

## Testes

```bash
npm test
```
