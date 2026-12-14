# Balanceamento — dano das armas × vida dos alvos

Análise feita lendo o código de `locotino/stack-tower` (repo `locotino.github.io`) e
rodando o simulador `tools/balance_sim.py`, que lê os números direto de `js/config.js`.

> As análises abaixo registram versões anteriores das curvas de vida e XP. As fórmulas atuais
> de inimigos, chefes e progressão estão descritas no [README](../README.md).
> As simulações com 7 armas também antecedem o TRUCK (arma summon) e não incluem seu dano.

---

## 1. Resumo em 5 linhas

1. O dano das armas **não** está desbalanceado entre si de forma grave — o problema é o
   **crescimento**. O dano da torre é **quadrático** (+2, +4, +6… por nível), a vida dos alvos
   é **exponencial** (6% composto por onda) e o XP é exponencial (1,25^L). A vida ganha a
   corrida, só que muito tarde: a torre domina até ~onda 150 e depois despenca de uma vez.
2. Na simulação, com 7 armas e 35 melhorias, a torre chega ao **nível 23–25 e passa da onda 200**
   antes de estourar o limite de 40 alvos vivos. É aí que a partida acaba hoje.
3. Nas ondas 1–100 a torre mata a onda inteira em **1–5 segundos**. As ondas de 40 s nunca
   são usadas: o que limita a partida é o **tempo de spawn** (15 alvos × 0,5 s = 7,5 s por onda),
   não a dificuldade.
4. **Tesla é a melhor arma do jogo de longe** no nível 0 (7,5× o DPS da flecha) e o
   **bumerangue no nível 8** (19× o próprio nível 0 — o salto do nível 5 para o 6 dobra o DPS
   porque `hitsRemaining` e a cadência sobem juntos).
5. O **canhão é a pior arma** apesar de "dano enorme": tem o menor DPS, a pior cadência de
   melhoria (1%/nível) e as marcas que ele deixa dão dano **igual ao do tiro** em cada alvo que
   passar — ou seja, o efeito dele é multiplicar por ~2–3 o DPS real, o que não aparece em
   nenhuma conta do jogo nem na UI.

---

## 2. Como os números se comportam hoje

### Dano e vida, lado a lado

| Sonic Wave | Vida do alvo | Dano da torre (nível ≈ 0,7×onda) | DPS das 7 armas (nível 0) | Tempo p/ limpar a onda |
|---:|---:|---:|---:|---:|
| 1 | 150 | 50 | 1.398 | 1,6 s |
| 25 | 607 | 356 | 9.956 | 0,9 s |
| 50 | 2.607 | 1.240 | 34.680 | 1,1 s |
| 100 | 48.014 | 4.880 | 136.484 | 5,3 s |
| 150 | 884.433 | 10.970 | 306.809 | 43 s |
| 200 | 16.291.401 | 19.510 | 545.656 | 448 s |
| 216 | 41.385.889 | 22.700 | 634.874 | 978 s (→ estoura 40 alvos) |

**Por que:** vida = 150 × 1,06^(onda−1) → dobra a cada ~12 ondas e multiplica por 1.000 a cada ~120.
Dano da torre = 50 + n(n−1) → dobra a cada ~50 níveis. Como o XP pede 1,25^L por nível, o nível
sobe cada vez mais devagar (nível 20 ≈ 4.000 mortes). Resultado: a curva de dificuldade é
quase plana por 2 horas e depois vira parede.

### DPS por arma (torre nível 10, 6 alvos, sem overkill nem mira)

| Arma | dano % | dano/nível | cadência | DPS nível 0 | DPS nível 8 | Ganho | Custo por +1% de DPS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Flecha | 200 | +10% | 0,9 | 252 | 816 | 3,2× | R$ 97 |
| GATLING GUN | 80 | 0 (só combo) | 2,8 | 455 | 2.838 | 6,2× | R$ 42 |
| Canhão | 640 | +40% | 0,25 | 224 | 1.016 | 4,5× | R$ 62 |
| Raio | 640 | +10% | 0,7 | 627 | 2.032 | 3,2× | R$ 97 |
| Tesla | 320 | +10% | 0,7 | 1.882 | 6.093 | 3,2× | R$ 97 |
| Bumerangue | 480 | +10% | 0,5 | 336 | 6.534 | **19,4×** | R$ 12 |
| Sonic Wave | 200 | +30% | 0,5 | 140 | 5.141 | **36,7×** | R$ 6 |

Todas as melhorias custam o mesmo (`[100, 200, 500, 1100, 2100, 3600, 5700, 8500]` = R$ 21.800
no total), então "custo por +1% de DPS" mede o quanto cada arma vale a pena melhorar.
Sonic Wave e bumerangue são 8 a 16 vezes mais eficientes que flecha/raio/tesla — e isso **não é
intencional**, vem de `1 + slotLevel` alvos e de `1 + slotLevel × 0,1` na cadência ao mesmo tempo.

### Tiros para matar na onda 1 (vida 150)

| Arma | Dano nível 0 | Tiros p/ matar |
|---|---:|---:|
| Canhão / Raio | 320 | 1 |
| Bumerangue | 240 | 1 |
| Tesla | 160 | 1 |
| Flecha / Sonic Wave | 100 | 2 |
| GATLING GUN | 40 | **4** |

Com a vida base em 150, a GATLING precisa de 4 tiros e o canhão mata com **meio tiro** (overkill de 170).
Nenhuma arma tem tempo de "sentir" o alvo: a onda 1 acaba antes do jogador comprar a segunda arma
(o jogo começa com R$ 12.000 = 8 espaços, e em 1 segundo o alvo já morreu).

### Economia

- R$ 15 por morte, R$ 1.500 por espaço, R$ 100 → 8.500 por melhoria.
- Cada morte dá **R$ 15 + 15 XP**. Para subir 8 melhorias em uma arma você precisa de ~1.450 mortes.
- A partida não tem nenhum momento de "não consigo comprar" depois do primeiro minuto: o ouro
  sobra (a simulação termina a onda 120 com R$ 410 parados porque **não há mais o que comprar** —
  7 armas × 8 melhorias = 40 melhorias, o teto).

---

## 3. O que está errado, em ordem de impacto

### A. A vida cresce exponencial, o dano cresce quadrático (problema principal)

Nenhum ajuste fino de `baseHp` resolve: com 6% composto, qualquer valor que deixe a onda 1
divertida (vida 300–500) deixa a onda 200 com 30–60 milhões de vida. Duas saídas:

**Opção 1 — vida linear no começo + composto leve (recomendada)**
```
vida(onda) = baseHp × (1 + 0,15 × (onda − 1)) × 1,02^(onda − 1)
```
Com `baseHp = 400`:

| Sonic Wave | Vida | Tempo por onda (7 armas, sem melhoria) | Com 3 melhorias por arma |
|---:|---:|---:|---:|
| 1 | 400 | 4 s | 2 s |
| 50 | 11.713 | 4 s | 2 s |
| 100 | 96.130 | 5 s | 2 s |
| 150 | 617.744 | 9 s | 4 s |
| 200 | 3.568.766 | 17 s | 7 s |
| 250 | 19.418.078 | 37 s | 15 s |
| 300 | 101.667.253 | 83 s | 34 s |

A parede passa da onda ~150 para a **~300**, e o jogador sente a dificuldade subindo devagar
em vez de tudo desabar de uma vez. Requer duas linhas em `enemies.js` (hoje a vida é calculada
em `waveHpFor`, então é um lugar só) e um teste atualizado.

**Opção 2 — não mexer na vida, mexer no dano**
Trocar o incremento fixo por um multiplicativo: `danoTorre(nível) = 50 × 1,06^(nível−1)`.
Empata a curva de vida exatamente, mas a torre perde a sensação de "cada nível soma mais"
que hoje o jogo comunica bem na UI. Fica como plano B.

### B. Tesla e bumerangue no nível 8 são outro jogo

- Tesla: `min(targets, slotLevel + 1)` alvos por disparo — no nível 0 são 2 alvos por tiro,
  com o mesmo dano do raio e a mesma cadência. É o dobro do raio pelo mesmo preço de melhoria.
- Bumerangue: `hitsRemaining = 1 + slotLevel` **e** `ratePerLevel 0,1` **e** `damagePerLevel 0,1`.
  No nível 8 são 9 acertos por arremesso a 0,9 arremessos/s ≈ 8 acertos/s contra 1,6 tiros/s da flecha.
- Sonic Wave: `arcDegrees` vai de 40° a 360° e o dano sobe 30%/nível → no nível 8 acerta **todos**
  os alvos do círculo a cada 1,1 s.

Sugestão: separar os bônus. Dano por melhoria em todas as armas ≈ +10%; o **número de alvos**
e o **arco** crescem mais devagar (1 alvo a cada 2 níveis) e param antes do nível 8. Ex.:
`hitsRemaining = 1 + Math.floor(slotLevel / 2)` e arco máximo de 180° até o nível 6, 360° só no 8.

### C. O canhão parece fraco e é, mas o efeito dele é invisível

As marcas deixadas a cada impacto dão `damage` (igual ao tiro) a **cada** alvo que passar por
elas, e elas nunca expiram (`docs/REVISAO.md` já anota isso). Contra 6 alvos orbitando no mesmo
raio, uma marca de canhão no nível 8 acaba valendo mais que o próprio tiro. Sugestão:

- `leaveCannonMarks` com dano `damage × 0,5` (é dano de área, deve ser menor que o direto);
- marcas com tempo de vida (`CANNON_MARK_LIFETIME_SECONDS = 6`);
- subir `ratePerLevel` do canhão de 0,01 para 0,04 (hoje melhorar cadência no canhão é quase inútil).

### D. GATLING GUN não ganha dano por nível — e o combo não compensa

`damagePerLevel: 0` e o combo só cresce **no mesmo alvo**: 10% + 1%/nível por acerto seguido.
Contra alvos que morrem em 1–2 tiros, o combo nunca passa de 1,1×. E o `acquireTarget`
zera o combo toda vez que a arma troca de alvo — o que acontece a cada morte. Resultado:
a arma "de cadência altíssima" é a que menos cresce em dano (dano 40 fixo para sempre).
Sugestão: `damagePerLevel: 0,15` e o combo **por arma, não por alvo** (acerto consecutivo em
qualquer alvo), ou teto de 10 acertos.

### E. Flecha: o veneno é % da vida máxima, então escala sozinho

`ARROW_POISON_BASE_MAX_HP_PERCENT = 1%` por acerto, renovado a cada acerto, 1 pulso/s: com a
flecha atirando 0,9/s, o veneno sozinho dá ~1% da vida máxima por segundo — **independente do
nível da torre**. Contra alvos de vida alta isso vira dano infinito relativo: na onda 300 o
veneno da flecha nível 0 mata em 100 s o que o canhão leva 100 s com 8 melhorias. Sugestão:
limitar o veneno a um teto (ex. 5% da vida máxima por segundo) ou transformar em dano fixo
baseado no dano da arma, não na vida do alvo.

### F. A partida acaba por um motivo que o jogador não vê

`MAX_LIVE_TARGETS = 40`: a partida termina quando existem 40 alvos vivos, o que só acontece
quando o spawn (2 alvos/s) vence o abate. Na simulação isso ocorre na onda 216, com 7 armas e
40 melhorias — ou seja, o teto de conteúdo é **~40 melhorias no total**. Vale avisar na UI
("perigo: muitos alvos") e talvez dar um game over explícito em vez de simplesmente parar.

### G. Números de ajuste fino (pouco impacto, mas errados na leitura)

- `MAX_LIVE_TARGETS` e `ENEMIES_PER_WAVE` são lidos em `ui.js` e no `combat.js`; a UI mostra
  "Alvos vivos: X/40" mas o jogo só termina em `> 40` (41). Um off-by-one.
- `docs/REVISAO.md` diz que a vida usa `Math.round` e "nunca há vida fracionária", mas o veneno
  subtrai `maxHp × poisonPercent` direto do `hp` — há vida fracionária sim.
- `ARROW_POISON_DURATION_SECONDS = 1` e `TICK_INTERVAL = 1` significam que o veneno dá
  exatamente 1 pulso por acerto; na prática ele é "dano extra de 1% da vida máxima", não um DoT.

---

## 4. Valores que eu colocaria em `config.js`

Estes são o ponto de partida (dano por tiro contra 1 alvo, torre nível 1 = 50):

```js
// vida: base maior para o alvo sobreviver a mais de 1 tiro
baseHp: 400,            // era 150
// e trocar a fórmula em enemies.js (ver seção 3-A) por linear + composto leve

export const WEAPONS = [
  // damagePercent, damagePerLevel, rate, ratePerLevel
  // (cada linha: dano %, dano por melhoria, cadência, cadência por melhoria)
  { id: 'flecha', ..., damagePercent: 360, damagePerLevel: 0.06, rate: 0.9, ratePerLevel: 0.08 }, // hoje: 200 / 0.10 / 0.9 / 0.10
  { id: 'fogo',   ..., damagePercent: 130, damagePerLevel: 0,    rate: 2.8, ratePerLevel: 0.36 }, // 0.5 -> 0.36
  { id: 'canhao', ..., damagePercent: 800, damagePerLevel: 0.20, rate: 0.3, ratePerLevel: 0.03 }, // hoje: rate 0.25
  { id: 'raio',   ..., damagePercent: 640, damagePerLevel: 0.10, rate: 0.7, ratePerLevel: 0.10 }, // igual
  { id: 'tesla',  ..., damagePercent: 230, damagePerLevel: 0.10, rate: 0.7, ratePerLevel: 0.10 }, // hoje: 320
  { id: 'bume',   ..., damagePercent: 330, damagePerLevel: 0.08, rate: 0.5, ratePerLevel: 0.10 }, // 480 / 0.1
  { id: 'onda',   ..., damagePercent: 160, damagePerLevel: 0.20, rate: 0.5, ratePerLevel: 0.10 }  // 200 / 0.3
];
```

Resultado esperado (DPS contra 1 alvo):

| Arma | nível 0 | nível 8 | Ganho |
|---|---:|---:|---:|
| Flecha | 454 | 5.505 | 12× |
| GATLING GUN | 739 | 21.584 | 29× |
| Canhão | 280 | 2.475 | 8,8× |
| Raio | 627 | 7.452 | 11,9× |
| Tesla | 225 | 2.680 | 11,9× |
| Bumerangue | 231 | 1.895 | 8,2× |
| Sonic Wave | 112 | 1.455 | 13× |

Ou seja: a **ordem de força** fica GATLING (maior DPS, mas exige ficar no alvo) > Raio >
Flecha > Canhão/Tesla/Bumerangue > Sonic Wave (mais fraca sozinha, mas acerta em arco).
O ganho por melhoria fica entre 8× e 29× — o bumerangue deixa de ser 19× e a onda 37×.

**Só com essas trocas de arma** (sem mexer na vida), a partida continua igual até a onda ~100 e
só fica mais difícil depois. Para o efeito completo é preciso também a mudança da vida (seção 3-A).

---

## 4b. Dano inicial menor (sem melhorias)

As armas matavam o alvo da onda 1 sem nenhuma melhoria (Canhão em 1 tiro, Raio em 2).
O `damagePercent` de todas caiu para **metade** e o `damagePerLevel` subiu o equivalente,
de forma que o dano **no nível 8 continua igual** — só o começo ficou mais fraco:

| Arma | Antes | Agora | Dano no nível 8 |
|---|---|---|---|
| Flecha | 360% / +6% | 180% / +24,5% | igual (746) |
| GATLING | 130% / 0 | 65% / +12,5% | igual (182) |
| Canhão | 800% / +20% | 400% / +52,5% | igual (2.912) |
| Raio | 640% / +10% | 320% / +32,5% | igual (1.613) |
| Tesla | 230% / +10% | 115% / +32,5% | igual (580) |
| Bumerangue | 330% / +8% | 165% / +28,5% | igual (758) |
| Sonic Wave | 160% / +20% | 80% / +52,5% | igual (582) |

Agora, na onda 1 (vida 400) e sem melhoria: Canhão 2 tiros, Raio 3, Flecha 5, Bumerangue 5,
Tesla 7, GATLING 13, Sonic Wave 10. A GATLING continua sem dano por melhoria (o bônus dela é o combo).

Efeito na partida simulada: 600 s → onda 59–80 (antes ~120); 3600 s → onda 187–431, dependendo
do sorteio das armas. A partida passou a ter risco de verdade no meio.

---

## 4a. Aplicado antes (commit `Balanceamento: vida dos alvos e dano das armas`)

Já está no `js/config.js` e no `js/enemies.js`:

- `baseHp: 150 → 400` e `ENEMY.hpGrowthLinearPerWave: 0.15` (novo), `hpGrowthPerWave: 0.06 → 0.02`.
- `growth()` em `enemies.js` passou a somar a parte linear e a composta.
- Os 6 conjuntos de números de arma da seção 4 (a GATLING continua sem `damagePerLevel`,
  porque o combo dela é o bônus por nível — ver seção 3-D).
- `ui.js` mostra `+15% e ×1,02 por onda`; README com a fórmula nova; teste de vida atualizado.

Efeito medido com `tools/balance_sim.py` depois da mudança:

| Sonic Wave | Vida do alvo | Tempo por onda (sem melhoria) | Com 3 melhorias |
|---:|---:|---:|---:|
| 1 | 400 | 4,4 s | 2,0 s |
| 25 | 2.960 | 4,5 s | 2,1 s |
| 50 | 8.814 | 3,9 s | 1,8 s |
| 100 | 45.030 | 5,0 s | 2,3 s |
| 150 | 178.555 | 8,9 s | 4,1 s |
| 200 | 634.964 | 17,7 s | 8,1 s |
| 250 | 2.124.556 | 38,0 s | 17,4 s |
| 300 | 6.836.766 | 84,8 s | 39,0 s |

Partida simulada (torre automática, comprando espaços e melhorias): **onda 381 em 1 hora**,
nível 28 — antes travava na onda 216 com 40 melhorias.

O que **não** foi feito (fica para uma próxima decisão):

- seção 3-B: o número de alvos do bumerangue/tesla/onda continua crescendo 1 por nível;
- seção 3-C: marcas do canhão ainda dão o dano cheio e nunca expiram;
- seção 3-D: o combo da GATLING ainda zera ao trocar de alvo;
- seção 3-E: o veneno da flecha ainda é % da vida máxima sem teto;
- seção 3-G: o aviso de "muitos alvos" e o off-by-one do 40 na UI.

---

## 5. Como conferir sozinho

```bash
python tools/balance_sim.py                       # tabelas de DPS, TTK e custo-benefício
python tools/balance_sim.py --sim --segundos 900  # partida simulada (torre automática)
python tools/check_config.py                      # confere o config.js e a fórmula da vida
```

O simulador lê `js/config.js` a cada execução: mude um número, rode de novo e veja o efeito na
tabela — sem abrir o navegador. Ele imita a lógica real (spawn, veneno, marcas do canhão não
estão incluídas, combo da GATLING, alvos do Tesla/bumerangue/onda, XP, economia, teto de 40 alvos).

---

## 6. Ordem sugerida de trabalho

1. `baseHp: 150 → 400` e a fórmula de vida linear+composta (2 linhas em `enemies.js`).
2. Trocar os 4 números de cada arma da tabela da seção 4.
3. Bumerangue/Tesla/Sonic Wave: limitar o crescimento do **número de alvos** (seção 3-B).
4. Canhão: marcas com 50% do dano e tempo de vida (seção 3-C).
5. GATLING: `damagePerLevel` > 0 e combo por arma (seção 3-D).
6. Veneno da flecha: teto (seção 3-E).
7. Aviso de "muitos alvos" na UI e corrigir o off-by-one do 40 (seção 3-G).

Nenhuma dessas mudanças toca em `game.js`, na UI ou no renderer — todas ficam em `config.js`,
`enemies.js`, `weapons.js` e `effects.js`, e os testes em `tests/` cobrem cada uma delas.

---

## 7. Como se balanceia um tower defense (e o que fazer neste jogo)

### 7.1 Os cinco números que mandam

Todo TD é uma corrida entre duas curvas. Balancear é decidir **quem ganha a corrida, quando**
e **como o jogador percebe** isso.

| Curva | Onde está aqui | O que ela faz |
|---|---|---|
| Vida do alvo | `ENEMY.baseHp`, `hpGrowthLinearPerWave`, `hpGrowthPerWave` | Dita a dificuldade por onda |
| Dano da torre | `TOWER.baseDamage`, `damageIncrement`, `TOWER_XP` | Dita o poder passivo (sobe sozinho) |
| Dano das armas | `damagePercent`, `damagePerLevel` | Dita o poder que o jogador compra |
| Economia | `MONEY_PER_KILL`, `WAVE_CLEAR_REWARD`, `WEAPON_SLOT_PRICE`, `WEAPON_SLOT_UPGRADE_COSTS` | Dita o **ritmo** das decisões |
| Limite de alvos | `MAX_LIVE_TARGETS`, `ENEMIES_PER_WAVE` | Dita o **game over** |

O erro clássico (e o que este jogo comete hoje) é olhar cada um isolado. O que importa é a
**razão entre vida e dano**, medida onda a onda:

| Onda | Vida do alvo | Dano da torre (nível ≈ 0,7×onda) | Razão |
|---:|---:|---:|---:|
| 1 | 400 | 50 | 8,0 |
| 25 | 2.960 | 356 | 8,3 |
| 50 | 8.814 | 1.240 | 7,1 |
| 100 | 45.030 | 4.880 | 9,2 |
| 150 | 178.555 | 10.970 | **16,3** |
| 200 | 634.964 | 19.510 | **32,5** |

A razão fica estável (≈8) por 100 ondas e depois dispara. Traduzindo: o jogo é fácil por
~2 horas e então vira parede. Não é "difícil", é **plano e depois injusto** — o pior dos dois.

### 7.2 Os quatro princípios que valem a pena seguir

1. **Uma decisão a cada 1–2 ondas.** (Sidorna, *Balance in td-games*, Game Developer, 2013: o
   lucro de uma onda deve pagar uma torre nova ou uma melhoria, e o jogador deve querer
   comprar algo a cada 1–2 ondas — se ele passa ondas sem comprar, o balanceamento está
   solto.) Aqui: **R$ 425 por onda**, melhoria de nível 8 custa R$ 5.700 = **13 ondas**
   sem comprar nada. Uma arma nova (R$ 1.500) = 3,5 ondas. O jogador decide uma vez e fica
   olhando.
2. **Custo por DPS crescente, mas sem paredão.** Cada melhoria deve dar menos DPS por real
   que a anterior, senão a última é sempre a resposta. Aqui os custos sobem (100 → 8.500, 85×)
   mas o dano por nível sobe menos que isso em todas as armas — o que é correto. O problema é
   outro: o **salto de nível** de algumas armas (Bumerangue 35×, Sonic Wave 56×) faz a
   melhoria valer muito mais que o custo, então a estratégia ótima é "empilhar uma arma só".
3. **A dificuldade deve subir em degraus visíveis.** O jogador precisa sentir a onda 150
   chegando. Chefe a cada 5 ondas já é um degrau bom; o que falta é um **segundo degrau**
   (onda de "mini-chefe" ou onda com 2× de alvos) que avise antes da parede.
4. **Cada arma precisa de um nicho, não de um número maior.** Se a única diferença é DPS, a
   melhor arma vence sempre e as outras viram enfeite. Hoje Tesla (DPS por alvo) e Sonic Wave
   (área) disputam o mesmo posto; Flecha e Canhão ficam atrás em tudo.

### 7.3 Opções para este jogo

Cada opção é independente e mexe em poucos números de `js/config.js`. O simulador
(`tools/balance_sim.py`) já mede o resultado.

**Opção A — Curva de dificuldade em S (recomendada para começar)**
Trocar o crescimento da vida por algo que já suba mais rápido no meio da partida:
`hpGrowthLinearPerWave` de 0,15 para 0,12 e `hpGrowthPerWave` de 0,02 para 0,035.
Efeito: a razão vida/dano sai de ~8 e sobe devagar desde a onda 30, em vez de explodir na
150. Poucas ondas de teste no simulador para acertar o ponto onde a razão dobra.

**Opção B — Economia no ritmo de decisão**
Baixar os custos de melhoria do meio da tabela e subir os do fim:
`[100, 200, 400, 800, 1500, 2600, 4200, 6800]`. Efeito: a melhoria de nível 8 cai para ~10
ondas, o jogador volta a decidir toda hora, e o fim continua caro para não virar passeio.

**Opção C — Achatar os saltos de nível das armas**
Nivelar o "DPS/nível" de todas as armas para uma faixa de 5× a 8× (hoje vai de 4,8× a 56×).
É só mexer em `damagePerLevel` e `ratePerLevel` de Bumerangue e Sonic Wave. Efeito: nenhuma
arma domina por si só; a escolha passa a ser de **nicho** (área × alvo único × controle).

**Opção D — Segundo degrau de dificuldade**
Uma "onda de cerco" a cada 10 ondas: 30 alvos em vez de 15 (ou vida ×1,8), com prêmio maior.
Não muda a curva, muda a **leitura** — o jogador sente a dificuldade subindo sem precisar de
número na tela.

**Opção E — Escala de dano das armas acompanhando a vida**
Fazer `damagePerLevel` crescer junto com a curva da vida (ex.: multiplicar o ganho por nível
por 1,0 na arma 1, 1,15 na arma 2...). Resolve o fim da partida, mas é a opção mais arriscada:
pode transformar o jogo num passeio no meio. Deixaria por último.

### 7.4 Como testar sem chutar

1. Rodar `python tools/balance_sim.py` e olhar a razão vida/dano por onda.
2. Alvo: razão entre **5 e 10** nas ondas 1–100, chegando a **20** por volta da onda 150.
3. Mudar **um** número por vez e rodar `python tools/check_config.py` antes de commitar.

---

## 8. Diagnóstico depois da opção A (linear 12% + composto 3,5%)

Aplicado em `js/config.js`: `hpGrowthLinearPerWave` 0,15 → **0,12** e `hpGrowthPerWave`
0,02 → **0,035**. A vida na onda 1 continua 400 e a da onda 10 é praticamente igual
(1.134 contra 1.123).

### 8.1 Primeiro: o diagnóstico da seção 7 estava errado

A seção 7 supunha que a torre chegava à onda W no nível ≈ 0,7×W (é o que o
`tools/balance_sim.py` assume em `nivel_torre_max`). Medindo a progressão **real**
(`js/progression.js`: 15 XP por abate, nível L+1 custa `50 × 1,25^(L−1)`), a torre estagna:

| Onda | Abates acumulados | Nível real da torre | Nível que a seção 7 supunha |
|---:|---:|---:|---:|
| 50 | 750 | 19 | 35 |
| 100 | 1.500 | 22 | 70 |
| 150 | 2.250 | 24 | 105 |
| 200 | 3.000 | 25 | 140 |

O dano da torre é **quadrático no nível** (`50 + 2·(n−1)n/2`), mas o nível é **logarítmico
nos abates**, porque cada nível custa 25% mais XP. Resultado: de 750 a 3.000 abates (4×) a
torre sai do nível 19 para o 25 e o dano base só sai de 392 para 650 (**1,66×**). O dano
passivo da torre não escala com a partida — quem escala são as **armas**, que o jogador
compra e melhora. Isso muda a leitura de tudo: a corrida não é "torre contra vida", é
"armas contra vida".

### 8.2 Razão vida / dano da torre, com a fórmula real

| Onda | Nível | Vida do alvo | Dano da torre | Razão **antes** | Razão **depois (A)** |
|---:|---:|---:|---:|---:|---:|
| 1 | 4 | 400 | 62 | 6,5 | 6,5 |
| 10 | 12 | 1.123 | 182 | 6,2 | 6,2 |
| 25 | 16 | 2.960 | 290 | 10,2 | 12,2 |
| 50 | 19 | 8.814 | 392 | 22,5 | 37,9 |
| 75 | 20 | 20.954 | 430 | 48,7 | 117,2 |
| 100 | 22 | 45.030 | 512 | 88,0 | 303,2 |
| 150 | 24 | 178.555 | 602 | 296,6 | 2.111,4 |
| 200 | 25 | 634.964 | 650 | 976,9 | 14.392,2 |

### 8.3 Veredito sobre a opção A: ela piora o problema

A opção A **antecipa** a parede em vez de suavizá-la. A razão já dobra por volta da onda
**35** (antes era ~55) e na onda 100 está **3,4× pior** que antes. O composto de 3,5% dobra a
vida a cada ~20 ondas; o dano da torre dobra a cada ~28 níveis, e o nível quase não anda.
Trocar linear por composto era o raciocínio certo para um jogo em que o dano cresce rápido;
aqui ele acelera justamente o lado que já estava ganhando.

**Recomendação:** voltar para linear 15% + composto 2% e atacar o problema real, que é a
**estagnação do nível da torre** (`TOWER_XP.growth` 1,25 e `TOWER_XP.firstLevel` 50). Duas
saídas, ambas pequenas:

- **Ajustar a XP:** `growth` de 1,25 para ~1,12, ou `perKill` de 15 para ~40. Com `growth`
  1,12 a torre chega ao nível 40 por volta da onda 150 e o dano base passa de 602 para ~1.580.
- **Ou aceitar que a torre é só a base:** o dano real vem das armas, e aí o balanceamento tem
  de olhar o **DPS total** (torre + 8 armas + passivas), que é o que a seção 2 mede — e não a
  razão vida/dano da torre sozinha. Nessa leitura, a curva de vida atual (15% + 2%) já está
  perto do razoável e o alvo passa a ser a **economia** (opção B), para o jogador conseguir
  comprar as melhorias que fazem o DPS acompanhar a vida.

---

## 9. Opção A revertida + ajuste de XP aplicado

A opção A (vida 12% + 3,5%) foi **revertida**: a vida voltou a `hpGrowthLinearPerWave` 0,15 e
`hpGrowthPerWave` 0,02. No lugar dela, entrou o ajuste que ataca a causa real — a estagnação
do nível da torre:

**`TOWER_XP.growth`: 1,25 → 1,12** (cada nível passa a custar 12% mais XP que o anterior, em
vez de 25%). `perKill` (15) e `firstLevel` (50) ficaram como estavam.

### 9.1 Nível da torre por onda

| growth | onda 50 | onda 100 | onda 150 | onda 200 | dano base na 150 |
|---:|---:|---:|---:|---:|---:|
| 1,25 (antes) | 19 | 22 | 24 | 25 | 602 |
| 1,15 | 26 | 31 | 34 | 36 | 1.172 |
| **1,12 (aplicado)** | **30** | **36** | **39** | **42** | **1.532** |
| 1,10 | 34 | 41 | 45 | 48 | 2.030 |
| 1,08 | 39 | 47 | 53 | 56 | 2.806 |

### 9.2 Razão vida / dano da torre (vida 15% + 2%, growth 1,12)

| Onda | Nível | Vida do alvo | Dano da torre | Razão **antes** (1,25) | Razão **agora** (1,12) |
|---:|---:|---:|---:|---:|---:|
| 1 | 4 | 400 | 62 | 6,5 | 6,5 |
| 10 | 17 | 1.123 | 322 | 6,2 | 3,5 |
| 25 | 24 | 2.960 | 602 | 10,2 | 4,9 |
| 50 | 30 | 8.814 | 920 | 22,5 | 9,6 |
| 75 | 33 | 20.954 | 1.106 | 48,7 | 18,9 |
| 100 | 36 | 45.030 | 1.310 | 88,0 | 34,4 |
| 125 | 38 | 91.356 | 1.456 | 164,3 | 62,7 |
| 150 | 39 | 178.555 | 1.532 | 296,6 | 116,6 |

### 9.3 Leitura

1. **Funciona, e na direção certa.** A razão na onda 100 caiu de 88 para 34 (2,6× melhor) e na
   150 de 297 para 117. A torre deixou de ser uma âncora: o dano base passa de 602 para 1.532
   na onda 150.
2. **A janela boa ficou larga:** razão abaixo de 10 até a onda ~50, o que dá umas 3–4 vezes mais
   tempo de jogo confortável que antes (com 1,25 a razão já passava de 10 na onda 25).
3. **Ainda vira parede, só que mais tarde** (onda ~150 em vez de ~70). Isso é esperado: a vida é
   composta (dobra a cada ~35 ondas) e o dano da torre é polinomial no nível. **Nenhum ajuste
   só na XP conserta o fim da partida** — para isso é preciso a economia (opção B) ou a curva de
   dano das armas (opção C).
4. **Não mexi em `firstLevel`.** Testei baixar para 30 (torre começa no nível 6): o começo fica
   *fácil demais* (razão 2,4 na onda 10) e a parede só muda de 150 para 100. Ficou de fora.
5. **Efeito colateral a conferir no jogo:** com o nível subindo mais rápido, os avisos de "Torre
   nível N!" aparecem com mais frequência no começo. Se incomodar, o caminho é agrupar avisos,
   não voltar o growth.

### 9.4 Próximo passo sugerido

Com a XP resolvida, o gargalo passou a ser a **economia** (opção B): R$ 425 por onda contra
R$ 5.700 da melhoria de nível 8 = 13 ondas sem comprar. Baixar a tabela para
`[100, 200, 400, 800, 1500, 2600, 4200, 6800]` faz o jogador voltar a decidir a cada 1–2 ondas,
que é o princípio da seção 7.2.

### 9.5 Ouro e armadura do chefe

| Fonte | Valor |
|---|---|
| Abate comum (`MONEY_PER_KILL`) | R$ 15, multiplicado pela Mineração |
| Chefe (`BOSS.goldReward`) | R$ 2.000 fixos, sem multiplicador da Mineração |
| Onda vencida no tempo (`WAVE_CLEAR_REWARD`) | R$ 200 |

O chefe aparece a cada 10 ondas, além dos 15 inimigos comuns. Ele também tem 5 pontos de
armadura; cada ponto reduz em 5% o dano recebido, então o chefe reduz 25% de todo dano. A
redução é aplicada no cálculo central de dano, incluindo tiros, summons, veneno e fogo.

### 9.6 Auditoria do prêmio de R$ 200 (fim de onda)

Fui conferir `js/waves.js` + `js/combat.js` + `js/game.js` ponto a ponto.

**O que está correto:**

- O prêmio só é pago em `WAVE_END.CLEARED` (`advanceWave`), nunca em `TIMEOUT` nem em
  `KILL_LIMIT`. Os dois caminhos que chamam `CLEARED` são legítimos: `targets.length === 0`
  **e** `enemySpawnQueue.length === 0` (onda realmente vazia) em `combat.js`, e a chamada
  direta nos testes.
- É pago **uma vez por onda** (`stats.gold += WAVE_CLEAR_REWARD` sem laço), e o
  `wavesCleared` sobe junto, então dá para auditar depois.
- **Não** é multiplicado pela Mineração: `moneyPerKill` aplica `goldMultiplier` só no ouro por
  abate. O prêmio é fixo. (Confere com a intenção do comentário no `config.js`.)
- O aviso na tela usa `stats.wave`, que ainda é a onda que terminou — a mensagem
  "Onda N vencida! +R$ 200" está com o número certo, porque o `stats.wave++` vem depois.

**Um caso de borda que existe, mas é inofensivo:**

- `KILL_LIMIT` dispara com 15 abates mesmo com alvos vivos, e aí os vivos **não são limpos**:
  eles continuam no mapa e o `enemySpawnQueue` da onda anterior continua na fila (o
  `spawnWave` empilha um grupo novo). Então "onda N" pode ficar com ~30 alvos na tela. Isso é
  coerente com a regra "limite de 40 alvos vivos = fim de jogo", e **não paga prêmio** — está
  certo.
- Mas cria um detalhe: a onda seguinte começa com o contador `killsTowardNextWave` em 0 e
  precisa de 15 abates novos, enquanto ainda há alvos antigos para matar. Ou seja, a onda
  seguinte pode ser vencida **matando alvos da onda anterior**. Não é bug de ouro (o prêmio
  continua sendo um por onda), mas é uma inconsistência de leitura: o jogador vê "onda
  vencida" sem ter limpado a onda. Vale decidir se é intencional.

**Corrigido (a pedido):** o prêmio agora sai quando os 15 alvos da onda são **finalizados
dentro do tempo** — tanto por `CLEARED` (limpou tudo) quanto por `KILL_LIMIT` (atingiu os 15
abates antes do tempo acabar). Só `TIMEOUT` não paga. A mudança é uma linha em `advanceWave`
(`js/waves.js`): `reason === WAVE_END.CLEARED || reason === WAVE_END.KILL_LIMIT`.

**Conclusão original:** o bônus de R$ 200 **estava sendo aplicado corretamente**. Não achei vazamento
(prêmio pago a mais) nem prêmio perdido por engano. Deixei testes cobrindo a regra: prêmio
pago em `CLEARED` e em `KILL_LIMIT`, prêmio **não** pago em `TIMEOUT`, prêmio não multiplicado
pela Mineração, e prêmio contado uma vez por onda.

---

## 10. Nerf de XP e de Mineração

Aplicado em `js/config.js`:

| Número | Antes | Agora | Efeito |
|---|---:|---:|---|
| `TOWER_XP.perKill` | 15 | **12** | −20% de XP por abate |
| `PASSIVE.ouro` (Mineração, base) | 0,20 | **0,10** | +10% em vez de +20% |
| `mineracao.passivePerLevel` | 0,15 | **0,10** | +10% por melhoria em vez de +15% |

### 10.1 XP: o que o nerf faz de verdade

| Onda | Nível antes (15) | Nível agora (12) | Razão antes | Razão agora |
|---:|---:|---:|---:|---:|
| 10 | 17 | 15 | 3,5 | 4,3 |
| 25 | 24 | 22 | 4,9 | 5,8 |
| 50 | 30 | 28 | 9,6 | 10,9 |
| 100 | 36 | 34 | 34,4 | 38,4 |
| 150 | 39 | 37 | 116,6 | 129,2 |
| 200 | 42 | 40 | 358,3 | 394,4 |

**É um nerf suave:** a torre perde ~2 níveis em toda a partida, o que **adia** a chegada de cada
nível (antes nível 30 na onda 50, agora na 65) mas **não muda a forma da curva**. A razão
vida/dano sobe ~10%. Bom como ajuste fino; não resolve o fim de partida.

### 10.2 Mineração: o nerf é forte

| Mineração | Ouro/onda | Melhoria n8 | 8 armas até n8 |
|---|---:|---:|---:|
| sem | R$ 446 | 12,8 ondas | 391 ondas |
| nível 0, **antes** (+20%) | R$ 535 | 10,7 | 326 |
| nível 0, **agora** (+10%) | R$ 491 | 11,6 | 355 |
| nível 4, agora (+50%) | R$ 669 | 8,5 | 261 |
| nível 8, **antes** (+140%) | R$ 1.070 | 5,3 | 163 |
| nível 8, **agora** (+90%) | R$ 847 | 6,7 | 206 |

A Mineração melhorada deixa de ser um atalho (de 163 para 206 ondas até equipar tudo no nível 8)
e fica mais perto de "boa, mas não obrigatória". O nível 0 continua rendendo pouco (+10% ≈ R$ 45
por onda), o que a torna **uma compra fraca no início e forte no fim** — o inverso do que se
costuma querer de uma passiva de economia.

### 10.3 O que ficou de fora

A Mineração continua sem alternativa concorrente: **Núcleo** dá +15% de dano (multiplica todas
as armas) e **Ventilador** +10% de cadência ativa e −10% de dano ativa/summon no nível 0. Com o
nerf, a Mineração deixou de ser automaticamente a melhor escolha — que era o objetivo.

---

## 11. Novo dano e dano por nível das armas (planilha do usuário)

Aplicado em `js/config.js` a partir da tabela passada pelo usuário. Só mudou o que diferia:

| Arma | Dano (%) antes → agora | Dano por nível antes → agora |
|---|---|---|
| Flecha | 180 (igual) | 0,245 (igual) |
| GATLING GUN | 65 (igual) | 0,125 (igual) |
| Canhão | 400 (igual) | 0,525 (igual) |
| Fire Ball | 320 → **300** | 0,325 (igual) |
| Tesla | 115 (igual) | 0,325 → **0,225** |
| Bumerangue | 165 (igual) | 0,285 → **0,225** |
| Sonic Wave | 80 (igual) | 0,525 → **0,325** |

### 11.1 DPS com 15 alvos vivos (torre nível 10)

| Arma | Nível 0 antes | Nível 0 agora | Nível 8 antes | Nível 8 agora |
|---|---:|---:|---:|---:|
| Flecha | 306 | 306 | 1.960 | 1.960 |
| GATLING GUN | 306 | 306 | 2.689 | 2.689 |
| Canhão | 336 | 336 | 2.167 | 2.167 |
| Fire Ball | 1.490 | 1.396 | 10.629 | 9.964 |
| Tesla | 113 | 113 | 10.962 | 8.524 |
| Bumerangue | 116 | 116 | 682 | 582 |
| Sonic Wave | 93 | 93 | 15.714 | 10.881 |

### 11.2 Leitura

O dano por nível menor reduz o **topo** de Tesla, Bumerangue e Sonic Wave (de −22% a −31% no
nível 8), sem mexer no nível 0. É um nerf de **fim de partida**, exatamente onde a planilha
anterior mostrava o desequilíbrio. Mas **não resolve o salto de nível 8**: Tesla e Sonic Wave
continuam saindo de 113 e 93 para 8.524 e 10.881, porque o salto vem da **mecânica** (Tesla
passa a acertar todos os alvos; a onda volta e bate duas vezes), não do número. Sonic Wave ainda
é ~5,5× a Flecha no nível 8.

## 12. Redução global do DPS das armas

Os `damagePercent` de todas as armas de dano foram reduzidos pela metade; o `damagePerLevel` foi
mantido. A medição abaixo usa DPS teórico contra 1 alvo, torre nível 10, sem passivas e melhorias
0/8. O cálculo inclui combo da Gatling e fogo da Fire Ball, mas não inclui veneno da Flecha,
marcas do Canhão nem dano de área.

| Arma | `damagePercent` antes → agora | DPS 0 antes → agora | DPS 8 antes → agora |
|---|---:|---:|---:|
| Flecha | 180 → 90 | 226,8 → 113,4 | 1.101,1 → 550,5 |
| GATLING GUN | 65 → 32,5 | 369,5 → 186,8 | 3.578,8 → 1.789,4 |
| Canhão | 400 → 200 | 168 → 84 | 1.083,3 → 541,6 |
| Fire Ball | 300 → 150 | 399 → 199,5 | 2.525 → 1.262,5 |
| Tesla | 115 → 57,5 | 112,7 → 56 | 568,3 → 283,5 |
| Bumerangue | 165 → 82,5 | 115,5 → 58 | 582,3 → 290,7 |
| Sonic Wave | 80 → 40 | 56 → 28 | 362,7 → 181,8 |
| TRUCK | 160 → 80 | 224 → 112 | 1.371,6 → 685,8 |
| Cyclone | 100 → 50 | 140 → 70 | 756 → 378 |

Na simulação automática de 600 s, os mesmos três seeds avançaram das ondas **80/46/43** para
**72/22/31**. Um corte para 25% do dano atual avançou só **56/12/12**, então a redução de 50%
foi escolhida para baixar o DPS sem travar tanto a progressão. Os resultados da simulação são
estimativas: a composição aleatória de armas causa variação entre seeds.
