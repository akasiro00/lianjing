import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'
import obfuscator from 'rollup-plugin-obfuscator'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {


  return {
    plugins: [
      vue(),
      AutoImport({
        resolvers: [ElementPlusResolver()],
      }),
      Components({
        resolvers: [ElementPlusResolver()],
      }),
      // mode === 'production' && obfuscator({
      false && obfuscator({
        include: ['src/**/*.{js,ts,vue}'],
        exclude: [/node_modules/, /src\/router\/index\.ts/],
        options: {
          compact: true,
          controlFlowFlattening: false,
          deadCodeInjection: false,
          debugProtection: false,
          disableConsoleOutput: false,
          identifierNamesGenerator: 'hexadecimal',
          log: false,
          renameGlobals: false,
          selfDefending: false,
          simplify: true,
          splitStrings: false,
          stringArray: true,
          stringArrayThreshold: 0.75,
          target: 'browser',
          transformObjectKeys: false,
          unicodeEscapeSequence: false
        }
      })
    ],
    base: './', // Important for Electron
    server: {
      watch: {
        ignored: ['**/dist_electron/**', '**/dist/**'],
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      include: [
        'tests/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
        'electron/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'
      ],
      exclude: [
        'tests/e2e/**',
        'node_modules/**',
        'dist/**',
        'dist-electron/**'
      ],
    },
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('element-plus')) {
                return 'element-plus';
              }
              if (id.includes('echarts')) {
                return 'echarts';
              }
              return 'vendor';
            }
          }
        }
      }
    }
  }
})
