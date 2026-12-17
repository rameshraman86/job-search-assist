import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { generateIcons } from './generate-icons.mjs';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const isWatch = process.argv.includes('--watch');

function copyStaticAssets() {
  fs.mkdirSync(distDir, { recursive: true });
  fs.copyFileSync(
    path.join(root, 'public/manifest.json'),
    path.join(distDir, 'manifest.json')
  );
  fs.copyFileSync(
    path.join(root, 'public/sidepanel.html'),
    path.join(distDir, 'sidepanel.html')
  );
  fs.copyFileSync(
    path.join(root, 'src/sidepanel/sidepanel.css'),
    path.join(distDir, 'sidepanel.css')
  );
  generateIcons(path.join(distDir, 'icons'));
}

const commonOptions = {
  bundle: true,
  sourcemap: true,
  target: ['chrome120'],
  logLevel: 'info',
  alias: {
    '@': path.join(root, 'src'),
  },
};

async function build() {
  copyStaticAssets();

  const configs = [
    // Background service worker (ES module)
    {
      ...commonOptions,
      entryPoints: [path.join(root, 'src/background/service-worker.ts')],
      outfile: path.join(distDir, 'background.js'),
      format: 'esm',
    },
    // Content script (IIFE - Chrome content scripts do not support ESM without web_accessible hacks)
    {
      ...commonOptions,
      entryPoints: [path.join(root, 'src/content/content-script.ts')],
      outfile: path.join(distDir, 'content-script.js'),
      format: 'iife',
    },
    // Side Panel UI script (ES module)
    {
      ...commonOptions,
      entryPoints: [path.join(root, 'src/sidepanel/sidepanel.ts')],
      outfile: path.join(distDir, 'sidepanel.js'),
      format: 'esm',
    },
  ];

  if (isWatch) {
    const contexts = await Promise.all(configs.map((cfg) => esbuild.context(cfg)));
    await Promise.all(contexts.map((ctx) => ctx.watch()));
    console.log('[Job Intel] Watching for changes... Output in dist/');
  } else {
    await Promise.all(configs.map((cfg) => esbuild.build(cfg)));
    console.log('[Job Intel] Build complete -> dist/');
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
