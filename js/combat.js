// Dano, mortes e recompensas.
import { BOSS, ENEMIES_PER_WAVE, TOWER_XP } from './config.js';
import { moneyPerKill } from './stats.js';
import { gainXp } from './progression.js';
import { advanceWave, WAVE_END } from './waves.js';
import { liveSlotsUsed } from './enemies.js';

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
  // O chefe paga (e dá XP) bem mais, mas conta como um abate só para a próxima onda.
  const reward = Math.round(moneyPerKill(state) * (enemy.boss ? BOSS.rewardScale : 1));
  stats.kills++;
  stats.killsTowardNextWave++;
  stats.gold += reward;
  gainXp(state, TOWER_XP.perKill * (enemy.boss ? BOSS.xpScale : 1));
  floats.push({
    x: enemy.x, y: enemy.y - enemy.r - 16, t: enemy.boss ? 2 : 1,
    txt: enemy.boss ? `CHEFE! +R$ ${reward}` : `+R$ ${reward}`, gold: true
  });

  targets.splice(targets.indexOf(enemy), 1);
  stats.aliveTargets = liveSlotsUsed(targets);
  state.sounds.push('morteAlvo'); // o laço principal toca (ver js/audio.js)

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
