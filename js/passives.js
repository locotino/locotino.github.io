// Armas passivas: não atiram. Ficam apoiadas na base da torre e só dão suporte.
// Tudo é derivado do estado (nenhum módulo guarda bônus próprio), então comprar, melhorar
// ou ganhar uma passiva já muda o efeito no quadro seguinte, sem precisar "recalcular" nada.
import { PASSIVE } from './config.js';

export const isPassive = weapon => Boolean(weapon && weapon.passive);

// Passivas equipadas (ligadas). Uma passiva nunca aparece duas vezes: cada arma é única.
export const passiveWeapons = state => state.weapons.filter(weapon => weapon.on && weapon.passive);

// Bônus total de uma passiva: o valor base (nível 0) + o bônus por melhoria × nível.
// Se a mesma passiva estiver equipada em mais de um espaço, os bônus se somam.
export const passiveBonus = (state, effect) =>
  passiveWeapons(state)
    .filter(weapon => weapon.effect === effect)
    .reduce((total, weapon) => total + PASSIVE[effect] + weapon.slotLevel * weapon.passivePerLevel, 0);

// Ouro recebido por abate (o combat.js usa este valor em vez do fixo do config).
export const goldMultiplier = state => 1 + passiveBonus(state, 'ouro');

// Multiplicador de dano da torre (todas as armas herdam, porque o dano delas é % da torre).
export const damageMultiplier = state => 1 + passiveBonus(state, 'dano');

// Multiplicador de cadência das armas que atiram (as passivas não têm cadência).
export const rateMultiplier = state => 1 + passiveBonus(state, 'cadencia');
