import type { Chunk } from './types';
import { packageOf } from './paths';

export type NodeKind = 'root' | 'chunk' | 'dir' | 'package' | 'module';

export interface TreeNode {
  name: string;
  kind: NodeKind;
  chunkId: string;
  /** Full path for modules; joined segment path otherwise. */
  path: string;
  value?: number;
  children?: TreeNode[];
}

interface BuildNode extends TreeNode {
  index?: Map<string, BuildNode>;
  children?: BuildNode[];
}

/** Build chunk → directory/package → module hierarchy for the treemap. */
export function buildTree(chunks: Chunk[]): TreeNode {
  return {
    name: 'All chunks',
    kind: 'root',
    chunkId: '',
    path: '',
    children: chunks.map(chunkNode),
  };
}

function chunkNode(c: Chunk): TreeNode {
  if (!c.modules.length) return { name: c.name, kind: 'chunk', chunkId: c.id, path: c.name, value: c.size };
  const node: BuildNode = { name: c.name, kind: 'chunk', chunkId: c.id, path: c.name, children: [], index: new Map() };

  for (const m of c.modules) {
    const pkg = packageOf(m.path);
    // Directories leading to the package root, e.g. `node_modules` or `lib/arm64-v8a/libapp.so`.
    const tail = pkg && pkg.root.endsWith(`package:${pkg.name}`) ? `package:${pkg.name}` : pkg?.name ?? '';
    const segs: { name: string; kind: NodeKind }[] = pkg
      ? [
          ...pkg.root
            .slice(0, pkg.root.length - tail.length)
            .split('/')
            .filter(Boolean)
            .map((name) => ({ name, kind: 'dir' as NodeKind })),
          { name: tail, kind: 'package' },
          ...pkg.rest.split('/').filter(Boolean).map((name) => ({ name, kind: 'dir' as NodeKind })),
        ]
      : m.path.split('/').filter(Boolean).map((name) => ({ name, kind: 'dir' as NodeKind }));
    if (!segs.length) segs.push({ name: m.path, kind: 'dir' });

    let cur = node;
    segs.forEach((seg, i) => {
      const isLeaf = i === segs.length - 1;
      const key = `${isLeaf ? 'f' : 'd'}:${seg.name}`;
      let next = cur.index!.get(key);
      if (!next) {
        next = isLeaf
          ? { name: seg.name, kind: 'module', chunkId: c.id, path: m.path, value: 0 }
          : { name: seg.name, kind: seg.kind, chunkId: c.id, path: `${cur.kind === 'chunk' ? '' : cur.path + '/'}${seg.name}`, children: [], index: new Map() };
        cur.index!.set(key, next);
        cur.children!.push(next);
      }
      if (isLeaf) next.value = (next.value ?? 0) + m.size;
      cur = next;
    });
  }
  return finalize(node);
}

/** Drop build indexes and collapse single-child directory chains ("src" → "src/components"). */
function finalize(n: BuildNode): TreeNode {
  if (!n.children) return { name: n.name, kind: n.kind, chunkId: n.chunkId, path: n.path, value: n.value };
  let node: BuildNode = n;
  let name = n.name;
  while (node.kind === 'dir' && node.children?.length === 1 && node.children[0].kind === 'dir') {
    node = node.children[0];
    name = `${name}/${node.name}`;
  }
  return {
    name,
    kind: n.kind,
    chunkId: n.chunkId,
    path: node.path,
    children: node.children!.map(finalize),
  };
}
