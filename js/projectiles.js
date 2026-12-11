// Movimento e colisão dos projéteis.
import { BOOMERANG, ARROW_HOMING_TURN_RATE } from './config.js';
import { getWeapon } from './state.js';
import { damageTarget } from './combat.js';
import { leaveCannonMarks, applyArrowPoison, fireComboDamage } from './effects.js';

// Bumerangue: é puxado de volta à torre, para perto do alvo e retorna.
function moveBoomerang(state, shot, dt) {
  shot.age = (shot.age || 0) + dt;
  shot.hcool = Math.max(0, (shot.hcool || 0) - dt);
  const dx = state.tower.x - shot.x, dy = state.tower.y - shot.y;
  const distance = Math.hypot(dx, dy) || 1;
  shot.vx += dx / distance * BOOMERANG.pull * dt;
  shot.vy += dy / distance * BOOMERANG.pull * dt;
  if (shot.age > BOOMERANG.minFlightSeconds && distance < BOOMERANG.catchDistance) shot.dead = true;
}

// Flecha: corrige continuamente a trajetória enquanto o alvo orbita.
function steerArrow(state, shot, dt) {
  const locked = state.targets.find(enemy => enemy.id === shot.targetId);
  if (!locked) return;
  const dx = locked.x - shot.x, dy = locked.y - shot.y;
  const speed = Math.hypot(shot.vx, shot.vy) || 520;
  const current = Math.atan2(shot.vy, shot.vx);
  const wanted = Math.atan2(dy, dx);
  const turn = Math.atan2(Math.sin(wanted - current), Math.cos(wanted - current));
  const angle = current + turn * Math.min(1, dt * ARROW_HOMING_TURN_RATE);
  shot.vx = Math.cos(angle) * speed;
  shot.vy = Math.sin(angle) * speed;
}

function onHit(state, shot, enemy) {
  const weapon = getWeapon(state, shot.type);
  if (shot.type === 'bume') shot.hcool = BOOMERANG.hitCooldown; else shot.dead = true;
  if (shot.type === 'canhao') leaveCannonMarks(state, enemy, shot.dmg, weapon);

  const damage = shot.type === 'fogo' ? fireComboDamage(weapon, enemy, shot.dmg) : shot.dmg;
  damageTarget(state, enemy, damage, weapon);
  if (shot.type === 'flecha' && state.targets.includes(enemy)) applyArrowPoison(enemy, weapon);
}

export function updateShots(state, dt) {
  const shots = state.shots;
  for (const shot of shots) {
    if (shot.type === 'tesla') { // só um clarão visual; o dano já foi aplicado no disparo
      shot.age += dt;
      if (shot.age >= shot.duration) shot.dead = true;
      continue;
    }
    if (shot.type === 'bume') moveBoomerang(state, shot, dt);
    else if (shot.type === 'flecha') steerArrow(state, shot, dt);

    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;

    const enemy = state.targets.find(candidate =>
      candidate.id === shot.targetId && Math.hypot(shot.x - candidate.x, shot.y - candidate.y) < candidate.r + shot.r);
    if (enemy && !(shot.hcool > 0)) {
      onHit(state, shot, enemy);
      if (state.gameOver) return;
      if (state.shots !== shots) break; // a onda acabou e os projéteis foram descartados
    }
    if (shot.x < -20 || shot.x > state.width + 20 || shot.y < -20 || shot.y > state.height + 20) shot.dead = true;
  }
  state.shots = state.shots.filter(shot => !shot.dead);
}
