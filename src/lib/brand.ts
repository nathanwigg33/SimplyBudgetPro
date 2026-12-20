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
