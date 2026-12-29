/**
 * What is it worth to play Forced Measurement before placing troops instead of after?
 *   npx tsx src/sim/forcedTiming.ts [--players 2] [--mode missions] [--seconds 50] [--seed 1]
 *
 * Takes real positions from bot games in which the player to move holds the card and borders an enemy
 * stack. For every sector p that could get the new troops and both results r, it plays the game out
 * many times to estimate W(r, p), the chance to win. Then:
 *   after  = max over p of the average over r (place first, then measure)
 *   before = average over r of the max over p (measure first, then place knowing the result)
 *   unused = max over p without playing the card this turn
 * Playouts differ in card order and in how each later turn is played, because identical bots on an
 * identical deck would replay the same game. The best p is chosen on one set of playouts and scored on another, so luck is not counted as skill.
 */
import { Game, makeConfig, seededSource, shuffle, type PlayerId, type RandomSource } from "../engine/index.js";
import { loadMap } from "../node/loadMap.js";
import { makeBot } from "./bots.js";

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? def) : def;
};
const PLAYERS = Number(arg("players", "2")) as 2 | 3 | 4;
const MODE = arg("mode", "missions") as "missions" | "domination";
const SECONDS = Number(arg("seconds", "50"));
const PICK = 120;
const SCORE = 100;
const MAX_PLACEMENTS = 6;
const MAX_ROUNDS = 40;

const map = loadMap();
const config = makeConfig(PLAYERS, { mode: MODE });
const player = makeBot("fmLate");
/** Later turns: a random style each time. */
const varied = ["fmLate", "quantum", "greedy", "qturtle"].map(makeBot);
/** Plays the rest of the examined turn: the card has been dealt with already. */
const restOfTurn = makeBot("fmNever");

let seed = Number(arg("seed", "1")) * 1_000_003;

function clone(g: Game, source: RandomSource): Game {
  const shared = new Set<unknown>([g.map, g.config]);
  const copy = Object.create(Game.prototype) as Record<string, unknown>;
  for (const [k, v] of Object.entries(g)) copy[k] = shared.has(v) ? v : isSource(v) ? source : k === "log" ? [] : structuredClone(v);
  return copy as unknown as Game;
}
const isSource = (v: unknown) => typeof v === "object" && v !== null && typeof (v as RandomSource).measure === "function";

interface Outcome {
  win: number;
  conquests: number;
}

/** Average result of `n` playouts. `result` null = the card stays in hand this turn. */
function playouts(g: Game, me: PlayerId, stack: number, result: 0 | 1 | null, to: string, n: number): Outcome {
  let win = 0;
  let conquests = 0;
  for (let i = 0; i < n; i++) {
    const src = seededSource(seed++);
    let forced = result;
    const c = clone(g, {
      ...src,
      rng: src.rng,
      measure: () => {
        const r = forced ?? src.measure();
        forced = null;
        return r;
      },
    });
    shuffle(c.deck, src.rng);
    shuffle(c.quantumDeck, src.rng);
    c.place({ [to]: c.reinforcementsLeft });
    if (!c.isOver) c.endPhase();
    if (!c.isOver && result !== null) c.playForcedMeasurement(stack);
    if (!c.isOver) finishTurn(c);
    conquests += c.log.filter((e) => e.type === "attack" && e.player === me && e.won).length;
    while (!c.isOver && c.round <= MAX_ROUNDS) varied[Math.floor(src.rng() * varied.length)]!.turn(c);
    if (c.winner === me) win++;
  }
  return { win: win / n, conquests: conquests / n };
}

function finishTurn(c: Game): void {
  // The bot starts its turn in Reinforce; with nothing left to place that phase does nothing.
  c.phase = "reinforce";
  restOfTurn.turn(c);
}

const avg2 = (a: Outcome, b: Outcome): Outcome => ({ win: (a.win + b.win) / 2, conquests: (a.conquests + b.conquests) / 2 });
const argmax = (xs: number[]) => xs.indexOf(Math.max(...xs));

function examine(g: Game, me: PlayerId) {
  const borders = (s: string) => g.neighbors(s).some((n) => g.owner(n) !== me);
  const near = g.stacks
    .filter((st) => st.owner !== me && st.branches.some((b) => g.neighbors(b).some((n) => g.owner(n) === me)))
    .sort((a, b) => b.size - a.size);
  const stack = near[0];
  if (!stack) return null;
  const touches = (s: string) => stack.branches.some((b) => g.neighbors(b).includes(s));
  const places = g
    .ownedSectors(me)
    .filter(borders)
    .sort((a, b) => Number(touches(b)) - Number(touches(a)) || g.troops(b) - g.troops(a))
    .slice(0, MAX_PLACEMENTS);
  const table = (r: 0 | 1 | null, n: number) => places.map((p) => playouts(g, me, stack.id, r, p, n));
  const pick = [table(0, PICK), table(1, PICK), table(null, 2 * PICK)] as const;
  const afterP = argmax(places.map((_, i) => pick[0][i]!.win + pick[1][i]!.win));
  const best = pick.map((t) => argmax(t.map((o) => o.win)));
  const score = (r: 0 | 1 | null, i: number, n = SCORE) => playouts(g, me, stack.id, r, places[i]!, n);
  return {
    size: stack.size,
    troops: g.reinforcementsLeft,
    before: avg2(score(0, best[0]!), score(1, best[1]!)),
    after: avg2(score(0, afterP), score(1, afterP)),
    unused: score(null, best[2]!, 2 * SCORE),
    changed: best[0] !== best[1],
  };
}

const rows: NonNullable<ReturnType<typeof examine>>[] = [];
const end = Date.now() + SECONDS * 1000;
let games = 0;
let chances = 0;
while (Date.now() < end) {
  const g = new Game(config, map, seededSource(seed++));
  while (g.phase === "setup") player.setup(g);
  games++;
  let examined = false;
  while (!g.isOver && g.round <= MAX_ROUNDS) {
    const me = g.current;
    if (g.players[me]!.quantumCards.includes("forcedMeasurement") && g.players[me]!.cards.length < g.config.handLimit) {
      if (!examined) {
        const row = examine(g, me);
        if (row) {
          rows.push(row);
          examined = true; // one position per game keeps the samples independent
          chances++;
        }
      }
    }
    player.turn(g);
  }
}

console.log(JSON.stringify({ players: PLAYERS, mode: MODE, games, chances, rows }));
