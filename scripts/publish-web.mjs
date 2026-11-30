// Publishes the web version to GitHub Pages: builds web/, copies it into a small separate git
// checkout in .publish/ (gitignored), commits, and pushes that to the repo's `gh-pages` branch.
// GitHub Pages then serves it at https://<owner>.github.io/<repo>/.
//
// This PUTS THE GAME ON THE PUBLIC INTERNET, so it does nothing without --yes:
//   npm run publish:web            -> shows what it would do
//   npm run publish:web -- --yes   -> builds and publishes
// It never deletes anything; it only adds or overwrites files in .publish/.
import { execFileSync } from 'node:child_process';
import { cp, mkdir, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, 'web');
const pub = join(root, '.publish');
const git = (args, cwd = root) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const yes = process.argv.includes('--yes');

const remote = git(['remote', 'get-url', 'origin']);
const source = `${git(['rev-parse', '--abbrev-ref', 'HEAD'])} @ ${git(['rev-parse', '--short', 'HEAD'])}`;
const dirty = git(['status', '--porcelain']) !== '';

console.log(`Publish the web version of ${source}${dirty ? ' (with UNCOMMITTED changes!)' : ''}`);
console.log(`  to the gh-pages branch of ${remote}`);
if (!yes) {
  console.log('\nNothing done. This makes the game public on the internet; run again with --yes to publish:');
  console.log('  npm run publish:web -- --yes');
  process.exit(0);
}

// 1. fresh web build
execFileSync(process.execPath, [join(root, 'scripts', 'build-web.mjs')], { stdio: 'inherit' });

// 2. the publish checkout (made once, reused afterwards)
if (!existsSync(join(pub, '.git'))) {
  await mkdir(pub, { recursive: true });
  git(['init', '-b', 'gh-pages'], pub);
  git(['remote', 'add', 'origin', remote], pub);
  for (const k of ['user.name', 'user.email']) git(['config', k, git(['config', k])], pub);
  try {
    git(['fetch', 'origin', 'gh-pages'], pub);
    git(['reset', '--soft', 'origin/gh-pages'], pub); // continue the existing history
  } catch {
    // no gh-pages branch yet: first publish
  }
}

// 3. copy the build in (overwrite), plus .nojekyll so GitHub serves the files as they are
for (const name of await readdir(web)) {
  const from = join(web, name);
  await cp(from, join(pub, name), { recursive: (await stat(from)).isDirectory(), force: true });
}
await writeFile(join(pub, '.nojekyll'), '');

// 4. commit and push
git(['add', '-A'], pub);
if (git(['status', '--porcelain'], pub) === '') {
  console.log('No changes since the last publish.');
} else {
  git(['commit', '-q', '-m', `Publish web build of ${source}`], pub);
}
execFileSync('git', ['push', 'origin', 'gh-pages'], { cwd: pub, stdio: 'inherit' });
const m = remote.match(/github\.com[/:]([^/]+)\/(.+?)(\.git)?$/);
if (m) console.log(`\nPublished. It may take a minute to appear at https://${m[1].toLowerCase()}.github.io/${m[2]}/`);
