// Dano, mortes e recompensas: é aqui que um alvo recebe dano, morre, paga o jogador e,
// quando os alvos acabam (ou o limite de abates chega), a onda anda.
import { ARMOR_DAMAGE_REDUCTION_PER_POINT, BOSS, ENEMIES_PER_WAVE, MAX_WAVES } from './config.js';
import { moneyPerKill } from './stats.js';
import { gainXp, xpPerKillAtWave } from './progression.js';
import { advanceWave, WAVE_END } from './waves.js';
import { liveSlotsUsed } from './enemies.js';

// Aplica dano a um alvo.
//   sourceWeapon  arma que causou o dano (alimenta o DPS); pode ser null
//   isPoison      só muda a cor do número flutuante (veneno/fogo aparecem em verde)
export const armorDamageMultiplier = enemy =>
  1 - Math.min(1, Math.max(0, enemy.armor || 0) * ARMOR_DAMAGE_REDUCTION_PER_POINT);

export function damageTarget(state, enemy, rawDamage, sourceWeapon, isPoison = false) {
  if (!state.targets.includes(enemy)) return 0; // já morreu neste quadro: evita pagar duas vezes
  const dealt = Math.max(1, Math.round(rawDamage * armorDamageMultiplier(enemy)));
  enemy.hp -= dealt;
  enemy.flash = 0.1;
  if (sourceWeapon) {
    sourceWeapon.damageTotal += dealt;
    sourceWeapon.damageLog.push({ time: state.gameTime, damage: dealt });
    state.weaponDamageTotals[sourceWeapon.id] += dealt;
  }
  state.floats.push({
    x: enemy.x + (Math.random() * 24 - 12), y: enemy.y - enemy.r,
    t: 0.7, txt: '-' + dealt, poison: isPoison
  });
  if (enemy.hp <= 0) killTarget(state, enemy);
  return dealt;
}

// ---------- Morte de um alvo ----------
function killTarget(state, enemy) {
  payKill(state, enemy);
  removeFromField(state, enemy);
  releaseWeaponLocks(state, enemy);
  advanceWaveAfterKill(state);
  state.dirty = true;
}

// Dinheiro, XP e contagem de abates. O chefe paga (e dá XP) bem mais, mas conta como um
// abate só para a próxima onda.
function payKill(state, enemy) {
  const { stats } = state;
  const reward = enemy.boss ? BOSS.goldReward : moneyPerKill(state);
  stats.kills++;
  if (stats.wave < MAX_WAVES) stats.killsTowardNextWave++;
  stats.gold += reward;
  gainXp(state, xpPerKillAtWave(enemy.wave ?? stats.wave) * (enemy.boss ? BOSS.xpScale : 1));
  state.floats.push({
    x: enemy.x, y: enemy.y - enemy.r - 16, t: enemy.boss ? 2 : 1,
    txt: enemy.boss ? `CHEFE! +R$ ${reward}` : `+R$ ${reward}`, gold: true
  });
}

function removeFromField(state, enemy) {
  state.targets.splice(state.targets.indexOf(enemy), 1);
  state.stats.aliveTargets = liveSlotsUsed(state.targets);
  state.sounds.push('morteAlvo'); // o laço principal toca (ver js/audio.js)
}

// Armas que miravam este alvo precisam escolher outro.
function releaseWeaponLocks(state, enemy) {
  for (const weapon of state.weapons) {
    if (weapon.lockedTarget !== enemy) continue;
    weapon.lockedTarget = null;
    if (weapon.id === 'fogo') { // a GATLING GUN perde o combo do alvo que morreu
      weapon.damageTargetId = null;
      weapon.consecutiveHits = 0;
    }
  }
}

// Uma onda nova começa em dois casos:
//   KILL_LIMIT  a cada ENEMIES_PER_WAVE abates, mesmo com alvos antigos ainda vivos;
//   CLEARED     o campo ficou vazio (e não há ninguém na fila para aparecer).
function advanceWaveAfterKill(state) {
  const { stats } = state;
  while (stats.wave < MAX_WAVES && stats.killsTowardNextWave >= ENEMIES_PER_WAVE) {
    stats.killsTowardNextWave -= ENEMIES_PER_WAVE;
    advanceWave(state, WAVE_END.KILL_LIMIT);
  }
  if (state.targets.length === 0 && state.enemySpawnQueue.length === 0) {
    advanceWave(state, WAVE_END.CLEARED);
  }
}
