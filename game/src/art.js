// Ember Banner — every pixel is painted here: terrain tiles, unit sprites
// and portraits. No images, no fonts, no emoji; just canvas paths.

import { tileHash } from './rng.js';
import { rr } from './ui.js';

const TEAM = {
  player: { main: '#24708c', dark: '#174a5e', trim: '#f4c95d', cloth: '#1f7a6d', cape: '#b03a2e' },
  enemy: { main: '#7a2e2e', dark: '#4c1d1d', trim: '#c8b088', cloth: '#5c3436', cape: '#2e2a33' },
};

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

// ---- Terrain -------------------------------------------------------------

function grassBase(ctx, x, y, s, tx, ty, dark = false) {
  const even = (tx + ty) % 2 === 0;
  const grad = ctx.createLinearGradient(x, y, x, y + s);
  if (dark) { grad.addColorStop(0, even ? '#4a7a3d' : '#457238'); grad.addColorStop(1, even ? '#3d6831' : '#38602c'); }
  else { grad.addColorStop(0, even ? '#79a854' : '#72a04e'); grad.addColorStop(1, even ? '#699548' : '#628c43'); }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, s, s);
  // grass tufts
  ctx.strokeStyle = dark ? 'rgba(30,60,25,0.5)' : 'rgba(52,92,38,0.45)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const gx = x + 5 + tileHash(tx, ty, i * 3 + 1) * (s - 10);
    const gy = y + 8 + tileHash(tx, ty, i * 3 + 2) * (s - 12);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2, gy - 5);
    ctx.moveTo(gx + 2, gy);
    ctx.lineTo(gx + 3, gy - 6);
    ctx.stroke();
  }
  if (tileHash(tx, ty, 99) > 0.86) { // a lone wildflower
    const fx = x + 10 + tileHash(tx, ty, 98) * (s - 20);
    const fy = y + 10 + tileHash(tx, ty, 97) * (s - 20);
    ctx.fillStyle = tileHash(tx, ty, 96) > 0.5 ? '#f2e38a' : '#f6f0f0';
    for (let p = 0; p < 5; p++) {
      ctx.beginPath();
      ctx.arc(fx + Math.cos(p * 1.256) * 2.6, fy + Math.sin(p * 1.256) * 2.6, 2.2, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#e8a13e';
    ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, 7); ctx.fill();
  }
}

function pine(ctx, cx, baseY, h, tone) {
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(cx - 2, baseY - h * 0.16, 4, h * 0.16);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.52 - i * 0.13);
    const yTop = baseY - h * (0.32 + i * 0.26);
    const yBot = baseY - h * (0.1 + i * 0.24);
    ctx.fillStyle = shade(tone, 0.82 + i * 0.16);
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, yBot);
    ctx.quadraticCurveTo(cx - w * 0.18, (yTop + yBot) / 2, cx, yTop);
    ctx.quadraticCurveTo(cx + w * 0.18, (yTop + yBot) / 2, cx + w / 2, yBot);
    ctx.quadraticCurveTo(cx, yBot - h * 0.07, cx - w / 2, yBot);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,240,0.20)';
  ctx.beginPath();
  ctx.moveTo(cx, baseY - h);
  ctx.lineTo(cx + h * 0.1, baseY - h * 0.72);
  ctx.lineTo(cx, baseY - h * 0.78);
  ctx.closePath();
  ctx.fill();
}

function waterBase(ctx, x, y, s, tx, ty, time) {
  const grad = ctx.createLinearGradient(x, y, x + s, y + s);
  grad.addColorStop(0, '#2e6f9e');
  grad.addColorStop(0.55, '#2a6394');
  grad.addColorStop(1, '#24567f');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, s, s);
  ctx.strokeStyle = 'rgba(190,225,250,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const wy = y + 10 + i * (s / 3) + Math.sin(time * 1.6 + tx * 1.3 + i * 2.1) * 2.2;
    const wx = x + 6 + ((tileHash(tx, ty, i + 40) * 14 + time * 7) % (s - 22));
    ctx.beginPath();
    ctx.arc(wx, wy, 5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(wx + 11, wy, 5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
}

export function drawTile(ctx, ch, x, y, s, tx, ty, time) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, s, s);
  ctx.clip();
  if (ch === '~' || ch === 'B') waterBase(ctx, x, y, s, tx, ty, time);
  else if (ch === 'F') grassBase(ctx, x, y, s, tx, ty, true);
  else if (ch === '#') { ctx.fillStyle = '#6d6a63'; ctx.fillRect(x, y, s, s); }
  else grassBase(ctx, x, y, s, tx, ty);

  if (ch === '=') {
    ctx.fillStyle = '#c9b183';
    rr(ctx, x + 2, y + 5, s - 4, s - 10, 9);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,135,95,0.8)';
    for (let i = 0; i < 6; i++) {
      const sx = x + 7 + tileHash(tx, ty, i + 60) * (s - 14);
      const sy = y + 9 + tileHash(tx, ty, i + 70) * (s - 18);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 3.4, 2.4, tileHash(tx, ty, i) * 3, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(120,98,64,0.55)';
    ctx.lineWidth = 1.4;
    rr(ctx, x + 2, y + 5, s - 4, s - 10, 9);
    ctx.stroke();
  } else if (ch === 'F') {
    pine(ctx, x + s * 0.3, y + s * 0.62, s * 0.62, '#2e5c33');
    pine(ctx, x + s * 0.72, y + s * 0.55, s * 0.52, '#356b3a');
    pine(ctx, x + s * 0.52, y + s * 0.94, s * 0.72, '#2a5530');
  } else if (ch === 'H') {
    const grad = ctx.createLinearGradient(x, y, x, y + s);
    grad.addColorStop(0, '#b7a06b');
    grad.addColorStop(1, '#8f7c4e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x + 3, y + s - 4);
    ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.12, x + s - 3, y + s - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.35)';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.5, y + s * 0.1);
    ctx.lineTo(x + s * 0.72, y + s * 0.55);
    ctx.lineTo(x + s * 0.5, y + s * 0.62);
    ctx.lineTo(x + s * 0.34, y + s * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,72,40,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.2, y + s * 0.78);
    ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.6, x + s * 0.82, y + s * 0.8);
    ctx.stroke();
  } else if (ch === 'B') {
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(x, y + s * 0.16, s, s * 0.68);
    ctx.fillStyle = '#a07a50';
    for (let i = 0; i < 4; i++) ctx.fillRect(x, y + s * (0.2 + i * 0.17), s, s * 0.12);
    ctx.strokeStyle = 'rgba(70,48,28,0.65)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x, y + s * (0.16 + i * 0.17));
      ctx.lineTo(x + s, y + s * (0.16 + i * 0.17));
      ctx.stroke();
    }
    ctx.fillStyle = '#6e5236';
    ctx.fillRect(x + 3, y + s * 0.08, 5, s * 0.84);
    ctx.fillRect(x + s - 8, y + s * 0.08, 5, s * 0.84);
  } else if (ch === '#') {
    ctx.fillStyle = '#7d7a72';
    ctx.fillRect(x + 1, y + s * 0.18, s - 2, s * 0.8);
    ctx.fillStyle = '#8f8c83';
    for (let i = 0; i < 3; i++) ctx.fillRect(x + 3 + i * (s / 3), y + 3, s / 3 - 7, s * 0.17);
    ctx.strokeStyle = 'rgba(52,50,46,0.55)';
    ctx.lineWidth = 1.3;
    for (let r = 0; r < 3; r++) {
      const yy = y + s * (0.36 + r * 0.21);
      ctx.beginPath(); ctx.moveTo(x + 1, yy); ctx.lineTo(x + s - 1, yy); ctx.stroke();
      for (let cix = 0; cix < 3; cix++) {
        const xx = x + ((cix + (r % 2) * 0.5) * s) / 3 + 4;
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + s * 0.21); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 1, y + s * 0.18, s - 2, 3);
  } else if (ch === 'G') {
    ctx.fillStyle = '#7d7a72';
    ctx.fillRect(x + 1, y + 2, s - 2, s - 4);
    ctx.fillStyle = '#8f8c83';
    ctx.fillRect(x + 1, y + 2, 9, s - 4);
    ctx.fillRect(x + s - 10, y + 2, 9, s - 4);
    ctx.fillStyle = '#5e4630';
    rr(ctx, x + s * 0.28, y + s * 0.24, s * 0.44, s * 0.72, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,26,14,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + s / 2, y + s * 0.26);
    ctx.lineTo(x + s / 2, y + s * 0.96);
    ctx.stroke();
    ctx.fillStyle = '#3a3a40';
    ctx.fillRect(x + s * 0.3, y + s * 0.42, s * 0.4, 4);
    ctx.fillRect(x + s * 0.3, y + s * 0.72, s * 0.4, 4);
    // ember banner above the arch
    ctx.fillStyle = '#b03a2e';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.38, y + 3);
    ctx.lineTo(x + s * 0.62, y + 3);
    ctx.lineTo(x + s * 0.62, y + s * 0.3);
    ctx.lineTo(x + s * 0.5, y + s * 0.22);
    ctx.lineTo(x + s * 0.38, y + s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4c95d';
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s * 0.13, 3.4, 0, 7);
    ctx.fill();
  } else if (ch === 'V') {
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(x + s * 0.2, y + s * 0.42, s * 0.6, s * 0.48);
    ctx.fillStyle = '#a85f3a';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.12, y + s * 0.46);
    ctx.lineTo(x + s * 0.5, y + s * 0.14);
    ctx.lineTo(x + s * 0.88, y + s * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a4a2c';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.5, y + s * 0.14);
    ctx.lineTo(x + s * 0.88, y + s * 0.46);
    ctx.lineTo(x + s * 0.5, y + s * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5e4630';
    ctx.fillRect(x + s * 0.44, y + s * 0.62, s * 0.14, s * 0.28);
    ctx.fillStyle = '#f4c95d';
    ctx.fillRect(x + s * 0.26, y + s * 0.56, s * 0.11, s * 0.11);
    ctx.fillRect(x + s * 0.65, y + s * 0.56, s * 0.11, s * 0.11);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,55,30,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}

// ---- Unit sprites ----------------------------------------------------------

const ROBED = new Set(['mage', 'cleric', 'hexer']);
const HELMETED = new Set(['knight', 'armor', 'soldier', 'warden']);
const HOODED = new Set(['archer', 'bowman', 'hexer']);

function drawWeapon(ctx, type, hx, hy, s, team, angle) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(angle);
  if (type === 'sword') {
    ctx.fillStyle = '#d7dde2';
    ctx.beginPath();
    ctx.moveTo(-1.6, 0); ctx.lineTo(1.6, 0); ctx.lineTo(1.1, -s * 0.42); ctx.lineTo(0, -s * 0.5); ctx.lineTo(-1.1, -s * 0.42);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = team.trim;
    ctx.fillRect(-s * 0.09, -1.5, s * 0.18, 3.4);
    ctx.fillStyle = '#5e4630';
    ctx.fillRect(-1.6, 1.5, 3.2, s * 0.11);
  } else if (type === 'lance') {
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(-1.5, -s * 0.62, 3, s * 0.78);
    ctx.fillStyle = '#d7dde2';
    ctx.beginPath();
    ctx.moveTo(-3.4, -s * 0.58); ctx.lineTo(3.4, -s * 0.58); ctx.lineTo(0, -s * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = team.cloth;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.56); ctx.lineTo(s * 0.16, -s * 0.48); ctx.lineTo(0, -s * 0.4);
    ctx.closePath(); ctx.fill();
  } else if (type === 'axe') {
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(-1.6, -s * 0.44, 3.2, s * 0.6);
    ctx.fillStyle = '#c3ccd4';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46);
    ctx.quadraticCurveTo(s * 0.24, -s * 0.42, s * 0.22, -s * 0.2);
    ctx.quadraticCurveTo(s * 0.1, -s * 0.28, 0, -s * 0.26);
    ctx.closePath(); ctx.fill();
  } else if (type === 'bow') {
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -s * 0.08, s * 0.34, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,235,220,0.85)';
    ctx.lineWidth = 1.2;
    const ex = Math.cos(Math.PI * 0.42) * s * 0.34;
    const ey = Math.sin(Math.PI * 0.42) * s * 0.34;
    ctx.beginPath();
    ctx.moveTo(ex, -s * 0.08 - ey);
    ctx.lineTo(ex, -s * 0.08 + ey);
    ctx.stroke();
  } else if (type === 'tome') {
    ctx.fillStyle = '#5c3a6e';
    rr(ctx, -s * 0.11, -s * 0.3, s * 0.22, s * 0.28, 2);
    ctx.fill();
    ctx.fillStyle = '#f3e5c8';
    ctx.fillRect(-s * 0.08, -s * 0.27, s * 0.16, s * 0.22);
    ctx.fillStyle = '#f4c95d';
    ctx.beginPath(); ctx.arc(0, -s * 0.16, 3, 0, 7); ctx.fill();
  } else if (type === 'staff') {
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(-1.5, -s * 0.58, 3, s * 0.74);
    ctx.fillStyle = '#7fd8c9';
    ctx.beginPath(); ctx.arc(0, -s * 0.62, s * 0.075, 0, 7); ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -s * 0.62, s * 0.11, 0, 7); ctx.stroke();
  }
  ctx.restore();
}

function drawMount(ctx, unit, cx, baseY, s, team, bob) {
  const wyvern = unit.cls === 'wyvern';
  const pegasus = unit.cls === 'pegasus';
  const body = wyvern ? '#4a4457' : pegasus ? '#e9e4da' : '#8a5f3d';
  const dark = shade(body.startsWith('#') ? body : '#888888', 0.75);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(cx, baseY - s * 0.2 + bob, s * 0.34, s * 0.17, 0, 0, 7);
  ctx.fill();
  // neck + head
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.2, baseY - s * 0.3 + bob);
  ctx.quadraticCurveTo(cx + s * 0.42, baseY - s * 0.52 + bob, cx + s * 0.5, baseY - s * 0.44 + bob);
  ctx.lineTo(cx + s * 0.44, baseY - s * 0.3 + bob);
  ctx.quadraticCurveTo(cx + s * 0.3, baseY - s * 0.2 + bob, cx + s * 0.22, baseY - s * 0.14 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.arc(cx + s * 0.46, baseY - s * 0.43 + bob, 2, 0, 7); ctx.fill();
  // legs
  ctx.strokeStyle = dark;
  ctx.lineWidth = s * 0.07;
  ctx.lineCap = 'round';
  for (const lx of [-0.24, -0.12, 0.16, 0.27]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * lx, baseY - s * 0.12 + bob);
    ctx.lineTo(cx + s * lx + (lx > 0 ? 2 : -2), baseY - 1);
    ctx.stroke();
  }
  // tail / mane
  ctx.strokeStyle = wyvern ? '#37324a' : pegasus ? '#cbb8e8' : '#5e4030';
  ctx.lineWidth = s * 0.06;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.32, baseY - s * 0.26 + bob);
  ctx.quadraticCurveTo(cx - s * 0.46, baseY - s * 0.12 + bob, cx - s * (wyvern ? 0.52 : 0.42), baseY - s * 0.02);
  ctx.stroke();
  if (pegasus || wyvern) {
    const flap = Math.sin(performance.now() / 260 + unit.id) * s * 0.05;
    ctx.fillStyle = wyvern ? 'rgba(70,60,95,0.92)' : 'rgba(246,242,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.02, baseY - s * 0.34 + bob);
    ctx.quadraticCurveTo(cx - s * 0.4, baseY - s * 0.78 + flap, cx - s * 0.52, baseY - s * 0.66 + flap);
    ctx.quadraticCurveTo(cx - s * 0.34, baseY - s * 0.5 + bob, cx - s * 0.4, baseY - s * 0.38 + bob);
    ctx.quadraticCurveTo(cx - s * 0.18, baseY - s * 0.42 + bob, cx - s * 0.02, baseY - s * 0.34 + bob);
    ctx.fill();
    ctx.strokeStyle = wyvern ? 'rgba(40,34,60,0.7)' : 'rgba(180,165,220,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // saddle blanket in team cloth
  ctx.fillStyle = team.cloth;
  rr(ctx, cx - s * 0.17, baseY - s * 0.36 + bob, s * 0.34, s * 0.17, 3);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawUnit(ctx, unit, cx, baseY, s, time, opts = {}) {
  const team = TEAM[unit.side];
  const bob = Math.sin(time * 2.6 + unit.id * 1.7) * 1.6;
  const face = unit.face || (unit.side === 'player' ? 1 : -1);
  ctx.save();
  ctx.globalAlpha = unit.fade;
  if (opts.acted) ctx.globalAlpha = unit.fade * 0.55;
  // shadow
  ctx.fillStyle = 'rgba(20,30,15,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 2, s * 0.3, s * 0.09, 0, 0, 7);
  ctx.fill();

  ctx.translate(cx, 0);
  ctx.scale(face, 1);
  ctx.translate(-cx, 0);

  const mounted = unit.mounted;
  const hipY = baseY - (mounted ? s * 0.34 : s * 0.3) + bob;
  if (mounted) drawMount(ctx, unit, cx, baseY, s, team, bob);

  // cape for the lord and bosses
  if (unit.lord || unit.boss) {
    ctx.fillStyle = team.cape;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.13, hipY - s * 0.34);
    ctx.quadraticCurveTo(cx - s * 0.34, hipY - s * 0.05, cx - s * 0.26, baseY - s * 0.04 + bob);
    ctx.lineTo(cx - s * 0.05, hipY + s * 0.02);
    ctx.closePath();
    ctx.fill();
  }

  if (!mounted) {
    // legs / robe skirt
    if (ROBED.has(unit.cls)) {
      ctx.fillStyle = shade(team.cloth, 0.85);
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.15, hipY - s * 0.08);
      ctx.lineTo(cx + s * 0.15, hipY - s * 0.08);
      ctx.lineTo(cx + s * 0.21, baseY - 1);
      ctx.lineTo(cx - s * 0.21, baseY - 1);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = shade(team.dark, 1.1);
      ctx.lineWidth = s * 0.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.07, hipY);
      ctx.lineTo(cx - s * 0.11, baseY - 2);
      ctx.moveTo(cx + s * 0.07, hipY);
      ctx.lineTo(cx + s * 0.13, baseY - 2);
      ctx.stroke();
      ctx.fillStyle = '#4a3626';
      ctx.fillRect(cx - s * 0.17, baseY - 4, s * 0.13, 4);
      ctx.fillRect(cx + s * 0.07, baseY - 4, s * 0.13, 4);
    }
  }

  // torso
  const torsoTop = hipY - s * 0.36;
  const torsoGrad = ctx.createLinearGradient(cx - s * 0.18, torsoTop, cx + s * 0.18, hipY);
  torsoGrad.addColorStop(0, shade(team.main, 1.25));
  torsoGrad.addColorStop(0.55, team.main);
  torsoGrad.addColorStop(1, team.dark);
  ctx.fillStyle = ROBED.has(unit.cls) ? shade(team.cloth, 1.05) : torsoGrad;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.17, torsoTop + s * 0.05);
  ctx.quadraticCurveTo(cx, torsoTop - s * 0.04, cx + s * 0.17, torsoTop + s * 0.05);
  ctx.lineTo(cx + s * 0.13, hipY + s * 0.04);
  ctx.lineTo(cx - s * 0.13, hipY + s * 0.04);
  ctx.closePath();
  ctx.fill();
  // chest plate / sash + belt
  if (!ROBED.has(unit.cls)) {
    ctx.fillStyle = 'rgba(230,238,244,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.11, torsoTop + s * 0.07);
    ctx.lineTo(cx + s * 0.11, torsoTop + s * 0.07);
    ctx.lineTo(cx + s * 0.07, hipY - s * 0.06);
    ctx.lineTo(cx - s * 0.07, hipY - s * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = team.trim;
    ctx.beginPath(); ctx.arc(cx, torsoTop + s * 0.16, s * 0.045, 0, 7); ctx.fill();
  } else {
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.1, torsoTop + s * 0.06);
    ctx.lineTo(cx + s * 0.08, hipY - s * 0.02);
    ctx.stroke();
  }
  ctx.fillStyle = '#4a3626';
  ctx.fillRect(cx - s * 0.14, hipY - s * 0.015, s * 0.28, s * 0.055);
  ctx.fillStyle = team.trim;
  ctx.fillRect(cx - 3, hipY - s * 0.015, 6, s * 0.055);

  // pauldrons
  ctx.fillStyle = shade(team.main, 1.35);
  for (const px of [-0.17, 0.17]) {
    ctx.beginPath();
    ctx.arc(cx + s * px, torsoTop + s * 0.07, s * 0.085, Math.PI, 0);
    ctx.fill();
  }

  // shield on the left arm for shield-bearers
  if (['knight', 'armor', 'banneret', 'soldier', 'warden'].includes(unit.cls)) {
    const sx = cx - s * 0.24, sy = torsoTop + s * 0.14;
    ctx.fillStyle = shade(team.main, 0.9);
    ctx.beginPath();
    ctx.moveTo(sx - s * 0.09, sy);
    ctx.lineTo(sx + s * 0.09, sy);
    ctx.lineTo(sx + s * 0.09, sy + s * 0.2);
    ctx.quadraticCurveTo(sx, sy + s * 0.32, sx - s * 0.09, sy + s * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = team.trim;
    ctx.beginPath(); ctx.arc(sx, sy + s * 0.12, s * 0.04, 0, 7); ctx.fill();
  }

  // weapon arm (front) — angle swings with the lunge
  const swing = opts.swing || 0;
  const handX = cx + s * 0.2 + swing * s * 0.1;
  const handY = torsoTop + s * 0.24 - Math.abs(swing) * s * 0.08;
  ctx.strokeStyle = shade(team.main, 1.1);
  ctx.lineWidth = s * 0.085;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.15, torsoTop + s * 0.1);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.fillStyle = unit.skin;
  ctx.beginPath(); ctx.arc(handX, handY, s * 0.05, 0, 7); ctx.fill();
  const baseAngle = unit.weapon.type === 'bow' ? -0.5 : unit.weapon.type === 'lance' ? 0.35 : 0.55;
  drawWeapon(ctx, unit.weapon.type, handX, handY, s, team, baseAngle - swing * 1.5);

  // head
  const headY = torsoTop - s * 0.13;
  ctx.fillStyle = unit.skin;
  ctx.beginPath();
  ctx.arc(cx, headY, s * 0.145, 0, 7);
  ctx.fill();
  // eyes
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(cx + s * 0.055, headY + s * 0.01, 1.9, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx - s * 0.045, headY + s * 0.01, 1.9, 0, 7); ctx.fill();

  if (HELMETED.has(unit.cls)) {
    ctx.fillStyle = unit.cls === 'warden' ? '#3c3a44' : '#aeb8c0';
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.015, s * 0.16, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(cx + s * 0.16, headY + s * 0.05);
    ctx.lineTo(cx - s * 0.16, headY + s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = team.cloth; // plume
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.02, headY - s * 0.17);
    ctx.quadraticCurveTo(cx - s * 0.22, headY - s * 0.2, cx - s * 0.24, headY - s * 0.02);
    ctx.quadraticCurveTo(cx - s * 0.1, headY - s * 0.08, cx + s * 0.03, headY - s * 0.12);
    ctx.closePath();
    ctx.fill();
    if (unit.cls === 'warden') { // horned helm
      ctx.strokeStyle = '#d8cfb8';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * s * 0.14, headY - s * 0.1);
        ctx.quadraticCurveTo(cx + dir * s * 0.26, headY - s * 0.16, cx + dir * s * 0.27, headY - s * 0.3);
        ctx.stroke();
      }
    }
  } else if (HOODED.has(unit.cls)) {
    ctx.fillStyle = shade(team.cloth, 0.9);
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.02, s * 0.175, Math.PI * 0.85, Math.PI * 2.15);
    ctx.quadraticCurveTo(cx + s * 0.1, headY + s * 0.16, cx, headY + s * 0.13);
    ctx.quadraticCurveTo(cx - s * 0.12, headY + s * 0.15, cx - s * 0.17, headY + s * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = unit.hair;
    ctx.beginPath();
    ctx.arc(cx + s * 0.02, headY - s * 0.07, s * 0.11, Math.PI, 0);
    ctx.fill();
  } else {
    // hair with a side sweep; the lord wears a circlet
    ctx.fillStyle = unit.hair;
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.035, s * 0.155, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(cx + s * 0.13, headY + s * 0.1, cx + s * 0.09, headY + s * 0.16);
    ctx.lineTo(cx + s * 0.05, headY - s * 0.02);
    ctx.quadraticCurveTo(cx - s * 0.05, headY - s * 0.09, cx - s * 0.14, headY + s * 0.02);
    ctx.quadraticCurveTo(cx - s * 0.16, headY + s * 0.14, cx - s * 0.12, headY + s * 0.2);
    ctx.lineTo(cx - s * 0.15, headY - s * 0.02);
    ctx.closePath();
    ctx.fill();
    if (unit.lord) {
      ctx.strokeStyle = '#f4c95d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, headY - s * 0.045, s * 0.15, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#e05a4a';
      ctx.beginPath(); ctx.arc(cx, headY - s * 0.19, 3.2, 0, 7); ctx.fill();
    }
  }

  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash) * unit.fade;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(cx, (torsoTop + baseY) / 2, s * 0.26, s * 0.42, 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

// Bust portrait for the unit card.
export function drawPortrait(ctx, unit, x, y, w, h) {
  const team = TEAM[unit.side];
  ctx.save();
  rr(ctx, x, y, w, h, 10);
  ctx.clip();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, unit.side === 'player' ? '#2c5a6e' : '#5e2c2c');
  grad.addColorStop(1, '#241a12');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  // banner rays behind the bust
  ctx.fillStyle = 'rgba(244,201,93,0.13)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + h * 0.52);
    const a = Math.PI + (i / 6) * Math.PI;
    ctx.lineTo(x + w / 2 + Math.cos(a - 0.09) * w, y + h * 0.52 + Math.sin(a - 0.09) * w);
    ctx.lineTo(x + w / 2 + Math.cos(a + 0.09) * w, y + h * 0.52 + Math.sin(a + 0.09) * w);
    ctx.closePath();
    ctx.fill();
  }
  const cx = x + w / 2;
  const s = h * 1.05;
  // shoulders / torso
  const torsoGrad = ctx.createLinearGradient(cx - s * 0.3, y, cx + s * 0.3, y + h);
  torsoGrad.addColorStop(0, shade(team.main, 1.3));
  torsoGrad.addColorStop(1, team.dark);
  ctx.fillStyle = ROBED.has(unit.cls) ? shade(team.cloth, 1.1) : torsoGrad;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.34, y + h + 4);
  ctx.quadraticCurveTo(cx - s * 0.32, y + h * 0.62, cx - s * 0.16, y + h * 0.56);
  ctx.lineTo(cx + s * 0.16, y + h * 0.56);
  ctx.quadraticCurveTo(cx + s * 0.32, y + h * 0.62, cx + s * 0.34, y + h + 4);
  ctx.closePath();
  ctx.fill();
  if (!ROBED.has(unit.cls)) {
    ctx.fillStyle = 'rgba(230,238,244,0.9)';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.15, y + h * 0.6);
    ctx.lineTo(cx + s * 0.15, y + h * 0.6);
    ctx.lineTo(cx + s * 0.1, y + h + 4);
    ctx.lineTo(cx - s * 0.1, y + h + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = team.trim;
    ctx.beginPath(); ctx.arc(cx, y + h * 0.72, s * 0.045, 0, 7); ctx.fill();
  } else {
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.13, y + h * 0.58);
    ctx.lineTo(cx + s * 0.1, y + h + 4);
    ctx.stroke();
  }
  // head
  const headY = y + h * 0.36;
  ctx.fillStyle = unit.skin;
  ctx.beginPath();
  ctx.ellipse(cx, headY, s * 0.155, s * 0.185, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(cx - s * 0.055, headY + s * 0.01, 2.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + s * 0.055, headY + s * 0.01, 2.6, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,50,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, headY + s * 0.075, s * 0.045, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  if (HELMETED.has(unit.cls)) {
    ctx.fillStyle = unit.cls === 'warden' ? '#3c3a44' : '#aeb8c0';
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.03, s * 0.175, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(cx + s * 0.175, headY + s * 0.06);
    ctx.lineTo(cx - s * 0.175, headY + s * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = team.cloth;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.02, headY - s * 0.2);
    ctx.quadraticCurveTo(cx - s * 0.26, headY - s * 0.24, cx - s * 0.28, headY - s * 0.02);
    ctx.quadraticCurveTo(cx - s * 0.12, headY - s * 0.1, cx + s * 0.03, headY - s * 0.14);
    ctx.closePath();
    ctx.fill();
    if (unit.cls === 'warden') {
      ctx.strokeStyle = '#d8cfb8';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * s * 0.15, headY - s * 0.12);
        ctx.quadraticCurveTo(cx + dir * s * 0.3, headY - s * 0.18, cx + dir * s * 0.31, headY - s * 0.34);
        ctx.stroke();
      }
    }
  } else if (HOODED.has(unit.cls)) {
    ctx.fillStyle = shade(team.cloth, 0.9);
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.03, s * 0.2, Math.PI * 0.82, Math.PI * 2.18);
    ctx.quadraticCurveTo(cx + s * 0.13, headY + s * 0.2, cx, headY + s * 0.16);
    ctx.quadraticCurveTo(cx - s * 0.15, headY + s * 0.19, cx - s * 0.2, headY + s * 0.02);
    ctx.closePath();
    ctx.fill();
    // face opening inside the hood
    ctx.fillStyle = unit.skin;
    ctx.beginPath();
    ctx.ellipse(cx, headY + s * 0.015, s * 0.115, s * 0.14, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#2b2118';
    ctx.beginPath(); ctx.arc(cx - s * 0.042, headY + s * 0.02, 2.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + s * 0.042, headY + s * 0.02, 2.4, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,50,0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, headY + s * 0.08, s * 0.038, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.fillStyle = unit.hair;
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.055, s * 0.115, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(cx, headY - s * 0.1, cx - s * 0.115, headY - s * 0.05);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = unit.hair;
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.04, s * 0.17, Math.PI * 0.94, Math.PI * 2.06);
    ctx.quadraticCurveTo(cx + s * 0.15, headY + s * 0.12, cx + s * 0.13, headY + s * 0.26);
    ctx.lineTo(cx + s * 0.1, headY + s * 0.0);
    ctx.quadraticCurveTo(cx + s * 0.02, headY - s * 0.09, cx - s * 0.09, headY - s * 0.03);
    ctx.quadraticCurveTo(cx - s * 0.13, headY + s * 0.1, cx - s * 0.12, headY + s * 0.28);
    ctx.lineTo(cx - s * 0.16, headY + s * 0.02);
    ctx.closePath();
    ctx.fill();
    if (unit.lord) {
      ctx.strokeStyle = '#f4c95d';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(cx, headY - s * 0.05, s * 0.17, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#e05a4a';
      ctx.beginPath(); ctx.arc(cx, headY - s * 0.22, 4, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
  rr(ctx, x, y, w, h, 10);
  ctx.strokeStyle = 'rgba(201,164,92,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}
