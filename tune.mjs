/* Подбор сложности секторов: node tune.mjs
   Для каждого сектора ищет scale, при котором эталонный отряд побеждает ~в 60% боёв. */
import { SECTORS } from './js/data.js';
import { Battle } from './js/battle.js';
import { refSquad, rngFrom } from './sim.mjs';

function winRate(state, sector, scale, n = 160) {
  const test = { ...sector, scale };
  let wins = 0;
  for (let i = 0; i < n; i += 1) {
    const b = new Battle(state, test, { rng: rngFrom(1000 + i) });
    let steps = 0;
    while (!b.finished && steps < 40) { b.nextRound(); steps += 1; }
    if (b.win) wins += 1;
  }
  return wins / n;
}

const target = 0.6;
const result = {};
for (const sector of SECTORS) {
  const st = refSquad(sector.minLvl);
  let lo = 0.6; let hi = 3.4;
  for (let it = 0; it < 11; it += 1) {
    const mid = (lo + hi) / 2;
    if (winRate(st, sector, mid, 160) > target) lo = mid; else hi = mid;
  }
  const scale = Math.round(((lo + hi) / 2) * 100) / 100;
  const wr = Math.round(winRate(st, sector, scale, 400) * 100);
  result[sector.id] = scale;
  console.log(`${sector.id.padEnd(10)} scale=${String(scale).padEnd(5)} win=${String(wr).padStart(3)}%  отряд=${st.squad.length} ур.${sector.minLvl}  (было ${sector.scale})`);
}
console.log('\nSCALES =', JSON.stringify(result));
