// Ponto de entrada: monta o jogo, a interface e o desenho, e roda os dois laços.
//
//   Simulação (setInterval, 60x/s)   avança o jogo em passos fixos, mesmo com a aba escondida
//   Quadro (requestAnimationFrame)   toca sons, atualiza a interface e desenha o canvas
import { createGame } from './game.js';
import { createGameUI } from './ui.js';
import { createRenderer } from './renderer.js';
import { isDevMode, setupDevTools } from './dev.js';
import { createAudio } from './audio.js';
import { createSimulationClock } from './clock.js';
import { SIMULATION } from './config.js';

const canvas = document.getElementById('c');
const game = createGame({ width: canvas.width, height: canvas.height });
// Os números de apoio só aparecem no modo DEV (?dev ou localhost); para o jogador o cartão
// de cada arma fica com nome, nível, DPS e a dica de preço.
const ui = createGameUI(game, { showDetails: isDevMode() });
const renderer = createRenderer(canvas);
const devTools = setupDevTools(game);
const audio = createAudio();
let paused = false;

const pauseButton = document.getElementById('pauseToggle');
const pauseLabel = document.getElementById('pauseLabel');
const pauseHint = document.getElementById('pauseHint');
function refreshPauseButton() {
  pauseButton.setAttribute('aria-pressed', String(paused));
  pauseLabel.textContent = paused ? 'Continuar jogo' : 'Pausar jogo';
  pauseHint.textContent = paused ? 'Clique para retomar a partida' : 'Clique para pausar a partida';
  pauseButton.disabled = game.state.gameOver;
}
pauseButton.addEventListener('click', () => {
  if (game.state.gameOver) return;
  paused = !paused;
  refreshPauseButton();
});
refreshPauseButton();

// ---------- Som ----------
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

// ---------- Novo jogo ----------
document.getElementById('newGame').addEventListener('click', () => {
  if (!window.confirm('Começar um novo jogo? O progresso atual da partida será perdido.')) return;
  game.reset();
  paused = false;
  refreshPauseButton();
});

// ---------- Laço da simulação ----------
// Usa o relógio real: se o navegador atrasar (ou a aba voltar do segundo plano), roda os
// passos fixos que faltam para "alcançar" o tempo que passou, até SIMULATION.maxCatchUpSeconds
// (ver js/clock.js).
const clock = createSimulationClock({ ...SIMULATION, startMs: performance.now() });
function updateSimulation() {
  clock.tick(performance.now(), step => game.update(step), () => paused || game.state.gameOver);
}

setInterval(updateSimulation, SIMULATION.stepSeconds * 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateSimulation(); // aba voltou: recupera o tempo perdido
});

// ---------- Laço do quadro ----------
function frame() {
  audio.drain(game.state); // toca os sons que a simulação enfileirou
  if (game.state.dirty) { // só redesenha a interface quando algo importante mudou
    ui.refresh();
    if (devTools) devTools.refresh();
    refreshPauseButton();
    game.state.dirty = false;
  }
  ui.tick();
  renderer.draw(game.state, paused);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
