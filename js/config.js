// ============================================================
// CONFIGURAÇÃO DO JOGO — somente dados. Sem lógica e sem estado.
// Para balancear o jogo, altere os valores deste arquivo.
//
// Seções:  1. Jogador e torre   2. Armas   3. Passivas   4. Efeitos de cada arma
//          5. Inimigos e ondas  6. Chefe   7. Loja        8. Simulação e mira   9. Visual
//
// Os scripts de tools/ (Python) leem este arquivo linha a linha. Por isso:
//  - cada arma em WEAPONS fica numa linha só;
//  - as constantes seguem o formato "export const NOME = ...".
// Mais sobre a análise de balanceamento: docs/BALANCEAMENTO.md.
// ============================================================


// ============================================================
// 1. JOGADOR E TORRE
// ============================================================

// A loja tem WEAPON_SLOT_COUNT espaços. Existem 13 armas (9 de ataque + 4 passivas), então
// cada partida sorteia só um subconjunto delas.
export const WEAPON_SLOT_COUNT = 8;
export const WEAPON_SLOT_PRICE = 1500;

// O jogador começa com dinheiro para encher todos os espaços de uma vez.
export const STARTING_MONEY = WEAPON_SLOT_COUNT * WEAPON_SLOT_PRICE;

export const INITIAL_STATS = Object.freeze({
  gold: STARTING_MONEY,
  rate: 1.0,    // cadência base, multiplicada pelo rate de cada arma
  range: 260    // alcance da torre (px)
});

// ---------- Nível e dano base da torre ----------
// O dano base cresce a cada nível, com incrementos crescentes: o primeiro nível rende
// +damageIncrement, o segundo +2×, o terceiro +3×... (2, 4, 6...). Ou seja:
//   dano(L) = baseDamage + damageIncrement × (L-1) × L / 2
// Todas as armas calculam o dano como uma % desse valor (ver damagePercent em WEAPONS).
export const TOWER = Object.freeze({
  maxLevel: 200,       // nível máximo da torre
  baseDamage: 50,      // dano base no nível 1
  damageIncrement: 2   // próximo bônus: +2, depois +4, +6...
});

// ---------- Experiência da torre ----------
// O XP por abate cresce com a mesma curva quartica das ondas. Com todos os abates,
// esses valores permitem chegar perto do nível máximo ao concluir a onda 100.
// Para passar do nível L ao L+1 são necessários
//   round(firstLevel × growth^(L-1))  pontos.
export const TOWER_XP = Object.freeze({
  perKill: 12,         // XP base por alvo destruído
  waveGrowthAmount: 54000, // XP adicional na curva até a onda 100
  firstLevel: 50,      // XP para ir do nível 1 ao 2
  growth: 1.05         // cada nível exige 5% mais XP que o anterior
});

// ---------- Dinheiro ----------
export const MONEY_PER_KILL = 15;        // dinheiro por alvo destruído (a Mineração multiplica)
// Prêmio pago ao FINALIZAR os alvos da onda dentro do tempo: limpando tudo (CLEARED) ou
// atingindo o limite de ENEMIES_PER_WAVE abates (KILL_LIMIT). Onda que termina por tempo
// esgotado (TIMEOUT) não paga. A Mineração NÃO multiplica este prêmio.
export const WAVE_CLEAR_REWARD = 200;


// ============================================================
// 2. ARMAS
// ============================================================
// Campos de cada arma:
//   class           categoria; se omitida, recebe 'ativa' ou 'passiva' conforme o tipo da arma
//   damagePercent   dano em % do DANO BASE DA TORRE (300 = 3× o dano da torre)
//   damagePerLevel  bônus de dano (fração) por melhoria comprada na loja
//   rate            multiplicador sobre INITIAL_STATS.rate (tiros por segundo = rate × cadência)
//   ratePerLevel    bônus de cadência (fração) por melhoria
//   speed           velocidade do projétil/onda (px/s)
//   r               raio do projétil · len e w: comprimento e largura do cano (visual)
//   lead            velocidade usada só para antecipar a mira (opcional)
//
// Dano final = dano da torre × (1 + bônus do Núcleo) × damagePercent/100 × (1 + melhorias × damagePerLevel)
// Rebalanceado em docs/BALANCEAMENTO.md: todas as armas ganham entre ~8× e ~29× de DPS do
// nível 0 ao 8, e a GATLING deixa de ser a única sem dano por melhoria.
//
// passive: true = a arma NÃO atira. Ela dá suporte às outras armas ou à economia:
//   bônus = PASSIVE[effect] + passivePerLevel × nível
// e os campos de tiro simplesmente não existem.
export const WEAPONS = [
  // ---------- Armas de ataque ----------
  { id: 'flecha', nome: 'Flecha',       desc: 'Rápida e precisa',                 damagePercent: 100,   damagePerLevel: 0.2, rate: 0.8,  ratePerLevel: 0.08, speed: 600,  r: 5,  len: 34, w: 8 },
  { id: 'fogo',   nome: 'GATLING GUN', desc: 'Cadência altíssima',               damagePercent: 32.5, damagePerLevel: 0.115, rate: 2.8,  ratePerLevel: 0.36, speed: 900,  r: 3,  len: 46, w: 6 },
  { id: 'canhao', nome: 'Canhão',       desc: 'Lento, dano enorme',               damagePercent: 200,  damagePerLevel: 0.500, rate: 0.3,  ratePerLevel: 0.03, speed: 600,  r: 10, len: 36, w: 20 },
  { id: 'raio',   nome: 'Fire Ball',    desc: 'Explode no alvo e incendeia',      damagePercent: 140,  damagePerLevel: 0.3, rate: 0.8,  ratePerLevel: 0.1,  speed: 1500, r: 6,  len: 30, w: 10 },
  { id: 'tesla',  nome: 'Tesla',        desc: 'Choques elétricos saltam entre alvos', damagePercent: 50, damagePerLevel: 0.2, rate: 0.7,  ratePerLevel: 0.1, speed: 1500, r: 4, len: 34, w: 12 },
  { id: 'bume',   nome: 'Bumerangue',   desc: 'Orbita a torre e atravessa inimigos', class: 'summon', damagePercent: 82.5, damagePerLevel: 0.225, rate: 0.5,  ratePerLevel: 0.1, speed: 380, r: 9,  len: 26, w: 14 },
  { id: 'onda',   nome: 'Sonic Wave',  desc: 'Pulso expansivo que atinge alvos em arco', damagePercent: 40,   damagePerLevel: 0.33, rate: 0.5, ratePerLevel: 0.1, speed: 360, r: 4, len: 34, w: 12 },
  { id: 'truck',  nome: 'TRUCK',       desc: 'Tanque orbital que causa dano e lentidão por contato', class: 'summon', damagePercent: 70, damagePerLevel: 0.25, rate: 1.0, ratePerLevel: 0.1 },
  { id: 'cyclone', nome: 'Cyclone',    desc: 'Dois ciclones giram em sentidos opostos e causam dano por contato', class: 'summon', damagePercent: 70, damagePerLevel: 0.25, rate: 1.0, ratePerLevel: 0.1 },

  // ---------- Passivas (não atiram: apoiam a torre e as outras armas) ----------
  { id: 'mineracao', nome: 'Mineração', desc: 'Cada alvo rende mais ouro', passive: true, passivePerLevel: 0.10, effect: 'ouro' },
  { id: 'nucleo',    nome: 'Núcleo',    desc: 'Soma dano na torre (e em todas as armas)', passive: true, passivePerLevel: 0.10, effect: 'dano' },
  { id: 'ventilador', nome: 'Ventilador', desc: 'Acelera armas ativas e reduz dano ativo e summon', passive: true, passivePerLevel: 0.10, effect: 'cadencia' },
  { id: 'arise', nome: 'Arise', desc: 'Aumenta o dano summon e reduz o dano das armas ativas', class: 'passiva', passive: true, passivePerLevel: 0.05, effect: 'arise' }
];
WEAPONS.forEach(weapon => {
  if (!weapon.class) weapon.class = weapon.passive ? 'passiva' : 'ativa';
  Object.freeze(weapon);
});
Object.freeze(WEAPONS);


// ============================================================
// 3. PASSIVAS
// ============================================================
// Bônus (fração) que cada passiva já dá no nível 0, sem nenhuma melhoria.
// Ventilador usa o valor para acelerar ativa e reduzir dano ativa/summon. Arise aumenta summon
// e reduz ativa pelo mesmo valor; os incrementos de ambos ficam nas armas em WEAPONS.
export const PASSIVE = Object.freeze({
  ouro: 0.1,      // Mineração:  +10% de ouro por abate  (+10% por melhoria)
  dano: 0.15,     // Núcleo:     +15% de dano da torre   (+12% por melhoria)
  cadencia: 0.1,  // Ventilador: +10% cadência ativa e -10% dano ativo/summon (+10% por melhoria)
  arise: 0.1      // Arise:      +10% summon / -10% ativa (+5%/-5% por melhoria)
});


// ============================================================
// 4. EFEITOS ESPECIAIS DE CADA ARMA
// ============================================================

// ---------- GATLING GUN (id 'fogo'): combo ----------
// Bônus de dano por acerto consecutivo no mesmo alvo (10% no nível 0)...
export const FIRE_REPEAT_HIT_DAMAGE_BASE = 0.1;
// ...e +1 ponto percentual por melhoria. O acúmulo de acertos não tem limite.
export const FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL = 0.01;

// ---------- Flecha: veneno ----------
// % da vida máxima do alvo aplicado como veneno a cada acerto (acumula).
export const ARROW_POISON_BASE_MAX_HP_PERCENT = 0.008;
export const ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL = 0.007; // ponto percentual por melhoria
export const ARROW_POISON_DURATION_SECONDS = 1;            // duração no nível 0
export const ARROW_POISON_LEVEL_7_DURATION_SECONDS = 3;
export const ARROW_POISON_LEVEL_8_DURATION_SECONDS = 5;    // salto especial no nível máximo
export const ARROW_POISON_DURATION_PER_LEVEL_SECONDS =
  (ARROW_POISON_LEVEL_7_DURATION_SECONDS - ARROW_POISON_DURATION_SECONDS) / 7;
export const ARROW_POISON_TICK_INTERVAL_SECONDS = 1;       // intervalo entre pulsos de dano
export const ARROW_HOMING_TURN_RATE = 4;                   // quão rápido a flecha corrige a rota

// ---------- Fire Ball (id 'raio'): explosão + fogo ----------
// A explosão atinge quem estiver perto do alvo e deixa o alvo em chamas.
// O dano de fogo NÃO acumula: aplicar de novo só reinicia o tempo. Todos os valores são
// relativos ao dano do tiro, para escalar com a torre e com as melhorias da arma.
export const FIREBALL = Object.freeze({
  splashPercent: 0.5,        // dano da explosão nos vizinhos = 50% do tiro
  splashRadius: 70,          // raio da explosão (px) a partir do centro do alvo
  burnPercent: 0.25,         // fogo por segundo = 25% do dano do tiro...
  burnPercentPerLevel: 0.02, // ...+2 pontos percentuais por melhoria
  burnSeconds: 3,            // quanto tempo o alvo fica marcado (renovado a cada acerto)
  burnTickSeconds: 0.5       // o fogo aplica o dano em pulsos de meio segundo
});

// ---------- Tesla ----------
export const TESLA_FLASH_SECONDS = 0.16; // duração do clarão do raio
export const TESLA_REPEAT_DELAY_SECONDS = 0.5; // atraso do raio extra no nível máximo
export const TESLA_REPEAT_DAMAGE_MULTIPLIER = 1.2; // dano extra relativo ao primeiro acerto
// A Tesla é um para-raios no topo da torre: o raio sai desta altura, acima do centro da torre.
export const TESLA_ROD_HEIGHT = 46;

// ---------- Bumerangue ----------
// O bumerangue nasce e volta por uma saída fixa ao sul da torre (um cano/portal preto).
// portLength define de ONDE ele sai: é regra de jogo, e o desenho usa os mesmos números.
export const BOOMERANG = Object.freeze({
  hitCooldown: 0.18,   // intervalo mínimo entre colisões
  portLength: 26,      // distância da saída ao centro da torre (px)
  portWidth: 14        // largura do portal (só visual)
});

// ---------- Sonic Wave ----------
export const WAVE_ATTACK = Object.freeze({
  baseArcDegrees: 40,   // abertura do arco no nível 0 (cresce até 360° no nível máximo)
  thickness: 7,         // espessura da linha desenhada
  // Nível máximo: a onda vai até o fim do alcance e VOLTA encolhendo. A volta bate de novo em
  // todo mundo que ela encontrar (mesmo dano), então a arma ganha um segundo golpe de graça.
  returnDamagePercent: 1
});

// ---------- TRUCK (classe summon) ----------
export const TRUCK = Object.freeze({
  orbitRadius: 190,
  orbitSpeed: 0.25, // rad/s, positivo para girar no mesmo sentido dos alvos
  radius: 18,
  slowPercent: 0.5, // lentidão aplicada durante o contato (80%)
  visualScale: 2
});

// ---------- Cyclone (dois summons em órbitas opostas) ----------
export const CYCLONE = Object.freeze({
  orbitRadius: 190,
  orbitSpeed: 0.7, // menor que a velocidade base dos alvos (0.9 rad/s)
  radius: 18
});


// ============================================================
// 5. INIMIGOS E ONDAS
// ============================================================
export const ENEMIES_PER_WAVE = 15;                // inimigos criados em cada onda
export const ENEMY_SPAWN_INTERVAL_SECONDS = 0.5;   // intervalo entre aparições
export const PREPARATION_DURATION_SECONDS = 20;    // preparação antes da onda 1
export const WAVE_DURATION_SECONDS = 40;           // tempo máximo de cada onda
export const MAX_WAVES = 100;                       // a última onda termina ao eliminar todos os inimigos
// A partida termina quando a soma dos "espaços" dos alvos vivos passa disso (ver BOSS).
export const MAX_LIVE_TARGETS = 40;

// Vida = baseHp + hpGrowthAmount × ((onda - 1) / 100)^4.
export const ENEMY = Object.freeze({
  orbitRadius: 205,             // distância à torre (acompanha o canvas maior em index.html)
  orbitRadiusMin: 120,          // piso do raio em canvas pequeno (celular em retrato)
  orbitRadiusScreenShare: 0.39, // fração do menor lado do canvas usada pela órbita
  spawnAngle: -Math.PI / 2,     // todos surgem inicialmente na mesma posição
  radius: 20,
  baseHp: 200,                  // vida na onda 1
  hpGrowthAmount: 19800000,     // aumento da curva quartica ate a onda 100
  baseOmega: 0.9,               // velocidade angular (rad/s)
  omegaStep: 0.05,              // cada inimigo varia a velocidade em múltiplos deste passo...
  omegaVariants: 3              // ...entre 0 e (omegaVariants - 1) passos
});


// ============================================================
// 6. CHEFE (BOSS)
// ============================================================
// A cada BOSS.everyWaves ondas nasce um alvo especial, blindado e com recompensa fixa.
export const ARMOR_DAMAGE_REDUCTION_PER_POINT = 0.05;
export const BOSS = Object.freeze({
  everyWaves: 10,         // onda 10, 20, 30... tem chefe
  baseHp: 99001,          // vida base; soma a mesma curva quartica dos inimigos comuns
  radiusScale: 2.2,       // corpo maior (facilita acertar)
  omegaScale: 0.5,        // gira mais devagar
  goldReward: 3000,       // recompensa fixa, não afetada pela Mineração
  armor: 10,               // cada ponto reduz o dano recebido em 5% (25% no total)
  xpScale: 5,             // XP ao derrotar = XP normal × este valor
  liveTargetsSlots: 10    // ocupa 10 espaços em MAX_LIVE_TARGETS
});


// ============================================================
// 7. LOJA DE ARMAS
// ============================================================
// Custo de cada melhoria: posição 0 compra o nível 1, posição 1 compra o nível 2, etc.
export const WEAPON_SLOT_UPGRADE_COSTS = [100, 200, 500, 1100, 2100, 3600, 5700, 8500];
export const WEAPON_SLOT_UPGRADE_MAX_LEVEL = 8;
// O jogador tem WEAPON_REROLLS trocas grátis por partida: roda de novo uma arma que não gostou.
// A substituta é sorteada entre armas ainda não equipadas; a atual volta à pool após a troca.
export const WEAPON_REROLLS = 3;


// ============================================================
// 8. SIMULAÇÃO E MIRA
// ============================================================
// A simulação roda em passos fixos. Se o navegador atrasar (ou a aba ficar escondida), o jogo
// recupera o tempo perdido, mas só até maxCatchUpSeconds: depois de horas com o computador
// suspenso ele não tenta simular tudo de uma vez (o que travaria a página).
export const SIMULATION = Object.freeze({
  stepSeconds: 1 / 60,
  maxCatchUpSeconds: 600   // 10 minutos
});

export const AIM = Object.freeze({
  iterations: 4,   // refinamentos da antecipação
  turnSpeed: 12,   // suavização da rotação do cano
  tolerance: 0.12  // erro angular (rad) aceito para atirar
});


// ============================================================
// 9. VISUAL (só afeta o desenho, não a simulação)
// ============================================================

// ---------- Efeitos das passivas ----------
// São SUTIS de propósito: só dão a sensação de que a passiva está trabalhando, sem competir
// com os alvos e os tiros.
export const PASSIVE_FX = Object.freeze({
  // Ventilador: uma brisa atravessa a tela de tempos em tempos.
  breezeIntervalSeconds: 4,   // tempo entre uma brisa e a próxima
  breezeSeconds: 6,           // quanto tempo a brisa leva para cruzar a tela
  breezeLines: 7,             // quantas linhas de vento por brisa
  breezeOpacity: 0.22,        // bem fraca, só para sugerir movimento
  // Núcleo: o chão em volta da torre brilha.
  coreGlowRadius: 150,        // alcance do brilho (do centro da torre)
  coreGlowOpacity: 0.26,      // brilho máximo
  coreGlowPulseSeconds: 3.2,  // respiração do brilho
  // Mineração: o topo da torre vira uma moeda de ouro que gira de leve.
  coinRadius: 13,
  coinSpinSeconds: 4.5        // uma volta completa do brilho girando na moeda
});

// ---------- Balestra da Flecha ----------
// A Flecha é uma pequena balestra girando no MEIO da torre, no próprio eixo: pequena e
// centrada, não é um cano que sai para fora como as outras armas.
export const CROSSBOW = Object.freeze({
  armLength: 11,      // metade da abertura do arco
  scale: 1.35,        // tamanho final da peça
  stockBack: 13,      // quanto a coronha vai para trás do eixo
  stockFront: 15      // quanto a coronha vai para a frente do eixo
});
