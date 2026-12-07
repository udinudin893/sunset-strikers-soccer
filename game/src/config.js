// Sunset Strikers — config.js
// One job: every tunable number, team identity and pitch geometry in one place.

export const CANVAS_W = 1280;
export const CANVAS_H = 800;

// The pitch lives inside the stadium frame; the HUD sits above it.
export const PITCH = {
  x: 80,
  y: 118,
  w: 1120,
  h: 602,
  goalMouth: 150, // height of the goal opening
  goalDepth: 34,
};

export const MATCH_SECONDS = 120; // real seconds of play = a full 90:00 on the clock
export const DISPLAY_MINUTES = 90;

export const PLAYER_R = 16;
export const BALL_R = 8;

export const TEAMS = {
  A: {
    id: 'A',
    name: 'EMBER',
    fullName: 'Ember FC',
    color: '#ff7a1a', // sunset orange
    dark: '#c24e00',
    trim: '#ffd23e',
    attacks: 1, // attacks the right-hand goal
    homeGoalX: PITCH.x,
  },
  B: {
    id: 'B',
    name: 'HARBOR',
    fullName: 'Harbor FC',
    color: '#19b8c4', // harbour teal
    dark: '#0b6f78',
    trim: '#e8fbff',
    attacks: -1, // attacks the left-hand goal
    homeGoalX: PITCH.x + PITCH.w,
  },
};

// Formation slots (fractions of the pitch, measured from the team's own goal line).
// Roles: GK, DF, DF, MF, FW — a 5-a-side shape with a high forward.
export const FORMATION = [
  { role: 'GK', num: 1, fx: 0.045, fy: 0.5 },
  { role: 'DF', num: 2, fx: 0.22, fy: 0.26 },
  { role: 'DF', num: 3, fx: 0.22, fy: 0.74 },
  { role: 'MF', num: 4, fx: 0.44, fy: 0.5 },
  { role: 'FW', num: 5, fx: 0.62, fy: 0.5 },
];

export const TUNE = {
  playerAccel: 2400,
  playerMaxSpeed: 265,
  sprintMultiplier: 1.38,
  staminaDrain: 30, // per second while sprinting
  staminaRegen: 17, // per second while not sprinting
  staminaMinSprint: 12,
  ballFriction: 0.62, // per second, exponential damping
  ballMaxSpeed: 980,
  dribbleOffset: 24, // ball sits this far ahead of its carrier
  passSpeed: 620,
  shootBaseSpeed: 560,
  shootChargeSpeed: 420, // extra speed at full charge
  shootMaxCharge: 0.55, // seconds to full charge
  tackleRange: 30,
  tackleCooldown: 0.45,
  tackleLooseChance: 0.34, // per challenge tick while in contact
  trapRadius: 26,
  aiThinkHz: 10,
  aiShootRange: 330,
  aiPassPressure: 58,
  keeperDiveRange: 300,
  goalCelebrateSeconds: 2.8,
  kickoffCountdownSeconds: 1.0,
};
