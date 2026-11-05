import { defineConfig } from 'vite';

// GitHub Pages project sites are mounted at /<repository-name>/.
// Keep local Vite development independent of that deployment path.
const isGitHubPages = process.env.GITHUB_PAGES === 'true';

export default defineConfig({
  base: isGitHubPages ? '/f1-26/' : './',
  build: { target: 'es2022' }
});
