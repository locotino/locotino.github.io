// Movimento e colisão dos projéteis.
import { BOOMERANG, ARROW_HOMING_TURN_RATE, PASSIVE_FX } from './config.js';
import { getWeapon } from './state.js';
import { damageTarget } from './combat.js';
import { leaveCannonMarks, applyArrowPoison, applyFireBall, fireComboDamage } from './effects.js';

// Bumerangue: ganha raio até o alvo e depois orbita a torre.
function moveBoomerang(state, shot, dt) {
  shot.age = (shot.age || 0) + dt;
  shot.hcool = Math.max(0, (shot.hcool || 0) - dt);
  const { tower } = state;
  const dx = shot.x - tower.x, dy = shot.y - tower.y;
  const radius = Math.hypot(dx, dy) || 1;
  const speed = Math.hypot(shot.vx, shot.vy);
  let angle = shot.orbitAngle;
  let remaining = dt;

  if (radius < shot.orbitRadius) {
    const radialTime = Math.min(remaining, (shot.orbitRadius - radius) / speed);
    const nextRadius = radius + speed * radialTime;
    remaining -= radialTime;
    if (nextRadius < shot.orbitRadius) {
      shot.x = tower.x + Math.cos(angle) * nextRadius;
      shot.y = tower.y + Math.sin(angle) * nextRadius;
      shot.vx = Math.cos(angle) * speed;
      shot.vy = Math.sin(angle) * speed;
      return;
    }
  }

  angle += speed / shot.orbitRadius * remaining;
  shot.orbitAngle = angle;
  shot.x = tower.x + Math.cos(angle) * shot.orbitRadius;
  shot.y = tower.y + Math.sin(angle) * shot.orbitRadius;
  shot.vx = -Math.sin(angle) * speed;
  shot.vy = Math.cos(angle) * speed;
}

// O Bumerangue volta para a saída ao sul, não para o meio da torre: quando ele já usou todos
// os acertos, é atraído para a boca da saída e some lá.
function homeBoomerang(state, shot, dt) {
  const portX = state.tower.x;
  const portY = state.tower.y + PASSIVE_FX.bumeranguePortLength;
  const dx = portX - shot.x, dy = portY - shot.y;
  const distance = Math.hypot(dx, dy) || 1;
  const speed = Math.hypot(shot.vx, shot.vy) || 1;
  shot.x += dx / distance * speed * dt;
  shot.y += dy / distance * speed * dt;
  if (distance < 14) shot.dead = true; // chegou na boca: some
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

function moveWave(state, shot, dt, shots) {
  const previousRadius = shot.radius;
  // Na volta a onda encolhe na mesma velocidade em que foi.
  const step = shot.speed * dt;
  shot.radius = shot.phase === 'back'
    ? Math.max(0, previousRadius - step)
    : Math.min(shot.maxRadius, previousRadius + step);
  const fullCircle = shot.arcWidth >= Math.PI * 2 - 1e-10;
  const halfArc = shot.arcWidth / 2;
  const weapon = getWeapon(state, shot.type);
  const returning = shot.phase === 'back';
  const hitIds = returning ? shot.returnHitIds : shot.hitIds;
  const damage = returning ? shot.returnDmg : shot.dmg;

  for (const enemy of [...state.targets]) {
    if (hitIds.includes(enemy.id)) continue;
    const dx = enemy.x - shot.centerX, dy = enemy.y - shot.centerY;
    const distance = Math.hypot(dx, dy);
    if (fullCircle) {
      // Na volta a onda passa de fora para dentro: basta o alvo estar dentro do raio atual.
      if (distance - enemy.r > shot.radius) continue;
      if (returning && distance + enemy.r < shot.radius) continue;
    } else {
      if (distance + enemy.r < Math.min(previousRadius, shot.radius) ||
          distance - enemy.r > Math.max(previousRadius, shot.radius)) continue;
      const enemyAngle = Math.atan2(dy, dx);
      const enemyAngularRadius = Math.asin(Math.min(1, enemy.r / Math.max(distance, enemy.r)));
      const difference = Math.atan2(
        Math.sin(enemyAngle - shot.angle),
        Math.cos(enemyAngle - shot.angle)
      );
      if (Math.abs(difference) > halfArc + enemyAngularRadius) continue;
    }

    hitIds.push(enemy.id);
    damageTarget(state, enemy, damage, weapon);
    if (state.shots !== shots) break;
  }

  if (shot.phase === 'out' && shot.radius >= shot.maxRadius) {
    if (shot.returns) shot.phase = 'back'; // nível máximo: volta em vez de sumir
    else shot.dead = true;
  } else if (returning && shot.radius <= 0) {
    shot.dead = true;
  }
}


function onHit(state, shot, enemy) {
  const weapon = getWeapon(state, shot.type);
  if (shot.type === 'bume') {
    shot.hitsRemaining--;
    shot.hcool = BOOMERANG.hitCooldown;
    // Usou todos os acertos: não some aqui, ele volta para a saída ao sul e some lá.
  } else shot.dead = true;
  if (shot.type === 'canhao') leaveCannonMarks(state, enemy, shot.dmg, weapon);

  const damage = shot.type === 'fogo' ? fireComboDamage(weapon, enemy, shot.dmg) : shot.dmg;
  damageTarget(state, enemy, damage, weapon);
  if (shot.type === 'flecha' && state.targets.includes(enemy)) applyArrowPoison(enemy, weapon);
  // Fire Ball: explode nos vizinhos e deixa o alvo em chamas (o dano do tiro já foi aplicado acima)
  if (shot.type === 'raio' && state.targets.includes(enemy)) applyFireBall(state, enemy, shot.dmg, weapon);
}

export function updateShots(state, dt) {
  const shots = state.shots;
  for (const shot of shots) {
    if (shot.type === 'tesla') { // só um clarão visual; o dano já foi aplicado no disparo
      shot.age += dt;
      if (shot.age >= shot.duration) shot.dead = true;
      continue;
    }
    if (shot.type === 'explosao') { // anel visual do Fire Ball
      shot.age += dt;
      if (shot.age >= shot.duration) shot.dead = true;
      continue;
    }
    if (shot.type === 'onda') {
      moveWave(state, shot, dt, shots);
      if (state.gameOver) return;
      if (state.shots !== shots) break;
      continue;
    }
    if (shot.type === 'bume') {
      if (shot.hitsRemaining <= 0) homeBoomerang(state, shot, dt); // volta para a saída
      else moveBoomerang(state, shot, dt);
    }
    else if (shot.type === 'flecha') steerArrow(state, shot, dt);

    if (shot.type !== 'bume') {
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
    }

    const enemy = state.targets.find(candidate =>
      (shot.type === 'bume' || candidate.id === shot.targetId) &&
      Math.hypot(shot.x - candidate.x, shot.y - candidate.y) < candidate.r + shot.r);
    if (enemy && !(shot.hcool > 0)) {
      onHit(state, shot, enemy);
      if (state.gameOver) return;
      if (state.shots !== shots) break; // a onda acabou e os projéteis foram descartados
    }
    if (shot.x < -20 || shot.x > state.width + 20 || shot.y < -20 || shot.y > state.height + 20) shot.dead = true;
  }
  state.shots = state.shots.filter(shot => !shot.dead);
}
