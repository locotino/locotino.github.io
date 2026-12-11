// Interface HTML (HUD e loja). Cria os elementos UMA vez e só atualiza textos/estados,
// em vez de recriar tudo a cada morte (o que podia perder cliques em botões).
import {
  ENEMY, MAX_LIVE_TARGETS, PASSIVE, WEAPON_SLOT_PRICE, WEAPON_SLOT_UPGRADE_MAX_LEVEL,
  FIRE_REPEAT_HIT_DAMAGE_BASE, FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL,
  ARROW_POISON_BASE_MAX_HP_PERCENT, ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL,
  ARROW_POISON_DURATION_SECONDS, ARROW_POISON_TICK_INTERVAL_SECONDS
} from './config.js';
import { moneyPerKill, slotUpgradeCost, weaponCooldown, weaponDps, weaponDamage, weaponDamagePercent } from './stats.js';
import { towerDamage, xpToNextLevel } from './progression.js';
import { passiveBonus } from './passives.js';

const DPS_REFRESH_SECONDS = 0.25;

// Linha extra mostrada em cada arma (efeito especial), em função do nível.
const SPECIAL_STATS = {
  flecha: level => `Veneno: +${Math.round((ARROW_POISON_BASE_MAX_HP_PERCENT + level * ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL) * 100)}% da vida máxima por acerto · pulso ${ARROW_POISON_TICK_INTERVAL_SECONDS}s · renova ${ARROW_POISON_DURATION_SECONDS}s`,
  tesla: level => `Alvos por disparo: ${level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL ? 'Todos' : level + 1}`,
  canhao: level => `Marcas por impacto: ${level + 1}`,
  fogo: level => `Dano por acerto consecutivo: +${Math.round((FIRE_REPEAT_HIT_DAMAGE_BASE + level * FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL) * 100)}% por acerto`,
  // Passivas: mostram o bônus total que já estão dando à torre, não um número por tiro.
  mineracao: (level, weapon) => `Ouro por abate: +${Math.round((PASSIVE.ouro + level * weapon.passivePerLevel) * 100)}%`,
  nucleo: (level, weapon) => `Dano da torre: +${Math.round((PASSIVE.dano + level * weapon.passivePerLevel) * 100)}%`,
  ventilador: (level, weapon) => `Cadência das armas: +${Math.round((PASSIVE.cadencia + level * weapon.passivePerLevel) * 100)}%`
};

// Uma passiva pode estar equipada em mais de um espaço; o bônus mostrado é o total.
const PASSIVE_EFFECT_LABEL = { ouro: 'ouro', dano: 'dano', cadencia: 'cadência' };

const formatWaveTime = seconds => {
  const remaining = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
};

const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };

export function createGameUI(game) {
  const $ = id => document.getElementById(id);
  const levelElement = $('towerLevel'), towerDamageElement = $('towerDamage'), xpTextElement = $('xpText');
  const xpBar = $('xpBar'), xpFill = $('xpFill');
  const goldElement = $('gold'), rewardElement = $('reward'), statElement = $('stat'), weaponsElement = $('weapons');
  let lastDpsUpdate = -Infinity;

  function createSlotView(index) {
    const root = document.createElement('div');
    root.className = 'weapon weapon-slot';
    const title = document.createElement('b');
    const desc = document.createElement('span');
    const bonus = document.createElement('span');
    const special = document.createElement('span');
    const dps = document.createElement('span');
    const button = document.createElement('button');
    special.className = 'weapon-special-stat';
    dps.className = 'weapon-damage';
    button.type = 'button';
    button.className = 'slot-action';
    // O mesmo botão compra (espaço vazio) ou melhora (espaço com arma).
    button.addEventListener('click', () => {
      const slot = game.state.weaponSlots[index];
      if (slot.weapon) game.actions.upgradeWeaponSlot(index);
      else game.actions.buyWeaponSlot(index);
    });
    root.append(title, desc, bonus, special, dps, button);
    weaponsElement.appendChild(root);
    return { root, title, desc, bonus, special, dps, button };
  }

  const slotViews = game.state.weaponSlots.map((_, index) => createSlotView(index));

  function renderSlot(view, slot) {
    const { gold } = game.state.stats;
    const weapon = slot.weapon;
    view.root.classList.toggle('locked', !weapon);
    view.bonus.hidden = view.special.hidden = view.dps.hidden = !weapon;

    if (!weapon) {
      setText(view.title, 'Espaço vazio');
      setText(view.desc, 'Arma aleatória ainda não obtida');
      setText(view.button, `Comprar · R$ ${WEAPON_SLOT_PRICE}`);
      view.button.disabled = gold < WEAPON_SLOT_PRICE;
      return;
    }
    const maxed = slot.level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL;
    const specialText = SPECIAL_STATS[weapon.id]?.(slot.level, weapon) ?? '';
    setText(view.title, `${weapon.nome} · nível ${slot.level}/${WEAPON_SLOT_UPGRADE_MAX_LEVEL}`);
    setText(view.desc, weapon.desc);
    if (weapon.passive) {
      // Passiva: não tem dano nem cadência própria; mostra o total que ela já dá à torre.
      const total = passiveBonus(game.state, weapon.effect);
      setText(view.bonus, `Não atira · Apoio: +${Math.round(total * 100)}% de ${PASSIVE_EFFECT_LABEL[weapon.effect]} na torre`);
    } else {
      const shotsPerSecond = 1 / weaponCooldown(game.state, weapon);
      setText(view.bonus, `Dano: ${Math.round(weaponDamagePercent(weapon))}% da torre = ${weaponDamage(game.state, weapon)} · ${shotsPerSecond.toFixed(2)} tiros/s`);
    }
    setText(view.special, specialText);
    view.special.hidden = !specialText;
    setText(view.button, maxed ? 'Nível máximo' : `Melhorar · R$ ${slotUpgradeCost(slot.level)}`);
    view.button.disabled = maxed || gold < slotUpgradeCost(slot.level);
  }

  function renderHud() {
    const { stats, waveHp } = game.state;
    setText(goldElement, String(Math.floor(stats.gold)));
    // Barra de experiência da torre
    const needed = xpToNextLevel(stats.level);
    const percent = Math.min(100, stats.xp / needed * 100);
    setText(levelElement, String(stats.level));
    // Dano da torre já com o Núcleo: é esse número que todas as armas usam como base.
    const damage = towerDamage(stats.level);
    const withNucleo = Math.round(damage * (1 + passiveBonus(game.state, 'dano')));
    setText(towerDamageElement, withNucleo === damage
      ? `Dano base: ${damage}`
      : `Dano base: ${damage} · com apoio: ${withNucleo}`);
    setText(xpTextElement, `${stats.xp}/${needed} XP`);
    const width = `${percent.toFixed(1)}%`;
    if (xpFill.style.width !== width) {
      xpFill.style.width = width;
      xpBar.setAttribute('aria-valuenow', String(Math.round(percent)));
    }
    setText(rewardElement, `Recompensa por alvo: R$ ${moneyPerKill(game.state)}`);
    setText(statElement,
      `Onda: ${stats.wave} · Tempo: ${formatWaveTime(stats.waveTimeRemaining)} · ` +
      `Alvos vivos: ${stats.aliveTargets}/${MAX_LIVE_TARGETS} · Alvos destruídos: ${stats.kills} · ` +
      `Vida do alvo: ${waveHp} (+${Math.round(ENEMY.hpGrowthLinearPerWave * 100)}% e ` +
      `×${(1 + ENEMY.hpGrowthPerWave).toFixed(2)} por onda)`);
  }

  // Redesenho completo, chamado quando algo importante muda (state.dirty).
  function refresh() {
    renderHud();
    game.state.weaponSlots.forEach((slot, index) => renderSlot(slotViews[index], slot));
    lastDpsUpdate = -Infinity;
  }

  // Chamado a cada quadro: só atualiza o que muda continuamente.
  function tick() {
    const state = game.state;
    renderHud();
    if (Math.abs(state.gameTime - lastDpsUpdate) < DPS_REFRESH_SECONDS) return;
    lastDpsUpdate = state.gameTime;
    state.weaponSlots.forEach((slot, index) => {
      if (slot.weapon) setText(slotViews[index].dps, `DPS (5s): ${weaponDps(state, slot.weapon).toFixed(1)}`);
    });
  }

  return { refresh, tick };
}
