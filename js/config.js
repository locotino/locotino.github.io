// ============================================================
// CONFIGURAÇÃO DO JOGO — somente dados. Sem lógica e sem estado.
// Para balancear o jogo, altere os valores deste arquivo.
// ============================================================

// ---------- Armas ----------
// damagePercent: dano da arma em % do DANO BASE DA TORRE (300 = 3x o dano da torre).
// rate: multiplicador sobre INITIAL_STATS.rate.
// damagePerLevel / ratePerLevel: bônus (fração) por melhoria comprada na loja.
// Dano final = dano da torre × damagePercent/100 × (1 + melhorias × damagePerLevel).
// speed: velocidade do projétil/onda (px/s) · r: raio · len e w: comprimento e largura do cano.
// lead: velocidade usada só para antecipar a mira (bumerangue).
// A arma de fogo não ganha dano direto por nível; o bônus dela é por acertos seguidos.
//
// passiva: true = a arma NÃO atira. Ela fica apoiada na base da torre e só dá suporte
// (ouro, dano da torre ou cadência das outras). Para as passivas, o nível da melhoria é o
// único número que importa: passiva por nível = base + passivaPerLevel × nível.
// Os campos de tiro (rate, speed, r, len, w) ficam em 0/1 para não confundir.
//
// Rebalanceado (ver docs/BALANCEAMENTO.md): todas as armas ganham entre ~8× e ~29× de DPS
// do nível 0 ao 8, e a GATLING deixa de ser a única sem dano por melhoria.
export const WEAPONS = [
  { id: 'flecha', nome: 'Flecha',       desc: 'Rápida e precisa',                 damagePercent: 180, damagePerLevel: 0.245, rate: 0.9,  ratePerLevel: 0.08, speed: 600,  r: 5,  len: 34, w: 8 },
  { id: 'fogo',   nome: 'GATLING GUN', desc: 'Cadência altíssima',               damagePercent: 65, damagePerLevel: 0.125,    rate: 2.8,  ratePerLevel: 0.36, speed: 900,  r: 3,  len: 46, w: 6 },
  { id: 'canhao', nome: 'Canhão',       desc: 'Lento, dano enorme',               damagePercent: 400, damagePerLevel: 0.525,  rate: 0.3,  ratePerLevel: 0.03, speed: 600,  r: 10, len: 36, w: 20 },
  { id: 'raio',   nome: 'Fire Ball',    desc: 'Explode no alvo e incendeia',      damagePercent: 300, damagePerLevel: 0.325,  rate: 0.7,  ratePerLevel: 0.1,  speed: 1500, r: 6,  len: 30, w: 10 },
  { id: 'tesla',  nome: 'Tesla',        desc: 'Choques elétricos saltam entre alvos', damagePercent: 115, damagePerLevel: 0.225, rate: 0.7, ratePerLevel: 0.1, speed: 1500, r: 4, len: 34, w: 12 },
  { id: 'bume',   nome: 'Bumerangue',   desc: 'Orbita a torre e atravessa inimigos', damagePercent: 165, damagePerLevel: 0.225, rate: 0.5, ratePerLevel: 0.1, speed: 380, r: 9, len: 26, w: 14 },
  { id: 'onda',   nome: 'Sonic Wave',   desc: 'Pulso expansivo que atinge alvos em arco', damagePercent: 80, damagePerLevel: 0.325, rate: 0.5, ratePerLevel: 0.1, speed: 360, r: 4, len: 34, w: 12 },

  // ---------- Passivas (não atiram: apoiam a torre e as outras armas) ----------
  { id: 'mineracao', nome: 'Mineração', desc: 'Cada alvo rende mais ouro', passive: true, passivePerLevel: 0.10, effect: 'ouro' },
  { id: 'nucleo',    nome: 'Núcleo',    desc: 'Soma dano na torre (e em todas as armas)', passive: true, passivePerLevel: 0.12, effect: 'dano' },
  { id: 'ventilador', nome: 'Ventilador', desc: 'Acelera a cadência das outras armas', passive: true, passivePerLevel: 0.10, effect: 'cadencia' }
];
WEAPONS.forEach(Object.freeze);
Object.freeze(WEAPONS);

// Bônus das passivas, como fração. Começam valendo no nível 0 (sem nenhuma melhoria).
// Efeitos visuais das passivas. São SUTIS de propósito: só dão a sensação de que a passiva
// está trabalhando, sem competir com os alvos e os tiros.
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
  coinSpinSeconds: 4.5,       // uma volta completa do brilho girando na moeda
  // Bumerangue: a saída fixa ao sul da torre, por onde ele sai e volta.
  bumeranguePortLength: 26,   // comprimento do cano/portal preto ao sul
  bumeranguePortWidth: 14     // largura do portal
});

export const PASSIVE = Object.freeze({
  ouro: 0.1,      // Mineração: +10% de ouro por abate, +10% por melhoria (era +20% / +15%)
  dano: 0.15,     // Núcleo: +15% de dano na torre, +12% por melhoria
  cadencia: 0.1   // Ventilador: +10% de cadência nas outras armas, +10% por melhoria
});

// ---------- Espaços iniciais da loja ----------
// São 11 armas no total, mas só 8 espaços: cada partida sorteia um subconjunto.
export const WEAPON_SLOT_COUNT = 8;
export const WEAPON_SLOT_PRICE = 1500;
// Ouro pago ao FINALIZAR os alvos da onda dentro do tempo: limpando tudo (CLEARED) ou
// atingindo o limite de ENEMIES_PER_WAVE abates (KILL_LIMIT). Onda que termina por tempo
// esgotado (TIMEOUT) não paga.
export const WAVE_CLEAR_REWARD = 200;
// O jogador tem WEAPON_REROLLS trocas grátis por partida: roda de novo uma arma que não gostou.
// A nova pode ser a mesma (o sorteio é entre TODAS as armas, inclusive a que está saindo).
export const WEAPON_REROLLS = 3;

// ---------- Jogador ----------
export const STARTING_MONEY = WEAPON_SLOT_COUNT * WEAPON_SLOT_PRICE;
export const INITIAL_STATS = Object.freeze({
  gold: STARTING_MONEY,
  rate: 1.0,    // cadência base, multiplicada pelo rate de cada arma
  range: 260    // alcance da torre (px)
});

// ---------- Torre: dano base, nível e experiência ----------
// O incremento começa em damageIncrement e aumenta pelo mesmo valor a cada nível.
// Todas as armas calculam o dano como uma % desse valor (ver damagePercent em WEAPONS).
export const TOWER = Object.freeze({
  baseDamage: 50,      // dano base no nível 1
  damageIncrement: 2   // próximo bônus: +2, depois +4, +6...
});
// Experiência: cada alvo destruído dá XP. Para passar do nível L ao L+1 são necessários
// round(firstLevel × growth^(L - 1)) pontos. Com growth 1,12 o nível acompanha as ondas (nível
// ~39 na onda 150 em vez de 24) e o dano da torre para de estagnar. Ver BALANCEAMENTO.md, seção 9.
export const TOWER_XP = Object.freeze({
  perKill: 12,         // XP por alvo destruído (era 15; nerf de 20%)
  firstLevel: 50,      // XP para ir do nível 1 ao 2
  growth: 1.12         // cada nível exige 12% mais XP que o anterior (era 25%)
});

// ---------- Ondas e inimigos ----------
export const ENEMIES_PER_WAVE = 15;      // inimigos criados em cada onda
export const ENEMY_SPAWN_INTERVAL_SECONDS = 0.5; // intervalo entre aparições
// A partida termina quando a soma dos "espaços" dos alvos vivos passa disso (ver BOSS abaixo).
export const MAX_LIVE_TARGETS = 40;
export const WAVE_DURATION_SECONDS = 40; // tempo máximo de cada onda
export const MONEY_PER_KILL = 15;        // dinheiro por alvo destruído

// Vida do alvo = baseHp × (1 + hpGrowthLinearPerWave × (onda - 1)) × (1 + hpGrowthPerWave) ^ (onda - 1)
// A parte linear dá o aumento constante do começo (a torre sente a diferença a cada onda) e a
// composta leve (2%) garante que a vida nunca fica para trás do dano, que cresce com o nível.
// Com os valores abaixo a partida fica apertada por volta da onda 300 (antes travava na ~150).
export const ENEMY = Object.freeze({
  orbitRadius: 205,   // distância à torre (acompanha o canvas maior em index.html)
  spawnAngle: -Math.PI / 2, // todos surgem inicialmente na mesma posição
  radius: 20,
  baseHp: 400,          // vida na onda 1
  hpGrowthPerWave: 0.02, // crescimento composto por onda (por cima da parte linear)
  hpGrowthLinearPerWave: 0.15, // crescimento linear por onda (onda 2 = +15%, onda 3 = +30%...)
  baseOmega: 0.9,     // velocidade angular (rad/s)
  omegaStep: 0.05,    // cada inimigo varia a velocidade em múltiplos deste passo...
  omegaVariants: 3    // ...entre 0 e (omegaVariants - 1) passos
});

// ---------- Chefe (BOSS) ----------
// A cada BOSS.everyWaves ondas nasce um alvo especial: vida multiplicada, corpo maior e mais
// lento, prêmio maior e ocupa BOSS.liveTargetsSlots espaços de alvos vivos (um comum ocupa 1).
export const BOSS = Object.freeze({
  everyWaves: 5,          // onda 5, 10, 15... tem chefe
  hpScale: 12,            // vida = vida da onda × este valor
  radiusScale: 2.2,       // corpo maior (facilita acertar)
  omegaScale: 0.5,        // gira mais devagar
  rewardScale: 8,         // ouro pago ao derrotar = prêmio normal × este valor
  xpScale: 5,             // XP ao derrotar
  liveTargetsSlots: 10    // ocupa 10 espaços em MAX_LIVE_TARGETS
});

// ---------- Loja de armas ----------
// Custo de cada melhoria: posição 0 compra o nível 1, posição 1 compra o nível 2, etc.
export const WEAPON_SLOT_UPGRADE_COSTS = [100, 200, 500, 1100, 2100, 3600, 5700, 8500];
export const WEAPON_SLOT_UPGRADE_MAX_LEVEL = 8;

// ---------- Efeitos especiais por arma ----------
// Arma de fogo: bônus de dano por acerto consecutivo no mesmo alvo (10% no nível 0)...
export const FIRE_REPEAT_HIT_DAMAGE_BASE = 0.1;
// ...e +1 ponto percentual por melhoria. O acúmulo de acertos não tem limite.
export const FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL = 0.01;
// Flecha: % da vida máxima do alvo aplicado como veneno a cada acerto (acumula).
export const ARROW_POISON_BASE_MAX_HP_PERCENT = 0.01;
export const ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL = 0.007; // ponto percentual por melhoria
export const ARROW_POISON_DURATION_SECONDS = 1;            // renova a cada acerto
export const ARROW_POISON_TICK_INTERVAL_SECONDS = 1;       // intervalo entre pulsos de dano
export const ARROW_HOMING_TURN_RATE = 4;                   // quão rápido a flecha corrige a rota

// Fire Ball (id 'raio'): a explosão atinge quem estiver perto do alvo e deixa o alvo em chamas.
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

// Tesla, bumerangue e onda
export const TESLA_FLASH_SECONDS = 0.16;
// A Tesla é um para-raios no topo da torre: o raio sai desta altura, acima do centro da torre.
export const TESLA_ROD_HEIGHT = 46;
// A Flecha é uma pequena balestra girando na torre: os braços do arco ficam na frente do cano.
// A balestra fica no MEIO da torre e gira no próprio eixo: pequena e centrada, não é um cano
// que sai para fora como as outras armas.
export const CROSSBOW = Object.freeze({
  armLength: 11,      // metade da abertura do arco
  scale: 1.35,        // tamanho final da peça (a balestra é pequena e centrada)
  stockBack: 13,      // quanto a coronha vai para trás do eixo
  stockFront: 15      // quanto a coronha vai para a frente do eixo
});
export const BOOMERANG = Object.freeze({
  hitCooldown: 0.18    // intervalo mínimo entre colisões
});
export const WAVE_ATTACK = Object.freeze({
  baseArcDegrees: 40,
  thickness: 7,
  // Nível máximo: a onda vai até o fim do alcance e VOLTA encolhendo. A volta bate de novo em
  // todo mundo que ela encontrar (mesmo dano), então a arma ganha um segundo golpe de graça.
  returnDamagePercent: 1
});

// ---------- Mira ----------
export const AIM = Object.freeze({
  iterations: 4,   // refinamentos da antecipação
  turnSpeed: 12,   // suavização da rotação do cano
  tolerance: 0.12  // erro angular (rad) aceito para atirar
});
