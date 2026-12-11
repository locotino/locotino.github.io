// Ponto de entrada: monta o jogo, a interface e o desenho, e roda o loop.
import { createGame } from './game.js';
import { createGameUI } from './ui.js';
import { createRenderer } from './renderer.js';
import { setupDevTools } from './dev.js';

const MAX_FRAME_SECONDS = 0.05; // evita saltos grandes se a aba ficar em segundo plano

const canvas = document.getElementById('c');
const game = createGame({ width: canvas.width, height: canvas.height });
const ui = createGameUI(game);
const renderer = createRenderer(canvas);
const devTools = setupDevTools(game);

document.getElementById('newGame').addEventListener('click', () => {
  if (!window.confirm('Começar um novo jogo? O progresso atual da partida será perdido.')) return;
  game.reset();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
  last = now;

  game.update(dt);
  if (game.state.dirty) { // só redesenha a interface quando algo importante mudou
    ui.refresh();
    if (devTools) devTools.refresh();
    game.state.dirty = false;
  }
  ui.tick();
  renderer.draw(game.state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
