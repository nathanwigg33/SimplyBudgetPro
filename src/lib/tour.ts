/**
 * The app tour (Home, after the first setup) and the guide for each screen (the first time a new
 * person opens it, or any time from its "?" button). Kept per device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type GuideId = 'home' | 'add' | 'budget' | 'activity' | 'calendar' | 'worth' | 'debt' | 'retirement' | 'goals' | 'recurring' | 'review' | 'year';

type TourState = {
  pending: boolean; // Home tour waiting for Home to show
  guidesOn: boolean; // new accounts: run each screen's guide the first time it's opened
  seen: GuideId[];
  open: GuideId | null;
  step: number;
};

export const useTour = create<TourState>()(
  persist(() => ({ pending: false, guidesOn: false, seen: [], open: null, step: 0 }) as TourState, {
    name: 'dovedollar-tour',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ pending: s.pending, guidesOn: s.guidesOn, seen: s.seen }) as TourState,
  }),
);

/** After the first setup: Home tour once Home is up, then each screen's guide the first time it's opened. */
export const queueTour = () => useTour.setState({ pending: true, guidesOn: true });

export function startGuide(id: GuideId) {
  const s = useTour.getState();
  useTour.setState({ open: id, step: 0, pending: id === 'home' ? false : s.pending, seen: s.seen.includes(id) ? s.seen : [...s.seen, id] });
}
export const startTour = () => startGuide('home');
export const endTour = () => useTour.setState({ open: null, step: 0 });

/** In a screen: show its guide the first time a new person opens it (not on top of another guide). */
export function useFirstVisitGuide(id: GuideId) {
  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => {
        const s = useTour.getState();
        if (s.guidesOn && !s.pending && !s.open && !s.seen.includes(id)) startGuide(id);
      }, 800);
      return () => clearTimeout(t);
    }, [id]),
  );
}
