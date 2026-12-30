import { describe, expect, it } from 'vitest';
import { parseBundle, ParseError } from './parse';
import { analyze, chunkColors } from './analyze';
import { cleanPath, packageOf } from './paths';
import { buildTree } from './tree';
import { sampleStats } from './sample';

describe('paths', () => {
  it('cleans webpack identifiers', () => {
    expect(cleanPath('./node_modules/css-loader/dist/cjs.js!./src/a.css')).toBe('src/a.css');
    expect(cleanPath('./src/index.tsx + 4 modules')).toBe('src/index.tsx');
    expect(cleanPath('../node_modules/x/y.js?abc')).toBe('node_modules/x/y.js');
    expect(cleanPath('(webpack)/buildin/global.js')).toBe('webpack/buildin/global.js');
  });

  it('resolves innermost package including scope and pnpm layout', () => {
    expect(packageOf('node_modules/@babel/runtime/helpers/x.js')).toEqual({
      name: '@babel/runtime',
      root: 'node_modules/@babel/runtime',
      rest: 'helpers/x.js',
    });
    expect(packageOf('node_modules/a/node_modules/lodash/lodash.js')?.root).toBe('node_modules/a/node_modules/lodash');
    expect(packageOf('node_modules/.pnpm/react@18.3.1/node_modules/react/index.js')?.name).toBe('react');
    expect(packageOf('src/App.tsx')).toBeNull();
  });
});

describe('webpack', () => {
  const bundle = parseBundle(sampleStats);

  it('uses emitted asset sizes and ignores source maps', () => {
    expect(bundle.format).toBe('webpack');
    const main = bundle.chunks.find((c) => c.id === 'main')!;
    expect(main.files).toEqual(['static/js/main.9ab3e1.js']);
    expect(main.size).toBe(sampleStats.assets.find((a) => a.name === main.files[0])!.size);
    expect(main.initial).toBe(true);
  });

  it('expands concatenated modules', () => {
    const dash = bundle.chunks.find((c) => c.name === 'pages-dashboard')!;
    expect(dash.modules.map((m) => m.path)).toContain('src/pages/Dashboard/RevenueChart.tsx');
    expect(dash.modules.some((m) => m.path.includes('+'))).toBe(false);
  });

  it('detects duplicated packages', () => {
    const lodash = analyze(bundle.chunks).packages.find((p) => p.name === 'lodash')!;
    expect(lodash.roots).toHaveLength(2);
  });

  it('merges multi-compiler children', () => {
    const b = parseBundle({ children: [{ name: 'client', ...sampleStats }, { name: 'server', ...sampleStats }] });
    expect(b.chunks).toHaveLength(sampleStats.chunks.length * 2);
    expect(b.chunks[0].name.startsWith('client/')).toBe(true);
  });
});

describe('other formats', () => {
  it('esbuild metafile', () => {
    const b = parseBundle({
      inputs: {},
      outputs: {
        'dist/app.js': { bytes: 500, entryPoint: 'src/app.ts', inputs: { 'src/app.ts': { bytesInOutput: 100 }, 'node_modules/preact/dist/preact.mjs': { bytesInOutput: 400 } } },
        'dist/app.js.map': { bytes: 9999, inputs: {} },
      },
    });
    expect(b.format).toBe('esbuild');
    expect(b.chunks).toHaveLength(1);
    expect(b.chunks[0]).toMatchObject({ name: 'app.js', size: 500, initial: true });
  });

  it('webpack-bundle-analyzer report', () => {
    const b = parseBundle([
      {
        label: 'main.js',
        statSize: 300,
        parsedSize: 120,
        gzipSize: 40,
        isInitialByEntrypoint: { main: true },
        groups: [{ label: 'src', groups: [{ label: 'a.js', path: './src/a.js', statSize: 300, parsedSize: 120 }] }],
      },
    ]);
    expect(b.format).toBe('webpack-bundle-analyzer');
    expect(b.chunks[0]).toMatchObject({ size: 120, gzip: 40, initial: true });
    expect(b.chunks[0].modules[0]).toMatchObject({ path: 'src/a.js', size: 120 });
  });

  it('rollup-plugin-visualizer raw-data', () => {
    const b = parseBundle({
      version: 2,
      tree: {},
      options: { gzip: true },
      nodeParts: { p1: { renderedLength: 50, gzipLength: 20, metaUid: 'm1' } },
      nodeMetas: { m1: { id: '/app/src/main.ts', moduleParts: { 'assets/index.js': 'p1' }, isEntry: true } },
    });
    expect(b.chunks[0]).toMatchObject({ name: 'index.js', size: 50, gzip: 20, initial: true });
  });

  it('generic splits map', () => {
    const b = parseBundle({ splits: { 'vendor.js': 2048, 'app.js': { size: 1024, modules: [{ path: 'src/a.ts', size: 1024 }] } } });
    expect(b.format).toBe('generic');
    expect(b.chunks.map((c) => c.name)).toEqual(['vendor.js', 'app.js']);
    expect(b.chunks[1].modules).toHaveLength(1);
  });

  it('rejects unknown shapes', () => {
    expect(() => parseBundle({ hello: 'world' })).toThrow(ParseError);
    expect(() => parseBundle({ chunks: [] })).toThrow(ParseError);
  });
});

describe('tree & colors', () => {
  it('collapses package paths under node_modules', () => {
    const b = parseBundle(sampleStats);
    const tree = buildTree(b.chunks);
    const vendors = tree.children!.find((c) => c.name === 'vendors')!;
    const nm = vendors.children!.find((c) => c.name === 'node_modules')!;
    expect(nm.children!.map((c) => c.name)).toContain('@babel/runtime');
    expect(nm.children!.find((c) => c.name === 'react-dom')!.kind).toBe('package');
  });

  it('folds chunks past slot 7 into "other" when there are more than 8', () => {
    const chunks = Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: String(i), files: [], size: 100 - i, initial: false, modules: [] }));
    const colors = chunkColors(chunks);
    expect(colors.get('0')).toBe('var(--series-1)');
    expect(colors.get('6')).toBe('var(--series-7)');
    expect(colors.get('7')).toBe('var(--series-other)');
  });
});

describe('flutter --analyze-size', () => {
  const flutter = {
    n: 'app-release.apk',
    type: 'apk',
    value: 0,
    'precompiler-trace': {},
    children: [
      {
        n: 'lib',
        children: [
          {
            n: 'arm64-v8a',
            children: [
              {
                // Declared (compressed) size is half of the uncompressed breakdown below.
                n: 'libapp.so (Dart AOT)',
                value: 2000,
                children: [
                  { n: 'package:flutter', children: [{ n: 'package:flutter/src', children: [{ n: 'material', children: [{ n: 'app_bar.dart', children: [{ n: 'AppBar', children: [{ n: '<(RO) Instructions>', value: 2500 }] }] }] }] }] },
                  { n: 'package:my_app', children: [{ n: 'package:my_app', children: [{ n: 'main.dart', value: 1000 }] }] },
                  { n: 'dart:core', children: [{ n: '_Uri', children: [{ n: 'resolve', value: 400 }] }] },
                  { n: '@shared', children: [{ n: '<String>', value: 100 }] },
                ],
              },
              { n: 'libflutter.so (Flutter Engine)', value: 3000 },
              { n: 'libfoo.so', value: 500 },
            ],
          },
          { n: 'armeabi-v7a', children: [{ n: 'libfoo.so', value: 300 }] },
        ],
      },
      { n: 'assets', value: 1200, children: [{ n: 'flutter_assets/fonts/MaterialIcons-Regular.otf', value: 1200 }] },
      { n: 'classes.dex', value: 800 },
      { n: 'BUNDLE-METADATA', children: [{ n: 'proguard.map', value: 9999 }] },
    ],
  };

  it('splits the Dart AOT snapshot and engine into their own chunks', () => {
    const b = parseBundle(flutter);
    expect(b.format).toBe('flutter');
    expect(b.chunks.map((c) => c.name)).toEqual([
      'lib/arm64-v8a/libapp.so (Dart AOT)',
      'lib/arm64-v8a/libflutter.so (Flutter Engine)',
      'lib/arm64-v8a · other files',
      'lib/armeabi-v7a',
      'assets',
      'app-release.apk · other files',
    ]);
    expect(b.chunks.find((c) => c.name.endsWith('Engine)'))!.size).toBe(3000);
  });

  it('scales an uncompressed Dart breakdown to the declared snapshot size', () => {
    const aot = parseBundle(flutter).chunks[0];
    expect(aot.size).toBe(2000);
    expect(aot.modules.reduce((s, m) => s + m.size, 0)).toBe(2000);
    // `package:flutter` → `package:flutter/src` collapses rather than repeating the name.
    expect(aot.modules.map((m) => m.path)).toContain('package:flutter/src/material/app_bar.dart');
    expect(aot.modules.map((m) => m.path)).toContain('package:my_app/main.dart');
  });

  it('keeps equal file names in different chunks apart and excludes bundle metadata', () => {
    const b = parseBundle(flutter);
    expect(b.sharedModules).toBe(false);
    const a = analyze(b.chunks, false);
    expect(a.moduleBytes).toBe(b.chunks.reduce((s, c) => s + c.size, 0));
    expect(a.modules.filter((m) => m.path === 'libfoo.so')).toHaveLength(2);
    expect(b.warnings.some((w) => w.includes('BUNDLE-METADATA'))).toBe(true);
  });

  it('treats package: as packages and dart: as SDK', () => {
    const b = parseBundle(flutter);
    const a = analyze(b.chunks, false);
    expect(a.packages.map((p) => p.name)).toEqual(['flutter', 'my_app']);
    expect(a.composition.runtime).toBe(Math.round(400 * 0.5) + 3000);
    const tree = buildTree(b.chunks);
    expect(tree.children![0].children!.find((c) => c.name === 'package:flutter')?.kind).toBe('package');
  });
});
