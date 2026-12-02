const layers = ['app', 'pages', 'widgets', 'features', 'entities', 'shared'];
const lowerLayerImportsOnly = layers.slice(1).map((layer, index) => ({
  name: layer + '-cannot-import-higher-layers',
  severity: 'error',
  from: { path: '^src/' + layer + '/' },
  to: { path: '^src/(' + layers.slice(0, index + 1).join('|') + ')/' },
}));

const moduleLayers = ['pages', 'widgets', 'features', 'entities'];
const slicedLayers = moduleLayers.join('|');
const publicEntriesOnly = moduleLayers.map((layer) => ({
  name: layer + '-external-imports-use-public-entry',
  severity: 'error',
  from: { path: '^(pilot/|src/(?!' + layer + '/))' },
  to: {
    path: '^src/' + layer + '/[^/]+/',
    pathNot: '^src/' + layer + '/[^/]+/index\\.ts$',
  },
}));

export default {
  forbidden: [
    { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'no-unresolved-imports',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
    ...lowerLayerImportsOnly,
    {
      name: 'imports-in-sliced-layers-require-a-module',
      severity: 'error',
      from: {},
      to: { path: '^src/(' + slicedLayers + ')/[^/]+$' },
    },
    {
      name: 'no-cross-module-imports-within-a-layer',
      severity: 'error',
      from: { path: '^src/(' + slicedLayers + ')/([^/]+)/' },
      to: { path: '^src/$1/[^/]+/', pathNot: '^src/$1/$2/' },
    },
    ...publicEntriesOnly,
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
