import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export function samulOfflinePlugin() {
  let config, graph;
  return { name: 'samul-explicit-offline', enforce: 'post',
    configResolved(value) { config = value; },
    generateBundle(_, bundle) { graph = bundle; },
    closeBundle() {
      if (!graph || config.command !== 'build') return;
      const root = resolve(config.root, config.build.outDir);
      const main = Object.values(graph).find(x => x.type === 'chunk' && x.isEntry && (x.facadeModuleId?.endsWith('/src/main.js') || x.name === 'index'));
      const samul = Object.values(graph).find(x => x.type === 'chunk' && x.facadeModuleId?.endsWith('/src/js/samul-entry.js'));
      if (!main || !samul) throw Error('Missing offline entry');
      const names = new Set(['index.html', 'favicon.svg', 'icons.svg', 'app.webmanifest', 'offline-icon.svg']);
      const visit = chunk => { if (names.has(chunk.fileName)) return; names.add(chunk.fileName); for (const name of chunk.imports) { if (!graph[name] || graph[name].type !== 'chunk') throw Error('Unknown static import'); visit(graph[name]); } };
      visit(main); visit(samul);
      // Existing single initial CSS, never dynamic imports (sheet/drum/stage).
      for (const x of Object.values(graph)) if (x.type === 'asset' && x.fileName.endsWith('.css')) names.add(x.fileName);
      if ([...names].some(x => /(?:sheetMusic|drumAudio|drumEngine|samulStage3d|audio\/)/.test(x))) throw Error('Offline closure leaked another feature');
      const files = [...names].sort().map(path => { const body = readFileSync(resolve(root, path)); return { path, bytes: body.length, sha256: sha(body) }; });
      const template = readFileSync(new URL('./samulOfflineWorker.js', import.meta.url), 'utf8');
      const release = { protocol: 'omb-samul-offline-v1', workerHash: sha(template), files };
      const version = sha(JSON.stringify(release));
      const inventory = { ...release, version };
      writeFileSync(resolve(root, 'offline-inventory.json'), JSON.stringify(inventory, null, 2) + '\n');
      writeFileSync(resolve(root, 'offline-worker.js'), template.replace('/* RELEASE */null', JSON.stringify(inventory)));
    }
  };
}
