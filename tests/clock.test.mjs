// Testes do relógio da simulação (js/clock.js): passos fixos e limite de tempo recuperado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulationClock } from '../js/clock.js';
import { SIMULATION } from '../js/config.js';

const STEP = SIMULATION.stepSeconds;
const makeClock = (extra = {}) => createSimulationClock({ ...SIMULATION, startMs: 0, ...extra });

test('um segundo real vira ~60 passos de simulação', () => {
  const clock = makeClock();
  const seen = [];
  const steps = clock.tick(1000, step => seen.push(step));
  assert.ok(Math.abs(steps - 60) <= 1, `rodou ${steps} passos`);
  assert.ok(seen.every(step => step === STEP), 'todo passo tem o tamanho fixo');
});

test('o tempo que não completa um passo fica guardado para o próximo tick', () => {
  const clock = makeClock();
  assert.equal(clock.tick(10, () => {}), 0, '10 ms não completam um passo de ~16,7 ms');
  assert.equal(clock.tick(20, () => {}), 1, 'os 10 ms guardados + 10 ms novos completam um passo');
});

test('depois de muito tempo parado, recupera só o máximo permitido e descarta o resto', () => {
  const clock = makeClock();
  let steps = 0;
  const twoHoursMs = 2 * 60 * 60 * 1000;
  clock.tick(twoHoursMs, () => { steps++; });
  const maxSteps = SIMULATION.maxCatchUpSeconds / STEP;
  assert.ok(Math.abs(steps - maxSteps) <= 1, `rodou ${steps} passos, o máximo é ${maxSteps}`);
  assert.ok(Math.abs(clock.discardedSeconds - (7200 - SIMULATION.maxCatchUpSeconds)) < 1e-6);
  // e o próximo tick volta ao normal: nada sobrou do atraso
  assert.equal(clock.tick(twoHoursMs + 16.7, () => {}), 1);
});

test('partida encerrada: para de simular e não acumula tempo', () => {
  const clock = makeClock();
  let over = false;
  let steps = 0;
  clock.tick(1000, () => { steps++; if (steps === 5) over = true; }, () => over);
  assert.equal(steps, 5, 'parou assim que o jogo acabou');
  assert.equal(clock.tick(5000, () => { steps++; }, () => over), 0);
  over = false;
  assert.equal(clock.tick(5016.7, () => {}, () => over), 1, 'ao recomeçar, não há atraso acumulado');
});

test('sem startMs, o primeiro tick só marca o início', () => {
  const clock = createSimulationClock({ ...SIMULATION });
  assert.equal(clock.tick(123456, () => {}), 0);
});

test('o limite configurado é de 10 minutos (cabe numa recuperação de ~0,5 s)', () => {
  assert.equal(SIMULATION.maxCatchUpSeconds, 600);
  assert.equal(SIMULATION.stepSeconds, 1 / 60);
});
