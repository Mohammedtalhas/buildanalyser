export type BundleFormat =
  | 'webpack'
  | 'webpack-bundle-analyzer'
  | 'esbuild'
  | 'rollup-visualizer'
  | 'flutter'
  | 'size-tree'
  | 'generic';

export interface ChunkModule {
  /** Normalised source path, e.g. `node_modules/react/index.js` or `src/App.tsx`. */
  path: string;
  size: number;
  gzip?: number;
}

export interface Chunk {
  id: string;
  name: string;
  files: string[];
  /** Emitted size when known (asset bytes), otherwise the sum of module sizes. */
  size: number;
  gzip?: number;
  /** Loaded on page start (entry / initial chunk) as opposed to lazily. */
  initial: boolean;
  modules: ChunkModule[];
}

export interface Bundle {
  format: BundleFormat;
  chunks: Chunk[];
  warnings: string[];
  /** Same module path in several chunks is one shared module (true for JS bundlers). */
  sharedModules?: boolean;
}
