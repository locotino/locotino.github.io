<<<<<<< HEAD
// Armas: dmg e rate são multiplicadores sobre S.dmg e S.rate (nova arma = nova linha)
  export const WEAPONS=[
    {id:'flecha', nome:'Flecha',        desc:'Rápida e precisa',    dmg:1,   rate:1.0,  speed:520, r:5, len:42, w:8},
	{id:'fogo',   nome:'Arma de fogo',  desc:'Cadência altíssima',  dmg:0.7, rate:2.8,    speed:900, r:3, len:46, w:6},
    {id:'canhao', nome:'Canhão',        desc:'Lento, dano enorme',  dmg:12,   rate:0.25, speed:300, r:10,len:36, w:20},
    {id:'raio', nome:'Raio',      desc:'Magia quase instantânea',  dmg:8, rate:0.7, speed:1500, r:4, len:30, w:10},
    {id:'bume', nome:'Bumerangue', desc:'Acerta várias vezes até voltar', dmg:10, rate:0.5, speed:380, lead:233, r:9, len:26, w:14}
  ];

  // Libera as armas a partir de X pontos (nova arma = novo valor)
  export const UNLOCK=[0,10,30,80,120];

  // Configurações de upgrade: base é o valor inicial, mult é o multiplicador a cada upgrade
  export const UPGRADE_CONFIG = [
  {id:'dmg', nome:'Mais dano', base:10, mult:1.15},
  {id:'rate', nome:'Cadência', base:10, mult:1.30}
];

// Valores iniciais do jogador
=======
// Armas: dmg e rate são multiplicadores sobre S.dmg e S.rate (nova arma = nova linha)
  export const WEAPONS=[
    {id:'flecha', nome:'Flecha',        desc:'Rápida e precisa',    dmg:1,   rate:1.0,  speed:520, r:5, len:42, w:8},
	{id:'fogo',   nome:'Arma de fogo',  desc:'Cadência altíssima',  dmg:0.7, rate:2.8,    speed:900, r:3, len:46, w:6},
    {id:'canhao', nome:'Canhão',        desc:'Lento, dano enorme',  dmg:12,   rate:0.25, speed:300, r:10,len:36, w:20},
    {id:'raio', nome:'Raio',      desc:'Magia quase instantânea',  dmg:8, rate:0.7, speed:1500, r:4, len:30, w:10},
    {id:'bume', nome:'Bumerangue', desc:'Acerta várias vezes até voltar', dmg:10, rate:0.5, speed:380, lead:233, r:9, len:26, w:14}
  ];

  // Libera as armas a partir de X pontos (nova arma = novo valor)
  export const UNLOCK=[0,10,30,80,120];

  // Configurações de upgrade: base é o valor inicial, mult é o multiplicador a cada upgrade
  export const UPGRADE_CONFIG = [
  {id:'dmg', nome:'Mais dano', base:10, mult:1.15},
  {id:'rate', nome:'Cadência', base:10, mult:1.30}
];

// Valores iniciais do jogador
>>>>>>> 59fd84b1715eede7561e5c24d1bae0535e613464
  export const STATS_INICIAIS={gold:0,dmg:10,rate:1.0,range:230,cool:0,angle:0,kills:0};