export function createGameUI({
  weapons, stats, target, maxLiveTargets, moneyPerKill, growth,
  weaponSlots, buyWeaponSlot, upgradeWeaponSlot, equipDevWeapon, addDevGold, addDevTargetHealth,
  slotPrice, slotUpgradeCost, maxSlotUpgradeLevel,
  fireRepeatHitDamageBase, fireRepeatHitDamagePerLevel,
  arrowPoisonBaseMaxHpPercent, arrowPoisonMaxHpPercentPerLevel,
  arrowPoisonDurationSeconds, arrowPoisonTickIntervalSeconds
}) {
  function formatWaveTime(seconds) {
    const remaining=Math.max(0,Math.ceil(seconds));
    return `${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
  }

  function renderStat() {
    document.getElementById('stat').textContent =
      `Onda: ${stats.wave} · Tempo: ${formatWaveTime(stats.waveTimeRemaining)} · Alvos vivos: ${stats.aliveTargets}/${maxLiveTargets} · Alvos destruídos: ${stats.kills} · Vida do alvo: ${target.maxHp} (+${Math.round((growth(stats.wave) - 1) * 100)}% por onda)`;
  }

  // Elementos fixos da loja e do HUD.
  const goldElement = document.getElementById('gold');
  const weaponsElement = document.getElementById('weapons');
  const devToggle = document.getElementById('devToggle');
  const devPanel = document.getElementById('devPanel');
  const devWeaponSelect = document.getElementById('devWeapon');
  const devEquipButton = document.getElementById('devEquipWeapon');
  const devAddGoldButton = document.getElementById('devAddGold');
  const devAddTargetHealthButton = document.getElementById('devAddTargetHealth');
  const devStatus = document.getElementById('devStatus');

  const slotElements=weaponSlots.map(() => {
    const element=document.createElement('div');
    element.className='weapon weapon-slot';
    weaponsElement.appendChild(element);
    return element;
  });

  function renderDevControls(){
    const selectedId=devWeaponSelect.value;
    const availableWeapons=weapons.filter(weapon=>!weapon.on);
    devWeaponSelect.innerHTML='';
    weapons.forEach(weapon=>{
      const option=document.createElement('option');
      option.value=weapon.id;
      option.textContent=weapon.on?`${weapon.nome} (equipada)`:weapon.nome;
      option.disabled=weapon.on;
      devWeaponSelect.appendChild(option);
    });
    devWeaponSelect.value=availableWeapons.some(weapon=>weapon.id===selectedId)
      ? selectedId
      : availableWeapons.length ? availableWeapons[0].id : '';

    const hasEmptySlot=weaponSlots.some(slot=>!slot.weapon);
    devEquipButton.disabled=!hasEmptySlot || !availableWeapons.length;
    devStatus.textContent=!hasEmptySlot
      ? 'Todos os espaços de armas estão ocupados.'
      : !availableWeapons.length
        ? 'Todas as armas já estão equipadas.'
        : 'A arma escolhida será equipada grátis no próximo espaço vazio.';
  }

  // Mostra os espaços compráveis e suas armas sorteadas.
  function renderWeapons() {
    weaponSlots.forEach((slot,index)=>{
      const element=slotElements[index];
      if(!slot.weapon){
        element.classList.add('locked');
        element.innerHTML=`<b>Espaço vazio</b><span>Arma aleatória ainda não obtida</span>`;
        const button=document.createElement('button');
        button.type='button';
        button.className='slot-action';
        button.textContent=`Comprar · R$ ${slotPrice}`;
        button.disabled=stats.gold<slotPrice;
        button.addEventListener('click',()=>buyWeaponSlot(index));
        element.appendChild(button);
        return;
      }

      const weapon=slot.weapon;
      const damageBonus=slot.level*weapon.damagePerLevel;
      const weaponSpecialStat=weapon.id==='flecha'
        ? `<span class="weapon-special-stat">Veneno: +${Math.round((arrowPoisonBaseMaxHpPercent+slot.level*arrowPoisonMaxHpPercentPerLevel)*100)}% da vida máxima por acerto · pulso ${arrowPoisonTickIntervalSeconds}s · renova ${arrowPoisonDurationSeconds}s</span>`
        : weapon.id==='tesla'
          ? `<span class="weapon-special-stat">Alvos por disparo: ${slot.level>=maxSlotUpgradeLevel?'Todos':slot.level+1}</span>`
          : weapon.id==='canhao'
            ? `<span class="weapon-special-stat">Marcas por impacto: ${slot.level+1}</span>`
            : weapon.id==='fogo'
              ? `<span class="weapon-special-stat">Dano por acerto consecutivo: +${Math.round((fireRepeatHitDamageBase+slot.level*fireRepeatHitDamagePerLevel)*100)}% por acerto</span>`
              : '';
      element.classList.remove('locked');
      element.innerHTML=
        `<b>${weapon.nome} · nível ${slot.level}/${maxSlotUpgradeLevel}</b>`+
        `<span>${weapon.desc}</span>`+
        `<span>Dano +${Math.round(damageBonus*100)}% · Cadência +${Math.round(slot.level*weapon.ratePerLevel*100)}%</span>`+
        weaponSpecialStat+
        `<span class="weapon-damage" id="damage-${weapon.id}">DPS: 0</span>`;
      const button=document.createElement('button');
      button.type='button';
      button.className='slot-action';
      button.textContent=slot.level>=maxSlotUpgradeLevel
        ? 'Nível máximo'
        : `Melhorar · R$ ${slotUpgradeCost(slot.level)}`;
      button.disabled=slot.level>=maxSlotUpgradeLevel || stats.gold<slotUpgradeCost(slot.level);
      button.addEventListener('click',()=>upgradeWeaponSlot(index));
      element.appendChild(button);
    });
  }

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
    document.getElementById('reward').textContent =
      `Recompensa por alvo: R$ ${moneyPerKill()}`;
    renderStat();
    renderWeapons();
    renderDevControls();
    goldElement.textContent = Math.floor(stats.gold);
  }

  // Atualiza valores que mudam continuamente durante a partida.
  function updateLive(gameTime) {
    goldElement.textContent = Math.floor(stats.gold);
    document.getElementById('reward').textContent =
      `Recompensa por alvo: R$ ${moneyPerKill()}`;
    renderStat();
    updateWeaponStats(gameTime);
  }

  devToggle.addEventListener('click',()=>{
    devPanel.hidden=!devPanel.hidden;
    devToggle.setAttribute('aria-expanded',String(!devPanel.hidden));
  });
  devEquipButton.addEventListener('click',()=>{
    const weapon=equipDevWeapon(devWeaponSelect.value);
    devStatus.textContent=weapon
      ? `${weapon.nome} equipada grátis.`
      : 'Não há espaço vazio ou a arma já está equipada.';
  });
  devAddGoldButton.addEventListener('click',()=>{
    addDevGold();
    devStatus.textContent='R$ 100.000 adicionados.';
  });
  devAddTargetHealthButton.addEventListener('click',()=>{
    devStatus.textContent=addDevTargetHealth()
      ? '100 de vida adicionados a cada alvo vivo.'
      : 'Não há alvos vivos para aumentar a vida.';
  });

  return { refresh, updateLive };
}
