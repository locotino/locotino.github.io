// Estado da partida. Tudo que muda durante o jogo vive aqui — nenhum módulo
// guarda estado próprio, e o config.js nunca é alterado.
import {
  WEAPONS, INITIAL_STATS, ENEMY, WEAPON_SLOT_COUNT, WEAPON_REROLLS, WAVE_DURATION_SECONDS
} from './config.js';

// Cada arma da partida = configuração (imutável) + campos de execução.
function createWeaponState(config) {
  return {
    ...config,
    on: false,              // já foi equipada?
    slotLevel: 0,           // melhorias compradas
    cool: 0,                // tempo até o próximo disparo
    angle: 0,               // direção do cano
    damageTotal: 0,
    damageLog: [],          // { time, damage } dos últimos segundos (para o DPS)
    lockedTarget: null,
    damageTargetId: null,   // arma de fogo: alvo do combo atual
    consecutiveHits: 0      // arma de fogo: acertos seguidos no alvo
  };
}

export function createState({ width, height }) {
  return {
    width,
    height,
    tower: { x: width / 2, y: height / 2 },
    stats: {
      ...INITIAL_STATS,
      level: 1,          // nível da torre
      xp: 0,             // experiência dentro do nível atual
      kills: 0,
      killsTowardNextWave: 0,
      wavesCleared: 0,   // ondas vencidas (limpas antes do tempo) — cada uma paga WAVE_CLEAR_REWARD
      wave: 1,
      aliveTargets: 0,
      waveTimeRemaining: WAVE_DURATION_SECONDS
    },
    weapons: WEAPONS.map(createWeaponState),
    weaponSlots: Array.from({ length: WEAPON_SLOT_COUNT }, () => ({ weapon: null, level: 0 })),
    weaponRerolls: WEAPON_REROLLS, // trocas de arma que ainda restam nesta partida
    targets: [],
    enemySpawnQueue: [],
    shots: [],
    floats: [],        // textos flutuantes (dano, recompensas, avisos)
    sounds: [],        // ids de som pedidos pela simulação; o áudio (audio.js) toca e limpa
    cannonMarks: [],
    gameTime: 0,
    gameOver: false,
    waveHp: ENEMY.baseHp,
    nextEnemyId: 0,
    dirty: true        // true = a interface precisa ser redesenhada
  };
}

export const getWeapon = (state, id) => state.weapons.find(weapon => weapon.id === id);
