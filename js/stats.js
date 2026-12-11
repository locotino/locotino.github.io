// Valores derivados: dano, cadência, custos, DPS. Funções puras sobre o estado.
import { MONEY_PER_KILL, WEAPON_SLOT_UPGRADE_COSTS } from './config.js';
import { towerDamage } from './progression.js';

export const moneyPerKill = () => MONEY_PER_KILL;
export const slotUpgradeCost = level => WEAPON_SLOT_UPGRADE_COSTS[level];

// Dano da arma = dano da torre × % da arma × bônus das melhorias.
export const weaponDamagePercent = weapon =>
  weapon.damagePercent * (1 + weapon.slotLevel * weapon.damagePerLevel);

export const weaponDamage = (state, weapon) =>
  Math.max(1, Math.round(towerDamage(state.stats.level) * weaponDamagePercent(weapon) / 100));

export const weaponCooldown = (state, weapon) =>
  1 / (state.stats.rate * weapon.rate * (1 + weapon.slotLevel * weapon.ratePerLevel));

// DPS dos últimos 5 segundos (descarta registros antigos do log).
export const DPS_WINDOW_SECONDS = 5;
export function weaponDps(state, weapon) {
  const now = state.gameTime;
  weapon.damageLog = weapon.damageLog.filter(hit => now - hit.time <= DPS_WINDOW_SECONDS);
  const recent = weapon.damageLog.reduce((sum, hit) => sum + hit.damage, 0);
  return recent / Math.min(DPS_WINDOW_SECONDS, Math.max(now, 0.1));
}
