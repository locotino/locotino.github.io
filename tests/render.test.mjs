// Teste de fumaça do desenho: passa por TODOS os módulos de js/render/ com um canvas falso.
// Não confere como fica na tela (isso só abrindo o jogo), mas pega import faltando, nome errado
// e qualquer erro de execução em algum dos desenhos (armas, chefe, veneno, fogo, fim de jogo...).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: {} };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#123456' });
globalThis.window = { matchMedia: () => ({ addEventListener() {} }) };

const calls = new Set();
const fillTextCalls = [];
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, {
  get: (_, name) => (...args) => {
    calls.add(name);
    if (name === 'fillText') fillTextCalls.push(args);
    return gradient;
  },
  set: () => true
});
const canvas = { getContext: () => ctx, width: 960, height: 520 };

const { createGame } = await import('../js/game.js');
const { createRenderer } = await import('../js/renderer.js');
const { spawnWave, waveHpFor } = await import('../js/enemies.js');
const { equipFree, addGold } = await import('../js/dev.js');
const { upgradeWeaponSlot } = await import('../js/shop.js');
const { WEAPONS, WEAPON_SLOT_COUNT, WEAPON_SLOT_UPGRADE_MAX_LEVEL } = await import('../js/config.js');

const SIZE = { width: 960, height: 520 };

const PASSIVE_IDS = WEAPONS.filter(w => w.passive).map(w => w.id);

// Monta uma partida com as armas pedidas no nível máximo e desenha ~1 minuto dela.
function playAndDraw(attackIds) {
  const game = createGame(SIZE);
  const renderer = createRenderer(canvas);
  const { state } = game;
  addGold(state, 1e7);
  state.stats.level = 60;
  const passiveIds = PASSIVE_IDS.slice(0, WEAPON_SLOT_COUNT - attackIds.length);
  [...attackIds, ...passiveIds].forEach(id => equipFree(state, id));
  state.weaponSlots.forEach((slot, index) => {
    if (slot.weapon) for (let i = 0; i < WEAPON_SLOT_UPGRADE_MAX_LEVEL; i++) upgradeWeaponSlot(state, index);
  });

  // Prepara a onda de chefe sem acumular filas de inimigos das ondas anteriores.
  state.stats.wave = 10;
  state.waveHp = waveHpFor(10);
  state.targets = [];
  state.enemySpawnQueue = [];
  spawnWave(state);

  let frames = 0;
  for (let t = 0; t < 60; t += 1 / 60) {
    game.update(1 / 60);
    if (frames++ % 6 === 0) renderer.draw(state);
  }

  // Alvo envenenado, em chamas e chefe desenhados de propósito (independe da sorte da simulação).
  if (!state.targets.length) game.update(1);
  Object.assign(state.targets[0], { x: 200, y: 200, r: 20, hp: 5, maxHp: 10, poisonTimeRemaining: 1, burnTimeRemaining: 2, boss: true });
  state.cannonMarks.push({ x: 300, y: 300, radius: 10 });
  state.floats.push({ x: 100, y: 100, t: 1, txt: '-5', poison: true }, { x: 100, y: 120, t: 1, txt: 'CHEFE', boss: true });
  renderer.draw(state);

  state.gameOver = true; // tela de fim de jogo
  renderer.draw(state);
}

test('desenha a cena inteira: armas de ataque, passivas, chefe, veneno, fogo e fim de jogo', () => {
  // Cada partida equipa no máximo 8 armas; as passivas preenchem os espaços restantes.
  playAndDraw(['flecha', 'fogo', 'canhao', 'raio']);
  playAndDraw(['tesla', 'bume', 'onda', 'truck', 'cyclone']);

  for (const expected of ['arc', 'fillRect', 'fillText', 'createLinearGradient', 'createRadialGradient', 'quadraticCurveTo', 'ellipse']) {
    assert.ok(calls.has(expected), `o desenho nunca chamou ${expected}`);
  }
});

test('aviso de preparação aparece centralizado apenas na rodada 0', () => {
  const game = createGame(SIZE);
  const renderer = createRenderer(canvas);
  fillTextCalls.length = 0;
  renderer.draw(game.state);

  const preparationText = fillTextCalls.filter(([text]) =>
    text === 'Compre suas armas,' || text === 'inimigos a caminho');
  assert.deepEqual(preparationText, [
    ['Compre suas armas,', SIZE.width / 2, SIZE.height / 2 - 13, 468],
    ['inimigos a caminho', SIZE.width / 2, SIZE.height / 2 + 16, 468]
  ]);

  game.state.stats.wave = 1;
  fillTextCalls.length = 0;
  renderer.draw(game.state);
  assert.equal(fillTextCalls.some(([text]) => text === 'Compre suas armas,'), false);
  assert.equal(fillTextCalls.some(([text]) => text === 'inimigos a caminho'), false);
});
