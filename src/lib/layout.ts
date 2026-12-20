/** Computer layout: a browser window at least this wide gets the sidebar, centered pop-ups and wide screens. */
import { Platform, useWindowDimensions } from 'react-native';

export const WIDE = 1000;
export const SIDEBAR = 248;

export function useWide() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= WIDE;
}
