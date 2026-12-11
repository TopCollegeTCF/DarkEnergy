import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { normalizePath, type Plugin } from 'vite';

const LEVEL_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

function levelIdFromFile(file: string): string {
  return basename(file, '.json');
}

/** Vite отдаёт пути с «/», а path.resolve на Windows — с «\\» и любым регистром диска. */
function comparablePath(path: string): string {
  const normalized = normalizePath(resolve(path));
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

/**
 * Горячая перезагрузка уровней в игре: при изменении src/game/levels/data/*.json
 * вместо полной перезагрузки страницы клиенту уходит событие
 * `darkenergy:level` с новым JSON; GameScene перезапускает уровень.
 */
export function levelHotReload(levelsDir: string): Plugin {
  const dir = `${comparablePath(levelsDir)}/`;
  return {
    name: 'darkenergy:level-hot-reload',
    apply: 'serve',
    async handleHotUpdate({ file, server, read }) {
      const path = comparablePath(file);
      if (!path.startsWith(dir) || !path.endsWith('.json')) return;
      const id = levelIdFromFile(file);
      try {
        const data = JSON.parse(await read()) as unknown;
        server.ws.send({ type: 'custom', event: 'darkenergy:level', data: { id, data } });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        server.ws.send({ type: 'custom', event: 'darkenergy:level-error', data: { id, message } });
      }
      return [];
    },
  };
}

async function body(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > 2_000_000) throw new Error('Level file is too large');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function send(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

/**
 * REST для редактора уровней (только dev-сервер, только localhost):
 *   GET  /__levels        → [{ id, data }]
 *   PUT  /__levels/<id>   ← JSON уровня, пишет src/game/levels/data/<id>.json
 * Запущенная игра подхватит файл через levelHotReload.
 */
export function levelStore(levelsDir: string): Plugin {
  const dir = resolve(levelsDir);
  return {
    name: 'darkenergy:level-store',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__levels', (req, res) => {
        void (async () => {
          try {
            const id = decodeURIComponent((req.url ?? '/').replace(/^\/+|\/+$/g, ''));
            if (req.method === 'GET' && id === '') {
              const files = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort();
              const levels = await Promise.all(files.map(async (name) => ({
                id: levelIdFromFile(name),
                data: JSON.parse(await readFile(join(dir, name), 'utf8')) as unknown,
              })));
              send(res, 200, levels);
              return;
            }
            if (req.method === 'PUT' && LEVEL_ID.test(id)) {
              const data = JSON.parse(await body(req)) as { id?: unknown };
              if (typeof data !== 'object' || data === null || data.id !== id) {
                send(res, 400, { error: 'Поле id в JSON должно совпадать с именем файла' });
                return;
              }
              await writeFile(join(dir, `${id}.json`), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
              send(res, 200, { ok: true, id });
              return;
            }
            send(res, 404, { error: 'Not found' });
          } catch (error) {
            send(res, 500, { error: error instanceof Error ? error.message : String(error) });
          }
        })();
      });
    },
  };
}
