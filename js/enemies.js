import {
  ENEMIES_PER_WAVE, MAX_LIVE_TARGETS, ENEMY, ARROW_POISON_TICK_INTERVAL_SECONDS
} from './config.js';

// Crescimento composto: ajuste baseHp e hpGrowthPerWave em config.js para balancear.
export const growth = (wave = 1) => (1 + ENEMY.hpGrowthPerWave) ** Math.max(0, wave - 1);
export const waveHpFor = wave => Math.round(ENEMY.baseHp * growth(wave));

// Cria os inimigos da onda atual, distribuídos em círculo ao redor da torre.
export function spawnWave(state) {
  const { tower, targets } = state;
  const firstIndex = targets.length;
  for (let i = 0; i < ENEMIES_PER_WAVE; i++) {
    const id = state.nextEnemyId++;
    const theta = (Math.PI * 2 * (firstIndex + i) / ENEMIES_PER_WAVE) - Math.PI / 2;
    targets.push({
      id,
      x: tower.x + Math.cos(theta) * ENEMY.orbitRadius,
      y: tower.y + Math.sin(theta) * ENEMY.orbitRadius,
      theta,
      omega: ENEMY.baseOmega + ((id + 1) % ENEMY.omegaVariants) * ENEMY.omegaStep,
      R: ENEMY.orbitRadius,
      r: ENEMY.radius,
      maxHp: state.waveHp,
      hp: state.waveHp,
      flash: 0,
      poisonPercent: 0,
      poisonTimeRemaining: 0,
      poisonTickRemaining: ARROW_POISON_TICK_INTERVAL_SECONDS
    });
  }
  state.stats.aliveTargets = targets.length;
  if (targets.length > MAX_LIVE_TARGETS) state.gameOver = true;
  state.dirty = true;
}

// Todos os alvos orbitam a torre.
export function moveTargets(state, dt) {
  const { tower } = state;
  for (const enemy of state.targets) {
    enemy.theta += enemy.omega * dt;
    enemy.x = tower.x + Math.cos(enemy.theta) * enemy.R;
    enemy.y = tower.y + Math.sin(enemy.theta) * enemy.R;
    enemy.flash = Math.max(0, enemy.flash - dt);
  }
}
