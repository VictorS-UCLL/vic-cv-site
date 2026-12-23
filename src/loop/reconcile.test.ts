import { describe, expect, test } from 'vitest';
import type { BodySpec } from '../data/system';
import { reconcile } from './reconcile';
import { createActualState } from './state';

const planet: BodySpec = {
  id: 'planet',
  name: 'Planet',
  radius: 1,
  layers: 10,
  wedges: 8,
  colour: '#fff',
  orbit: { radius: 3, periodSeconds: 60, startAngle: 0 },
};

/** A planet with the given pieces missing, long enough after the damage for repairs to start. */
function damaged(pieces: number[], secondsAgo = 10) {
  const actual = createActualState([planet]);
  actual.time = 100;
  actual.bodies.planet.damagedAt = actual.time - secondsAgo;
  for (const piece of pieces) actual.bodies.planet.placedAt[piece] = null;
  return actual;
}

describe('reconcile', () => {
  test('does nothing when actual matches desired', () => {
    const { actions, reports } = reconcile([planet], damaged([]));
    expect(actions).toEqual([]);
    expect(reports[0]).toMatchObject({ status: 'Healthy', inPlace: 80, total: 80, layer: null });
  });

  test('prints the lowest missing layer first', () => {
    const { actions, reports } = reconcile([planet], damaged([79, 33, 17]));
    expect(actions[0].piece).toBe(17);
    expect(reports[0]).toMatchObject({ status: 'Progressing', layer: 3 });
  });

  test('only ever asks for pieces that are missing', () => {
    const { actions } = reconcile([planet], damaged([5]));
    expect(actions).toEqual([{ type: 'print', bodyId: 'planet', piece: 5 }]);
  });

  test('waits a moment after damage before repairing', () => {
    const { actions, reports } = reconcile([planet], damaged([5, 6], 0.1));
    expect(actions).toEqual([]);
    expect(reports[0]).toMatchObject({ status: 'OutOfSync', inPlace: 78 });
  });

  test('is Synced while the last pieces are hot, then Healthy', () => {
    const actual = damaged([]);
    actual.bodies.planet.placedAt[79] = actual.time - 0.1;
    expect(reconcile([planet], actual).reports[0].status).toBe('Synced');
    actual.time += 1;
    expect(reconcile([planet], actual).reports[0].status).toBe('Healthy');
  });

  test('does not change the state it is given', () => {
    const actual = damaged([1, 2, 3]);
    const before = structuredClone(actual);
    reconcile([planet], actual);
    expect(actual).toEqual(before);
  });
});
