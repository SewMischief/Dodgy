import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtStreamTime, parseStreamTime, videoAt } from './broadcast.ts';

test('stream times read the ways people type or paste them', () => {
  assert.equal(parseStreamTime('1:23:45'), 5025);
  assert.equal(parseStreamTime('83:45'), 5025);
  assert.equal(parseStreamTime(' 5025 '), 5025);
  assert.equal(parseStreamTime('1h23m45s'), 5025);
  assert.equal(parseStreamTime('23m'), 1380);
  assert.equal(parseStreamTime('https://youtu.be/abc?t=5025'), 5025);
  assert.equal(parseStreamTime('https://www.youtube.com/watch?v=abc&t=1h23m45s'), 5025);
  assert.equal(parseStreamTime(''), undefined);
  assert.equal(parseStreamTime('1:75'), undefined);
  assert.equal(parseStreamTime('soon'), undefined);
});

test('stream times print short', () => {
  assert.equal(fmtStreamTime(5025), '1:23:45');
  assert.equal(fmtStreamTime(225), '3:45');
  assert.equal(fmtStreamTime(0), '0:00');
});

test('the video opens at the point', () => {
  assert.equal(videoAt('https://www.youtube.com/watch?v=abc', 5025), 'https://www.youtube.com/watch?v=abc&t=5025s');
  assert.equal(videoAt('https://youtu.be/abc?t=10', 90), 'https://youtu.be/abc?t=90s');
  assert.equal(videoAt('https://example.com/game.mp4', 90), 'https://example.com/game.mp4#t=90');
  assert.equal(videoAt('javascript:alert(1)', 5), undefined);
  assert.equal(videoAt('not a link', 5), undefined);
});
