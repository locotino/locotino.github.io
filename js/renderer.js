export function draw({
  ctx, width, height, css, tower, target, targets, range, weapons, barrel, shots, floats, cannonMarks = [], gameOver
}) {
  // Limpa o quadro anterior antes de desenhar a cena atual.
  ctx.clearRect(0, 0, width, height);

  if (!gameOver) {
    // Círculo tracejado que mostra o alcance de ataque da torre.
    ctx.strokeStyle = css('--line');
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Base externa da torre.
    ctx.fillStyle = css('--stone2');
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 34, 0, Math.PI * 2);
    ctx.fill();
    // Canos das armas desbloqueadas, apontados na direção calculada pelo jogo.
    [...weapons].filter(weapon => weapon.on).sort((a, b) => b.w - a.w).forEach(weapon => {
      ctx.save();
      ctx.translate(tower.x, tower.y);
      ctx.rotate(weapon.angle);
      ctx.fillStyle = css(barrel[weapon.id]);
      ctx.fillRect(0, -weapon.w / 2, weapon.len, weapon.w);
      ctx.restore();
    });
    // Núcleo da torre, desenhado sobre a base e os canos.
    ctx.fillStyle = css('--stone');
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!gameOver) {
    cannonMarks.forEach(mark=>{
      ctx.save();
      ctx.globalAlpha=0.8;
      ctx.fillStyle=css('--shot');
      ctx.strokeStyle=css('--ink');
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.arc(mark.x,mark.y,mark.radius,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle=css('--ink');
      ctx.beginPath();
      ctx.arc(mark.x,mark.y,3,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    });
  }

  const visibleTargets = targets || (target ? [target] : []);
  visibleTargets.forEach(enemy => {
    // Alvo móvel que pisca ao receber dano.
    ctx.fillStyle = enemy.flash > 0 ? '#fff' : css('--target');
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.r, 0, Math.PI * 2);
    ctx.fill();
    // O centro fica verde enquanto houver veneno ativo.
    ctx.fillStyle = enemy.poisonTimeRemaining>0 ? '#35a853' : '#1687ff';
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    // Contorno da marca central.
    ctx.strokeStyle = css('--panel');
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    // Barra de vida: fundo completo e preenchimento proporcional à vida restante.
    const barWidth = 50;
    const healthPercent = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = css('--line');
    ctx.fillRect(enemy.x - barWidth / 2, enemy.y - enemy.r - 12, barWidth, 6);
    ctx.fillStyle = css('--ok');
    ctx.fillRect(enemy.x - barWidth / 2, enemy.y - enemy.r - 12, barWidth * healthPercent, 6);
  });

  // Desenha cada projétil na posição e rotação atuais.
  shots.forEach(shot => {
    if (shot.type === 'tesla') {
      ctx.save();
      ctx.globalAlpha=Math.max(0,1-shot.age/shot.duration);
      shot.segments.forEach(segment=>{
        const dx=segment.toX-segment.fromX, dy=segment.toY-segment.fromY;
        const length=Math.hypot(dx,dy)||1;
        const points=[{x:segment.fromX,y:segment.fromY}];
        for(let i=1;i<5;i++){
          const progress=i/5,offset=(Math.random()-0.5)*12;
          points.push({
            x:segment.fromX+dx*progress-dy/length*offset,
            y:segment.fromY+dy*progress+dx/length*offset
          });
        }
        points.push({x:segment.toX,y:segment.toY});
        [[css('--magic'),4],['#fff',1.5]].forEach(([color,lineWidth])=>{
          ctx.strokeStyle=color;
          ctx.lineWidth=lineWidth;
          ctx.lineJoin='round';
          ctx.beginPath();
          points.forEach((point,index)=>
            index ? ctx.lineTo(point.x,point.y) : ctx.moveTo(point.x,point.y)
          );
          ctx.stroke();
        });
      });
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(shot.x, shot.y);
    ctx.rotate(Math.atan2(shot.vy, shot.vx));
    if (shot.type === 'flecha') {
      // Flecha com haste, penas e ponta.
      ctx.strokeStyle = css('--ink');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-19, -3);
      ctx.moveTo(-14, 0);
      ctx.lineTo(-19, 3);
      ctx.stroke();
      ctx.fillStyle = css('--stone2');
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(4, -4);
      ctx.lineTo(4, 4);
      ctx.fill();
    } else if (shot.type === 'raio') {
      // Raio com contorno roxo e núcleo branco; os pontos variam para simular eletricidade.
      const points = [[-38, 0]];
      for (let x = -32; x <= 0; x += 6) {
        points.push([x, x < 0 ? (Math.random() - 0.5) * 10 : 0]);
      }
      ctx.lineJoin = 'round';
      [[css('--magic'), 4], ['#fff', 1.5]].forEach(([color, lineWidth]) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        points.forEach((point, index) =>
          index ? ctx.lineTo(point[0], point[1]) : ctx.moveTo(point[0], point[1])
        );
        ctx.stroke();
      });
    } else if (shot.type === 'bume') {
      // Bumerangue em forma de V, girando durante o voo.
      ctx.rotate((shot.age || 0) * 18);
      ctx.strokeStyle = css('--shot');
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, -9);
      ctx.lineTo(6, 0);
      ctx.lineTo(-8, 9);
      ctx.stroke();
    } else if (shot.type === 'canhao') {
      // Bala de canhão com contorno e brilho interno.
      ctx.fillStyle = css('--stone2');
      ctx.strokeStyle = css('--ink');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, shot.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = css('--stone');
      ctx.beginPath();
      ctx.arc(-3, -3, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Outros projéteis: rastro translúcido e esfera principal.
      ctx.strokeStyle = css('--shot');
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = css('--shot');
      ctx.beginPath();
      ctx.arc(0, 0, shot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // Mensagens flutuantes de dano e eventos, desaparecendo conforme o tempo passa.
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  floats.forEach(float => {
    ctx.globalAlpha = Math.min(1, float.t * 2);
    ctx.fillStyle = float.poison ? '#35a853' : float.gold ? css('--shot') : css('--ink');
    ctx.fillText(float.txt, float.x, float.y);
  });
  if (gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,.68)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 42px Trebuchet MS, sans-serif';
    ctx.fillText('FIM DE JOGO', width / 2, height / 2);
    ctx.font = '20px Trebuchet MS, sans-serif';
    ctx.fillText('A torre foi derrotada', width / 2, height / 2 + 36);
  }
  // Restaura a opacidade para o próximo quadro.
  ctx.globalAlpha = 1;
}
