// Desenho do canvas. Só LÊ o estado do jogo (game.state); nunca o altera.
// Cada assunto tem o seu módulo em js/render/:
//   common.js   paleta e medidas compartilhadas     tower.js     a torre e as armas nela
//   shots.js    projéteis e efeitos de tiro         enemies.js   alvos, chefe e chamas
//   ambient.js  brilho do chão e brisa (passivas)   overlay.js   marcas, textos e fim de jogo
import { readPalette } from './render/common.js';
import { drawGroundGlow, drawBreeze } from './render/ambient.js';
import { drawTower } from './render/tower.js';
import { drawEnemies } from './render/enemies.js';
import { drawShots, drawSummons } from './render/shots.js';
import { drawCannonMarks, drawFloats, drawPreparationMessage, drawGameOver } from './render/overlay.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let palette = readPalette();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { palette = readPalette(); });

  // Ordem de desenho: de baixo para cima.
  function draw(state) {
    const { width, height } = state;
    ctx.clearRect(0, 0, width, height);
    if (!state.gameOver) {
      drawGroundGlow(ctx, palette, state); // Núcleo: brilho no chão, por baixo de tudo
      drawTower(ctx, palette, state);
      drawCannonMarks(ctx, palette, state.cannonMarks);
    }
    drawEnemies(ctx, palette, state.targets);
    drawSummons(ctx, palette, state.weapons);
    drawShots(ctx, palette, state.shots);
    drawFloats(ctx, palette, state.floats);
    if (!state.gameOver) drawBreeze(ctx, palette, state); // Ventilador: brisa por cima, bem fraca
    if (state.gameOver) drawGameOver(ctx, width, height, state.gameWon);
    else if (state.stats.wave === 0) drawPreparationMessage(ctx, width, height);
    ctx.globalAlpha = 1;
  }
  return { draw };
}
