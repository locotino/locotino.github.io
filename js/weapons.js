// Torre: mira, disparo e recarga de cada arma equipada.
import { AIM, TESLA_FLASH_SECONDS, TESLA_ROD_HEIGHT, WEAPON_SLOT_UPGRADE_MAX_LEVEL, WAVE_ATTACK, PASSIVE_FX } from './config.js';
import { weaponDamage, weaponCooldown } from './stats.js';
import { acquireTarget, aimAngle, distanceToTower } from './targeting.js';
import { damageTarget } from './combat.js';

const BUMERANGUE_PORT_LENGTH = PASSIVE_FX.bumeranguePortLength;

const normalizeAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// Tesla: o choque salta de alvo em alvo (sempre para o mais próximo do anterior).
function fireTesla(state, weapon, primary) {
  // Nível máximo: o choque atinge todos os alvos vivos.
  const maxTargets = weapon.slotLevel >= WEAPON_SLOT_UPGRADE_MAX_LEVEL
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
  hits.forEach(enemy => damageTarget(state, enemy, damage, weapon));
}

function fireWave(state, weapon) {
  const progress = Math.max(0, Math.min(1, weapon.slotLevel / WEAPON_SLOT_UPGRADE_MAX_LEVEL));
  const arcDegrees = WAVE_ATTACK.baseArcDegrees + (360 - WAVE_ATTACK.baseArcDegrees) * progress;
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
    dmg: weaponDamage(state, weapon),
    hitIds: [],
    // No nível máximo a onda volta (e bate de novo): ela nasce já marcada para voltar.
    returns: weapon.slotLevel >= WEAPON_SLOT_UPGRADE_MAX_LEVEL,
    phase: 'out',             // 'out' = indo, 'back' = voltando
    returnDmg: weaponDamage(state, weapon) * WAVE_ATTACK.returnDamagePercent,
    returnHitIds: []
  });
}

export function fireWeapon(state, weapon, enemy) {
  if (weapon.id === 'onda') return fireWave(state, weapon);
  if (weapon.id === 'tesla') return fireTesla(state, weapon, enemy);
  const muzzle = weapon.len - 4;
  // O Bumerangue não sai do meio da torre: ele sai pela saída fixa ao sul.
  const origin = weapon.id === 'bume'
    ? { x: state.tower.x, y: state.tower.y + BUMERANGUE_PORT_LENGTH }
    : { x: state.tower.x + Math.cos(weapon.angle) * muzzle, y: state.tower.y + Math.sin(weapon.angle) * muzzle };
  state.shots.push({
    x: origin.x,
    y: origin.y,
    vx: Math.cos(weapon.angle) * weapon.speed,
    vy: Math.sin(weapon.angle) * weapon.speed,
    type: weapon.id,
    r: weapon.r,
    dmg: weaponDamage(state, weapon),
    targetId: enemy.id,
    ...(weapon.id === 'bume' && {
      orbitRadius: distanceToTower(state, enemy),
      orbitAngle: weapon.angle,
      hitsRemaining: 1 + weapon.slotLevel
    })
  });
}

export function updateWeapons(state, dt) {
  for (const weapon of state.weapons) {
    if (!weapon.on || weapon.passive) continue; // passivas não miram nem atiram
    const target = acquireTarget(state, weapon);
    if (!target || distanceToTower(state, target) > state.stats.range) continue;

    const error = normalizeAngle(aimAngle(state, weapon, target) - weapon.angle);
    weapon.angle = normalizeAngle(weapon.angle + error * Math.min(1, dt * AIM.turnSpeed));
    weapon.cool -= dt;
    if (weapon.cool <= 0 && Math.abs(error) < AIM.tolerance) {
      fireWeapon(state, weapon, target);
      weapon.cool = weaponCooldown(state, weapon);
    }
  }
}
