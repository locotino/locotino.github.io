import { WAVE_DURATION_SECONDS } from './config.js';
import { isBossWave, spawnWave, waveHpFor } from './enemies.js';

// Motivo pelo qual a onda terminou.
export const WAVE_END = Object.freeze({
  TIMEOUT: 'timeout',
  CLEARED: 'cleared',
  KILL_LIMIT: 'kill-limit'
});

export function advanceWave(state, reason) {
  const { stats, tower, floats } = state;
  stats.wave++;
  stats.waveTimeRemaining = WAVE_DURATION_SECONDS;
  state.waveHp = waveHpFor(stats.wave);

  floats.push({ x: tower.x, y: tower.y - 96, t: 2.5, txt: `Onda ${stats.wave} iniciada!`, gold: true });
  if (isBossWave(stats.wave)) {
    floats.push({ x: tower.x, y: tower.y - 120, t: 3, txt: 'CHEFE chegando!', boss: true });
  }
  if (reason === WAVE_END.TIMEOUT) {
    floats.push({ x: tower.x, y: tower.y - 72, t: 2, txt: 'Tempo esgotado', gold: true });
  }
  if (reason === WAVE_END.CLEARED) {
    state.shots = state.shots.filter(shot =>
      shot.type === 'bume' && shot.hitsRemaining > 0 && !shot.dead);
  }

  spawnWave(state);
}
