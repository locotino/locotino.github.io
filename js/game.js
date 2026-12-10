import { WEAPONS, UNLOCK, UPGRADE_CONFIG, STATS_INICIAIS } from './config.js';
import { growth, armorLv, armor } from './enemies.js';
import { draw as renderFrame } from './renderer.js';
import { createTalentTree } from './arvore.js';
import { createGameUI } from './ui.js';

(function(){
  const cv=document.getElementById('c'), ctx=cv.getContext('2d');
  const W=cv.width, H=cv.height;
  const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  WEAPONS.forEach((w,i)=>{w.unlock=UNLOCK[i];w.on=w.unlock===0;w.cool=0;w.angle=0;w.damageTotal=0;w.damageLog=[];});
  const BARREL={flecha:'--stone',fogo:'--shot',canhao:'--ink',raio:'--magic',bume:'--ok'};

  const UPGRADES = UPGRADE_CONFIG.map(u => ({
  ...u,
  desc: u.id === 'dmg'
    ? () => `Dano ${STATS_INICIAIS.dmg} → ${STATS_INICIAIS.dmg + 5}`
    : () => `Tiros/s ${STATS_INICIAIS.rate.toFixed(1)} → ${(STATS_INICIAIS.rate + 0.1).toFixed(1)}`,
  apply: () => {
    if (u.id === 'dmg') STATS_INICIAIS.dmg += 5;
    else STATS_INICIAIS.rate += 0.1;
  },
  n: 0
}));

  UPGRADES.forEach(u=>u.n=0);
  // Cada alvo destruído aumenta permanentemente a renda por segundo.
  const incomePerSecond=()=>(1+STATS_INICIAIS.kills*0.25)*(1+T('gold'));

  const tower={x:W/2,y:H/2};
  const target={x:W/2+170,y:H/2,theta:0,omega:0.9,R:170,r:20,maxHp:100,hp:100,flash:0,burnTime:0,burnTick:0,burnDamage:0};
  let shots=[], floats=[];
  let gameTime=0;
  let firearmShots=0;
  let gameUI;

  function fireLightning(weapon, angle, damage){
    shots.push({
      x:tower.x+Math.cos(angle)*(weapon.len-4),y:tower.y+Math.sin(angle)*(weapon.len-4),
      vx:Math.cos(angle)*1500,vy:Math.sin(angle)*1500,
      type:'raio',sourceWeapon:weapon.id,r:4,dmg:Math.max(1,Math.round(damage*0.5))
    });
  }

  function fire(w){
    const n=1+T('multi_'+w.id), dm=1+T('dmg')+T('dmg_'+w.id);
    for(let i=0;i<n;i++){
      const angle=w.angle+(i-(n-1)/2)*(w.id==='bume'?0.1:0.06);
      const damage=Math.max(1,Math.round(STATS_INICIAIS.dmg*w.dmg*dm));
      shots.push({x:tower.x+Math.cos(angle)*(w.len-4),y:tower.y+Math.sin(angle)*(w.len-4),
        vx:Math.cos(angle)*w.speed,vy:Math.sin(angle)*w.speed,
        type:w.id,r:w.r,dmg:damage});
      if(w.id==='fogo' && T('electric_burst_fogo')){
        firearmShots++;
        if(firearmShots%10===0) fireLightning(w,angle,damage);
      }
    }
  }

  // Mira com antecipação (lead): estima onde o alvo estará na órbita quando o tiro chegar
  function aim(w){
    let px=target.x, py=target.y;
    for(let i=0;i<4;i++){
      const t=Math.hypot(px-tower.x,py-tower.y)/(w.lead||w.speed);
      const th=target.theta+target.omega*t;
      px=tower.x+Math.cos(th)*target.R;
      py=tower.y+Math.sin(th)*target.R;
    }
    return Math.atan2(py-tower.y,px-tower.x);
  }

  function damageTarget(rawDamage, sourceWeapon){
    const dealt=Math.max(1,Math.round(rawDamage*(1-armor())));
    target.hp-=dealt; target.flash=0.1;
    if(sourceWeapon){
      sourceWeapon.damageTotal+=dealt;
      sourceWeapon.damageLog.push({time:gameTime,damage:dealt});
    }
    floats.push({x:target.x+(Math.random()*24-12),y:target.y-target.r,t:0.7,txt:'-'+dealt});
    if(target.hp>0) return;

    STATS_INICIAIS.kills++;
    if(unlockTalentTree()) floats.push({x:tower.x,y:tower.y-80,t:3,txt:'Árvore de Talentos liberada!',gold:true});
    if(STATS_INICIAIS.kills%100===0) floats.push({x:target.x,y:target.y-target.r-34,t:2.5,txt:'Alvo ganhou armadura!'});
    else if(STATS_INICIAIS.kills%10===0) floats.push({x:target.x,y:target.y-target.r-34,t:2,txt:'A vida do alvo cresce mais rápido'});
    WEAPONS.forEach(w=>{
      if(!w.on && STATS_INICIAIS.kills>=w.unlock){
        w.on=true; w.cool=0; w.angle=WEAPONS[0].angle;
        floats.push({x:tower.x,y:tower.y-56,t:2,txt:'Desbloqueou: '+w.nome,gold:true});
      }
    });
    floats.push({x:target.x,y:target.y-target.r-16,t:1,txt:'Renda aumentou!',gold:true});
    target.maxHp=Math.round(target.maxHp*growth()); target.hp=target.maxHp;
    target.burnTime=0; target.burnTick=0; target.burnDamage=0;
    gameUI.refresh();
  }

  function update(dt){
    gameTime+=dt;
    // Gera essência continuamente; cada alvo destruído aumenta a renda por segundo.
    STATS_INICIAIS.gold+=incomePerSecond()*dt;

    // alvo orbita a torre
    target.theta+=target.omega*dt;
    target.x=tower.x+Math.cos(target.theta)*target.R;
    target.y=tower.y+Math.sin(target.theta)*target.R;
    target.flash=Math.max(0,target.flash-dt);
    if(target.burnTime>0){
      target.burnTime=Math.max(0,target.burnTime-dt);
      target.burnTick+=dt;
      while(target.burnTick>=1){
        target.burnTick-=1;
        damageTarget(target.burnDamage,WEAPONS.find(w=>w.id==='canhao'));
      }
    }

    // torre
    const inRange=Math.hypot(target.x-tower.x,target.y-tower.y)<=STATS_INICIAIS.range;
    if(inRange){
      WEAPONS.forEach(w=>{
        if(!w.on) return;
        let d=aim(w)-w.angle;
        d=Math.atan2(Math.sin(d),Math.cos(d));
        w.angle+=d*Math.min(1,dt*12);
        w.cool-=dt;
        if(w.cool<=0 && Math.abs(d)<0.08){fire(w);w.cool=1/(STATS_INICIAIS.rate*w.rate*(1+T('rate')+T('rate_'+w.id)))}
      });
    }

    // projéteis
    for(const s of shots){
      if(s.type==='bume'){
        // bumerangue: desacelera rumo à torre, pára perto do alvo e volta
        s.age=(s.age||0)+dt; s.hcool=Math.max(0,(s.hcool||0)-dt);
        const dx=tower.x-s.x, dy=tower.y-s.y, dd=Math.hypot(dx,dy)||1;
        s.vx+=dx/dd*520*dt; s.vy+=dy/dd*520*dt;
        if(s.age>0.4 && dd<20) s.dead=true;
      }
      s.x+=s.vx*dt; s.y+=s.vy*dt;
      if(Math.hypot(s.x-target.x,s.y-target.y)<target.r+s.r && !(s.hcool>0)){
        if(s.type==='bume') s.hcool=0.18; else s.dead=true;
        if(s.type==='canhao' && T('fire_canhao')){
          if(target.burnTime<=0) target.burnTick=0;
          target.burnTime=3;
          target.burnDamage=Math.max(target.burnDamage,Math.round(s.dmg*0.1));
        }
        damageTarget(s.dmg,WEAPONS.find(w=>w.id===(s.sourceWeapon||s.type)));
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
      ctx, width:W, height:H, css, tower, target, range:STATS_INICIAIS.range,
      weapons:WEAPONS, barrel:BARREL, armorLevel:armorLv(), burning:target.burnTime>0, shots, floats
    });
    requestAnimationFrame(loop);
  }
  const { T, applyUnlocks, talentsUI, unlockTalentTree } = createTalentTree({
    upgrades: UPGRADES,
    onRemake: () => {
      target.maxHp=100; target.hp=100; target.flash=0;
      target.burnTime=0; target.burnTick=0; target.burnDamage=0;
      shots=[]; floats=[];
      firearmShots=0;
      WEAPONS.forEach(w=>{w.damageTotal=0;w.damageLog=[];});
    },
    refreshUI: () => gameUI.refresh()
  });
  gameUI = createGameUI({
    weapons: WEAPONS,
    upgrades: UPGRADES,
    stats: STATS_INICIAIS,
    target,
    incomePerSecond,
    growth,
    armor,
    armorLv,
    talentsUI
  });
  applyUnlocks(true);
  gameUI.refresh(); requestAnimationFrame(loop);
})();