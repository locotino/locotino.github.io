// Troca de ondas: prêmio da onda vencida, avisos na tela e criação da próxima.
import { MAX_WAVES, WAVE_CLEAR_REWARD, WAVE_DURATION_SECONDS } from './config.js';
import { isBossWave, spawnWave, waveHpFor } from './enemies.js';

// Motivo pelo qual a onda terminou.
export const WAVE_END = Object.freeze({
  TIMEOUT: 'timeout',        // o tempo acabou (não paga prêmio)
  CLEARED: 'cleared',        // todos os alvos morreram
  KILL_LIMIT: 'kill-limit'   // ENEMIES_PER_WAVE abates dentro do tempo
});

export function advanceWave(state, reason) {
  const { stats, tower, floats } = state;
  if (state.gameOver) return;

  if (stats.wave >= MAX_WAVES) {
    if (reason === WAVE_END.CLEARED &&
        state.targets.length === 0 && state.enemySpawnQueue.length === 0) {
      stats.gold += WAVE_CLEAR_REWARD;
      stats.wavesCleared++;
      floats.push({
        x: tower.x, y: tower.y - 120, t: 3,
        txt: `Onda ${stats.wave} vencida! +R$ ${WAVE_CLEAR_REWARD}`, gold: true
      });
      state.gameWon = true;
      state.gameOver = true;
      state.dirty = true;
    }
    return;
  }

  const preparationEnded = stats.wave === 0;
  // Venceu a onda (limpou tudo antes do tempo): paga o prêmio da onda que está terminando.
  // Também paga quando o limite de abates é atingido dentro do tempo: os 15 alvos da onda
  // foram finalizados, mesmo que sobre algum alvo antigo de uma onda anterior no mapa.
  const wonWave = !preparationEnded &&
    (reason === WAVE_END.CLEARED || reason === WAVE_END.KILL_LIMIT);
  if (wonWave) {
    stats.gold += WAVE_CLEAR_REWARD;
    stats.wavesCleared++;
    floats.push({
      x: tower.x, y: tower.y - 120, t: 3,
      txt: `Onda ${stats.wave} vencida! +R$ ${WAVE_CLEAR_REWARD}`, gold: true
    });
  }

  // Começa a próxima onda.
  stats.wave++;
  stats.waveTimeRemaining = WAVE_DURATION_SECONDS;
  state.waveHp = waveHpFor(stats.wave);

  floats.push({ x: tower.x, y: tower.y - 96, t: 2.5, txt: `Onda ${stats.wave} iniciada!`, gold: true });
  if (isBossWave(stats.wave)) {
    floats.push({ x: tower.x, y: wonWave ? tower.y - 144 : tower.y - 120, t: 3, txt: 'CHEFE chegando!', boss: true });
  }
  if (reason === WAVE_END.TIMEOUT && !preparationEnded) {
    floats.push({ x: tower.x, y: tower.y - 72, t: 2, txt: 'Tempo esgotado', gold: true });
  }

  // Campo limpo: descarta os tiros em voo, menos os bumerangues que ainda têm acertos.
  if (reason === WAVE_END.CLEARED) {
    state.shots = state.shots.filter(shot =>
      shot.type === 'bume' && shot.hitsRemaining > 0 && !shot.dead);
  }

  spawnWave(state);
}
