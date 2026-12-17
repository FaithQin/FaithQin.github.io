import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

export default defineConfig({
  site: 'https://faithqin.com',
  base: '/',
  trailingSlash: 'ignore',
  integrations: [mdx()],
  devToolbar: { enabled: false },
});
