import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const appleIcon = '/apple-touch-icon.png?v=bow-384'

const licenses = [
  'three',
  '@fontsource/lato',
  '@fontsource/noto-serif-devanagari',
  '@fontsource/cinzel',
  '@fontsource/cinzel-decorative',
]
  .map((pkg) => readFileSync(`node_modules/${pkg}/LICENSE`, 'utf8'))
  .concat(readFileSync('tools/setu/meshoptimizer.LICENSE', 'utf8'))
  .concat(readFileSync('tools/fflate.LICENSE', 'utf8'))
  .join('\n')

export default defineConfig(({ mode, command }) => ({
  server: { port: 5363 },
  // Keep the public character guide independent of the single-file offline game.
  build: mode === 'pages' ? { rollupOptions: { input: ['index.html', 'characters.html'] } } : undefined,
  optimizeDeps: { entries: ['index.html', 'characters.html'] },
  plugins: [
    mode !== 'pages' && viteSingleFile(),
    mode !== 'pages' &&
      command === 'build' && {
        name: 'offline-icon',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            const icon = readFileSync('public/favicon.ico').toString('base64')
            return html.replace(/href="\/favicon\.ico(?:\?[^"]*)?"/, `href="data:image/x-icon;base64,${icon}"`)
          },
        },
      },
    // The downloadable HTML must also work without an HTTP origin.
    (mode === 'pages' || command === 'serve') && {
      name: 'home-screen',
      transformIndexHtml: () => [
        { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest' }, injectTo: 'head' },
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', sizes: '384x384', href: appleIcon },
          injectTo: 'head',
        },
        { tag: 'meta', attrs: { property: 'og:title', content: 'Ramayan' } },
        { tag: 'meta', attrs: { property: 'og:image', content: 'https://ramayan-game.pages.dev' + appleIcon } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'Rama’s gold bow and upright arrow on indigo' } },
        { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' } },
        { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
        { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'Ramayan' } },
        { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black' } },
      ],
    },
    mode === 'pages' &&
      command === 'build' && {
        name: 'pages-assets',
        enforce: 'pre',
        load(id) {
          if (!id.endsWith('/bow/daylight.bin?url')) return
          // Static hosts may serve binary assets without compression.
          const source = gzipSync(readFileSync(id.split('?')[0]), { level: 9 })
          // Vite treats the .gz suffix as an HTTP encoding. Keep the archive intact.
          const ref = this.emitFile({ type: 'asset', name: 'daylight.gzip', source })
          return 'export default import.meta.ROLLUP_FILE_URL_' + ref
        },
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: '_headers',
            source: '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n',
          })
        },
      },
    {
      name: 'credits',
      transformIndexHtml: (html) =>
        html.replace(
          '</body>',
          () =>
            `<template id="license-notices">${licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</template>\n</body>`,
        ),
    },
  ],
}))
