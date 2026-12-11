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
  // a interface do teste roda em modo dev: os detalhes aparecem no cartão
  const passiveCard = elements.get('weapons').children[passiveSlot];
  assert.equal(passiveCard.children[2].hidden, false, 'modo dev mostra os detalhes');
  assert.match(passiveCard.children[2].children[1].textContent, /Apoio: \+\d+%/);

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

// Versão do jogador: sem os números de apoio, só nome, nível, DPS e o botão.
test('interface limpa (sem modo dev) esconde os detalhes de cada arma', () => {
  const game = createGame({ width: 800, height: 450 });
  const ui = createGameUI(game, { details: false });
  game.state.stats.gold = 1e6;
  const weapon = game.state.weapons.find(w => !w.passive);
  game.state.weaponSlots[0].weapon = weapon;
  weapon.on = true;
  ui.refresh();
  for (let t = 0; t < 2; t += 1 / 60) { game.update(1 / 60); ui.tick(); }

  const card = elements.get('weapons').children[0];
  const [title, dps, details] = card.children;
  assert.match(title.textContent, /nível 0\/8$/);
  assert.equal(dps.hidden, false, 'o DPS deveria aparecer');
  assert.match(dps.textContent, /^DPS \(5s\): [\d.]+$/);
  // compacto: os detalhes (descrição, dano, efeito, botão) ficam fechados e abrem no hover (CSS)
  assert.equal(details.hidden, true, 'os detalhes só abrem no hover');
  assert.equal(details.children.length, 4);
  assert.match(details.children[3].textContent, /^Melhorar · R\$ \d+$/);

  // passiva na versão do jogador: nem DPS (seria sempre zero)
  const passive = game.state.weapons.find(w => w.passive);
  game.state.weaponSlots[1].weapon = passive;
  passive.on = true;
  ui.refresh();
  ui.tick();
  assert.equal(elements.get('weapons').children[1].children[1].hidden, true);
  // e a vida dos alvos fica só no modo dev
  assert.doesNotMatch(elements.get('stat').textContent, /Vida do alvo/);
});

// Espaço vazio: o botão de comprar é o cartão inteiro, então aparece sem hover.
test('espaço vazio mostra o botão de comprar sem precisar de hover', () => {
  const game = createGame({ width: 800, height: 450 });
  const ui = createGameUI(game, { details: false });
  ui.refresh();
  const cards = elements.get('weapons').children;
  cards.forEach(card => {
    const [title, dps, details] = card.children;
    const button = details.children[3];
    assert.equal(title.textContent, 'Espaço vazio');
    assert.equal(details.hidden, false, 'o botão de comprar não pode ficar escondido');
    assert.match(button.textContent, /^Comprar · R\$ \d+$/);
  });
  // com dinheiro, o clique compra e o cartão passa a ser compacto com os detalhes fechados
  game.state.stats.gold = 1e6;
  ui.refresh();
  cards[0].children[2].children[3].click();
  assert.ok(game.state.weaponSlots[0].weapon, 'deveria ter comprado');
  assert.equal(cards[0].children[2].hidden, true, 'com arma, os detalhes fecham até o hover');
});
