// Efeitos especiais de cada arma: marcas do canhão, veneno da flecha e combo da arma de fogo.
import {
  FIRE_REPEAT_HIT_DAMAGE_BASE, FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL,
  ARROW_POISON_BASE_MAX_HP_PERCENT, ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL,
  ARROW_POISON_TICK_INTERVAL_SECONDS, ARROW_POISON_DURATION_SECONDS
} from './config.js';
import { getWeapon } from './state.js';
import { damageTarget } from './combat.js';

// ---------- Canhão: marcas explosivas ----------
// Cada impacto deixa (1 + nível) marcas na órbita; o próximo alvo que passar por uma delas toma o dano.
const CANNON_MARK_RADIUS = 10;
const CANNON_MARK_SPREAD = 0.42; // distância angular entre marcas (rad)

export function leaveCannonMarks(state, enemy, damage, weapon) {
  const count = 1 + weapon.slotLevel;
  for (let i = 0; i < count; i++) {
    const theta = enemy.theta + (i - (count - 1) / 2) * CANNON_MARK_SPREAD;
    state.cannonMarks.push({
      x: state.tower.x + Math.cos(theta) * enemy.R,
      y: state.tower.y + Math.sin(theta) * enemy.R,
      radius: CANNON_MARK_RADIUS,
      damage,
      ignoreTargetId: enemy.id // o alvo que gerou a marca só dispara depois de sair de cima dela
    });
  }
}

export function triggerCannonMarks(state) {
  const eligible = [...state.targets];
  const cannon = getWeapon(state, 'canhao');
  for (let i = state.cannonMarks.length - 1; i >= 0; i--) {
    const mark = state.cannonMarks[i];
    if (mark.ignoreTargetId !== null) {
      const ignored = state.targets.find(enemy => enemy.id === mark.ignoreTargetId);
      if (!ignored || Math.hypot(ignored.x - mark.x, ignored.y - mark.y) > ignored.r + mark.radius) {
        mark.ignoreTargetId = null;
      }
    }
    const enemy = eligible.find(candidate =>
      state.targets.includes(candidate) &&
      candidate.id !== mark.ignoreTargetId &&
      Math.hypot(candidate.x - mark.x, candidate.y - mark.y) <= candidate.r + mark.radius
    );
    if (!enemy) continue;
    state.cannonMarks.splice(i, 1);
    damageTarget(state, enemy, mark.damage, cannon);
  }
}

// ---------- Flecha: veneno ----------
export function applyArrowPoison(enemy, weapon) {
  if (enemy.poisonTimeRemaining <= 0) {
    enemy.poisonPercent = 0;
    enemy.poisonTickRemaining = ARROW_POISON_TICK_INTERVAL_SECONDS;
  }
  enemy.poisonPercent += ARROW_POISON_BASE_MAX_HP_PERCENT +
    weapon.slotLevel * ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL;
  enemy.poisonTimeRemaining = ARROW_POISON_DURATION_SECONDS;
}

export function processArrowPoison(state, dt) {
  const arrow = getWeapon(state, 'flecha');
  for (const enemy of [...state.targets]) {
    if (!state.targets.includes(enemy) || enemy.poisonTimeRemaining <= 0) continue;
    const activeTime = Math.min(dt, enemy.poisonTimeRemaining);
    enemy.poisonTimeRemaining -= activeTime;
    enemy.poisonTickRemaining -= activeTime;
    while (enemy.poisonTickRemaining <= 0 && state.targets.includes(enemy)) {
      damageTarget(state, enemy, enemy.maxHp * enemy.poisonPercent, arrow, true);
      enemy.poisonTickRemaining += ARROW_POISON_TICK_INTERVAL_SECONDS;
      if (state.gameOver) return;
    }
    if (state.targets.includes(enemy) && enemy.poisonTimeRemaining <= 0) {
      enemy.poisonPercent = 0;
      enemy.poisonTickRemaining = ARROW_POISON_TICK_INTERVAL_SECONDS;
    }
  }
}

// ---------- Arma de fogo: combo por acertos seguidos ----------
// Cada acerto consecutivo no mesmo alvo aumenta o dano em relação ao dano-base do projétil.
export function fireComboDamage(weapon, enemy, baseDamage) {
  if (weapon.damageTargetId !== enemy.id) {
    weapon.damageTargetId = enemy.id;
    weapon.consecutiveHits = 0;
  }
  const bonus = FIRE_REPEAT_HIT_DAMAGE_BASE + weapon.slotLevel * FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL;
  const damage = Math.round(baseDamage * (1 + weapon.consecutiveHits * bonus));
  weapon.consecutiveHits++;
  return damage;
}
