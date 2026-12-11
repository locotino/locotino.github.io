// Desenho do canvas. Só LÊ o estado do jogo.
import { WEAPONS, TESLA_ROD_HEIGHT, CROSSBOW, PASSIVE_FX } from './config.js';
import { weaponCooldown } from './stats.js';

// Cores vêm das variáveis CSS (style.css). São lidas uma vez e relidas se o tema do sistema mudar
// (antes, getComputedStyle era chamado dezenas de vezes por quadro).
const CSS_COLORS = ['--line', '--stone', '--stone2', '--ink', '--shot', '--magic', '--ok', '--panel', '--target', '--fire', '--wave', '--crossbow', '--crossbow-light', '--gold'];
const BARREL_COLORS = { flecha: '--crossbow', fogo: '--shot', canhao: '--ink', raio: '--fire', tesla: '--magic', bume: '--ok', onda: '--wave' };
const POISON_GREEN = '#35a853';
const BURN_RED = '#ff3b1f';
// Fogo do Fire Ball: vermelho -> laranja -> amarelo, do núcleo para fora.
const FIRE_COLORS = ['#fff6b0', '#ffd23f', '#ff9a1f', '#ff5a12', '#c81d10'];
const TARGET_CORE = '#1687ff';
const TOWER_BASE_RADIUS = 34;
const TOWER_CORE_RADIUS = 22;
// Para-raios da Tesla: mastro no centro da torre, esferas subindo e a ponta acima de tudo.
const ROD_HEIGHT = TESLA_ROD_HEIGHT; // vem do config: o raio sai exatamente daqui
const ROD_SPHERE_RADIUS = 4.5;
const ROD_TIP_RADIUS = 5.5;
const ROD_Y = tower => tower.y - ROD_HEIGHT; // ponta da haste (de onde sai o raio)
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
  // O para-raios da Tesla é desenhado antes dos canos, para ficar por baixo deles.
  if (equipped.some(weapon => weapon.id === 'tesla')) drawLightningRod(ctx, p, state);
  // A saída do Bumerangue é fixa ao sul da torre, também por baixo dos canos.
  if (equipped.some(weapon => weapon.id === 'bume')) drawBoomerangPort(ctx, p, state);

  // Os canos saem da BORDA da torre, não do centro: assim não ficam empilhados um em cima do
  // outro no meio. Canos mais finos ficam por cima (é só a ordem de desenho).
  // Armas SEM cano: Tesla (para-raios) e Sonic Wave (base que carrega). Só as outras têm cano.
  const NO_BARREL = ['tesla', 'flecha', 'onda', 'bume']; // bume: sai pela saída ao sul
  const barrels = equipped.filter(weapon => !weapon.passive && !NO_BARREL.includes(weapon.id))
    .sort((a, b) => b.w - a.w);
  barrels.forEach(weapon => {
    ctx.save();
    ctx.translate(tower.x, tower.y);
    ctx.rotate(weapon.angle);
    ctx.translate(TOWER_CORE_RADIUS * 0.35, 0); // sai da borda do núcleo
    ctx.fillStyle = p[BARREL_COLORS[weapon.id]];
    ctx.fillRect(0, -weapon.w / 2, weapon.len, weapon.w);
    ctx.restore();
  });

  // A balestra da Flecha fica no MEIO da torre, girando no próprio eixo, por cima dos canos.
  const crossbow = equipped.find(weapon => weapon.id === 'flecha');
  if (crossbow) {
    ctx.save();
    ctx.translate(tower.x, tower.y);
    ctx.rotate(crossbow.angle);
    drawCrossbow(ctx, p, crossbow);
    ctx.restore();
  }
  // As passivas não são cano e não têm mais as bolinhas pontilhadas girando na base: quem
  // mostra que elas estão trabalhando são os efeitos do cenário (brisa do Ventilador e
  // brilho do chão do Núcleo).
  ctx.fillStyle = p['--stone'];
  circle(ctx, tower.x, tower.y, TOWER_CORE_RADIUS); ctx.fill();

  // Mineração: o topo da torre ganha uma moeda de ouro (fica acima do núcleo, abaixo do
  // mastro da Tesla quando os dois estão equipados).
  if (equipped.some(weapon => weapon.id === 'mineracao')) drawGoldCoin(ctx, p, state);

  // Sonic Wave não tem cano: a base da torre é dela. Um anel em volta carrega (0 a 1 do
  // tempo de recarga) e, no disparo, a base inteira acende na cor da onda e apaga.
  const wave = equipped.find(weapon => weapon.id === 'onda');
  if (wave) drawWaveBase(ctx, p, state, wave);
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

// Balestra da Flecha: já transladada para o MEIO da torre e rotacionada para a direção do tiro.
// Diferente das outras armas, ela não é um cano que sai para fora: é uma peça pequena e
// centrada, que gira no próprio eixo. Desenhada centrada em (0,0), então o giro é perfeito.
function drawCrossbow(ctx, p, weapon) {
  const arm = CROSSBOW.armLength;
  const back = CROSSBOW.stockBack;
  const front = CROSSBOW.stockFront;
  const thickness = Math.max(4, weapon.w * 0.6);

  ctx.save();
  ctx.scale(CROSSBOW.scale, CROSSBOW.scale);

  // coronha, centrada no eixo: verde escuro
  ctx.fillStyle = p['--crossbow'];
  ctx.fillRect(-back, -thickness / 2, back + front, thickness);
  // reforço onde o arco se prende
  ctx.fillStyle = p['--ink'];
  ctx.fillRect(front - 6, -thickness / 2 - 2, 5, thickness + 4);

  // arco: duas lâminas curvadas para trás, num verde mais claro para aparecer sobre o núcleo
  ctx.strokeStyle = p['--crossbow-light'];
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  [1, -1].forEach(side => {
    ctx.beginPath();
    ctx.moveTo(front - 2, 0);
    ctx.quadraticCurveTo(front + arm * 0.45, side * arm * 0.55, front - arm * 0.3, side * arm);
    ctx.stroke();
  });

  // corda puxada em V para trás
  ctx.strokeStyle = p['--ink'];
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(front - arm * 0.3, -arm);
  ctx.lineTo(front - arm * 0.85, 0);
  ctx.lineTo(front - arm * 0.3, arm);
  ctx.stroke();

  // flecha pronta na canaleta
  ctx.strokeStyle = p['--ink'];
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(front - arm * 0.85, 0);
  ctx.lineTo(front + 4, 0);
  ctx.stroke();
  ctx.fillStyle = p['--crossbow-light'];
  ctx.beginPath();
  ctx.moveTo(front + 8, 0);
  ctx.lineTo(front + 3, -3);
  ctx.lineTo(front + 3, 3);
  ctx.closePath();
  ctx.fill();

  ctx.lineCap = 'butt';
  ctx.restore();
}

// Saída fixa do Bumerangue: um portal preto ao sul da torre, ligado a ela por um cano.
// O bumerangue nasce aqui (e volta para cá), então ele não sai mais do meio da torre.
function drawBoomerangPort(ctx, p, state) {
  const { tower } = state;
  const length = PASSIVE_FX.bumeranguePortLength;
  const width = PASSIVE_FX.bumeranguePortWidth;
  const startY = tower.y + TOWER_CORE_RADIUS * 0.5; // encostado no núcleo
  const endY = tower.y + length;
  const x = tower.x;

  ctx.save();
  // cano que liga a torre à saída
  ctx.fillStyle = '#0d1210';
  ctx.fillRect(x - width / 2, startY, width, endY - startY);

  // borda clara no cano, para destacar do fundo
  ctx.strokeStyle = p['--line'];
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - width / 2, startY, width, endY - startY);

  // a boca da saída: elipse preta, como um buraco
  const mouth = ctx.createRadialGradient(x, endY, 1, x, endY, width * 0.95);
  mouth.addColorStop(0, '#000');
  mouth.addColorStop(1, '#1a2420');
  ctx.fillStyle = mouth;
  ctx.beginPath();
  ctx.ellipse(x, endY, width * 0.95, width * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p['--stone2'];
  ctx.lineWidth = 2;
  ctx.stroke();

  // anel de energia que pulsa devagar: dá vida à saída sem poluir
  const pulse = 0.5 + 0.5 * Math.sin((state.gameTime || 0) * 2.2);
  ctx.globalAlpha = 0.15 + 0.2 * pulse;
  ctx.strokeStyle = p['--ok'];
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, endY, width * (1.15 + 0.15 * pulse), width * (0.68 + 0.1 * pulse), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Mineração: uma moeda de ouro no topo da torre. O brilho gira dentro dela (como uma moeda
// girando), e a moeda cresce um pouco com o nível da passiva.
function drawGoldCoin(ctx, p, state) {
  const weapon = state.weapons.find(item => item.id === 'mineracao' && item.on);
  if (!weapon) return;
  const level = Math.min(1, weapon.slotLevel / 8);
  const radius = PASSIVE_FX.coinRadius * (0.85 + 0.25 * level);
  const { x, y } = state.tower;
  const coinY = y - TOWER_CORE_RADIUS - radius * 0.55; // apoiada no topo do núcleo
  const spin = ((state.gameTime || 0) / PASSIVE_FX.coinSpinSeconds) * Math.PI * 2;

  ctx.save();
  // sombra leve, para a moeda não flutuar
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#000';
  circle(ctx, x + 2, coinY + 3, radius); ctx.fill();
  ctx.globalAlpha = 1;

  // corpo da moeda: dourado, mais claro em cima
  const body = ctx.createLinearGradient(x - radius, coinY - radius, x + radius, coinY + radius);
  body.addColorStop(0, '#ffe89a');
  body.addColorStop(0.5, p['--gold']);
  body.addColorStop(1, '#b8860b');
  ctx.fillStyle = body;
  circle(ctx, x, coinY, radius); ctx.fill();
  ctx.strokeStyle = '#8a6508';
  ctx.lineWidth = 2;
  circle(ctx, x, coinY, radius); ctx.stroke();

  // aro interno (o desenho de moeda)
  ctx.strokeStyle = 'rgba(138,101,8,0.55)';
  ctx.lineWidth = 1.5;
  circle(ctx, x, coinY, radius * 0.68); ctx.stroke();

  // brilho girando dentro da moeda
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#fffbe6';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, coinY, radius * 0.68, spin, spin + Math.PI * 0.55);
  ctx.stroke();

  // cifrão simples no centro
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = '#8a6508';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, coinY - radius * 0.32);
  ctx.lineTo(x, coinY + radius * 0.32);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ---------- Efeitos das passivas (bem sutis, só para dar vida) ----------
// "#8a63e6" -> "138,99,230", para montar um rgba() com transparência.
function hexToRgb(hex) {
  const value = (hex || '#8a63e6').trim().replace('#', '');
  const full = value.length === 3 ? value.split('').map(c => c + c).join('') : value;
  const number = parseInt(full, 16) || 0;
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255].join(',');
}

const isEquipped = (state, id) =>
  state.weapons.some(weapon => weapon.id === id && weapon.on);

// Núcleo: o chão em volta da torre brilha, respirando devagar. Fica embaixo de tudo, então
// não atrapalha a leitura dos alvos. O brilho cresce um pouco com o nível da passiva.
function drawGroundGlow(ctx, p, state) {
  if (!isEquipped(state, 'nucleo')) return;
  const weapon = state.weapons.find(item => item.id === 'nucleo');
  const level = Math.min(1, (weapon?.slotLevel || 0) / 8);
  const t = state.gameTime || 0;
  const pulse = 0.5 + 0.5 * Math.sin(t * (Math.PI * 2) / PASSIVE_FX.coreGlowPulseSeconds);
  const radius = PASSIVE_FX.coreGlowRadius * (0.9 + 0.1 * level);
  const { x, y } = state.tower;
  const rgb = hexToRgb(p['--magic']); // segue a cor do tema (claro/escuro)

  ctx.save();
  const glow = ctx.createRadialGradient(x, y, TOWER_BASE_RADIUS * 0.6, x, y, radius);
  glow.addColorStop(0, `rgba(${rgb},${PASSIVE_FX.coreGlowOpacity * (0.6 + 0.4 * pulse) * (0.7 + 0.3 * level)})`);
  glow.addColorStop(0.55, `rgba(${rgb},${PASSIVE_FX.coreGlowOpacity * 0.35 * (0.6 + 0.4 * pulse)})`);
  glow.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = glow;
  circle(ctx, x, y, radius); ctx.fill();

  // uma linha fina no chão marcando o alcance do brilho
  ctx.globalAlpha = 0.12 + 0.06 * pulse;
  ctx.strokeStyle = p['--magic'];
  ctx.lineWidth = 1.5;
  circle(ctx, x, y, radius * (0.92 + 0.02 * pulse)); ctx.stroke();
  ctx.restore();
}

// Ventilador: uma brisa atravessa a tela de tempos em tempos. As linhas de vento são
// calculadas a partir do gameTime, sem estado guardado: nada para sincronizar ou limpar.
// Cada linha anda em velocidade e altura diferentes, como um vento de verdade.
function drawBreeze(ctx, p, state) {
  if (!isEquipped(state, 'ventilador')) return;
  const t = state.gameTime || 0;
  const { width, height } = state;
  const cycle = PASSIVE_FX.breezeIntervalSeconds + PASSIVE_FX.breezeSeconds;
  const progress = (t % cycle) / PASSIVE_FX.breezeSeconds; // >1 = entre brisas
  if (progress > 1) return; // pausa entre uma brisa e a próxima

  ctx.save();
  ctx.strokeStyle = p['--ok'];
  ctx.lineCap = 'round';
  for (let i = 0; i < PASSIVE_FX.breezeLines; i++) {
    // cada linha começa um pouco depois da anterior, com uma altura e uma velocidade próprias
    const offset = i * 0.06;
    const local = progress - offset;
    if (local <= 0 || local >= 1) continue;
    const y = (height * (0.18 + 0.62 * ((i * 0.37) % 1))) +
      Math.sin(local * Math.PI * 2 + i) * 6; // sobe e desce de leve
    const x = -60 + (width + 120) * local;
    const length = 40 + 40 * ((i * 0.53) % 1);
    // aparece e some nas pontas, para não "brotar" do nada
    const fade = Math.sin(local * Math.PI);
    ctx.globalAlpha = PASSIVE_FX.breezeOpacity * fade;
    ctx.lineWidth = 1.5 + ((i * 0.41) % 1);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * 0.5, y - 4, x + length, y);
    ctx.stroke();
  }
  ctx.restore();
}

// Base da Sonic Wave: anel de carga em volta do núcleo e um clarão no disparo.
// charge: 0 = recém-disparou, 1 = pronto para atirar. Quando o tiro sai, o clarão aparece e
// a carga cai de novo a zero — é isso que dá a sensação de "carregar".
function drawWaveBase(ctx, p, state, wave) {
  const total = weaponCooldown(state, wave) || 1;
  const charge = Math.max(0, Math.min(1, 1 - wave.cool / total)); // 0..1
  const x = state.tower.x, y = state.tower.y;

  // anel de carga: vai preenchendo no sentido do giro
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = p['--line'];
  circle(ctx, x, y, TOWER_BASE_RADIUS + 5); ctx.stroke(); // trilho apagado
  if (charge > 0) {
    ctx.strokeStyle = p['--wave'];
    ctx.beginPath();
    ctx.arc(x, y, TOWER_BASE_RADIUS + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    ctx.stroke();
  }

  // clarão do disparo: quanto mais perto de 0 a carga, mais forte (e some rápido)
  const flash = Math.max(0, 1 - charge * 6);
  if (flash > 0) {
    ctx.globalAlpha = flash * 0.55;
    ctx.fillStyle = p['--wave'];
    circle(ctx, x, y, TOWER_BASE_RADIUS + 5); ctx.fill();
    ctx.globalAlpha = flash * 0.9;
    ctx.strokeStyle = p['--wave'];
    ctx.lineWidth = 3;
    circle(ctx, x, y, TOWER_BASE_RADIUS + 12); ctx.stroke();
  }

  // núcleo aceso conforme carrega (fraco no começo, forte quando está pronto)
  ctx.globalAlpha = 0.25 + 0.5 * charge;
  ctx.fillStyle = p['--wave'];
  circle(ctx, x, y, TOWER_CORE_RADIUS * (0.6 + 0.3 * charge)); ctx.fill();
  ctx.restore();
}

// Para-raios da Tesla: mastro de metal no centro da torre, duas esferas isolantes e a ponta
// onde o raio nasce. Quando a Tesla carrega, a ponta estala (faíscas e brilho azul).
function drawLightningRod(ctx, p, state) {
  const { tower, weapons } = state;
  const tesla = weapons.find(weapon => weapon.id === 'tesla' && weapon.on);
  if (!tesla) return;
  const tipY = ROD_Y(tower);
  const loading = tesla.cool > 0; // acabou de disparar: ainda recarregando

  // haste de metal
  ctx.strokeStyle = p['--stone2'];
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tower.x, tower.y - TOWER_CORE_RADIUS * 0.6);
  ctx.lineTo(tower.x, tipY);
  ctx.stroke();

  // esferas isolantes ao longo do mastro
  ctx.fillStyle = p['--stone'];
  ctx.strokeStyle = p['--ink'];
  ctx.lineWidth = 1.5;
  [0.38, 0.72].forEach(fraction => {
    const y = tower.y - TOWER_CORE_RADIUS * 0.6 - (tower.y - TOWER_CORE_RADIUS * 0.6 - tipY) * fraction;
    circle(ctx, tower.x, y, ROD_SPHERE_RADIUS); ctx.fill(); ctx.stroke();
  });

  // brilho da ponta: mais forte logo depois do disparo
  const glow = loading ? 0.35 : 0.12;
  const halo = ctx.createRadialGradient(tower.x, tipY, 0, tower.x, tipY, 26);
  halo.addColorStop(0, `rgba(180,155,255,${glow})`);
  halo.addColorStop(1, 'rgba(180,155,255,0)');
  ctx.fillStyle = halo;
  circle(ctx, tower.x, tipY, 26); ctx.fill();

  // ponta: triângulo de metal com a esfera no fim
  ctx.fillStyle = p['--magic'];
  ctx.beginPath();
  ctx.moveTo(tower.x, tipY - 10);
  ctx.lineTo(tower.x + ROD_TIP_RADIUS, tipY + 2);
  ctx.lineTo(tower.x - ROD_TIP_RADIUS, tipY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = p['--ink'];
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // estalo: dois raiozinhos curtos piscando na ponta enquanto carrega
  if (loading) {
    const t = state.gameTime || 0;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 40);
    ctx.strokeStyle = p['--magic'];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tower.x - 2, tipY - 8);
    ctx.lineTo(tower.x - 8, tipY - 16);
    ctx.lineTo(tower.x - 4, tipY - 18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tower.x + 2, tipY - 8);
    ctx.lineTo(tower.x + 8, tipY - 15);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.lineCap = 'butt';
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
      drawGroundGlow(ctx, palette, state); // Núcleo: brilho no chão, por baixo de tudo
      drawTower(ctx, palette, state);
      drawCannonMarks(ctx, palette, state.cannonMarks);
    }
    drawEnemies(ctx, palette, state.targets);
    drawShots(ctx, palette, state.shots);
    drawFloats(ctx, palette, state.floats);
    if (!state.gameOver) drawBreeze(ctx, palette, state); // Ventilador: brisa por cima, bem fraca
    if (state.gameOver) drawGameOver(ctx, width, height);
    ctx.globalAlpha = 1;
  }
  return { draw };
}
