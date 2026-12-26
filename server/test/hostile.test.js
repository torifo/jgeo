import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { once, on } from 'node:events';
import net from 'node:net';
import WebSocket from 'ws';
import { createGameServer } from '../index.js';

const spots = Array.from({ length: 10 }, (_, i) => ({
  id: String(i), lat: 35, lng: 139, pref: '13', level: 1, place: '大田区',
}));
const sockets = new Set();
let server, port, base, url;

beforeEach(async () => {
  server = createGameServer({ spots, times: { batch: 10 } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = server.address().port;
  base = `http://127.0.0.1:${port}`;
  url = `ws://127.0.0.1:${port}/ws`;
});

afterEach(async () => {
  for (const ws of sockets) ws.terminate();
  sockets.clear();
  await new Promise(resolve => server.close(resolve));
});

function post(body = {}, ip = '192.0.2.1') {
  return fetch(`${base}/api/rooms`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Real-IP': ip },
    body: JSON.stringify(body),
  });
}

async function createRoom(body) {
  const response = await post(body);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  const { roomId } = await response.json();
  assert.match(roomId, /^[A-HJKMNP-Z2-9]{6}$/);
  return roomId;
}

async function open(target = url, options = {}) {
  const ws = new WebSocket(target, options);
  sockets.add(ws);
  ws.on('error', () => {});
  await once(ws, 'open');
  const messages = on(ws, 'message', { close: ['close'] });
  return {
    ws,
    send: msg => ws.send(JSON.stringify(msg)),
    async receive(type) {
      const { value, done } = await messages.next();
      assert.ok(!done, '応答の前に切断された');
      const message = JSON.parse(value[0]);
      assert.equal(message.type, type);
      return message;
    },
  };
}

async function alive() {
  assert.equal((await fetch(base)).status, 404);
}

test('形の違うメッセージは返事をせずに捨て、同じ接続で入室できる', async () => {
  const roomId = await createRoom();
  const { ws, send, receive } = await open();
  for (const raw of ['null', '1', '"x"', '[]', '{', '{"type":"join","roomId":1}',
    '{"type":"join","roomId":{}}', '{"type":"join"}']) ws.send(raw);
  const join = { type: 'join', roomId, name: 'たび' };
  send({ ...join, name: {} });
  send({ ...join, roomId: 123 });
  send({ ...join, token: [] });
  ws.send(Buffer.from(JSON.stringify(join)));
  send({ ...join, roomId: 'NOROOM' });
  assert.deepEqual(await receive('error'), {
    type: 'error', code: 'none', message: 'ルームが見つかりません。',
  });
  send(join);
  await receive('joined');
  send(join);
  assert.equal((await receive('state')).players.length, 1);
  await alive();
});

test('4096 バイトは受け付け、超過したメッセージで切断しても落ちない', async () => {
  const { ws, receive } = await open();
  ws.send(JSON.stringify({ type: 'join', roomId: 'NOROOM', name: 'a' }).padEnd(4096));
  assert.equal((await receive('error')).code, 'none');
  const closed = once(ws, 'close');
  ws.send('x'.repeat(4097));
  assert.equal((await closed)[0], 1009);
  await alive();
});

test('壊れたフレームで落ちない', async t => {
  const socket = net.connect(port, '127.0.0.1');
  t.after(() => socket.destroy());
  socket.on('error', () => {});
  socket.write('GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n');
  assert.match(String((await once(socket, 'data'))[0]), /^HTTP\/1.1 101/);
  socket.write(Buffer.from([0xff, 0xff, 0xff, 0xff]));
  const [frame] = await once(socket, 'data');
  assert.equal(frame.readUInt16BE(2), 1002);
  socket.destroy();
  await alive();
});

test('/ws 以外と、別の host や不正な Origin は拒否する', async () => {
  await assert.rejects(open(`${url}/`));
  await assert.rejects(open(url, { origin: 'https://example.invalid' }));
  await assert.rejects(open(url, { origin: 'null' }));
  await open(url, { origin: base });
  await alive();
});

test('5 秒以内の 30 通目には応答し、31 通目で切る', async () => {
  const { ws, send, receive } = await open();
  for (let i = 0; i < 29; i++) ws.send('{');
  send({ type: 'join', roomId: 'NOROOM', name: '' });
  assert.equal((await receive('error')).code, 'none');
  const closed = once(ws, 'close');
  ws.send('{}');
  await closed;
  await alive();
});

test('再接続では古い接続だけを切り、進行中の席を保つ', async () => {
  const roomId = await createRoom();
  const join = { type: 'join', roomId, name: '親' };
  const first = await open();
  first.send(join);
  const joined = await first.receive('joined');
  await first.receive('state');
  first.send({ type: 'start' });
  assert.equal((await first.receive('state')).phase, 'play');
  const second = await open();
  const closed = once(first.ws, 'close');
  second.send({ ...join, token: joined.token });
  assert.deepEqual(await second.receive('joined'), joined);
  assert.equal((await closed)[0], 4001);
  const state = await second.receive('state');
  assert.equal(state.hostId, joined.playerId);
  assert.equal(state.players.length, 1);
  assert.equal(state.players[0].on, true);
  second.send({ type: 'guess', lat: 35, lng: 139 });
  await second.receive('guessed');
  assert.equal((await second.receive('state')).phase, 'reveal');
});

test('不正な座標や最終問を越えた操作は無視し、5 問後に再戦できる', async () => {
  const roomId = await createRoom({ range: '00', timeLimit: 'abc' });
  const { send, receive } = await open();
  send({ type: 'join', roomId: roomId.toLowerCase(), name: ' たび ' });
  await receive('joined');
  const lobby = await receive('state');
  assert.deepEqual([lobby.range, lobby.timeLimit], ['jp', 30]);
  send({ type: 'start' });
  let state = await receive('state');
  for (let i = 0; i < 5; i++) {
    assert.equal(state.phase, 'play');
    assert.equal(state.round, i);
    assert.deepEqual(state.question, { id: state.question.id });
    assert.equal(state.answer, null);
    send({ type: 'guess', lat: 'x', lng: null });
    send({ type: 'next' });
    send({ type: 'guess', lat: 35, lng: 139 });
    await receive('guessed');
    const reveal = await receive('state');
    assert.equal(reveal.phase, 'reveal');
    assert.equal(reveal.endsIn, null);
    assert.deepEqual(reveal.answer, { id: state.question.id, lat: 35, lng: 139, pref: '13', place: '大田区' });
    assert.equal(reveal.results[0].name, 'たび');
    send({ type: 'next' });
    state = await receive('state');
  }
  assert.equal(state.phase, 'end');
  assert.equal(state.players[0].total, 25_000);
  send({ type: 'next' });
  send({ type: 'guess', lat: 35, lng: 139 });
  send({ type: 'start' });
  const restart = await receive('state');
  assert.equal(restart.phase, 'play');
  assert.equal(restart.players[0].total, 0);
});

test('部屋の作成は接続元ごとに 1 分で 20 部屋まで', async () => {
  for (let i = 0; i < 20; i++) await createRoom();
  assert.equal((await post()).status, 429);
  assert.equal((await post({}, '192.0.2.2')).status, 200);
});

test('待っても、1 つの接続元が同時に持てる部屋は 20 まで', async () => {
  await new Promise(resolve => server.close(resolve));
  server = createGameServer({ spots, times: { creationWindow: 20 } });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  for (let i = 0; i < 20; i++) await createRoom();
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal((await post()).status, 429);
  assert.equal((await post({}, '192.0.2.2')).status, 200);
});

test('接続元を分けても 300 部屋を超えたら 503 を返す', async () => {
  const ids = new Set();
  for (let i = 0; i < 300; i++) {
    const response = await post({}, `192.0.2.${1 + Math.floor(i / 20)}`);
    assert.equal(response.status, 200);
    ids.add((await response.json()).roomId);
  }
  assert.equal(ids.size, 300);
  assert.equal((await post({}, '192.0.2.16')).status, 503);
});
