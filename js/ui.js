<<<<<<< HEAD
export function createGameUI({
  weapons, upgrades, stats, target, incomePerSecond, growth, armor, armorLv, talentsUI
}) {
  // Elementos fixos da loja e do HUD.
  const shop = document.getElementById('shop');
  const goldElement = document.getElementById('gold');
  const weaponsElement = document.getElementById('weapons');

  // Cria os cartões de armas; o conteúdo é atualizado em renderWeapons.
  weapons.forEach(weapon => {
    const element = document.createElement('div');
    element.className = 'weapon';
    weapon.el = element;
    weaponsElement.appendChild(element);
  });

  // Mostra armas disponíveis e seus DPS.
  function renderWeapons() {
    weapons.forEach(weapon => {
      weapon.el.classList.toggle('locked', !weapon.on);
      weapon.el.innerHTML = `<b>${weapon.nome}</b><span>${weapon.on ? weapon.desc : `Bloqueada · ${stats.kills}/${weapon.unlock} alvos destruídos`}</span><span class="weapon-damage" id="damage-${weapon.id}">DPS: 0</span>`;
    });
  }

  // Calcula o preço crescente de cada melhoria.
  function upgradeCost(upgrade) {
    return Math.ceil(upgrade.base * Math.pow(upgrade.mult, upgrade.n));
  }

  function affordableUpgradeLevels(upgrade) {
    let essence = stats.gold;
    let levels = 0;
    let cost = upgradeCost(upgrade);
    while (essence >= cost) {
      essence -= cost;
      levels++;
      cost = Math.ceil(upgrade.base * Math.pow(upgrade.mult, upgrade.n + levels));
    }
    return levels;
  }

  function updateUpgradeButtons(upgrade) {
    upgrade.button.disabled = stats.gold < upgradeCost(upgrade);
    const levels = affordableUpgradeLevels(upgrade);
    upgrade.maxButton.disabled = levels === 0;
    upgrade.maxButton.textContent = `Comprar máximo${levels ? ` (${levels})` : ''}`;
  }

  // Atualiza preço, nível e disponibilidade dos botões de upgrade.
  function renderUpgrades() {
    // Compra a melhoria quando há essência suficiente.
    upgrades.forEach(upgrade => {
      const cost = upgradeCost(upgrade);
      upgrade.button.innerHTML = `<b>${upgrade.nome} (nível ${upgrade.n})</b><span>${upgrade.desc()} · custo ${cost}</span>`;
      updateUpgradeButtons(upgrade);
    });
  }

  upgrades.forEach(upgrade => {
    const card = document.createElement('div');
    card.className = 'upgrade-card';

    const button = document.createElement('button');
    button.className = 'upgrade-buy';
    const maxButton = document.createElement('button');
    maxButton.className = 'upgrade-buy-max';

    function buy(levels) {
      const affordableLevels = affordableUpgradeLevels(upgrade);
      const count = Math.min(levels, affordableLevels);
      for (let i = 0; i < count; i++) {
        stats.gold -= upgradeCost(upgrade);
        upgrade.n++;
        upgrade.apply();
      }
      if (count) refresh();
    }

    button.onclick = () => buy(1);
    maxButton.onclick = () => buy(affordableUpgradeLevels(upgrade));
    upgrade.button = button;
    upgrade.maxButton = maxButton;
    card.append(button, maxButton);
    shop.appendChild(card);
  });

  // Calcula o dano recente de cada arma em uma janela de cinco segundos.
  function updateWeaponStats(gameTime) {
    const windowSeconds = Math.min(5, Math.max(gameTime, 0.1));
    weapons.forEach(weapon => {
      weapon.damageLog = weapon.damageLog.filter(hit => gameTime - hit.time <= 5);
      const recentDamage = weapon.damageLog.reduce((sum, hit) => sum + hit.damage, 0);
      const element = document.getElementById(`damage-${weapon.id}`);
      if (element) element.textContent = ` DPS (5s): ${(recentDamage / windowSeconds).toFixed(1)}`;
    });
  }

  // Atualiza os dados completos após mudanças importantes no jogo.
  function refresh() {
    document.getElementById('income').textContent =
      `Ganho: +${incomePerSecond().toFixed(2)} essência/s`;
    document.getElementById('stat').textContent =
      `Alvos destruídos: ${stats.kills} · Vida do alvo: ${target.maxHp} (+${Math.round((growth() - 1) * 100)}% a cada morte) · Armadura: ${Math.round(armor() * 100)}% (nível ${armorLv()})`;
    renderWeapons();
    talentsUI();
    goldElement.textContent = Math.floor(stats.gold);
    renderUpgrades();
  }

  // Atualiza valores que mudam continuamente durante a partida.
  function updateLive(gameTime) {
    goldElement.textContent = Math.floor(stats.gold);
    upgrades.forEach(upgrade => {
      updateUpgradeButtons(upgrade);
    });
    document.getElementById('income').textContent =
      `Ganho: +${incomePerSecond().toFixed(2)} essência/s`;
    updateWeaponStats(gameTime);
  }

  return { refresh, updateLive };
}
=======
export function createGameUI({
  weapons, upgrades, stats, target, incomePerSecond, growth, armor, armorLv, talentsUI
}) {
  // Elementos fixos da loja e do HUD.
  const shop = document.getElementById('shop');
  const goldElement = document.getElementById('gold');
  const weaponsElement = document.getElementById('weapons');

  // Cria os cartões de armas; o conteúdo é atualizado em renderWeapons.
  weapons.forEach(weapon => {
    const element = document.createElement('div');
    element.className = 'weapon';
    weapon.el = element;
    weaponsElement.appendChild(element);
  });

  // Mostra armas disponíveis e seus DPS.
  function renderWeapons() {
    weapons.forEach(weapon => {
      weapon.el.classList.toggle('locked', !weapon.on);
      weapon.el.innerHTML = `<b>${weapon.nome}</b><span>${weapon.on ? weapon.desc : `Bloqueada · ${stats.kills}/${weapon.unlock} alvos destruídos`}</span><span class="weapon-damage" id="damage-${weapon.id}">DPS: 0</span>`;
    });
  }

  // Calcula o preço crescente de cada melhoria.
  function upgradeCost(upgrade) {
    return Math.ceil(upgrade.base * Math.pow(upgrade.mult, upgrade.n));
  }

  function affordableUpgradeLevels(upgrade) {
    let essence = stats.gold;
    let levels = 0;
    let cost = upgradeCost(upgrade);
    while (essence >= cost) {
      essence -= cost;
      levels++;
      cost = Math.ceil(upgrade.base * Math.pow(upgrade.mult, upgrade.n + levels));
    }
    return levels;
  }

  function updateUpgradeButtons(upgrade) {
    upgrade.button.disabled = stats.gold < upgradeCost(upgrade);
    const levels = affordableUpgradeLevels(upgrade);
    upgrade.maxButton.disabled = levels === 0;
    upgrade.maxButton.textContent = `Comprar máximo${levels ? ` (${levels})` : ''}`;
  }

  // Atualiza preço, nível e disponibilidade dos botões de upgrade.
  function renderUpgrades() {
    // Compra a melhoria quando há essência suficiente.
    upgrades.forEach(upgrade => {
      const cost = upgradeCost(upgrade);
      upgrade.button.innerHTML = `<b>${upgrade.nome} (nível ${upgrade.n})</b><span>${upgrade.desc()} · custo ${cost}</span>`;
      updateUpgradeButtons(upgrade);
    });
  }

  upgrades.forEach(upgrade => {
    const card = document.createElement('div');
    card.className = 'upgrade-card';

    const button = document.createElement('button');
    button.className = 'upgrade-buy';
    const maxButton = document.createElement('button');
    maxButton.className = 'upgrade-buy-max';

    function buy(levels) {
      const affordableLevels = affordableUpgradeLevels(upgrade);
      const count = Math.min(levels, affordableLevels);
      for (let i = 0; i < count; i++) {
        stats.gold -= upgradeCost(upgrade);
        upgrade.n++;
        upgrade.apply();
      }
      if (count) refresh();
    }

    button.onclick = () => buy(1);
    maxButton.onclick = () => buy(affordableUpgradeLevels(upgrade));
    upgrade.button = button;
    upgrade.maxButton = maxButton;
    card.append(button, maxButton);
    shop.appendChild(card);
  });

  // Calcula o dano recente de cada arma em uma janela de cinco segundos.
  function updateWeaponStats(gameTime) {
    const windowSeconds = Math.min(5, Math.max(gameTime, 0.1));
    weapons.forEach(weapon => {
      weapon.damageLog = weapon.damageLog.filter(hit => gameTime - hit.time <= 5);
      const recentDamage = weapon.damageLog.reduce((sum, hit) => sum + hit.damage, 0);
      const element = document.getElementById(`damage-${weapon.id}`);
      if (element) element.textContent = ` DPS (5s): ${(recentDamage / windowSeconds).toFixed(1)}`;
    });
  }

  // Atualiza os dados completos após mudanças importantes no jogo.
  function refresh() {
    document.getElementById('income').textContent =
      `Ganho: +${incomePerSecond().toFixed(2)} essência/s`;
    document.getElementById('stat').textContent =
      `Alvos destruídos: ${stats.kills} · Vida do alvo: ${target.maxHp} (+${Math.round((growth() - 1) * 100)}% a cada morte) · Armadura: ${Math.round(armor() * 100)}% (nível ${armorLv()})`;
    renderWeapons();
    talentsUI();
    goldElement.textContent = Math.floor(stats.gold);
    renderUpgrades();
  }

  // Atualiza valores que mudam continuamente durante a partida.
  function updateLive(gameTime) {
    goldElement.textContent = Math.floor(stats.gold);
    upgrades.forEach(upgrade => {
      updateUpgradeButtons(upgrade);
    });
    document.getElementById('income').textContent =
      `Ganho: +${incomePerSecond().toFixed(2)} essência/s`;
    updateWeaponStats(gameTime);
  }

  return { refresh, updateLive };
}
>>>>>>> 59fd84b1715eede7561e5c24d1bae0535e613464
