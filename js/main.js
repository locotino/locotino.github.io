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

// ---------- Tamanho do canvas conforme a tela ----------
// O jogo usa o tamanho do canvas como sistema de coordenadas. Num celular em retrato um
// canvas 960×520 ficaria minúsculo na altura, então ele fica mais quadrado e com menos
// pixels: o CSS estica de volta para a largura da tela.
function canvasSizeForViewport() {
  const largura = Math.min(window.innerWidth, 1000);
  if (largura <= 600) return { width: 480, height: 420 };   // celular em retrato
  if (largura <= 900) return { width: 720, height: 460 };   // celular deitado / tablet pequeno
  return { width: 960, height: 520 };                       // desktop
}
const tamanhoInicial = canvasSizeForViewport();
canvas.width = tamanhoInicial.width;
canvas.height = tamanhoInicial.height;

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

// ---------- Menu no celular ----------
// Abaixo de 900px o menu lateral vira uma barra no topo e a lista abre pelo botão "Menu".
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
function refreshMenuToggle() {
  // O botão só aparece no layout estreito; no desktop a lista fica sempre aberta.
  const narrow = window.matchMedia('(max-width:900px)').matches;
  menuToggle.hidden = !narrow;
  if (!narrow) {
    sidebar.classList.remove('menu-open');
    menuToggle.setAttribute('aria-expanded', 'false');
  }
}
menuToggle.addEventListener('click', () => {
  const open = sidebar.classList.toggle('menu-open');
  menuToggle.setAttribute('aria-expanded', String(open));
});
// Escolher uma ação fecha a lista para o jogo aparecer de novo.
sidebar.addEventListener('click', event => {
  if (!event.target.closest('.menu-items button')) return;
  if (!sidebar.classList.contains('menu-open')) return;
  sidebar.classList.remove('menu-open');
  menuToggle.setAttribute('aria-expanded', 'false');
});
window.addEventListener('resize', refreshMenuToggle);
refreshMenuToggle();

// ---------- Painel de dano no celular ----------
// No desktop ele é uma coluna à direita (sempre aberto). Em tela estreita começa fechado
// para o jogo caber na tela, e o jogador abre pelo título.
const damagePanel = document.getElementById('damagePanel');
const narrowScreen = window.matchMedia('(max-width:900px)');
function applyDamagePanelDefault() {
  damagePanel.open = !narrowScreen.matches;
}
applyDamagePanelDefault();
narrowScreen.addEventListener('change', applyDamagePanelDefault);

// ---------- Girar o celular / mudar o tamanho da janela ----------
// O tamanho do canvas é a referência das posições do jogo. Mudou de faixa: começa uma partida
// nova com o canvas do tamanho certo, senão os alvos orbitariam fora da área visível.
function resizeCanvasIfNeeded() {
  const novo = canvasSizeForViewport();
  if (novo.width === canvas.width && novo.height === canvas.height) return;
  canvas.width = novo.width;
  canvas.height = novo.height;
  game.reset();
  paused = false;
  refreshPauseButton();
}
window.addEventListener('resize', resizeCanvasIfNeeded);
window.addEventListener('orientationchange', resizeCanvasIfNeeded);
resizeCanvasIfNeeded();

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
