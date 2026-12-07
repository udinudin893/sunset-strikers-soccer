// Sunset Strikers — ai.js
// One job: the brains of the nine players you do not control — teammates, opponents
// and both goalkeepers. Decisions tick at aiThinkHz; movement runs every frame.

import { PITCH, TUNE, TEAMS, FORMATION } from './config.js';
import { pitchLeft, pitchRight, pitchTop, pitchBottom, goalCenterY, dist, clamp, movePlayerToward } from './physics.js';

export function formationSpot(team, slot, ball) {
  // A formation slot, shifted toward the ball so the shape breathes with play.
  const attacksRight = team.attacks === 1;
  const fx = attacksRight ? slot.fx : 1 - slot.fx;
  let x = pitchLeft + fx * PITCH.w;
  let y = pitchTop + slot.fy * PITCH.h;
  if (slot.role !== 'GK') {
    x += clamp((ball.x - (pitchLeft + PITCH.w / 2)) * 0.22, -90, 90);
    y += clamp((ball.y - (pitchTop + PITCH.h / 2)) * 0.18, -70, 70);
  }
  return { x, y };
}

function goalTargetX(team) {
  // The x of the goal this team attacks.
  return team.attacks === 1 ? pitchRight : pitchLeft;
}

function opponentGoalY() {
  return goalCenterY;
}

// Pick the best pass receiver: open, ahead of the ball, roughly in the aim direction.
export function choosePassTarget(carrier, mates, aimX, aimY) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    if (m === carrier || m.role === 'GK') continue;
    const dx = m.x - carrier.x;
    const dy = m.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 40 || d > 520) continue;
    const aimLen = Math.hypot(aimX, aimY) || 1;
    const dot = (dx * aimX + dy * aimY) / (d * aimLen); // 1 = straight at the aim
    const attacks = TEAMS[carrier.team].attacks;
    const forward = (m.x - carrier.x) * attacks; // progress up the pitch
    const score = dot * 2 + forward / 400 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

export class Brain {
  constructor() {
    this.thinkAt = 0;
    this.plans = new Map(); // player -> {tx, ty, speed, kind}
  }

  think(players, ball, owner, dt, now, api) {
    // api: { shoot(player, power), passBall(player) } — actions the brain may trigger.
    this.thinkAt -= dt;
    if (this.thinkAt > 0) return;
    this.thinkAt = 1 / TUNE.aiThinkHz;

    for (const p of players) {
      if (p.controlled) continue; // the human's player is not ours to move
      const teamId = p.team;
      const team = TEAMS[teamId]; // the team object: attacks, colours, goal
      const mates = players.filter((q) => q.team === teamId);
      const foes = players.filter((q) => q.team !== teamId);
      const slot = FORMATION[p.slot];
      const home = formationSpot(team, slot, ball);
      const iAmCarrier = owner === p;
      const myTeamHasBall = owner && owner.team === teamId;
      const ballLoose = !owner;

      if (p.role === 'GK') {
        // Track the ball along the mouth, stay on the line; dive at a fast incoming shot.
        const gx = team.attacks === 1 ? pitchLeft + 26 : pitchRight - 26;
        const gy = clamp(ball.y, goalCenterY - 62, goalCenterY + 62);
        let tx = gx;
        let ty = gy;
        let speed = TUNE.playerMaxSpeed * 0.85;
        const ballSpeed = Math.hypot(ball.vx, ball.vy);
        const headingAtMe =
          (team.attacks === 1 && ball.vx < -250) || (team.attacks === -1 && ball.vx > 250);
        if (ballSpeed > 480 && headingAtMe && dist(p.x, p.y, ball.x, ball.y) < TUNE.keeperDiveRange) {
          // Dive at where the ball will cross the line — with a keeper's error,
          // so a well-placed shot to the far post still beats the dive.
          const t = Math.abs((gx - ball.x) / (ball.vx || 1));
          tx = gx;
          ty = clamp(ball.y + ball.vy * t + (Math.random() - 0.5) * 56, goalCenterY - 85, goalCenterY + 85);
          speed = TUNE.playerMaxSpeed * 1.5;
        }
        this.plans.set(p, { tx, ty, speed, kind: 'gk' });
        continue;
      }

      if (iAmCarrier) {
        const gx = goalTargetX(team);
        const gy = opponentGoalY();
        const dGoal = dist(p.x, p.y, gx, gy);
        const presser = foes.reduce((best, q) =>
          !best || dist(q.x, q.y, p.x, p.y) < dist(best.x, best.y, p.x, p.y) ? q : best, null);
        const pressed = presser && dist(presser.x, presser.y, p.x, p.y) < TUNE.aiPassPressure;
        if (pressed && Math.random() < 0.75) {
          const aimX = gx - p.x;
          const aimY = (gy - p.y) + (Math.random() - 0.5) * 160;
          const target = choosePassTarget(p, mates, aimX, aimY);
          if (target) {
            api.passBall(p, target);
            this.plans.set(p, { tx: home.x, ty: home.y, speed: TUNE.playerMaxSpeed * 0.8, kind: 'support' });
            continue;
          }
        }
        if (dGoal < TUNE.aiShootRange && Math.random() < 0.5) {
          api.shoot(p, 0.45 + Math.random() * 0.5);
          this.plans.set(p, { tx: home.x, ty: home.y, speed: TUNE.playerMaxSpeed * 0.8, kind: 'support' });
          continue;
        }
        // Dribble at the goal, steering around the nearest defender.
        let tx = gx;
        let ty = gy + (Math.random() - 0.5) * 60;
        if (presser) {
          const away = Math.atan2(p.y - presser.y, p.x - presser.x);
          tx = p.x + Math.cos(away) * 120 + (gx - p.x) * 0.25;
          ty = p.y + Math.sin(away) * 120;
        }
        this.plans.set(p, { tx, ty, speed: TUNE.playerMaxSpeed * 0.92, kind: 'dribble' });
        continue;
      }

      if (myTeamHasBall) {
        // Support the carrier: push up the pitch, spread wide, stay onside of the ball.
        const ahead = clamp(ball.x + team.attacks * (90 + p.slot * 40), pitchLeft + 40, pitchRight - 40);
        const laneY = pitchTop + ((p.slot % 3) + 0.5) * (PITCH.h / 3) + (p.slot % 2 === 0 ? -40 : 40);
        this.plans.set(p, {
          tx: clamp(ahead, pitchLeft + 30, pitchRight - 30),
          ty: clamp(laneY, pitchTop + 30, pitchBottom - 30),
          speed: TUNE.playerMaxSpeed * 0.85,
          kind: 'support',
        });
        continue;
      }

      if (ballLoose) {
        // Chase the loose ball if I am the closest of my team; otherwise hold shape.
        const closestMate = mates
          .filter((q) => q.role !== 'GK')
          .reduce((best, q) => (!best || dist(q.x, q.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? q : best), null);
        if (closestMate === p) {
          this.plans.set(p, { tx: ball.x, ty: ball.y, speed: TUNE.playerMaxSpeed, kind: 'chase' });
        } else {
          this.plans.set(p, { tx: home.x, ty: home.y, speed: TUNE.playerMaxSpeed * 0.85, kind: 'shape' });
        }
        continue;
      }

      // Defending: the closest outfielder presses the carrier, the rest mark goal-side.
      const closestMate = mates
        .filter((q) => q.role !== 'GK')
        .reduce((best, q) => (!best || dist(q.x, q.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? q : best), null);
      if (closestMate === p) {
        this.plans.set(p, { tx: ball.x, ty: ball.y, speed: TUNE.playerMaxSpeed * 1.02, kind: 'press' });
      } else {
        const gx = team.attacks === 1 ? pitchLeft : pitchRight;
        const mx = ball.x + (gx - ball.x) * 0.35;
        const my = ball.y + (goalCenterY - ball.y) * 0.3;
        this.plans.set(p, {
          tx: clamp(mx, pitchLeft + 30, pitchRight - 30),
          ty: clamp(my, pitchTop + 30, pitchBottom - 30),
          speed: TUNE.playerMaxSpeed * 0.85,
          kind: 'mark',
        });
      }
    }
  }

  // Run every frame: move each AI player toward its current plan.
  drive(players, dt) {
    for (const p of players) {
      if (p.controlled) continue;
      const plan = this.plans.get(p);
      if (!plan) continue;
      movePlayerToward(p, plan.tx, plan.ty, dt, plan.speed);
    }
  }
}
