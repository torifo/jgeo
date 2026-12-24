// 外から届くおかしな要求で、サーバーが落ちないことを確かめる
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const PORT = 3191;
const base = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, ['index.js'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, PORT },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await once(server.stdout, 'data');
});
after(() => server.kill());

const createRoom = async (body = { timeLimit: 0 }) =>
  (await (await fetch(`${base}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()).roomId;

async function open() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
  ws.on('error', () => {});
  await once(ws, 'open');
  return ws;
}

// 送ったあと、サーバーが生きて返事をするか
async function alive() {
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(server.exitCode, null, 'サーバーが落ちた');
  assert.equal((await fetch(`${base}/api/rooms/NOROOM`)).status, 404);
}

for (const raw of ['null', '1', '"x"', '[]', '{', '{"type":"join","roomId":1}', '{"type":"join","roomId":{}}', '{"type":"join"}']) {
  test(`形の違うメッセージで落ちない: ${raw}`, async () => {
    const ws = await open();
    ws.send(raw);
    await alive();
    ws.close();
  });
}

test('大きすぎるメッセージは切断し、落ちない', async () => {
  const ws = await open();
  ws.send('x'.repeat(200_000));
  const [code] = await once(ws, 'close');
  assert.equal(code, 1009);
  await alive();
});

test('壊れたフレームで落ちない', async () => {
  const s = net.connect(PORT, '127.0.0.1');
  s.on('error', () => {});
  s.write('GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n');
  await once(s, 'data');
  s.write(Buffer.from([0xff, 0xff, 0xff, 0xff]));
  await alive();
  s.destroy();
});

test('最後のラウンドを越えた回答や、数字でない座標で落ちない', async () => {
  const roomId = await createRoom({ timeLimit: 'abc' });
  const ws = await open();
  const got = [];
  ws.on('message', (m) => got.push(JSON.parse(m)));
  ws.send(JSON.stringify({ type: 'join', roomId, playerName: { a: 1 } }));
  ws.send(JSON.stringify({ type: 'start_game', timeLimit: 1e12 }));
  ws.send(JSON.stringify({ type: 'submit_guess', lat: 'x', lng: null }));
  for (let i = 0; i < 7; i++) ws.send(JSON.stringify({ type: 'next_round' }));
  ws.send(JSON.stringify({ type: 'submit_guess', lat: 35, lng: 139 }));
  await alive();
  assert.equal(typeof got.find((m) => m.type === 'room_state').players[0].name, 'string');
  ws.close();
});

test('ふつうに 5 ラウンド遊べる', async () => {
  const roomId = await createRoom();
  const ws = await open();
  const next = (type) => new Promise((r) => ws.on('message', function f(m) { const d = JSON.parse(m); if (d.type === type) { ws.off('message', f); r(d); } }));
  let wait = next('joined');
  ws.send(JSON.stringify({ type: 'join', roomId: roomId.toLowerCase(), playerName: 'たび' }));
  await wait;
  wait = next('game_start');
  ws.send(JSON.stringify({ type: 'start_game', timeLimit: 0 }));
  assert.equal((await wait).totalRounds, 5);
  const end = next('game_end');
  for (let i = 0; i < 5; i++) {
    const result = next('round_result');
    ws.send(JSON.stringify({ type: 'submit_guess', lat: 35, lng: 139 }));
    assert.equal((await result).results[0].playerName, 'たび');
    ws.send(JSON.stringify({ type: 'next_round' }));
  }
  assert.ok((await end).finalScores[0].totalScore > 0);
  ws.close();
});

test('部屋は上限を越えて作れない', async () => {
  let status = 200;
  for (let i = 0; i < 1100 && status === 200; i++) status = (await fetch(`${base}/api/rooms`, { method: 'POST' })).status;
  assert.equal(status, 503);
});
