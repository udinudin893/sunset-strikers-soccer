// Sunset Strikers — physics.js
// One job: how the ball and the players move, collide and score. No drawing here.

import { PITCH, PLAYER_R, BALL_R, TUNE } from './config.js';

export const pitchLeft = PITCH.x;
export const pitchRight = PITCH.x + PITCH.w;
export const pitchTop = PITCH.y;
export const pitchBottom = PITCH.y + PITCH.h;
export const goalTop = PITCH.y + (PITCH.h - PITCH.goalMouth) / 2;
export const goalBottom = goalTop + PITCH.goalMouth;
export const goalCenterY = PITCH.y + PITCH.h / 2;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Move one player toward a target point at up to `speed`, with acceleration feel.
export function movePlayerToward(p, tx, ty, dt, speed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    p.vx *= Math.pow(0.0001, dt);
    p.vy *= Math.pow(0.0001, dt);
    return;
  }
  const want = Math.min(speed, d * 6);
  const ax = (dx / d) * TUNE.playerAccel;
  const ay = (dy / d) * TUNE.playerAccel;
  p.vx += ax * dt;
  p.vy += ay * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > want) {
    p.vx = (p.vx / sp) * want;
    p.vy = (p.vy / sp) * want;
  }
  if (Math.hypot(p.vx, p.vy) > 30) p.facing = Math.atan2(p.vy, p.vx);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

// Integrate the ball: friction, height (shots rise and fall), and the arena boards.
// The touchlines and the goal lines are boards, so the ball never leaves play —
// except through a goal mouth, which scores. Returns 'goalA' | 'goalB' | 'post' | null.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-TUNE.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Shot height: rises on a shot, gravity pulls it back down.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  const inMouth = ball.y > goalTop + 2 && ball.y < goalBottom - 2;
  // Goal mouths: the ball crosses the line and scores.
  if (ball.x < pitchLeft - BALL_R && inMouth) return 'goalB'; // into Ember's goal: Harbor scores
  if (ball.x > pitchRight + BALL_R && inMouth) return 'goalA'; // into Harbor's goal: Ember scores
  // Posts: the edges of the mouth bounce the ball back with a ping.
  if (ball.x < pitchLeft + BALL_R && !inMouth) {
    ball.x = pitchLeft + BALL_R;
    ball.vx = Math.abs(ball.vx) * 0.62;
    return 'post';
  }
  if (ball.x > pitchRight - BALL_R && !inMouth) {
    ball.x = pitchRight - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 0.62;
    return 'post';
  }
  if (ball.y < pitchTop + BALL_R) {
    ball.y = pitchTop + BALL_R;
    ball.vy = Math.abs(ball.vy) * 0.62;
  }
  if (ball.y > pitchBottom - BALL_R) {
    ball.y = pitchBottom - BALL_R;
    ball.vy = -Math.abs(ball.vy) * 0.62;
  }
  // Keep the ball from travelling far behind the goal line outside the mouth.
  if (ball.x < pitchLeft - 2 && !inMouth) ball.x = pitchLeft - 2;
  if (ball.x > pitchRight + 2 && !inMouth) ball.x = pitchRight + 2;
  return null;
}

// Players are soft circles: push each other apart so they never overlap.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// A loose ball near a player is trapped: it stops at their feet and they own it.
// Returns the player who trapped it, or null. A ball flying high (z) cannot be trapped.
export function tryTrap(ball, players, owner) {
  if (owner) return owner;
  if (ball.z > 26) return null;
  if (Math.hypot(ball.vx, ball.vy) > 700) return null; // too hot to control first time
  let best = null;
  let bestD = TUNE.trapRadius;
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// A defender standing on the carrier challenges for the ball. Returns true when
// the tackle wins it: the ball pops loose in front of the defender.
export function tryTackle(ball, carrier, challenger, now, state) {
  if (!carrier || !challenger || carrier.team === challenger.team) return false;
  if (dist(carrier.x, carrier.y, challenger.x, challenger.y) > TUNE.tackleRange) return false;
  if (now - state.lastTackleAt < TUNE.tackleCooldown) return false;
  state.lastTackleAt = now;
  if (Math.random() > TUNE.tackleLooseChance) return false;
  const ang = Math.atan2(carrier.y - challenger.y, carrier.x - challenger.x);
  ball.vx = Math.cos(ang) * 300 + challenger.vx * 0.4;
  ball.vy = Math.sin(ang) * 300 + challenger.vy * 0.4;
  ball.x = challenger.x + Math.cos(ang) * (PLAYER_R + BALL_R + 2);
  ball.y = challenger.y + Math.sin(ang) * (PLAYER_R + BALL_R + 2);
  return true;
}

// Kick the ball from a player toward a point, with speed and optional lift.
export function kickBall(ball, fromX, fromY, toX, toY, speed, lift = 0) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.min(speed, TUNE.ballMaxSpeed);
  ball.vx = (dx / d) * sp;
  ball.vy = (dy / d) * sp;
  ball.vz = lift;
  ball.x = fromX + (dx / d) * (PLAYER_R + BALL_R + 2);
  ball.y = fromY + (dy / d) * (PLAYER_R + BALL_R + 2);
}
