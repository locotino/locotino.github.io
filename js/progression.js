// Nível e experiência da torre. O dano base cresce com o nível e é a referência de todas as armas.
import { MAX_WAVES, TOWER, TOWER_XP } from './config.js';

export const towerDamage = level => {
  const completedLevels = Math.max(0, Math.min(level, TOWER.maxLevel) - 1);
  return TOWER.baseDamage +
    TOWER.damageIncrement * completedLevels * (completedLevels + 1) / 2;
};
export const xpToNextLevel = level => Math.round(TOWER_XP.firstLevel * TOWER_XP.growth ** (level - 1));
export const xpPerKillAtWave = wave => Math.round(
  TOWER_XP.perKill + TOWER_XP.waveGrowthAmount *
    (Math.min(MAX_WAVES - 1, Math.max(0, wave - 1)) / MAX_WAVES) ** 4
);

// Soma XP e sobe níveis; o excedente é mantido até o nível máximo.
export function gainXp(state, amount) {
  const { stats, tower, floats } = state;
  if (stats.level >= TOWER.maxLevel) {
    stats.level = TOWER.maxLevel;
    stats.xp = 0;
    state.dirty = true;
    return;
  }

  stats.xp += amount;
  while (stats.level < TOWER.maxLevel && stats.xp >= xpToNextLevel(stats.level)) {
    stats.xp -= xpToNextLevel(stats.level);
    stats.level++;
    floats.push({ x: tower.x, y: tower.y - 120, t: 2.5, txt: `Torre nível ${stats.level}!`, gold: true });
  }
  if (stats.level === TOWER.maxLevel) stats.xp = 0;
  state.dirty = true;
}
