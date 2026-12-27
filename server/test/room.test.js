import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, score } from '../../shared/game.js';
import { Room } from '../room.js';

const spots = Array.from({ length: 20 }, (_, i) => ({
  id: String(i), lat: 35 + i / 100, lng: 139, pref: i < 10 ? '13' : '14',
  level: i % 3 + 1, place: i < 10 ? '大田区' : '川崎市', tel: i < 10 ? '03' : '044',
}));

function setup(t, options = {}, times) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const events = [];
  const expire = t.mock.fn();
  const room = new Room('ABC234', options, {
    spots, times, expire, random: () => 0, emit: msg => events.push(msg),
    clock: { now: Date.now, setTimeout, clearTimeout },
  });
  return { room, events, expire, tick: ms => t.mock.timers.tick(ms) };
}

const start = { type: 'start' };
const next = { type: 'next' };
const guess = { type: 'guess', lat: 35, lng: 139 };

test('5 問を通し、同じ部屋で既出の問題を避けて 0 点から再戦する', t => {
  const { room, events } = setup(t, { range: '13' });
  const { playerId } = room.join('たび');
  const seen = new Set();
  for (let game = 0; game < 2; game++) {
    room.handle(playerId, start);
    assert.equal(room.state().players[0].total, 0);
    for (let i = 0; i < 5; i++) {
      const state = events.at(-1);
      assert.equal(state.phase, 'play');
      assert.equal(state.round, i);
      assert.equal(state.rounds, 5);
      assert.equal(state.endsIn, 30_000);
      assert.equal(state.answer, null);
      assert.equal(state.results, null);
      assert.equal(state.players[0].done, false);
      const { id, lat, lng } = spots.find(q => q.id === state.question.id);
      assert.deepEqual(state.question, { id });
      assert.ok(!seen.has(id));
      seen.add(id);
      room.handle(playerId, { type: 'guess', lat, lng });
      const reveal = events.at(-1);
      assert.deepEqual(events.at(-2), { type: 'guessed', id: playerId, count: 1, of: 1 });
      assert.equal(reveal.phase, 'reveal');
      assert.equal(reveal.endsIn, null);
      assert.deepEqual(reveal.answer, { id, lat, lng, pref: '13', place: '大田区', tel: '03' });
      assert.equal(reveal.players[0].total, (i + 1) * 5000);
      room.handle(playerId, next);
    }
    const end = events.at(-1);
    assert.equal(end.phase, 'end');
    assert.equal(end.round, 4);
    assert.equal(end.endsIn, null);
    assert.equal(end.question, null);
    assert.equal(end.answer, null);
    assert.equal(end.results, null);
    assert.equal(end.players[0].total, 25_000);
    room.handle(playerId, guess);
    room.handle(playerId, next);
    assert.equal(events.at(-1), end);
  }
});

test('猶予中の回答を受け付け、未回答は 0 点にする', t => {
  const { room, tick } = setup(t, { timeLimit: 30 });
  const { playerId } = room.join('親');
  const other = room.join('子');
  room.handle(playerId, start);
  tick(29_000);
  assert.equal(room.state().endsIn, 1000);
  tick(2499);
  assert.equal(room.state().endsIn, 0);
  room.handle(playerId, guess);
  assert.equal(room.phase, 'play');
  tick(1);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.state().results[0].points, 5000);
  assert.deepEqual(room.state().results[1], {
    id: other.playerId, name: '子', lat: null, lng: null, km: null, points: 0,
  });
  assert.equal(room.state().endsIn, null);
});

test('制限時間なしでは、ホストが自分の回答のあとに締め切れる', t => {
  const { room } = setup(t, { timeLimit: 0 });
  const a = room.join('あ');
  const b = room.join('い');
  room.join('離れた人');
  room.handle(a.playerId, start);
  room.handle(a.playerId, { type: 'close' });
  assert.equal(room.phase, 'play');
  room.handle(b.playerId, guess);
  room.handle(b.playerId, { type: 'close' });
  assert.equal(room.phase, 'play');
  room.handle(a.playerId, guess);
  room.handle(a.playerId, { type: 'close' });
  assert.equal(room.phase, 'reveal');
  assert.deepEqual(room.state().results.map(r => r.km === null), [false, false, true]);
});

test('制限時間があるときは、ホストも締め切れない', t => {
  const { room } = setup(t, { timeLimit: 30 });
  const a = room.join('あ');
  room.join('い');
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.handle(a.playerId, { type: 'close' });
  assert.equal(room.phase, 'play');
});

test('制限時間なしでは、何分たっても全員の回答を待つ', t => {
  const { room, tick } = setup(t, { timeLimit: 0 });
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  assert.equal(room.state().endsIn, null);
  tick(600_000);
  room.handle(a.playerId, guess);
  tick(600_000);
  assert.equal(room.phase, 'play');
  assert.equal(room.state().endsIn, null);
  room.handle(b.playerId, guess);
  assert.equal(room.phase, 'reveal');
  assert.deepEqual(room.state().results.map(r => r.points), [5000, 5000]);
});

test('答え合わせは何分たっても進行役の next を待つ', t => {
  const { room, tick } = setup(t);
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.handle(b.playerId, guess);
  tick(600_000);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.state().endsIn, null);
  room.handle(b.playerId, next);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.round, 0);
  room.handle(a.playerId, next);
  assert.equal(room.phase, 'play');
  assert.equal(room.round, 1);
  assert.equal(room.state().endsIn, 30_000);
});

test('答え合わせで進行役が切れたら、30 秒後に次の人が進められる', t => {
  const { room, tick } = setup(t);
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.handle(b.playerId, guess);
  room.leave(a.playerId);
  tick(29_999);
  assert.equal(room.hostId, a.playerId);
  room.handle(b.playerId, next);
  assert.equal(room.phase, 'reveal');
  tick(1);
  assert.equal(room.hostId, b.playerId);
  assert.equal(room.phase, 'reveal');
  room.handle(b.playerId, next);
  assert.equal(room.phase, 'play');
  assert.equal(room.round, 1);
});

test('途中で戻っても席と回答を保ち、親は接続中の最古参に残る', t => {
  const { room, tick, events } = setup(t, { timeLimit: 60 });
  const a = room.join('あ');
  const b = room.join('い');
  const c = room.join('う');
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.leave(a.playerId);
  assert.equal(room.hostId, a.playerId);
  tick(30_001);
  assert.equal(room.hostId, b.playerId);
  assert.deepEqual(room.join('別名', a.token), a);
  tick(150);
  assert.equal(room.hostId, b.playerId);
  assert.deepEqual(events.at(-1).players[0], { id: a.playerId, name: 'あ', on: true, total: 0, done: true });
  assert.ok(!JSON.stringify(events).includes(a.token));
  room.handle(a.playerId, { ...guess, lat: 0 });
  room.handle(b.playerId, guess);
  assert.deepEqual(events.at(-1), { type: 'guessed', id: b.playerId, count: 2, of: 3 });
  room.leave(c.playerId);
  // 偽の時計は、進めた先の時刻のまま途中の時計を鳴らすので、分けて進める
  tick(150);
  tick(5849);
  assert.equal(room.phase, 'play');
  tick(1);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.state().results[0].points, 5000);
  room.handle(a.playerId, next);
  assert.equal(room.phase, 'reveal');
  room.handle(b.playerId, next);
  assert.equal(room.phase, 'play');
  room.handle(b.playerId, { type: 'leave' });
  assert.equal(room.hostId, a.playerId);
  tick(0);
  assert.equal(room.phase, 'play');
  room.handle(a.playerId, guess);
  assert.equal(room.phase, 'reveal');
});

test('招待を送りに別のアプリへ移った進行役は、3 分以内に戻れば進行役のまま', t => {
  const { room, tick } = setup(t);
  const a = room.join('あ');
  const b = room.join('い');
  room.leave(a.playerId);
  tick(179_000);
  room.join('あ', a.token);
  tick(300_000);
  assert.equal(room.hostId, a.playerId);
  room.handle(a.playerId, { type: 'leave' });
  assert.equal(room.hostId, b.playerId);
  assert.deepEqual(room.state().players.map(p => p.name), ['い']);
});

test('途中から入った人は 0 点から今の問題に答え、抜けた人の席は次の対戦で空く', t => {
  const { room, tick, events } = setup(t, { timeLimit: 15 });
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  tick(10_000);
  const c = room.join('う', '知らない合言葉');
  tick(150);
  assert.equal(events.at(-1).phase, 'play');
  assert.equal(events.at(-1).endsIn, 4850);
  assert.equal(events.at(-1).players.length, 3);
  room.handle(a.playerId, guess);
  room.handle(b.playerId, guess);
  assert.equal(room.phase, 'play');
  room.handle(c.playerId, guess);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.state().players[2].total, 5000);
  room.leave(b.playerId);
  tick(6000);
  for (let i = 0; i < 5; i++) {
    room.handle(a.playerId, next);
    room.handle(a.playerId, guess);
    room.handle(c.playerId, guess);
  }
  assert.equal(room.phase, 'end');
  assert.equal(room.state().players.length, 3);
  room.handle(a.playerId, start);
  assert.deepEqual(room.state().players.map(p => [p.name, p.total]), [['あ', 0], ['う', 0]]);
});

test('出題中は座標と県と市区町村を伏せ、答え合わせで県内の得点順に並べる', t => {
  const { room, events } = setup(t, { range: '14' });
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  const state = events.at(-1);
  assert.deepEqual(state, {
    type: 'state', roomId: 'ABC234', hostId: a.playerId, phase: 'play',
    range: '14', timeLimit: 30, round: 0, rounds: 5, turn: 1,
    players: [
      { id: a.playerId, name: 'あ', on: true, total: 0, done: false },
      { id: b.playerId, name: 'い', on: true, total: 0, done: false },
    ],
    question: { id: '12' }, endsIn: 30_000, answer: null, results: null,
  });
  room.handle(a.playerId, guess);
  assert.deepEqual(events.at(-1), { type: 'guessed', id: a.playerId, count: 1, of: 2 });
  room.handle(b.playerId, { ...guess, lat: 35.12 });
  const reveal = room.state();
  assert.deepEqual(reveal.question, state.question);
  assert.deepEqual(reveal.answer, { id: '12', lat: 35.12, lng: 139, pref: '14', place: '川崎市', tel: '044' });
  assert.equal(reveal.results[0].id, b.playerId);
  const km = distanceKm(guess, reveal.answer);
  assert.deepEqual(reveal.results[1], {
    id: a.playerId, name: 'あ', lat: 35, lng: 139, km, points: score(km, '14'),
  });
});

test('一瞬切れて戻った人を置いて、答え合わせに進まない', t => {
  const { room, tick, events } = setup(t);
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  room.leave(b.playerId);
  room.handle(a.playerId, guess);
  assert.deepEqual(events.at(-1), { type: 'guessed', id: a.playerId, count: 1, of: 2 });
  tick(3000);
  room.join('い', b.token);
  tick(10_000);
  assert.equal(room.phase, 'play');
  room.handle(b.playerId, guess);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.state().results.filter(r => r.points === 5000).length, 2);
});

test('切れた人を待つ間に別の人が自分で出ても、6 秒で答え合わせに進む', t => {
  const { room, tick } = setup(t, { timeLimit: 0 });
  const a = room.join('あ');
  const b = room.join('い');
  const c = room.join('う');
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.leave(b.playerId);
  tick(1000);
  room.handle(c.playerId, { type: 'leave' });
  tick(150);
  tick(4849);
  assert.equal(room.phase, 'play');
  tick(1);
  assert.equal(room.phase, 'reveal');
});

test('前の問題や前のゲームのピンが遅れて届いても、いまの問題の答えにしない', t => {
  const { room } = setup(t);
  const a = room.join('あ');
  room.handle(a.playerId, start);
  const first = room.state().turn;
  for (let i = 0; i < 5; i++) {
    room.handle(a.playerId, { ...guess, turn: room.state().turn });
    room.handle(a.playerId, next);
    if (i < 4) room.handle(a.playerId, { ...guess, turn: first });
    assert.equal(room.phase, i < 4 ? 'play' : 'end');
  }
  // 次のゲームの 1 問目は、前のゲームの 1 問目と同じラウンド
  room.handle(a.playerId, start);
  room.handle(a.playerId, { ...guess, turn: first });
  assert.equal(room.phase, 'play');
  room.handle(a.playerId, { ...guess, turn: room.state().turn });
  assert.equal(room.phase, 'reveal');
});

test('締め切りを過ぎて届いた答えは、時計が鳴る前でも受け取らない', t => {
  const { room } = setup(t, { timeLimit: 30 });
  const a = room.join('あ');
  room.join('い');
  room.handle(a.playerId, start);
  t.mock.timers.setTime(room.endsAt + 1500);
  assert.equal(room.phase, 'play');
  room.handle(a.playerId, guess);
  assert.equal(room.phase, 'reveal');
  assert.deepEqual(room.state().results.map(r => r.points), [0, 0]);
});

test('答えた人があとから切れても、先に切れた人を待つ時間は延びない', t => {
  const { room, tick } = setup(t, { timeLimit: 0 });
  const [a, b, c] = ['あ', 'い', 'う'].map(name => room.join(name));
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.handle(b.playerId, guess);
  room.leave(c.playerId);
  tick(5000);
  room.leave(b.playerId);
  tick(150);
  assert.equal(room.phase, 'play');
  tick(850);
  assert.equal(room.phase, 'reveal');
});

test('答え終わった人が切れてすぐ次の問題へ進んでも、残りの全員が答えれば 6 秒で進む', t => {
  const { room, tick } = setup(t, { timeLimit: 0 });
  const [a, b] = ['あ', 'い'].map(name => room.join(name));
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.handle(b.playerId, guess);
  room.leave(b.playerId);
  tick(1000);
  room.handle(a.playerId, next);
  room.handle(a.playerId, guess);
  assert.equal(room.phase, 'play');
  tick(4999);
  assert.equal(room.phase, 'play');
  tick(1);
  assert.equal(room.phase, 'reveal');
});

test('進行役は、始まる前と終わったあとに、同じルームのまま範囲と時間を替えられる', t => {
  const { room, events } = setup(t, { range: '13', timeLimit: 30 });
  const a = room.join('あ');
  const b = room.join('い');
  const set = (id, more) => room.handle(id, { type: 'settings', ...more });
  const now = () => [events.at(-1).range, events.at(-1).timeLimit];
  set(b.playerId, { range: '14' });
  assert.equal(events.length, 0);
  set(a.playerId, { range: '14' });
  assert.deepEqual(now(), ['14', 30]);
  set(a.playerId, { timeLimit: 0 });
  assert.deepEqual(now(), ['14', 0]);
  room.handle(a.playerId, start);
  assert.equal(events.at(-1).endsIn, null);
  // 遊んでいる間は替わらない。点の下がり方が途中で変わってしまう
  set(a.playerId, { range: 'jp' });
  assert.equal(room.settings.range, '14');
  for (let i = 0; i < 5; i++) {
    room.handle(a.playerId, guess);
    room.handle(b.playerId, guess);
    assert.equal(room.state().answer.pref, '14');
    room.handle(a.playerId, next);
  }
  set(a.playerId, { range: '13', timeLimit: 15 });
  assert.equal(events.at(-1).phase, 'end');
  room.handle(a.playerId, start);
  assert.deepEqual([...now(), events.at(-1).endsIn], ['13', 15, 15_000]);
});

test('5 問目の答え合わせで進行役が替わっても、終わらせてから、もう一度遊べる', t => {
  const { room, tick } = setup(t);
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  for (let i = 0; i < 5; i++) {
    room.handle(a.playerId, guess);
    room.handle(b.playerId, guess);
    if (i < 4) room.handle(a.playerId, next);
  }
  room.leave(a.playerId);
  tick(30_000);
  assert.equal(room.hostId, b.playerId);
  room.handle(b.playerId, start);
  assert.equal(room.phase, 'reveal');
  room.handle(b.playerId, next);
  room.handle(b.playerId, start);
  assert.deepEqual([room.phase, room.round], ['play', 0]);
});

test('既定値、名前の重複、親と phase による操作制限', t => {
  const { room, events, tick } = setup(t, { range: 13, timeLimit: 90 });
  const a = room.join('  ');
  const b = room.join(' ゲスト ');
  const name = '🗾'.repeat(13);
  room.join(name);
  room.join(name);
  tick(150);
  const lobby = events.at(-1);
  assert.deepEqual(lobby.players.map(p => p.name), ['ゲスト', 'ゲスト2', '🗾'.repeat(12), '🗾'.repeat(11) + '2']);
  assert.deepEqual([lobby.range, lobby.timeLimit], ['jp', 30]);
  assert.equal(lobby.question, null);
  assert.equal(lobby.answer, null);
  room.handle(b.playerId, start);
  assert.equal(events.length, 1);
  room.handle(a.playerId, start);
  assert.equal(room.state().endsIn, 30_000);
  room.handle(a.playerId, start);
  room.handle(a.playerId, next);
  for (const [lat, lng] of [[NaN, 0], ['0', 0], [0, null], [91, 0], [-91, 0], [0, -361], [0, 361]]) {
    room.handle(a.playerId, { type: 'guess', lat, lng });
  }
  assert.equal(events.length, 2);
  // 地図を引くと、東経 180 度より右も押せる
  room.handle(a.playerId, { type: 'guess', lat: -90, lng: 199 });
  assert.equal(events.at(-1).type, 'guessed');
});

test('誰も入室しなかった部屋は 1 分で消す', t => {
  const { room, tick, expire } = setup(t);
  tick(59_999);
  assert.equal(expire.mock.callCount(), 0);
  tick(1);
  assert.equal(expire.mock.callCount(), 1);
  assert.equal(room.players.size, 0);
});

test('ロビーの席は 3 分、部屋は全員の切断から 30 分で消し、復帰で削除を取り消す', t => {
  const { room, tick, expire } = setup(t);
  const a = room.join('あ');
  room.leave(a.playerId);
  tick(179_999);
  assert.deepEqual(room.join('あ', a.token), a);
  tick(1);
  assert.equal(room.players.size, 1);
  room.leave(a.playerId);
  tick(180_000);
  assert.equal(room.players.size, 0);
  tick(1_619_999);
  assert.equal(expire.mock.callCount(), 0);
  // 遅れてリンクを開いた人が、進行役になって始められる
  const b = room.join('い');
  assert.equal(room.hostId, b.playerId);
  room.leave(b.playerId);
  tick(1_800_000);
  assert.equal(expire.mock.callCount(), 1);
});

test('自分で出たあとと、始まったあとの部屋は、だれもいなくなって 5 分で消す', t => {
  for (const [begin, bye] of [[false, true], [true, false]]) {
    const { room, tick, expire } = setup(t);
    const a = room.join('あ');
    if (begin) room.handle(a.playerId, start);
    room.leave(a.playerId, bye);
    tick(299_999);
    assert.equal(expire.mock.callCount(), 0);
    tick(1);
    assert.equal(expire.mock.callCount(), 1);
    t.mock.timers.reset();
  }
});

test('全員が切れても制限時間内の復帰で続行できる', t => {
  const { room, tick, expire } = setup(t, {}, { empty: 2000 });
  const a = room.join('あ');
  room.handle(a.playerId, start);
  room.leave(a.playerId);
  tick(1999);
  assert.deepEqual(room.join('あ', a.token), a);
  tick(1);
  assert.equal(expire.mock.callCount(), 0);
  assert.equal(room.phase, 'play');
  room.handle(a.playerId, guess);
  assert.equal(room.phase, 'reveal');
});

test('全員切断後に回答済みの人だけが戻ったら、そのまま正解を発表する', t => {
  const { room, tick, events } = setup(t);
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.leave(a.playerId);
  room.leave(b.playerId);
  tick(1000);
  assert.equal(room.phase, 'play');
  room.join('あ', a.token);
  tick(150);
  tick(4849);
  assert.equal(room.phase, 'play');
  tick(1);
  assert.equal(events.at(-1).phase, 'reveal');
  assert.equal(events.at(-1).players[0].total, 5000);
  assert.equal(events.filter(e => e.phase === 'reveal').length, 1);
});

test('切れた人を待つ時計が鳴り終わったあとに、回答済みの人だけが戻っても、正解を発表する', t => {
  const { room, tick } = setup(t, { timeLimit: 0 });
  const a = room.join('あ');
  const b = room.join('い');
  room.handle(a.playerId, start);
  room.handle(a.playerId, guess);
  room.leave(a.playerId);
  room.leave(b.playerId);
  tick(150);
  tick(5850);
  assert.equal(room.phase, 'play');
  room.join('あ', a.token);
  tick(150);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.state().players[0].total, 5000);
});

test('100 人の入室を 1 通にまとめ、5 問で 500 回の回答を受け付ける', t => {
  const { room, tick, events } = setup(t);
  const players = Array.from({ length: 100 }, () => room.join('旅人'));
  assert.deepEqual(room.join('101人目'), { type: 'error', code: 'full', message: 'ルームが満員です。' });
  assert.deepEqual(room.join('復帰', players[0].token), players[0]);
  tick(149);
  assert.equal(events.length, 0);
  tick(1);
  assert.equal(events.length, 1);
  assert.equal(events[0].players.length, 100);
  assert.equal(events[0].players.at(-1).name, '旅人100');
  const host = players[0].playerId;
  room.handle(host, start);
  for (let round = 0; round < 5; round++) {
    const { id } = room.state().question;
    const { lat, lng } = spots.find(q => q.id === id);
    for (const { playerId } of players) room.handle(playerId, { type: 'guess', lat, lng });
    assert.equal(room.phase, 'reveal');
    assert.equal(room.state().results.length, 100);
    room.handle(host, next);
  }
  assert.equal(room.phase, 'end');
  assert.ok(room.state().players.every(p => p.total === 25_000));
  assert.equal(events.filter(e => e.type === 'guessed').length, 500);
  assert.equal(events.filter(e => e.type === 'state').length, 12);
});
