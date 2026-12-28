import { randomUUID } from 'node:crypto';
import { distanceKm, pick, ROUNDS, score, TIME, TIMES } from '../shared/game.js';
import { isRange } from '../shared/prefs.js';

const MAX_PLAYERS = 100;
const DURATIONS = {
  second: 1000, grace: 1500, batch: 150, back: 6000,
  seat: 30_000, empty: 300_000, unused: 60_000,
  // 始まる前は、招待を送りに別のアプリへ移った人と、あとからリンクを開く人を、長く待つ
  lobbySeat: 180_000, lobbyEmpty: 1_800_000,
};
const systemClock = { now: Date.now, setTimeout, clearTimeout };

function settings({ range, timeLimit }) {
  return {
    range: isRange(range) ? range : 'jp',
    timeLimit: TIMES.includes(timeLimit) ? timeLimit : TIME,
  };
}

function uniqueName(name, players) {
  const chars = Array.from(name.trim() || 'ゲスト').slice(0, 12);
  const taken = new Set(players.map(p => p.name));
  let candidate = chars.join('');
  for (let n = 2; taken.has(candidate); n++) {
    candidate = chars.slice(0, 12 - String(n).length).join('') + n;
  }
  return candidate;
}

export class Room {
  players = new Map();
  hostId = null;
  phase = 'lobby';
  round = 0;
  // 出題のたびに増える番号。次のゲームになっても戻らない
  turn = 0;
  seen = new Set();
  endsAt = null;
  results = null;

  constructor(id, options, { spots, emit, expire, clock = systemClock, random = Math.random, times }) {
    this.id = id;
    this.settings = settings(options);
    this.spots = spots;
    this.emit = emit;
    this.expire = expire;
    this.clock = clock;
    this.random = random;
    this.times = { ...DURATIONS, ...times };
    this.expiry = clock.setTimeout(() => this.dispose(), this.times.unused);
  }

  dispose() {
    this.clock.clearTimeout(this.expiry);
    this.clock.clearTimeout(this.phaseTimer);
    this.clock.clearTimeout(this.batchTimer);
    for (const p of this.players.values()) {
      this.clock.clearTimeout(p.seatTimer);
      this.clock.clearTimeout(p.backTimer);
    }
    this.expire();
  }

  state() {
    const reveal = this.phase === 'reveal';
    const q = this.questions?.[this.round];
    return {
      type: 'state', roomId: this.id, hostId: this.hostId, phase: this.phase,
      ...this.settings, round: this.round, rounds: ROUNDS, turn: this.turn,
      players: Array.from(this.players.values(), ({ id, name, on, total, guess }) =>
        ({ id, name, on, total, done: !!guess })),
      question: reveal || this.phase === 'play' ? { id: q.id } : null,
      endsIn: this.endsAt === null ? null : Math.max(0, this.endsAt - this.clock.now()),
      answer: reveal ? { id: q.id, lat: q.lat, lng: q.lng, pref: q.pref, place: q.place, tel: q.tel } : null,
      results: this.results,
    };
  }

  publish() {
    this.clock.clearTimeout(this.batchTimer);
    this.batchTimer = null;
    this.emit(this.state());
  }

  presenceChanged() {
    // 入室が続いても最初の人を待たせないように、最初の変更から数える。
    this.batchTimer ??= this.clock.setTimeout(() => {
      // 全員切断後に回答済みの人だけが戻ると、新たな回答なしで条件がそろう。
      if (this.phase === 'play' && this.checkGuesses()) return;
      this.publish();
    }, this.times.batch);
  }

  join(name, token) {
    let player = token && [...this.players.values()].find(p => p.token === token);
    if (!player) {
      if (this.players.size >= MAX_PLAYERS) return { type: 'error', code: 'full', message: 'ルームが満員です。' };
      player = {
        id: randomUUID(), token: randomUUID(), name: uniqueName(name, [...this.players.values()]),
        total: 0, guess: null,
      };
      this.players.set(player.id, player);
    }
    this.clock.clearTimeout(this.expiry);
    this.clock.clearTimeout(player.seatTimer);
    player.on = true;
    this.hostId ??= player.id;
    this.presenceChanged();
    return { type: 'joined', playerId: player.id, token: player.token, roomId: this.id };
  }

  // quit は、自分で部屋を出たとき。切れただけなら、戻ってくるのを待つ
  leave(id, quit = false) {
    const player = this.players.get(id);
    if (!player?.on) return;
    player.on = false;
    player.leftAt = quit ? -Infinity : this.clock.now();
    const invite = this.phase === 'lobby' && !quit;
    if (![...this.players.values()].some(p => p.on)) {
      this.expiry = this.clock.setTimeout(() => this.dispose(), this.times[invite ? 'lobbyEmpty' : 'empty']);
    }
    // 切れただけの人から、席や進行役をすぐに取らない
    const free = () => {
      if (!player.total && !player.guess) this.players.delete(id);
      if (this.hostId === id) this.hostId = [...this.players.values()].find(p => p.on)?.id ?? null;
      this.presenceChanged();
    };
    if (quit) free();
    else player.seatTimer = this.clock.setTimeout(free, this.times[invite ? 'lobbySeat' : 'seat']);
    this.presenceChanged();
    if (quit) return;
    // 一瞬切れただけの人を置いて答え合わせに進まないよう、少し待ってから数え直す。時計は人ごとに持ち、あとから切れた人で延びないようにする
    this.clock.clearTimeout(player.backTimer);
    player.backTimer = this.clock.setTimeout(() => {
      if (this.phase === 'play') this.checkGuesses();
    }, this.times.back);
  }

  handle(id, msg) {
    const player = this.players.get(id);
    if (!player?.on) return;
    if (msg.type === 'leave') return this.leave(id, true);
    if (msg.type === 'guess' && this.phase === 'play' && !player.guess) {
      const { lat, lng, turn = this.turn } = msg;
      // 裏に回っていた端末が、前の問題や前のゲームのピンを遅れて送ってくることがある
      if (turn !== this.turn) return;
      if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 360) return;
      if (this.endsAt !== null && this.clock.now() >= this.endsAt + this.times.grace) return this.reveal();
      player.guess = { lat, lng };
      this.checkGuesses(id);
      return;
    }
    if (id !== this.hostId) return;
    if (msg.type === 'next' && this.phase === 'reveal') return this.next();
    // 制限時間なしでは、離れた人が 1 人いるだけで全員が止まる。ホストは自分が答えたあと、締め切れる
    if (msg.type === 'close' && this.phase === 'play' && this.endsAt === null && player.guess) return this.reveal();
    if (this.phase !== 'lobby' && this.phase !== 'end') return;
    if (msg.type === 'settings') {
      this.settings = settings({ ...this.settings, ...msg });
      this.publish();
    }
    if (msg.type === 'start') {
      const questions = pick(this.spots, { range: this.settings.range, avoid: this.seen, random: this.random });
      if (questions.length !== ROUNDS) return;
      this.questions = questions;
      for (const q of questions) this.seen.add(q.id);
      // 抜けた人の席はここで空ける。途中からでも入り直せる
      for (const p of this.players.values()) {
        if (p.on) {
          p.total = 0;
        } else {
          this.clock.clearTimeout(p.seatTimer);
          this.players.delete(p.id);
        }
      }
      this.round = 0;
      this.play();
    }
  }

  checkGuesses(id) {
    const now = this.clock.now();
    // 時計は数 ms 早く鳴ることがある。ちょうどの値で比べると、数え直しが空振りして時間切れまで待つことになる
    const here = [...this.players.values()].filter(p => p.on || now - p.leftAt < this.times.back - 50);
    const count = here.filter(p => p.guess).length;
    if (id) this.emit({ type: 'guessed', id, count, of: here.length });
    if (!here.length || count !== here.length) return false;
    this.reveal();
    return true;
  }

  play() {
    this.phase = 'play';
    this.turn++;
    this.results = null;
    for (const p of this.players.values()) p.guess = null;
    if (this.settings.timeLimit > 0) {
      const duration = this.settings.timeLimit * this.times.second;
      this.endsAt = this.clock.now() + duration;
      // 通信の猶予は画面のカウントダウンに含めない。
      this.phaseTimer = this.clock.setTimeout(() => this.reveal(), duration + this.times.grace);
    }
    this.publish();
  }

  reveal() {
    this.clock.clearTimeout(this.phaseTimer);
    this.endsAt = null;
    this.phase = 'reveal';
    const q = this.questions[this.round];
    this.results = Array.from(this.players.values(), p => {
      const { id, name, guess } = p;
      if (!guess) return { id, name, lat: null, lng: null, km: null, points: 0 };
      const km = distanceKm(guess, q);
      const points = score(km, this.settings.range);
      p.total += points;
      return { id, name, ...guess, km, points };
    }).sort((a, b) => b.points - a.points);
    this.publish();
  }

  next() {
    if (this.round + 1 < ROUNDS) {
      this.round++;
      this.play();
      return;
    }
    this.phase = 'end';
    this.results = null;
    this.publish();
  }
}
