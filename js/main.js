// Ponto de entrada: monta o jogo, a interface e o desenho, e roda o loop.
import { createGame } from './game.js';
import { createGameUI } from './ui.js';
import { createRenderer } from './renderer.js';
import { isDevMode, setupDevTools } from './dev.js';
import { createAudio } from './audio.js';

const SIMULATION_STEP_SECONDS = 1 / 60;
const SIMULATION_INTERVAL_MS = 1000 / 60;

const canvas = document.getElementById('c');
const game = createGame({ width: canvas.width, height: canvas.height });
// Os números de apoio só aparecem no modo DEV (?dev ou localhost); para o jogador o cartão
// de cada arma fica com nome, nível, DPS e o botão de melhoria.
const ui = createGameUI(game, { details: isDevMode() });
const renderer = createRenderer(canvas);
const devTools = setupDevTools(game);
const audio = createAudio();

// O navegador só libera som depois de um gesto do jogador.
const unlockAudio = () => audio.unlock();
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.addEventListener('keydown', unlockAudio, { once: true });

// Botão de som: lembra a escolha entre partidas.
const soundToggle = document.getElementById('soundToggle');
const soundLabel = document.getElementById('soundLabel');
function refreshSoundButton() {
  soundToggle.setAttribute('aria-pressed', String(!audio.muted));
  soundLabel.textContent = audio.muted ? 'Som: desligado' : 'Som: ligado';
}
soundToggle.addEventListener('click', () => {
  audio.toggle();
  refreshSoundButton();
});
refreshSoundButton();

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
  audio.drain(game.state); // toca os sons que a simulação pediu (morte de alvo)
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
