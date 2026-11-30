// Configuration de Capacitor : emballe le site compilé (dist/) dans une application Android.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Identifiant Android unique de l'application (ne plus le changer : ce serait une autre appli).
  appId: 'fr.ubayeski.app',
  appName: 'Ubaye Ski',
  // Dossier produit par « npm run build ».
  webDir: 'dist',
};

export default config;
