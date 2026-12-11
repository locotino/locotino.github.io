// Simulação do jogo. Não toca no DOM: recebe um "dt" e atualiza o estado.
// A interface (ui.js) e o desenho (renderer.js) só LEEM game.state.
import { createState } from './state.js';
import { spawnWave, moveTargets, updateEnemySpawns } from './enemies.js';
import { advanceWave, WAVE_END } from './waves.js';
import { processArrowPoison, processFireBurn, triggerCannonMarks } from './effects.js';
import { updateWeapons } from './weapons.js';
import { updateShots } from './projectiles.js';
import { buyWeaponSlot, rerollWeaponSlot, upgradeWeaponSlot } from './shop.js';

function updateFloats(state, dt) {
  state.floats.forEach(float => { float.t -= dt; float.y -= 30 * dt; });
  state.floats = state.floats.filter(float => float.t > 0);
}

export function update(state, dt) {
  if (state.gameOver) return;
  state.gameTime += dt;

  const { stats } = state;
  stats.waveTimeRemaining = Math.max(0, stats.waveTimeRemaining - dt);
  if (stats.waveTimeRemaining <= 0) advanceWave(state, WAVE_END.TIMEOUT);
  if (state.gameOver) return;

  moveTargets(state, dt);
  updateEnemySpawns(state, dt);
  if (state.gameOver) return;
  processArrowPoison(state, dt);
  if (state.gameOver) return;
  processFireBurn(state, dt);
  if (state.gameOver) return;
  triggerCannonMarks(state);
  if (state.gameOver) return;
  updateWeapons(state, dt);
  updateShots(state, dt);
  updateFloats(state, dt);
}

// game.state é substituído em reset(); por isso a UI sempre lê game.state, nunca guarda cópia.
export function createGame(size) {
  const game = {
    state: null,
    update: dt => update(game.state, dt),
    reset() {
      game.state = createState(size);
      spawnWave(game.state);
    },
    actions: {
      buyWeaponSlot: index => buyWeaponSlot(game.state, index),
      upgradeWeaponSlot: index => upgradeWeaponSlot(game.state, index),
      rerollWeaponSlot: index => rerollWeaponSlot(game.state, index)
    }
  };
  game.reset();
  return game;
}
