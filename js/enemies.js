import { STATS_INICIAIS } from './config.js?v=38';

// Crescimento de vida: a partir da onda 1, soma 1 ponto percentual a cada nova onda.
export const growth = (wave = STATS_INICIAIS.wave) =>
  1.01 + 0.01 * Math.max(0, wave - 1);