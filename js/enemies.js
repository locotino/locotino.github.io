<<<<<<< HEAD
import { STATS_INICIAIS } from './config.js';

// Crescimento de vida: +1 ponto percentual a cada 10 mortes.
// Armadura: nível +1 a cada 100 mortes (-15% de dano recebido por nível, acumulando)
export const growth = () =>
  1.01 + 0.01 * Math.floor(STATS_INICIAIS.kills / 10);
export const armorLv = () => Math.floor(STATS_INICIAIS.kills / 100);
=======
import { STATS_INICIAIS } from './config.js';

// Crescimento de vida: +1 ponto percentual a cada 10 mortes.
// Armadura: nível +1 a cada 100 mortes (-15% de dano recebido por nível, acumulando)
export const growth = () =>
  1.01 + 0.01 * Math.floor(STATS_INICIAIS.kills / 10);
export const armorLv = () => Math.floor(STATS_INICIAIS.kills / 100);
>>>>>>> 59fd84b1715eede7561e5c24d1bae0535e613464
export const armor = () => 1 - Math.pow(0.85, armorLv());