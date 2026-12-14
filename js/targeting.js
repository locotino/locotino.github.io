// Escolha de alvo e mira com antecipação.
import { AIM } from './config.js';

// A Flecha sempre prioriza alvos que ainda não estão envenenados.
const prefersUnpoisoned = weapon => weapon.id === 'flecha';

// Distância (px) do alvo ao centro da torre.
export const distanceToTower = (state, enemy) =>
  Math.hypot(enemy.x - state.tower.x, enemy.y - state.tower.y);

// A Gatling prefere mais vida; as demais armas preferem o alvo mais próximo.
export function nearestTarget(state, weapon) {
  const unpoisoned = prefersUnpoisoned(weapon)
    ? state.targets.filter(enemy => enemy.poisonTimeRemaining <= 0)
    : [];
  const candidates = unpoisoned.length ? unpoisoned : state.targets;
  if (weapon.id === 'fogo') {
    return candidates.reduce((highest, enemy) =>
      !highest || enemy.hp > highest.hp ||
      (enemy.hp === highest.hp && distanceToTower(state, enemy) < distanceToTower(state, highest))
        ? enemy
        : highest, null);
  }
  return candidates.reduce((nearest, enemy) =>
    !nearest || distanceToTower(state, enemy) < distanceToTower(state, nearest) ? enemy : nearest, null);
}

// Mantém a arma presa ao mesmo alvo até ele morrer (ou até a flecha preferir outro).
// Efeito colateral: a arma de fogo zera o combo ao mudar de alvo.
export function acquireTarget(state, weapon) {
  const current = weapon.lockedTarget && state.targets.includes(weapon.lockedTarget)
    ? weapon.lockedTarget
    : null;
  const switchToUnpoisoned = current && prefersUnpoisoned(weapon) &&
    current.poisonTimeRemaining > 0 && state.targets.some(enemy => enemy.poisonTimeRemaining <= 0);
  const locked = current && !switchToUnpoisoned ? current : nearestTarget(state, weapon);

  if (weapon.id === 'fogo') {
    const id = locked ? locked.id : null;
    if (weapon.damageTargetId !== id) {
      weapon.damageTargetId = id;
      weapon.consecutiveHits = 0;
    }
  }
  weapon.lockedTarget = locked;
  return locked;
}

// Mira com antecipação: estima onde o alvo estará na órbita quando o tiro chegar.
export function aimAngle(state, weapon, enemy) {
  const { tower } = state;
  let px = enemy.x, py = enemy.y;
  const angularVelocity = Number.isFinite(enemy.movementOmega) ? enemy.movementOmega : enemy.omega;
  for (let i = 0; i < AIM.iterations; i++) {
    const t = Math.hypot(px - tower.x, py - tower.y) / (weapon.lead || weapon.speed);
    const theta = enemy.theta + angularVelocity * t;
    px = tower.x + Math.cos(theta) * enemy.R;
    py = tower.y + Math.sin(theta) * enemy.R;
  }
  return Math.atan2(py - tower.y, px - tower.x);
}
