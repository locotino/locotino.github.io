// Compra e melhoria de espaços de armas.
import { WEAPON_SLOT_PRICE, WEAPON_SLOT_UPGRADE_MAX_LEVEL } from './config.js';
import { slotUpgradeCost } from './stats.js';

export function assignWeaponToSlot(state, slot, weapon) {
  weapon.on = true;
  weapon.slotLevel = 0;
  weapon.cool = 0;
  weapon.angle = state.weapons[0].angle; // o cano novo já nasce alinhado com os outros
  weapon.damageTargetId = null;
  weapon.consecutiveHits = 0;
  slot.weapon = weapon;
  slot.level = 0;
  state.dirty = true;
}

// Sorteia uma das armas que ainda não foram equipadas.
export function buyWeaponSlot(state, index) {
  const slot = state.weaponSlots[index];
  if (!slot || slot.weapon || state.stats.gold < WEAPON_SLOT_PRICE) return;
  const available = state.weapons.filter(weapon => !weapon.on);
  if (!available.length) return;
  state.stats.gold -= WEAPON_SLOT_PRICE;
  assignWeaponToSlot(state, slot, available[Math.floor(Math.random() * available.length)]);
}

export function upgradeWeaponSlot(state, index) {
  const slot = state.weaponSlots[index];
  if (!slot || !slot.weapon || slot.level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL) return;
  const cost = slotUpgradeCost(slot.level);
  if (state.stats.gold < cost) return;
  state.stats.gold -= cost;
  slot.level++;
  slot.weapon.slotLevel = slot.level;
  state.dirty = true;
}
