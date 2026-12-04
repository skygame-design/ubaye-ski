// Partage d'un texte : feuille de partage d'Android dans l'APK (module Capacitor Share),
// celle du navigateur sur le site, sinon copie dans le presse-papiers.
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function shareText(text: string): Promise<ShareResult> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title: 'Ubaye Ski', text, dialogTitle: 'Partager les prévisions' });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title: 'Ubaye Ski', text });
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch (error) {
    // Feuille de partage fermée sans choisir d'appli : ce n'est pas une erreur.
    const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
    return /abort|cancel/i.test(message) ? 'cancelled' : 'failed';
  }
}
