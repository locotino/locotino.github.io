import { WAVE_CLEAR_REWARD, WAVE_DURATION_SECONDS } from './config.js';
import { isBossWave, spawnWave, waveHpFor } from './enemies.js';

// Motivo pelo qual a onda terminou.
export const WAVE_END = Object.freeze({
  TIMEOUT: 'timeout',
  CLEARED: 'cleared',
  KILL_LIMIT: 'kill-limit'
});

export function advanceWave(state, reason) {
  const { stats, tower, floats } = state;
  // Venceu a onda (limpou tudo antes do tempo): paga o prêmio da onda que está terminando.
  // Também paga quando o limite de abates é atingido dentro do tempo: os 15 alvos da onda
  // foram finalizados, mesmo que sobre algum alvo antigo de uma onda anterior no mapa.
  const wonWave = reason === WAVE_END.CLEARED || reason === WAVE_END.KILL_LIMIT;
  if (wonWave) {
    stats.gold += WAVE_CLEAR_REWARD;
    stats.wavesCleared = (stats.wavesCleared || 0) + 1;
    floats.push({
      x: tower.x, y: tower.y - 120, t: 3,
      txt: `Onda ${stats.wave} vencida! +R$ ${WAVE_CLEAR_REWARD}`, gold: true
    });
  }
  stats.wave++;
  stats.waveTimeRemaining = WAVE_DURATION_SECONDS;
  state.waveHp = waveHpFor(stats.wave);

  floats.push({ x: tower.x, y: tower.y - 96, t: 2.5, txt: `Onda ${stats.wave} iniciada!`, gold: true });
  if (isBossWave(stats.wave)) {
    floats.push({ x: tower.x, y: wonWave ? tower.y - 144 : tower.y - 120, t: 3, txt: 'CHEFE chegando!', boss: true });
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
