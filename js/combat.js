// Dano, mortes e recompensas.
import { ENEMIES_PER_WAVE, TOWER_XP } from './config.js';
import { moneyPerKill } from './stats.js';
import { gainXp } from './progression.js';
import { advanceWave, WAVE_END } from './waves.js';

export function damageTarget(state, enemy, rawDamage, sourceWeapon, isPoison = false) {
  if (!state.targets.includes(enemy)) return; // já morreu neste quadro: evita pagar duas vezes
  const dealt = Math.max(1, Math.round(rawDamage));
  enemy.hp -= dealt;
  enemy.flash = 0.1;
  if (sourceWeapon) {
    sourceWeapon.damageTotal += dealt;
    sourceWeapon.damageLog.push({ time: state.gameTime, damage: dealt });
  }
  state.floats.push({
    x: enemy.x + (Math.random() * 24 - 12), y: enemy.y - enemy.r,
    t: 0.7, txt: '-' + dealt, poison: isPoison
  });
  if (enemy.hp <= 0) killTarget(state, enemy);
}

function killTarget(state, enemy) {
  const { stats, targets, floats } = state;
  const reward = moneyPerKill(state);
  stats.kills++;
  stats.killsTowardNextWave++;
  stats.gold += reward;
  gainXp(state, TOWER_XP.perKill);
  floats.push({ x: enemy.x, y: enemy.y - enemy.r - 16, t: 1, txt: `+R$ ${reward}`, gold: true });

  targets.splice(targets.indexOf(enemy), 1);
  stats.aliveTargets = targets.length;

  // Armas que miravam este alvo precisam escolher outro.
  for (const weapon of state.weapons) {
    if (weapon.lockedTarget !== enemy) continue;
    weapon.lockedTarget = null;
    if (weapon.id === 'fogo') {
      weapon.damageTargetId = null;
      weapon.consecutiveHits = 0;
    }
  }

  while (stats.killsTowardNextWave >= ENEMIES_PER_WAVE) {
    stats.killsTowardNextWave -= ENEMIES_PER_WAVE;
    advanceWave(state, WAVE_END.KILL_LIMIT);
  }
  if (targets.length === 0 && state.enemySpawnQueue.length === 0) {
    advanceWave(state, WAVE_END.CLEARED);
  }
  state.dirty = true;
}
