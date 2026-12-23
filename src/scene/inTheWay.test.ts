import { expect, test } from 'vitest';
import { inTheWay } from './inTheWay';

const focus = { id: 'focus', x: 0, y: 0, radius: 100 };
const other = (x: number) => ({ id: 'other', x, y: 0, radius: 50 });
const none = new Set<string>();

test('a planet that touches the one you look at is in the way', () => {
  expect([...inTheWay(focus, [other(149)], none)]).toEqual(['other']);
  expect([...inTheWay(focus, [other(151)], none)]).toEqual([]);
});

test('it only comes back when it is a bit further away, so it never flickers', () => {
  const gone = new Set(['other']);
  expect([...inTheWay(focus, [other(155)], gone)]).toEqual(['other']);
  expect([...inTheWay(focus, [other(170)], gone)]).toEqual([]);
});
