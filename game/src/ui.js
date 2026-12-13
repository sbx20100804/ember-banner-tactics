// Ember Banner — canvas UI primitives: parchment panels, brass buttons,
// stat bars and text. One palette for the whole game lives here.

export const PAL = {
  ink: '#2b2118',
  parchment: '#f3e5c8',
  parchmentDim: '#e6d3ac',
  panel: 'rgba(38, 28, 20, 0.92)',
  panelEdge: '#c9a45c',
  brass: '#d9a441',
  brassBright: '#f4c95d',
  cream: '#f7ecd2',
  creamDim: '#cdbb96',
  teal: '#1f7a6d',
  tealBright: '#35b59f',
  crimson: '#b03a2e',
  crimsonBright: '#e05a4a',
  moveBlue: 'rgba(64, 140, 255, 0.34)',
  attackRed: 'rgba(230, 70, 55, 0.46)',
  dangerRed: 'rgba(200, 40, 40, 0.30)',
  healGreen: 'rgba(70, 200, 120, 0.45)',
};

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, { fill = PAL.panel, edge = PAL.panelEdge, r = 12 } = {}) {
  rr(ctx, x, y + 5, w, h, r);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fill();
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  rr(ctx, x, y, w, h, r);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  rr(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(4, r - 4));
  ctx.strokeStyle = 'rgba(201,164,92,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function text(ctx, str, x, y, {
  size = 16, color = PAL.cream, align = 'left', weight = 600,
  font = 'Georgia, "Times New Roman", serif', shadow = true,
} = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(str, x, y + 1.5);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function wrapText(ctx, str, x, y, maxWidth, lineHeight, opts = {}) {
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    ctx.font = `${opts.weight || 600} ${opts.size || 16}px Georgia, serif`;
    if (ctx.measureText(test).width > maxWidth && line) {
      text(ctx, line, x, cy, opts);
      line = word;
      cy += lineHeight;
    } else line = test;
  }
  if (line) text(ctx, line, x, cy, opts);
  return cy + lineHeight;
}

// A labelled meter (HP / EXP). Returns nothing; purely painted.
export function meter(ctx, x, y, w, h, frac, color, back = 'rgba(0,0,0,0.55)') {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = back;
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * (w - 2);
  if (fw > 1) {
    rr(ctx, x + 1, y + 1, fw, h - 2, (h - 2) / 2);
    ctx.fillStyle = color;
    ctx.fill();
    rr(ctx, x + 1, y + 1, fw, (h - 2) / 2, (h - 2) / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();
  }
  rr(ctx, x, y, w, h, h / 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function hpColor(frac) {
  return frac > 0.5 ? '#58c96b' : frac > 0.25 ? '#e8b93e' : '#e05252';
}

// Brass button. `state`: normal | hover | disabled | active.
export function button(ctx, x, y, w, h, label, state = 'normal', size = 17) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (state === 'disabled') { grad.addColorStop(0, '#5c5142'); grad.addColorStop(1, '#453b2e'); }
  else if (state === 'hover' || state === 'active') { grad.addColorStop(0, '#f4c95d'); grad.addColorStop(1, '#c98f2e'); }
  else { grad.addColorStop(0, '#8a6a3b'); grad.addColorStop(1, '#6b4f27'); }
  rr(ctx, x, y + 3, w, h, 9);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = grad;
  ctx.fill();
  rr(ctx, x, y, w, h, 9);
  ctx.strokeStyle = state === 'disabled' ? '#3a3226' : '#e8c877';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    size, align: 'center', weight: 700,
    color: state === 'disabled' ? '#9a8b70' : state === 'hover' || state === 'active' ? '#3a2a12' : PAL.cream,
  });
}

export function chip(ctx, x, y, label, color) {
  ctx.font = '700 13px Georgia, serif';
  const w = ctx.measureText(label).width + 18;
  rr(ctx, x, y, w, 22, 11);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 12, { size: 13, align: 'center', weight: 700, color: '#fff8ea' });
  return w;
}

export function divider(ctx, x, y, w) {
  ctx.save();
  ctx.strokeStyle = 'rgba(201,164,92,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.fillStyle = PAL.brass;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y - 4);
  ctx.lineTo(x + w / 2 + 5, y);
  ctx.lineTo(x + w / 2, y + 4);
  ctx.lineTo(x + w / 2 - 5, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
