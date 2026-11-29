const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isCount = (n) => Number.isInteger(n) && n >= 0 && n < 100000;

// Within one round, fewer empty squares is always a higher score; equal empty squares: faster time wins.
const BEST_FIRST = 'ORDER BY empty, seconds, id';
const SAME_PLAYER = 'round = ?1 AND name = ?2 COLLATE NOCASE';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (url.pathname !== '/scores') return json({ error: 'not found' }, 404);

    if (request.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT id, name, round, empty, seconds FROM scores').all();
      return json(results);
    }
    if (request.method === 'POST') {
      const { name, round, empty, seconds } = await request.json();
      const cleanName = typeof name === 'string' ? name.trim().slice(0, 20) : '';
      if (!cleanName || !isCount(round) || !isCount(empty) || !isCount(seconds)) return json({ error: 'bad score' }, 400);
      // Save the new score, then keep only this name's best score for the round.
      const [, , best] = await env.DB.batch([
        env.DB.prepare('INSERT INTO scores (name, round, empty, seconds) VALUES (?2, ?1, ?3, ?4)')
          .bind(round, cleanName, empty, seconds),
        env.DB.prepare(`DELETE FROM scores WHERE ${SAME_PLAYER} AND id != (SELECT id FROM scores WHERE ${SAME_PLAYER} ${BEST_FIRST} LIMIT 1)`)
          .bind(round, cleanName),
        env.DB.prepare(`SELECT id, name, round, empty, seconds FROM scores WHERE ${SAME_PLAYER}`)
          .bind(round, cleanName),
      ]);
      return json(best.results[0], 201);
    }
    return json({ error: 'method not allowed' }, 405);
  },
};
