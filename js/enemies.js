// Inimigos: vida por onda, criação (um de cada vez, em grupos) e movimento orbital.
import {
  ENEMIES_PER_WAVE, ENEMY_SPAWN_INTERVAL_SECONDS, MAX_LIVE_TARGETS, MAX_WAVES, ENEMY, BOSS,
  ARROW_POISON_TICK_INTERVAL_SECONDS, TRUCK
} from './config.js';

const waveHpIncrease = wave =>
  ENEMY.hpGrowthAmount * (Math.min(MAX_WAVES - 1, Math.max(0, wave - 1)) / 100) ** 4;

export const waveHpFor = wave => Math.round(ENEMY.baseHp + waveHpIncrease(wave));
export const bossHpFor = wave => Math.round(BOSS.baseHp + waveHpIncrease(wave));

// Quanto um alvo ocupa do limite de alvos vivos: o chefe vale por vários comuns.
export const liveSlotsOf = enemy => enemy.boss ? BOSS.liveTargetsSlots : 1;

// Soma dos espaços ocupados (é isso que a interface mostra em "Alvos vivos").
export const liveSlotsUsed = targets =>
  targets.reduce((total, enemy) => total + liveSlotsOf(enemy), 0);

// Raio da órbita dos alvos em volta da torre. No canvas grande vale ENEMY.orbitRadius;
// num canvas menor (celular em retrato) encolhe junto para os alvos não saírem da tela.
export const orbitRadiusFor = state => {
  const menor = Math.min(state.width, state.height);
  return Math.max(ENEMY.orbitRadiusMin, Math.min(ENEMY.orbitRadius, menor * ENEMY.orbitRadiusScreenShare));
};

// Cria UM alvo no ponto de partida (ENEMY.spawnAngle). Se os espaços ocupados passarem de
// MAX_LIVE_TARGETS, a partida acaba.
function spawnEnemy(state, hp, boss = false, wave = state.stats.wave) {
  const { tower, targets } = state;
  const id = state.nextEnemyId++;
  const theta = ENEMY.spawnAngle;
  const radius = boss ? ENEMY.radius * BOSS.radiusScale : ENEMY.radius;
  const orbitRadius = orbitRadiusFor(state);
  const omega = (ENEMY.baseOmega + ((id + 1) % ENEMY.omegaVariants) * ENEMY.omegaStep) *
    (boss ? BOSS.omegaScale : 1);
  targets.push({
    id,
    x: tower.x + Math.cos(theta) * orbitRadius,
    y: tower.y + Math.sin(theta) * orbitRadius,
    theta,
    omega,
    movementOmega: omega,
    R: orbitRadius,
    r: radius,
    maxHp: hp,
    hp,
    boss,
    armor: boss ? BOSS.armor : 0,
    wave,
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

// Onda com chefe: múltiplo de BOSS.everyWaves (10, 20, 30...).
export const isBossWave = wave => wave > 0 && BOSS.everyWaves > 0 && wave % BOSS.everyWaves === 0;

// Inicia uma onda: o primeiro alvo aparece na hora e os demais entram na fila, um a cada
// ENEMY_SPAWN_INTERVAL_SECONDS. Cada chamada acrescenta um grupo; a fila preserva os grupos
// já iniciados (ondas que começam por limite de abates não apagam as anteriores).
export function spawnWave(state) {
  const bossWave = isBossWave(state.stats.wave);
  let bossSpawnedImmediately = false;
  if (bossWave) {
    const bossBatch = {
      remaining: 1,
      hp: bossHpFor(state.stats.wave),
      cooldown: ENEMY_SPAWN_INTERVAL_SECONDS,
      boss: true,
      wave: state.stats.wave
    };
    if (state.enemySpawnQueue.length === 0) {
      spawnEnemy(state, bossBatch.hp, true, bossBatch.wave);
      bossSpawnedImmediately = true;
    } else {
      state.enemySpawnQueue.push(bossBatch);
    }
  }

  const batch = {
    remaining: ENEMIES_PER_WAVE,
    hp: state.waveHp,
    cooldown: ENEMY_SPAWN_INTERVAL_SECONDS,
    wave: state.stats.wave
  };
  if (state.enemySpawnQueue.length === 0 && !bossSpawnedImmediately) {
    spawnEnemy(state, batch.hp, false, batch.wave);
    batch.remaining--;
  }
  if (batch.remaining > 0) state.enemySpawnQueue.push(batch);
}

// Libera os alvos da fila conforme o tempo passa. Um quadro longo pode liberar vários de uma vez.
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
    spawnEnemy(state, batch.hp, Boolean(batch.boss), batch.wave ?? state.stats.wave);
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
    enemy.movementOmega = enemy.omega * (enemy.slowedByTruck ? 1 - TRUCK.slowPercent : 1);
    enemy.theta += enemy.movementOmega * dt;
    enemy.x = tower.x + Math.cos(enemy.theta) * enemy.R;
    enemy.y = tower.y + Math.sin(enemy.theta) * enemy.R;
    enemy.flash = Math.max(0, enemy.flash - dt);
  }
}
