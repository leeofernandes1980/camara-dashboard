import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    // Padrão 'node': reflete onde lib/api.ts e hooks realmente rodam no
    // servidor (sem `window` global). Testes de componente que precisam de
    // DOM usam `// @vitest-environment jsdom` no topo do arquivo.
    environment: 'node',
    exclude: ['node_modules', '.next'],
  },
})
