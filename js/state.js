// Estado da partida. Tudo que muda durante o jogo vive aqui — nenhum módulo
// guarda estado próprio, e o config.js nunca é alterado.
import {
  WEAPONS, INITIAL_STATS, ENEMY, WEAPON_SLOT_COUNT, WEAPON_REROLLS,
  PREPARATION_DURATION_SECONDS
} from './config.js';

function createSummonState(id) {
  if (id === 'truck') {
    return { type: 'truck', angle: -Math.PI / 2, x: 0, y: 0, hitCooldowns: {} };
  }
  if (id === 'cyclone') {
    return {
      type: 'cyclone',
      cyclones: [
        { angle: -Math.PI / 2, direction: 1, x: 0, y: 0 },
        { angle: Math.PI / 2, direction: -1, x: 0, y: 0 }
      ],
      hitCooldowns: {}
    };
  }
  return null;
}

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
    damageTargetId: null,   // GATLING GUN: alvo do combo atual
    consecutiveHits: 0,     // GATLING GUN: acertos seguidos no alvo
    summon: createSummonState(config.id)
  };
}

// Estado de uma partida nova. width/height são o tamanho do canvas (a torre fica no centro).
export function createState({ width, height }) {
  return {
    width,
    height,
    tower: { x: width / 2, y: height / 2 },

    // ----- Placar e progresso -----
    stats: {
      ...INITIAL_STATS,       // gold, rate e range iniciais
      level: 1,               // nível da torre
      xp: 0,                  // experiência dentro do nível atual
      kills: 0,
      killsTowardNextWave: 0, // abates desde a última onda iniciada por limite de abates
      wavesCleared: 0,        // ondas vencidas (limpas antes do tempo) — cada uma paga WAVE_CLEAR_REWARD
      wave: 0,
      aliveTargets: 0,        // espaços ocupados pelos alvos vivos (o chefe vale vários)
      waveTimeRemaining: PREPARATION_DURATION_SECONDS
    },

    // ----- Armas e loja -----
    weapons: WEAPONS.map(createWeaponState),
    weaponDamageTotals: WEAPONS.reduce((totals, weapon) => {
      totals[weapon.id] = 0;
      return totals;
    }, {}),
    weaponSlots: Array.from({ length: WEAPON_SLOT_COUNT }, () => ({ weapon: null, level: 0 })),
    weaponRerolls: WEAPON_REROLLS, // trocas de arma que ainda restam nesta partida

    // ----- Campo de batalha -----
    targets: [],            // alvos vivos
    enemySpawnQueue: [],    // grupos de alvos que ainda vão aparecer (ver enemies.js)
    shots: [],              // projéteis e efeitos de tiro em andamento
    cannonMarks: [],        // marcas explosivas deixadas pelo canhão
    floats: [],             // textos flutuantes (dano, recompensas, avisos)
    sounds: [],             // ids de som pedidos pela simulação; o áudio (audio.js) toca e limpa

    // ----- Controle -----
    gameTime: 0,            // segundos de jogo (só avança com a simulação rodando)
    gameOver: false,
    gameWon: false,
    waveHp: ENEMY.baseHp,   // vida dos alvos da onda atual
    nextEnemyId: 0,
    dirty: true             // true = a interface precisa ser redesenhada
  };
}

export const getWeapon = (state, id) => state.weapons.find(weapon => weapon.id === id);
