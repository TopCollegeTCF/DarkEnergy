import { defineConfig } from 'vitest/config';
import { levelHotReload } from './tools/vite/levels';

export default defineConfig({
  base: './',
  server: { port: 5173 },
  plugins: [levelHotReload('src/game/levels/data')],
  build: {
    target: 'es2022',
    // Меню также должно работать в однофайловой офлайн-сборке.
    assetsInlineLimit: (path) => path.replaceAll('\\', '/').includes('/src/frontend/ui/art/') ? true : undefined,
    // Pixi v8 подгружает рендереры динамическим import(); для офлайн-сборки
    // в один HTML (npm run offline) всё складываем в один модуль.
    rollupOptions: { output: { inlineDynamicImports: true } },
    chunkSizeWarningLimit: 4000,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'src/backend/storage/storage.test.ts'],
  },
});
