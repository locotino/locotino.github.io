// Desenho da torre: base, núcleo, canos, balestra da Flecha, para-raios da Tesla, saída do
// Bumerangue, moeda da Mineração e a base carregável da Sonic Wave.
import { BOOMERANG, CROSSBOW, PASSIVE_FX, TESLA_ROD_HEIGHT, WEAPON_SLOT_UPGRADE_MAX_LEVEL } from '../config.js';
import { weaponCooldown } from '../stats.js';
import { TOWER_BASE_RADIUS, TOWER_CORE_RADIUS, circle } from './common.js';

// Cor do cano de cada arma (variável CSS).
const BARREL_COLORS = { flecha: '--crossbow', fogo: '--shot', canhao: '--ink', raio: '--fire', tesla: '--magic', bume: '--ok', onda: '--wave' };
// Armas SEM cano: Tesla (para-raios), Flecha (balestra no meio), Sonic Wave (base que carrega)
// e Bumerangue (sai pela saída ao sul).
const NO_BARREL = ['tesla', 'flecha', 'onda', 'bume'];

// Para-raios da Tesla: mastro no centro da torre, esferas subindo e a ponta acima de tudo.
const ROD_HEIGHT = TESLA_ROD_HEIGHT; // vem do config: o raio sai exatamente daqui
const ROD_SPHERE_RADIUS = 4.5;
const ROD_TIP_RADIUS = 5.5;
const ROD_Y = tower => tower.y - ROD_HEIGHT; // ponta da haste (de onde sai o raio)

// Quanto da melhoria máxima a passiva já tem (0 a 1); usado só para o visual crescer um pouco.
const upgradeProgress = weapon => Math.min(1, (weapon?.slotLevel || 0) / WEAPON_SLOT_UPGRADE_MAX_LEVEL);

// ---------- Torre (ordem de desenho = ordem de baixo para cima) ----------
export function drawTower(ctx, p, state) {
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
  // Só as armas de ataque com cano entram aqui (ver NO_BARREL).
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
  const length = BOOMERANG.portLength;
  const width = BOOMERANG.portWidth;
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
  const level = upgradeProgress(weapon);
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
