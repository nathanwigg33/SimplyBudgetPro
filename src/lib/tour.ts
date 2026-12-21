/**
 * The first-time tour of the app. It's queued when someone finishes (or leaves) their first setup,
 * and starts the next time Home is showing. Settings can replay it. Kept per device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type TourState = { pending: boolean; open: boolean; step: number };

export const useTour = create<TourState>()(
  persist(() => ({ pending: false, open: false, step: 0 }) as TourState, {
    name: 'dovedollar-tour',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ pending: s.pending }) as TourState,
  }),
);

/** After the first setup: show the tour once Home is up. */
export const queueTour = () => useTour.setState({ pending: true });
export const startTour = () => useTour.setState({ pending: false, open: true, step: 0 });
export const endTour = () => useTour.setState({ pending: false, open: false, step: 0 });
