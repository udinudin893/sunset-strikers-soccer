// Sunset Strikers — render.js
// One job: everything the eye sees — the stadium, the pitch, the players, the ball,
// the scoreboard, the banners and the title and full-time screens. No game logic here.

import { CANVAS_W, CANVAS_H, PITCH, PLAYER_R, BALL_R, TEAMS, DISPLAY_MINUTES } from './config.js';
import { pitchLeft, pitchRight, pitchTop, pitchBottom, goalTop, goalBottom, goalCenterY } from './physics.js';

// Deterministic crowd: the same faces in the same seats every run.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLORS = ['#ffd9a0', '#ff9d76', '#c9e7ff', '#fff3c4', '#ffb3c1', '#b8f1cc', '#e6d6ff'];
const crowd = [];
{
  const rnd = mulberry32(20261207);
  for (let i = 0; i < 900; i++) {
    const band = rnd();
    let x;
    let y;
    if (band < 0.42) { // top stand
      x = 30 + rnd() * (CANVAS_W - 60);
      y = 18 + rnd() * 72;
    } else if (band < 0.84) { // bottom stand
      x = 30 + rnd() * (CANVAS_W - 60);
      y = CANVAS_H - 92 + rnd() * 72;
    } else if (band < 0.92) { // left stand
      x = 12 + rnd() * 44;
      y = 120 + rnd() * 560;
    } else { // right stand
      x = CANVAS_W - 56 + rnd() * 44;
      y = 120 + rnd() * 560;
    }
    crowd.push({ x, y, c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], r: 2.4 + rnd() * 2.2, ph: rnd() * Math.PI * 2 });
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStadium(ctx, celebrating) {
  // Dusk sky over the stands.
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  sky.addColorStop(0, '#1b1440');
  sky.addColorStop(0.45, '#3b1d5e');
  sky.addColorStop(1, '#120e2a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Floodlight glow in the four corners.
  for (const [fx, fy] of [[70, 40], [CANVAS_W - 70, 40], [70, CANVAS_H - 40], [CANVAS_W - 70, CANVAS_H - 40]]) {
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 190);
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.5)');
    glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 190, fy - 190, 380, 380);
  }

  // The crowd, bouncing when a goal goes in.
  for (const fan of crowd) {
    const jump = celebrating ? Math.abs(Math.sin(Date.now() / 130 + fan.ph)) * 7 : 0;
    ctx.fillStyle = fan.c;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - jump, fan.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stand boards.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(24, 96, CANVAS_W - 48, 4);
  ctx.fillRect(24, CANVAS_H - 100, CANVAS_W - 48, 4);
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(pitchLeft + (i * PITCH.w) / 14, pitchTop, PITCH.w / 14 + 1, PITCH.h);
  }
  // Subtle vignette so the ball reads at speed.
  const vig = ctx.createRadialGradient(640, 420, 200, 640, 420, 720);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(pitchLeft, pitchTop, PITCH.w, PITCH.h);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(pitchLeft, pitchTop, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(pitchLeft + PITCH.w / 2, pitchTop);
  ctx.lineTo(pitchLeft + PITCH.w / 2, pitchBottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pitchLeft + PITCH.w / 2, goalCenterY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(pitchLeft + PITCH.w / 2, goalCenterY, 5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? pitchLeft : pitchRight;
    const boxW = 150;
    const boxH = 330;
    const sixW = 62;
    const sixH = 190;
    ctx.strokeRect(Math.min(gx, gx + dir * boxW), goalCenterY - boxH / 2, boxW, boxH);
    ctx.strokeRect(Math.min(gx, gx + dir * sixW), goalCenterY - sixH / 2, sixW, sixH);
    const spotX = gx + dir * 108;
    ctx.beginPath();
    ctx.arc(spotX, goalCenterY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(spotX, goalCenterY, 62, dir === 1 ? -0.93 : Math.PI - 0.93, dir === 1 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }

  // Corner arcs.
  for (const [cx, cy, a0] of [
    [pitchLeft, pitchTop, 0], [pitchRight, pitchTop, Math.PI / 2],
    [pitchRight, pitchBottom, Math.PI], [pitchLeft, pitchBottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? pitchLeft : pitchRight;
    const netX = dir === 1 ? gx - PITCH.goalDepth : gx;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(netX, goalTop, PITCH.goalDepth, PITCH.goalMouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let y = goalTop; y <= goalBottom; y += 12) {
      ctx.beginPath();
      ctx.moveTo(netX, y);
      ctx.lineTo(netX + PITCH.goalDepth, y);
      ctx.stroke();
    }
    for (let x = netX; x <= netX + PITCH.goalDepth; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, goalTop);
      ctx.lineTo(x, goalBottom);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, goalTop);
    ctx.lineTo(gx, goalBottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx, goalTop, 4, 0, Math.PI * 2);
    ctx.arc(gx, goalBottom, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
}

function drawPlayer(ctx, p, now) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R * 0.85, PLAYER_R * 0.9, PLAYER_R * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled player: a gold ring and a marker.
  if (p.controlled) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(now / 240) * 3;
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 16 + bob);
    ctx.lineTo(p.x - 8, p.y - PLAYER_R - 27 + bob);
    ctx.lineTo(p.x + 8, p.y - PLAYER_R - 27 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // Shirt.
  ctx.fillStyle = team.color;
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Shirt trim + number.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R - 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 1);
  // Facing tick.
  const fa = Math.atan2(p.vy, p.vx);
  if (Math.hypot(p.vx, p.vy) > 30) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(fa) * (PLAYER_R - 2), p.y + Math.sin(fa) * (PLAYER_R - 2));
    ctx.lineTo(p.x + Math.cos(fa) * (PLAYER_R + 7), p.y + Math.sin(fa) * (PLAYER_R + 7));
    ctx.stroke();
  }
  // Shot-charge ring around the controlled player while SPACE is held.
  if (p.charge > 0) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 10, -Math.PI / 2, -Math.PI / 2 + p.charge * Math.PI * 2);
    ctx.stroke();
  }
  // Stamina bar under the controlled player.
  if (p.controlled) {
    const w = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, p.x - w / 2, p.y + PLAYER_R + 9, w, 6, 3);
    ctx.fill();
    ctx.fillStyle = p.stamina > 30 ? '#7dff8a' : '#ff5d5d';
    roundRect(ctx, p.x - w / 2 + 1, p.y + PLAYER_R + 10, (w - 2) * Math.max(0, p.stamina / 100), 4, 2);
    ctx.fill();
  }
}

function drawBall(ctx, ball, trail) {
  // Motion trail when the ball is flying.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (trail.length > 1 && speed > 260) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (const pt of trail) ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }
  // Shadow on the grass, shrinking as the ball rises.
  const shScale = Math.max(0.4, 1 - ball.z / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 6, BALL_R * shScale, BALL_R * 0.45 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1c1c1c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Pentagon patches so the ball reads at speed.
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 5, by - 3, 1.8, 0, Math.PI * 2);
  ctx.arc(ball.x + 5, by - 3, 1.8, 0, Math.PI * 2);
  ctx.arc(ball.x - 4, by + 4, 1.8, 0, Math.PI * 2);
  ctx.arc(ball.x + 4, by + 4, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, particles) {
  for (const pt of particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.s / 2, -pt.s / 4, pt.s, pt.s / 2);
    ctx.restore();
  }
}

export function formatClock(elapsedSeconds, durationSeconds) {
  const total = Math.min(DISPLAY_MINUTES * 60, (elapsedSeconds / durationSeconds) * DISPLAY_MINUTES * 60);
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function drawScoreboard(ctx, s) {
  const w = 560;
  const x = (CANVAS_W - w) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(8, 10, 26, 0.88)';
  roundRect(ctx, x, y, w, 78, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, 78, 12);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Team names.
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillStyle = TEAMS.A.color;
  ctx.fillText('EMBER', x + 105, y + 26);
  ctx.fillStyle = TEAMS.B.color;
  ctx.fillText('HARBOR', x + w - 105, y + 26);
  // Score.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(`${s.scoreA}  —  ${s.scoreB}`, x + w / 2, y + 28);
  // Clock + phase label.
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = s.phase === 'fulltime' ? '#ffd23e' : '#e8fbff';
  const label = s.phase === 'fulltime' ? 'FULL TIME' : formatClock(s.elapsed, s.duration);
  ctx.fillText(label, x + w / 2, y + 62);
  ctx.font = '13px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText('SUNSET STRIKERS · 5-A-SIDE', x + 105, y + 62);
  ctx.fillText(s.shotsA + ' SHOTS · ' + s.shotsB + ' SHOTS', x + w - 105, y + 62);
}

function drawHints(ctx, s) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  const hints = s.phase === 'title'
    ? 'ENTER or click — kick off'
    : 'WASD / arrows — move · SHIFT — sprint · SPACE — shoot (hold to charge) · X — pass · click — shoot at cursor · Q — switch player · P — pause · M — mute';
  ctx.fillText(hints, 28, CANVAS_H - 22);
  ctx.textAlign = 'right';
  ctx.fillText(s.muted ? 'MUTED (M)' : '', CANVAS_W - 28, CANVAS_H - 22);
}

function drawBanner(ctx, title, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const scale = 1 + 0.06 * Math.sin(Date.now() / 160);
  ctx.translate(CANVAS_W / 2, 330);
  ctx.scale(scale, scale);
  ctx.font = 'bold 92px Arial, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(title, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(title, 0, 0);
  if (sub) {
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(sub, 0, 64);
    ctx.fillStyle = '#fff';
    ctx.fillText(sub, 0, 64);
  }
  ctx.restore();
}

function drawTitle(ctx, s) {
  ctx.fillStyle = 'rgba(8, 8, 26, 0.62)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText('SUNSET STRIKERS', CANVAS_W / 2, 250);
  const grad = ctx.createLinearGradient(0, 200, 0, 300);
  grad.addColorStop(0, '#ffd23e');
  grad.addColorStop(1, '#ff7a1a');
  ctx.fillStyle = grad;
  ctx.fillText('SUNSET STRIKERS', CANVAS_W / 2, 250);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('EMBER FC  vs  HARBOR FC  ·  5-a-side under the lights', CANVAS_W / 2, 318);
  ctx.font = '19px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('A full 90 minutes in two. Pass, sprint, shoot — first to the final whistle wins.', CANVAS_W / 2, 356);
  ctx.font = '17px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('Move  WASD / arrows      Sprint  SHIFT      Shoot  SPACE (hold to charge)      Pass  X', CANVAS_W / 2, 420);
  ctx.fillText('Aim with the mouse — click to shoot at the cursor      Switch player  Q      Pause  P', CANVAS_W / 2, 448);
  const blink = Math.sin(Date.now() / 280) > -0.2;
  if (blink) {
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('— PRESS ENTER OR CLICK TO KICK OFF —', CANVAS_W / 2, 520);
  }
  ctx.font = '15px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('You play EMBER (orange), left to right. Stamina drains on sprint — spend it on the break.', CANVAS_W / 2, 580);
}

function drawFullTime(ctx, s) {
  ctx.fillStyle = 'rgba(8, 8, 26, 0.66)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const w = 620;
  const h = 380;
  const x = (CANVAS_W - w) / 2;
  const y = 190;
  ctx.fillStyle = 'rgba(10, 12, 30, 0.94)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 16);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px Arial, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('FULL TIME', CANVAS_W / 2, y + 52);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`EMBER  ${s.scoreA} — ${s.scoreB}  HARBOR`, CANVAS_W / 2, y + 112);
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillStyle = s.scoreA > s.scoreB ? TEAMS.A.color : s.scoreB > s.scoreA ? TEAMS.B.color : '#e8fbff';
  const verdict = s.scoreA > s.scoreB
    ? 'Ember FC take the sunset derby!'
    : s.scoreB > s.scoreA
      ? 'Harbor FC steal it at the death!'
      : 'Honours even under the lights.';
  ctx.fillText(verdict, CANVAS_W / 2, y + 152);

  ctx.font = '19px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const rows = [
    ['Shots', `${s.shotsA} — ${s.shotsB}`],
    ['Passes completed', `${s.passesA} — ${s.passesB}`],
    ['Possession', `${s.possA}% — ${s.possB}%`],
  ];
  let ry = y + 208;
  for (const [label, val] of rows) {
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 90, ry);
    ctx.textAlign = 'right';
    ctx.fillText(val, x + w - 90, ry);
    ry += 34;
  }
  const blink = Math.sin(Date.now() / 280) > -0.2;
  if (blink) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Press R or ENTER to play again', CANVAS_W / 2, y + h - 36);
  }
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 8, 26, 0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 56px Arial, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('PAUSED', CANVAS_W / 2, CANVAS_H / 2 - 10);
  ctx.font = '20px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Press P to resume', CANVAS_W / 2, CANVAS_H / 2 + 40);
}

// The single entry point the game loop calls every frame.
export function drawGame(ctx, s) {
  drawStadium(ctx, s.phase === 'goal');
  drawPitch(ctx);
  drawGoals(ctx);
  // Players, furthest from the ball first so the carrier draws on top.
  const sorted = [...s.players].sort((a, b) => {
    const da = Math.hypot(a.x - s.ball.x, a.y - s.ball.y);
    const db = Math.hypot(b.x - s.ball.x, b.y - s.ball.y);
    return db - da;
  });
  for (const p of sorted) drawPlayer(ctx, p, s.now);
  drawBall(ctx, s.ball, s.trail);
  drawConfetti(ctx, s.particles);
  drawScoreboard(ctx, s);
  drawHints(ctx, s);

  if (s.phase === 'title') drawTitle(ctx, s);
  if (s.phase === 'goal' && s.goalText) drawBanner(ctx, 'GOAL!', s.goalText, '#ffd23e');
  if (s.phase === 'countdown') drawBanner(ctx, 'KICK OFF', '', '#ffffff');
  if (s.phase === 'fulltime') drawFullTime(ctx, s);
  if (s.paused) drawPaused(ctx);
}
