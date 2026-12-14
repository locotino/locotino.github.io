// Valores derivados: dano, cadência, custos, DPS. Funções puras sobre o estado.
// O dano e a cadência já incluem os bônus das armas passivas (Núcleo, Arise, Ventilador).
import { MONEY_PER_KILL, WEAPON_SLOT_UPGRADE_COSTS } from './config.js';
import { towerDamage } from './progression.js';
import { classDamageMultiplier, damageMultiplier, goldMultiplier, rateMultiplier } from './passives.js';

// Dinheiro por abate já com a Mineração (o prêmio de onda e o chefe são tratados em outro lugar).
export const moneyPerKill = state => Math.round(MONEY_PER_KILL * goldMultiplier(state));
// Preço da próxima melhoria de um espaço que está no nível "level" (undefined no nível máximo).
export const slotUpgradeCost = level => WEAPON_SLOT_UPGRADE_COSTS[level];

// Dano da arma = dano da torre (com o Núcleo) × % da arma × bônus das melhorias.
export const weaponDamagePercent = weapon =>
  weapon.damagePercent * (1 + weapon.slotLevel * weapon.damagePerLevel);

export const weaponDamage = (state, weapon) =>
  Math.max(1, Math.round(
    towerDamage(state.stats.level) * damageMultiplier(state) * classDamageMultiplier(state, weapon) *
    weaponDamagePercent(weapon) / 100));

// Cadência: o Ventilador acelera só as armas ativas; summons e passivas mantêm seu ritmo.
export const weaponCooldown = (state, weapon) => {
  const activeRateMultiplier = weapon.class === 'ativa' ? rateMultiplier(state) : 1;
  return 1 / (state.stats.rate * weapon.rate *
    (1 + weapon.slotLevel * weapon.ratePerLevel) * activeRateMultiplier);
};

// DPS dos últimos 5 segundos (descarta registros antigos do log).
export const DPS_WINDOW_SECONDS = 5;
export function weaponDps(state, weapon) {
  const now = state.gameTime;
  weapon.damageLog = weapon.damageLog.filter(hit => now - hit.time <= DPS_WINDOW_SECONDS);
  const recent = weapon.damageLog.reduce((sum, hit) => sum + hit.damage, 0);
  return recent / Math.min(DPS_WINDOW_SECONDS, Math.max(now, 0.1));
}
