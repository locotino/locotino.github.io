// Nível e experiência da torre. O dano base cresce com o nível e é a referência de todas as armas.
import { TOWER, TOWER_XP } from './config.js';

export const towerDamage = level => TOWER.baseDamage + (level - 1) * TOWER.damagePerLevel;
export const xpToNextLevel = level => Math.round(TOWER_XP.firstLevel * TOWER_XP.growth ** (level - 1));

// Soma XP e sobe quantos níveis forem necessários (o excedente de XP é mantido).
export function gainXp(state, amount) {
  const { stats, tower, floats } = state;
  stats.xp += amount;
  while (stats.xp >= xpToNextLevel(stats.level)) {
    stats.xp -= xpToNextLevel(stats.level);
    stats.level++;
    floats.push({ x: tower.x, y: tower.y - 120, t: 2.5, txt: `Torre nível ${stats.level}!`, gold: true });
  }
  state.dirty = true;
}
