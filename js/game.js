import {
  WEAPONS, STATS_INICIAIS, ENEMIES_PER_WAVE, MAX_LIVE_TARGETS,
  WAVE_DURATION_SECONDS, MONEY_PER_KILL, WEAPON_SLOT_COUNT, WEAPON_SLOT_PRICE,
  WEAPON_SLOT_UPGRADE_COSTS,
  WEAPON_SLOT_UPGRADE_MAX_LEVEL,
  FIRE_REPEAT_HIT_DAMAGE_BASE, FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL,
  ARROW_POISON_BASE_MAX_HP_PERCENT, ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL,
  ARROW_POISON_DURATION_SECONDS, ARROW_POISON_TICK_INTERVAL_SECONDS
} from './config.js?v=38';
import { growth } from './enemies.js?v=38';
import { draw as renderFrame } from './renderer.js?v=38';
import { createGameUI } from './ui.js?v=38';

(function(){
  const cv=document.getElementById('c'), ctx=cv.getContext('2d');
  const W=cv.width, H=cv.height;
  const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  WEAPONS.forEach(w=>{
    w.on=false;
    w.slotLevel=0;
    w.cool=0;
    w.angle=0;
    w.damageTotal=0;
    w.damageLog=[];
    w.lockedTarget=null;
    w.damageTargetId=null;
    w.consecutiveHits=0;
  });
  const BARREL={flecha:'--stone',fogo:'--shot',canhao:'--ink',raio:'--magic',tesla:'--magic',bume:'--ok'};

  const moneyPerKill=()=>MONEY_PER_KILL;
  const weaponSlots=Array.from({length:WEAPON_SLOT_COUNT},()=>({weapon:null,level:0}));
  const weaponSlotUpgradeCost=level => WEAPON_SLOT_UPGRADE_COSTS[level];

  const tower={x:W/2,y:H/2};
  const target={
    x:W/2+170,y:H/2,maxHp:100,hp:100,r:20,theta:0,omega:0.9,R:170,flash:0,
    poisonPercent:0,poisonTimeRemaining:0,poisonTickRemaining:ARROW_POISON_TICK_INTERVAL_SECONDS
  };
  let targets=[];
  let cannonMarks=[];
  let gameOver=false;
  let wave=1;
  let waveHp=100;
  let enemyId=0;

  function advanceWave(reason='Tempo esgotado'){
    wave++;
    STATS_INICIAIS.wave=wave;
    STATS_INICIAIS.waveTimeRemaining=WAVE_DURATION_SECONDS;
    waveHp=Math.round(100*growth(wave));
    target.maxHp=waveHp;
    floats.push({
      x:tower.x,
      y:tower.y-96,
      t:2.5,
      txt:`Onda ${wave} iniciada!`,
      gold:true
    });
    if(reason==='Tempo esgotado'){
      floats.push({x:tower.x,y:tower.y-72,t:2,txt:'Tempo esgotado',gold:true});
    }
    if(reason==='Alvos destruidos'){
      shots=[];
    }
    createWave();
    gameUI.refresh();
  }

  function createWave(){
    const firstIndex=targets.length;
    for(let i=0;i<ENEMIES_PER_WAVE;i++){
      const theta=(Math.PI*2*(firstIndex+i)/ENEMIES_PER_WAVE)-Math.PI/2;
      const enemy={
        id:enemyId++,
        x:tower.x+Math.cos(theta)*target.R,
        y:tower.y+Math.sin(theta)*target.R,
        theta,
        omega:0.9+(enemyId%3)*0.05,
        R:170,
        r:20,
        maxHp:waveHp,
        hp:waveHp,
        flash:0,
        poisonPercent:0,
        poisonTimeRemaining:0,
        poisonTickRemaining:ARROW_POISON_TICK_INTERVAL_SECONDS
      };
      targets.push(enemy);
    }
    STATS_INICIAIS.aliveTargets=targets.length;
    if(STATS_INICIAIS.aliveTargets>MAX_LIVE_TARGETS){
      gameOver=true;
    }
    if(targets[0]){
      Object.assign(target, targets[0]);
      target.maxHp=waveHp;
    }
  }

  createWave();
  let shots=[], floats=[];
  let gameTime=0;
  let gameUI;

  function fireTesla(w, primaryTarget){
    const maxTargets=w.slotLevel>=WEAPON_SLOT_UPGRADE_MAX_LEVEL
      ? targets.length
      : Math.min(targets.length,w.slotLevel+1);
    const hitTargets=[primaryTarget];
    while(hitTargets.length<maxTargets){
      const previous=hitTargets[hitTargets.length-1];
      const next=targets.reduce((nearest,enemy)=>{
        if(hitTargets.includes(enemy)) return nearest;
        return !nearest || Math.hypot(enemy.x-previous.x,enemy.y-previous.y)<
          Math.hypot(nearest.x-previous.x,nearest.y-previous.y) ? enemy : nearest;
      },null);
      if(!next) break;
      hitTargets.push(next);
    }

    const segments=hitTargets.map((enemy,index)=>({
      from:index===0 ? tower : hitTargets[index-1],
      to:enemy
    })).map(segment=>({
      fromX:segment.from.x,fromY:segment.from.y,toX:segment.to.x,toY:segment.to.y
    }));
    shots.push({type:'tesla',age:0,duration:0.16,segments});

    const damage=Math.max(1,Math.round(
      STATS_INICIAIS.dmg*w.dmg*
      (1+w.slotLevel*w.damagePerLevel)
    ));
    hitTargets.forEach(enemy=>damageTarget(enemy,damage,w));
  }

  function fire(w, enemy){
    if(w.id==='tesla'){
      fireTesla(w,enemy);
      return;
    }
    // A arma de fogo não ganha dano direto por nível; seu bônus é calculado ao acertar.
    const damageMultiplier=1+w.slotLevel*w.damagePerLevel;
    const damage=Math.max(1,Math.round(
      STATS_INICIAIS.dmg*w.dmg*damageMultiplier
    ));
    shots.push({x:tower.x+Math.cos(w.angle)*(w.len-4),y:tower.y+Math.sin(w.angle)*(w.len-4),
      vx:Math.cos(w.angle)*w.speed,vy:Math.sin(w.angle)*w.speed,
      type:w.id,r:w.r,dmg:damage,targetId:enemy.id});
  }

  function assignWeaponToSlot(slot,weapon){
    weapon.on=true;
    weapon.slotLevel=0;
    weapon.cool=0;
    weapon.angle=WEAPONS[0].angle;
    weapon.damageTargetId=null;
    weapon.consecutiveHits=0;
    slot.weapon=weapon;
    slot.level=0;
  }

  function buyWeaponSlot(index){
    const slot=weaponSlots[index];
    if(!slot || slot.weapon || STATS_INICIAIS.gold<WEAPON_SLOT_PRICE) return;
    const availableWeapons=WEAPONS.filter(weapon=>!weapon.on);
    if(!availableWeapons.length) return;

    STATS_INICIAIS.gold-=WEAPON_SLOT_PRICE;
    const weapon=availableWeapons[Math.floor(Math.random()*availableWeapons.length)];
    assignWeaponToSlot(slot,weapon);
    gameUI.refresh();
  }

  function equipDevWeapon(weaponId){
    const slot=weaponSlots.find(candidate=>!candidate.weapon);
    const weapon=WEAPONS.find(candidate=>candidate.id===weaponId && !candidate.on);
    if(!slot || !weapon) return null;
    assignWeaponToSlot(slot,weapon);
    gameUI.refresh();
    return weapon;
  }

  function addDevGold(){
    STATS_INICIAIS.gold+=100000;
    gameUI.refresh();
  }

  function addDevTargetHealth(){
    if(!targets.length) return false;
    waveHp+=100;
    targets.forEach(enemy=>{
      enemy.maxHp+=100;
      enemy.hp+=100;
    });
    Object.assign(target,targets[0]);
    gameUI.refresh();
    return true;
  }

  function upgradeWeaponSlot(index){
    const slot=weaponSlots[index];
    if(!slot || !slot.weapon || slot.level>=WEAPON_SLOT_UPGRADE_MAX_LEVEL) return;
    const cost=weaponSlotUpgradeCost(slot.level);
    if(STATS_INICIAIS.gold<cost) return;

    STATS_INICIAIS.gold-=cost;
    slot.level++;
    slot.weapon.slotLevel=slot.level;
    gameUI.refresh();
  }

  // Mira com antecipação (lead): estima onde o alvo estará na órbita quando o tiro chegar
  function nearestTarget(weapon){
    const unpoisonedTargets=weapon.id==='flecha' && weapon.slotLevel>=WEAPON_SLOT_UPGRADE_MAX_LEVEL
      ? targets.filter(enemy=>enemy.poisonTimeRemaining<=0)
      : [];
    const candidates=unpoisonedTargets.length ? unpoisonedTargets : targets;
    return candidates.reduce((nearest, enemy) =>
      !nearest || Math.hypot(enemy.x-tower.x,enemy.y-tower.y)<Math.hypot(nearest.x-tower.x,nearest.y-tower.y)
        ? enemy : nearest, null);
  }

  function getLockedTarget(weapon){
    const currentTarget=weapon.lockedTarget && targets.includes(weapon.lockedTarget)
      ? weapon.lockedTarget
      : null;
    const prioritizeUnpoisoned=weapon.id==='flecha' && weapon.slotLevel>=WEAPON_SLOT_UPGRADE_MAX_LEVEL;
    const shouldSwitchToUnpoisoned=currentTarget && prioritizeUnpoisoned &&
      currentTarget.poisonTimeRemaining>0 && targets.some(enemy=>enemy.poisonTimeRemaining<=0);
    const lockedTarget=currentTarget && !shouldSwitchToUnpoisoned
      ? currentTarget
      : nearestTarget(weapon);
    if(weapon.id==='fogo'){
      const targetId=lockedTarget ? lockedTarget.id : null;
      if(weapon.damageTargetId!==targetId){
        weapon.damageTargetId=targetId;
        weapon.consecutiveHits=0;
      }
    }
    weapon.lockedTarget=lockedTarget;
    return weapon.lockedTarget;
  }

  function aim(w, enemy){
    let px=enemy.x, py=enemy.y;
    for(let i=0;i<4;i++){
      const t=Math.hypot(px-tower.x,py-tower.y)/(w.lead||w.speed);
      const th=enemy.theta+enemy.omega*t;
      px=tower.x+Math.cos(th)*enemy.R;
      py=tower.y+Math.sin(th)*enemy.R;
    }
    return Math.atan2(py-tower.y,px-tower.x);
  }

  function damageTarget(enemy, rawDamage, sourceWeapon, isPoison=false){
    const dealt=Math.max(1,Math.round(rawDamage));
    enemy.hp-=dealt; enemy.flash=0.1;
    if(sourceWeapon){
      sourceWeapon.damageTotal+=dealt;
      sourceWeapon.damageLog.push({time:gameTime,damage:dealt});
    }
    floats.push({x:enemy.x+(Math.random()*24-12),y:enemy.y-enemy.r,t:0.7,txt:'-'+dealt,poison:isPoison});
    if(enemy.hp>0) return;

    STATS_INICIAIS.kills++;
    const reward=moneyPerKill();
    STATS_INICIAIS.gold+=reward;
    floats.push({x:enemy.x,y:enemy.y-enemy.r-16,t:1,txt:`+R$ ${reward}`,gold:true});
    const index=targets.indexOf(enemy);
    if(index>=0){
      targets.splice(index,1);
      STATS_INICIAIS.aliveTargets=targets.length;
    }
    WEAPONS.forEach(weapon=>{
      if(weapon.lockedTarget===enemy){
        weapon.lockedTarget=null;
        if(weapon.id==='fogo'){
          weapon.damageTargetId=null;
          weapon.consecutiveHits=0;
        }
      }
    });
    if(targets.length===0){
      advanceWave('Alvos destruidos');
    }else if(targets[0]){
      Object.assign(target, targets[0]);
      target.maxHp=waveHp;
    }
    gameUI.refresh();
  }

  function leaveCannonMarks(enemy, damage, weapon){
    const markCount=1+weapon.slotLevel;
    for(let i=0;i<markCount;i++){
      const theta=enemy.theta+(i-(markCount-1)/2)*0.42;
      cannonMarks.push({
        x:tower.x+Math.cos(theta)*enemy.R,
        y:tower.y+Math.sin(theta)*enemy.R,
        radius:10,
        damage,
        ignoreTargetId:enemy.id
      });
    }
  }

  function triggerCannonMarks(){
    const eligibleTargets=[...targets];
    const cannon=WEAPONS.find(weapon=>weapon.id==='canhao');
    for(let i=cannonMarks.length-1;i>=0;i--){
      const mark=cannonMarks[i];
      if(mark.ignoreTargetId!==null){
        const ignored=targets.find(enemy=>enemy.id===mark.ignoreTargetId);
        if(!ignored || Math.hypot(ignored.x-mark.x,ignored.y-mark.y)>ignored.r+mark.radius){
          mark.ignoreTargetId=null;
        }
      }
      const enemy=eligibleTargets.find(candidate=>
        targets.includes(candidate) &&
        candidate.id!==mark.ignoreTargetId &&
        Math.hypot(candidate.x-mark.x,candidate.y-mark.y)<=candidate.r+mark.radius
      );
      if(!enemy) continue;
      cannonMarks.splice(i,1);
      damageTarget(enemy,mark.damage,cannon);
    }
  }

  function processArrowPoison(dt){
    const arrow=WEAPONS.find(weapon=>weapon.id==='flecha');
    const activeTargets=[...targets];
    activeTargets.forEach(enemy=>{
      if(!targets.includes(enemy) || enemy.poisonTimeRemaining<=0) return;
      const activeTime=Math.min(dt,enemy.poisonTimeRemaining);
      enemy.poisonTimeRemaining-=activeTime;
      enemy.poisonTickRemaining-=activeTime;
      while(enemy.poisonTickRemaining<=0 && targets.includes(enemy)){
        damageTarget(enemy,enemy.maxHp*enemy.poisonPercent,arrow,true);
        enemy.poisonTickRemaining+=ARROW_POISON_TICK_INTERVAL_SECONDS;
        if(gameOver) return;
      }
      if(targets.includes(enemy) && enemy.poisonTimeRemaining<=0){
        enemy.poisonPercent=0;
        enemy.poisonTickRemaining=ARROW_POISON_TICK_INTERVAL_SECONDS;
      }
    });
  }

  function applyArrowPoison(enemy, weapon){
    if(enemy.poisonTimeRemaining<=0){
      enemy.poisonPercent=0;
      enemy.poisonTickRemaining=ARROW_POISON_TICK_INTERVAL_SECONDS;
    }
    enemy.poisonPercent+=ARROW_POISON_BASE_MAX_HP_PERCENT+
      weapon.slotLevel*ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL;
    enemy.poisonTimeRemaining=ARROW_POISON_DURATION_SECONDS;
  }

  function update(dt){
    if(gameOver) return;
    gameTime+=dt;
    STATS_INICIAIS.waveTimeRemaining=Math.max(0,STATS_INICIAIS.waveTimeRemaining-dt);
    if(STATS_INICIAIS.waveTimeRemaining<=0){
      advanceWave('Tempo esgotado');
    }
    if(gameOver) return;
    // Todos os alvos da onda orbitam a torre.
    targets.forEach(enemy=>{
      enemy.theta+=enemy.omega*dt;
      enemy.x=tower.x+Math.cos(enemy.theta)*enemy.R;
      enemy.y=tower.y+Math.sin(enemy.theta)*enemy.R;
      enemy.flash=Math.max(0,enemy.flash-dt);
    });
    if(gameOver) return;
    processArrowPoison(dt);
    if(gameOver) return;
    triggerCannonMarks();
    if(gameOver) return;
    if(targets[0]) Object.assign(target, targets[0]);

    // torre
    WEAPONS.forEach(w=>{
      if(!w.on) return;
      const primaryTarget=getLockedTarget(w);
      if(primaryTarget && Math.hypot(primaryTarget.x-tower.x,primaryTarget.y-tower.y)<=STATS_INICIAIS.range){
        let d=aim(w,primaryTarget)-w.angle;
        d=Math.atan2(Math.sin(d),Math.cos(d));
        w.angle+=d*Math.min(1,dt*12);
        w.angle=Math.atan2(Math.sin(w.angle),Math.cos(w.angle));
        w.cool-=dt;
        if(w.cool<=0 && Math.abs(d)<0.12){
          fire(w,primaryTarget);
          w.cool=1/(STATS_INICIAIS.rate*w.rate*(1+w.slotLevel*w.ratePerLevel));
        }
      }
    });

    // projéteis
    for(const s of shots){
      if(s.type==='tesla'){
        s.age+=dt;
        if(s.age>=s.duration) s.dead=true;
        continue;
      }else if(s.type==='bume'){
        // bumerangue: desacelera rumo à torre, pára perto do alvo e volta
        s.age=(s.age||0)+dt; s.hcool=Math.max(0,(s.hcool||0)-dt);
        const dx=tower.x-s.x, dy=tower.y-s.y, dd=Math.hypot(dx,dy)||1;
        s.vx+=dx/dd*520*dt; s.vy+=dy/dd*520*dt;
        if(s.age>0.4 && dd<20) s.dead=true;
      }else if(s.type==='flecha'){
        // Corrige continuamente a trajetória da flecha enquanto o alvo orbita.
        const lockedTarget=targets.find(enemy=>enemy.id===s.targetId);
        if(lockedTarget){
          const dx=lockedTarget.x-s.x, dy=lockedTarget.y-s.y;
          const distance=Math.hypot(dx,dy)||1;
          const speed=Math.hypot(s.vx,s.vy)||520;
          const desiredAngle=Math.atan2(dy/distance,dx/distance);
          let turn=desiredAngle-Math.atan2(s.vy,s.vx);
          turn=Math.atan2(Math.sin(turn),Math.cos(turn));
          const angle=Math.atan2(s.vy,s.vx)+turn*Math.min(1,dt*4);
          s.vx=Math.cos(angle)*speed;
          s.vy=Math.sin(angle)*speed;
        }
      }
      s.x+=s.vx*dt; s.y+=s.vy*dt;
      const hitTarget=targets.find(enemy=>enemy.id===s.targetId &&
        Math.hypot(s.x-enemy.x,s.y-enemy.y)<enemy.r+s.r);
      if(hitTarget && !(s.hcool>0)){
        if(s.type==='bume') s.hcool=0.18; else s.dead=true;
        const sourceWeapon=WEAPONS.find(w=>w.id===(s.sourceWeapon||s.type));
        if(s.type==='canhao') leaveCannonMarks(hitTarget,s.dmg,sourceWeapon);
        let damage=s.dmg;
        if(sourceWeapon && sourceWeapon.id==='fogo'){
          if(sourceWeapon.damageTargetId!==hitTarget.id){
            sourceWeapon.damageTargetId=hitTarget.id;
            sourceWeapon.consecutiveHits=0;
          }
          // Cada acerto consecutivo aumenta o dano em relação ao dano-base do projétil.
          const hitBonus=FIRE_REPEAT_HIT_DAMAGE_BASE+
            sourceWeapon.slotLevel*FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL;
          damage=Math.round(s.dmg*(1+sourceWeapon.consecutiveHits*hitBonus));
          sourceWeapon.consecutiveHits++;
        }
        damageTarget(hitTarget,damage,sourceWeapon);
        if(s.type==='flecha' && targets.includes(hitTarget)) applyArrowPoison(hitTarget,sourceWeapon);
        if(gameOver) return;
      }
      if(s.x<-20||s.x>W+20||s.y<-20||s.y>H+20) s.dead=true;
    }
    shots=shots.filter(s=>!s.dead);
    floats.forEach(f=>{f.t-=dt;f.y-=30*dt});
    floats=floats.filter(f=>f.t>0);
    gameUI.updateLive(gameTime);
  }

  let last=performance.now();
  function loop(now){
    const dt=Math.min(0.05,(now-last)/1000); last=now;
    update(dt);
    renderFrame({
      ctx, width:W, height:H, css, tower, target, targets, range:STATS_INICIAIS.range,
      weapons:WEAPONS, barrel:BARREL, shots, floats, cannonMarks, gameOver
    });
    requestAnimationFrame(loop);
  }
  document.getElementById('newGame').addEventListener('click',()=>{
    if(!window.confirm('Começar um novo jogo? O progresso atual da partida será perdido.')) return;
    localStorage.removeItem('stacktower_v2');
    window.location.reload();
  });
  gameUI = createGameUI({
    weapons: WEAPONS,
    stats: STATS_INICIAIS,
    maxLiveTargets: MAX_LIVE_TARGETS,
    weaponSlots,
    buyWeaponSlot,
    upgradeWeaponSlot,
    equipDevWeapon,
    addDevGold,
    addDevTargetHealth,
    slotPrice: WEAPON_SLOT_PRICE,
    slotUpgradeCost: weaponSlotUpgradeCost,
    maxSlotUpgradeLevel: WEAPON_SLOT_UPGRADE_MAX_LEVEL,
    fireRepeatHitDamageBase: FIRE_REPEAT_HIT_DAMAGE_BASE,
    fireRepeatHitDamagePerLevel: FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL,
    arrowPoisonBaseMaxHpPercent: ARROW_POISON_BASE_MAX_HP_PERCENT,
    arrowPoisonMaxHpPercentPerLevel: ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL,
    arrowPoisonDurationSeconds: ARROW_POISON_DURATION_SECONDS,
    arrowPoisonTickIntervalSeconds: ARROW_POISON_TICK_INTERVAL_SECONDS,
    target,
    moneyPerKill,
    growth
  });
  gameUI.refresh(); requestAnimationFrame(loop);
})();