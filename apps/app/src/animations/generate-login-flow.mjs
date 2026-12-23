#!/usr/bin/env node
/**
 * Login art: the list and the kanban are already filled. Service bubbles
 * inflate, spill drops into the Tacker hub, and merged bubbles fly into
 * the views. Only after they land do the rows and cards move, then a row
 * and a card are pressed, and the bubbles return through the hub.
 *
 *   node apps/app/src/animations/generate-login-flow.mjs
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  TYPE,
  argb,
  createScene,
  encodeRive,
} from '../../../../.cursor/skills/rive/rive-writer.mjs';

const INK = '#1C1917';
const ACCENT = '#744245';
const PAPER = '#FFFFFF';

const FPS = 60;
const DURATION = 748;
const WIDTH = 400;
const HEIGHT = 520;
const HUB = { x: 208, y: 236 };
const INFLATE = 22;
const POP = 18;
const RESET = 710;
const HIDE = DURATION - RESET;

const SOURCES = [
  {
    id: 'jira',
    color: '#2684FF',
    size: 90,
    lives: [{ birth: 10, pop: 644, x: 78, y: 132 }],
  },
  {
    id: 'gitlab',
    color: '#FC6D26',
    size: 86,
    lives: [{ birth: 28, pop: 648, x: 318, y: 126 }],
  },
  {
    id: 'slack',
    color: '#2EB67D',
    size: 86,
    lives: [{ birth: 46, pop: 652, x: 64, y: 246 }],
  },
  {
    id: 'github',
    color: '#24292F',
    size: 80,
    lives: [{ birth: 64, pop: 656, x: 214, y: 108 }],
  },
  {
    id: 'chatgpt',
    color: '#111111',
    size: 74,
    lives: [{ birth: 82, pop: 660, x: 336, y: 232 }],
  },
  {
    id: 'figma',
    color: '#A259FF',
    size: 66,
    lives: [{ birth: 100, pop: 664, x: 150, y: 168 }],
  },
  {
    id: 'claude',
    color: '#D97757',
    size: 80,
    lives: [{ birth: 118, pop: 666, x: 292, y: 318 }],
  },
];

const VIEWS = [
  { id: 'list', x: 118, y: 438, w: 132, h: 108 },
  { id: 'kanban', x: 286, y: 438, w: 148, h: 108 },
];

const MERGES = [
  { grow: 248, fly: 284, travel: 62, view: 0 },
  { grow: 272, fly: 308, travel: 62, view: 1 },
];

const RETURN_FROM_VIEW = [
  { view: 0, start: 540, travel: 46 },
  { view: 1, start: 552, travel: 46 },
];
const RETURN_TO_SERVICE_START = 604;
const RETURN_TO_SERVICE_TRAVEL = 46;
const RETURN_TO_SERVICE_STAGGER = 4;

const AMBIENT = [
  { x: 168, y: 72, r: 11, appear: 18, pop: 210 },
  { x: 268, y: 76, r: 8, appear: 36, pop: 248 },
  { x: 368, y: 188, r: 9, appear: 54, pop: 286 },
  { x: 36, y: 176, r: 10, appear: 72, pop: 324 },
  { x: 42, y: 348, r: 12, appear: 90, pop: 362 },
  { x: 356, y: 348, r: 11, appear: 108, pop: 400 },
  { x: 248, y: 352, r: 8, appear: 126, pop: 438 },
  { x: 176, y: 318, r: 7, appear: 144, pop: 476 },
  { x: 300, y: 188, r: 6, appear: 162, pop: 514 },
];

const LIST_ROW_W = 78;
const LIST_ROWS = [{ y: -28 }, { y: -8 }, { y: 12 }, { y: 32 }];

const KANBAN_CARDS = [
  { col: 0, slot: 0 },
  { col: 0, slot: 1 },
  { col: 0, slot: 2 },
  { col: 1, slot: 0 },
  { col: 1, slot: 1 },
  { col: 2, slot: 0 },
  { col: 2, slot: 1 },
];

// Same spark as Icon `spark` and favicon.svg: viewBox 0 0 16 16, stroke 1.6, round join.
const SPARK_SCALE = 18 / 5.4;
const SPARK = [
  [8, 2.6],
  [8.9, 6.4],
  [12.8, 7.3],
  [8.9, 8.2],
  [8, 12],
  [7.1, 8.2],
  [3.2, 7.3],
  [7.1, 6.4],
].map(([x, y]) => ({ x: (x - 8) * SPARK_SCALE, y: (y - 8) * SPARK_SCALE }));
const SPARK_STROKE = 1.6 * SPARK_SCALE;

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const lerp = (from, to, t) => from + (to - from) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
const quad = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
const round = (value) => Math.round(value * 1000) / 1000;

const loopHide = (frame) => 1 - easeInOut(clamp01((frame - RESET) / HIDE));

const sampledKeys = (stateAt, property) => {
  const keys = [];
  for (let frame = 0; frame <= DURATION; frame += 2) {
    keys.push([frame, round(stateAt(frame)[property])]);
  }
  return keys.filter(
    ([, value], index) =>
      index === 0 ||
      index === keys.length - 1 ||
      value !== keys[index - 1][1] ||
      value !== keys[index + 1][1],
  );
};

const lifeAt = (source, frame) => {
  for (const life of source.lives) {
    if (frame >= life.birth && frame < life.pop + POP) return life;
  }
  return null;
};

const bubblePose = (source, frame) => {
  const life = lifeAt(source, frame);
  if (!life) {
    const rest = source.lives[0];
    return { x: rest.x, y: rest.y, scale: 0, opacity: 0, rotation: 0 };
  }
  const phase = source.lives.indexOf(life);
  const bobX = Math.sin(frame * 0.035 + phase * 1.7) * 5;
  const bobY = Math.cos(frame * 0.028 + phase) * 6;
  const wobble = Math.sin(frame * 0.04 + phase) * 0.05;
  if (frame < life.pop) {
    const grow = clamp01((frame - life.birth) / INFLATE);
    return {
      x: life.x + bobX * grow,
      y: life.y + bobY * grow,
      scale: Math.max(0, easeOutBack(grow)),
      opacity: clamp01((frame - life.birth) / 8),
      rotation: wobble,
    };
  }
  const t = clamp01((frame - life.pop) / POP);
  const burst = t < 0.3 ? 1 + 0.32 * (t / 0.3) : 1.32 * (1 - easeOutCubic((t - 0.3) / 0.7));
  return {
    x: life.x + bobX,
    y: life.y + bobY,
    scale: Math.max(0, burst),
    opacity: t < 0.3 ? 1 : 1 - (t - 0.3) / 0.7,
    rotation: wobble,
  };
};

const ringState = (life) => (frame) => {
  if (frame < life.pop || frame > life.pop + 22) {
    return { x: life.x, y: life.y, scale: 1, opacity: 0 };
  }
  const t = (frame - life.pop) / 22;
  return {
    x: life.x,
    y: life.y,
    scale: 1 + 0.55 * easeOutCubic(t),
    opacity: 0.65 * (1 - t),
  };
};

const flashState = (life) => (frame) => {
  if (frame < life.pop || frame > life.pop + 12) {
    return { x: life.x, y: life.y, scale: 0.6, opacity: 0 };
  }
  const t = (frame - life.pop) / 12;
  return {
    x: life.x,
    y: life.y,
    scale: 0.7 + 0.75 * t,
    opacity: 0.5 * (1 - t),
  };
};

const scatterState = (life, angle, dist) => (frame) => {
  if (frame < life.pop || frame > life.pop + 26) {
    return { x: life.x, y: life.y, opacity: 0, scale: 0.4 };
  }
  const t = easeOutCubic((frame - life.pop) / 26);
  return {
    x: life.x + Math.cos(angle) * dist * t,
    y: life.y + Math.sin(angle) * dist * t - 8 * t,
    opacity: 1 - t,
    scale: 1 - 0.4 * t,
  };
};

const flyState = (start, travel, from, to, bend) => (frame) => {
  const end = start + travel;
  if (frame <= start || frame >= end) {
    return {
      x: frame < start ? from.x : to.x,
      y: frame < start ? from.y : to.y,
      opacity: 0,
      scale: 0.4,
    };
  }
  const t = easeInOut((frame - start) / travel);
  const fadeIn = clamp01((frame - start) / 6);
  const fadeOut = 1 - clamp01((frame - (end - 8)) / 8);
  const cx = (from.x + to.x) / 2 + bend.x;
  const cy = (from.y + to.y) / 2 + bend.y;
  return {
    x: quad(from.x, cx, to.x, t),
    y: quad(from.y, cy, to.y, t),
    opacity: Math.min(fadeIn, fadeOut),
    scale: 0.7 + 0.35 * Math.sin(Math.PI * t),
  };
};

const mergeState = (spec) => (frame) => {
  const view = VIEWS[spec.view];
  const land = spec.fly + spec.travel;
  if (frame < spec.grow || frame >= land) {
    return { x: HUB.x, y: HUB.y, scale: 0, opacity: 0 };
  }
  if (frame < spec.fly) {
    const grow = easeOutBack(clamp01((frame - spec.grow) / (spec.fly - spec.grow)));
    return {
      x: HUB.x,
      y: HUB.y + 8,
      scale: Math.max(0, grow),
      opacity: clamp01((frame - spec.grow) / 8),
    };
  }
  const t = easeInOut((frame - spec.fly) / spec.travel);
  const fadeOut = 1 - clamp01((frame - (land - 10)) / 10);
  const from = { x: HUB.x, y: HUB.y + 8 };
  const to = { x: view.x, y: view.y };
  return {
    x: quad(from.x, (from.x + to.x) / 2 + (spec.view === 0 ? -18 : 18), to.x, t),
    y: quad(from.y, (from.y + to.y) / 2 + 12, to.y, t),
    scale: 1 - 0.25 * t,
    opacity: fadeOut,
  };
};

const hubState = (arrivals) => (frame) => {
  const pulse = arrivals.reduce((sum, at) => {
    const t = frame - at;
    if (t < 0 || t > 16) return sum;
    return sum + Math.sin((Math.PI * t) / 16);
  }, 0);
  const settle = easeInOut(clamp01((frame - RESET) / HIDE));
  const liveScale = 1 + 0.03 * Math.sin(frame * 0.05) + 0.12 * Math.min(1, pulse);
  return {
    opacity: 1,
    scale: lerp(liveScale, 1, settle),
    rotation: (Math.PI * frame) / DURATION,
  };
};

const listRowState = (index, arrive) => (frame) => {
  const home = LIST_ROWS[index].y;
  const partner = LIST_ROWS[index ^ 2].y;
  const go = easeInOut(clamp01((frame - (arrive + (index % 2) * 36)) / 32));
  const back = easeInOut(clamp01((frame - (arrive + 84)) / 28));
  const y = lerp(lerp(home, partner, go), home, back);
  const pressAt = index === 1 ? arrive + 122 : arrive + 140;
  const pressed = index === 1 || index === 3 ? cardPress(frame, pressAt) : 0;
  return {
    x: VIEWS[0].x,
    y: VIEWS[0].y + y + 1.6 * pressed,
    opacity: 1,
    scale: 1 - 0.2 * pressed,
  };
};

const kanbanSlot = (col, slot) => ({
  x: VIEWS[1].x + [-42, 0, 42][col],
  y: VIEWS[1].y - 10 + slot * 22,
});

const cardPress = (frame, at) => {
  const t = frame - at;
  if (t < 0 || t > 28) return 0;
  if (t < 8) return easeOutCubic(t / 8);
  if (t < 16) return 1;
  return 1 - easeInOut((t - 16) / 12);
};

const kanbanCardState = (index, arrive) => (frame) => {
  const card = KANBAN_CARDS[index];
  const home = kanbanSlot(card.col, card.slot);
  let x = home.x;
  let y = home.y;
  const back = easeInOut(clamp01((frame - (arrive + 78)) / 28));
  if (index === 2) {
    const mid = kanbanSlot(1, 2);
    const go = easeInOut(clamp01((frame - arrive) / 32));
    x = lerp(lerp(home.x, mid.x, go), home.x, back);
    y = lerp(lerp(home.y, mid.y, go), home.y, back);
  }
  if (index === 4) {
    const mid = kanbanSlot(2, 2);
    const go = easeInOut(clamp01((frame - (arrive + 20)) / 32));
    x = lerp(lerp(home.x, mid.x, go), home.x, back);
    y = lerp(lerp(home.y, mid.y, go), home.y, back);
  }
  const pressAt = index === 2 ? arrive + 114 : arrive + 132;
  const pressed = index === 2 || index === 4 ? cardPress(frame, pressAt) : 0;
  return {
    x,
    y: y + 3.2 * pressed,
    opacity: 1,
    scale: 1 - 0.22 * pressed,
  };
};

const ambientState = (spec) => (frame) => {
  const hide = loopHide(frame);
  const driftX = Math.sin(frame * 0.02 + spec.appear) * 9;
  const driftY = Math.cos(frame * 0.017 + spec.appear) * 11;
  if (frame < spec.appear) {
    return { x: spec.x, y: spec.y, scale: 0, opacity: 0 };
  }
  if (frame < spec.appear + 20) {
    const grow = (frame - spec.appear) / 20;
    return {
      x: spec.x + driftX * grow,
      y: spec.y + driftY * grow,
      scale: Math.max(0, easeOutBack(grow)),
      opacity: clamp01((frame - spec.appear) / 9) * hide,
    };
  }
  if (frame >= spec.pop && frame < spec.pop + 14) {
    const t = (frame - spec.pop) / 14;
    return {
      x: spec.x + driftX,
      y: spec.y + driftY,
      scale: 1 + 0.4 * t,
      opacity: (1 - t) * hide,
    };
  }
  if (frame >= spec.pop + 14 && frame < spec.pop + 70) {
    return { x: spec.x, y: spec.y, scale: 0, opacity: 0 };
  }
  if (frame >= spec.pop + 70) {
    const grow = clamp01((frame - (spec.pop + 70)) / 20);
    return {
      x: spec.x + driftX * grow,
      y: spec.y + driftY * grow,
      scale: Math.max(0, easeOutBack(grow)) * hide,
      opacity: grow * hide,
    };
  }
  return {
    x: spec.x + driftX,
    y: spec.y + driftY,
    scale: 1,
    opacity: 0.82 * hide,
  };
};

const rimPoint = (from, to, radius) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: from.x + (dx / length) * radius, y: from.y + (dy / length) * radius };
};

const inboundFlights = [];
SOURCES.forEach((source, sourceIndex) => {
  source.lives.forEach((life) => {
    const travel = 70;
    let start = life.birth + 28;
    let n = 0;
    const origin = { x: life.x, y: life.y };
    const rim = source.size * 0.42;
    while (start + travel < MERGES[0].grow - 4) {
      inboundFlights.push({
        sourceIndex,
        start,
        travel,
        from: rimPoint(origin, HUB, rim),
        to: rimPoint(HUB, origin, 50),
        bend: {
          x: ((sourceIndex % 3) - 1) * 26 + (n % 2 === 0 ? 14 : -16),
          y: sourceIndex % 2 === 0 ? 18 : -22,
        },
      });
      start += 46;
      n += 1;
    }
  });
});

const returnFromView = RETURN_FROM_VIEW.map((spec) => {
  const view = VIEWS[spec.view];
  return {
    ...spec,
    from: rimPoint(view, HUB, 48),
    to: rimPoint(HUB, view, 50),
    bend: { x: spec.view === 0 ? -16 : 16, y: 10 },
  };
});

const returnToService = SOURCES.map((source, sourceIndex) => {
  const life = source.lives[0];
  const origin = { x: life.x, y: life.y };
  return {
    sourceIndex,
    start: RETURN_TO_SERVICE_START + sourceIndex * RETURN_TO_SERVICE_STAGGER,
    travel: RETURN_TO_SERVICE_TRAVEL,
    from: rimPoint(HUB, origin, 50),
    to: rimPoint(origin, HUB, source.size * 0.42),
    bend: { x: ((sourceIndex % 3) - 1) * 22, y: sourceIndex % 2 === 0 ? 16 : -18 },
  };
});

const arrivals = inboundFlights.map((flight) => flight.start + flight.travel);
const listArrive = MERGES[0].fly + MERGES[0].travel;
const kanbanArrive = MERGES[1].fly + MERGES[1].travel;

const { objects, tracks, add, doubleTrack } = createScene();

const artboard = add(TYPE.artboard, {
  name: 'LoginFlow',
  width: WIDTH,
  height: HEIGHT,
  clip: true,
  defaultStateMachineId: 0,
});

const addFill = (shape, color) => {
  const paint = add(TYPE.fill, { parentId: shape });
  add(TYPE.solidColor, { parentId: paint, solidColor: color });
};

const addStroke = (shape, color, thickness = 1.4) => {
  const line = add(TYPE.stroke, {
    parentId: shape,
    strokeThickness: thickness,
    strokeJoin: 1,
    strokeCap: 1,
  });
  add(TYPE.solidColor, { parentId: line, solidColor: color });
};

const addRect = (parentId, { x, y, w, h, r, fill, stroke, opacity = 1, strokeWidth }) => {
  const shape = add(TYPE.shape, { parentId, x, y, opacity });
  add(TYPE.rectangle, { parentId: shape, pathWidth: w, pathHeight: h, cornerRadius: r });
  if (fill) addFill(shape, fill);
  if (stroke) addStroke(shape, stroke, strokeWidth);
  return shape;
};

const addEllipse = (parentId, { x, y, w, h, fill, stroke, opacity = 1, strokeWidth }) => {
  const shape = add(TYPE.shape, { parentId, x, y, opacity });
  add(TYPE.ellipse, { parentId: shape, pathWidth: w, pathHeight: h });
  if (fill) addFill(shape, fill);
  if (stroke) addStroke(shape, stroke, strokeWidth);
  return shape;
};

const addPolygon = (parentId, points, fill) => {
  const shape = add(TYPE.shape, { parentId });
  const path = add(TYPE.pointsPath, { parentId: shape, isClosed: true });
  for (const [x, y] of points) {
    add(TYPE.straightVertex, { parentId: path, vertexX: x, vertexY: y });
  }
  addFill(shape, fill);
  return shape;
};

const addCompound = (parentId, paths, fill) => {
  const shape = add(TYPE.shape, { parentId });
  for (const points of paths) {
    const path = add(TYPE.pointsPath, { parentId: shape, isClosed: true });
    for (const [x, y] of points) {
      add(TYPE.straightVertex, { parentId: path, vertexX: x, vertexY: y });
    }
  }
  addFill(shape, fill);
  return shape;
};

// Geometry from https://commons.wikimedia.org/wiki/File:Slack_icon_2019.svg
// viewBox 127×127: four rounded pills and four caps.
const SLACK_ICON = 40;
const SLACK_SCALE = SLACK_ICON / 127;
const slackPoint = (x, y) => ({
  x: (x - 63.5) * SLACK_SCALE,
  y: (y - 63.5) * SLACK_SCALE,
});
const slackSize = (value) => value * SLACK_SCALE;

const addSlackIcon = (parentId) => {
  const redCap = slackPoint(14, 80);
  const redBar = slackPoint(47, 96.5);
  const cyanCap = slackPoint(47, 13.8);
  const cyanBar = slackPoint(30.45, 46.9);
  const greenCap = slackPoint(113.1, 46.9);
  const greenBar = slackPoint(80.1, 30.35);
  const goldCap = slackPoint(80.1, 113);
  const goldBar = slackPoint(96.6, 80);
  const cap = slackSize(26.4);
  const barLong = slackSize(59.45);
  const barShort = slackSize(26.4);
  const radius = slackSize(13.2);

  addEllipse(parentId, { x: redCap.x, y: redCap.y, w: cap, h: cap, fill: argb('#E01E5A') });
  addRect(parentId, {
    x: redBar.x,
    y: redBar.y,
    w: barShort,
    h: barLong,
    r: radius,
    fill: argb('#E01E5A'),
  });
  addEllipse(parentId, { x: cyanCap.x, y: cyanCap.y, w: cap, h: cap, fill: argb('#36C5F0') });
  addRect(parentId, {
    x: cyanBar.x,
    y: cyanBar.y,
    w: barLong,
    h: barShort,
    r: radius,
    fill: argb('#36C5F0'),
  });
  addEllipse(parentId, { x: greenCap.x, y: greenCap.y, w: cap, h: cap, fill: argb('#2EB67D') });
  addRect(parentId, {
    x: greenBar.x,
    y: greenBar.y,
    w: barShort,
    h: barLong,
    r: radius,
    fill: argb('#2EB67D'),
  });
  addEllipse(parentId, { x: goldCap.x, y: goldCap.y, w: cap, h: cap, fill: argb('#ECB22E') });
  addRect(parentId, {
    x: goldBar.x,
    y: goldBar.y,
    w: barLong,
    h: barShort,
    r: radius,
    fill: argb('#ECB22E'),
  });
};

// Geometry from https://upload.wikimedia.org/wikipedia/commons/b/b0/Claude_AI_symbol.svg
// viewBox 100×100: one filled burst. Fill hsl(14.8, 63.1%, 59.6%) is #D97757.
const CLAUDE_MARK = [
  [-12.75, 6.93],
  [-4.47, 2.31],
  [-4.35, 1.89],
  [-4.47, 1.68],
  [-4.89, 1.68],
  [-6.28, 1.6],
  [-10.98, 1.47],
  [-15.1, 1.26],
  [-19.09, 1.05],
  [-20.1, 0.84],
  [-20.98, -0.42],
  [-20.89, -1.05],
  [-20.05, -1.6],
  [-18.84, -1.51],
  [-16.19, -1.3],
  [-12.2, -1.05],
  [-9.3, -0.88],
  [-5.02, -0.38],
  [-4.35, -0.38],
  [-4.26, -0.67],
  [-4.47, -0.84],
  [-4.64, -1.01],
  [-8.8, -3.78],
  [-13.25, -6.72],
  [-15.6, -8.44],
  [-16.86, -9.28],
  [-17.49, -10.12],
  [-17.74, -11.89],
  [-16.61, -13.15],
  [-15.06, -13.02],
  [-14.68, -12.94],
  [-13.12, -11.72],
  [-9.76, -9.16],
  [-5.44, -5.88],
  [-4.81, -5.38],
  [-4.56, -5.54],
  [-4.51, -5.67],
  [-4.81, -6.13],
  [-7.12, -10.5],
  [-9.64, -14.87],
  [-10.77, -16.67],
  [-11.07, -17.77],
  [-11.11, -17.92],
  [-11.15, -18.08],
  [-11.18, -18.24],
  [-11.2, -18.4],
  [-11.22, -18.55],
  [-11.23, -18.71],
  [-11.23, -18.87],
  [-11.23, -19.03],
  [-9.97, -20.79],
  [-9.22, -21],
  [-7.45, -20.75],
  [-6.78, -20.16],
  [-5.69, -17.64],
  [-3.97, -13.73],
  [-1.24, -8.44],
  [-0.4, -6.85],
  [0.02, -5.42],
  [0.15, -5],
  [0.44, -5],
  [0.44, -5.21],
  [0.65, -8.23],
  [1.07, -11.89],
  [1.49, -16.59],
  [1.62, -17.93],
  [2.29, -19.53],
  [3.55, -20.37],
  [4.64, -19.91],
  [5.48, -18.69],
  [5.36, -17.93],
  [4.89, -14.7],
  [3.8, -9.62],
  [3.17, -6.17],
  [3.55, -6.17],
  [3.97, -6.64],
  [5.69, -8.9],
  [8.59, -12.52],
  [9.85, -13.99],
  [11.36, -15.54],
  [12.33, -16.3],
  [14.13, -16.3],
  [15.43, -14.32],
  [14.85, -12.26],
  [13, -9.91],
  [11.44, -7.94],
  [9.22, -4.96],
  [7.87, -2.56],
  [8, -2.39],
  [8.29, -2.39],
  [13.33, -3.49],
  [16.02, -3.95],
  [19.21, -4.49],
  [20.68, -3.82],
  [20.85, -3.15],
  [20.26, -1.72],
  [16.82, -0.88],
  [12.79, -0.04],
  [6.78, 1.34],
  [6.7, 1.39],
  [6.78, 1.51],
  [9.47, 1.76],
  [10.65, 1.85],
  [13.5, 1.85],
  [18.79, 2.27],
  [20.18, 3.11],
  [20.98, 4.24],
  [20.85, 5.08],
  [18.71, 6.17],
  [15.85, 5.5],
  [9.13, 3.91],
  [6.87, 3.36],
  [6.53, 3.36],
  [6.53, 3.53],
  [8.46, 5.42],
  [11.95, 8.57],
  [16.4, 12.64],
  [16.61, 13.65],
  [16.07, 14.49],
  [15.48, 14.41],
  [11.61, 11.47],
  [10.1, 10.21],
  [6.74, 7.35],
  [6.53, 7.35],
  [6.53, 7.64],
  [7.29, 8.78],
  [11.4, 14.95],
  [11.61, 16.84],
  [11.32, 17.43],
  [10.23, 17.85],
  [9.09, 17.6],
  [6.66, 14.24],
  [4.14, 10.46],
  [2.16, 7.01],
  [1.95, 7.18],
  [0.74, 19.87],
  [0.19, 20.5],
  [-1.07, 21],
  [-2.12, 20.16],
  [-2.71, 18.9],
  [-2.12, 16.3],
  [-1.45, 12.94],
  [-0.9, 10.25],
  [-0.4, 6.93],
  [-0.1, 5.84],
  [-0.1, 5.75],
  [-0.4, 5.75],
  [-2.92, 9.24],
  [-6.7, 14.41],
  [-9.72, 17.6],
  [-10.44, 17.89],
  [-11.7, 17.26],
  [-11.57, 16.09],
  [-10.9, 15.12],
  [-6.7, 9.74],
  [-4.18, 6.43],
  [-2.5, 4.49],
  [-2.54, 4.28],
  [-2.67, 4.28],
  [-13.75, 11.51],
  [-15.73, 11.76],
  [-16.57, 10.92],
  [-16.48, 9.66],
  [-16.06, 9.24],
  [-12.7, 6.93],
];

const addClaudeIcon = (parentId) => {
  addPolygon(parentId, CLAUDE_MARK, argb('#D97757'));
};


// Geometry from https://commons.wikimedia.org/wiki/File:Octicons-mark-github.svg
const GITHUB_MARK = [
    [0, -18.53],
    [-6.01, -17.56],
    [-11.22, -14.86],
    [-15.34, -10.75],
    [-18.03, -5.53],
    [-19, 0.47],
    [-18.37, 5.33],
    [-16.6, 9.73],
    [-13.84, 13.49],
    [-10.26, 16.47],
    [-6.01, 18.5],
    [-5.51, 18.52],
    [-5.14, 18.4],
    [-4.89, 18.18],
    [-4.75, 17.9],
    [-4.7, 17.6],
    [-4.7, 17.21],
    [-4.71, 16.61],
    [-4.72, 15.86],
    [-4.72, 14.99],
    [-4.73, 14.06],
    [-7.19, 14.27],
    [-8.93, 13.96],
    [-10.08, 13.33],
    [-10.76, 12.55],
    [-11.11, 11.83],
    [-11.32, 11.38],
    [-11.66, 10.78],
    [-12.09, 10.12],
    [-12.57, 9.54],
    [-13.06, 9.14],
    [-13.47, 8.88],
    [-13.82, 8.55],
    [-13.96, 8.23],
    [-13.76, 7.99],
    [-13.09, 7.88],
    [-12.24, 8.02],
    [-11.51, 8.39],
    [-10.92, 8.89],
    [-10.46, 9.41],
    [-10.16, 9.83],
    [-9.04, 11.15],
    [-7.79, 11.77],
    [-6.56, 11.89],
    [-5.46, 11.7],
    [-4.63, 11.4],
    [-4.49, 10.71],
    [-4.29, 10.11],
    [-4.03, 9.6],
    [-3.74, 9.19],
    [-3.42, 8.86],
    [-5.94, 8.4],
    [-8.29, 7.44],
    [-10.24, 5.78],
    [-11.57, 3.2],
    [-12.06, -0.52],
    [-11.98, -1.72],
    [-11.73, -2.83],
    [-11.33, -3.85],
    [-10.79, -4.79],
    [-10.12, -5.63],
    [-10.27, -6.09],
    [-10.43, -6.86],
    [-10.5, -7.9],
    [-10.37, -9.18],
    [-9.93, -10.67],
    [-9.73, -10.7],
    [-9.13, -10.68],
    [-8.11, -10.46],
    [-6.64, -9.86],
    [-4.7, -8.72],
    [-3.78, -8.95],
    [-2.84, -9.13],
    [-1.88, -9.26],
    [-0.92, -9.33],
    [0.05, -9.36],
    [1.02, -9.33],
    [1.98, -9.26],
    [2.93, -9.13],
    [3.87, -8.95],
    [4.8, -8.72],
    [6.74, -9.87],
    [8.21, -10.47],
    [9.23, -10.69],
    [9.83, -10.7],
    [10.02, -10.67],
    [10.46, -9.18],
    [10.6, -7.9],
    [10.53, -6.86],
    [10.37, -6.09],
    [10.21, -5.63],
    [10.88, -4.79],
    [11.42, -3.86],
    [11.82, -2.84],
    [12.07, -1.73],
    [12.16, -0.52],
    [11.66, 3.21],
    [10.33, 5.79],
    [8.37, 7.45],
    [6.02, 8.4],
    [3.49, 8.86],
    [3.89, 9.28],
    [4.24, 9.84],
    [4.52, 10.54],
    [4.71, 11.38],
    [4.77, 12.37],
    [4.77, 13.83],
    [4.77, 15.12],
    [4.76, 16.21],
    [4.75, 17.05],
    [4.75, 17.6],
    [4.79, 17.9],
    [4.94, 18.18],
    [5.19, 18.41],
    [5.56, 18.53],
    [6.06, 18.5],
    [10.28, 16.46],
    [13.85, 13.48],
    [16.61, 9.72],
    [18.37, 5.33],
    [19, 0.47],
    [18.03, -5.53],
    [15.34, -10.75],
    [11.22, -14.86],
    [6.01, -17.56],
];

const addGithubIcon = (parentId) => {
  addPolygon(parentId, GITHUB_MARK, argb('#1B1F23'));
};

// Geometry from https://commons.wikimedia.org/wiki/File:Figma-logo.svg
const FIGMA_SHAPES = [
  [
    [-7, 21],
    [-5.14, 20.75],
    [-3.47, 20.04],
    [-2.05, 18.95],
    [-0.96, 17.53],
    [-0.25, 15.86],
    [0, 14],
    [0, 7],
    [-7, 7],
    [-8.86, 7.25],
    [-10.53, 7.96],
    [-11.95, 9.05],
    [-13.04, 10.47],
    [-13.75, 12.14],
    [-14, 14],
    [-13.75, 15.86],
    [-13.04, 17.53],
    [-11.95, 18.95],
    [-10.53, 20.04],
    [-8.86, 20.75],
  ],
  [
    [-14, 0],
    [-13.75, -1.86],
    [-13.04, -3.53],
    [-11.95, -4.95],
    [-10.53, -6.04],
    [-8.86, -6.75],
    [-7, -7],
    [0, -7],
    [0, 7],
    [-7, 7],
    [-8.86, 6.75],
    [-10.53, 6.04],
    [-11.95, 4.95],
    [-13.04, 3.53],
    [-13.75, 1.86],
  ],
  [
    [-14, -14],
    [-13.75, -15.86],
    [-13.04, -17.53],
    [-11.95, -18.95],
    [-10.53, -20.04],
    [-8.86, -20.75],
    [-7, -21],
    [0, -21],
    [0, -7],
    [-7, -7],
    [-8.86, -7.25],
    [-10.53, -7.96],
    [-11.95, -9.05],
    [-13.04, -10.47],
    [-13.75, -12.14],
  ],
  [
    [0, -21],
    [7, -21],
    [8.86, -20.75],
    [10.53, -20.04],
    [11.95, -18.95],
    [13.04, -17.53],
    [13.75, -15.86],
    [14, -14],
    [13.75, -12.14],
    [13.04, -10.47],
    [11.95, -9.05],
    [10.53, -7.96],
    [8.86, -7.25],
    [7, -7],
    [0, -7],
  ],
  [
    [14, 0],
    [13.75, 1.86],
    [13.04, 3.53],
    [11.95, 4.95],
    [10.53, 6.04],
    [8.86, 6.75],
    [7, 7],
    [5.14, 6.75],
    [3.47, 6.04],
    [2.05, 4.95],
    [0.96, 3.53],
    [0.25, 1.86],
    [0, 0],
    [0.25, -1.86],
    [0.96, -3.53],
    [2.05, -4.95],
    [3.47, -6.04],
    [5.14, -6.75],
    [7, -7],
    [8.86, -6.75],
    [10.53, -6.04],
    [11.95, -4.95],
    [13.04, -3.53],
    [13.75, -1.86],
  ],
];
const FIGMA_FILLS = ['#0ACF83', '#A259FF', '#F24E1E', '#FF7262', '#1ABCFE'];

const addFigmaIcon = (parentId) => {
  for (let i = FIGMA_SHAPES.length - 1; i >= 0; i -= 1) {
    addPolygon(parentId, FIGMA_SHAPES[i], argb(FIGMA_FILLS[i]));
  }
};

// Geometry from https://commons.wikimedia.org/wiki/File:ChatGPT-Logo.svg
const CHATGPT_MARK = [
  [
    [17.13, -3.63],
    [17.53, -5.29],
    [17.64, -6.97],
    [17.47, -8.65],
    [17.01, -10.27],
    [16.28, -11.81],
    [14.72, -13.86],
    [12.75, -15.42],
    [10.46, -16.44],
    [7.99, -16.86],
    [5.42, -16.65],
    [4.18, -17.82],
    [2.78, -18.76],
    [1.24, -19.45],
    [-0.39, -19.86],
    [-2.1, -20],
    [-4.65, -19.68],
    [-6.98, -18.75],
    [-9.01, -17.28],
    [-10.61, -15.35],
    [-11.71, -13.02],
    [-13.35, -12.54],
    [-14.86, -11.79],
    [-16.22, -10.8],
    [-17.41, -9.59],
    [-18.37, -8.19],
    [-19.37, -5.82],
    [-19.73, -3.33],
    [-19.47, -0.84],
    [-18.6, 1.52],
    [-17.13, 3.63],
    [-17.53, 5.29],
    [-17.64, 6.97],
    [-17.47, 8.65],
    [-17.01, 10.27],
    [-16.28, 11.81],
    [-14.72, 13.87],
    [-12.75, 15.42],
    [-10.47, 16.44],
    [-7.99, 16.87],
    [-5.42, 16.65],
    [-4.18, 17.82],
    [-2.78, 18.76],
    [-1.24, 19.45],
    [0.39, 19.86],
    [2.09, 20],
    [4.65, 19.68],
    [6.99, 18.75],
    [9.01, 17.28],
    [10.62, 15.35],
    [11.71, 13.02],
    [13.35, 12.53],
    [14.86, 11.79],
    [16.23, 10.8],
    [17.41, 9.59],
    [18.38, 8.18],
    [19.37, 5.81],
    [19.73, 3.32],
    [19.47, 0.84],
    [18.6, -1.52],
  ],
  [
    [2.1, 17.39],
    [1.05, 17.31],
    [0.04, 17.1],
    [-0.94, 16.75],
    [-1.85, 16.26],
    [-2.7, 15.65],
    [-2.66, 15.63],
    [-2.61, 15.6],
    [-2.56, 15.57],
    [-2.51, 15.54],
    [-2.47, 15.52],
    [5.5, 10.92],
    [5.72, 10.76],
    [5.91, 10.55],
    [6.04, 10.32],
    [6.13, 10.06],
    [6.15, 9.78],
    [6.15, -1.45],
    [9.52, 0.5],
    [9.54, 0.51],
    [9.56, 0.53],
    [9.57, 0.55],
    [9.58, 0.57],
    [9.59, 0.59],
    [9.59, 9.89],
    [9.2, 12.26],
    [8.14, 14.31],
    [6.52, 15.93],
    [4.46, 17],
  ],
  [
    [-14.01, 10.51],
    [-14.47, 9.57],
    [-14.79, 8.58],
    [-14.97, 7.56],
    [-15.01, 6.52],
    [-14.9, 5.48],
    [-14.86, 5.51],
    [-14.82, 5.54],
    [-14.76, 5.57],
    [-14.71, 5.6],
    [-14.67, 5.63],
    [-6.7, 10.23],
    [-6.45, 10.34],
    [-6.18, 10.4],
    [-5.91, 10.4],
    [-5.65, 10.34],
    [-5.39, 10.23],
    [4.33, 4.61],
    [4.33, 8.5],
    [4.33, 8.52],
    [4.33, 8.54],
    [4.32, 8.57],
    [4.3, 8.59],
    [4.28, 8.6],
    [-3.77, 13.25],
    [-6.01, 14.1],
    [-8.32, 14.21],
    [-10.54, 13.61],
    [-12.49, 12.37],
  ],
  [
    [-16.1, -6.88],
    [-15.52, -7.75],
    [-14.83, -8.52],
    [-14.04, -9.19],
    [-13.16, -9.74],
    [-12.2, -10.17],
    [-12.2, -10.12],
    [-12.2, -10.06],
    [-12.21, -10],
    [-12.21, -9.95],
    [-12.21, -9.89],
    [-12.21, -0.69],
    [-12.18, -0.41],
    [-12.1, -0.16],
    [-11.96, 0.08],
    [-11.78, 0.28],
    [-11.55, 0.44],
    [-1.83, 6.06],
    [-5.2, 8],
    [-5.22, 8.01],
    [-5.24, 8.02],
    [-5.26, 8.02],
    [-5.29, 8.02],
    [-5.31, 8.01],
    [-13.36, 3.36],
    [-15.22, 1.84],
    [-16.47, -0.11],
    [-17.06, -2.32],
    [-16.96, -4.64],
  ],
  [
    [11.55, -0.44],
    [1.83, -6.06],
    [5.2, -8],
    [5.22, -8.01],
    [5.24, -8.02],
    [5.26, -8.02],
    [5.29, -8.02],
    [5.31, -8.01],
    [13.36, -3.36],
    [15.22, -1.85],
    [16.47, 0.11],
    [17.07, 2.32],
    [16.96, 4.64],
    [16.1, 6.88],
    [15.52, 7.75],
    [14.83, 8.52],
    [14.04, 9.19],
    [13.16, 9.74],
    [12.2, 10.17],
    [12.2, 0.69],
    [12.18, 0.41],
    [12.09, 0.16],
    [11.96, -0.08],
    [11.78, -0.28],
  ],
  [
    [14.9, -5.49],
    [14.86, -5.51],
    [14.82, -5.54],
    [14.77, -5.57],
    [14.71, -5.6],
    [14.67, -5.63],
    [6.7, -10.23],
    [6.45, -10.34],
    [6.18, -10.4],
    [5.91, -10.4],
    [5.65, -10.34],
    [5.39, -10.23],
    [-4.33, -4.61],
    [-4.33, -8.5],
    [-4.33, -8.52],
    [-4.32, -8.55],
    [-4.31, -8.57],
    [-4.3, -8.59],
    [-4.28, -8.6],
    [3.77, -13.25],
    [6.01, -14.1],
    [8.33, -14.21],
    [10.54, -13.61],
    [12.49, -12.36],
    [14.01, -10.5],
    [14.46, -9.56],
    [14.78, -8.58],
    [14.97, -7.56],
    [15.01, -6.52],
  ],
  [
    [-6.16, 1.44],
    [-9.53, -0.5],
    [-9.55, -0.51],
    [-9.57, -0.53],
    [-9.58, -0.55],
    [-9.59, -0.57],
    [-9.59, -0.59],
    [-9.59, -9.89],
    [-9.21, -12.26],
    [-8.14, -14.32],
    [-6.52, -15.94],
    [-4.46, -17],
    [-2.09, -17.38],
    [-1.05, -17.31],
    [-0.04, -17.1],
    [0.94, -16.74],
    [1.85, -16.26],
    [2.7, -15.65],
    [2.66, -15.63],
    [2.61, -15.6],
    [2.56, -15.57],
    [2.51, -15.54],
    [2.46, -15.52],
    [-5.5, -10.92],
    [-5.73, -10.75],
    [-5.91, -10.55],
    [-6.04, -10.32],
    [-6.13, -10.06],
    [-6.16, -9.78],
  ],
  [
    [-4.33, -2.5],
    [0, -5],
    [4.33, -2.5],
    [4.33, 2.5],
    [0, 5],
    [-4.33, 2.5],
  ],
];

const addChatgptIcon = (parentId) => {
  addCompound(parentId, CHATGPT_MARK, argb('#111111'));
};

const addStar = (parentId, color) => {
  const shape = add(TYPE.shape, { parentId });
  const path = add(TYPE.pointsPath, { parentId: shape, isClosed: true });
  for (const point of SPARK) {
    add(TYPE.straightVertex, { parentId: path, vertexX: point.x, vertexY: point.y });
  }
  addStroke(shape, color, SPARK_STROKE);
  return shape;
};

// Geometry from https://icon.icepanel.io/Technology/svg/Jira.svg
// viewBox 128×128: three chevrons. Gradients flatten to the stop colors.
const JIRA_CHEVRONS = [
  [
    [14.45, -15.75],
    [-0.72, -15.75],
    [-0.58, -14.37],
    [-0.18, -13.09],
    [0.45, -11.92],
    [1.28, -10.91],
    [2.29, -10.08],
    [3.46, -9.45],
    [4.74, -9.05],
    [6.12, -8.91],
    [8.91, -8.91],
    [8.91, -6.21],
    [9.05, -4.83],
    [9.45, -3.55],
    [10.08, -2.38],
    [10.91, -1.37],
    [11.92, -0.54],
    [13.09, 0.09],
    [14.37, 0.49],
    [15.75, 0.63],
    [15.75, -14.45],
    [15.71, -14.78],
    [15.57, -15.1],
    [15.37, -15.37],
    [15.1, -15.57],
    [14.78, -15.71],
    [14.45, -15.75],
  ],
  [
    [6.93, -8.19],
    [-8.24, -8.19],
    [-8.1, -6.81],
    [-7.7, -5.53],
    [-7.07, -4.36],
    [-6.23, -3.35],
    [-5.22, -2.52],
    [-4.06, -1.89],
    [-2.77, -1.49],
    [-1.4, -1.35],
    [1.39, -1.35],
    [1.39, 1.35],
    [1.53, 2.73],
    [1.93, 4.01],
    [2.56, 5.18],
    [3.4, 6.19],
    [4.41, 7.02],
    [5.57, 7.65],
    [6.86, 8.05],
    [8.24, 8.19],
    [8.24, -6.89],
    [8.19, -7.22],
    [8.06, -7.54],
    [7.85, -7.81],
    [7.58, -8.01],
    [7.27, -8.15],
    [6.93, -8.19],
  ],
  [
    [-0.58, -0.63],
    [-15.75, -0.63],
    [-15.61, 0.75],
    [-15.21, 2.03],
    [-14.58, 3.2],
    [-13.75, 4.21],
    [-12.74, 5.04],
    [-11.57, 5.67],
    [-10.29, 6.07],
    [-8.91, 6.21],
    [-6.12, 6.21],
    [-6.12, 8.91],
    [-5.98, 10.29],
    [-5.58, 11.57],
    [-4.95, 12.74],
    [-4.12, 13.75],
    [-3.11, 14.58],
    [-1.94, 15.21],
    [-0.66, 15.61],
    [0.72, 15.75],
    [0.72, 0.68],
    [0.68, 0.34],
    [0.55, 0.02],
    [0.34, -0.25],
    [0.07, -0.45],
    [-0.25, -0.59],
    [-0.58, -0.63],
  ],
];

const addJiraIcon = (parentId) => {
  addPolygon(parentId, JIRA_CHEVRONS[2], argb('#0052CC'));
  addPolygon(parentId, JIRA_CHEVRONS[1], argb('#1366D6'));
  addPolygon(parentId, JIRA_CHEVRONS[0], argb('#2684FF'));
};

// Geometry from https://www.svgrepo.com/show/373625/gitlab.svg
// viewBox 32×32: fox mark of seven filled facets.
const GITLAB_ICON = 40;
const GITLAB_SCALE = GITLAB_ICON / 32;
const gitlabPoint = ([x, y]) => [
  Math.round((x - 16) * GITLAB_SCALE * 100) / 100,
  Math.round((y - 16) * GITLAB_SCALE * 100) / 100,
];
const GITLAB_FACETS = [
  {
    fill: '#E24329',
    points: [
      [16, 28.896],
      [21.156, 13.029],
      [10.844, 13.029],
    ],
  },
  {
    fill: '#FC6D26',
    points: [
      [16, 28.896],
      [10.844, 13.029],
      [3.619, 13.029],
    ],
  },
  {
    fill: '#FCA326',
    points: [
      [3.619, 13.029],
      [2.052, 17.851],
      [2.012, 18.075],
      [2.012, 18.299],
      [2.06, 18.515],
      [2.148, 18.715],
      [2.276, 18.899],
      [2.444, 19.051],
      [16, 28.9],
    ],
  },
  {
    fill: '#E24329',
    points: [
      [3.619, 13.029],
      [10.844, 13.029],
      [7.739, 3.473],
      [7.627, 3.281],
      [7.451, 3.153],
      [7.235, 3.105],
      [7.019, 3.153],
      [6.835, 3.281],
      [6.731, 3.473],
    ],
  },
  {
    fill: '#FC6D26',
    points: [
      [16, 28.896],
      [21.156, 13.029],
      [28.381, 13.029],
    ],
  },
  {
    fill: '#FCA326',
    points: [
      [28.381, 13.029],
      [29.948, 17.851],
      [29.988, 18.075],
      [29.988, 18.299],
      [29.94, 18.515],
      [29.852, 18.715],
      [29.724, 18.899],
      [29.556, 19.051],
      [16, 28.9],
    ],
  },
  {
    fill: '#E24329',
    points: [
      [28.381, 13.029],
      [21.156, 13.029],
      [24.261, 3.473],
      [24.373, 3.281],
      [24.549, 3.153],
      [24.765, 3.105],
      [24.981, 3.153],
      [25.165, 3.281],
      [25.269, 3.473],
    ],
  },
];

const addGitlabIcon = (parentId) => {
  for (const facet of [...GITLAB_FACETS].reverse()) {
    addPolygon(parentId, facet.points.map(gitlabPoint), argb(facet.fill));
  }
};

const addBubble = (source) => {
  const node = add(TYPE.node, {
    parentId: artboard,
    x: source.lives[0].x,
    y: source.lives[0].y,
    opacity: 0,
    scaleX: 0,
    scaleY: 0,
    rotation: 0,
  });
  const size = source.size;
  addEllipse(node, {
    x: -size * 0.16,
    y: -size * 0.2,
    w: size * 0.28,
    h: size * 0.15,
    fill: argb(PAPER, 0.88),
  });
  addEllipse(node, {
    x: size * 0.18,
    y: size * 0.2,
    w: size * 0.1,
    h: size * 0.06,
    fill: argb(PAPER, 0.48),
  });
  if (source.id === 'slack') addSlackIcon(node);
  if (source.id === 'jira') addJiraIcon(node);
  if (source.id === 'gitlab') addGitlabIcon(node);
  if (source.id === 'claude') addClaudeIcon(node);
  if (source.id === 'github') addGithubIcon(node);
  if (source.id === 'figma') addFigmaIcon(node);
  if (source.id === 'chatgpt') addChatgptIcon(node);
  addEllipse(node, {
    x: 0,
    y: 0,
    w: size,
    h: size,
    fill: argb(PAPER, 0.56),
    stroke: argb(INK, 0.18),
    strokeWidth: 1.6,
  });
  addEllipse(node, {
    x: 0,
    y: 0,
    w: size - 10,
    h: size - 10,
    fill: argb(source.color, 0.1),
    stroke: argb(source.color, 0.42),
    strokeWidth: 1.3,
  });
  return node;
};

const trackNode = (node, stateAt, props = ['x', 'y', 'opacity', 'scale']) => {
  if (props.includes('x')) doubleTrack(node, 'x', sampledKeys(stateAt, 'x'), true);
  if (props.includes('y')) doubleTrack(node, 'y', sampledKeys(stateAt, 'y'), true);
  if (props.includes('opacity')) doubleTrack(node, 'opacity', sampledKeys(stateAt, 'opacity'), true);
  if (props.includes('scale')) {
    doubleTrack(node, 'scaleX', sampledKeys(stateAt, 'scale'), true);
    doubleTrack(node, 'scaleY', sampledKeys(stateAt, 'scale'), true);
  }
  if (props.includes('rotation')) doubleTrack(node, 'rotation', sampledKeys(stateAt, 'rotation'), true);
};

const addDrop = (from, color, size = 12) => {
  const node = add(TYPE.node, {
    parentId: artboard,
    x: from.x,
    y: from.y,
    opacity: 0,
    scaleX: 0.4,
    scaleY: 0.4,
  });
  addEllipse(node, { x: 0, y: 0, w: size, h: size, fill: argb(color, 0.96) });
  addEllipse(node, { x: -2, y: -2.2, w: 4.2, h: 3, fill: argb(PAPER, 0.75) });
  return node;
};

const addMergeBubble = () => {
  const node = add(TYPE.node, {
    parentId: artboard,
    x: HUB.x,
    y: HUB.y,
    opacity: 0,
    scaleX: 0,
    scaleY: 0,
  });
  addEllipse(node, { x: -6, y: -8, w: 12, h: 7, fill: argb(PAPER, 0.8) });
  SOURCES.forEach((source, index) => {
    const angle = (Math.PI * 2 * index) / SOURCES.length - Math.PI / 2;
    const x = Math.cos(angle) * 7.2;
    const y = Math.sin(angle) * 7.2;
    addEllipse(node, {
      x: x - 1.1,
      y: y - 1.2,
      w: 2.2,
      h: 1.6,
      fill: argb(PAPER, 0.8),
    });
    addEllipse(node, {
      x,
      y,
      w: 5.4,
      h: 5.4,
      fill: argb(source.color, 0.96),
    });
  });
  addEllipse(node, {
    x: 0,
    y: 0,
    w: 34,
    h: 34,
    fill: argb(PAPER, 0.62),
    stroke: argb(ACCENT, 0.7),
    strokeWidth: 1.6,
  });
  return node;
};

const scatterNodes = [];
const ringNodes = [];
const flashNodes = [];
SOURCES.forEach((source) => {
  source.lives.forEach((life) => {
    const flash = add(TYPE.node, {
      parentId: artboard,
      x: life.x,
      y: life.y,
      opacity: 0,
      scaleX: 0.6,
      scaleY: 0.6,
    });
    addEllipse(flash, { x: 0, y: 0, w: source.size, h: source.size, fill: argb(PAPER, 0.8) });
    flashNodes.push({ node: flash, life });

    const ring = add(TYPE.node, {
      parentId: artboard,
      x: life.x,
      y: life.y,
      opacity: 0,
      scaleX: 1,
      scaleY: 1,
    });
    addEllipse(ring, {
      x: 0,
      y: 0,
      w: source.size,
      h: source.size,
      stroke: argb(source.color, 0.8),
      strokeWidth: 2,
    });
    ringNodes.push({ node: ring, life });

    for (let i = 0; i < 7; i += 1) {
      const drop = add(TYPE.node, {
        parentId: artboard,
        x: life.x,
        y: life.y,
        opacity: 0,
        scaleX: 0.4,
        scaleY: 0.4,
      });
      addEllipse(drop, {
        x: 0,
        y: 0,
        w: 10,
        h: 10,
        fill: argb(i % 2 === 0 ? source.color : PAPER, 0.96),
      });
      scatterNodes.push({
        node: drop,
        life,
        angle: (Math.PI * 2 * i) / 7 + source.lives.indexOf(life) * 0.3,
        dist: 34 + (i % 3) * 8,
      });
    }
  });
});

const inboundNodes = inboundFlights.map((flight) =>
  addDrop(flight.from, SOURCES[flight.sourceIndex].color, 11),
);
const mergeNodes = MERGES.map(() => addMergeBubble());
const returnFromViewNodes = returnFromView.map(() => addDrop(HUB, ACCENT, 16));
const returnToServiceNodes = returnToService.map((flight) => addDrop(flight.from, ACCENT, 13));

const sparkNode = add(TYPE.node, {
  parentId: artboard,
  x: HUB.x,
  y: HUB.y,
  opacity: 1,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
});
addStar(sparkNode, argb(ACCENT, 0.98));

const listRowNodes = LIST_ROWS.map((row, index) => {
  const node = add(TYPE.node, {
    parentId: artboard,
    x: VIEWS[0].x,
    y: VIEWS[0].y + row.y,
    opacity: 1,
    scaleX: 1,
    scaleY: 1,
  });
  addEllipse(node, {
    x: -46,
    y: 0,
    w: 8,
    h: 8,
    fill: argb(index === 1 ? ACCENT : INK, index === 1 ? 0.7 : 0.28),
  });
  addRect(node, {
    x: 6,
    y: 0,
    w: LIST_ROW_W,
    h: 6,
    r: 3,
    fill: argb(INK, 0.34 - index * 0.04),
  });
  return node;
});

const kanbanCardNodes = KANBAN_CARDS.map((card) => {
  const slot = kanbanSlot(card.col, card.slot);
  const node = add(TYPE.node, {
    parentId: artboard,
    x: slot.x,
    y: slot.y,
    opacity: 1,
    scaleX: 1,
    scaleY: 1,
  });
  addRect(node, {
    x: 0,
    y: 0,
    w: 28,
    h: 16,
    r: 4,
    fill: argb(PAPER, 0.95),
    stroke: argb(INK, 0.16),
    strokeWidth: 1,
  });
  return node;
});

const bubbleNodes = SOURCES.map((source) => addBubble(source));

const ambientNodes = AMBIENT.map((spec) => {
  const node = add(TYPE.node, {
    parentId: artboard,
    x: spec.x,
    y: spec.y,
    opacity: 0,
    scaleX: 0,
    scaleY: 0,
  });
  addEllipse(node, {
    x: -spec.r * 0.3,
    y: -spec.r * 0.34,
    w: spec.r * 0.7,
    h: spec.r * 0.4,
    fill: argb(PAPER, 0.8),
  });
  addEllipse(node, {
    x: 0,
    y: 0,
    w: spec.r * 2,
    h: spec.r * 2,
    fill: argb(PAPER, 0.48),
    stroke: argb(INK, 0.16),
    strokeWidth: 1.1,
  });
  return node;
});

addEllipse(artboard, {
  x: HUB.x,
  y: HUB.y,
  w: 136,
  h: 136,
  fill: argb(ACCENT, 0.07),
});
addEllipse(artboard, {
  x: HUB.x,
  y: HUB.y,
  w: 114,
  h: 114,
  fill: argb(PAPER, 0.78),
  stroke: argb(INK, 0.16),
  strokeWidth: 1.5,
});
addEllipse(artboard, {
  x: HUB.x,
  y: HUB.y,
  w: 88,
  h: 88,
  fill: argb(ACCENT, 0.1),
  stroke: argb(ACCENT, 0.28),
  strokeWidth: 1.2,
});

VIEWS.forEach((view) => {
  addRect(artboard, {
    x: view.x,
    y: view.y,
    w: view.w,
    h: view.h,
    r: 18,
    fill: argb(PAPER, 0.9),
    stroke: argb(INK, 0.2),
    strokeWidth: 1.4,
  });
});

[-42, 0, 42].forEach((x, column) => {
  addRect(artboard, {
    x: VIEWS[1].x + x,
    y: VIEWS[1].y + 4,
    w: 36,
    h: 78,
    r: 8,
    fill: argb(INK, 0.05),
  });
  addRect(artboard, {
    x: VIEWS[1].x + x,
    y: VIEWS[1].y - 28,
    w: 22,
    h: 5,
    r: 2.5,
    fill: argb(column === 1 ? ACCENT : INK, column === 1 ? 0.55 : 0.28),
  });
});

SOURCES.forEach((source, index) => {
  trackNode(bubbleNodes[index], (frame) => bubblePose(source, frame), [
    'x',
    'y',
    'opacity',
    'scale',
    'rotation',
  ]);
});

ringNodes.forEach(({ node, life }) => trackNode(node, ringState(life)));
flashNodes.forEach(({ node, life }) => trackNode(node, flashState(life)));
scatterNodes.forEach(({ node, life, angle, dist }) => {
  trackNode(node, scatterState(life, angle, dist));
});

inboundFlights.forEach((flight, index) => {
  trackNode(
    inboundNodes[index],
    flyState(flight.start, flight.travel, flight.from, flight.to, flight.bend),
  );
});

MERGES.forEach((spec, index) => {
  trackNode(mergeNodes[index], mergeState(spec));
});

returnFromView.forEach((flight, index) => {
  trackNode(
    returnFromViewNodes[index],
    flyState(flight.start, flight.travel, flight.from, flight.to, flight.bend),
  );
});
returnToService.forEach((flight, index) => {
  trackNode(
    returnToServiceNodes[index],
    flyState(flight.start, flight.travel, flight.from, flight.to, flight.bend),
  );
});

LIST_ROWS.forEach((_, index) => {
  trackNode(listRowNodes[index], listRowState(index, listArrive), ['x', 'y', 'opacity', 'scale']);
});
KANBAN_CARDS.forEach((_, index) => {
  trackNode(kanbanCardNodes[index], kanbanCardState(index, kanbanArrive), [
    'x',
    'y',
    'opacity',
    'scale',
  ]);
});

trackNode(sparkNode, hubState(arrivals), ['opacity', 'scale', 'rotation']);
AMBIENT.forEach((spec, index) => trackNode(ambientNodes[index], ambientState(spec)));

const ease = add(TYPE.cubicEaseInterpolator, { x1: 0.42, y1: 0, x2: 0.58, y2: 1 });
const bytes = encodeRive({
  objects,
  tracks,
  fps: FPS,
  duration: DURATION,
  easeId: ease,
  loop: 1,
});

const out = resolve(dirname(fileURLToPath(import.meta.url)), 'login-flow.riv');
writeFileSync(out, bytes);
console.log(`Wrote ${out} (${bytes.length} bytes)`);
