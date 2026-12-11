<<<<<<< HEAD
export function draw({
  ctx, width, height, css, tower, target, range, weapons, barrel, armorLevel, burning, shots, floats
}) {
  // Limpa o quadro anterior antes de desenhar a cena atual.
  ctx.clearRect(0, 0, width, height);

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

  // Alvo móvel; pisca ao receber dano e fica laranja enquanto queima.
  ctx.fillStyle = target.flash > 0 ? '#fff' : burning ? css('--shot') : css('--target');
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
  ctx.fill();
  // Centro azul normalmente e vermelho durante a queimadura.
  ctx.fillStyle = burning ? css('--target') : '#1687ff';
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  // Contorno da marca central.
  ctx.strokeStyle = css('--panel');
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  // Anel externo indica a armadura acumulada do alvo.
  if (armorLevel > 0) {
    ctx.strokeStyle = css('--stone');
    ctx.lineWidth = Math.min(8, 2 + armorLevel * 2);
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.r + 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Barra de vida: fundo completo e preenchimento proporcional à vida restante.
  const barWidth = 50;
  const healthPercent = Math.max(0, target.hp / target.maxHp);
  ctx.fillStyle = css('--line');
  ctx.fillRect(target.x - barWidth / 2, target.y - target.r - 12, barWidth, 6);
  ctx.fillStyle = css('--ok');
  ctx.fillRect(target.x - barWidth / 2, target.y - target.r - 12, barWidth * healthPercent, 6);

  // Desenha cada projétil na posição e rotação atuais.
  shots.forEach(shot => {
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
    ctx.fillStyle = float.gold ? css('--shot') : css('--ink');
    ctx.fillText(float.txt, float.x, float.y);
  });
  // Restaura a opacidade para o próximo quadro.
  ctx.globalAlpha = 1;
}
=======
export function draw({
  ctx, width, height, css, tower, target, range, weapons, barrel, armorLevel, burning, shots, floats
}) {
  // Limpa o quadro anterior antes de desenhar a cena atual.
  ctx.clearRect(0, 0, width, height);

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

  // Alvo móvel; pisca ao receber dano e fica laranja enquanto queima.
  ctx.fillStyle = target.flash > 0 ? '#fff' : burning ? css('--shot') : css('--target');
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
  ctx.fill();
  // Centro azul normalmente e vermelho durante a queimadura.
  ctx.fillStyle = burning ? css('--target') : '#1687ff';
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  // Contorno da marca central.
  ctx.strokeStyle = css('--panel');
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  // Anel externo indica a armadura acumulada do alvo.
  if (armorLevel > 0) {
    ctx.strokeStyle = css('--stone');
    ctx.lineWidth = Math.min(8, 2 + armorLevel * 2);
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.r + 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Barra de vida: fundo completo e preenchimento proporcional à vida restante.
  const barWidth = 50;
  const healthPercent = Math.max(0, target.hp / target.maxHp);
  ctx.fillStyle = css('--line');
  ctx.fillRect(target.x - barWidth / 2, target.y - target.r - 12, barWidth, 6);
  ctx.fillStyle = css('--ok');
  ctx.fillRect(target.x - barWidth / 2, target.y - target.r - 12, barWidth * healthPercent, 6);

  // Desenha cada projétil na posição e rotação atuais.
  shots.forEach(shot => {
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
    ctx.fillStyle = float.gold ? css('--shot') : css('--ink');
    ctx.fillText(float.txt, float.x, float.y);
  });
  // Restaura a opacidade para o próximo quadro.
  ctx.globalAlpha = 1;
}
>>>>>>> 59fd84b1715eede7561e5c24d1bae0535e613464
