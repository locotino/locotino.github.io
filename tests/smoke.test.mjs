// Testes da simulação (sem navegador). Rode com:  npm test   (ou: node --test)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { bossHpFor, isBossWave, liveSlotsOf, liveSlotsUsed, moveTargets, spawnWave, waveHpFor } from '../js/enemies.js';
import { towerDamage, xpToNextLevel, xpPerKillAtWave, gainXp } from '../js/progression.js';
import { moneyPerKill, weaponCooldown, weaponDamage, weaponDamagePercent } from '../js/stats.js';
import { classDamageMultiplier, damageMultiplier, goldMultiplier, rateMultiplier } from '../js/passives.js';
import { assignWeaponToSlot, upgradeWeaponSlot, buyWeaponSlot, rerollWeaponSlot } from '../js/shop.js';
import { updateShots } from '../js/projectiles.js';
import { fireWeapon, updateWeapons } from '../js/weapons.js';
import { aimAngle, acquireTarget } from '../js/targeting.js';
import { advanceWave, WAVE_END } from '../js/waves.js';
import { damageTarget } from '../js/combat.js';
import { applyArrowPoison, applyFireBall, fireBurnDamage, processFireBurn } from '../js/effects.js';
import { addGold, addTargetHealth, equipFree, levelUpTower } from '../js/dev.js';
import {
  WEAPONS, INITIAL_STATS, ENEMY, STARTING_MONEY, WEAPON_SLOT_COUNT, WEAPON_SLOT_PRICE,
  MONEY_PER_KILL, ENEMIES_PER_WAVE, ENEMY_SPAWN_INTERVAL_SECONDS,
  WEAPON_SLOT_UPGRADE_MAX_LEVEL, TOWER, TOWER_XP, PASSIVE, BOSS, MAX_LIVE_TARGETS, MAX_WAVES, WEAPON_REROLLS,
  WAVE_CLEAR_REWARD, PREPARATION_DURATION_SECONDS, WAVE_DURATION_SECONDS,
  FIREBALL, TESLA_ROD_HEIGHT, TESLA_REPEAT_DELAY_SECONDS, TESLA_REPEAT_DAMAGE_MULTIPLIER,
  BOOMERANG, TRUCK, CYCLONE
} from '../js/config.js';

// Bônus de UMA melhoria de cada passiva (cada passiva tem o seu valor no config).
const perLevel = id => WEAPONS.find(weapon => weapon.id === id).passivePerLevel;
const assertClose = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} !== ${expected}`);

const SIZE = { width: 960, height: 520 };
// Most simulation tests exercise active combat; preparation has its own focused coverage.
const newGame = () => {
  const game = createGame(SIZE);
  advanceWave(game.state, WAVE_END.TIMEOUT);
  return game;
};
const run = (game, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) game.update(dt); };

function assertSane(state) {
  for (const e of state.targets) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp), 'alvo com valor inválido');
    assert.ok(e.hp > 0, 'alvo morto ainda na lista');
  }
  for (const s of state.shots) if (!['tesla', 'teslaDelay'].includes(s.type)) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y), 'projétil inválido');
  }
  assert.equal(state.stats.aliveTargets, liveSlotsUsed(state.targets)); // o chefe ocupa vários espaços
}

test('config não é alterado pelo jogo', () => {
  const before = JSON.stringify([WEAPONS, INITIAL_STATS]);
  const game = newGame();
  equipFree(game.state, 'flecha'); addGold(game.state); run(game, 30);
  assert.equal(JSON.stringify([WEAPONS, INITIAL_STATS]), before);
});

test('armas sem categoria recebem ativa/passiva e summons mantêm a tag existente', () => {
  for (const weapon of WEAPONS) {
    assert.ok(weapon.class, `${weapon.id} deveria ter uma categoria`);
    if (weapon.passive) assert.equal(weapon.class, 'passiva', weapon.id);
    else if (['bume', 'truck', 'cyclone'].includes(weapon.id)) assert.equal(weapon.class, 'summon', weapon.id);
    else assert.equal(weapon.class, 'ativa', weapon.id);
  }
});

test('vida de inimigos comuns e chefes segue a curva quartica ate a onda 100', () => {
  const increaseAtWave100 = ENEMY.hpGrowthAmount * (99 / 100) ** 4;
  assert.equal(waveHpFor(1), 200);
  assert.equal(waveHpFor(10), 1499);
  assert.equal(waveHpFor(100), Math.round(200 + increaseAtWave100));
  assert.equal(bossHpFor(1), 99001);
  assert.equal(bossHpFor(10), 100300);
  assert.equal(bossHpFor(100), Math.round(99001 + increaseAtWave100));
  assert.ok(waveHpFor(5) > waveHpFor(1));
});

test('início da partida', () => {
  const { state } = createGame(SIZE);
  assert.equal(state.targets.length, 0);
  assert.equal(state.enemySpawnQueue.length, 0);
  assert.equal(state.stats.wave, 0);
  assert.equal(state.stats.waveTimeRemaining, PREPARATION_DURATION_SECONDS);
  assert.equal(STARTING_MONEY, WEAPON_SLOT_COUNT * WEAPON_SLOT_PRICE);
  assert.equal(state.stats.gold, INITIAL_STATS.gold);
  assert.ok(state.weapons.every(w => !w.on));
});

test('a preparação dura 20 segundos e inicia a onda 1 sem prêmio de onda', () => {
  const game = createGame(SIZE);
  const gold = game.state.stats.gold;
  for (let frame = 0; frame < PREPARATION_DURATION_SECONDS * 60 - 1; frame++) game.update(1 / 60);
  assert.equal(game.state.stats.wave, 0);
  assert.equal(game.state.targets.length, 0);

  game.update(1 / 60);
  assert.equal(game.state.stats.wave, 1);
  assert.equal(game.state.waveTimeRemaining, WAVE_DURATION_SECONDS);
  assert.equal(game.state.targets.length, 1);
  assert.equal(game.state.enemySpawnQueue[0].remaining, ENEMIES_PER_WAVE - 1);
  assert.equal(game.state.stats.gold, gold);
  assert.equal(game.state.stats.wavesCleared, 0);
  assert.ok(game.state.floats.every(float => float.txt !== 'Tempo esgotado'));
});

test('inimigos aparecem um por vez no mesmo ponto inicial', () => {
  const game = newGame();
  const { state } = game;
  const initialPosition = { x: state.targets[0].x, y: state.targets[0].y };

  game.update(ENEMY_SPAWN_INTERVAL_SECONDS);

  assert.equal(state.targets.length, 2);
  assert.equal(state.targets[1].x, initialPosition.x);
  assert.equal(state.targets[1].y, initialPosition.y);
  assert.equal(state.enemySpawnQueue[0].remaining, ENEMIES_PER_WAVE - 2);
});

test('a onda cria os 15 inimigos ao longo do tempo', () => {
  const game = newGame();

  run(game, ENEMY_SPAWN_INTERVAL_SECONDS * ENEMIES_PER_WAVE);

  assert.equal(game.state.targets.length, ENEMIES_PER_WAVE);
  assert.equal(game.state.enemySpawnQueue.length, 0);
});

test('Flecha prioriza alvos não envenenados desde o nível 0', () => {
  const { state } = newGame();
  equipFree(state, 'flecha');
  const arrow = state.weapons.find(weapon => weapon.id === 'flecha');
  const poisoned = state.targets[0];
  poisoned.poisonTimeRemaining = 1;
  const unpoisoned = { ...poisoned, id: -1, poisonTimeRemaining: 0 };
  state.targets.push(unpoisoned);
  arrow.lockedTarget = poisoned;

  assert.equal(arrow.slotLevel, 0);
  assert.equal(acquireTarget(state, arrow), unpoisoned);

  unpoisoned.poisonTimeRemaining = 1;
  arrow.lockedTarget = poisoned;
  assert.equal(acquireTarget(state, arrow), poisoned, 'sem alvos limpos, continua mirando um alvo');
});

test('a mira prevê a velocidade real do alvo lento ou parado', () => {
  const state = { tower: { x: 0, y: 0 } };
  const weapon = { speed: 100 };
  const target = { x: 100, y: 0, theta: 0, omega: 1, movementOmega: 0.2, R: 100 };
  const slowedAim = aimAngle(state, weapon, target);
  const normalAim = aimAngle(state, weapon, { ...target, movementOmega: 1 });
  const stationaryAim = aimAngle(state, weapon, { ...target, movementOmega: 0 });

  assert.ok(slowedAim > 0 && slowedAim < normalAim, 'a lentidão reduz a antecipação');
  assert.ok(Math.abs(stationaryAim) < 1e-9, 'um alvo parado não deve receber antecipação');
});

test('o projétil acerta um alvo lento usando a velocidade efetiva', () => {
  const { state } = newGame();
  equipFree(state, 'canhao');
  const weapon = state.weapons.find(item => item.id === 'canhao');
  const enemy = state.targets[0];
  state.stats.range = 1000;
  enemy.theta = 0;
  enemy.R = 205;
  enemy.x = state.tower.x + enemy.R;
  enemy.y = state.tower.y;
  enemy.omega = 1;
  enemy.movementOmega = 0.2;
  enemy.slowedByTruck = true;
  enemy.hp = enemy.maxHp = 1e6;
  weapon.angle = aimAngle(state, weapon, enemy);
  weapon.cool = 0;

  const dt = 1 / 60;
  for (let i = 0; i < 60 && enemy.hp === enemy.maxHp; i++) {
    moveTargets(state, dt);
    updateWeapons(state, dt);
    enemy.slowedByTruck = true;
    updateShots(state, dt);
  }

  assert.ok(enemy.hp < enemy.maxHp, 'o projétil deve interceptar o alvo lento');
});

test('duração do veneno cresce até 3s no nível 7 e 5s no nível 8', () => {
  const { state } = newGame();
  equipFree(state, 'flecha');
  const arrow = state.weapons.find(weapon => weapon.id === 'flecha');
  const enemy = state.targets[0];

  arrow.slotLevel = 0;
  applyArrowPoison(enemy, arrow);
  assertClose(enemy.poisonTimeRemaining, 1);
  arrow.slotLevel = 7;
  applyArrowPoison(enemy, arrow);
  assertClose(enemy.poisonTimeRemaining, 3);
  arrow.slotLevel = 8;
  applyArrowPoison(enemy, arrow);
  assertClose(enemy.poisonTimeRemaining, 5);
});

test('Gatling escolhe quem tem mais vida e mantém o alvo até eliminá-lo', () => {
  const { state } = newGame();
  equipFree(state, 'fogo');
  const gatling = state.weapons.find(weapon => weapon.id === 'fogo');
  const first = state.targets[0];
  first.hp = 90;
  first.maxHp = 500;
  const higherHp = { ...first, id: -1, hp: 100, maxHp: 150 };
  state.targets.push(higherHp);

  assert.equal(acquireTarget(state, gatling), higherHp);

  higherHp.hp = 1;
  assert.equal(acquireTarget(state, gatling), higherHp, 'não troca para um alvo com mais vida restante');

  state.targets = [first];
  assert.equal(acquireTarget(state, gatling), first, 'escolhe um novo alvo após a eliminação');
});

// As passivas não atiram: o teste de tiro vale só para as armas de ataque.
for (const base of WEAPONS.filter(weapon => !weapon.passive)) {
  test(`arma "${base.id}" dispara e causa dano (nível 0 e máximo)`, () => {
    for (const level of [0, WEAPON_SLOT_UPGRADE_MAX_LEVEL]) {
      const game = newGame();
      const { state } = game;
      equipFree(state, base.id);
      addGold(state, 1e6);
      for (let i = 0; i < level; i++) upgradeWeaponSlot(state, 0);
      run(game, 45);
      const weapon = state.weapons.find(w => w.id === base.id);
      assert.ok(weapon.damageTotal > 0, `${base.id} nível ${level} não causou dano`);
      assertSane(state);
    }
  });
}

test('recompensa é paga uma vez por morte', () => {
  const game = newGame();
  const { state } = game;
  equipFree(state, 'tesla');
  state.stats.level = 300; // torre forte: mata rápido, inclusive vários alvos por choque
  run(game, 30);
  assert.ok(state.stats.kills > 0);
  const waveRewards = state.stats.wavesCleared * WAVE_CLEAR_REWARD; // ondas vencidas pagam à parte
  assert.equal(state.stats.gold, INITIAL_STATS.gold + state.stats.kills * moneyPerKill(state) + waveRewards);
  assert.equal(moneyPerKill(state), MONEY_PER_KILL, 'sem Mineração, o prêmio é o do config');
});

test('as quatro passivas existem na pool e não atiram', () => {
  const passives = WEAPONS.filter(weapon => weapon.passive);
  assert.deepEqual(passives.map(weapon => weapon.effect).sort(), ['arise', 'cadencia', 'dano', 'ouro']);
  const game = newGame();
  const { state } = game;
  state.stats.level = 100;
  equipFree(state, 'raio'); // uma arma de ataque, para haver mortes
  for (const passive of passives) equipFree(state, passive.id);
  run(game, 30);
  for (const passive of passives) {
    const weapon = state.weapons.find(item => item.id === passive.id);
    assert.ok(weapon.on, `${passive.id} deveria estar equipada`);
    assert.equal(weapon.damageTotal, 0, `${passive.id} não deveria causar dano`);
    assert.equal(state.shots.filter(shot => shot.type === passive.id).length, 0);
  }
  assert.ok(state.stats.kills > 0, 'sem passivas atirando, as armas de ataque ainda matam');
});

test('Arise aumenta dano summon e reduz dano ativo, escalando igualmente por melhoria', () => {
  const { state } = newGame();
  const active = state.weapons.find(weapon => weapon.class === 'ativa');
  const summon = state.weapons.find(weapon => weapon.class === 'summon');
  const rawDamage = weapon =>
    towerDamage(state.stats.level) * damageMultiplier(state) * weaponDamagePercent(weapon) / 100;
  const arise = state.weapons.find(weapon => weapon.id === 'arise');

  equipFree(state, 'arise');
  const baseDamage = PASSIVE.arise;
  assert.equal(classDamageMultiplier(state, summon), 1 + baseDamage);
  assert.equal(classDamageMultiplier(state, active), 1 - baseDamage);
  assert.equal(weaponDamage(state, summon), Math.max(1, Math.round(rawDamage(summon) * (1 + baseDamage))));
  assert.equal(weaponDamage(state, active), Math.max(1, Math.round(rawDamage(active) * (1 - baseDamage))));

  upgradeWeaponSlot(state, 0);
  const upgradedBonus = PASSIVE.arise + arise.passivePerLevel;
  assert.equal(classDamageMultiplier(state, summon), 1 + upgradedBonus);
  assert.equal(classDamageMultiplier(state, active), 1 - upgradedBonus);
  assert.equal(weaponDamage(state, summon), Math.max(1, Math.round(rawDamage(summon) * (1 + upgradedBonus))));
  assert.equal(weaponDamage(state, active), Math.max(1, Math.round(rawDamage(active) * (1 - upgradedBonus))));
});

test('Mineração aumenta o ouro por abate', () => {
  const { state } = newGame();
  assert.equal(goldMultiplier(state), 1);
  equipFree(state, 'mineracao');
  const expected = Math.round(MONEY_PER_KILL * (1 + PASSIVE.ouro));
  assert.equal(goldMultiplier(state), 1 + PASSIVE.ouro);
  assert.equal(moneyPerKill(state), expected);
  upgradeWeaponSlot(state, 0);
  assert.equal(moneyPerKill(state), Math.round(MONEY_PER_KILL * (1 + PASSIVE.ouro + perLevel('mineracao'))));
  // uma morte paga exatamente o prêmio mostrado
  const gold = state.stats.gold;
  damageTarget(state, state.targets[0], 1e12, null);
  assert.equal(state.stats.gold, gold + moneyPerKill(state));
});

test('Núcleo aumenta o dano da torre e o de todas as armas', () => {
  const { state } = newGame();
  const attacker = state.weapons.find(weapon => !weapon.passive);
  const before = weaponDamage(state, attacker);
  equipFree(state, 'nucleo');
  assert.equal(damageMultiplier(state), 1 + PASSIVE.dano);
  assert.equal(weaponDamage(state, attacker), Math.max(1, Math.round(before * (1 + PASSIVE.dano))));
  upgradeWeaponSlot(state, 0);
  assertClose(damageMultiplier(state), 1 + PASSIVE.dano + perLevel('nucleo'));
  assert.equal(weaponDamage(state, { ...attacker, slotLevel: 0 }),
    Math.max(1, Math.round(towerDamage(state.stats.level) * (1 + PASSIVE.dano + perLevel('nucleo'))
      * attacker.damagePercent / 100)));
});

test('Ventilador acelera só ativas e reduz dano das classes ativa e summon', () => {
  const { state } = newGame();
  const active = state.weapons.find(weapon => weapon.class === 'ativa');
  const summon = state.weapons.find(weapon => weapon.class === 'summon');
  const beforeActiveCooldown = weaponCooldown(state, active);
  const beforeSummonCooldown = weaponCooldown(state, summon);
  const beforeActiveDamage = weaponDamage(state, active);
  const beforeSummonDamage = weaponDamage(state, summon);
  equipFree(state, 'ventilador');
  assert.equal(rateMultiplier(state), 1 + PASSIVE.cadencia);
  assertClose(weaponCooldown(state, active), beforeActiveCooldown / (1 + PASSIVE.cadencia));
  assertClose(weaponCooldown(state, summon), beforeSummonCooldown);
  assert.ok(weaponDamage(state, active) < beforeActiveDamage);
  assert.ok(weaponDamage(state, summon) < beforeSummonDamage);

  upgradeWeaponSlot(state, 0);
  const penalty = PASSIVE.cadencia + perLevel('ventilador');
  assertClose(classDamageMultiplier(state, active), 1 - penalty);
  assertClose(classDamageMultiplier(state, summon), 1 - penalty);
  assertClose(weaponCooldown(state, active),
    beforeActiveCooldown / (1 + PASSIVE.cadencia + perLevel('ventilador')));
  assertClose(weaponCooldown(state, summon), beforeSummonCooldown);
});

test('o sorteio da loja nunca repete uma arma (cada passiva é única)', () => {
  const { state } = newGame();
  addGold(state, 1e6);
  for (let i = 0; i < WEAPON_SLOT_COUNT; i++) buyWeaponSlot(state, i);
  const ids = state.weaponSlots.map(slot => slot.weapon.id);
  assert.equal(new Set(ids).size, WEAPON_SLOT_COUNT, `armas repetidas: ${ids}`);
  // com a mesma passiva só uma vez, o bônus é o de um único exemplar
  const nucleo = state.weapons.find(weapon => weapon.id === 'nucleo');
  const expected = nucleo.on ? 1 + PASSIVE.dano : 1;
  assertClose(damageMultiplier(state), expected);
});

test('chefe: nasce a cada 10 ondas e aparece primeiro, com vida multiplicada e corpo maior', () => {
  assert.equal(isBossWave(0), false);
  assert.equal(isBossWave(10), true);
  assert.equal(isBossWave(20), true);
  assert.equal(isBossWave(5), false);
  assert.equal(isBossWave(9), false);
  assert.equal(isBossWave(11), false);

  const game = newGame();
  const { state } = game;
  state.stats.wave = 10;
  state.waveHp = waveHpFor(10);
  state.enemySpawnQueue = [];
  state.targets = [];
  spawnWave(state);
  assert.equal(state.targets[0].boss, true, 'o chefe aparece antes dos inimigos comuns');
  assert.equal(state.enemySpawnQueue[0].boss, undefined);
  assert.equal(state.enemySpawnQueue[0].remaining, ENEMIES_PER_WAVE);

  const queuedGame = newGame();
  queuedGame.state.stats.wave = 10;
  queuedGame.state.waveHp = waveHpFor(10);
  spawnWave(queuedGame.state);
  assert.equal(queuedGame.state.enemySpawnQueue[1].boss, true, 'chefe vem antes dos comuns da onda nova');
  assert.equal(queuedGame.state.enemySpawnQueue[2].boss, undefined);

  // deixa a onda inteira nascer (1 chefe + 15 comuns)
  run(game, ENEMY_SPAWN_INTERVAL_SECONDS * (ENEMIES_PER_WAVE + 2));
  const boss = state.targets.find(enemy => enemy.boss);
  assert.ok(boss, 'o chefe deveria ter nascido');
  assert.equal(boss.maxHp, bossHpFor(10));
  assert.equal(boss.r, ENEMY.radius * BOSS.radiusScale);
  assert.ok(boss.omega < ENEMY.baseOmega, 'o chefe gira mais devagar');
  assert.equal(state.targets.filter(enemy => enemy.boss).length, 1, 'só um chefe por onda');
});

test('chefe tem armadura, ocupa 10 espaços e paga ouro fixo', () => {
  const game = newGame();
  const { state } = game;
  state.stats.wave = 10;
  state.waveHp = waveHpFor(10);
  state.enemySpawnQueue = [];
  state.targets = [];
  spawnWave(state);
  run(game, ENEMY_SPAWN_INTERVAL_SECONDS * (ENEMIES_PER_WAVE + 2));

  const boss = state.targets.find(enemy => enemy.boss);
  assert.ok(boss, 'o chefe deveria ter nascido');
  assert.equal(liveSlotsOf(boss), BOSS.liveTargetsSlots);
  // 15 comuns (1 espaço cada) + 1 chefe (10 espaços)
  assert.equal(liveSlotsUsed(state.targets), ENEMIES_PER_WAVE + BOSS.liveTargetsSlots);
  assert.equal(state.stats.aliveTargets, ENEMIES_PER_WAVE + BOSS.liveTargetsSlots);

  assert.equal(boss.armor, BOSS.armor);
  const hpBeforeArmorTest = boss.hp;
  damageTarget(state, boss, 100, null);
  assert.equal(hpBeforeArmorTest - boss.hp, 75, 'cinco pontos de armadura reduzem o dano em 25%');

  equipFree(state, 'mineracao');
  const gold = state.stats.gold;
  const others = state.targets.length - 1;
  damageTarget(state, boss, boss.hp * 2, null);
  assert.equal(state.targets.some(enemy => enemy.boss), false);
  assert.equal(liveSlotsUsed(state.targets), others);
  assert.equal(state.stats.aliveTargets, others);
  assert.equal(state.stats.gold, gold + BOSS.goldReward, 'a Mineração não altera o ouro do chefe');
});

test('chefe vivo conta no limite de alvos vivos (e pode encerrar a partida)', () => {
  const { state } = newGame();
  // 31 alvos comuns (31 espaços) + 1 chefe (10) = 41 > MAX_LIVE_TARGETS
  state.targets = Array.from({ length: 31 }, (_, i) => ({ id: i, boss: false, r: ENEMY.radius, hp: 1, maxHp: 1 }));
  assert.equal(liveSlotsUsed(state.targets), 31);
  state.targets.push({ id: 99, boss: true, r: ENEMY.radius * BOSS.radiusScale, hp: 1, maxHp: 1 });
  assert.equal(liveSlotsUsed(state.targets), 41);
  assert.ok(liveSlotsUsed(state.targets) > MAX_LIVE_TARGETS);
});

test('cada alvo morto pede o som de morte (a simulação só enfileira)', () => {
  const game = newGame();
  const { state } = game;
  run(game, 2);
  const alvo = state.targets[0];
  assert.ok(alvo, 'deveria haver um alvo vivo');
  assert.deepEqual(state.sounds, [], 'a fila começa vazia');
  damageTarget(state, alvo, alvo.hp + 1, null);
  assert.deepEqual(state.sounds, ['morteAlvo'], 'a morte pede o som uma vez');

  // a fila só cresce: quem toca é o laço principal (js/audio.js), não a simulação
  const outro = state.targets[0];
  if (outro) damageTarget(state, outro, outro.hp + 1, null);
  assert.equal(state.sounds.filter(id => id === 'morteAlvo').length, outro ? 2 : 1);
});

test('dano total por arma continua acumulado após trocar a arma e reinicia com a partida', () => {
  const game = newGame();
  const { state } = game;
  const arrow = state.weapons.find(weapon => weapon.id === 'flecha');
  const enemy = state.targets[0];
  enemy.hp = enemy.maxHp = 1000;
  damageTarget(state, enemy, 37, arrow);

  assert.equal(state.weaponDamageTotals.flecha, 37);
  assignWeaponToSlot(state, state.weaponSlots[0], arrow);
  assert.equal(rerollWeaponSlot(state, 0), true);
  assert.equal(state.weaponDamageTotals.flecha, 37);

  game.reset();
  assert.equal(game.state.weaponDamageTotals.flecha, 0);
});

test('disparos de armas ativas enfileiram o efeito sonoro correspondente', () => {
  const { state } = newGame();
  equipFree(state, 'flecha');
  const weapon = state.weapons.find(item => item.id === 'flecha');

  fireWeapon(state, weapon, state.targets[0]);

  assert.deepEqual(state.sounds, ['weapon:flecha']);
});

test('novo jogo começa com a fila de sons vazia', () => {
  const game = newGame();
  run(game, 2);
  game.state.sounds.push('morteAlvo');
  game.reset();
  assert.deepEqual(game.state.sounds, []);
});

test('trocas de arma: 3 por partida, sem custo e sem repetir a arma substituída', () => {
  const game = newGame();
  const { state } = game;
  assert.equal(state.weaponRerolls, WEAPON_REROLLS, 'a partida começa com as trocas cheias');

  // equipa uma arma qualquer no primeiro espaço
  const weapon = state.weapons[0];
  assignWeaponToSlot(state, state.weaponSlots[0], weapon);
  const gold = state.stats.gold;

  // troca: gasta uma troca, não gasta ouro, e o espaço continua com uma arma ligada
  assert.equal(rerollWeaponSlot(state, 0), true);
  assert.equal(state.weaponRerolls, WEAPON_REROLLS - 1);
  assert.equal(state.stats.gold, gold, 'trocar não custa dinheiro');
  assert.ok(state.weaponSlots[0].weapon, 'o espaço não pode ficar vazio');
  assert.equal(state.weaponSlots[0].weapon.on, true);
  assert.notEqual(state.weaponSlots[0].weapon, weapon, 'a arma que está saindo não entra no sorteio');
  assert.equal(weapon.on, false, 'a arma substituída volta para a pool após a troca');
  assert.equal(state.weapons.filter(w => w.on).length, 1, 'só uma arma equipada');

  // a arma que saiu volta ao sorteio, no nível 0
  const voltou = state.weapons.filter(w => !w.on).map(w => w.id);
  assert.ok(voltou.length >= 1);

  // deixa apenas uma substituta disponível: a arma atual continua fora da pool durante o sorteio
  state.weaponSlots[0].weapon.slotLevel = 5;
  state.weaponSlots[0].level = 5;
  const antes = state.weaponSlots[0].weapon;
  const substituta = state.weapons.find(w => w !== antes);
  state.weapons.forEach(w => { w.on = true; });
  substituta.on = false;
  assert.equal(rerollWeaponSlot(state, 0), true);
  assert.equal(state.weaponSlots[0].weapon, substituta, 'a substituta disponível é sorteada');
  assert.equal(antes.on, false, 'a arma substituída retorna à pool depois');
  assert.equal(state.weaponSlots[0].level, 0, 'a arma que volta recomeça no nível 0');
  assert.equal(state.weaponRerolls, WEAPON_REROLLS - 2);
});

test('troca sem substituta disponível não altera o espaço nem gasta uma tentativa', () => {
  const { state } = newGame();
  const weapon = state.weapons[0];
  assignWeaponToSlot(state, state.weaponSlots[0], weapon);
  state.weapons.forEach(item => { item.on = true; });
  const rerollsBefore = state.weaponRerolls;

  assert.equal(rerollWeaponSlot(state, 0), false);
  assert.equal(state.weaponSlots[0].weapon, weapon);
  assert.equal(weapon.on, true);
  assert.equal(state.weaponRerolls, rerollsBefore);
});

test('trocas acabam e nada acontece sem arma no espaço', () => {
  const game = newGame();
  const { state } = game;
  assert.equal(rerollWeaponSlot(state, 0), false, 'espaço vazio não troca');
  assert.equal(state.weaponRerolls, WEAPON_REROLLS, 'tentativa inválida não gasta troca');

  assignWeaponToSlot(state, state.weaponSlots[0], state.weapons[0]);
  while (state.weaponRerolls > 0) assert.equal(rerollWeaponSlot(state, 0), true);
  assert.equal(state.weaponRerolls, 0);
  const antes = state.weaponSlots[0].weapon.id;
  assert.equal(rerollWeaponSlot(state, 0), false, 'sem trocas, não roda de novo');
  assert.equal(state.weaponSlots[0].weapon.id, antes, 'a arma fica onde está');

  // novo jogo devolve as trocas
  game.reset();
  assert.equal(game.state.weaponRerolls, WEAPON_REROLLS);
  assert.ok(game.state.weaponSlots.every(slot => slot.weapon === null), 'os espaços voltam vazios');
});

test('os alvos orbitam dentro da arena (não encostam na borda)', () => {
  const game = newGame();
  run(game, ENEMY_SPAWN_INTERVAL_SECONDS * 4);
  const { width, height, tower, targets } = game.state;
  assert.ok(targets.length > 0);
  for (const enemy of targets) {
    assert.ok(enemy.x - enemy.r >= 0 && enemy.x + enemy.r <= width, `alvo fora na horizontal: ${enemy.x}`);
    assert.ok(enemy.y - enemy.r >= 0 && enemy.y + enemy.r <= height, `alvo fora na vertical: ${enemy.y}`);
  }
  // a órbita tem folga para o corpo do chefe, que é bem maior
  const folga = Math.min(width, height) / 2 - ENEMY.orbitRadius;
  assert.ok(folga > ENEMY.radius * BOSS.radiusScale, 'o chefe não pode sair da arena');
  assert.equal(tower.x, width / 2);
});



test('Sonic Wave no nível máximo: vai até o fim do alcance e volta batendo de novo', () => {
  const game = newGame();
  const { state } = game;
  run(game, 2);
  equipFree(state, 'onda');
  const onda = state.weapons.find(item => item.id === 'onda');
  // sobe a arma até o nível máximo (com dinheiro sobrando)
  addGold(state);
  const index = state.weaponSlots.findIndex(slot => slot.weapon === onda);
  for (let i = 0; i < WEAPON_SLOT_UPGRADE_MAX_LEVEL; i++) upgradeWeaponSlot(state, index);
  assert.equal(onda.slotLevel, WEAPON_SLOT_UPGRADE_MAX_LEVEL);

  const alvo = state.targets[0];
  alvo.hp = 1e6;
  state.shots.length = 0;
  fireWeapon(state, onda, alvo);
  const shot = state.shots.find(item => item.type === 'onda');
  assert.ok(shot, 'a onda foi criada');
  assert.equal(shot.returns, true, 'no nível máximo ela volta');
  assert.equal(shot.phase, 'out');

  // vai até o fim do alcance e vira para a volta, em vez de sumir
  for (let i = 0; i < 400 && shot.phase === 'out'; i++) updateShots(state, 1 / 60);
  assert.equal(shot.phase, 'back', 'chegou ao fim e voltou');
  assert.ok(!shot.dead, 'não sumiu no fim do alcance');

  // a volta causa dano: zera os acertos e conta o dano do retorno
  shot.returnHitIds.length = 0;
  const hpAntes = alvo.hp;
  for (let i = 0; i < 400 && !shot.dead; i++) updateShots(state, 1 / 60);
  assert.ok(shot.returnHitIds.includes(alvo.id), 'a volta acertou o alvo de novo');
  assert.ok(alvo.hp < hpAntes, 'a volta causou dano');
  assert.ok(shot.dead, 'depois de voltar, a onda some');
});

test('Sonic Wave abaixo do nível máximo não volta', () => {
  const game = newGame();
  const { state } = game;
  run(game, 2);
  equipFree(state, 'onda');
  const onda = state.weapons.find(item => item.id === 'onda');
  state.shots.length = 0;
  fireWeapon(state, onda, state.targets[0]);
  const shot = state.shots.find(item => item.type === 'onda');
  assert.equal(shot.returns, false);
  for (let i = 0; i < 400 && !shot.dead; i++) updateShots(state, 1 / 60);
  assert.ok(shot.dead, 'some no fim do alcance');
});

test('Tesla: o primeiro salto sai da ponta do para-raios, no topo da torre', () => {
  const game = newGame();
  const { state } = game;
  run(game, 2);
  equipFree(state, 'tesla');
  const tesla = state.weapons.find(item => item.id === 'tesla');
  tesla.slotLevel = WEAPON_SLOT_UPGRADE_MAX_LEVEL - 1;
  const alvo = state.targets[0];
  state.shots.length = 0;
  fireWeapon(state, tesla, alvo);
  const choque = state.shots.find(shot => shot.type === 'tesla');
  assert.ok(choque, 'o choque foi criado');
  assert.equal(choque.segments[0].fromX, state.tower.x);
  assert.equal(choque.segments[0].fromY, state.tower.y - TESLA_ROD_HEIGHT,
    'sai de cima, na altura do mastro');
  assert.ok(choque.segments[0].fromY < state.tower.y, 'a ponta fica acima do centro da torre');
  assert.equal(state.shots.some(shot => shot.type === 'teslaDelay'), false,
    'a habilidade de raio extra é exclusiva do nível 8');
});

test('Tesla nível 8: repete o dano após meio segundo em todos os alvos sobreviventes', () => {
  const game = newGame();
  const { state } = game;
  run(game, ENEMY_SPAWN_INTERVAL_SECONDS * 2);
  equipFree(state, 'tesla');
  const tesla = state.weapons.find(item => item.id === 'tesla');
  tesla.slotLevel = WEAPON_SLOT_UPGRADE_MAX_LEVEL;
  const targets = [...state.targets];
  assert.ok(targets.length > 1, 'precisa de múltiplos alvos para testar a cadeia');
  targets.forEach((enemy, index) => {
    enemy.hp = enemy.maxHp = 1e6;
    enemy.armor = index === 0 ? BOSS.armor : 0;
  });
  state.shots = [];
  const before = new Map(targets.map(enemy => [enemy.id, enemy.hp]));

  const simulationStep = 1 / 60;
  fireWeapon(state, tesla, targets[0], simulationStep);
  const primaryDamage = new Map(targets.map(enemy => [enemy.id, before.get(enemy.id) - enemy.hp]));
  const delayed = state.shots.find(shot => shot.type === 'teslaDelay');
  assert.ok(delayed, 'o raio extra deve ser agendado');
  assert.equal(delayed.hits.length, targets.length, 'a cadeia principal atinge todos no nível 8');

  updateShots(state, simulationStep);
  updateShots(state, TESLA_REPEAT_DELAY_SECONDS - 0.01);
  targets.forEach(enemy => assert.equal(
    before.get(enemy.id) - enemy.hp,
    primaryDamage.get(enemy.id),
    'não deve haver dano extra antes do atraso'
  ));

  updateShots(state, 0.02);
  targets.forEach(enemy => {
    const extraDamage = primaryDamage.get(enemy.id);
    assert.equal(
      before.get(enemy.id) - primaryDamage.get(enemy.id) - enemy.hp,
      Math.round(extraDamage * TESLA_REPEAT_DAMAGE_MULTIPLIER),
      'o raio extra causa 1,5x o dano efetivamente recebido pelo primeiro tiro'
    );
  });
  assert.ok(state.shots.some(shot => shot.type === 'tesla' && shot.segments.length === targets.length),
    'o raio extra também cria o efeito visual da cadeia');
});

test('Fire Ball: a explosão atinge e queima os vizinhos, não o alvo principal', () => {
  const game = newGame();
  const { state } = game;
  run(game, 2);
  const weapon = state.weapons.find(item => item.id === 'raio');
  equipFree(state, 'raio');
  const [alvo, vizinho, longe] = state.targets;
  assert.ok(alvo && vizinho, 'precisa de dois alvos');
  // coloca o vizinho colado e o terceiro longe
  vizinho.x = alvo.x + 10; vizinho.y = alvo.y;
  longe.x = alvo.x + FIREBALL.splashRadius + longe.r + 50; longe.y = alvo.y;

  const hpAlvo = alvo.hp, hpVizinho = vizinho.hp, hpLonge = longe.hp;
  const atingidos = applyFireBall(state, alvo, 100, weapon);
  assert.equal(atingidos, 1, 'só o vizinho de perto leva a explosão');
  assert.equal(vizinho.hp, hpVizinho - 50, 'o vizinho leva 50% do dano do tiro');
  assert.equal(longe.hp, hpLonge, 'quem está longe não é atingido');
  assert.equal(alvo.hp, hpAlvo, 'o alvo principal não leva a explosão (ele levou o tiro)');
  assert.equal(vizinho.burnTimeRemaining, FIREBALL.burnSeconds, 'o vizinho atingido também pega fogo');
  assert.equal(vizinho.burnPerSecond, fireBurnDamage(weapon, 100));
  assert.equal(longe.burnTimeRemaining, 0, 'quem está longe não pega fogo');
  assert.ok(state.shots.some(shot => shot.type === 'explosao'), 'o anel da explosão é criado');

  const hpAntesDoFogo = vizinho.hp;
  processFireBurn(state, FIREBALL.burnTickSeconds);
  assert.equal(
    hpAntesDoFogo - vizinho.hp,
    Math.round(vizinho.burnPerSecond * FIREBALL.burnTickSeconds),
    'o dano periódico também é aplicado ao vizinho'
  );
});

test('Fire Ball: marca o alvo e queima por segundo, sem acumular', () => {
  const game = newGame();
  const { state } = game;
  run(game, 2);
  const weapon = state.weapons.find(item => item.id === 'raio');
  equipFree(state, 'raio');
  const alvo = state.targets[0];
  alvo.hp = 1e6; alvo.maxHp = 1e6;

  applyFireBall(state, alvo, 100, weapon);
  assert.equal(alvo.burnTimeRemaining, FIREBALL.burnSeconds);
  assert.equal(alvo.burnPerSecond, fireBurnDamage(weapon, 100));
  assert.equal(fireBurnDamage(weapon, 100), 100 * FIREBALL.burnPercent, 'nível 0 usa o bônus base');

  // meio segundo depois: um pulso de fogo
  const antes = alvo.hp;
  processFireBurn(state, FIREBALL.burnTickSeconds);
  const danoPulso = antes - alvo.hp;
  assert.equal(danoPulso, Math.round(alvo.burnPerSecond * FIREBALL.burnTickSeconds));

  // aplicar de novo NÃO acumula: só renova o tempo
  const porSegundo = alvo.burnPerSecond;
  applyFireBall(state, alvo, 100, weapon);
  assert.equal(alvo.burnPerSecond, porSegundo, 'o fogo não soma com o anterior');
  assert.equal(alvo.burnTimeRemaining, FIREBALL.burnSeconds, 'aplicar de novo reseta o tempo');

  // o fogo acaba e o alvo deixa de queimar
  processFireBurn(state, FIREBALL.burnSeconds + 0.1);
  assert.equal(alvo.burnTimeRemaining, 0);
  assert.equal(alvo.burnPerSecond, 0);
  const hpFinal = alvo.hp;
  processFireBurn(state, 1);
  assert.equal(alvo.hp, hpFinal, 'sem marca não há mais dano de fogo');
});

test('Fire Ball: nível de melhoria aumenta o fogo por segundo', () => {
  const game = newGame();
  const weapon = game.state.weapons.find(item => item.id === 'raio');
  equipFree(game.state, 'raio');
  const nivel0 = fireBurnDamage(weapon, 100);
  weapon.slotLevel = 8;
  const nivel8 = fireBurnDamage(weapon, 100);
  assert.ok(nivel8 > nivel0, 'melhorias aumentam o fogo');
  assert.equal(nivel8, 100 * (FIREBALL.burnPercent + 8 * FIREBALL.burnPercentPerLevel));
});

test('vencer a onda (limpar antes do tempo) paga 200 de ouro', () => {
  const game = newGame();
  const { state } = game;
  const gold = state.stats.gold;
  const wave = state.stats.wave;
  advanceWave(state, WAVE_END.CLEARED);
  assert.equal(state.stats.gold, gold + WAVE_CLEAR_REWARD, 'a onda vencida paga o prêmio');
  assert.equal(state.stats.wavesCleared, 1);
  assert.equal(state.stats.wave, wave + 1, 'e já começa a próxima');
});

test('onda que acaba por tempo esgotado NÃO paga o prêmio', () => {
  const game = newGame();
  const { state } = game;
  const gold = state.stats.gold;
  advanceWave(state, WAVE_END.TIMEOUT);
  assert.equal(state.stats.gold, gold, 'tempo esgotado não paga');
  assert.equal(state.stats.wavesCleared, 0);
});

test('finalizar os 15 alvos da onda dentro do tempo paga o prêmio (limite de abates)', () => {
  const game = newGame();
  const { state } = game;
  const gold = state.stats.gold;
  const wave = state.stats.wave;
  advanceWave(state, WAVE_END.KILL_LIMIT);
  assert.equal(state.stats.gold, gold + WAVE_CLEAR_REWARD, 'os 15 alvos foram finalizados no tempo');
  assert.equal(state.stats.wavesCleared, 1);
  assert.equal(state.stats.wave, wave + 1);
});

test('a onda 100 encerra em vitória somente quando todos os inimigos morrerem', () => {
  const { state } = newGame();
  state.stats.wave = MAX_WAVES;
  const enemies = [
    { id: 1001, x: 0, y: 0, r: 20, hp: 1 },
    { id: 1002, x: 0, y: 0, r: 20, hp: 1 }
  ];
  state.targets = enemies;
  state.enemySpawnQueue = [{ remaining: 1, hp: 1, cooldown: 1 }];
  state.stats.aliveTargets = enemies.length;
  const gold = state.stats.gold;
  // O array do teste é o mesmo que o jogo usa: matar o primeiro alvo o remove daqui.
  const [first, second] = enemies;

  damageTarget(state, first, 1, null);
  assert.equal(state.gameOver, false, 'a fila ainda contém inimigos que vão surgir');

  state.enemySpawnQueue = [];
  damageTarget(state, second, 1, null);
  assert.equal(state.gameOver, true);
  assert.equal(state.gameWon, true);
  assert.equal(state.stats.wave, MAX_WAVES, 'a partida não avança para a onda 101');
  assert.equal(state.stats.gold, gold + 2 * MONEY_PER_KILL + WAVE_CLEAR_REWARD);
  advanceWave(state, WAVE_END.CLEARED);
  assert.equal(state.stats.gold, gold + 2 * MONEY_PER_KILL + WAVE_CLEAR_REWARD, 'a vitória só paga uma vez');
});

test('a onda 100 não avança por tempo ou limite de abates', () => {
  const game = newGame();
  const { state } = game;
  state.stats.wave = MAX_WAVES;
  state.stats.waveTimeRemaining = 0;
  const queue = state.enemySpawnQueue;

  advanceWave(state, WAVE_END.TIMEOUT);
  advanceWave(state, WAVE_END.KILL_LIMIT);
  game.update(0.1);

  assert.equal(state.stats.wave, MAX_WAVES);
  assert.equal(state.enemySpawnQueue, queue);
  assert.equal(state.gameOver, false);
});

test('matar o último alvo da onda paga o prêmio de verdade', () => {
  const game = newGame();
  const { state } = game;
  // deixa a onda 1 nascer inteira e mata tudo antes do tempo
  run(game, ENEMY_SPAWN_INTERVAL_SECONDS * (ENEMIES_PER_WAVE + 1));
  state.enemySpawnQueue = [];
  const goldBefore = state.stats.gold;
  const kills = state.stats.kills;
  while (state.targets.length) {
    const alvo = state.targets[0];
    damageTarget(state, alvo, alvo.hp + 1, null);
  }
  // ouro = prêmio por abate de cada alvo + 200 da onda vencida
  const abatidos = state.stats.kills - kills;
  assert.ok(abatidos > 0);
  assert.ok(state.stats.gold >= goldBefore + abatidos * MONEY_PER_KILL + WAVE_CLEAR_REWARD,
    `esperava pelo menos ${goldBefore + abatidos * MONEY_PER_KILL + WAVE_CLEAR_REWARD}, veio ${state.stats.gold}`);
  assert.equal(state.stats.wave, 2, 'a próxima onda começou');
});

test('a cada 15 abates começa outra onda mesmo com inimigos vivos', () => {
  const game = newGame();
  const { state } = game;
  run(game, ENEMIES_PER_WAVE);
  const extraTargets = state.targets.slice(0, 5).map((enemy, index) => ({
    ...enemy,
    id: state.nextEnemyId + index
  }));
  state.nextEnemyId += extraTargets.length;
  state.targets.push(...extraTargets);
  state.stats.aliveTargets = state.targets.length;

  for (const enemy of state.targets.slice(0, ENEMIES_PER_WAVE)) {
    damageTarget(state, enemy, enemy.hp + 1, null);
  }

  assert.equal(state.stats.wave, 2);
  assert.equal(state.stats.killsTowardNextWave, 0);
  assert.equal(state.targets.length, 6);
});

test('limpar a onda inicia outra e descarta tiros de raio', () => {
  const game = newGame();
  const { state } = game;
  equipFree(state, 'raio');
  state.stats.level = 50000; // dano enorme: cada tiro mata um alvo
  run(game, 40);              // 15 abates com a cadência da Fire Ball levam ~21 s
  assert.ok(state.stats.wave > 1);
  assertSane(state);
});

test('onda limpa preserva bumerangues carregados e descarta os demais projéteis', () => {
  const { state } = newGame();
  const charged = { type: 'bume', hitsRemaining: 2 };
  state.shots = [
    charged,
    { type: 'bume', hitsRemaining: 0 },
    { type: 'bume', hitsRemaining: 1, dead: true },
    { type: 'flecha' }
  ];

  advanceWave(state, WAVE_END.CLEARED);

  assert.deepEqual(state.shots, [charged]);
});

test('passar o tempo da onda cria mais inimigos; excesso encerra a partida', () => {
  const game = newGame();
  run(game, 61);
  assert.equal(game.state.stats.wave, 2);
  assert.ok(game.state.targets.length > ENEMIES_PER_WAVE);
  run(game, 60 * 8);
  assert.ok(game.state.gameOver);
});

test('compra e melhoria respeitam o dinheiro', () => {
  const game = newGame();
  const { state } = game;
  state.stats.gold = WEAPON_SLOT_PRICE - 1;
  buyWeaponSlot(state, 0);
  assert.equal(state.weaponSlots[0].weapon, null);
  state.stats.gold = WEAPON_SLOT_PRICE * 2;
  buyWeaponSlot(state, 0);
  assert.ok(state.weaponSlots[0].weapon);
  assert.equal(state.stats.gold, WEAPON_SLOT_PRICE);
});

test('reset cria um estado novo e a UI é avisada', () => {
  const game = newGame();
  equipFree(game.state, 'flecha'); run(game, 10);
  game.reset();
  assert.equal(game.state.stats.kills, 0);
  assert.ok(game.state.weapons.every(w => !w.on));
  assert.equal(game.state.dirty, true);
});

test('dev: vida extra nos alvos', () => {
  const { state } = newGame();
  assert.equal(addTargetHealth(state), true);
  assert.ok(state.targets.every(e => e.maxHp === ENEMY.baseHp + 100 && e.hp === ENEMY.baseHp + 100));
});

// ---------- Torre: nível, experiência e dano em porcentagem ----------
test('dano base da torre aumenta com incrementos crescentes de 2', () => {
  assert.equal(towerDamage(1), 50);
  assert.equal(towerDamage(2), 52);
  assert.equal(towerDamage(3), 56);
  assert.equal(towerDamage(4), 62);
  assert.equal(towerDamage(6), 80);
  assert.equal(towerDamage(11), 160);
  assert.equal(TOWER.damageIncrement, 2);
});

test('XP necessário segue a curva do config', () => {
  assert.equal(xpToNextLevel(1), TOWER_XP.firstLevel);
  assert.equal(xpToNextLevel(3), Math.round(TOWER_XP.firstLevel * TOWER_XP.growth ** 2));
});

test('XP por abate cresce com as ondas e a torre para no nível máximo', () => {
  assert.equal(TOWER.maxLevel, 200);
  assert.equal(towerDamage(250), towerDamage(TOWER.maxLevel));
  assert.equal(xpPerKillAtWave(1), TOWER_XP.perKill);
  assert.ok(xpPerKillAtWave(100) > xpPerKillAtWave(50));

  let totalXp = 0;
  for (let wave = 1; wave <= MAX_WAVES; wave++) {
    const xpPerKill = xpPerKillAtWave(wave);
    totalXp += ENEMIES_PER_WAVE * xpPerKill;
    if (wave % BOSS.everyWaves === 0) totalXp += xpPerKill * BOSS.xpScale;
  }
  let level = 1;
  while (level < TOWER.maxLevel && totalXp >= xpToNextLevel(level)) {
    totalXp -= xpToNextLevel(level++);
  }
  assert.equal(level, TOWER.maxLevel, 'XP dos inimigos das 100 ondas alcança o nível máximo');

  const { state } = newGame();
  state.stats.level = TOWER.maxLevel - 1;
  gainXp(state, xpToNextLevel(state.stats.level) * 2);
  assert.equal(state.stats.level, TOWER.maxLevel);
  assert.equal(state.stats.xp, 0, 'XP excedente é descartado no nível máximo');
  gainXp(state, 100000);
  assert.equal(state.stats.level, TOWER.maxLevel);
  assert.equal(state.stats.xp, 0);
});

test('dano da arma = dano da torre × porcentagem × melhorias', () => {
  const { state } = newGame();
  for (const weapon of state.weapons) {
    const expected = (level, slotLevel) => Math.max(1, Math.round(
      towerDamage(level) * weapon.damagePercent / 100 * (1 + slotLevel * weapon.damagePerLevel)));
    state.stats.level = 1; weapon.slotLevel = 0;
    assert.equal(weaponDamage(state, weapon), expected(1, 0), `${weapon.id} nível 1`);
    state.stats.level = 20; weapon.slotLevel = 5;
    assert.equal(weaponDamage(state, weapon), expected(20, 5), `${weapon.id} nível 20`);
  }
});

test('dobrar a porcentagem da arma dobra o dano (balanceamento por um número só)', () => {
  const { state } = newGame();
  const weapon = { ...state.weapons[0], slotLevel: 0 };
  const base = weaponDamage(state, weapon);
  assert.equal(weaponDamage(state, { ...weapon, damagePercent: weapon.damagePercent * 2 }), base * 2);
});

test('subir de nível aumenta o dano de todas as armas', () => {
  const { state } = newGame();
  const attackers = state.weapons.filter(w => !w.passive); // passivas não causam dano
  const before = attackers.map(w => weaponDamage(state, w));
  levelUpTower(state);
  assert.equal(state.stats.level, 2);
  attackers.forEach((w, i) => assert.ok(weaponDamage(state, w) > before[i], w.id));
});

test('bumerangue orbita a torre, atinge qualquer alvo e usa melhorias como colisões extras', () => {
  const { state } = newGame();
  equipFree(state, 'bume');
  const weapon = state.weapons.find(item => item.id === 'bume');
  state.stats.range = 1000;
  state.targets = [state.targets[0]];
  state.stats.aliveTargets = 1;
  const target = state.targets[0];
  weapon.angle = aimAngle(state, weapon, target);
  updateWeapons(state, 1 / 60);
  assert.equal(state.shots[0].hitsRemaining, 1);

  state.shots = [];
  weapon.slotLevel = 1;
  weapon.cool = 0;
  weapon.angle = aimAngle(state, weapon, target);
  updateWeapons(state, 1 / 60);
  const shot = state.shots[0];
  assert.equal(shot.hitsRemaining, 2);
  assert.ok(shot.orbitRadius > 0);

  const radius = 100;
  shot.x = state.tower.x + radius;
  shot.y = state.tower.y;
  shot.orbitRadius = radius;
  shot.orbitAngle = 0;
  shot.vx = 0;
  shot.vy = 100;
  target.x = state.tower.x + radius * Math.cos(0.1);
  target.y = state.tower.y + radius * Math.sin(0.1);
  target.hp = target.maxHp = 1000;

  const boomerangDamage = weaponDamage(state, weapon); // nível de melhoria 1
  updateShots(state, 0.1);
  assert.equal(target.hp, 1000 - boomerangDamage);
  assert.equal(shot.hitsRemaining, 1);
  assert.ok(state.shots.includes(shot));
  assert.ok(Math.abs(Math.hypot(shot.x - state.tower.x, shot.y - state.tower.y) - radius) < 1e-9);

  target.x = state.tower.x + radius * Math.cos(2);
  target.y = state.tower.y + radius * Math.sin(2);
  state.targets.push({ ...target, id: target.id + 100, hp: 1000, maxHp: 1000 });
  const nextTarget = state.targets[1];
  nextTarget.x = state.tower.x + radius * Math.cos(0.28);
  nextTarget.y = state.tower.y + radius * Math.sin(0.28);
  updateShots(state, 0.18);
  assert.equal(nextTarget.hp, 1000 - boomerangDamage);
  assert.equal(shot.hitsRemaining, 0);
  // Sem acertos restantes o bumerangue não some na hora: volta para a saída ao sul e some lá.
  assert.ok(state.shots.includes(shot), 'ainda está voando de volta');
  for (let i = 0; i < 50 && state.shots.includes(shot); i++) updateShots(state, 0.1);
  assert.ok(!state.shots.includes(shot), 'deveria chegar à saída e desaparecer');
});

test('onda acerta alvos no arco e cobre o círculo no nível máximo', () => {
  const { state } = newGame();
  equipFree(state, 'onda');
  const weapon = state.weapons.find(item => item.id === 'onda');
  state.stats.range = 200;
  const template = state.targets[0];
  const setTargets = angles => {
    state.targets = angles.map((theta, index) => ({
      ...template,
      id: index + 100,
      theta,
      omega: 0,
      movementOmega: 0,
      R: 100,
      x: state.tower.x + Math.cos(theta) * 100,
      y: state.tower.y + Math.sin(theta) * 100,
      r: 10,
      hp: 1000,
      maxHp: 1000
    }));
    state.stats.aliveTargets = state.targets.length;
  };
  const aimAtFirstTarget = () => {
    weapon.lockedTarget = state.targets[0];
    weapon.angle = aimAngle(state, weapon, state.targets[0]);
  };

  setTargets([0, Math.PI]);
  aimAtFirstTarget();
  updateWeapons(state, 1 / 60);
  const narrowWave = state.shots[0];
  assert.ok(narrowWave.arcWidth < Math.PI);
  updateShots(state, 0.5);
  assert.ok(state.targets[0].hp < 1000);
  assert.equal(state.targets[1].hp, 1000);

  state.shots = [];
  weapon.slotLevel = WEAPON_SLOT_UPGRADE_MAX_LEVEL;
  weapon.cool = 0;
  setTargets([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
  aimAtFirstTarget();
  updateWeapons(state, 1 / 60);
  const fullWave = state.shots[0];
  assert.ok(Math.abs(fullWave.arcWidth - Math.PI * 2) < 1e-10);

  updateShots(state, 0.5);
  assert.ok(state.targets.every(enemy => enemy.hp < 1000));
  const lateTarget = {
    ...state.targets[0],
    id: 9999,
    x: state.tower.x - 150,
    y: state.tower.y,
    theta: Math.PI,
    hp: 1000,
    maxHp: 1000
  };
  state.targets.push(lateTarget);
  state.stats.aliveTargets = state.targets.length;
  updateShots(state, 0.01);
  assert.ok(lateTarget.hp < 1000);
  // No nível máximo a onda não some no fim do alcance: ela volta encolhendo e só depois desaparece.
  for (let i = 0; i < 20 && state.shots.length > 0; i++) updateShots(state, 0.25);
  assert.equal(state.shots.length, 0, 'a onda deveria ir, voltar e desaparecer');
});

test('gainXp sobe vários níveis de uma vez e guarda o excedente', () => {
  const { state } = newGame();
  const total = xpToNextLevel(1) + xpToNextLevel(2) + 7;
  gainXp(state, total);
  assert.equal(state.stats.level, 3);
  assert.equal(state.stats.xp, 7);
  assert.ok(state.floats.some(f => /nível 3/.test(f.txt)));
});

test('cada alvo destruído dá XP e dinheiro; o XP só vem de mortes', () => {
  const game = newGame();
  const { state } = game;
  const firstWaveEnemy = state.targets[0];
  run(game, 0.01);
  assert.equal(state.stats.kills === 0 ? state.stats.xp : -1, 0, 'sem mortes, sem XP');
  state.stats.wave = 50;
  damageTarget(state, firstWaveEnemy, firstWaveEnemy.hp + 1, null);
  assert.equal(state.stats.kills, 1);
  assert.equal(state.stats.xp, xpPerKillAtWave(firstWaveEnemy.wave), 'usa a onda em que o inimigo nasceu');
});

test('nova partida recomeça no nível 1 sem XP', () => {
  const game = newGame();
  levelUpTower(game.state);
  game.reset();
  assert.equal(game.state.stats.level, 1);
  assert.equal(game.state.stats.xp, 0);
});

test('o prêmio da onda só sai quando a onda é de fato limpa', () => {
  const game = newGame();
  const { state } = game;
  const gold = state.stats.gold;

  // onda terminando por tempo: não paga
  advanceWave(state, WAVE_END.TIMEOUT);
  assert.equal(state.stats.gold, gold, 'tempo esgotado não paga');

  // e o contador de abates que abre a próxima onda não pode ter vindo de graça
  assert.equal(state.stats.killsTowardNextWave, 0, 'troca de onda não mexe no contador de abates');
});

test('o prêmio de 200 não é multiplicado pela Mineração', () => {
  const game = newGame();
  const { state } = game;
  equipFree(state, 'mineracao');
  state.weapons.find(weapon => weapon.id === 'mineracao').slotLevel = 8;
  const gold = state.stats.gold;
  advanceWave(state, WAVE_END.CLEARED);
  // o prêmio é fixo: a Mineração só mexe no ouro por abate (moneyPerKill), não no prêmio da onda
  assert.equal(state.stats.gold, gold + WAVE_CLEAR_REWARD);
});

test('o prêmio da onda conta uma vez por onda, não por alvo', () => {
  const game = newGame();
  const { state } = game;
  state.enemySpawnQueue = [];
  state.targets = [];
  state.stats.killsTowardNextWave = 0;
  const gold = state.stats.gold;
  advanceWave(state, WAVE_END.CLEARED);
  assert.equal(state.stats.gold, gold + WAVE_CLEAR_REWARD);
  assert.equal(state.stats.wavesCleared, 1);
});

// ---------- Correções da revisão 3 ----------
test('Fire Ball: vários vizinhos atingidos geram um único anel de explosão', () => {
  const game = newGame();
  const { state } = game;
  equipFree(state, 'raio');
  const weapon = state.weapons.find(w => w.id === 'raio');
  run(game, ENEMY_SPAWN_INTERVAL_SECONDS * 4); // 5 alvos no campo
  const [alvo, ...outros] = state.targets;
  const vizinhos = outros.slice(0, 3);
  assert.equal(vizinhos.length, 3);
  vizinhos.forEach((v, i) => { v.x = alvo.x + 8 + i * 4; v.y = alvo.y; v.hp = v.maxHp = 1e9; });
  alvo.hp = alvo.maxHp = 1e9;
  state.shots = [];

  const atingidos = applyFireBall(state, alvo, 100, weapon);
  assert.equal(atingidos, 3, 'os três vizinhos levam a explosão');
  assert.equal(state.shots.filter(shot => shot.type === 'explosao').length, 1, 'um anel só, não um por vizinho');
});

test('Fire Ball: sem vizinhos não há anel de explosão', () => {
  const { state } = newGame();
  const weapon = state.weapons.find(w => w.id === 'raio');
  state.shots = [];
  assert.equal(applyFireBall(state, state.targets[0], 100, weapon), 0);
  assert.equal(state.shots.filter(shot => shot.type === 'explosao').length, 0);
});

test('o bumerangue nasce na saída ao sul definida em BOOMERANG.portLength (regra de jogo)', () => {
  const { state } = newGame();
  equipFree(state, 'bume');
  const weapon = state.weapons.find(w => w.id === 'bume');
  assert.equal(weapon.class, 'summon');
  assert.equal(weapon.summon, null);
  state.shots = [];
  fireWeapon(state, weapon, state.targets[0]);
  const shot = state.shots[0];
  assert.equal(shot.x, state.tower.x);
  assert.equal(shot.y, state.tower.y + BOOMERANG.portLength);
});

test('TRUCK invocado orbita, causa dano e reduz a velocidade apenas durante o contato', () => {
  const { state } = newGame();
  equipFree(state, 'truck');
  const weapon = state.weapons.find(item => item.id === 'truck');
  const enemy = state.targets[0];
  enemy.hp = enemy.maxHp = 1e6;
  const hpBefore = enemy.hp;

  updateWeapons(state, 0);

  assert.ok(weapon.damageTotal > 0);
  assert.ok(enemy.hp < hpBefore);
  assert.ok(state.sounds.includes('weapon:truck'));
  assert.equal(enemy.slowedByTruck, true);
  assert.equal(state.shots.some(shot => shot.type === 'truck'), false);

  const truckAngleBefore = weapon.summon.angle;
  updateWeapons(state, 0.2);
  assertClose(weapon.summon.angle - truckAngleBefore, TRUCK.orbitSpeed * 0.2);

  const thetaBeforeSlow = enemy.theta;
  moveTargets(state, 0.2);
  assertClose(enemy.theta - thetaBeforeSlow, enemy.omega * (1 - TRUCK.slowPercent) * 0.2);
  assertClose(enemy.movementOmega, enemy.omega * (1 - TRUCK.slowPercent));

  weapon.summon.angle = enemy.theta + Math.PI;
  updateWeapons(state, 0);
  assert.equal(enemy.slowedByTruck, false);
  const thetaBeforeNormal = enemy.theta;
  moveTargets(state, 0.2);
  assertClose(enemy.theta - thetaBeforeNormal, enemy.omega * 0.2);
  assertClose(enemy.movementOmega, enemy.omega);
});

test('Cyclone invoca dois ciclones em órbitas opostas e causa dano por contato', () => {
  const { state } = newGame();
  equipFree(state, 'cyclone');
  const weapon = state.weapons.find(item => item.id === 'cyclone');
  const enemy = state.targets[0];
  enemy.hp = enemy.maxHp = 1e6;
  const hpBefore = enemy.hp;
  const [first, second] = weapon.summon.cyclones;
  const firstAngle = first.angle, secondAngle = second.angle;

  updateWeapons(state, 0);
  updateWeapons(state, 0.2);

  assert.equal(weapon.class, 'summon');
  assert.equal(weapon.summon.cyclones.length, 2);
  assertClose(first.angle - firstAngle, CYCLONE.orbitSpeed * 0.2);
  assertClose(second.angle - secondAngle, -CYCLONE.orbitSpeed * 0.2);
  assert.ok(CYCLONE.orbitSpeed < enemy.omega, 'os ciclones devem girar mais devagar que os alvos');
  assert.ok(weapon.damageTotal > 0);
  assert.ok(enemy.hp < hpBefore);
  assert.ok(state.sounds.includes('weapon:cyclone'));
  assert.equal(state.shots.some(shot => shot.type === 'cyclone'), false);
});
