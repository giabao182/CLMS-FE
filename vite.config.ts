import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { build, defineConfig, type Plugin } from 'vite'

const parentApi = {
  target: process.env.CLMS_API_TARGET ?? 'http://127.0.0.1:3000',
  changeOrigin: false,
}

const workerFile = 'sw.js'

async function bundleServiceWorker(root: string, outDir: string, write: boolean) {
  const output = await build({
    root,
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir,
      emptyOutDir: false,
      write,
      lib: {
        entry: resolve(root, 'src/serviceWorker/serviceWorker.ts'),
        formats: ['iife'],
        name: 'clmsServiceWorker',
        fileName: () => workerFile,
      },
    },
  })
  const [result] = Array.isArray(output) ? output : [output]
  if (!('output' in result)) throw new Error('The service worker build did not finish.')
  return result.output[0].code
}

function serviceWorker(): Plugin {
  let root = process.cwd()
  let outDir = 'dist'
  return {
    name: 'clms-service-worker',
    configResolved(config) {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    configureServer(server) {
      server.middlewares.use(`/${workerFile}`, (_request, response, next) => {
        bundleServiceWorker(root, outDir, false).then((code) => {
          response.setHeader('Content-Type', 'text/javascript')
          response.setHeader('Cache-Control', 'no-cache')
          response.end(code)
        }, next)
      })
    },
    async closeBundle() {
      if (this.environment.config.command === 'build') await bundleServiceWorker(root, outDir, true)
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: {
    host: 'localhost',
    proxy: {
      '^/auth(?:[/?]|$)': parentApi,
      '^/children(?:[/?]|$)': parentApi,
      '^/notifications(?:[/?]|$)': parentApi,
    },
  },
})
