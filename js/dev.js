// Ferramentas de teste. Só aparecem em localhost ou com ?dev na URL (ex.: seusite.github.io/?dev).
import { assignWeaponToSlot } from './shop.js';
import { gainXp, xpToNextLevel } from './progression.js';

export function isDevMode() {
  return new URLSearchParams(location.search).has('dev') ||
    ['localhost', '127.0.0.1'].includes(location.hostname);
}

// ---------- Ações (sem DOM, fáceis de testar) ----------

// Equipa a arma no primeiro espaço vazio, de graça. Devolve a arma, ou null se não deu.
export function equipFree(state, weaponId) {
  const slot = state.weaponSlots.find(candidate => !candidate.weapon);
  const weapon = state.weapons.find(candidate => candidate.id === weaponId && !candidate.on);
  if (!slot || !weapon) return null;
  assignWeaponToSlot(state, slot, weapon);
  return weapon;
}

// Dinheiro de teste.
export function addGold(state, amount = 100000) {
  state.stats.gold += amount;
  state.dirty = true;
}

// Dá o XP que falta para a torre subir exatamente 1 nível.
export function levelUpTower(state) {
  gainXp(state, xpToNextLevel(state.stats.level) - state.stats.xp);
}

// Soma vida a todos os alvos vivos e à vida das próximas ondas. false se não há alvos.
export function addTargetHealth(state, amount = 100) {
  if (!state.targets.length) return false;
  state.waveHp += amount;
  state.targets.forEach(enemy => { enemy.maxHp += amount; enemy.hp += amount; });
  state.dirty = true;
  return true;
}

// ---------- Painel DEV ----------
// Liga o painel DEV da barra lateral. Retorna { refresh } ou null se o modo dev estiver desligado.
export function setupDevTools(game) {
  if (!isDevMode()) return null;
  const $ = id => document.getElementById(id);
  const toggle = $('devToggle'), panel = $('devPanel'), select = $('devWeapon');
  const equipButton = $('devEquipWeapon'), status = $('devStatus');
  toggle.hidden = false;

  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
  });
  equipButton.addEventListener('click', () => {
    const weapon = equipFree(game.state, select.value);
    status.textContent = weapon
      ? `${weapon.nome} equipada grátis.`
      : 'Não há espaço vazio ou a arma já está equipada.';
  });
  $('devAddGold').addEventListener('click', () => {
    addGold(game.state);
    status.textContent = 'R$ 100.000 adicionados.';
  });
  $('devLevelUp').addEventListener('click', () => {
    levelUpTower(game.state);
    status.textContent = `Torre no nível ${game.state.stats.level}.`;
  });
  $('devAddTargetHealth').addEventListener('click', () => {
    status.textContent = addTargetHealth(game.state)
      ? '100 de vida adicionados a cada alvo vivo.'
      : 'Não há alvos vivos para aumentar a vida.';
  });

  function refresh() {
    const { weapons, weaponSlots } = game.state;
    const selected = select.value;
    const available = weapons.filter(weapon => !weapon.on);
    select.replaceChildren(...weapons.map(weapon => {
      const option = document.createElement('option');
      option.value = weapon.id;
      option.textContent = weapon.on ? `${weapon.nome} (equipada)` : weapon.nome;
      option.disabled = weapon.on;
      return option;
    }));
    select.value = available.some(weapon => weapon.id === selected)
      ? selected
      : available.length ? available[0].id : '';

    const hasEmptySlot = weaponSlots.some(slot => !slot.weapon);
    equipButton.disabled = !hasEmptySlot || !available.length;
    status.textContent = !hasEmptySlot
      ? 'Todos os espaços de armas estão ocupados.'
      : !available.length
        ? 'Todas as armas já estão equipadas.'
        : 'A arma escolhida será equipada grátis no próximo espaço vazio.';
  }
  return { refresh };
}
