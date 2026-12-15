// Efeitos especiais de cada arma: marcas do canhão, veneno da flecha e combo da arma de fogo.
import {
  FIRE_REPEAT_HIT_DAMAGE_BASE, FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL,
  ARROW_POISON_BASE_MAX_HP_PERCENT, ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL,
  ARROW_POISON_TICK_INTERVAL_SECONDS, ARROW_POISON_DURATION_SECONDS,
  ARROW_POISON_DURATION_PER_LEVEL_SECONDS, ARROW_POISON_LEVEL_7_DURATION_SECONDS,
  ARROW_POISON_LEVEL_8_DURATION_SECONDS,
  WEAPON_SLOT_UPGRADE_MAX_LEVEL,
  FIREBALL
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
export const arrowPoisonDuration = weapon => {
  if (weapon.slotLevel >= WEAPON_SLOT_UPGRADE_MAX_LEVEL) return ARROW_POISON_LEVEL_8_DURATION_SECONDS;
  if (weapon.slotLevel === 7) return ARROW_POISON_LEVEL_7_DURATION_SECONDS;
  return ARROW_POISON_DURATION_SECONDS + weapon.slotLevel * ARROW_POISON_DURATION_PER_LEVEL_SECONDS;
};

export function applyArrowPoison(enemy, weapon) {
  if (enemy.poisonTimeRemaining <= 0) {
    enemy.poisonPercent = 0;
    enemy.poisonTickRemaining = ARROW_POISON_TICK_INTERVAL_SECONDS;
  }
  enemy.poisonPercent += ARROW_POISON_BASE_MAX_HP_PERCENT +
    weapon.slotLevel * ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL;
  enemy.poisonTimeRemaining = arrowPoisonDuration(weapon);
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

// ---------- Fire Ball: explosão + alvo em chamas ----------
// O tiro que acerta o alvo já causou o dano principal (projectiles.js). Aqui ficam as duas
// coisas que o Fire Ball deixa para trás:
//   1) a explosão, que atinge quem está perto do alvo;
//   2) a marca de fogo nos alvos atingidos, que queima por segundo enquanto durar.
// O fogo NÃO acumula: aplicar de novo só reinicia o tempo (e atualiza a força do queimado).

// Dano do fogo por segundo, relativo ao dano do tiro (ver FIREBALL no config).
export function fireBurnDamage(weapon, shotDamage) {
  return shotDamage * (FIREBALL.burnPercent + weapon.slotLevel * FIREBALL.burnPercentPerLevel);
}

function markFireBurn(enemy, shotDamage, weapon) {
  enemy.burnTimeRemaining = FIREBALL.burnSeconds;
  enemy.burnTickRemaining = FIREBALL.burnTickSeconds;
  enemy.burnPerSecond = fireBurnDamage(weapon, shotDamage);
}

// Marca os alvos atingidos (ou renova a marca) e explode nos vizinhos. Devolve quantos vizinhos
// foram atingidos pela explosão, o que também é útil nos testes.
export function applyFireBall(state, enemy, shotDamage, weapon) {
  // 1) explosão: todo mundo encostado no alvo toma uma fração do tiro
  const splash = shotDamage * FIREBALL.splashPercent;
  let hit = 0;
  let exploded = false; // o anel visual aparece UMA vez por tiro, não uma por vizinho atingido
  for (const other of [...state.targets]) {
    if (other === enemy || !state.targets.includes(other)) continue;
    const distance = Math.hypot(other.x - enemy.x, other.y - enemy.y);
    if (distance > FIREBALL.splashRadius + other.r) continue;
    if (!exploded) {
      state.shots.push({ type: 'explosao', x: enemy.x, y: enemy.y, age: 0, duration: 0.28 });
      exploded = true;
    }
    damageTarget(state, other, splash, weapon);
    if (state.targets.includes(other)) markFireBurn(other, shotDamage, weapon);
    hit++;
    if (state.gameOver) return hit;
  }

  // 2) fogo: marca o alvo principal (renova o tempo se já estava queimando)
  if (!state.targets.includes(enemy)) return hit;
  markFireBurn(enemy, shotDamage, weapon);
  return hit;
}

// Pulso do fogo: a cada burnTickSeconds o alvo marcado toma (dano por segundo × intervalo).
export function processFireBurn(state, dt) {
  const fireball = getWeapon(state, 'raio');
  for (const enemy of [...state.targets]) {
    if (!state.targets.includes(enemy) || !(enemy.burnTimeRemaining > 0)) continue;
    const activeTime = Math.min(dt, enemy.burnTimeRemaining);
    enemy.burnTimeRemaining -= activeTime;
    enemy.burnTickRemaining -= activeTime;
    while (enemy.burnTickRemaining <= 0 && state.targets.includes(enemy)) {
      damageTarget(state, enemy, enemy.burnPerSecond * FIREBALL.burnTickSeconds, fireball, true);
      enemy.burnTickRemaining += FIREBALL.burnTickSeconds;
      if (state.gameOver) return;
    }
    if (state.targets.includes(enemy) && enemy.burnTimeRemaining <= 0) {
      enemy.burnTimeRemaining = 0;
      enemy.burnPerSecond = 0;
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
