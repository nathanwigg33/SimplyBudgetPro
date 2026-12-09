/** Unread count for the 🔔 on Home (refreshed when the app opens or comes back to the front). */
import { create } from 'zustand';
import { fetchAlerts } from './push';

export const useBell = create<{ unread: number; checkedAt: number }>(() => ({ unread: 0, checkedAt: 0 }));

export async function refreshBell(force = false) {
  if (!force && Date.now() - useBell.getState().checkedAt < 60_000) return;
  useBell.setState({ checkedAt: Date.now() });
  try {
    const rows = await fetchAlerts();
    useBell.setState({ unread: rows.filter((r) => !r.read).length });
  } catch {}
}
