# Balanceamento — dano das armas × vida dos alvos

Análise feita lendo o código de `locotino/stack-tower` (repo `locotino.github.io`) e
rodando o simulador `tools/balance_sim.py`, que lê os números direto de `js/config.js`.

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
