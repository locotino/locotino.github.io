// Interface HTML (HUD e loja). Cria os elementos UMA vez e só atualiza textos/estados,
// em vez de recriar tudo a cada morte (o que podia perder cliques em botões).
//
// Como funciona o ciclo:
//   refresh()  redesenho completo; o main.js chama quando a simulação marca state.dirty
//   tick()     a cada quadro: só o que muda sempre (relógio, vida, DPS)
import {
  BOSS, ENEMY, MAX_LIVE_TARGETS, MAX_WAVES, PASSIVE, TOWER, WEAPON_REROLLS, WEAPON_SLOT_PRICE, WEAPON_SLOT_UPGRADE_MAX_LEVEL,
  FIRE_REPEAT_HIT_DAMAGE_BASE, FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL,
  ARROW_POISON_BASE_MAX_HP_PERCENT, ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL,
  ARROW_POISON_TICK_INTERVAL_SECONDS, FIREBALL, WAVE_ATTACK
} from './config.js';
import { moneyPerKill, slotUpgradeCost, weaponCooldown, weaponDps, weaponDamage, weaponDamagePercent } from './stats.js';
import { towerDamage, xpToNextLevel } from './progression.js';
import { passiveBonus } from './passives.js';
import { arrowPoisonDuration } from './effects.js';

const DPS_REFRESH_SECONDS = 0.25; // o DPS muda pouco: 4 atualizações por segundo bastam

// ============================================================
// Textos
// ============================================================

// Linha extra mostrada em cada arma (efeito especial), em função do nível.
// Para uma arma nova com efeito próprio, acrescente uma linha aqui.
const SPECIAL_STATS = {
  flecha: (level, weapon) => `Veneno: +${Math.round((ARROW_POISON_BASE_MAX_HP_PERCENT + level * ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL) * 100)}% da vida máxima por acerto · pulso ${ARROW_POISON_TICK_INTERVAL_SECONDS}s · duração ${Number(arrowPoisonDuration(weapon).toFixed(2))}s`,
  tesla: level => `Alvos por disparo: ${level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL ? 'Todos' : level + 1}`,
  canhao: level => `Marcas por impacto: ${level + 1}`,
  fogo: level => `Dano por acerto consecutivo: +${Math.round((FIRE_REPEAT_HIT_DAMAGE_BASE + level * FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL) * 100)}% por acerto`,
  raio: level => `Explosão: ${Math.round(FIREBALL.splashPercent * 100)}% do tiro num raio de ${FIREBALL.splashRadius}px · ` +
    `Fogo: ${Math.round((FIREBALL.burnPercent + level * FIREBALL.burnPercentPerLevel) * 100)}% do tiro por segundo ` +
    `durante ${FIREBALL.burnSeconds}s (não acumula, só renova)`,
  onda: level => `Arco: ${Math.round(WAVE_ATTACK.baseArcDegrees + (360 - WAVE_ATTACK.baseArcDegrees) * Math.min(1, level / WEAPON_SLOT_UPGRADE_MAX_LEVEL))}°`,
  // Passivas: mostram o efeito de apoio, não um número por tiro.
  mineracao: (level, weapon) => `Ouro por abate: +${Math.round((PASSIVE.ouro + level * weapon.passivePerLevel) * 100)}%`,
  nucleo: (level, weapon) => `Dano da torre: +${Math.round((PASSIVE.dano + level * weapon.passivePerLevel) * 100)}%`,
  ventilador: (level, weapon) => {
    const percent = Math.round((PASSIVE.cadencia + level * weapon.passivePerLevel) * 100);
    return `Cadência ativa: +${percent}% · Dano ativa/summon: −${percent}%`;
  },
  arise: (level, weapon) => {
    const percent = Math.round((PASSIVE.arise + level * weapon.passivePerLevel) * 100);
    return `Dano summon: +${percent}% · Dano ativa: −${percent}%`;
  }
};

// Nome do atributo que cada tipo de passiva melhora (usado na linha "Apoio: +X% de ...").
const PASSIVE_EFFECT_LABEL = { ouro: 'ouro', dano: 'dano', cadencia: 'cadência' };

const formatWaveTime = seconds => {
  const remaining = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
};

// Só mexe no DOM se o texto mudou (evita trabalho à toa 60 vezes por segundo).
const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };

// ============================================================
// Cartão de um espaço de arma
// ============================================================
// Estrutura (a ordem dos filhos é usada pelos testes):
//   <article class="weapon weapon-slot">
//     <button class="slot-main">  <b>título</b> <span>DPS</span> <span>dica de compra/melhoria</span>  </button>
//     <button class="slot-reroll">trocar arma</button>
//     <div class="weapon-details">descrição, dano/cadência, efeito especial</div>
//   </article>
//
// Acessibilidade: a ação de comprar/melhorar é um <button> de verdade (.slot-main), então
// foco, Enter e Espaço funcionam sem código extra. O botão de troca é IRMÃO dele, nunca filho:
// botão dentro de botão confunde leitores de tela. Para o mouse, o cartão inteiro continua
// clicável: o clique de qualquer parte (ou o do .slot-main, vindo do teclado) sobe até o
// <article>, que faz a compra/melhoria. O botão de troca interrompe esse clique.
function createSlotView(game, weaponsElement, index) {
  const root = document.createElement('article');
  root.className = 'weapon weapon-slot';
  const main = document.createElement('button');
  const title = document.createElement('b');
  const dps = document.createElement('span');
  const hint = document.createElement('span');
  const reroll = document.createElement('button');
  const detailsBox = document.createElement('div');
  const desc = document.createElement('span');
  const bonus = document.createElement('span');
  const special = document.createElement('span');

  main.type = 'button';
  main.className = 'slot-main';
  reroll.type = 'button';
  reroll.className = 'slot-reroll';
  detailsBox.className = 'weapon-details';
  detailsBox.hidden = true; // só abre no hover, no foco ou no toque (e sempre no modo DEV)
  special.className = 'weapon-special-stat';
  dps.className = 'weapon-damage';
  hint.className = 'slot-hint'; // texto de ação (comprar/melhorar)

  // Compra o espaço vazio ou melhora a arma.
  root.addEventListener('click', () => {
    const slot = game.state.weaponSlots[index];
    if (slot.weapon) game.actions.upgradeWeaponSlot(index);
    else game.actions.buyWeaponSlot(index);
  });
  // Trocar não é melhorar: o clique do botão de troca não pode "subir" até o cartão.
  reroll.addEventListener('click', event => {
    event.stopPropagation();
    game.actions.rerollWeaponSlot(index);
  });

  main.append(title, dps, hint);
  detailsBox.append(desc, bonus, special);
  root.append(main, reroll, detailsBox);
  weaponsElement.appendChild(root);
  return { root, main, title, dps, hint, reroll, details: detailsBox, desc, bonus, special };
}

// Botão de troca: só existe quando há arma para trocar e sobra troca.
function renderRerollButton(game, view, weapon) {
  const rerollsLeft = game.state.weaponRerolls;
  const canReroll = Boolean(weapon) && rerollsLeft > 0;
  view.reroll.hidden = !canReroll;
  // Com as trocas esgotadas, o cartão não deixa espaço reservado para o botão.
  view.root.classList.toggle('no-rerolls', rerollsLeft <= 0);
  if (!canReroll) return;
  setText(view.reroll, `🔄 Trocar arma (${rerollsLeft}/${WEAPON_REROLLS})`);
  view.reroll.title = `Roda outra arma no lugar desta. Restam ${rerollsLeft} de ${WEAPON_REROLLS} trocas nesta partida.`;
  view.reroll.setAttribute('aria-label',
    `Trocar ${weapon.nome} por outra arma. Restam ${rerollsLeft} de ${WEAPON_REROLLS} trocas.`);
}

// Texto de dano/cadência (armas de ataque) ou de apoio (passivas).
function weaponSummary(state, weapon) {
  if (weapon.passive) {
    const total = passiveBonus(state, weapon.effect);
    if (weapon.effect === 'cadencia') {
      const percent = Math.round(total * 100);
      return `Não atira · Ativas: +${percent}% cadência · Ativas/summon: −${percent}% dano`;
    }
    if (weapon.effect === 'arise') {
      const percent = Math.round(total * 100);
      return `Não atira · Summon: +${percent}% dano · Ativas: −${percent}% dano`;
    }
    return `Não atira · Apoio: +${Math.round(total * 100)}% de ${PASSIVE_EFFECT_LABEL[weapon.effect]} na torre`;
  }
  const shotsPerSecond = 1 / weaponCooldown(state, weapon);
  return `Dano: ${Math.round(weaponDamagePercent(weapon))}% da torre = ${weaponDamage(state, weapon)} · ${shotsPerSecond.toFixed(2)} tiros/s`;
}

function renderSlot(game, showDetails, view, slot) {
  const { gold } = game.state.stats;
  const weapon = slot.weapon;

  // Estados que dão a cor do cartão: pode comprar, pode melhorar, ou já está no máximo.
  const maxed = Boolean(weapon) && slot.level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL;
  const cost = weapon ? slotUpgradeCost(slot.level) : WEAPON_SLOT_PRICE;
  const affordable = !maxed && gold >= cost;
  view.root.classList.toggle('locked', !weapon);
  view.root.classList.toggle('passive', Boolean(weapon?.passive));
  view.root.classList.toggle('ready', affordable);
  view.root.classList.toggle('maxed', maxed);
  view.main.setAttribute('aria-disabled', String(!affordable));
  view.dps.hidden = !weapon;

  // O modo DEV mostra tudo sempre; para o jogador o cartão fica compacto e abre no hover.
  // Espaço vazio é a exceção: o botão de COMPRAR é o cartão inteiro, então fica sempre visível
  // (esconder os detalhes escondia o botão e a loja ficava sem como comprar).
  view.details.hidden = Boolean(weapon) && !showDetails;
  renderRerollButton(game, view, weapon);

  if (!weapon) { // espaço vazio: só o convite para comprar
    setText(view.title, 'Espaço vazio');
    setText(view.desc, 'Arma aleatória ainda não obtida');
    setText(view.hint, `Comprar · R$ ${WEAPON_SLOT_PRICE}`);
    view.desc.hidden = true; // no cartão compacto o texto de compra já explica
    return;
  }

  const specialText = SPECIAL_STATS[weapon.id]?.(slot.level, weapon) ?? '';
  view.desc.hidden = false;
  setText(view.title, `${weapon.nome} · nível ${slot.level}/${WEAPON_SLOT_UPGRADE_MAX_LEVEL}`);
  setText(view.desc, weapon.desc);
  setText(view.bonus, weaponSummary(game.state, weapon));
  setText(view.special, specialText);
  view.special.hidden = !specialText;
  // Sem botão: o cartão inteiro melhora. A dica só diz o preço (ou que acabou).
  setText(view.hint, maxed ? 'Nível máximo' : `Melhorar · R$ ${slotUpgradeCost(slot.level)}`);
}

// ============================================================
// Interface completa
// ============================================================
// options.showDetails = true mostra os números de apoio (dano, cadência, efeitos, vida do alvo).
// Sem isso, o cartão fica limpo para o jogador: nome, nível, DPS e a dica de preço. O modo DEV
// liga os detalhes.
export function createGameUI(game, { showDetails = false } = {}) {
  const $ = id => document.getElementById(id);
  const levelElement = $('towerLevel'), towerDamageElement = $('towerDamage'), xpTextElement = $('xpText');
  const xpBar = $('xpBar'), xpFill = $('xpFill');
  const goldElement = $('gold'), rewardElement = $('reward'), statElement = $('stat'), weaponsElement = $('weapons');
  let lastDpsUpdate = -Infinity;

  const slotViews = game.state.weaponSlots.map((_, index) => createSlotView(game, weaponsElement, index));

  // Barra de experiência e dano base da torre.
  function renderTowerLevel(state) {
    const { stats } = state;
    const maxed = stats.level >= TOWER.maxLevel;
    const needed = maxed ? 0 : xpToNextLevel(stats.level);
    const percent = maxed ? 100 : Math.min(100, stats.xp / needed * 100);
    setText(levelElement, String(stats.level));
    // Dano da torre já com o Núcleo (é esse número que todas as armas usam como base).
    // O detalhe "com apoio" fica só no modo DEV.
    const damage = towerDamage(stats.level);
    const withNucleo = Math.round(damage * (1 + passiveBonus(state, 'dano')));
    setText(towerDamageElement, withNucleo === damage || !showDetails
      ? `Dano base: ${damage}`
      : `Dano base: ${damage} · com apoio: ${withNucleo}`);
    setText(xpTextElement, maxed ? 'Nível máximo' : `${stats.xp}/${needed} XP`);
    const width = `${percent.toFixed(1)}%`;
    if (xpFill.style.width !== width) {
      xpFill.style.width = width;
      xpBar.setAttribute('aria-valuenow', String(Math.round(percent)));
    }
  }

  // Cabeçalho: dinheiro, recompensa, chefe, onda, tempo e alvos vivos.
  function renderStatus(state) {
    const { stats, waveHp } = state;
    const growthText = `Vida do alvo: ${waveHp} (${ENEMY.baseHp} + ` +
      `${ENEMY.hpGrowthAmount.toLocaleString('pt-BR')} × ((onda - 1) / 100)^4)`;
    // Onda de chefe: o jogador vê antes de o chefe nascer.
    const nextBoss = BOSS.everyWaves - (stats.wave % BOSS.everyWaves);
    const bossText = stats.wave % BOSS.everyWaves === 0
      ? ' · ONDA DE CHEFE'
      : ` · Chefe em ${nextBoss} onda${nextBoss > 1 ? 's' : ''}`;
    const timeText = stats.wave >= MAX_WAVES
      ? 'sem limite'
      : formatWaveTime(stats.waveTimeRemaining);
    setText(goldElement, String(Math.floor(stats.gold)));
    setText(rewardElement, `Recompensa por alvo: R$ ${moneyPerKill(state)}${bossText}`);
    setText(statElement,
      `Onda: ${stats.wave}/${MAX_WAVES} · Tempo: ${timeText} · ` +
      `Alvos vivos: ${stats.aliveTargets}/${MAX_LIVE_TARGETS} · Alvos destruídos: ${stats.kills}` +
      (state.weaponRerolls > 0 ? ` · Trocas de arma: ${state.weaponRerolls}/${WEAPON_REROLLS}` : '') +
      (showDetails ? ` · ${growthText}` : ''));
  }

  function renderHud() {
    renderStatus(game.state);
    renderTowerLevel(game.state);
  }

  // Redesenho completo, chamado quando algo importante muda (state.dirty).
  function refresh() {
    renderHud();
    game.state.weaponSlots.forEach((slot, index) => renderSlot(game, showDetails, slotViews[index], slot));
    lastDpsUpdate = -Infinity;
  }

  // Chamado a cada quadro: só atualiza o que muda continuamente.
  function tick() {
    const state = game.state;
    renderHud();
    if (Math.abs(state.gameTime - lastDpsUpdate) < DPS_REFRESH_SECONDS) return;
    lastDpsUpdate = state.gameTime;
    state.weaponSlots.forEach((slot, index) => {
      if (!slot.weapon) return;
      // Passivas não causam dano: DPS zero só confundiria. Para o jogador, o cartão da passiva
      // fica sem essa linha; no modo DEV ela aparece para deixar claro que não atira.
      const view = slotViews[index];
      const showDps = showDetails || !slot.weapon.passive;
      view.dps.hidden = !showDps;
      if (showDps) setText(view.dps, `DPS (5s): ${weaponDps(state, slot.weapon).toFixed(1)}`);
    });
  }

  return { refresh, tick };
}
