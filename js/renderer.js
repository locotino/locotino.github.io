// Desenho do canvas. Só LÊ o estado do jogo.
import { WEAPONS } from './config.js';

// Cores vêm das variáveis CSS (style.css). São lidas uma vez e relidas se o tema do sistema mudar
// (antes, getComputedStyle era chamado dezenas de vezes por quadro).
const CSS_COLORS = ['--line', '--stone', '--stone2', '--ink', '--shot', '--magic', '--ok', '--panel', '--target', '--fire'];
const BARREL_COLORS = { flecha: '--stone', fogo: '--shot', canhao: '--ink', raio: '--fire', tesla: '--magic', bume: '--ok', onda: '--magic' };
const SUPPORT_COLORS = { mineracao: '--shot', nucleo: '--magic', ventilador: '--ok' };
const POISON_GREEN = '#35a853';
const BURN_RED = '#ff3b1f';
// Fogo do Fire Ball: vermelho -> laranja -> amarelo, do núcleo para fora.
const FIRE_COLORS = ['#fff6b0', '#ffd23f', '#ff9a1f', '#ff5a12', '#c81d10'];
const TARGET_CORE = '#1687ff';
const TOWER_BASE_RADIUS = 34;
const TOWER_CORE_RADIUS = 22;
const HEALTH_BAR_WIDTH = 50;

function readPalette() {
  const styles = getComputedStyle(document.documentElement);
  return Object.fromEntries(CSS_COLORS.map(name => [name, styles.getPropertyValue(name).trim()]));
}

const circle = (ctx, x, y, radius) => { ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); };

// ---------- Projéteis (já transladados e rotacionados para a direção do voo) ----------
function strokePath(ctx, points, layers) {
  ctx.lineJoin = 'round';
  layers.forEach(([color, width]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  });
}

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
  ctx.globalAlpha = Math.max(0.25, 1 - shot.radius / shot.maxRadius * 0.6);
  ctx.strokeStyle = p['--magic'];
  ctx.lineWidth = shot.thickness;
  ctx.lineCap = 'round';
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

// ---------- Cena ----------
function drawTower(ctx, p, state) {
  const { tower, weapons, stats } = state;
  ctx.strokeStyle = p['--line'];
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  circle(ctx, tower.x, tower.y, stats.range); ctx.stroke(); // alcance
  ctx.setLineDash([]);

  ctx.fillStyle = p['--stone2'];
  circle(ctx, tower.x, tower.y, TOWER_BASE_RADIUS); ctx.fill();
  const equipped = [...weapons].filter(weapon => weapon.on);
  equipped.filter(weapon => !weapon.passive).sort((a, b) => b.w - a.w).forEach(weapon => {
    ctx.save();
    ctx.translate(tower.x, tower.y);
    ctx.rotate(weapon.angle);
    ctx.fillStyle = p[BARREL_COLORS[weapon.id]];
    ctx.fillRect(0, -weapon.w / 2, weapon.len, weapon.w);
    ctx.restore();
  });
  // Passivas não são cano: ficam como engrenagens girando ao redor da base, cada uma mais
  // brilhante conforme o nível. Deixam claro na tela o que está apoiando a torre.
  equipped.filter(weapon => weapon.passive).forEach((weapon, index) => {
    const angle = (state.gameTime || 0) * 0.6 + index * (Math.PI * 2 / 3);
    const x = tower.x + Math.cos(angle) * TOWER_BASE_RADIUS;
    const y = tower.y + Math.sin(angle) * TOWER_BASE_RADIUS;
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.45 * Math.min(1, weapon.slotLevel / 8);
    ctx.strokeStyle = p[SUPPORT_COLORS[weapon.id]];
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 4]);
    circle(ctx, x, y, 7);
    ctx.stroke();
    ctx.restore();
  });
  ctx.fillStyle = p['--stone'];
  circle(ctx, tower.x, tower.y, TOWER_CORE_RADIUS); ctx.fill();
}

function drawCannonMarks(ctx, p, marks) {
  marks.forEach(mark => {
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = p['--shot'];
    ctx.strokeStyle = p['--ink'];
    ctx.lineWidth = 2;
    circle(ctx, mark.x, mark.y, mark.radius); ctx.fill(); ctx.stroke();
    ctx.fillStyle = p['--ink'];
    circle(ctx, mark.x, mark.y, 3); ctx.fill();
    ctx.restore();
  });
}

function drawEnemies(ctx, p, targets) {
  targets.forEach(enemy => {
    if (enemy.boss) {
      // Chefe: anel externo para dar o tamanho e o peso antes de acertar o corpo.
      ctx.strokeStyle = p['--target'];
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.5;
      circle(ctx, enemy.x, enemy.y, enemy.r + 7); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = enemy.flash > 0 ? '#fff' : p['--target']; // pisca ao receber dano
    circle(ctx, enemy.x, enemy.y, enemy.r); ctx.fill();
    ctx.fillStyle = enemy.poisonTimeRemaining > 0 ? POISON_GREEN : TARGET_CORE; // verde = envenenado
    circle(ctx, enemy.x, enemy.y, enemy.r * 0.55); ctx.fill();
    ctx.strokeStyle = p['--panel'];
    ctx.lineWidth = 3;
    circle(ctx, enemy.x, enemy.y, enemy.r * 0.55); ctx.stroke();

    // Fire Ball: o alvo queimando fica com chamas em volta do corpo.
    if (enemy.burnTimeRemaining > 0) drawBurnFlames(ctx, enemy);

    // A barra do chefe é mais larga, para a vida enorme dele caber na leitura.
    const barWidth = enemy.boss ? HEALTH_BAR_WIDTH * 2 : HEALTH_BAR_WIDTH;
    const barY = enemy.y - enemy.r - 12;
    const healthPercent = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = p['--line'];
    ctx.fillRect(enemy.x - barWidth / 2, barY, barWidth, enemy.boss ? 8 : 6);
    ctx.fillStyle = enemy.boss ? p['--target'] : p['--ok'];
    ctx.fillRect(enemy.x - barWidth / 2, barY, barWidth * healthPercent, enemy.boss ? 8 : 6);
  });
}

// Chamas de quem está queimando: 5 línguas de fogo girando em volta do corpo, mais altas
// no começo do fogo. Substituem o triângulo de marcação — o alvo agora parece pegar fogo.
function drawBurnFlames(ctx, enemy) {
  const t = enemy.burnTimeRemaining;
  const tongues = 5;
  ctx.save();
  for (let i = 0; i < tongues; i++) {
    const angle = -Math.PI / 2 + (i / tongues) * Math.PI * 2 + Math.sin(t * 3 + i) * 0.15;
    const height = enemy.r * (1.1 + 0.45 * Math.sin(t * 14 + i * 1.9));
    const baseX = enemy.x + Math.cos(angle) * enemy.r * 0.9;
    const baseY = enemy.y + Math.sin(angle) * enemy.r * 0.9;
    const tipX = enemy.x + Math.cos(angle) * (enemy.r * 0.9 + height);
    const tipY = enemy.y + Math.sin(angle) * (enemy.r * 0.9 + height);
    const side = enemy.r * 0.45;

    const flame = ctx.createLinearGradient(baseX, baseY, tipX, tipY);
    flame.addColorStop(0, 'rgba(255,210,63,0.85)');
    flame.addColorStop(0.6, 'rgba(255,90,18,0.7)');
    flame.addColorStop(1, 'rgba(200,29,16,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(baseX + Math.cos(angle + Math.PI / 2) * side, baseY + Math.sin(angle + Math.PI / 2) * side);
    ctx.quadraticCurveTo(
      (baseX + tipX) / 2 + Math.cos(angle + Math.PI / 2) * side * 0.5,
      (baseY + tipY) / 2 + Math.sin(angle + Math.PI / 2) * side * 0.5,
      tipX, tipY
    );
    ctx.quadraticCurveTo(
      (baseX + tipX) / 2 - Math.cos(angle + Math.PI / 2) * side * 0.5,
      (baseY + tipY) / 2 - Math.sin(angle + Math.PI / 2) * side * 0.5,
      baseX - Math.cos(angle + Math.PI / 2) * side, baseY - Math.sin(angle + Math.PI / 2) * side
    );
    ctx.closePath();
    ctx.fill();
  }
  // brilho quente no corpo
  ctx.globalAlpha = 0.25 + 0.15 * Math.abs(Math.sin(t * 10));
  ctx.fillStyle = BURN_RED;
  circle(ctx, enemy.x, enemy.y, enemy.r * 0.75); ctx.fill();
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

function drawShots(ctx, p, shots) {
  shots.forEach(shot => {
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

function drawFloats(ctx, p, floats) {
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  floats.forEach(float => {
    ctx.globalAlpha = Math.min(1, float.t * 2);
    ctx.fillStyle = float.poison ? POISON_GREEN : float.boss ? p['--target'] : float.gold ? p['--shot'] : p['--ink'];
    ctx.fillText(float.txt, float.x, float.y);
  });
  ctx.globalAlpha = 1;
}

function drawGameOver(ctx, width, height) {
  ctx.fillStyle = 'rgba(0,0,0,.68)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Trebuchet MS, sans-serif';
  ctx.fillText('FIM DE JOGO', width / 2, height / 2);
  ctx.font = '20px Trebuchet MS, sans-serif';
  ctx.fillText('A torre foi derrotada', width / 2, height / 2 + 36);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let palette = readPalette();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { palette = readPalette(); });

  function draw(state) {
    const { width, height } = state;
    ctx.clearRect(0, 0, width, height);
    if (!state.gameOver) {
      drawTower(ctx, palette, state);
      drawCannonMarks(ctx, palette, state.cannonMarks);
    }
    drawEnemies(ctx, palette, state.targets);
    drawShots(ctx, palette, state.shots);
    drawFloats(ctx, palette, state.floats);
    if (state.gameOver) drawGameOver(ctx, width, height);
    ctx.globalAlpha = 1;
  }
  return { draw };
}
