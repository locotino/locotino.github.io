// Peças compartilhadas por todos os módulos de desenho: paleta de cores, cores fixas,
// medidas da torre e pequenos auxiliares de canvas.

// Cores vêm das variáveis CSS (style.css). São lidas uma vez e relidas se o tema do sistema mudar
// (antes, getComputedStyle era chamado dezenas de vezes por quadro).
const CSS_COLORS = ['--line', '--stone', '--stone2', '--ink', '--shot', '--magic', '--ok', '--panel', '--target', '--fire', '--wave', '--crossbow', '--crossbow-light', '--gold'];

export function readPalette() {
  const styles = getComputedStyle(document.documentElement);
  return Object.fromEntries(CSS_COLORS.map(name => [name, styles.getPropertyValue(name).trim()]));
}

// Cores que não mudam com o tema (claro/escuro).
export const POISON_GREEN = '#35a853';   // alvo envenenado e números de dano do veneno
export const BURN_RED = '#ff3b1f';       // brasa do Fire Ball

// Medidas da torre (px). A base é o círculo grande; o núcleo é o círculo claro no meio.
export const TOWER_BASE_RADIUS = 34;
export const TOWER_CORE_RADIUS = 22;

// Caminho de um círculo (ainda sem preencher/contornar).
export const circle = (ctx, x, y, radius) => { ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); };

// Desenha a mesma linha quebrada em camadas (ex.: contorno colorido + núcleo branco do raio).
// layers = [[cor, espessura], ...], da camada de baixo para a de cima.
export function strokePath(ctx, points, layers) {
  ctx.lineJoin = 'round';
  layers.forEach(([color, width]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  });
}
