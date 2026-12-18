import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

export default defineConfig({
  site: 'https://faithqin.com',
  base: '/',
  trailingSlash: 'ignore',
  integrations: [mdx()],
  devToolbar: { enabled: false },
  // Only my own scripts, styles, fonts and media run here, plus the visit counter and the talk video.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self'",
        "media-src 'self'",
        "font-src 'self'",
        "connect-src 'self' https://gateway.umami.is",
        "frame-src https://www.youtube-nocookie.com",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "worker-src 'none'",
        "require-trusted-types-for 'script'",
        "trusted-types 'none'",
      ],
      scriptDirective: {
        resources: ["'self'", 'https://cloud.umami.is'],
        // Astro does not hash inline scripts, so these two are listed by hand. scripts/check-csp.mjs
        // fails the build with the new hash whenever one of them changes.
        hashes: [
          'sha256-/KISxXoVc3FO6vZOhvKaPsxxkXXxZ+foniYFEyhou0U=', // ClawMachine.astro
          'sha256-ackYXAho5DjeX59fHA3+yEykomMP9Ro/MxZzKD/mwww=', // Footer.astro
        ],
      },
      styleDirective: {
        resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }],
      },
    },
  },
});
