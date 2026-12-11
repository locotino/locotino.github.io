// Teste de fumaça de ui.js, renderer.js e dev.js com um DOM falso (sem navegador).
// Não substitui abrir o jogo, mas pega erros de digitação e referências quebradas.
import test from 'node:test';
import assert from 'node:assert/strict';

function fakeElement() {
  const el = {
    children: [], listeners: {}, hidden: false, disabled: false, textContent: '', value: '', className: '',
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
                 toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    append(...c) { el.children.push(...c); }, appendChild(c) { el.children.push(c); return c; },
    replaceChildren(...c) { el.children = c; },
    addEventListener(type, fn) { (el.listeners[type] ||= []).push(fn); },
    style: {}, setAttribute() {}, click() { (el.listeners.click || []).forEach(fn => fn()); }
  };
  return el;
}
const elements = new Map();
globalThis.document = {
  getElementById: id => { if (!elements.has(id)) elements.set(id, fakeElement()); return elements.get(id); },
  createElement: () => fakeElement(),
  documentElement: {}
};
globalThis.getComputedStyle = () => ({ getPropertyValue: name => '#123456' });
globalThis.window = { matchMedia: () => ({ addEventListener() {} }) };
globalThis.location = { search: '?dev', hostname: 'exemplo.github.io' };

const calls = [];
const ctx = new Proxy({}, { get: (_, name) => (...args) => { calls.push(name); }, set: () => true });
const canvas = { getContext: () => ctx, width: 800, height: 450 };

const { createGame } = await import('../js/game.js');
const { createGameUI } = await import('../js/ui.js');
const { createRenderer } = await import('../js/renderer.js');
const { setupDevTools } = await import('../js/dev.js');
const { WEAPONS, STARTING_MONEY } = await import('../js/config.js');

test('interface, desenho e painel dev funcionam em uma partida completa', () => {
  const game = createGame({ width: 800, height: 450 });
  const ui = createGameUI(game);
  const renderer = createRenderer(canvas);
  const dev = setupDevTools(game);
  assert.ok(dev, 'modo dev deveria estar ativo com ?dev');

  // equipa todas as armas via painel dev, usando o botão real
  game.state.stats.gold = 1e6;
  for (let i = 0; i < 3; i++) {
    elements.get('devWeapon').value = game.state.weapons.find(w => !w.on).id;
    elements.get('devEquipWeapon').click();
  }
  // melhora cada espaço clicando no botão do próprio espaço
  const slotButtons = elements.get('weapons').children.map(root => root.children.at(-1));
  slotButtons.forEach(b => { for (let i = 0; i < 8; i++) b.click(); });
  assert.ok(game.state.weaponSlots.every(s => s.level === 8));

  // as passivas também passam pela loja: equipar, melhorar e desenhar na tela
  const passive = game.state.weapons.find(w => w.passive);
  elements.get('devWeapon').value = passive.id;
  elements.get('devEquipWeapon').click();
  assert.ok(passive.on, 'passiva deveria ser equipada pelo painel dev');
  const passiveSlot = game.state.weaponSlots.findIndex(s => s.weapon === passive);
  assert.ok(passiveSlot >= 0);
  assert.match(elements.get('weapons').children[passiveSlot].children[2].textContent, /Apoio: \+\d+%/);

  for (let t = 0; t < 40; t += 1 / 60) {
    game.update(1 / 60);
    if (game.state.dirty) { ui.refresh(); dev.refresh(); game.state.dirty = false; }
    ui.tick();
    renderer.draw(game.state);
  }
  assert.ok(game.state.stats.kills > 0);
  assert.match(elements.get('stat').textContent, /Onda: \d+/);
  assert.ok(calls.includes('arc') && calls.includes('fillText'));
  const dps = elements.get('weapons').children.map(root => root.children[4].textContent);
  assert.ok(dps.some(text => /DPS \(5s\): [1-9]/.test(text)), 'DPS deveria aparecer: ' + dps);
  assert.ok(WEAPONS.length >= 3);

  // barra de experiência: nível, texto e largura acompanham o estado
  const { stats } = game.state;
  assert.equal(elements.get('towerLevel').textContent, String(stats.level));
  assert.match(elements.get('xpText').textContent, /^\d+\/\d+ XP$/);
  assert.match(elements.get('xpFill').style.width, /^\d+(\.\d+)?%$/);
  assert.ok(stats.level > 1, 'a torre deveria ter subido de nível');

  // botão DEV sobe um nível
  const before = stats.level;
  elements.get('devLevelUp').click();
  assert.equal(game.state.stats.level, before + 1);

  game.reset(); ui.refresh();
  assert.equal(elements.get('gold').textContent, String(STARTING_MONEY));
  assert.equal(elements.get('towerLevel').textContent, '1');
});
