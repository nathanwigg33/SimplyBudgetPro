/** The app's display name. Change it here (plus app.json and public/manifest.json) to rename the app. */
export const APP_NAME = 'Dove Dollar';

/** Legal pages live on the website so there is one copy to keep up to date. */
export const LEGAL = {
  privacy: 'https://dovedollar.com/privacy',
  terms: 'https://dovedollar.com/terms',
  refunds: 'https://dovedollar.com/refunds',
};

export function openLink(url: string) {
  const { Linking, Platform } = require('react-native');
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
  else Linking.openURL(url);
}

/** Opens a page in place of the app (Stripe's checkout), which sends them back when they're done. */
export function goTo(url: string) {
  const { Linking, Platform } = require('react-native');
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(url);
  else Linking.openURL(url);
}

export const SUPPORT_EMAIL = 'support@dovedollar.com';
/** Starts an email to support in their mail app. */
export function emailSupport() {
  goTo(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`${APP_NAME} help`)}`);
}
