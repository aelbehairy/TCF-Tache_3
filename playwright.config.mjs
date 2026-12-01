import { defineConfig } from '@playwright/test'

// Runs against the built site under a subpath (as on GitHub Pages) and against the offline file.
// Run: npm run test:e2e   (uses the installed Google Chrome)
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  reporter: 'list',
  use: { channel: 'chrome' },
  webServer: { command: 'node tests/serve-subpath.mjs', url: 'http://localhost:4199/tcf-canada-tache3/', reuseExistingServer: false },
  projects: [
    { name: 'subpath', metadata: { base: 'http://localhost:4199/tcf-canada-tache3/' } },
    { name: 'offline', metadata: { base: new URL('./dist-offline/tcf-canada.html', import.meta.url).href } },
  ],
})
