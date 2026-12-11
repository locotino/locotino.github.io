// Interface HTML (HUD e loja). Cria os elementos UMA vez e só atualiza textos/estados,
// em vez de recriar tudo a cada morte (o que podia perder cliques em botões).
import {
  BOSS, ENEMY, MAX_LIVE_TARGETS, PASSIVE, WEAPON_REROLLS, WEAPON_SLOT_PRICE, WEAPON_SLOT_UPGRADE_MAX_LEVEL,
  FIRE_REPEAT_HIT_DAMAGE_BASE, FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL,
  ARROW_POISON_BASE_MAX_HP_PERCENT, ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL,
  ARROW_POISON_DURATION_SECONDS, ARROW_POISON_TICK_INTERVAL_SECONDS, FIREBALL, WAVE_ATTACK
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
  raio: level => `Explosão: ${Math.round(FIREBALL.splashPercent * 100)}% do tiro num raio de ${FIREBALL.splashRadius}px · ` +
    `Fogo: ${Math.round((FIREBALL.burnPercent + level * FIREBALL.burnPercentPerLevel) * 100)}% do tiro por segundo ` +
    `durante ${FIREBALL.burnSeconds}s (não acumula, só renova)`,
  onda: level => `Arco: ${Math.round(WAVE_ATTACK.baseArcDegrees + (360 - WAVE_ATTACK.baseArcDegrees) * Math.min(1, level / WEAPON_SLOT_UPGRADE_MAX_LEVEL))}°`,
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

// options.details = true mostra os números de apoio (dano, cadência, efeitos). Sem isso, o
// cartão fica limpo para o jogador: nome, nível, DPS e o botão. O painel DEV liga os detalhes.
export function createGameUI(game, { details = false } = {}) {
  const $ = id => document.getElementById(id);
  const levelElement = $('towerLevel'), towerDamageElement = $('towerDamage'), xpTextElement = $('xpText');
  const xpBar = $('xpBar'), xpFill = $('xpFill');
  const goldElement = $('gold'), rewardElement = $('reward'), statElement = $('stat'), weaponsElement = $('weapons');
  let lastDpsUpdate = -Infinity;

  function createSlotView(index) {
    const root = document.createElement('article');
    root.className = 'weapon weapon-slot';
    const title = document.createElement('b');
    const dps = document.createElement('span');
    const details = document.createElement('div');
    const desc = document.createElement('span');
    const bonus = document.createElement('span');
    const special = document.createElement('span');
    const hint = document.createElement('span');
    // Botão de troca: fica dentro do cartão, mas o clique dele NÃO pode melhorar a arma.
    const reroll = document.createElement('button');
    reroll.type = 'button';
    reroll.className = 'slot-reroll';
    details.className = 'weapon-details';
    details.hidden = true; // só abre no hover, no toque ou no modo DEV
    special.className = 'weapon-special-stat';
    dps.className = 'weapon-damage';
    hint.className = 'slot-hint'; // texto de ação (comprar/melhorar), sem botão
    // O cartão inteiro é o alvo do clique: compra o espaço vazio ou melhora a arma.
    root.addEventListener('click', () => {
      const slot = game.state.weaponSlots[index];
      if (slot.weapon) game.actions.upgradeWeaponSlot(index);
      else game.actions.buyWeaponSlot(index);
    });
    reroll.addEventListener('click', event => {
      event.stopPropagation(); // trocar não é melhorar
      game.actions.rerollWeaponSlot(index);
    });
    // Acessibilidade: o cartão é acionável, então responde a Enter/Espaço como um botão.
    root.tabIndex = 0;
    root.setAttribute('role', 'button');
    root.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      root.click();
    });
    details.append(desc, bonus, special);
    root.append(title, dps, hint, reroll, details);
    weaponsElement.appendChild(root);
    return { root, title, dps, hint, reroll, details, desc, bonus, special };
  }

  const slotViews = game.state.weaponSlots.map((_, index) => createSlotView(index));

  function renderSlot(view, slot) {
    const { gold } = game.state.stats;
    const weapon = slot.weapon;
    view.root.classList.toggle('locked', !weapon);
    view.root.classList.toggle('passive', Boolean(weapon?.passive));
    view.dps.hidden = !weapon;
    // Estados que dão a cor do cartão: pode comprar, pode melhorar, ou já está no máximo.
    const maxed = Boolean(weapon) && slot.level >= WEAPON_SLOT_UPGRADE_MAX_LEVEL;
    const cost = weapon ? slotUpgradeCost(slot.level) : WEAPON_SLOT_PRICE;
    const affordable = !maxed && gold >= cost;
    view.root.classList.toggle('ready', affordable);
    view.root.classList.toggle('maxed', maxed);
    view.root.setAttribute('aria-disabled', String(!affordable));
    // O modo DEV mostra tudo sempre; para o jogador o cartão fica compacto e abre no hover.
    // Espaço vazio é a exceção: o botão de COMPRAR é o cartão inteiro, então fica sempre visível
    // (esconder os detalhes escondia o botão e a loja ficava sem como comprar).
    view.details.hidden = Boolean(weapon) && !details;

    // Trocas da partida: o botão só existe quando há arma para trocar e sobra troca.
    // Acabaram as trocas -> o botão desaparece de vez (espaço vazio também não mostra).
    const rerollsLeft = game.state.weaponRerolls;
    const canReroll = Boolean(weapon) && rerollsLeft > 0;
    view.reroll.hidden = !canReroll;
    // Com as trocas esgotadas, o cartão não deixa espaço reservado para o botão.
    view.root.classList.toggle('no-rerolls', rerollsLeft <= 0);
    if (canReroll) {
      setText(view.reroll, `🔄 Trocar arma (${rerollsLeft}/${WEAPON_REROLLS})`);
      view.reroll.title = `Roda outra arma no lugar desta. Restam ${rerollsLeft} de ${WEAPON_REROLLS} trocas nesta partida.`;
      view.reroll.setAttribute('aria-label',
        `Trocar ${weapon.nome} por outra arma. Restam ${rerollsLeft} de ${WEAPON_REROLLS} trocas.`);
    }

    if (!weapon) {
      setText(view.title, 'Espaço vazio');
      setText(view.desc, 'Arma aleatória ainda não obtida');
      setText(view.hint, `Comprar · R$ ${WEAPON_SLOT_PRICE}`);
      view.desc.hidden = true; // no cartão compacto o texto de compra já explica
      return;
    }
    view.desc.hidden = false;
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

    // Sem botão: o cartão inteiro melhora. A dica só diz o preço (ou que acabou).
    setText(view.hint, maxed ? 'Nível máximo' : `Melhorar · R$ ${slotUpgradeCost(slot.level)}`);
  }

  function renderHud() {
    const { stats, waveHp } = game.state;
    setText(goldElement, String(Math.floor(stats.gold)));
    // Barra de experiência da torre
    const needed = xpToNextLevel(stats.level);
    const percent = Math.min(100, stats.xp / needed * 100);
    setText(levelElement, String(stats.level));
    // Dano da torre já com o Núcleo (é esse número que todas as armas usam como base).
    // O detalhe "com apoio" fica só no modo DEV.
    const damage = towerDamage(stats.level);
    const withNucleo = Math.round(damage * (1 + passiveBonus(game.state, 'dano')));
    setText(towerDamageElement, withNucleo === damage || !details
      ? `Dano base: ${damage}`
      : `Dano base: ${damage} · com apoio: ${withNucleo}`);
    setText(xpTextElement, `${stats.xp}/${needed} XP`);
    const width = `${percent.toFixed(1)}%`;
    if (xpFill.style.width !== width) {
      xpFill.style.width = width;
      xpBar.setAttribute('aria-valuenow', String(Math.round(percent)));
    }
    const growthText = `Vida do alvo: ${waveHp} (+${Math.round(ENEMY.hpGrowthLinearPerWave * 100)}% e ` +
      `×${(1 + ENEMY.hpGrowthPerWave).toFixed(2)} por onda)`;
    // Onda de chefe: o jogador vê antes de o chefe nascer.
    const nextBoss = BOSS.everyWaves - (stats.wave % BOSS.everyWaves);
    const bossText = stats.wave % BOSS.everyWaves === 0
      ? ' · ONDA DE CHEFE'
      : ` · Chefe em ${nextBoss} onda${nextBoss > 1 ? 's' : ''}`;
    setText(rewardElement, `Recompensa por alvo: R$ ${moneyPerKill(game.state)}${bossText}`);
    setText(statElement,
      `Onda: ${stats.wave} · Tempo: ${formatWaveTime(stats.waveTimeRemaining)} · ` +
      `Alvos vivos: ${stats.aliveTargets}/${MAX_LIVE_TARGETS} · Alvos destruídos: ${stats.kills}` +
      (game.state.weaponRerolls > 0
        ? ` · Trocas de arma: ${game.state.weaponRerolls}/${WEAPON_REROLLS}`
        : '') +
      (details ? ` · ${growthText}` : ''));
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
      if (!slot.weapon) return;
      // Passivas não causam dano: DPS zero só confundiria. Para o jogador, o cartão da passiva
      // fica sem essa linha; no modo DEV ela aparece para deixar claro que não atira.
      const view = slotViews[index];
      const showDps = details || !slot.weapon.passive;
      view.dps.hidden = !showDps;
      if (showDps) setText(view.dps, `DPS (5s): ${weaponDps(state, slot.weapon).toFixed(1)}`);
    });
  }

  return { refresh, tick };
}
