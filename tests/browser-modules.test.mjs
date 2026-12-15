// Teste de fumaça de ui.js, renderer.js e dev.js com um DOM falso (sem navegador).
// Não substitui abrir o jogo, mas pega erros de digitação e referências quebradas.
import test from 'node:test';
import assert from 'node:assert/strict';

function fakeElement(tagName = 'div') {
  const el = {
    tagName, attributes: {},
    children: [], listeners: {}, hidden: false, disabled: false, textContent: '', value: '', className: '',
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
                 toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    parent: null,
    append(...c) { c.forEach(child => { child.parent = el; }); el.children.push(...c); },
    appendChild(c) { c.parent = el; el.children.push(c); return c; },
    replaceChildren(...c) { c.forEach(child => { child.parent = el; }); el.children = c; },
    addEventListener(type, fn) { (el.listeners[type] ||= []).push(fn); },
    style: {}, setAttribute(name, value) { el.attributes[name] = value; },
    // Clique com "bolha": sobe do elemento para os pais até alguém chamar stopPropagation.
    click() {
      const event = { stopped: false, stopPropagation() { this.stopped = true; }, preventDefault() {} };
      for (let node = el; node && !event.stopped; node = node.parent) (node.listeners.click || []).forEach(fn => fn(event));
    }
  };
  return el;
}
const elements = new Map();
globalThis.document = {
  getElementById: id => { if (!elements.has(id)) elements.set(id, fakeElement()); return elements.get(id); },
  createElement: tag => fakeElement(tag),
  documentElement: {}
};
globalThis.getComputedStyle = () => ({ getPropertyValue: name => '#123456' });
globalThis.window = { matchMedia: () => ({ addEventListener() {} }) };
globalThis.location = { search: '?dev', hostname: 'exemplo.github.io' };

// Canvas falso: aceita qualquer chamada e devolve um "gradiente" com addColorStop.
const calls = [];
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, { get: (_, name) => (...args) => { calls.push(name); return gradient; }, set: () => true });
const canvas = { getContext: () => ctx, width: 960, height: 520 };

const { createGame } = await import('../js/game.js');
const { createGameUI } = await import('../js/ui.js');
const { createRenderer } = await import('../js/renderer.js');
const { setupDevTools } = await import('../js/dev.js');
const { WEAPONS, STARTING_MONEY } = await import('../js/config.js');

// Cada teste começa com um DOM novo: sem isso, os cartões criados por um teste continuavam
// na lista do próximo e os cliques iam parar no jogo errado.
const freshDom = () => elements.clear();

// Cartão de arma: <article> com [0] botão principal (título, DPS, dica) e [1] detalhes.
const cards = () => elements.get('weapons').children;
const swapButton = () => elements.get('weaponSwapButton');
const swapStatus = () => elements.get('weaponSwapStatus');
const PART = {
  main: card => card.children[0],
  title: card => card.children[0].children[0],
  dps: card => card.children[0].children[1],
  hint: card => card.children[0].children[2],
  details: card => card.children[1]
};
const part = (card, name) => PART[name](card);

test('interface, desenho e painel dev funcionam em uma partida completa', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: true }); // o teste roda em modo dev
  const renderer = createRenderer(canvas);
  const dev = setupDevTools(game);
  assert.ok(dev, 'modo dev deveria estar ativo com ?dev');

  // equipa todas as armas via painel dev, usando o botão real
  game.state.stats.gold = 1e6;
  for (let i = 0; i < 3; i++) {
    elements.get('devWeapon').value = game.state.weapons.find(w => !w.on).id;
    elements.get('devEquipWeapon').click();
  }
  // melhora cada espaço clicando no cartão (o cartão inteiro é o botão)
  cards().slice(0, 3).forEach(card => { for (let i = 0; i < 8; i++) card.click(); });
  assert.ok(game.state.weaponSlots.slice(0, 3).every(s => s.level === 8));

  // as passivas também passam pela loja: equipar, melhorar e desenhar na tela
  const passive = game.state.weapons.find(w => w.passive);
  elements.get('devWeapon').value = passive.id;
  elements.get('devEquipWeapon').click();
  assert.ok(passive.on, 'passiva deveria ser equipada pelo painel dev');
  ui.refresh(); // no jogo real o laço principal faz isso quando state.dirty
  const passiveSlot = game.state.weaponSlots.findIndex(s => s.weapon === passive);
  assert.ok(passiveSlot >= 0);
  // a interface do teste roda em modo dev: os detalhes aparecem no cartão
  const passiveCard = cards()[passiveSlot];
  assert.equal(part(passiveCard, 'details').hidden, false, 'modo dev mostra os detalhes');
  assert.match(part(passiveCard, 'details').children[1].textContent, /Apoio: \+\d+%/);

  for (let t = 0; t < 40; t += 1 / 60) {
    game.update(1 / 60);
    if (game.state.dirty) { ui.refresh(); dev.refresh(); game.state.dirty = false; }
    ui.tick();
    renderer.draw(game.state);
  }
  assert.ok(game.state.stats.kills > 0);
  assert.match(elements.get('stat').textContent, /Onda: \d+/);
  assert.ok(calls.includes('arc') && calls.includes('fillText'));
  const dps = cards().map(root => part(root, 'dps').textContent);
  assert.ok(dps.some(text => /DPS \(5s\): [1-9]/.test(text)), 'DPS deveria aparecer: ' + dps);
  assert.ok(WEAPONS.length >= 3);

  // barra de experiência: nível, texto e largura acompanham o estado
  const { stats } = game.state;
  assert.equal(elements.get('towerLevel').textContent, String(stats.level));
  assert.match(elements.get('xpText').textContent, /^\d+\/\d+ XP$/);
  assert.match(elements.get('xpFill').style.width, /^\d+(\.\d+)?%$/);
  assert.ok(stats.level > 1, 'a torre deveria ter subido de nível');

  game.state.stats.level = 200;
  game.state.stats.xp = 0;
  ui.refresh();
  assert.equal(elements.get('towerLevel').textContent, '200');
  assert.equal(elements.get('xpText').textContent, 'Nível máximo');
  assert.equal(elements.get('xpFill').style.width, '100.0%');

  // botão DEV sobe um nível
  const before = game.state.stats.level;
  elements.get('devLevelUp').click();
  assert.equal(game.state.stats.level, before, 'o botão DEV respeita o nível máximo');

  game.reset(); ui.refresh();
  assert.equal(elements.get('gold').textContent, String(STARTING_MONEY));
  assert.equal(elements.get('towerLevel').textContent, '1');
});

// Versão do jogador: sem os números de apoio, só nome, nível, DPS e o botão.
test('interface limpa (sem modo dev) esconde os detalhes de cada arma', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: false });
  game.state.stats.gold = 1e6;
  const weapon = game.state.weapons.find(w => !w.passive);
  game.state.weaponSlots[0].weapon = weapon;
  weapon.on = true;
  ui.refresh();
  for (let t = 0; t < 2; t += 1 / 60) { game.update(1 / 60); ui.tick(); }

  const card = cards()[0];
  const [title, dps, hint, details] = ['title', 'dps', 'hint', 'details'].map(name => part(card, name));
  assert.match(title.textContent, /nível 0\/8$/);
  assert.equal(dps.hidden, false, 'o DPS deveria aparecer');
  assert.match(dps.textContent, /^DPS \(5s\): [\d.]+$/);
  // não existe botão: o preço vira uma dica e o cartão inteiro é clicável
  assert.match(hint.textContent, /^Melhorar · R\$ \d+$/);
  assert.equal(details.hidden, true, 'os detalhes só abrem no hover');
  assert.equal(details.children.length, 3, 'descrição, dano e efeito — sem botão');

  // passiva na versão do jogador: nem DPS (seria sempre zero)
  const passive = game.state.weapons.find(w => w.passive);
  game.state.weaponSlots[1].weapon = passive;
  passive.on = true;
  ui.refresh();
  ui.tick();
  assert.equal(part(cards()[1], 'dps').hidden, true);
  // e a vida dos alvos fica só no modo dev
  assert.doesNotMatch(elements.get('stat').textContent, /Vida do alvo/);
});

test('a interface mostra a preparação e a contagem correta para o chefe', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: false });
  ui.refresh();

  assert.equal(game.state.stats.wave, 0);
  assert.equal(game.state.targets.length, 0);
  assert.match(elements.get('stat').textContent, /Onda: 0\/100 · Tempo: 0:20/);
  assert.match(elements.get('reward').textContent, /Chefe em 10 ondas/);
});

test('medidor mostra dano acumulado, proporção e arma líder', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: false });
  game.state.weaponSlots[0].weapon = game.state.weapons.find(weapon => weapon.id === 'flecha');
  game.state.weaponSlots[1].weapon = game.state.weapons.find(weapon => weapon.id === 'fogo');
  game.state.weaponDamageTotals.flecha = 800;
  game.state.weaponDamageTotals.fogo = 200;
  game.state.weaponDamageTotals.tesla = 5000;
  ui.refresh();

  const rows = elements.get('damageChart').children;
  assert.equal(rows.length, 2, 'só armas equipadas aparecem');
  assert.equal(elements.get('damageTotal').textContent, '1.000');
  assert.equal(elements.get('damageLeader').textContent, 'Flecha');
  assert.equal(elements.get('damageLeaderValue').textContent, '800');
  assert.equal(rows[0].children[1].children[0].style.width, '100%');
  assert.equal(rows[1].children[1].children[0].style.width, '25%');

  game.state.weaponSlots[0].weapon = null;
  ui.refresh();
  assert.equal(elements.get('damageChart').children.length, 1);
  assert.equal(elements.get('damageLeader').textContent, 'GATLING GUN');
  assert.equal(elements.get('damageTotal').textContent, '200');

  game.state.weaponSlots[1].weapon = null;
  ui.refresh();
  assert.equal(elements.get('damageChart').children.length, 0);
  assert.equal(elements.get('damageEmpty').hidden, false);
});


test('Arise informa o bônus summon e a penalidade ativa no cartão', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: true });
  const arise = game.state.weapons.find(weapon => weapon.id === 'arise');
  game.state.weaponSlots[0].weapon = arise;
  arise.on = true;
  ui.refresh();

  const details = part(cards()[0], 'details');
  assert.match(details.children[1].textContent, /Summon: \+\d+% dano · Ativas: −\d+% dano/);
  assert.match(details.children[2].textContent, /Dano summon: \+\d+% · Dano ativa: −\d+%/);
});

test('Ventilador informa a cadência ativa e a redução de dano no cartão', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: true });
  const fan = game.state.weapons.find(weapon => weapon.id === 'ventilador');
  game.state.weaponSlots[0].weapon = fan;
  fan.on = true;
  ui.refresh();

  const details = part(cards()[0], 'details');
  assert.match(details.children[1].textContent, /Ativas: \+\d+% cadência · Ativas\/summon: −\d+% dano/);
  assert.match(details.children[2].textContent, /Cadência ativa: \+\d+% · Dano ativa\/summon: −\d+%/);
});


// A troca só acontece depois de ativar o controle lateral e escolher um espaço ocupado.
test('botão lateral arma o modo de troca e a arma escolhida é substituída', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: false });
  game.state.stats.gold = 1e6;
  ui.refresh();
  const slots = cards();
  const button = swapButton();
  assert.equal(button.hidden, true, 'sem armas não existe opção de troca');

  const card = slots[0];
  card.click(); // compra
  ui.refresh();
  card.click(); // melhora; trocar deve zerar esse nível depois
  ui.refresh();
  assert.equal(game.state.weaponSlots[0].level, 1);
  assert.equal(button.hidden, false, 'com arma e trocas restantes o controle lateral aparece');
  assert.match(button.textContent, /Trocar arma \(3\/3\)/);

  const trocasBefore = game.state.weaponRerolls;
  button.click();
  assert.equal(button.attributes['aria-pressed'], 'true');
  assert.match(swapStatus().textContent, /clique na arma/i);
  assert.equal(part(card, 'main').attributes['aria-disabled'], 'false');

  slots[1].click(); // um espaço vazio não deve comprar durante a seleção
  assert.equal(game.state.weaponSlots[1].weapon, null);
  assert.equal(game.state.weaponRerolls, trocasBefore);
  assert.equal(button.attributes['aria-pressed'], 'true', 'a seleção continua ativa');
  assert.equal(part(slots[1], 'main').attributes['aria-disabled'], 'true');

  button.click(); // o mesmo controle cancela a seleção
  assert.equal(button.attributes['aria-pressed'], 'false');
  assert.equal(game.state.weaponSlots[0].level, 1, 'cancelar não altera a arma');
  button.click();
  card.click(); // confirma qual espaço trocar
  assert.equal(game.state.weaponRerolls, trocasBefore - 1, 'o clique gasta uma troca');
  assert.equal(game.state.weaponSlots[0].level, 0, 'a arma substituta começa no nível 0');
  assert.ok(game.state.weaponSlots[0].weapon, 'o espaço continua com arma');
  assert.equal(button.attributes['aria-pressed'], 'false', 'a troca encerra o modo de seleção');

  // Sem trocas restantes, o controle lateral some e o HUD deixa de mostrar o contador.
  game.state.weaponRerolls = 0;
  ui.refresh();
  assert.equal(button.hidden, true, 'esgotadas as trocas, o controle some');
  assert.doesNotMatch(elements.get('stat').textContent, /Trocas de arma/,
    'sem trocas o HUD não fala mais de trocas');

  // Um novo jogo restaura o controle lateral.
  game.reset();
  game.state.stats.gold = 1e6;
  ui.refresh();
  slots[0].click();
  ui.refresh();
  assert.equal(button.hidden, false, 'novo jogo traz as trocas de volta');
});

// O cartão compra o espaço vazio e melhora a arma; a cor avisa quando dá.
test('clique no cartão compra, melhora e a cor acompanha o dinheiro', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: false });
  game.state.stats.gold = 0;
  ui.refresh();
  const slots = cards();
  const title = part(slots[0], 'title'), hint = part(slots[0], 'hint');
  assert.equal(title.textContent, 'Espaço vazio');
  assert.match(hint.textContent, /^Comprar · R\$ \d+$/);
  assert.equal(slots[0].classList.contains('ready'), false, 'sem dinheiro não há aviso de cor');

  // sem dinheiro, o clique não compra
  slots[0].click();
  assert.equal(game.state.weaponSlots[0].weapon, null);

  // com dinheiro, o cartão fica "pronto" e o clique compra
  game.state.stats.gold = 1e6;
  ui.refresh();
  assert.equal(slots[0].classList.contains('ready'), true, 'com dinheiro o cartão avisa');
  slots[0].click();
  ui.refresh();
  assert.ok(game.state.weaponSlots[0].weapon, 'deveria ter comprado');
  assert.equal(part(slots[0], 'details').hidden, true, 'com arma, os detalhes fecham até o hover');

  // melhorar: o clique sobe o nível e a dica mostra o preço novo
  assert.equal(game.state.weaponSlots[0].level, 0);
  const levelBefore = game.state.weaponSlots[0].level;
  slots[0].click();
  ui.refresh();
  assert.equal(game.state.weaponSlots[0].level, levelBefore + 1, 'o clique deveria melhorar');
  assert.match(part(slots[0], 'hint').textContent, /^Melhorar · R\$ \d+$/);

  // teclado: Enter/Espaço no botão principal geram um "click" nele, que o cartão trata como o do mouse
  const levelNow = game.state.weaponSlots[0].level;
  part(slots[0], 'main').click();
  ui.refresh();
  assert.equal(game.state.weaponSlots[0].level, levelNow + 1);

  // no nível máximo o cartão perde o aviso e a dica muda
  game.state.weaponSlots[0].level = 8;
  game.state.weaponSlots[0].weapon.slotLevel = 8;
  ui.refresh();
  assert.equal(slots[0].classList.contains('ready'), false, 'no máximo não há o que melhorar');
  assert.equal(slots[0].classList.contains('maxed'), true);
  assert.equal(part(slots[0], 'hint').textContent, 'Nível máximo');
});

// Acessibilidade: cartão e troca têm botões separados; a troca não fica dentro do cartão.
test('cartão e controle lateral têm botões acessíveis separados', () => {
  freshDom();
  const game = createGame({ width: 960, height: 520 });
  const ui = createGameUI(game, { showDetails: false });
  game.state.stats.gold = 1e6;
  ui.refresh();
  const card = cards()[0];

  assert.equal(card.attributes.role, undefined, 'o <article> não finge ser botão');
  assert.equal(card.tabIndex, undefined, 'o foco fica no botão de verdade');
  assert.equal(part(card, 'main').tagName, 'button');
  assert.equal(card.children.length, 2, 'o cartão não inclui botão de troca');
  assert.equal(swapButton().tagName, 'button');
  assert.ok(!card.children.includes(swapButton()), 'o controle de troca fica fora dos cartões');

  // Enter/Espaço num <button> geram um "click": aqui simulado no botão principal, que sobe ao cartão.
  part(card, 'main').click();
  assert.ok(game.state.weaponSlots[0].weapon, 'o botão principal compra');
  ui.refresh();
  const level = game.state.weaponSlots[0].level;
  part(card, 'main').click();
  ui.refresh();
  assert.equal(game.state.weaponSlots[0].level, level + 1, 'o botão principal melhora');

  const rerollsBefore = game.state.weaponRerolls;
  swapButton().click();
  assert.equal(part(card, 'main').attributes['aria-disabled'], 'false',
    'uma arma equipada fica selecionável no modo de troca');
  part(card, 'main').click();
  assert.equal(game.state.weaponRerolls, rerollsBefore - 1, 'o botão lateral ativa a escolha do cartão');
  assert.equal(game.state.weaponSlots[0].level, 0);

  // o estado "sem dinheiro" é anunciado no botão principal
  game.state.stats.gold = 0;
  ui.refresh();
  assert.equal(part(card, 'main').attributes['aria-disabled'], 'true');
});
