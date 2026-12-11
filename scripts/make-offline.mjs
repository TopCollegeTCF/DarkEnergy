import { readFile, writeFile } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const document = await readFile(new URL('index.html', dist), 'utf8');
const jsTag = /<script type="module" crossorigin src="(\.\/assets\/[^"]+\.js)"><\/script>/;
const cssTag = /<link rel="stylesheet" crossorigin href="(\.\/assets\/[^"]+\.css)">/;
const script = document.match(jsTag);
const style = document.match(cssTag);
if (!script || !style) throw new Error('Expected one JS entry and a CSS entry in dist/index.html.');

const read = (part) => readFile(new URL(part, dist), 'utf8');
const [js, css] = await Promise.all([read(script[1]), read(style[1])]);
const notices = await Promise.all([
  ['Phaser', '../node_modules/phaser/LICENSE.md'],
  ['Zod', '../node_modules/zod/LICENSE'],
  ['EventEmitter3', '../node_modules/eventemitter3/LICENSE'],
].map(async ([name, path]) => {
  const license = await readFile(new URL(path, import.meta.url), 'utf8');
  return name + '\n' + license;
}));
const safeNotices = notices.join('\n\n').replaceAll('-->', '-- >');
const offline = document
  .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + safeNotices + '\n-->')
  .replace(jsTag, () => '<script type="module">\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>')
  .replace(cssTag, () => '<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>');
const location = new URL('DarkEnergy.html', dist);
await writeFile(location, offline);
console.log('Готово: dist/DarkEnergy.html');
