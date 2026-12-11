// Ponto de entrada: monta o jogo, a interface e o desenho, e roda o loop.
import { createGame } from './game.js';
import { createGameUI } from './ui.js';
import { createRenderer } from './renderer.js';
import { isDevMode, setupDevTools } from './dev.js';

const SIMULATION_STEP_SECONDS = 1 / 60;
const SIMULATION_INTERVAL_MS = 1000 / 60;

const canvas = document.getElementById('c');
const game = createGame({ width: canvas.width, height: canvas.height });
// Os números de apoio só aparecem no modo DEV (?dev ou localhost); para o jogador o cartão
// de cada arma fica com nome, nível, DPS e o botão de melhoria.
const ui = createGameUI(game, { details: isDevMode() });
const renderer = createRenderer(canvas);
const devTools = setupDevTools(game);

document.getElementById('newGame').addEventListener('click', () => {
  if (!window.confirm('Começar um novo jogo? O progresso atual da partida será perdido.')) return;
  game.reset();
});

let lastSimulationTime = performance.now();
let simulationAccumulator = 0;
function updateSimulation() {
  const now = performance.now();
  simulationAccumulator += (now - lastSimulationTime) / 1000;
  lastSimulationTime = now;

  while (simulationAccumulator >= SIMULATION_STEP_SECONDS && !game.state.gameOver) {
    game.update(SIMULATION_STEP_SECONDS);
    simulationAccumulator -= SIMULATION_STEP_SECONDS;
  }
  if (game.state.gameOver) simulationAccumulator = 0;
}

setInterval(updateSimulation, SIMULATION_INTERVAL_MS);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateSimulation();
});

function frame() {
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
