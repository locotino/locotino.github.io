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

// Tira a arma do espaço, devolvendo-a ao sorteio.
function clearWeaponFromSlot(state, slot) {
  const weapon = slot.weapon;
  if (!weapon) return;
  weapon.on = false;
  weapon.slotLevel = 0;
  weapon.cool = 0;
  weapon.damageTargetId = null;
  weapon.consecutiveHits = 0;
  weapon.lockedTarget = null;
  weapon.damageLog = [];
  weapon.damageTotal = 0;
  // Armas que miravam o alvo desta não perdem o alvo: quem valida é a própria arma.
  slot.weapon = null;
  slot.level = 0;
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

// Troca a arma do espaço por outra, gastando uma das WEAPON_REROLLS da partida.
// O sorteio é entre TODAS as armas ainda não equipadas — inclusive a que está saindo, então
// pode cair a mesma arma de novo (e aí ela volta no nível 0, como qualquer arma recém-sorteada).
export function rerollWeaponSlot(state, index) {
  const slot = state.weaponSlots[index];
  if (!slot || !slot.weapon || state.weaponRerolls <= 0) return false;
  clearWeaponFromSlot(state, slot);
  const available = state.weapons.filter(weapon => !weapon.on);
  if (!available.length) { // não deveria acontecer com 10 armas e 8 espaços, mas não deixa a troca sumir
    state.dirty = true;
    return false;
  }
  state.weaponRerolls--;
  assignWeaponToSlot(state, slot, available[Math.floor(Math.random() * available.length)]);
  return true;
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
