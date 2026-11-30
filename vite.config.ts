import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // base: './' => chemins relatifs, compatibles avec GitHub Pages ET Capacitor (APK).
  base: './',
  plugins: [
    VitePWA({
      // La nouvelle version de l'appli s'installe toute seule au prochain lancement.
      registerType: 'autoUpdate',
      // Ajoute automatiquement le script qui enregistre le service worker.
      injectRegister: 'auto',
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
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Sans réseau, toute ouverture de page renvoie l'appli en cache.
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
