var PIT_ATTEMPTS = 1;
var SOLO_ATTEMPTS = 1e5;
var READY_MS = 1e4;
var REMATCH_WAIT_MS = 2600;
var PIT_BOUT_MS = 18e4;
var ATTEMPT_MS = PIT_BOUT_MS + 24e3;
var MAX_WAITING = 16;
function emptyQueue() {
  return { revision: 0, waiting: [], active: null };
}
function pitAttempts(turn) {
  return turn.entry === "solo" ? SOLO_ATTEMPTS : PIT_ATTEMPTS;
}
function pitCanRetry(turn, outcome) {
  return turn.entry === "solo" && turn.used < pitAttempts(turn) && outcome !== "left";
}
function pitTurnExpired(turn, now) {
  return turn.expiresAt !== null && now >= turn.expiresAt;
}
function withoutWaiters(turn, waiting) {
  if (turn?.entry === "solo" && !turn.fighting && !waiting.length && turn.expiresAt !== null) {
    return { ...turn, expiresAt: null };
  }
  return turn;
}
function advance(state, now, waiting = state.waiting) {
  const [next, ...rest] = waiting;
  const revision = state.revision + 1;
  return {
    ...state,
    revision,
    waiting: rest,
    active: next ? {
      ...next,
      number: revision,
      used: 0,
      fighting: false,
      entry: "circle",
      readyAt: now,
      expiresAt: now + READY_MS
    } : null
  };
}
function applyQueueAction(state, guest, action, now) {
  const turn = state.active;
  if (action.kind === "join") {
    if (turn?.id === guest.id || state.waiting.some((member) => member.id === guest.id) || state.waiting.length >= MAX_WAITING)
      return state;
    const revision = state.revision + 1;
    if (!turn && !state.waiting.length)
      return {
        ...state,
        revision,
        active: { ...guest, number: revision, used: 1, fighting: true, entry: "solo", readyAt: now, expiresAt: now + ATTEMPT_MS }
      };
    const waiting = [...state.waiting, guest];
    return turn ? {
      ...state,
      waiting,
      revision,
      active: turn.expiresAt === null ? { ...turn, expiresAt: Math.max(now, turn.readyAt) + READY_MS } : turn
    } : advance(state, now, waiting);
  }
  if (action.kind === "leave") {
    if (turn?.id === guest.id)
      return advance(state, now);
    const waiting = state.waiting.filter((member) => member.id !== guest.id);
    return waiting.length < state.waiting.length ? {
      ...state,
      waiting,
      active: withoutWaiters(turn, waiting),
      revision: state.revision + 1
    } : state;
  }
  if (!turn || turn.id !== guest.id || turn.number !== action.turn || turn.used !== action.used)
    return state;
  if (action.kind === "start") {
    if (turn.fighting || turn.used >= pitAttempts(turn) || now < turn.readyAt || pitTurnExpired(turn, now))
      return state;
    return {
      ...state,
      revision: state.revision + 1,
      active: { ...turn, used: turn.used + 1, fighting: true, expiresAt: now + ATTEMPT_MS }
    };
  }
  if (!turn.fighting)
    return state;
  if (action.kind === "last-resort") {
    return turn.lastResortOffered ? state : {
      ...state,
      revision: state.revision + 1,
      active: { ...turn, lastResortOffered: true }
    };
  }
  if (state.waiting.length) {
    return advance(state, now, action.outcome === "left" ? state.waiting : [...state.waiting, { id: turn.id, name: turn.name }]);
  }
  if (!pitCanRetry(turn, action.outcome))
    return advance(state, now);
  const readyAt = now + REMATCH_WAIT_MS;
  return { ...state, revision: state.revision + 1, active: {
    ...turn,
    fighting: false,
    readyAt,
    expiresAt: turn.entry === "solo" && !state.waiting.length ? null : readyAt + READY_MS
  } };
}
function removeUnavailable(state, available, now) {
  const waiting = state.waiting.filter((guest) => available.has(guest.id));
  const turn = withoutWaiters(state.active, waiting);
  if (turn && (pitTurnExpired(turn, now) || !available.has(turn.id))) {
    const next = advance(state, now, waiting);
    return !turn.fighting && pitTurnExpired(turn, now) ? { ...next, missed: { id: turn.id, at: now } } : next;
  }
  return waiting.length < state.waiting.length || turn !== state.active ? { ...state, waiting, active: turn, revision: state.revision + 1 } : state;
}

var QUEUE_PEER_MS = 2e4;
var QUEUE_PRESENCE_WRITE_MS = 2e3;
var QUEUE_ROOM_MAX_PEERS = 64;
function emptyQueueRoom() {
  return { queue: emptyQueue(), peers: {} };
}
var isId = (id) => typeof id === "string" && id.length > 0 && id.length <= 80;
var isWhole = (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
function validQueue(value) {
  if (!value || typeof value !== "object")
    return false;
  const queue = value;
  if (!isWhole(queue.revision) || !Array.isArray(queue.waiting) || queue.waiting.length > MAX_WAITING || queue.waiting.some((guest) => !guest || !isId(guest.id)))
    return false;
  const turn = queue.active;
  if (turn && (!isId(turn.id) || !isWhole(turn.number) || !isWhole(turn.used) || !isWhole(turn.readyAt) || turn.expiresAt !== null && !isWhole(turn.expiresAt) || typeof turn.fighting !== "boolean" || turn.expiresAt === null && (turn.fighting || turn.entry !== "solo") || turn.entry !== "solo" && turn.entry !== "circle"))
    return false;
  return !queue.missed || isId(queue.missed.id) && isWhole(queue.missed.at);
}
function parseQueueAction(value) {
  if (!value || typeof value !== "object")
    return null;
  const action = value;
  if (action.kind === "join" || action.kind === "leave")
    return { kind: action.kind };
  if (!isWhole(action.turn) || !isWhole(action.used))
    return null;
  if (action.kind === "start" || action.kind === "last-resort")
    return { kind: action.kind, turn: action.turn, used: action.used };
  if (action.kind === "end" && (action.outcome === "won" || action.outcome === "lost" || action.outcome === "left")) {
    return { kind: "end", turn: action.turn, used: action.used, outcome: action.outcome };
  }
  return null;
}
function readQueueRoom(value) {
  if (!value || typeof value !== "object")
    return emptyQueueRoom();
  const room = value;
  const peers = {};
  if (room.peers && typeof room.peers === "object") {
    for (const [id, peer] of Object.entries(room.peers).slice(0, QUEUE_ROOM_MAX_PEERS)) {
      if (isId(id) && peer && isWhole(peer.seenAt))
        peers[id] = { name: String(peer.name ?? "").slice(0, 24), seenAt: peer.seenAt };
    }
  }
  return { queue: validQueue(room.queue) ? room.queue : emptyQueue(), peers };
}
function syncQueueRoom(room, id, name, action, now) {
  let changed = false;
  const peers = {};
  for (const [peer, seen] of Object.entries(room.peers)) {
    if (now - seen.seenAt <= QUEUE_PEER_MS)
      peers[peer] = seen;
    else
      changed = true;
  }
  const known = peers[id];
  if (!known || known.name !== name || now - known.seenAt >= QUEUE_PRESENCE_WRITE_MS) {
    if (known || Object.keys(peers).length < QUEUE_ROOM_MAX_PEERS) {
      peers[id] = { name, seenAt: now };
      changed = true;
    }
  }
  let queue = removeUnavailable(room.queue, new Set(Object.keys(peers)), now);
  if (queue !== room.queue)
    changed = true;
  if (action && peers[id]) {
    const next = applyQueueAction(queue, { id, name }, action, now);
    if (next !== queue) {
      queue = next;
      changed = true;
    }
  }
  return { room: changed ? { queue, peers } : room, changed };
}
export {
  QUEUE_PEER_MS,
  QUEUE_PRESENCE_WRITE_MS,
  QUEUE_ROOM_MAX_PEERS,
  emptyQueueRoom,
  parseQueueAction,
  readQueueRoom,
  syncQueueRoom,
  validQueue
};
