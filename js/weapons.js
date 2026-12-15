// Torre: mira, disparo e recarga de cada arma equipada.
// Cada arma tem a sua forma de atirar; fireWeapon() escolhe pela tabela FIRE_HANDLERS.
import {
  AIM, BOOMERANG, CYCLONE, TESLA_FLASH_SECONDS, TESLA_REPEAT_DELAY_SECONDS,
  TESLA_REPEAT_DAMAGE_MULTIPLIER, TESLA_ROD_HEIGHT, TRUCK, WAVE_ATTACK,
  WEAPON_SLOT_UPGRADE_MAX_LEVEL
} from './config.js';
import { weaponDamage, weaponCooldown } from './stats.js';
import { acquireTarget, aimAngle, distanceToTower } from './targeting.js';
import { armorDamageMultiplier, damageTarget } from './combat.js';

const normalizeAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

function queueWeaponSound(state, weapon) {
  const sound = `weapon:${weapon.id}`;
  if (!state.sounds.includes(sound)) state.sounds.push(sound);
}

// ---------- Como cada arma atira ----------

function updateTruck(state, weapon, dt) {
  const summon = weapon.summon;
  summon.angle += TRUCK.orbitSpeed * dt;
  summon.x = state.tower.x + Math.cos(summon.angle) * TRUCK.orbitRadius;
  summon.y = state.tower.y + Math.sin(summon.angle) * TRUCK.orbitRadius;

  const hitCooldowns = {};
  for (const enemy of [...state.targets]) {
    if (Math.hypot(summon.x - enemy.x, summon.y - enemy.y) >= TRUCK.radius + enemy.r) continue;

    enemy.slowedByTruck = true;
    const cooldown = Math.max(0, (summon.hitCooldowns[enemy.id] || 0) - dt);
    if (cooldown === 0) {
      queueWeaponSound(state, weapon);
      damageTarget(state, enemy, weaponDamage(state, weapon), weapon);
      hitCooldowns[enemy.id] = weaponCooldown(state, weapon);
    } else {
      hitCooldowns[enemy.id] = cooldown;
    }
  }
  summon.hitCooldowns = hitCooldowns;
}

function updateCyclone(state, weapon, dt) {
  const { cyclones, hitCooldowns } = weapon.summon;
  cyclones.forEach(cyclone => {
    cyclone.angle += cyclone.direction * CYCLONE.orbitSpeed * dt;
    cyclone.x = state.tower.x + Math.cos(cyclone.angle) * CYCLONE.orbitRadius;
    cyclone.y = state.tower.y + Math.sin(cyclone.angle) * CYCLONE.orbitRadius;
  });

  const nextHitCooldowns = {};
  for (const enemy of [...state.targets]) {
    const touching = cyclones.some(cyclone =>
      Math.hypot(cyclone.x - enemy.x, cyclone.y - enemy.y) < CYCLONE.radius + enemy.r);
    if (!touching) continue;

    const cooldown = Math.max(0, (hitCooldowns[enemy.id] || 0) - dt);
    if (cooldown === 0) {
      queueWeaponSound(state, weapon);
      damageTarget(state, enemy, weaponDamage(state, weapon), weapon);
      nextHitCooldowns[enemy.id] = weaponCooldown(state, weapon);
    } else {
      nextHitCooldowns[enemy.id] = cooldown;
    }
  }
  weapon.summon.hitCooldowns = nextHitCooldowns;
}

// Tesla: o choque salta de alvo em alvo (sempre para o mais próximo do anterior) e o dano é
// aplicado na hora; o "tiro" criado é só o clarão visual.
function fireTesla(state, weapon, primary, dt = 0) {
  // Nível máximo: o choque atinge todos os alvos vivos.
  const levelEight = weapon.slotLevel >= WEAPON_SLOT_UPGRADE_MAX_LEVEL;
  const maxTargets = levelEight
    ? state.targets.length
    : Math.min(state.targets.length, weapon.slotLevel + 1);
  const hits = [primary];
  while (hits.length < maxTargets) {
    const previous = hits[hits.length - 1];
    const next = state.targets.reduce((nearest, enemy) => {
      if (hits.includes(enemy)) return nearest;
      return !nearest || Math.hypot(enemy.x - previous.x, enemy.y - previous.y) <
        Math.hypot(nearest.x - previous.x, nearest.y - previous.y) ? enemy : nearest;
    }, null);
    if (!next) break;
    hits.push(next);
  }

  // O primeiro salto sai da PONTA do para-raios (no topo da torre), não do centro dela.
  const tip = { x: state.tower.x, y: state.tower.y - TESLA_ROD_HEIGHT };
  const segments = hits.map((enemy, index) => {
    const from = index === 0 ? tip : hits[index - 1];
    return { fromX: from.x, fromY: from.y, toX: enemy.x, toY: enemy.y };
  });
  state.shots.push({ type: 'tesla', age: 0, duration: TESLA_FLASH_SECONDS, segments });

  const damage = weaponDamage(state, weapon);
  const repeatHits = [];
  hits.forEach(enemy => {
    const primaryDamage = damageTarget(state, enemy, damage, weapon);
    if (!levelEight || primaryDamage === 0 || !state.targets.includes(enemy)) return;
    repeatHits.push({
      targetId: enemy.id,
      damageDealt: primaryDamage
    });
  });
  if (repeatHits.length) {
    state.shots.push({
      type: 'teslaDelay',
      age: -dt,
      delay: TESLA_REPEAT_DELAY_SECONDS,
      hits: repeatHits,
      damageMultiplier: TESLA_REPEAT_DAMAGE_MULTIPLIER
    });
  }
}

// Sonic Wave: um pulso que se expande da torre. O arco cresce de baseArcDegrees até 360° com
// o nível da melhoria; o dano é aplicado pelo projectiles.js enquanto a onda passa pelos alvos.
function fireWave(state, weapon) {
  const progress = Math.max(0, Math.min(1, weapon.slotLevel / WEAPON_SLOT_UPGRADE_MAX_LEVEL));
  const arcDegrees = WAVE_ATTACK.baseArcDegrees + (360 - WAVE_ATTACK.baseArcDegrees) * progress;
  const damage = weaponDamage(state, weapon);
  state.shots.push({
    type: 'onda',
    x: state.tower.x,
    y: state.tower.y,
    centerX: state.tower.x,
    centerY: state.tower.y,
    radius: 0,
    maxRadius: state.stats.range,
    angle: weapon.angle,
    arcWidth: arcDegrees * Math.PI / 180,
    speed: weapon.speed,
    thickness: WAVE_ATTACK.thickness,
    dmg: damage,
    hitIds: [],
    // No nível máximo a onda volta (e bate de novo): ela nasce já marcada para voltar.
    returns: weapon.slotLevel >= WEAPON_SLOT_UPGRADE_MAX_LEVEL,
    phase: 'out',             // 'out' = indo, 'back' = voltando
    returnDmg: damage * WAVE_ATTACK.returnDamagePercent,
    returnHitIds: []
  });
}

// Projétil base: sai de "origin" na direção do cano, na velocidade da arma, mirando em "enemy".
function newProjectile(state, weapon, enemy, origin) {
  return {
    x: origin.x,
    y: origin.y,
    vx: Math.cos(weapon.angle) * weapon.speed,
    vy: Math.sin(weapon.angle) * weapon.speed,
    type: weapon.id,
    r: weapon.r,
    dmg: weaponDamage(state, weapon),
    targetId: enemy.id
  };
}

// Flecha, GATLING GUN, canhão e Fire Ball: saem da boca do cano.
function fireProjectile(state, weapon, enemy) {
  const muzzle = weapon.len - 4;
  state.shots.push(newProjectile(state, weapon, enemy, {
    x: state.tower.x + Math.cos(weapon.angle) * muzzle,
    y: state.tower.y + Math.sin(weapon.angle) * muzzle
  }));
}

// O Bumerangue não sai do meio da torre: ele sai pela saída fixa ao sul. Depois de chegar à
// distância do alvo, orbita a torre até gastar os acertos (1 + nível da melhoria).
function fireBoomerang(state, weapon, enemy) {
  const port = { x: state.tower.x, y: state.tower.y + BOOMERANG.portLength };
  state.shots.push({
    ...newProjectile(state, weapon, enemy, port),
    orbitRadius: distanceToTower(state, enemy),
    orbitAngle: weapon.angle,
    hitsRemaining: 1 + weapon.slotLevel
  });
}

// Armas com disparo próprio. Quem não está aqui atira um projétil comum (fireProjectile).
const FIRE_HANDLERS = { onda: fireWave, tesla: fireTesla, bume: fireBoomerang };

export function fireWeapon(state, weapon, enemy, dt = 0) {
  if (weapon.summon) return;
  (FIRE_HANDLERS[weapon.id] || fireProjectile)(state, weapon, enemy, dt);
  queueWeaponSound(state, weapon);
}

// ---------- Laço das armas ----------
// A cada quadro, cada arma ligada escolhe um alvo, gira o cano até ele (suavizado) e atira
// quando a recarga acaba e a mira está dentro da tolerância. A recarga só corre enquanto há
// um alvo no alcance.
export function updateWeapons(state, dt) {
  state.targets.forEach(enemy => { enemy.slowedByTruck = false; });
  for (const weapon of state.weapons) {
    if (!weapon.on || weapon.passive) continue; // passivas não miram nem atiram
    if (weapon.summon) {
      if (weapon.summon.type === 'truck') updateTruck(state, weapon, dt);
      else if (weapon.summon.type === 'cyclone') updateCyclone(state, weapon, dt);
      continue;
    }
    const target = acquireTarget(state, weapon);
    if (!target || distanceToTower(state, target) > state.stats.range) continue;

    const error = normalizeAngle(aimAngle(state, weapon, target) - weapon.angle);
    weapon.angle = normalizeAngle(weapon.angle + error * Math.min(1, dt * AIM.turnSpeed));
    weapon.cool -= dt;
    if (weapon.cool <= 0 && Math.abs(error) < AIM.tolerance) {
      fireWeapon(state, weapon, target, dt);
      weapon.cool = weaponCooldown(state, weapon);
    }
  }
}
