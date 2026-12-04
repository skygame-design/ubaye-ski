import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Infos de compilation affichées dans les Réglages (« À propos ») :
 * version (APP_VERSION, fournie par le workflow de l'APK), commit et date.
 */
const BUILD_INFO = {
  version: process.env.APP_VERSION ?? '',
  commit: (process.env.GITHUB_SHA ?? 'local').slice(0, 7),
  date: new Date().toISOString(),
};

export default defineConfig({
  define: { __BUILD_INFO__: JSON.stringify(BUILD_INFO) },
  // base: './' => chemins relatifs, compatibles avec GitHub Pages ET Capacitor (APK).
  base: './',
  plugins: [
    VitePWA({
      // La nouvelle version de l'appli s'installe toute seule au prochain lancement.
      registerType: 'autoUpdate',
      // Enregistrement fait dans main.ts : seulement sur le site web, jamais dans l'APK.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      // Manifeste : ce que le navigateur affiche quand on installe l'appli.
      manifest: {
        name: 'Ubaye Ski – neige et météo',
        short_name: 'Ubaye Ski',
        description: 'Prévisions neige et météo pour choisir où et quand skier dans l’Ubaye.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#0b3d5c',
        background_color: '#f4f7fa',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Service worker (Workbox) : met en cache tous les fichiers de l'appli.
      // Les prévisions, elles, sont gardées par notre propre cache (src/lib/cache.ts).
      workbox: {
        // Plans des pistes (webp) et police (woff2) gardés pour le hors-ligne ; pas les PDF.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,webmanifest}'],
        // Sans réseau, toute ouverture de page renvoie l'appli en cache.
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // Une nouvelle version remplace l'ancienne immédiatement, sans attendre la fermeture de
        // toutes les pages (indispensable dans l'APK, qui n'est presque jamais vraiment fermé).
        skipWaiting: true,
        clientsClaim: true,
        // Dans l'APK uniquement : le service worker se supprime lui-même (voir ce fichier).
        importScripts: ['sw-apk-cleanup.js'],
      },
    }),
  ],
});
