import express from 'express';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { customAlphabet } from 'nanoid';
import { WebSocket, WebSocketServer } from 'ws';
import { unpack } from '../shared/game.js';
import { Room } from './room.js';

const generateId = customAlphabet('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 6);
// shortcut: だれもいないロビー（30 分残る）も数に入る。1 時間に数百のルームが作られるようになったら、空いたものから片付ける
const MAX_ROOMS = 300;
const MAX_ROOMS_PER_IP = 20;
const MAX_CONNECTIONS = 1000;
const MAX_PER_IP = 150;
const MAX_BUFFER = 1024 * 1024;
const TIMES = { creationWindow: 60_000, messageWindow: 5000, ping: 25_000 };

function loadSpots() {
  const path = new URL('../shared/packs/street.json', import.meta.url);
  return unpack(JSON.parse(readFileSync(path, 'utf8')));
}

function address(req) {
  return req.headers['x-real-ip'] || req.socket.remoteAddress;
}

function sameHost(req) {
  if (req.headers.origin === undefined) return true;
  try {
    const origin = new URL(req.headers.origin);
    return ['http:', 'https:'].includes(origin.protocol) && origin.host === req.headers.host?.toLowerCase();
  } catch {
    return false;
  }
}

function allow(history, limit, windowMs) {
  const now = Date.now();
  while (history.length && history[0] <= now - windowMs) history.shift();
  if (history.length >= limit) return false;
  history.push(now);
  return true;
}

function send(ws, data) {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > MAX_BUFFER) return ws.terminate();
  ws.send(data);
  if (ws.bufferedAmount > MAX_BUFFER) ws.terminate();
}

export function createGameServer({ spots = loadSpots(), times } = {}) {
  const durations = { ...TIMES, ...times };
  const rooms = new Map();
  const creations = new Map();
  const connections = new Map();
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  app.post('/api/rooms', express.json(), (req, res) => {
    if (rooms.size >= MAX_ROOMS) return res.sendStatus(503);
    const ip = address(req);
    const history = creations.get(ip) ?? [];
    let own = 0;
    for (const entry of rooms.values()) if (entry.ip === ip) own++;
    if (own >= MAX_ROOMS_PER_IP || !allow(history, 20, durations.creationWindow)) return res.sendStatus(429);
    creations.set(ip, history);

    let roomId;
    do { roomId = generateId(); } while (rooms.has(roomId));
    const peers = new Map();
    const room = new Room(roomId, req.body ?? {}, {
      spots, times,
      emit(message) {
        const data = JSON.stringify(message);
        for (const ws of peers.values()) send(ws, data);
      },
      // 消した部屋にあとから切断が届いても、席の時計を動かさない
      expire: () => { rooms.delete(roomId); peers.clear(); },
    });
    rooms.set(roomId, { room, peers, ip });
    res.json({ roomId });
  });

  server.on('upgrade', (req, socket, head) => {
    if (req.url.split('?')[0] !== '/ws' || !sameHost(req)) return socket.destroy();
    const ip = address(req);
    const count = connections.get(ip) ?? 0;
    if (count >= MAX_PER_IP || wss.clients.size >= MAX_CONNECTIONS) return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => {
      connections.set(ip, count + 1);
      ws.alive = true;
      ws.on('pong', () => { ws.alive = true; });
      // 不正なフレームの切断は ws が行うため、例外をプロセスに伝えない。
      ws.on('error', () => {});
      const messages = [];
      let entry, playerId;
      ws.on('message', (raw, binary) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (!allow(messages, 30, durations.messageWindow)) return ws.terminate();
        if (binary) return;
        let msg;
        try {
          msg = JSON.parse(raw);
        } catch {
          return;
        }
        if (typeof msg?.type !== 'string') return;
        if (entry) {
          if (entry.peers.get(playerId) === ws) entry.room.handle(playerId, msg);
          return;
        }
        if (msg.type !== 'join' || typeof msg.roomId !== 'string' || typeof msg.name !== 'string'
          || (msg.token !== undefined && typeof msg.token !== 'string')) return;
        const target = rooms.get(msg.roomId.toUpperCase());
        if (!target) {
          send(ws, JSON.stringify({ type: 'error', code: 'none', message: 'ルームが見つかりません。' }));
          return;
        }
        const reply = target.room.join(msg.name, msg.token);
        if (reply.type === 'joined') {
          entry = target;
          playerId = reply.playerId;
          const previous = entry.peers.get(playerId);
          entry.peers.set(playerId, ws);
          // 同じ席を別のタブが開いた。画面はこの番号を見て、つなぎ直しをやめる
          previous?.close(4001);
        }
        send(ws, JSON.stringify(reply));
      });
      ws.on('close', () => {
        const left = connections.get(ip) - 1;
        if (left) connections.set(ip, left);
        else connections.delete(ip);
        // 再接続で交代した古い接続の close は、今の席に反映しない。
        if (entry?.peers.get(playerId) !== ws) return;
        entry.peers.delete(playerId);
        entry.room.leave(playerId);
      });
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive || ws.bufferedAmount > MAX_BUFFER) {
        ws.terminate();
      } else if (ws.readyState === WebSocket.OPEN) {
        ws.alive = false;
        ws.ping();
      }
    }
    const cutoff = Date.now() - durations.creationWindow;
    for (const [ip, history] of creations) {
      if (history.at(-1) <= cutoff) creations.delete(ip);
    }
  }, durations.ping);

  server.on('close', () => {
    clearInterval(heartbeat);
    for (const { room } of rooms.values()) room.dispose();
    wss.close();
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3101;
  createGameServer().listen(port, () => console.log(`JGeo server running on port ${port}`));
}
