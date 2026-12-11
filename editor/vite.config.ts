import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { levelStore } from '../tools/vite/levels';

const root = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('..', import.meta.url));

/**
 * Редактор уровней — отдельное приложение (npm run editor → http://localhost:5174).
 * Схема уровня общая с игрой (src/levels/schema.ts). «Сохранить в проект»
 * пишет src/levels/data/<id>.json, а dev-сервер игры (npm run dev) подхватывает
 * файл горячей перезагрузкой без перезапуска страницы.
 */
export default defineConfig({
  root,
  base: './',
  server: { port: 5174, fs: { allow: [repo] } },
  plugins: [levelStore(fileURLToPath(new URL('../src/levels/data', import.meta.url)))],
  build: { outDir: fileURLToPath(new URL('../dist-editor', import.meta.url)), emptyOutDir: true, target: 'es2022' },
});
