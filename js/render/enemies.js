// Desenho dos alvos: corpo, chefe, veneno, chamas do Fire Ball e barra de vida.
import { BURN_RED, POISON_GREEN, circle } from './common.js';

const HEALTH_BAR_WIDTH = 50;

export function drawEnemies(ctx, p, targets, goblinImage = null) {
  targets.forEach(enemy => {
    if (enemy.boss) {
      // Chefe: anel externo para dar o tamanho e o peso antes de acertar o corpo.
      ctx.strokeStyle = p['--target'];
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.5;
      circle(ctx, enemy.x, enemy.y, enemy.r + 7); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (goblinImage?.complete && goblinImage.naturalWidth > 0) {
      const size = enemy.r * 2.2;
      ctx.drawImage(goblinImage, enemy.x - size / 2, enemy.y - size / 2, size, size);
      if (enemy.flash > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.7, enemy.flash * 7);
        ctx.fillStyle = '#fff';
        circle(ctx, enemy.x, enemy.y, enemy.r);
        ctx.fill();
        ctx.restore();
      }
    } else {
      ctx.fillStyle = enemy.flash > 0 ? '#fff' : p['--target'];
      circle(ctx, enemy.x, enemy.y, enemy.r); ctx.fill();
    }
    if (enemy.slowedByTruck) {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      circle(ctx, enemy.x, enemy.y, enemy.r + 4); ctx.stroke();
    }
    if (enemy.poisonTimeRemaining > 0) {
      ctx.strokeStyle = POISON_GREEN;
      ctx.lineWidth = 2;
      circle(ctx, enemy.x, enemy.y, enemy.r + (enemy.slowedByTruck ? 8 : 4)); ctx.stroke();
    }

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
