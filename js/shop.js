// Loja de armas: comprar (sorteia uma arma), melhorar e trocar a arma de um espaço.
import { WEAPON_SLOT_PRICE, WEAPON_SLOT_UPGRADE_MAX_LEVEL } from './config.js';
import { slotUpgradeCost } from './stats.js';

// Sorteia, entre as armas que ainda não estão equipadas, uma para o espaço. Null se não sobrou.
function pickRandomWeapon(state) {
  const available = state.weapons.filter(weapon => !weapon.on);
  return available.length ? available[Math.floor(Math.random() * available.length)] : null;
}

// Põe a arma no espaço, no nível 0 e já alinhada com as outras.
export function assignWeaponToSlot(state, slot, weapon) {
  weapon.on = true;
  weapon.slotLevel = 0;
  weapon.cool = 0;
  weapon.angle = state.weapons[0].angle; // o cano novo já nasce alinhado com os outros
  weapon.damageTargetId = null;
  weapon.consecutiveHits = 0;
  if (weapon.summon) weapon.summon.hitCooldowns = {};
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
  if (weapon.summon) weapon.summon.hitCooldowns = {};
  weapon.damageLog = [];
  weapon.damageTotal = 0;
  // Armas que miravam o alvo desta não perdem o alvo: quem valida é a própria arma.
  slot.weapon = null;
  slot.level = 0;
}

// Compra: gasta WEAPON_SLOT_PRICE e sorteia uma arma para o espaço vazio.
export function buyWeaponSlot(state, index) {
  const slot = state.weaponSlots[index];
  if (!slot || slot.weapon || state.stats.gold < WEAPON_SLOT_PRICE) return;
  const weapon = pickRandomWeapon(state);
  if (!weapon) return;
  state.stats.gold -= WEAPON_SLOT_PRICE;
  assignWeaponToSlot(state, slot, weapon);
}

// Troca a arma do espaço por outra, gastando uma das WEAPON_REROLLS da partida (sem custo em
// dinheiro). O sorteio é entre TODAS as armas ainda não equipadas — inclusive a que está
// saindo, então pode cair a mesma arma de novo (e aí ela volta no nível 0).
export function rerollWeaponSlot(state, index) {
  const slot = state.weaponSlots[index];
  if (!slot || !slot.weapon || state.weaponRerolls <= 0) return false;
  clearWeaponFromSlot(state, slot);
  const weapon = pickRandomWeapon(state); // a arma que saiu já voltou ao sorteio: sempre há uma
  if (!weapon) {
    state.dirty = true;
    return false;
  }
  state.weaponRerolls--;
  assignWeaponToSlot(state, slot, weapon);
  return true;
}

// Melhoria: +1 nível, pelo preço da tabela WEAPON_SLOT_UPGRADE_COSTS.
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
