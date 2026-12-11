import { copyFile, readFile, writeFile } from 'node:fs/promises';

const editor = process.argv.includes('--editor');
const dist = new URL(editor ? '../dist-editor/' : '../dist/', import.meta.url);
const document = await readFile(new URL('index.html', dist), 'utf8');
const jsTag = /<script type="module" crossorigin src="(\.\/assets\/[^"]+\.js)"><\/script>/;
const cssTag = /<link rel="stylesheet" crossorigin href="(\.\/assets\/[^"]+\.css)">/;
const script = document.match(jsTag);
const style = document.match(cssTag);
if (!script || !style) throw new Error('Expected one JS entry and a CSS entry in dist/index.html.');

const read = (part) => readFile(new URL(part, dist), 'utf8');
const [js, css] = await Promise.all([read(script[1]), read(style[1])]);

// Лицензии пакетов, попадающих в бандл. Rapier (-compat) уже содержит WASM в base64,
// поэтому офлайн-файл работает без сервера.
const packages = [
  'pixi.js',
  '@dimforge/rapier2d-deterministic-compat',
  'zod',
  'eventemitter3',
  'earcut',
  'ismobilejs',
  '@xmldom/xmldom',
  'parse-svg-path',
];
const licenseFiles = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license'];

async function notice(name) {
  const root = new URL(`../node_modules/${name}/`, import.meta.url);
  for (const file of licenseFiles) {
    try {
      return `${name}\n${await readFile(new URL(file, root), 'utf8')}`;
    } catch {
      // попробовать следующий вариант имени
    }
  }
  try {
    const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
    return `${name} — ${pkg.license ?? 'см. package.json'}`;
  } catch {
    return null;
  }
}

const notices = (await Promise.all(packages.map(notice))).filter(Boolean);
const safeNotices = notices.join('\n\n').replaceAll('-->', '-- >');
const offline = document
  .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + safeNotices + '\n-->')
  .replace(jsTag, () => '<script type="module">\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>')
  .replace(cssTag, () => '<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>');
const outputName = editor ? 'DarkEnergy-Editor.html' : 'DarkEnergy.html';
const location = new URL(outputName, dist);
await writeFile(location, offline);
if (editor) await copyFile(new URL('../dist/DarkEnergy.html', import.meta.url), new URL('DarkEnergy.html', dist));
console.log(`Готово: ${editor ? 'dist-editor' : 'dist'}/${outputName}`);
