<<<<<<< HEAD
import { STATS_INICIAIS, UNLOCK, WEAPONS } from './config.js';

const P = { points: 0, unlocked: false, remakes: 0, nodes: {} };
try {
  Object.assign(P, JSON.parse(localStorage.getItem('stacktower_v2') || '{}'));
} catch (error) {}

const save = () => {
  try {
    localStorage.setItem('stacktower_v2', JSON.stringify(P));
  } catch (error) {}
};

// Definição: id, posição no SVG, raridade, pré-requisito, ícone, nome,
// descrição, bônus, cor e custo individual em pontos.
const nd = (id, x, y, t, from, ic, nome, desc, st, col, cost) => ({
  id, x, y, t, from, ic, nome, desc, st, col,
  cost
});

// Efeitos da torre. Edite o bônus em "st" e mantenha "desc" coerente.
const TOWER_TREE = [
  nd('d1',400,236,'s','c','⚔️','Dano I','+10% de dano em todas as armas',{dmg:.1},'--target',1),
  nd('d2',400,172,'s','d1','⚔️','Dano II','+10% de dano em todas as armas',{dmg:.1},'--target',1),
  nd('d3',400,98,'n','d2','⚔️','Força Bruta','+30% de dano em todas as armas',{dmg:.3},'--target',2),
  nd('r1',462,300,'s','c','⚡','Ritmo I','+8% de cadência em todas as armas',{rate:.08},'--shot',1),
  nd('r2',526,300,'s','r1','⚡','Ritmo II','+8% de cadência em todas as armas',{rate:.08},'--shot',1),
  nd('r3',594,300,'n','r2','⚡','Frenesi','+25% de cadência em todas as armas',{rate:.25},'--shot',2),
  nd('e1',400,364,'s','c','💰','Essência I','+15% de essência por segundo',{gold:.15},'--ok',1),
  nd('e2',400,428,'s','e1','💰','Essência II','+15% de essência por segundo',{gold:.15},'--ok',1),
  nd('e3',400,498,'n','e2','💰','Prosperidade','+40% de essência por segundo',{gold:.4},'--ok',2),
  nd('e4',336,456,'s','e2','🏦','Reserva','Cada Remake começa com +50 de essência',{start:50},'--ok',1),
  nd('e5',270,490,'k','e4','🏦','Cofre','Cada Remake começa com +300 de essência',{start:300},'--ok',3)
];

// Efeitos específicos das armas. As chaves em "st" precisam ser tratadas
// pela lógica do jogo (game.js); T(key) soma os bônus dos talentos comprados.
// Percentuais são frações: 0.2 = 20%. Valores multi_* e fire_* ativam habilidades.
const WEAPON_TREE = [
  nd('w1',340,300,'s','c','📜','Treino I','Armas liberam com 8% menos mortes',{unlock:.08},'--magic',1),
  nd('w2',274,300,'s','w1','📜','Treino II','Armas liberam com 8% menos mortes',{unlock:.08},'--magic',1),
  nd('w3',206,300,'n','w2','📜','Arsenal','Armas liberam com 20% menos mortes',{unlock:.2},'--magic',2),
  nd('dx1',336,236,'s','c','🏹','Flecha Afiada','+20% de dano da flecha',{dmg_flecha:.2},'--target',1),
  nd('dx2',270,172,'k','dx1','🏹','Flecha Dupla','A flecha atira 2 por vez (dobra o dano)',{multi_flecha:1},'--target',3),
  nd('rf1',462,300,'s','c','🔫','Gatilho Leve','+20% de cadência da arma de fogo',{rate_fogo:.2},'--shot',1),
  nd('rf2',526,300,'k','rf1','🌩️','Rajada Eletrizante','A cada 10 tiros da arma de fogo, dispara um raio extra',{electric_burst_fogo:1},'--magic',3),
  nd('dl1',464,236,'s','c','💣','Pólvora Extra','+20% de dano do canhão',{dmg_canhao:.2},'--target',1),
  nd('dl2',530,172,'k','dl1','💣','Canhão Pesado','O canhão causa o dobro de dano',{dmg_canhao:1},'--target',3),
  nd('dl3',594,108,'k','dl2','🔥','Canhão Flamejante','Queima por 3 s (+10% do dano/s)',{fire_canhao:1},'--target',3),
  nd('ro1',462,364,'s','c','🌩️','Condutor','+20% de cadência do raio',{rate_raio:.2},'--shot',1),
  nd('ro2',526,428,'k','ro1','🌩️','Tempestade','O raio atira 2 por vez',{multi_raio:1},'--shot',3),
  nd('wb1',338,364,'s','c','🪃','Arremesso Forte','+20% de dano do bumerangue',{dmg_bume:.2},'--magic',1),
  nd('wb2',274,428,'k','wb1','🪃','Bumerangue Duplo','Lança 2 bumerangues por vez',{multi_bume:1},'--magic',3)
];

export function createTalentTree({ upgrades, onRemake, refreshUI }) {
  const allNodes = [...TOWER_TREE, ...WEAPON_TREE];
  const T = key =>
    allNodes.reduce((total, node) => total + (P.nodes[node.id] ? node.st[key] || 0 : 0), 0);
  let selected = null;
  let lastNodeClick = { id: null, time: 0 };
  let selectedTree = 'tower';
  let confirmingRemake = false;

  const overlay = document.getElementById('talentOverlay');
  const svg = document.getElementById('tree');
  const info = document.getElementById('tinfo');
  const buyButton = document.getElementById('tbuy');
  const remakeButton = document.getElementById('rdo');
  const pointsLabel = document.getElementById('tpts');
  const towerTab = document.getElementById('towerTreeTab');
  const weaponTab = document.getElementById('weaponTreeTab');
  const byId = { c: { x: 400, y: 300 } };
  allNodes.forEach(node => { byId[node.id] = node; });
  const owned = id => id === 'c' || !!P.nodes[id];
  const available = node => !P.nodes[node.id] && owned(node.from);

  function applyUnlocks(reset) {
    WEAPONS.forEach((weapon, index) => {
      weapon.unlock = Math.round(UNLOCK[index] * (1 - T('unlock')));
      if (reset) {
        weapon.on = false;
        weapon.cool = 0;
        weapon.angle = 0;
      }
      if (!weapon.on && STATS_INICIAIS.kills >= weapon.unlock) {
        weapon.on = true;
        weapon.cool = 0;
        weapon.angle = WEAPONS[0].angle;
      }
    });
  }

  function updateTreeUI() {
    const points = Math.floor(STATS_INICIAIS.kills / 10);
    pointsLabel.textContent = `Pontos: ${P.points} · Remakes feitos: ${P.remakes}`;
    remakeButton.textContent = confirmingRemake
      ? `Confirmar: reiniciar e ganhar ${points} pontos`
      : `Fazer Remake (+${points} pontos)`;
    remakeButton.disabled = points < 1;

    const activeTree = selectedTree === 'tower' ? TOWER_TREE : WEAPON_TREE;
    towerTab.classList.toggle('active', selectedTree === 'tower');
    towerTab.setAttribute('aria-selected', String(selectedTree === 'tower'));
    weaponTab.classList.toggle('active', selectedTree === 'weapons');
    weaponTab.setAttribute('aria-selected', String(selectedTree === 'weapons'));

    let markup = '';
    activeTree.forEach(node => {
      const parent = byId[node.from];
      markup += `<line class="tl${owned(node.id) ? ' on' : ''}" x1="${parent.x}" y1="${parent.y}" x2="${node.x}" y2="${node.y}" style="--c:var(${node.col})"/>`;
    });
    activeTree.forEach(node => {
      const radius = { s: 14, n: 20, k: 26 }[node.t];
      const state = owned(node.id) ? 'own' : available(node) ? 'av' : 'lock';
      markup += `<g class="tn ${state}${selected === node.id ? ' sel' : ''}" data-id="${node.id}" tabindex="0" role="button" aria-label="${node.nome}" style="--c:var(${node.col})"><circle cx="${node.x}" cy="${node.y}" r="${radius}"/><text x="${node.x}" y="${node.y}" font-size="${radius * 1.05}">${node.ic}</text></g>`;
    });
    const rootIcon = selectedTree === 'tower' ? '🏰' : '⚔️';
    markup += `<g class="tn own" style="--c:var(--ink)"><circle cx="400" cy="300" r="24"/><text x="400" y="300" font-size="24">${rootIcon}</text></g>`;
    svg.innerHTML = markup;

    const node = activeTree.find(item => item.id === selected);
    if (!node) {
      info.textContent = 'Toque em um nó para ver os detalhes.';
      buyButton.hidden = true;
      return;
    }

    const hasNode = owned(node.id);
    const canBuy = available(node);
    // Se adicionar uma raridade, atualize também este mapa de nomes.
    info.innerHTML = `<b>${node.ic} ${node.nome}</b> · ${{s:'Comum',n:'Notável',k:'Chave'}[node.t]}<br>${node.desc}<br><small>${hasNode ? 'Já adquirido' : canBuy ? 'Custo: ' + node.cost + ' pts' : 'Compre um nó vizinho antes'}</small>`;
    buyButton.hidden = hasNode || !canBuy;
    buyButton.disabled = P.points < node.cost;
    buyButton.textContent = `Comprar (${node.cost} pts)`;
  }

  function talentsUI() {
    const openButton = document.getElementById('openTalents');
    openButton.disabled = !P.unlocked;
    openButton.querySelector('span').textContent = P.unlocked
      ? `Remake · ${P.points} pontos`
      : `Libera com ${Math.min(STATS_INICIAIS.kills, 50)}/50 alvos`;
    if (overlay.style.display === 'flex') updateTreeUI();
  }

  function unlockTalentTree() {
    if (P.unlocked || STATS_INICIAIS.kills < 50) return false;
    P.unlocked = true;
    save();
    return true;
  }

  function remake() {
    const points = Math.floor(STATS_INICIAIS.kills / 10);
    if (points < 1) return;
    P.points += points;
    P.remakes++;
    save();
    STATS_INICIAIS.gold = T('start');
    STATS_INICIAIS.dmg = 10;
    STATS_INICIAIS.rate = 1.0;
    STATS_INICIAIS.kills = 0;
    upgrades.forEach(upgrade => { upgrade.n = 0; });
    confirmingRemake = false;
    onRemake();
    applyUnlocks(true);
    refreshUI();
  }

  function getNode(id) {
    const activeTree = selectedTree === 'tower' ? TOWER_TREE : WEAPON_TREE;
    return activeTree.find(node => node.id === id);
  }

  function buyNode(node) {
    if (!node || !available(node) || P.points < node.cost) return false;
    P.points -= node.cost;
    P.nodes[node.id] = 1;
    save();
    applyUnlocks(false);
    refreshUI();
    return true;
  }

  document.getElementById('openTalents').addEventListener('click', () => {
    overlay.style.display = 'flex';
    confirmingRemake = false;
    updateTreeUI();
  });
  document.getElementById('newGame').addEventListener('click', () => {
    const confirmed = window.confirm(
      'Começar um novo jogo? Isso apagará os pontos de Remake e todos os talentos comprados.'
    );
    if (!confirmed) return;
    localStorage.removeItem('stacktower_v2');
    window.location.reload();
  });
  document.getElementById('closeTalents').addEventListener('click', () => {
    overlay.style.display = 'none';
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) overlay.style.display = 'none';
  });
  towerTab.addEventListener('click', () => {
    selectedTree = 'tower';
    selected = null;
    lastNodeClick = { id: null, time: 0 };
    updateTreeUI();
  });
  weaponTab.addEventListener('click', () => {
    selectedTree = 'weapons';
    selected = null;
    lastNodeClick = { id: null, time: 0 };
    updateTreeUI();
  });
  svg.onclick = event => {
    const element = event.target.closest('.tn[data-id]');
    if (!element) return;
    const id = element.dataset.id;
    const now = performance.now();
    const doubleClick = lastNodeClick.id === id && now - lastNodeClick.time < 450;
    selected = id;
    lastNodeClick = doubleClick ? { id: null, time: 0 } : { id, time: now };
    if (!doubleClick || !buyNode(getNode(id))) updateTreeUI();
  };
  svg.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      const node = event.target.closest('.tn[data-id]');
      if (node) {
        event.preventDefault();
        selected = node.dataset.id;
        updateTreeUI();
      }
    }
  };
  buyButton.onclick = () => buyNode(getNode(selected));
  remakeButton.onclick = () => {
    if (!confirmingRemake) {
      confirmingRemake = true;
      updateTreeUI();
      return;
    }
    remake();
  };

  return { T, applyUnlocks, talentsUI, unlockTalentTree };
}
=======
import { STATS_INICIAIS, UNLOCK, WEAPONS } from './config.js';

const P = { points: 0, unlocked: false, remakes: 0, nodes: {} };
try {
  Object.assign(P, JSON.parse(localStorage.getItem('stacktower_v2') || '{}'));
} catch (error) {}

const save = () => {
  try {
    localStorage.setItem('stacktower_v2', JSON.stringify(P));
  } catch (error) {}
};

// Definição: id, posição no SVG, raridade, pré-requisito, ícone, nome,
// descrição, bônus, cor e custo individual em pontos.
const nd = (id, x, y, t, from, ic, nome, desc, st, col, cost) => ({
  id, x, y, t, from, ic, nome, desc, st, col,
  cost
});

// Efeitos da torre. Edite o bônus em "st" e mantenha "desc" coerente.
const TOWER_TREE = [
  nd('d1',400,236,'s','c','⚔️','Dano I','+10% de dano em todas as armas',{dmg:.1},'--target',1),
  nd('d2',400,172,'s','d1','⚔️','Dano II','+10% de dano em todas as armas',{dmg:.1},'--target',1),
  nd('d3',400,98,'n','d2','⚔️','Força Bruta','+30% de dano em todas as armas',{dmg:.3},'--target',2),
  nd('r1',462,300,'s','c','⚡','Ritmo I','+8% de cadência em todas as armas',{rate:.08},'--shot',1),
  nd('r2',526,300,'s','r1','⚡','Ritmo II','+8% de cadência em todas as armas',{rate:.08},'--shot',1),
  nd('r3',594,300,'n','r2','⚡','Frenesi','+25% de cadência em todas as armas',{rate:.25},'--shot',2),
  nd('e1',400,364,'s','c','💰','Essência I','+15% de essência por segundo',{gold:.15},'--ok',1),
  nd('e2',400,428,'s','e1','💰','Essência II','+15% de essência por segundo',{gold:.15},'--ok',1),
  nd('e3',400,498,'n','e2','💰','Prosperidade','+40% de essência por segundo',{gold:.4},'--ok',2),
  nd('e4',336,456,'s','e2','🏦','Reserva','Cada Remake começa com +50 de essência',{start:50},'--ok',1),
  nd('e5',270,490,'k','e4','🏦','Cofre','Cada Remake começa com +300 de essência',{start:300},'--ok',3)
];

// Efeitos específicos das armas. As chaves em "st" precisam ser tratadas
// pela lógica do jogo (game.js); T(key) soma os bônus dos talentos comprados.
// Percentuais são frações: 0.2 = 20%. Valores multi_* e fire_* ativam habilidades.
const WEAPON_TREE = [
  nd('w1',340,300,'s','c','📜','Treino I','Armas liberam com 8% menos mortes',{unlock:.08},'--magic',1),
  nd('w2',274,300,'s','w1','📜','Treino II','Armas liberam com 8% menos mortes',{unlock:.08},'--magic',1),
  nd('w3',206,300,'n','w2','📜','Arsenal','Armas liberam com 20% menos mortes',{unlock:.2},'--magic',2),
  nd('dx1',336,236,'s','c','🏹','Flecha Afiada','+20% de dano da flecha',{dmg_flecha:.2},'--target',1),
  nd('dx2',270,172,'k','dx1','🏹','Flecha Dupla','A flecha atira 2 por vez (dobra o dano)',{multi_flecha:1},'--target',3),
  nd('rf1',462,300,'s','c','🔫','Gatilho Leve','+20% de cadência da arma de fogo',{rate_fogo:.2},'--shot',1),
  nd('rf2',526,300,'k','rf1','🌩️','Rajada Eletrizante','A cada 10 tiros da arma de fogo, dispara um raio extra',{electric_burst_fogo:1},'--magic',3),
  nd('dl1',464,236,'s','c','💣','Pólvora Extra','+20% de dano do canhão',{dmg_canhao:.2},'--target',1),
  nd('dl2',530,172,'k','dl1','💣','Canhão Pesado','O canhão causa o dobro de dano',{dmg_canhao:1},'--target',3),
  nd('dl3',594,108,'k','dl2','🔥','Canhão Flamejante','Queima por 3 s (+10% do dano/s)',{fire_canhao:1},'--target',3),
  nd('ro1',462,364,'s','c','🌩️','Condutor','+20% de cadência do raio',{rate_raio:.2},'--shot',1),
  nd('ro2',526,428,'k','ro1','🌩️','Tempestade','O raio atira 2 por vez',{multi_raio:1},'--shot',3),
  nd('wb1',338,364,'s','c','🪃','Arremesso Forte','+20% de dano do bumerangue',{dmg_bume:.2},'--magic',1),
  nd('wb2',274,428,'k','wb1','🪃','Bumerangue Duplo','Lança 2 bumerangues por vez',{multi_bume:1},'--magic',3)
];

export function createTalentTree({ upgrades, onRemake, refreshUI }) {
  const allNodes = [...TOWER_TREE, ...WEAPON_TREE];
  const T = key =>
    allNodes.reduce((total, node) => total + (P.nodes[node.id] ? node.st[key] || 0 : 0), 0);
  let selected = null;
  let lastNodeClick = { id: null, time: 0 };
  let selectedTree = 'tower';
  let confirmingRemake = false;

  const overlay = document.getElementById('talentOverlay');
  const svg = document.getElementById('tree');
  const info = document.getElementById('tinfo');
  const buyButton = document.getElementById('tbuy');
  const remakeButton = document.getElementById('rdo');
  const pointsLabel = document.getElementById('tpts');
  const towerTab = document.getElementById('towerTreeTab');
  const weaponTab = document.getElementById('weaponTreeTab');
  const byId = { c: { x: 400, y: 300 } };
  allNodes.forEach(node => { byId[node.id] = node; });
  const owned = id => id === 'c' || !!P.nodes[id];
  const available = node => !P.nodes[node.id] && owned(node.from);

  function applyUnlocks(reset) {
    WEAPONS.forEach((weapon, index) => {
      weapon.unlock = Math.round(UNLOCK[index] * (1 - T('unlock')));
      if (reset) {
        weapon.on = false;
        weapon.cool = 0;
        weapon.angle = 0;
      }
      if (!weapon.on && STATS_INICIAIS.kills >= weapon.unlock) {
        weapon.on = true;
        weapon.cool = 0;
        weapon.angle = WEAPONS[0].angle;
      }
    });
  }

  function updateTreeUI() {
    const points = Math.floor(STATS_INICIAIS.kills / 10);
    pointsLabel.textContent = `Pontos: ${P.points} · Remakes feitos: ${P.remakes}`;
    remakeButton.textContent = confirmingRemake
      ? `Confirmar: reiniciar e ganhar ${points} pontos`
      : `Fazer Remake (+${points} pontos)`;
    remakeButton.disabled = points < 1;

    const activeTree = selectedTree === 'tower' ? TOWER_TREE : WEAPON_TREE;
    towerTab.classList.toggle('active', selectedTree === 'tower');
    towerTab.setAttribute('aria-selected', String(selectedTree === 'tower'));
    weaponTab.classList.toggle('active', selectedTree === 'weapons');
    weaponTab.setAttribute('aria-selected', String(selectedTree === 'weapons'));

    let markup = '';
    activeTree.forEach(node => {
      const parent = byId[node.from];
      markup += `<line class="tl${owned(node.id) ? ' on' : ''}" x1="${parent.x}" y1="${parent.y}" x2="${node.x}" y2="${node.y}" style="--c:var(${node.col})"/>`;
    });
    activeTree.forEach(node => {
      const radius = { s: 14, n: 20, k: 26 }[node.t];
      const state = owned(node.id) ? 'own' : available(node) ? 'av' : 'lock';
      markup += `<g class="tn ${state}${selected === node.id ? ' sel' : ''}" data-id="${node.id}" tabindex="0" role="button" aria-label="${node.nome}" style="--c:var(${node.col})"><circle cx="${node.x}" cy="${node.y}" r="${radius}"/><text x="${node.x}" y="${node.y}" font-size="${radius * 1.05}">${node.ic}</text></g>`;
    });
    const rootIcon = selectedTree === 'tower' ? '🏰' : '⚔️';
    markup += `<g class="tn own" style="--c:var(--ink)"><circle cx="400" cy="300" r="24"/><text x="400" y="300" font-size="24">${rootIcon}</text></g>`;
    svg.innerHTML = markup;

    const node = activeTree.find(item => item.id === selected);
    if (!node) {
      info.textContent = 'Toque em um nó para ver os detalhes.';
      buyButton.hidden = true;
      return;
    }

    const hasNode = owned(node.id);
    const canBuy = available(node);
    // Se adicionar uma raridade, atualize também este mapa de nomes.
    info.innerHTML = `<b>${node.ic} ${node.nome}</b> · ${{s:'Comum',n:'Notável',k:'Chave'}[node.t]}<br>${node.desc}<br><small>${hasNode ? 'Já adquirido' : canBuy ? 'Custo: ' + node.cost + ' pts' : 'Compre um nó vizinho antes'}</small>`;
    buyButton.hidden = hasNode || !canBuy;
    buyButton.disabled = P.points < node.cost;
    buyButton.textContent = `Comprar (${node.cost} pts)`;
  }

  function talentsUI() {
    const openButton = document.getElementById('openTalents');
    openButton.disabled = !P.unlocked;
    openButton.querySelector('span').textContent = P.unlocked
      ? `Remake · ${P.points} pontos`
      : `Libera com ${Math.min(STATS_INICIAIS.kills, 50)}/50 alvos`;
    if (overlay.style.display === 'flex') updateTreeUI();
  }

  function unlockTalentTree() {
    if (P.unlocked || STATS_INICIAIS.kills < 50) return false;
    P.unlocked = true;
    save();
    return true;
  }

  function remake() {
    const points = Math.floor(STATS_INICIAIS.kills / 10);
    if (points < 1) return;
    P.points += points;
    P.remakes++;
    save();
    STATS_INICIAIS.gold = T('start');
    STATS_INICIAIS.dmg = 10;
    STATS_INICIAIS.rate = 1.0;
    STATS_INICIAIS.kills = 0;
    upgrades.forEach(upgrade => { upgrade.n = 0; });
    confirmingRemake = false;
    onRemake();
    applyUnlocks(true);
    refreshUI();
  }

  function getNode(id) {
    const activeTree = selectedTree === 'tower' ? TOWER_TREE : WEAPON_TREE;
    return activeTree.find(node => node.id === id);
  }

  function buyNode(node) {
    if (!node || !available(node) || P.points < node.cost) return false;
    P.points -= node.cost;
    P.nodes[node.id] = 1;
    save();
    applyUnlocks(false);
    refreshUI();
    return true;
  }

  document.getElementById('openTalents').addEventListener('click', () => {
    overlay.style.display = 'flex';
    confirmingRemake = false;
    updateTreeUI();
  });
  document.getElementById('newGame').addEventListener('click', () => {
    const confirmed = window.confirm(
      'Começar um novo jogo? Isso apagará os pontos de Remake e todos os talentos comprados.'
    );
    if (!confirmed) return;
    localStorage.removeItem('stacktower_v2');
    window.location.reload();
  });
  document.getElementById('closeTalents').addEventListener('click', () => {
    overlay.style.display = 'none';
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) overlay.style.display = 'none';
  });
  towerTab.addEventListener('click', () => {
    selectedTree = 'tower';
    selected = null;
    lastNodeClick = { id: null, time: 0 };
    updateTreeUI();
  });
  weaponTab.addEventListener('click', () => {
    selectedTree = 'weapons';
    selected = null;
    lastNodeClick = { id: null, time: 0 };
    updateTreeUI();
  });
  svg.onclick = event => {
    const element = event.target.closest('.tn[data-id]');
    if (!element) return;
    const id = element.dataset.id;
    const now = performance.now();
    const doubleClick = lastNodeClick.id === id && now - lastNodeClick.time < 450;
    selected = id;
    lastNodeClick = doubleClick ? { id: null, time: 0 } : { id, time: now };
    if (!doubleClick || !buyNode(getNode(id))) updateTreeUI();
  };
  svg.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      const node = event.target.closest('.tn[data-id]');
      if (node) {
        event.preventDefault();
        selected = node.dataset.id;
        updateTreeUI();
      }
    }
  };
  buyButton.onclick = () => buyNode(getNode(selected));
  remakeButton.onclick = () => {
    if (!confirmingRemake) {
      confirmingRemake = true;
      updateTreeUI();
      return;
    }
    remake();
  };

  return { T, applyUnlocks, talentsUI, unlockTalentTree };
}
>>>>>>> 59fd84b1715eede7561e5c24d1bae0535e613464
