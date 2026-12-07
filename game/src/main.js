// Sunset Strikers — main.js
// One job: the match itself — the state machine, the human's player, shooting and
// passing, the clock, the stats and the demo hook the playtest uses. Drawing lives
// in render.js, brains in ai.js, movement in physics.js.

import { CANVAS_W, CANVAS_H, PITCH, MATCH_SECONDS, PLAYER_R, BALL_R, TEAMS, FORMATION, TUNE } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Brain, choosePassTarget, formationSpot } from './ai.js';
import {
  pitchLeft, pitchRight, pitchTop, pitchBottom, goalCenterY,
  clamp, dist, stepBall, separatePlayers, tryTrap, tryTackle, kickBall,
} from './physics.js';
import { drawGame } from './render.js';

const NAMES = {
  A: ['Raka', 'Dimas', 'Sena', 'Bimo', 'Arka'],
  B: ['Noor', 'Luka', 'Milo', 'Tomas', 'Iker'],
};

const params = new URLSearchParams(location.search);
let matchDuration = Number(params.get('duration')) || MATCH_SECONDS;
if (!Number.isFinite(matchDuration) || matchDuration < 5) matchDuration = MATCH_SECONDS;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const sounds = new SoundBank();
const brain = new Brain();

const state = {
  phase: 'title', // title | countdown | play | goal | fulltime
  paused: false,
  elapsed: 0,
  scoreA: 0,
  scoreB: 0,
  shotsA: 0,
  shotsB: 0,
  passesA: 0,
  passesB: 0,
  possA: 0,
  possB: 0,
  phaseT: 0, // seconds spent in the current phase
  goalText: '',
  lastTackleAt: -10,
  charge: 0,
  charging: false,
  now: 0,
};

const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
let players = [];
let owner = null; // the player currently carrying the ball, or null when it is loose
let lastTouch = null; // last player to shoot, pass or trap — named on the goal banner
let controlled = null; // the Ember player the human drives
let passInFlight = null; // { to } while a pass is travelling
let lastSaveAt = -10;
let trail = [];
let particles = [];

function makePlayers() {
  const list = [];
  for (const teamId of ['A', 'B']) {
    const team = TEAMS[teamId];
    FORMATION.forEach((slot, i) => {
      const spot = formationSpot(team, slot, { x: pitchLeft + PITCH.w / 2, y: goalCenterY });
      list.push({
        team: teamId,
        slot: i,
        role: slot.role,
        num: slot.num,
        name: NAMES[teamId][i],
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        stamina: 100,
        facing: team.attacks === 1 ? 0 : Math.PI,
        charge: 0,
        controlled: false,
      });
    });
  }
  return list;
}

function kickoff(kickingTeamId) {
  players = makePlayers();
  const kicker = players.find((p) => p.team === kickingTeamId && p.role === 'FW');
  ball.x = pitchLeft + PITCH.w / 2;
  ball.y = goalCenterY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  owner = kicker;
  passInFlight = null;
  trail = [];
  particles = [];
  state.charge = 0;
  state.charging = false;
  setControlled(nearestEmberToBall());
}

function setControlled(p) {
  if (controlled) controlled.controlled = false;
  controlled = p;
  if (controlled) controlled.controlled = true;
}

function nearestEmberToBall() {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== 'A' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best || players.find((p) => p.team === 'A');
}

function startMatch() {
  state.scoreA = 0;
  state.scoreB = 0;
  state.shotsA = 0;
  state.shotsB = 0;
  state.passesA = 0;
  state.passesB = 0;
  state.possA = 0;
  state.possB = 0;
  state.elapsed = 0;
  state.phase = 'countdown';
  state.phaseT = 0;
  kickoff('A');
  sounds.ensure();
  sounds.whistle('short');
}

function endMatch() {
  state.phase = 'fulltime';
  state.phaseT = 0;
  sounds.whistle('fulltime');
  sounds.cheer(state.scoreA !== state.scoreB);
}

function celebrateGoal(scoringTeamId, scorer) {
  if (scoringTeamId === 'A') state.scoreA++;
  else state.scoreB++;
  state.phase = 'goal';
  state.phaseT = 0;
  state.goalText = `${scorer.name}  ·  No. ${scorer.num}  ·  ${TEAMS[scoringTeamId].fullName}`;
  sounds.goal();
  // Confetti bursts from the goal that was just beaten.
  const gx = scoringTeamId === 'A' ? pitchRight : pitchLeft;
  const colors = ['#ffd23e', '#ff7a1a', '#ffffff', '#19b8c4', '#ff5d8f'];
  for (let i = 0; i < 130; i++) {
    particles.push({
      x: gx + (Math.random() - 0.5) * 90,
      y: goalCenterY + (Math.random() - 0.5) * 150,
      vx: (Math.random() - 0.5) * 320 + (scoringTeamId === 'A' ? -120 : 120),
      vy: -Math.random() * 320 - 40,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
      s: 5 + Math.random() * 7,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1.6 + Math.random() * 0.9,
    });
  }
}

// --- Shooting and passing (shared by the human and the AI) ---

function shoot(player, power) {
  if (owner !== player) return;
  const team = TEAMS[player.team];
  const gx = team.attacks === 1 ? pitchRight : pitchLeft;
  // Aim at the goal mouth, biased by the mouse when the human shoots: the mouse
  // can pick the whole mouth, so a placed shot to the far post beats the keeper.
  let aimY = goalCenterY + (Math.random() - 0.5) * 70;
  if (player.controlled) {
    aimY = goalCenterY + clamp((input.mouseY - goalCenterY) * 0.55, -70, 70);
  }
  const speed = TUNE.shootBaseSpeed + power * TUNE.shootChargeSpeed;
  kickBall(ball, player.x, player.y, gx, aimY, speed, 90 + power * 260);
  lastTouch = player;
  owner = null;
  passInFlight = null;
  if (player.team === 'A') state.shotsA++;
  else state.shotsB++;
  sounds.kick(0.4 + power * 0.6);
}

function passBall(player, target) {
  if (owner !== player || !target) return;
  const lead = 0.32; // lead the receiver: pass to where they will be
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  kickBall(ball, player.x, player.y, tx, ty, TUNE.passSpeed, 0);
  lastTouch = player;
  owner = null;
  passInFlight = { to: target };
  sounds.pass();
}

function humanPass() {
  if (owner !== controlled || !controlled) return;
  const mates = players.filter((p) => p.team === 'A');
  const aimX = input.mouseX - controlled.x;
  const aimY = input.mouseY - controlled.y;
  const target = choosePassTarget(controlled, mates, aimX, aimY);
  if (target) passBall(controlled, target);
}

// --- The human's player, every frame ---

function driveHuman(dt) {
  if (!controlled) return;
  if (owner !== controlled) {
    controlled.charge = 0;
    state.charging = false;
    state.charge = 0;
  }
  const mv = input.moveVector();
  const sprinting = input.sprinting && controlled.stamina > TUNE.staminaMinSprint && (mv.x !== 0 || mv.y !== 0);
  if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - TUNE.staminaDrain * dt);
  else controlled.stamina = Math.min(100, controlled.stamina + TUNE.staminaRegen * dt);

  const max = TUNE.playerMaxSpeed * (sprinting ? TUNE.sprintMultiplier : 1);
  controlled.vx += mv.x * TUNE.playerAccel * dt;
  controlled.vy += mv.y * TUNE.playerAccel * dt;
  const sp = Math.hypot(controlled.vx, controlled.vy);
  if (sp > max) {
    controlled.vx = (controlled.vx / sp) * max;
    controlled.vy = (controlled.vy / sp) * max;
  }
  if (sp < 12 && mv.x === 0 && mv.y === 0) {
    controlled.vx = 0;
    controlled.vy = 0;
  }
  controlled.x += controlled.vx * dt;
  controlled.y += controlled.vy * dt;
  if (mv.x !== 0 || mv.y !== 0) controlled.facing = Math.atan2(mv.y, mv.x);

  // Charging a shot: hold SPACE, release to fire.
  if (owner === controlled) {
    if (input.down('Space')) {
      if (!state.charging) {
        state.charging = true;
        state.charge = 0;
      }
      state.charge = Math.min(TUNE.shootMaxCharge, state.charge + dt);
    } else if (state.charging) {
      state.charging = false;
      shoot(controlled, state.charge / TUNE.shootMaxCharge);
      state.charge = 0;
    }
    if (input.wasPressed('KeyX') || input.wasPressed('KeyK')) humanPass();
    if (input.mouseClicked) {
      // Click shoots at the cursor: a quick, aimed finish.
      kickBall(ball, controlled.x, controlled.y, input.mouseX, input.mouseY,
        TUNE.shootBaseSpeed + 180, 120);
      lastTouch = controlled;
      owner = null;
      passInFlight = null;
      state.shotsA++;
      sounds.kick(0.8);
    }
    controlled.charge = state.charging ? state.charge / TUNE.shootMaxCharge : 0;
  }
  if (input.wasPressed('KeyQ') || input.wasPressed('Tab')) {
    const next = nearestEmberToBall();
    if (next && next !== controlled) setControlled(next);
  }
}

function clampPlayersToPitch() {
  for (const p of players) {
    p.x = clamp(p.x, pitchLeft + PLAYER_R, pitchRight - PLAYER_R);
    p.y = clamp(p.y, pitchTop + PLAYER_R, pitchBottom - PLAYER_R);
  }
}

function update(dt) {
  state.now += dt * 1000;

  if (input.wasPressed('KeyM')) {
    sounds.ensure();
    state.muted = sounds.toggleMute();
  }

  if (state.phase === 'title') {
    if (input.wasPressed('Enter') || input.wasPressed('NumpadEnter') || input.mouseClicked) {
      sounds.ensure();
      sounds.click();
      startMatch();
    }
    input.consume();
    return;
  }

  if (input.wasPressed('KeyP') && (state.phase === 'play' || state.phase === 'countdown' || state.phase === 'goal')) {
    state.paused = !state.paused;
  }
  if (state.paused) {
    input.consume();
    return;
  }

  if (state.phase === 'fulltime') {
    if (input.wasPressed('KeyR') || input.wasPressed('Enter') || input.wasPressed('NumpadEnter')) {
      sounds.click();
      startMatch();
    }
    input.consume();
    return;
  }

  state.phaseT += dt;

  if (state.phase === 'countdown') {
    if (state.phaseT >= TUNE.kickoffCountdownSeconds) {
      state.phase = 'play';
      state.phaseT = 0;
    }
    input.consume();
    return;
  }

  if (state.phase === 'goal') {
    // Confetti keeps falling while the crowd celebrates.
    for (const pt of particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 520 * dt;
      pt.rot += pt.vr * dt;
    }
    particles = particles.filter((pt) => pt.life > 0);
    if (state.phaseT >= TUNE.goalCelebrateSeconds) {
      // The team that conceded kicks off.
      kickoff(state.scoreA > state.scoreB ? 'B' : 'A');
      state.phase = 'countdown';
      state.phaseT = 0;
    }
    input.consume();
    return;
  }

  // --- phase 'play' ---
  state.elapsed += dt;
  if (state.elapsed >= matchDuration) {
    endMatch();
    input.consume();
    return;
  }

  // The ball follows its carrier's feet.
  if (owner) {
    const moving = Math.hypot(owner.vx, owner.vy) > 20;
    const ang = moving ? Math.atan2(owner.vy, owner.vx) : owner.facing;
    ball.x = owner.x + Math.cos(ang) * TUNE.dribbleOffset;
    ball.y = owner.y + Math.sin(ang) * TUNE.dribbleOffset;
    ball.z = 0;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    if (owner.team === 'A') state.possA += dt;
    else state.possB += dt;
  } else {
    const result = stepBall(ball, dt);
    if (result === 'goalA' || result === 'goalB') {
      const scorer = result === 'goalA' ? 'A' : 'B';
      const shooter = lastTouch && lastTouch.team === scorer
        ? lastTouch
        : players.find((p) => p.team === scorer && p.role === 'FW') || players[0];
      celebrateGoal(scorer, shooter);
      input.consume();
      return;
    }
    if (result === 'post') sounds.post();
    // Trap the loose ball.
    const trapper = tryTrap(ball, players, owner);
    if (trapper) {
      lastTouch = trapper;
      if (passInFlight && passInFlight.to === trapper) {
        if (trapper.team === 'A') state.passesA++;
        else state.passesB++;
      }
      passInFlight = null;
      owner = trapper;
      if (trapper.team === 'A') setControlled(trapper);
    } else if (Math.hypot(ball.vx, ball.vy) > 500 && ball.z < 22) {
      // A goalkeeper save: a hot, low shot the keeper reaches is parried, not trapped.
      const gk = players.find((p) => p.role === 'GK'
        && ((ball.vx < 0 && p.team === 'A') || (ball.vx > 0 && p.team === 'B'))
        && dist(p.x, p.y, ball.x, ball.y) < 30);
      if (gk && state.now / 1000 - lastSaveAt > 0.5) {
        lastSaveAt = state.now / 1000;
        ball.vx = -ball.vx * 0.45;
        ball.vy = (Math.random() - 0.5) * 420;
        ball.vz = 120;
        ball.x += Math.sign(ball.vx || 1) * 12;
        sounds.kick(0.5);
      }
    }
  }

  // Tackles: any opponent standing on the carrier can win it back.
  if (owner) {
    for (const foe of players) {
      if (foe.team === owner.team) continue;
      if (tryTackle(ball, owner, foe, state.now / 1000, state)) {
        owner = null;
        passInFlight = null;
        state.charging = false;
        state.charge = 0;
        sounds.kick(0.3);
        break;
      }
    }
  }

  // Control follows the ball for the human side.
  if (!owner || owner.team === 'B') {
    const next = nearestEmberToBall();
    if (next && next !== controlled) setControlled(next);
  } else if (owner.team === 'A' && owner !== controlled) {
    setControlled(owner);
  }

  driveHuman(dt);
  brain.think(players, ball, owner, dt, state.now / 1000, { shoot, passBall });
  brain.drive(players, dt);
  separatePlayers(players);
  clampPlayersToPitch();

  // Ball trail for the render.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 9) trail.shift();
  } else if (trail.length > 0) {
    trail.shift();
  }

  input.consume();
}

function frame(t) {
  const dt = Math.min(1 / 30, (t - (frame.last || t)) / 1000 || 1 / 60);
  frame.last = t;
  update(dt);
  const possTotal = Math.max(0.001, state.possA + state.possB);
  drawGame(ctx, {
    phase: state.phase,
    paused: state.paused,
    muted: sounds.muted,
    players,
    ball,
    trail,
    particles,
    now: state.now,
    scoreA: state.scoreA,
    scoreB: state.scoreB,
    elapsed: state.elapsed,
    duration: matchDuration,
    shotsA: state.shotsA,
    shotsB: state.shotsB,
    passesA: state.passesA,
    passesB: state.passesB,
    possA: Math.round((state.possA / possTotal) * 100),
    possB: Math.round((state.possB / possTotal) * 100),
    goalText: state.goalText,
  });
  requestAnimationFrame(frame);
}

// --- Demo hook: used by the maker's own playtest and screenshots. ---
// It only sets up real game states (score, clock, ball) — the game then plays on.
window.__soccer = {
  phase: () => state.phase,
  snapshot: () => ({
    phase: state.phase,
    scoreA: state.scoreA,
    scoreB: state.scoreB,
    elapsed: state.elapsed,
    duration: matchDuration,
    shotsA: state.shotsA,
    shotsB: state.shotsB,
    passesA: state.passesA,
    passesB: state.passesB,
    ball: { x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy },
    owner: owner ? { team: owner.team, num: owner.num, name: owner.name } : null,
    controlled: controlled ? { team: controlled.team, num: controlled.num } : null,
    players: players.map((p) => ({ team: p.team, num: p.num, role: p.role, x: p.x, y: p.y, vx: p.vx, vy: p.vy })),
  }),
  start: () => startMatch(),
  setDuration: (s) => {
    matchDuration = s;
  },
  demo: (o = {}) => {
    if (typeof o.scoreA === 'number') state.scoreA = o.scoreA;
    if (typeof o.scoreB === 'number') state.scoreB = o.scoreB;
    if (typeof o.elapsed === 'number') state.elapsed = o.elapsed;
    if (o.ball) {
      owner = null;
      passInFlight = null;
      Object.assign(ball, { x: o.ball.x, y: o.ball.y, z: 0, vx: o.ball.vx || 0, vy: o.ball.vy || 0, vz: 0 });
    }
    if (o.ownerTeam) {
      owner = players.find((p) => p.team === o.ownerTeam && p.role === 'FW') || null;
      if (owner) {
        // Test setup: place the carrier where the drill needs them; the ball
        // follows their feet and the shot itself is played for real.
        if (o.carrierAt) {
          owner.x = o.carrierAt.x;
          owner.y = o.carrierAt.y;
          owner.vx = 0;
          owner.vy = 0;
        }
        if (o.ownerTeam === 'A') setControlled(owner);
      }
    }
    if (o.phase === 'goal') {
      state.goalText = o.goalText || 'ARKA  ·  No. 5  ·  Ember FC';
      state.phase = 'goal';
      state.phaseT = 0;
      for (let i = 0; i < 60; i++) {
        particles.push({
          x: pitchRight + (Math.random() - 0.5) * 90,
          y: goalCenterY + (Math.random() - 0.5) * 150,
          vx: (Math.random() - 0.5) * 300,
          vy: -Math.random() * 300,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 12,
          s: 5 + Math.random() * 7,
          color: ['#ffd23e', '#ff7a1a', '#ffffff', '#19b8c4'][i % 4],
          life: 1.6 + Math.random() * 0.9,
        });
      }
    } else if (o.phase) {
      state.phase = o.phase;
      state.phaseT = 0;
    }
  },
};

// Boot: the title screen waits for the human; ?autostart=1 goes straight to kickoff.
kickoff('A');
state.phase = 'title';
if (params.get('autostart') === '1') startMatch();
requestAnimationFrame(frame);
