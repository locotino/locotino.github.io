// Desenho dos projéteis e efeitos de disparo (flecha, Fire Ball, bumerangue, canhão, Tesla,
// Sonic Wave e a explosão do Fire Ball). Só LEEM o estado do tiro; nada é guardado aqui.
import { CYCLONE, TRUCK } from '../config.js';
import { BURN_RED, circle, strokePath } from './common.js';

// Fogo do Fire Ball: vermelho -> laranja -> amarelo, do núcleo para fora.
const FIRE_COLORS = ['#fff6b0', '#ffd23f', '#ff9a1f', '#ff5a12', '#c81d10'];

// ---------- Projéteis (já transladados e rotacionados para a direção do voo) ----------
// Cada função recebe (ctx, paleta, tiro). Tipo sem desenhista próprio usa "default".
const SHOT_DRAWERS = {
  // Haste, penas e ponta.
  flecha(ctx, p) {
    ctx.strokeStyle = p['--ink'];
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(6, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-19, -3); ctx.moveTo(-14, 0); ctx.lineTo(-19, 3); ctx.stroke();
    ctx.fillStyle = p['--stone2'];
    ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(4, -4); ctx.lineTo(4, 4); ctx.fill();
  },
  // Fire Ball: bola de fogo vermelha com núcleo quente, chama ondulando atrás e faíscas.
  raio(ctx, p, shot) {
    const r = shot.r * 1.6;
    const t = shot.age || 0;
    const flick = 1 + 0.12 * Math.sin(t * 40) + 0.06 * Math.sin(t * 71); // tremor da chama
    const tail = 26 * flick;

    // rastro quente: a chama que fica para trás
    const tailGradient = ctx.createLinearGradient(-tail, 0, 0, 0);
    tailGradient.addColorStop(0, 'rgba(200,29,16,0)');
    tailGradient.addColorStop(1, 'rgba(255,90,18,0.85)');
    ctx.fillStyle = tailGradient;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.7);
    ctx.quadraticCurveTo(-tail * 0.6, -r * 0.9, -tail, 0);
    ctx.quadraticCurveTo(-tail * 0.6, r * 0.9, 0, r * 0.7);
    ctx.closePath();
    ctx.fill();

    // corpo da bola: laranja por fora, amarelo perto do centro, branco no núcleo
    const body = ctx.createRadialGradient(r * 0.15, -r * 0.15, r * 0.1, 0, 0, r);
    body.addColorStop(0, FIRE_COLORS[0]);
    body.addColorStop(0.35, FIRE_COLORS[1]);
    body.addColorStop(0.7, FIRE_COLORS[2]);
    body.addColorStop(1, FIRE_COLORS[4]);
    ctx.fillStyle = body;
    circle(ctx, 0, 0, r); ctx.fill();

    // borda de brasa
    ctx.strokeStyle = FIRE_COLORS[3];
    ctx.lineWidth = 1.5;
    circle(ctx, 0, 0, r); ctx.stroke();

    // faíscas: 3 pontos que mudam de lugar a cada quadro (barato, sem estado)
    for (let i = 0; i < 3; i++) {
      const angle = t * 30 + i * 2.1;
      const distance = r * (0.6 + 0.5 * Math.sin(t * 25 + i * 1.7));
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 20 + i);
      ctx.fillStyle = FIRE_COLORS[1];
      circle(ctx, Math.cos(angle) * distance, Math.sin(angle) * distance, 1.6); ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  // V girando durante o voo.
  bume(ctx, p, shot) {
    ctx.rotate((shot.age || 0) * 18);
    ctx.strokeStyle = p['--shot'];
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(6, 0); ctx.lineTo(-8, 9); ctx.stroke();
  },
  // Bala com contorno e brilho interno.
  canhao(ctx, p, shot) {
    ctx.fillStyle = p['--stone2'];
    ctx.strokeStyle = p['--ink'];
    ctx.lineWidth = 2;
    circle(ctx, 0, 0, shot.r); ctx.fill(); ctx.stroke();
    ctx.fillStyle = p['--stone'];
    circle(ctx, -3, -3, 3); ctx.fill();
  },
  // Padrão (arma de fogo): rastro translúcido e esfera.
  default(ctx, p, shot) {
    ctx.strokeStyle = p['--shot'];
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = p['--shot'];
    circle(ctx, 0, 0, shot.r); ctx.fill();
  }
};

// Choque da Tesla: um raio irregular entre cada par de alvos, que some rápido.
function drawTesla(ctx, p, shot) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - shot.age / shot.duration);
  shot.segments.forEach(({ fromX, fromY, toX, toY }) => {
    const dx = toX - fromX, dy = toY - fromY;
    const length = Math.hypot(dx, dy) || 1;
    const points = [[fromX, fromY]];
    for (let i = 1; i < 5; i++) {
      const progress = i / 5, offset = (Math.random() - 0.5) * 12;
      points.push([fromX + dx * progress - dy / length * offset, fromY + dy * progress + dx / length * offset]);
    }
    points.push([toX, toY]);
    strokePath(ctx, points, [[p['--magic'], 4], ['#fff', 1.5]]);
  });
  ctx.restore();
}

function drawWave(ctx, p, shot) {
  ctx.save();
  const returning = shot.phase === 'back';
  ctx.globalAlpha = Math.max(0.25, 1 - shot.radius / shot.maxRadius * 0.6);
  ctx.strokeStyle = p['--wave']; // mesma cor da base que carrega
  ctx.lineWidth = shot.thickness * (returning ? 0.7 : 1);
  ctx.lineCap = 'round';
  // A volta vai mais clara e com um rastro, para dar para ver que é o segundo golpe.
  if (returning) {
    ctx.globalAlpha *= 0.75;
    ctx.setLineDash([10, 8]);
  }
  if (shot.arcWidth >= Math.PI * 2 - 1e-10) {
    circle(ctx, shot.centerX, shot.centerY, shot.radius);
    ctx.closePath();
  } else {
    ctx.beginPath();
    ctx.arc(
      shot.centerX, shot.centerY, shot.radius,
      shot.angle - shot.arcWidth / 2, shot.angle + shot.arcWidth / 2
    );
  }
  ctx.stroke();
  ctx.restore();
}

// Fire Ball: bola de fogo que abre e esfria no ponto do impacto (só visual; o dano já foi aplicado).
// Três camadas: clarão amarelo, corpo laranja e uma borda vermelha que se apaga.
function drawExplosion(ctx, shot) {
  const t = Math.min(1, shot.age / shot.duration);
  const radius = 10 + 58 * t;
  const fade = 1 - t;
  ctx.save();
  ctx.globalAlpha = fade;

  // clarão que aparece nos primeiros quadros
  if (t < 0.35) {
    ctx.globalAlpha = fade * (1 - t / 0.35) * 0.9;
    ctx.fillStyle = '#fff8d0';
    circle(ctx, shot.x, shot.y, radius * 0.55); ctx.fill();
    ctx.globalAlpha = fade;
  }

  // corpo da bola: quente no centro, escurecendo para a borda
  const body = ctx.createRadialGradient(shot.x, shot.y, radius * 0.1, shot.x, shot.y, radius);
  body.addColorStop(0, 'rgba(255,242,160,0.95)');
  body.addColorStop(0.45, 'rgba(255,150,25,0.85)');
  body.addColorStop(1, 'rgba(200,29,16,0)');
  ctx.fillStyle = body;
  circle(ctx, shot.x, shot.y, radius); ctx.fill();

  // borda de brasa que se afasta e apaga
  ctx.globalAlpha = fade * fade;
  ctx.strokeStyle = BURN_RED;
  ctx.lineWidth = 2.5;
  circle(ctx, shot.x, shot.y, radius * 1.15); ctx.stroke();
  ctx.restore();
}

// Escolhe como desenhar cada tiro pelo tipo. Tesla, onda e explosão não têm direção de voo.
export function drawShots(ctx, p, shots) {
  shots.forEach(shot => {
    if (shot.type === 'teslaDelay') return;
    if (shot.type === 'tesla') return drawTesla(ctx, p, shot);
    if (shot.type === 'onda') return drawWave(ctx, p, shot);
    if (shot.type === 'explosao') return drawExplosion(ctx, shot);
    ctx.save();
    ctx.translate(shot.x, shot.y);
    ctx.rotate(Math.atan2(shot.vy, shot.vx));
    (SHOT_DRAWERS[shot.type] || SHOT_DRAWERS.default)(ctx, p, shot);
    ctx.restore();
  });
}

export function drawSummons(ctx, p, weapons) {
  weapons.filter(weapon => weapon.on && weapon.summon).forEach(weapon => {
    if (weapon.summon.type === 'truck') {
      const { x, y, angle } = weapon.summon;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle - Math.PI / 2);
      ctx.scale(TRUCK.visualScale, TRUCK.visualScale);

      ctx.fillStyle = p['--ink'];
      ctx.fillRect(-20, -13, 40, 26);
      ctx.fillStyle = p['--stone2'];
      ctx.fillRect(-17, -10, 34, 20);
      ctx.fillStyle = p['--ok'];
      ctx.fillRect(-12, -8, 24, 16);
      ctx.fillStyle = p['--stone'];
      circle(ctx, 0, 0, 7); ctx.fill();
      ctx.fillStyle = p['--ink'];
      ctx.fillRect(4, -2, 15, 4);
      ctx.restore();
    } else if (weapon.summon.type === 'cyclone') {
      weapon.summon.cyclones.forEach(cyclone => drawCyclone(ctx, p, cyclone));
    }
  });
}

function drawCyclone(ctx, p, cyclone) {
  ctx.save();
  ctx.translate(cyclone.x, cyclone.y);
  ctx.rotate(cyclone.angle);
  ctx.strokeStyle = p['--wave'];
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, CYCLONE.radius * 0.8, -Math.PI * 0.2, Math.PI * 1.2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, CYCLONE.radius * 0.45, Math.PI * 0.8, Math.PI * 2.2);
  ctx.stroke();
  ctx.fillStyle = p['--stone'];
  circle(ctx, 0, 0, 4); ctx.fill();
  ctx.restore();
}
