import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';

let server;
let baseUrl;

test.before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => new Promise((resolve) => server.close(resolve)));

async function getJson(path) {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: await res.json() };
}

test('health reports catalog ready', async () => {
  const { status, body } = await getJson('/api/health');
  assert.equal(status, 200);
  assert.equal(body.status, 'ok');
  assert.equal(body.service, 'fox-movie');
  assert.ok(body.movies >= 20);
});

test('meta exposes genres and sort options', async () => {
  const { status, body } = await getJson('/api/meta');
  assert.equal(status, 200);
  assert.ok(body.genres.some((g) => g.name === 'Sci-Fi'));
  assert.ok(body.sorts.length >= 4);
  assert.equal(body.total, body.genres.reduce((max, g) => Math.max(max, g.count), 0) > 0 ? body.total : 0);
  assert.equal(body.freeCount, 4);
});

test('movies endpoint returns paginated catalog with defaults', async () => {
  const { status, body } = await getJson('/api/movies');
  assert.equal(status, 200);
  assert.equal(body.page, 1);
  assert.equal(body.limit, 12);
  assert.equal(body.items.length, 12);
  assert.equal(body.total, 24);
  assert.ok(body.pages >= 2);
});

test('genre, free and decade filters combine correctly', async () => {
  const scifi = await getJson('/api/movies?genre=Sci-Fi&limit=48');
  assert.ok(scifi.body.items.length > 0);
  assert.ok(scifi.body.items.every((m) => m.genres.includes('Sci-Fi')));

  const free = await getJson('/api/movies?free=1&limit=48');
  assert.equal(free.body.total, 4);
  assert.ok(free.body.items.every((m) => m.free && m.videoUrl));

  const nineties = await getJson('/api/movies?decade=1990&limit=48');
  assert.ok(nineties.body.total > 0);
  assert.ok(nineties.body.items.every((m) => m.year >= 1990 && m.year < 2000));
});

test('search matches title, cast and crew', async () => {
  const nolan = await getJson('/api/movies?q=nolan&limit=48');
  assert.ok(nolan.body.items.some((m) => m.id === 'oppenheimer'));
  assert.ok(nolan.body.items.some((m) => m.id === 'inception'));

  const title = await getJson('/api/movies?q=parasite');
  assert.equal(title.body.items[0].id, 'parasite');

  const none = await getJson('/api/movies?q=zzzznomatch');
  assert.equal(none.body.total, 0);
  assert.equal(none.body.items.length, 0);
});

test('sorting produces ordered results', async () => {
  const rated = await getJson('/api/movies?sort=rating&limit=48');
  for (let i = 1; i < rated.body.items.length; i += 1) {
    assert.ok(rated.body.items[i - 1].rating >= rated.body.items[i].rating);
  }
  const newest = await getJson('/api/movies?sort=year&limit=48');
  assert.ok(newest.body.items[0].year >= newest.body.items[1].year);
  const titles = await getJson('/api/movies?sort=title&limit=48');
  assert.ok(titles.body.items[0].title.localeCompare(titles.body.items[1].title) <= 0);
});

test('movie detail returns similar titles and 404 for unknown id', async () => {
  const { status, body } = await getJson('/api/movies/dune-part-two');
  assert.equal(status, 200);
  assert.equal(body.movie.title, 'Dune: Part Two');
  assert.ok(body.similar.length > 0);
  assert.ok(body.similar.every((m) => m.id !== 'dune-part-two'));
  assert.ok(body.similar.some((m) => m.genres.includes('Sci-Fi') || m.genres.includes('Adventure')));

  const missing = await getJson('/api/movies/does-not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error, 'Movie not found');
});

test('unknown api route returns JSON 404', async () => {
  const { status, body } = await getJson('/api/nope');
  assert.equal(status, 404);
  assert.equal(body.error, 'API route not found');
});
