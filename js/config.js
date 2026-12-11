// Armas: dmg e rate são multiplicadores sobre S.dmg e S.rate (nova arma = nova linha)
  export const WEAPONS=[
    {id:'flecha', nome:'Flecha',        desc:'Rápida e precisa',    dmg:1,   rate:1.0,  speed:520, r:5, len:42, w:8},
	{id:'fogo',   nome:'Arma de fogo',  desc:'Cadência altíssima',  dmg:0.7, rate:2.8,    speed:900, r:3, len:46, w:6},
    {id:'canhao', nome:'Canhão',        desc:'Lento, dano enorme',  dmg:12,   rate:0.25, speed:300, r:10,len:36, w:20},
    {id:'raio', nome:'Raio',      desc:'Magia quase instantânea',  dmg:8, rate:0.7, speed:1500, r:4, len:30, w:10},
    {id:'tesla', nome:'Tesla', desc:'Choques elétricos saltam entre alvos', dmg:4, rate:0.7, speed:1500, r:4, len:34, w:12},
    {id:'bume', nome:'Bumerangue', desc:'Acerta várias vezes até voltar', dmg:10, rate:0.5, speed:380, lead:233, r:9, len:26, w:14}
  ];

// Quantidade de inimigos criada em cada onda. Altere este valor para testar ou configurar o jogo.
export const ENEMIES_PER_WAVE=5;

// A partida termina quando os alvos vivos ultrapassam este limite.
export const MAX_LIVE_TARGETS=40;

// Configuração dos espaços de armas compráveis e suas melhorias.
export const WEAPON_SLOT_COUNT=3;
export const WEAPON_SLOT_PRICE=100;
export const WEAPON_SLOT_UPGRADE_COSTS=[100,200,500,1100,2100,3600,5700,8500];
export const WEAPON_SLOT_UPGRADE_MAX_LEVEL=8;
export const WEAPON_SLOT_DAMAGE_PER_LEVEL=0.1;
export const WEAPON_SLOT_RATE_PER_LEVEL=0.1;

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