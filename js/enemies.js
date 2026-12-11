import {
  ENEMIES_PER_WAVE, ENEMY_SPAWN_INTERVAL_SECONDS, MAX_LIVE_TARGETS, ENEMY,
  ARROW_POISON_TICK_INTERVAL_SECONDS
} from './config.js';

// Vida do alvo: parte linear (hpGrowthLinearPerWave, por onda) + parte composta (hpGrowthPerWave).
// Com hpGrowthLinearPerWave = 0 isso volta a ser o crescimento só composto de antes.
// Ajuste baseHp e os dois crescimentos em config.js para balancear.
export const growth = (wave = 1) => {
  const steps = Math.max(0, wave - 1);
  return (1 + ENEMY.hpGrowthLinearPerWave * steps) * (1 + ENEMY.hpGrowthPerWave) ** steps;
};
export const waveHpFor = wave => Math.round(ENEMY.baseHp * growth(wave));

function spawnEnemy(state, hp) {
  const { tower, targets } = state;
  const id = state.nextEnemyId++;
  const theta = ENEMY.spawnAngle;
  targets.push({
    id,
    x: tower.x + Math.cos(theta) * ENEMY.orbitRadius,
    y: tower.y + Math.sin(theta) * ENEMY.orbitRadius,
    theta,
    omega: ENEMY.baseOmega + ((id + 1) % ENEMY.omegaVariants) * ENEMY.omegaStep,
    R: ENEMY.orbitRadius,
    r: ENEMY.radius,
    maxHp: hp,
    hp,
    flash: 0,
    poisonPercent: 0,
    poisonTimeRemaining: 0,
    poisonTickRemaining: ARROW_POISON_TICK_INTERVAL_SECONDS
  });
  state.stats.aliveTargets = targets.length;
  if (targets.length > MAX_LIVE_TARGETS) state.gameOver = true;
  state.dirty = true;
}

// Cada chamada acrescenta um grupo; a fila preserva os grupos já iniciados.
export function spawnWave(state) {
  const batch = {
    remaining: ENEMIES_PER_WAVE,
    hp: state.waveHp,
    cooldown: ENEMY_SPAWN_INTERVAL_SECONDS
  };
  if (state.enemySpawnQueue.length === 0) {
    spawnEnemy(state, batch.hp);
    batch.remaining--;
  }
  if (batch.remaining > 0) state.enemySpawnQueue.push(batch);
}

export function updateEnemySpawns(state, dt) {
  if (state.enemySpawnQueue.length === 0 || state.gameOver) return;
  let elapsed = dt;
  while (state.enemySpawnQueue.length > 0) {
    const batch = state.enemySpawnQueue[0];
    if (elapsed + 1e-12 < batch.cooldown) {
      batch.cooldown -= elapsed;
      return;
    }

    elapsed = Math.max(0, elapsed - batch.cooldown);
    spawnEnemy(state, batch.hp);
    batch.remaining--;
    if (state.gameOver) return;
    if (batch.remaining === 0) {
      state.enemySpawnQueue.shift();
    } else {
      batch.cooldown = ENEMY_SPAWN_INTERVAL_SECONDS;
    }
  }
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
