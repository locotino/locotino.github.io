// Armas: dmg e rate são multiplicadores sobre S.dmg e S.rate.
// damagePerLevel e ratePerLevel definem os bônus por melhoria; ajuste cada arma separadamente.
// A arma de fogo mantém dano direto sem bônus por nível; seu bônus de acertos seguidos é independente.
  export const WEAPONS=[
    {id:'flecha', nome:'Flecha', desc:'Rápida e precisa', dmg:3, damagePerLevel:0.1, rate:1.0, ratePerLevel:0.1, speed:520, r:5, len:42, w:8},
    {id:'fogo', nome:'Arma de fogo', desc:'Cadência altíssima', dmg:1, damagePerLevel:0, rate:2.8, ratePerLevel:0.5, speed:900, r:3, len:46, w:6},
    {id:'canhao', nome:'Canhão', desc:'Lento, dano enorme', dmg:12, damagePerLevel:0.1, rate:0.25, ratePerLevel:0.1, speed:300, r:10, len:36, w:20},
    {id:'raio', nome:'Raio', desc:'Magia quase instantânea', dmg:8, damagePerLevel:0.1, rate:0.7, ratePerLevel:0.1, speed:1500, r:4, len:30, w:10},
    {id:'tesla', nome:'Tesla', desc:'Choques elétricos saltam entre alvos', dmg:4, damagePerLevel:0.1, rate:0.7, ratePerLevel:0.1, speed:1500, r:4, len:34, w:12},
    {id:'bume', nome:'Bumerangue', desc:'Acerta várias vezes até voltar', dmg:10, damagePerLevel:0.1, rate:0.5, ratePerLevel:0.1, speed:380, lead:233, r:9, len:26, w:14}
  ];

// Quantidade de inimigos criada em cada onda. Altere este valor para testar ou configurar o jogo.
export const ENEMIES_PER_WAVE=5;

// A partida termina quando os alvos vivos ultrapassam este limite.
export const MAX_LIVE_TARGETS=40;

// MELHORIAS DAS ARMAS — altere estes valores para balancear a loja.
export const WEAPON_SLOT_COUNT=3;
export const WEAPON_SLOT_PRICE=100;
// Custo de cada melhoria: posição 0 compra o nível 1, posição 1 compra o nível 2, etc.
export const WEAPON_SLOT_UPGRADE_COSTS=[100,200,500,1100,2100,3600,5700,8500];
// Limite de melhorias compráveis por arma.
export const WEAPON_SLOT_UPGRADE_MAX_LEVEL=8;
// Arma de fogo: bônus por acerto consecutivo no mesmo alvo no nível 0 (10%).
export const FIRE_REPEAT_HIT_DAMAGE_BASE=0.1;
// Cada melhoria aumenta esse bônus em 1 ponto percentual; o acúmulo de acertos não tem limite.
export const FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL=0.01;
// Flecha: vida máxima do alvo aplicada como dano a cada acerto que acumula veneno.
export const ARROW_POISON_BASE_MAX_HP_PERCENT=0.01;
// Cada melhoria da flecha aumenta o dano do veneno em 1 ponto percentual.
export const ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL=0.01;
// O veneno dura esse tempo após o último acerto e renova ao acertar novamente.
export const ARROW_POISON_DURATION_SECONDS=1;
// Intervalo entre os pulsos de dano do veneno.
export const ARROW_POISON_TICK_INTERVAL_SECONDS=1;

// Tempo máximo de cada onda em segundos.
export const WAVE_DURATION_SECONDS=60;

// Dinheiro recebido por cada alvo destruído.
export const MONEY_PER_KILL=10;
export const STARTING_MONEY=300;

// Valores iniciais do jogador
export const STATS_INICIAIS={
  gold:STARTING_MONEY,
  dmg:10,
  rate:1.0,
  range:230,
  cool:0,
  angle:0,
  kills:0,
  wave:1,
  aliveTargets:0,
  waveTimeRemaining:WAVE_DURATION_SECONDS
};