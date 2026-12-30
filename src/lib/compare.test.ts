import { describe, expect, it } from 'vitest';
import { compareBundles, stripHash } from './compare';
import { parseBundle } from './parse';
import { sampleComparison } from './sampleCompare';

const bundle = (chunks: unknown) => parseBundle({ chunks });
const find = <T extends { name: string }>(rows: T[], name: string) => rows.find((r) => r.name === name);

describe('stripHash', () => {
  it('removes build hashes', () => {
    expect(stripHash('index-BDcxcAuM.js')).toBe('index.js');
    expect(stripHash('main.9ab3e1.js')).toBe('main.js');
    expect(stripHash('page.1e88b2.chunk.js')).toBe('page.chunk.js');
  });
  it('keeps ordinary names', () => {
    for (const n of ['my-component.js', 'pages-dashboard.js', 'vendor.js', 'base/lib/arm64-v8a', 'polyfills.js'])
      expect(stripHash(n)).toBe(n);
  });
});

describe('compareBundles', () => {
  const before = bundle([
    { name: 'main-AAbbCCdd.js', size: 300, modules: [{ path: 'src/a.ts', size: 100 }, { path: 'node_modules/moment/moment.js', size: 200 }] },
    { name: 'old.js', size: 50, modules: [{ path: 'src/old.ts', size: 50 }] },
  ]);
  const after = bundle([
    { name: 'main-EEffGGhh.js', size: 170, modules: [{ path: 'src/a.ts', size: 150 }, { path: 'node_modules/dayjs/index.js', size: 20 }] },
  ]);
  const c = compareBundles(before, after);

  it('totals chunk sizes', () => {
    expect(c.total).toMatchObject({ before: 350, after: 170, delta: -180, status: 'shrank' });
  });
  it('matches chunks whose hash changed', () => {
    expect(find(c.chunks, 'main.js')).toMatchObject({ before: 300, after: 170, status: 'shrank' });
    expect(find(c.chunks, 'old.js')).toMatchObject({ status: 'removed', delta: -50 });
  });
  it('reports added, removed and changed items, biggest first', () => {
    expect(find(c.packages, 'moment')).toMatchObject({ status: 'removed', delta: -200 });
    expect(find(c.packages, 'dayjs')).toMatchObject({ status: 'added', delta: 20 });
    expect(find(c.modules, 'src/a.ts')).toMatchObject({ status: 'grew', delta: 50 });
    expect(c.modules[0].name).toContain('moment');
  });
  it('area changes add up to module changes', () => {
    const sum = (r: { delta: number }[]) => r.reduce((s, x) => s + x.delta, 0);
    expect(sum(c.areas)).toBe(sum(c.modules));
  });
  it('does not merge ambiguous hashed names', () => {
    const two = bundle([{ name: 'chunk-AAbbCCdd.js', size: 1 }, { name: 'chunk-BBccDDee.js', size: 2 }]);
    const one = bundle([{ name: 'chunk-CCddEEff.js', size: 3 }]);
    expect(compareBundles(two, one).chunks).toHaveLength(3);
  });
  it('finds no change between identical builds', () => {
    const same = compareBundles(before, before);
    expect(same.total.status).toBe('same');
    expect(same.areas).toHaveLength(0);
  });
  it('keeps equal paths in separate Flutter chunks apart', () => {
    const tree = (size: number) =>
      parseBundle({ n: 'Root', children: [
        { n: 'a', children: [{ n: 'x.png', value: 10 }] },
        { n: 'b', children: [{ n: 'x.png', value: size }] },
      ] });
    const rows = compareBundles(tree(10), tree(30)).modules.filter((m) => m.delta);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ detail: 'b', delta: 20 });
  });
  it('sample pair shows a saving', () => {
    const { before: b, after: a } = sampleComparison();
    expect(compareBundles(b, a).total.delta).toBeLessThan(0);
  });
});
