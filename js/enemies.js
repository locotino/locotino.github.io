import {
  ENEMIES_PER_WAVE, ENEMY_SPAWN_INTERVAL_SECONDS, MAX_LIVE_TARGETS, ENEMY, BOSS,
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

// Quanto um alvo ocupa do limite de alvos vivos: o chefe vale por vários comuns.
export const liveSlotsOf = enemy => enemy.boss ? BOSS.liveTargetsSlots : 1;

// Soma dos espaços ocupados (é isso que a interface mostra em "Alvos vivos").
export const liveSlotsUsed = targets =>
  targets.reduce((total, enemy) => total + liveSlotsOf(enemy), 0);

function spawnEnemy(state, hp, boss = false) {
  const { tower, targets } = state;
  const id = state.nextEnemyId++;
  const theta = ENEMY.spawnAngle;
  const radius = boss ? ENEMY.radius * BOSS.radiusScale : ENEMY.radius;
  targets.push({
    id,
    x: tower.x + Math.cos(theta) * ENEMY.orbitRadius,
    y: tower.y + Math.sin(theta) * ENEMY.orbitRadius,
    theta,
    omega: (ENEMY.baseOmega + ((id + 1) % ENEMY.omegaVariants) * ENEMY.omegaStep) *
      (boss ? BOSS.omegaScale : 1),
    R: ENEMY.orbitRadius,
    r: radius,
    maxHp: hp,
    hp,
    boss,
    flash: 0,
    poisonPercent: 0,
    poisonTimeRemaining: 0,
    poisonTickRemaining: ARROW_POISON_TICK_INTERVAL_SECONDS,
    burnTimeRemaining: 0,   // Fire Ball: tempo que ainda queima (renova a cada acerto)
    burnPerSecond: 0,       // dano de fogo por segundo da marca atual
    burnTickRemaining: 0    // tempo até o próximo pulso de fogo
  });
  state.stats.aliveTargets = liveSlotsUsed(targets);
  if (state.stats.aliveTargets > MAX_LIVE_TARGETS) state.gameOver = true;
  state.dirty = true;
}

// Onda com chefe: múltiplo de BOSS.everyWaves (5, 10, 15...).
export const isBossWave = wave => BOSS.everyWaves > 0 && wave % BOSS.everyWaves === 0;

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
  // O chefe entra no fim da onda, depois dos alvos comuns.
  if (isBossWave(state.stats.wave)) {
    state.enemySpawnQueue.push({
      remaining: 1,
      hp: Math.round(batch.hp * BOSS.hpScale),
      cooldown: ENEMY_SPAWN_INTERVAL_SECONDS,
      boss: true
    });
  }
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
    spawnEnemy(state, batch.hp, Boolean(batch.boss));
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
