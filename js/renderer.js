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
import { drawCannonMarks, drawFloats, drawPreparationMessage, drawPauseMessage, drawGameOver } from './render/overlay.js';

function loadImage(path) {
  const image = new Image();
  image.onerror = () => console.error(`Não foi possível carregar a imagem: ${path}`);
  image.src = new URL(path, import.meta.url);
  return image;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const floorImage = loadImage('../assets/cenario.png');
  const goblinImage = loadImage('../assets/goblin.png');
  let palette = readPalette();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { palette = readPalette(); });

  // Ordem de desenho: de baixo para cima.
  function draw(state, paused = false) {
    const { width, height } = state;
    ctx.clearRect(0, 0, width, height);
    if (floorImage.complete && floorImage.naturalWidth > 0) {
      const scale = Math.max(width / floorImage.naturalWidth, height / floorImage.naturalHeight);
      const imageWidth = floorImage.naturalWidth * scale;
      const imageHeight = floorImage.naturalHeight * scale;
      ctx.drawImage(floorImage, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight);
    }
    if (!state.gameOver) {
      drawGroundGlow(ctx, palette, state); // Núcleo: brilho no chão, por baixo de tudo
      drawTower(ctx, palette, state);
      drawCannonMarks(ctx, palette, state.cannonMarks);
    }
    drawEnemies(ctx, palette, state.targets, goblinImage);
    drawSummons(ctx, palette, state.weapons);
    drawShots(ctx, palette, state.shots);
    drawFloats(ctx, palette, state.floats);
    if (!state.gameOver) drawBreeze(ctx, palette, state); // Ventilador: brisa por cima, bem fraca
    if (state.gameOver) drawGameOver(ctx, width, height, state.gameWon);
    else if (paused) drawPauseMessage(ctx, width, height);
    else if (state.stats.wave === 0) drawPreparationMessage(ctx, width, height);
    ctx.globalAlpha = 1;
  }
  return { draw };
}
