// Efeitos de ambiente das passivas: brilho do chão (Núcleo) e brisa (Ventilador).
// Tudo é calculado a partir de state.gameTime, sem estado guardado: nada para sincronizar.
import { PASSIVE_FX, WEAPON_SLOT_UPGRADE_MAX_LEVEL } from '../config.js';
import { TOWER_BASE_RADIUS, circle } from './common.js';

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
export function drawGroundGlow(ctx, p, state) {
  if (!isEquipped(state, 'nucleo')) return;
  const weapon = state.weapons.find(item => item.id === 'nucleo');
  const level = Math.min(1, (weapon?.slotLevel || 0) / WEAPON_SLOT_UPGRADE_MAX_LEVEL);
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
export function drawBreeze(ctx, p, state) {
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
