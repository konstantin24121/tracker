/**
 * Minimal Rive runtime file (.riv) encoder shared by the hand-built animations in this folder.
 *
 * Type and property keys come from rive-runtime include/rive/generated/*_base.hpp (file format 7).
 * Object order matters: objects written first are drawn on top.
 */

export const TYPE = {
  backboard: 23,
  artboard: 1,
  node: 2,
  shape: 3,
  ellipse: 4,
  rectangle: 7,
  straightVertex: 5,
  pointsPath: 16,
  fill: 20,
  stroke: 24,
  solidColor: 18,
  linearGradient: 22,
  radialGradient: 17,
  gradientStop: 19,
  cubicMirroredVertex: 35,
  cubicEaseInterpolator: 28,
  linearAnimation: 31,
  keyedObject: 25,
  keyedProperty: 26,
  keyFrameDouble: 30,
  keyFrameColor: 37,
  stateMachine: 53,
  stateMachineLayer: 57,
  entryState: 63,
  anyState: 62,
  exitState: 64,
  animationState: 61,
  stateTransition: 65,
  stateMachineBool: 59,
  transitionBoolCondition: 71,
};

// [key, backing type]: u = varuint (uint/bool/id), s = string, f = float, c = color.
export const PROP = {
  name: [4, 's'],
  parentId: [5, 'u'],
  width: [7, 'f'],
  height: [8, 'f'],
  x: [13, 'f'],
  y: [14, 'f'],
  rotation: [15, 'f'],
  scaleX: [16, 'f'],
  scaleY: [17, 'f'],
  opacity: [18, 'f'],
  pathWidth: [20, 'f'],
  pathHeight: [21, 'f'],
  vertexX: [24, 'f'],
  vertexY: [25, 'f'],
  cornerRadius: [31, 'f'],
  isClosed: [32, 'u'],
  gradientStartY: [33, 'f'],
  gradientEndX: [34, 'f'],
  gradientEndY: [35, 'f'],
  solidColor: [37, 'c'],
  strokeThickness: [47, 'f'],
  // 0 butt, 1 round, 2 square.
  strokeCap: [48, 'u'],
  // 0 miter, 1 round, 2 bevel.
  strokeJoin: [49, 'u'],
  stopColor: [38, 'c'],
  stopPosition: [39, 'f'],
  gradientStartX: [42, 'f'],
  objectId: [51, 'u'],
  propertyKey: [53, 'u'],
  animationName: [55, 's'],
  fps: [56, 'u'],
  duration: [57, 'u'],
  loopValue: [59, 'u'],
  x1: [63, 'f'],
  y1: [64, 'f'],
  x2: [65, 'f'],
  y2: [66, 'f'],
  frame: [67, 'u'],
  interpolationType: [68, 'u'],
  interpolatorId: [69, 'u'],
  keyValueDouble: [70, 'f'],
  vertexRotation: [82, 'f'],
  vertexDistance: [83, 'f'],
  keyValueColor: [88, 'c'],
  stateMachineComponentName: [138, 's'],
  animationId: [149, 'u'],
  stateToId: [151, 'u'],
  // StateTransitionFlags: 4 enables the exit time.
  transitionFlags: [152, 'u'],
  // Milliseconds.
  exitTime: [160, 'u'],
  // Index of a state-machine input. Bool ops: 0 equal (true), 1 not equal (false).
  inputId: [155, 'u'],
  opValue: [156, 'u'],
  transitionDuration: [158, 'u'],
  // Single byte. 0 and 1 match a one-byte varuint, which is what bool properties are.
  boolValue: [141, 'u'],
  clip: [196, 'u'],
  defaultStateMachineId: [236, 'u'],
};

class Writer {
  constructor() {
    this.bytes = [];
  }

  varuint(value) {
    let rest = value >>> 0;
    do {
      let byte = rest & 0x7f;
      rest >>>= 7;
      if (rest !== 0) {
        byte |= 0x80;
      }
      this.bytes.push(byte);
    } while (rest !== 0);
  }

  float(value) {
    const buffer = Buffer.alloc(4);
    buffer.writeFloatLE(value);
    this.bytes.push(...buffer);
  }

  uint32(value) {
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32LE(value >>> 0);
    this.bytes.push(...buffer);
  }

  string(value) {
    const encoded = Buffer.from(value, 'utf8');
    this.varuint(encoded.length);
    this.bytes.push(...encoded);
  }

  object(type, props = {}) {
    this.varuint(type);
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined) {
        continue;
      }
      const [key, backing] = PROP[name];
      this.varuint(key);
      if (backing === 'f') {
        this.float(value);
      } else if (backing === 's') {
        this.string(value);
      } else if (backing === 'c') {
        this.uint32(value);
      } else {
        this.varuint(typeof value === 'boolean' ? Number(value) : value);
      }
    }
    this.varuint(0);
  }
}

/** Opaque ARGB from '#RRGGBB'; `alpha` is 0..1. */
export const argb = (hex, alpha = 1) =>
  ((Math.round(alpha * 255) << 24) | parseInt(hex.slice(1), 16)) >>> 0;

/**
 * Scene builder: `add` returns the object id used by parentId/objectId; tracks are
 * { objectId, property, color, keys: [frame, value, mode?][], linear }. A key mode of 'linear' or 'hold'
 * overrides the track timing; otherwise keys ease with the interpolator `easeId` (or go linear when
 * `linear` is set).
 */
export const createScene = () => {
  const objects = [];
  const tracks = [];
  const add = (type, props) => {
    objects.push({ type, props });
    return objects.length - 1;
  };
  const doubleTrack = (objectId, property, keys, linear = false) =>
    tracks.push({ objectId, property, color: false, keys, linear });
  const colorTrack = (objectId, property, keys) =>
    tracks.push({ objectId, property, color: true, keys, linear: false });
  return { objects, tracks, add, doubleTrack, colorTrack };
};

const writeAnimation = (writer, { name, tracks, fps, duration, easeId, loop }) => {
  writer.object(TYPE.linearAnimation, { animationName: name, fps, duration, loopValue: loop });
  const tracksByObject = new Map();
  for (const track of tracks) {
    if (!tracksByObject.has(track.objectId)) {
      tracksByObject.set(track.objectId, []);
    }
    tracksByObject.get(track.objectId).push(track);
  }
  for (const [objectId, objectTracks] of tracksByObject) {
    writer.object(TYPE.keyedObject, { objectId });
    for (const track of objectTracks) {
      writer.object(TYPE.keyedProperty, { propertyKey: PROP[track.property][0] });
      // interpolationType: 0 hold, 1 linear, 2 cubic (with the shared ease interpolator).
      const trackTiming = track.linear
        ? { interpolationType: 1 }
        : { interpolationType: 2, interpolatorId: easeId };
      for (const [frame, value, mode] of track.keys) {
        const timing =
          mode === 'hold'
            ? { interpolationType: 0 }
            : mode === 'linear'
              ? { interpolationType: 1 }
              : trackTiming;
        if (track.color) {
          writer.object(TYPE.keyFrameColor, { frame, ...timing, keyValueColor: value });
        } else {
          writer.object(TYPE.keyFrameDouble, { frame, ...timing, keyValueDouble: value });
        }
      }
    }
  }
};

/**
 * Encodes one artboard (the first object) with one animation "idle" and a default state machine
 * "State Machine 1" that plays it. `loop`: 0 one-shot (holds the last frame), 1 loop.
 *
 * `clips` replaces the single idle animation with named clips `{ name, tracks, duration, loop }`.
 * `writeMachine(writer)` replaces the default state machine; `writer.object(type, props)` appends one object.
 *
 * `intro: { tracks, duration }` adds a one-shot animation "intro" that the state machine plays first; once it
 * ends, "idle" takes over. The last intro frame should equal the first idle frame.
 */
export const encodeRive = ({
  objects,
  tracks,
  fps,
  duration,
  easeId,
  loop = 1,
  intro,
  clips,
  writeMachine,
}) => {
  const writer = new Writer();
  writer.bytes.push(...Buffer.from('RIVE', 'ascii'));
  writer.varuint(7);
  writer.varuint(0);
  writer.varuint(0);
  // Empty ToC: every property used here is part of the format 7 baseline known to all runtimes.
  writer.varuint(0);

  writer.object(TYPE.backboard);
  for (const { type, props } of objects) {
    writer.object(type, props);
  }

  const list = clips ?? [{ name: 'idle', tracks, duration, loop }];
  for (const clip of list) {
    writeAnimation(writer, {
      name: clip.name,
      tracks: clip.tracks,
      fps,
      duration: clip.duration,
      easeId,
      loop: clip.loop ?? loop,
    });
  }
  if (!clips && intro) {
    writeAnimation(writer, {
      name: 'intro',
      tracks: intro.tracks,
      fps,
      duration: intro.duration,
      easeId,
      loop: 0,
    });
  }

  if (writeMachine) {
    writeMachine(writer);
  } else {
    writer.object(TYPE.stateMachine, { animationName: 'State Machine 1' });
    writer.object(TYPE.stateMachineLayer, { stateMachineComponentName: 'Layer 1' });
    // Layer states are referenced by their order: 0 entry, 1 any, 2 exit, 3 idle, 4 intro.
    writer.object(TYPE.entryState);
    writer.object(TYPE.stateTransition, { stateToId: intro ? 4 : 3 });
    writer.object(TYPE.anyState);
    writer.object(TYPE.exitState);
    writer.object(TYPE.animationState, { animationId: 0 });
    if (intro) {
      writer.object(TYPE.animationState, { animationId: 1 });
      writer.object(TYPE.stateTransition, {
        stateToId: 3,
        transitionFlags: 4,
        exitTime: Math.floor((intro.duration / fps) * 1000),
      });
    }
  }

  return Buffer.from(writer.bytes);
};
