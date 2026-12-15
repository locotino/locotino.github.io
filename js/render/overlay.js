// Camadas por cima do jogo: marcas do canhão, textos flutuantes e a tela de fim de jogo.
import { POISON_GREEN, circle } from './common.js';

export function drawCannonMarks(ctx, p, marks) {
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

export function drawFloats(ctx, p, floats) {
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  floats.forEach(float => {
    ctx.globalAlpha = Math.min(1, float.t * 2);
    ctx.fillStyle = float.poison ? POISON_GREEN : float.boss ? p['--target'] : float.gold ? p['--shot'] : p['--ink'];
    ctx.fillText(float.txt, float.x, float.y);
  });
  ctx.globalAlpha = 1;
}

export function drawPreparationMessage(ctx, width, height) {
  const boxWidth = Math.min(width - 32, 500);
  const boxHeight = 88;
  const left = (width - boxWidth) / 2;
  const top = (height - boxHeight) / 2;
  const centerY = height / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 24, 0.82)';
  ctx.fillRect(left, top, boxWidth, boxHeight);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, boxWidth, boxHeight);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 23px Trebuchet MS, sans-serif';
  ctx.fillText('Compre suas armas,', width / 2, centerY - 13, boxWidth - 32);
  ctx.font = '19px Trebuchet MS, sans-serif';
  ctx.fillText('inimigos a caminho', width / 2, centerY + 16, boxWidth - 32);
  ctx.restore();
}

export function drawPauseMessage(ctx, width, height) {
  const boxWidth = Math.min(width - 32, 440);
  const boxHeight = 88;
  const left = (width - boxWidth) / 2;
  const top = (height - boxHeight) / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 24, 0.82)';
  ctx.fillRect(left, top, boxWidth, boxHeight);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, boxWidth, boxHeight);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 24px Trebuchet MS, sans-serif';
  ctx.fillText('JOGO PAUSADO', width / 2, height / 2 - 12, boxWidth - 32);
  ctx.font = '16px Trebuchet MS, sans-serif';
  ctx.fillText('Clique em Continuar jogo para retomar', width / 2, height / 2 + 17, boxWidth - 32);
  ctx.restore();
}

export function drawGameOver(ctx, width, height, gameWon = false) {
  ctx.fillStyle = 'rgba(0,0,0,.68)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Trebuchet MS, sans-serif';
  ctx.fillText(gameWon ? 'VITÓRIA!' : 'FIM DE JOGO', width / 2, height / 2);
  ctx.font = '20px Trebuchet MS, sans-serif';
  ctx.fillText(
    gameWon ? 'Todas as ondas foram concluídas' : 'A torre foi derrotada',
    width / 2, height / 2 + 36
  );
}
