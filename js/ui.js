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
  ARROW_POISON_TICK_INTERVAL_SECONDS, FIREBALL, TESLA_REPEAT_DAMAGE_MULTIPLIER,
  TESLA_REPEAT_DELAY_SECONDS, WAVE_ATTACK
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
  tesla: level => `Alvos por disparo: ${level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL ? 'Todos' : level + 1}` +
    (level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL
      ? ` · Após ${TESLA_REPEAT_DELAY_SECONDS}s: raio extra com ${TESLA_REPEAT_DAMAGE_MULTIPLIER}× dano recebido`
      : ''),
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

// Tempo total de jogo, no formato 1:23:45 (as horas só aparecem depois de 60 minutos).
export const formatGameTime = seconds => {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

// Só mexe no DOM se o texto mudou (evita trabalho à toa 60 vezes por segundo).
const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };

// ============================================================
// Cartão de um espaço de arma
// ============================================================
// Estrutura (a ordem dos filhos é usada pelos testes):
//   <article class="weapon weapon-slot">
//     <button class="slot-main">  <b>título</b> <span>DPS</span> <span>dica de compra/melhoria</span>  </button>
//     <div class="weapon-details">descrição, dano/cadência, efeito especial</div>
//   </article>
//
// A troca é um modo separado: o jogador ativa o botão ao lado da grade e escolhe aqui o espaço.
// Fora desse modo, o cartão continua comprando/melhorando como antes.
function createSlotView(weaponsElement, index, onSlotClick) {
  const root = document.createElement('article');
  root.className = 'weapon weapon-slot';
  const main = document.createElement('button');
  const title = document.createElement('b');
  const dps = document.createElement('span');
  const hint = document.createElement('span');
  const detailsBox = document.createElement('div');
  const desc = document.createElement('span');
  const bonus = document.createElement('span');
  const special = document.createElement('span');

  main.type = 'button';
  main.className = 'slot-main';
  detailsBox.className = 'weapon-details';
  detailsBox.hidden = true; // só abre no hover, no foco ou no toque (e sempre no modo DEV)
  special.className = 'weapon-special-stat';
  dps.className = 'weapon-damage';
  hint.className = 'slot-hint'; // texto de ação (comprar/melhorar)

  root.addEventListener('click', () => onSlotClick(index));

  main.append(title, dps, hint);
  detailsBox.append(desc, bonus, special);
  root.append(main, detailsBox);
  weaponsElement.appendChild(root);
  return { root, main, title, dps, hint, details: detailsBox, desc, bonus, special };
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

function renderSlot(game, showDetails, view, slot, swapMode) {
  const { gold } = game.state.stats;
  const weapon = slot.weapon;

  // Estados que dão a cor do cartão: pode comprar, pode melhorar, ou já está no máximo.
  const maxed = Boolean(weapon) && slot.level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL;
  const cost = weapon ? slotUpgradeCost(slot.level) : WEAPON_SLOT_PRICE;
  const affordable = !maxed && gold >= cost;
  view.root.classList.toggle('locked', !weapon);
  view.root.classList.toggle('passive', Boolean(weapon?.passive));
  view.root.classList.toggle('ready', affordable && !swapMode);
  view.root.classList.toggle('maxed', maxed);
  view.root.classList.toggle('swap-target', swapMode && Boolean(weapon));
  view.main.setAttribute('aria-disabled', String(swapMode ? !weapon : !affordable));
  view.dps.hidden = !weapon;

  // O modo DEV mostra tudo sempre; para o jogador o cartão fica compacto e abre no hover.
  // Espaço vazio é a exceção: o botão de COMPRAR é o cartão inteiro, então fica sempre visível
  // (esconder os detalhes escondia o botão e a loja ficava sem como comprar).
  view.details.hidden = Boolean(weapon) && !showDetails;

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
  // O cartão continua melhorável pelo clique; a dica só informa o preço (ou o nível máximo).
  setText(view.hint, maxed ? 'Nível máximo' : `Melhorar · R$ ${slotUpgradeCost(slot.level)}`);
}

function createDamageMeter(chartElement, totalElement, leaderElement, leaderDamageElement, emptyElement,
                           gameTimeElement) {
  const rows = new Map();
  let renderedIds = [];

  const createRow = weapon => {
    const row = document.createElement('div');
    const label = document.createElement('div');
    const name = document.createElement('span');
    const value = document.createElement('span');
    const track = document.createElement('div');
    const fill = document.createElement('div');

    row.className = 'damage-row';
    row.setAttribute('role', 'listitem');
    label.className = 'damage-row-label';
    name.className = 'damage-weapon-name';
    value.className = 'damage-value';
    track.className = 'damage-track';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', `Dano total de ${weapon.nome}`);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '1');
    track.setAttribute('aria-valuenow', '0');
    fill.className = 'damage-fill';

    setText(name, weapon.nome);
    setText(value, '0');
    label.append(name, value);
    track.appendChild(fill);
    row.append(label, track);
    rows.set(weapon.id, { root: row, value, track, fill });
    return rows.get(weapon.id);
  };

  return state => {
    const weapons = state.weaponSlots
      .map(slot => slot.weapon)
      .filter(weapon => weapon && !weapon.passive);
    const ids = weapons.map(weapon => weapon.id);
    if (ids.length !== renderedIds.length || ids.some((id, index) => id !== renderedIds[index])) {
      chartElement.replaceChildren(...weapons.map(weapon =>
        (rows.get(weapon.id) || createRow(weapon)).root));
      renderedIds = ids;
    }

    const entries = weapons.map(weapon => ({ weapon, damage: state.weaponDamageTotals[weapon.id] }));
    const maxDamage = Math.max(0, ...entries.map(entry => entry.damage));
    const totalDamage = entries.reduce((total, entry) => total + entry.damage, 0);
    const leader = entries.reduce((best, entry) =>
      !best || entry.damage > best.damage ? entry : best, null);

    setText(totalElement, totalDamage.toLocaleString('pt-BR'));
    setText(gameTimeElement, formatGameTime(state.gameTime));
    setText(leaderElement, maxDamage > 0 ? leader.weapon.nome : '—');
    setText(leaderDamageElement, maxDamage > 0 ? leader.damage.toLocaleString('pt-BR') : '0');
    emptyElement.hidden = entries.length > 0;

    for (const { weapon, damage } of entries) {
      const row = rows.get(weapon.id);
      setText(row.value, damage.toLocaleString('pt-BR'));
      row.track.setAttribute('aria-valuemax', String(maxDamage || 1));
      row.track.setAttribute('aria-valuenow', String(damage));
      row.fill.style.width = `${maxDamage > 0 ? Number((damage / maxDamage * 100).toFixed(1)) : 0}%`;
    }
  };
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
  const damageChart = $('damageChart'), damageTotal = $('damageTotal');
  const damageLeader = $('damageLeader'), damageLeaderValue = $('damageLeaderValue');
  const damageEmpty = $('damageEmpty');
  const gameTimeValue = $('gameTimeValue');
  const weaponShop = $('weaponShop'), swapButton = $('weaponSwapButton'), swapStatus = $('weaponSwapStatus');
  const renderDamageMeter = createDamageMeter(
    damageChart, damageTotal, damageLeader, damageLeaderValue, damageEmpty, gameTimeValue);
  let lastDpsUpdate = -Infinity;
  let swapMode = false;

  const onSlotClick = index => {
    const slot = game.state.weaponSlots[index];
    if (swapMode) {
      if (!slot?.weapon) return;
      if (game.actions.rerollWeaponSlot(index)) swapMode = false;
      refresh();
      return;
    }
    if (slot.weapon) game.actions.upgradeWeaponSlot(index);
    else game.actions.buyWeaponSlot(index);
  };
  const slotViews = game.state.weaponSlots.map((_, index) => createSlotView(weaponsElement, index, onSlotClick));
  swapButton.addEventListener('click', () => {
    swapMode = !swapMode;
    refresh();
  });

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
    const bossText = stats.wave > 0 && stats.wave % BOSS.everyWaves === 0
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

  function renderSwapControl(state) {
    const canSwap = state.weaponRerolls > 0 && state.weaponSlots.some(slot => slot.weapon);
    if (!canSwap) swapMode = false;
    swapButton.hidden = !canSwap;
    swapButton.disabled = !canSwap;
    swapButton.setAttribute('aria-pressed', String(swapMode));
    swapButton.setAttribute('aria-label', swapMode
      ? 'Cancelar troca de arma'
      : `Escolher uma arma para trocar. Restam ${state.weaponRerolls} de ${WEAPON_REROLLS} trocas.`);
    setText(swapButton, swapMode ? 'Cancelar troca' : `🔄 Trocar arma (${state.weaponRerolls}/${WEAPON_REROLLS})`);
    setText(swapStatus, swapMode ? 'Modo de troca: clique na arma que deseja substituir.' : '');
    swapStatus.hidden = !swapMode;
    weaponShop.classList.toggle('swap-mode', swapMode);
  }

  // Redesenho completo, chamado quando algo importante muda (state.dirty).
  function refresh() {
    renderHud();
    renderDamageMeter(game.state);
    renderSwapControl(game.state);
    game.state.weaponSlots.forEach((slot, index) =>
      renderSlot(game, showDetails, slotViews[index], slot, swapMode));
    lastDpsUpdate = -Infinity;
  }

  // Chamado a cada quadro: só atualiza o que muda continuamente.
  function tick() {
    const state = game.state;
    renderHud();
    if (Math.abs(state.gameTime - lastDpsUpdate) < DPS_REFRESH_SECONDS) return;
    lastDpsUpdate = state.gameTime;
    renderDamageMeter(state);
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
