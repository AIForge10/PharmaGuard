// Area: 3D map
// The map's single store. Its state and actions are the integration contract for every panel on the page:
// Map scene/slider, data X-ray (reads `selected`), records seed/tour/live feed (call `refresh`, `focusHospital`, `setDay`…).
// Document any change in static/command-map/README.md ("Store API").
import { create } from 'zustand';
import { MAX_DAY } from '../shared/supply.js';
import { DEFAULT_REGION, MAP_REGIONS } from '../shared/regions.js';

export const initialState = {
  status: 'idle', // idle | loading | ready | error
  error: null,
  network: null, // p4.network → { network, inventory }
  supply: null, // p2.daysOfSupply → { hospitals: [...] }
  plan: null, // p2.findTransfer → { planId, legs, outcome, blockedMovesAvoided, ... }
  policy: null, // p2.checkPolicy → { blockedMoves, donorLimits, ... }
  region: DEFAULT_REGION, // transfer region (shared/regions.js); setRegion(api, id) loads another

  day: 0, // do-nothing slider, 0..MAX_DAY
  mode: 'doNothing', // doNothing | plan
  selected: null, // { kind, id, value, source } for the X-ray
  focusedHospitalId: null,
  usView: false, // the camera shows the whole US instead of the demo region
  viewResets: 0, // bumped by resetView(): the camera flies back to the overview even if nothing was focused
  highlights: [], // ids the tour wants emphasised
  paused: false, // stops every animation (screenshots, reduced motion)
};

const clampDay = (day) => Math.max(0, Math.min(MAX_DAY, Number(day) || 0));

export const createMapStore = () =>
  create((set, get) => ({
    ...initialState,

    // `api` is shared/bridge-api.js (mock in the browser, invoke() inside Jira). Never throws: errors land in `error`.
    // { quiet: true } keeps the current map on screen while it reloads (live feed updates), instead of 'loading'.
    async load(api, { quiet = false } = {}) {
      if (!quiet || get().status !== 'ready') set({ status: 'loading', error: null });
      try {
        const region = get().region;
        const opts = { region };
        const [network, supply, plan, policy] = await Promise.all([
          api.getNetwork(opts),
          api.getSupply(opts),
          api.getPlan(opts),
          api.getPolicy(opts),
        ]);
        if (get().region !== region) return; // the user picked another region while this one loaded
        const failed = [network, supply, plan, policy].find((r) => r?.ok === false || r?.error);
        if (failed) {
          set({ status: 'error', error: failed.error ?? 'The backend returned an error.' });
          return;
        }
        set({ status: 'ready', network, supply, plan, policy });
      } catch (err) {
        set({ status: 'error', error: err?.message ?? String(err) });
      }
    },
    refresh(api, options) {
      return get().load(api, options);
    },

    // Another transfer region: its own hospitals, plan and policy checks. The view starts fresh at today, doing nothing.
    // chooseRegion only clears the old region's data (for a page that loads on mount); setRegion also loads.
    chooseRegion(region) {
      const next = MAP_REGIONS.some((r) => r.id === region) ? region : DEFAULT_REGION;
      if (next === get().region) return false;
      set({ region: next, network: null, supply: null, plan: null, policy: null, selected: null, focusedHospitalId: null, usView: false, day: 0, mode: 'doNothing', highlights: [] });
      return true;
    },
    setRegion(api, region) {
      return get().chooseRegion(region) ? get().load(api) : Promise.resolve();
    },
    setDay: (day) => set({ day: clampDay(day) }),
    setMode: (mode) => set({ mode: mode === 'plan' ? 'plan' : 'doNothing' }),
    select: (evidence) => set({ selected: evidence ?? null }),
    clearSelection: () => set({ selected: null }),
    focusHospital: (hospitalId) =>
      set((s) => ({ focusedHospitalId: hospitalId ?? null, usView: hospitalId == null ? s.usView : false })),
    // A click on the focused hospital (building or card) clears the focus, which flies back to the overview.
    toggleHospitalFocus: (hospitalId) =>
      set((s) => ({
        focusedHospitalId: hospitalId == null || s.focusedHospitalId === hospitalId ? null : hospitalId,
        usView: false,
      })),
    resetView: () => set((s) => ({ focusedHospitalId: null, usView: false, viewResets: s.viewResets + 1 })),
    // The whole US, with the demo region highlighted; again (or Reset view, or a hospital) flies back down.
    toggleUsView: () => set((s) => ({ usView: !s.usView, focusedHospitalId: null })),
    // The user zoomed in from the US view: it is over, and the camera stays where they took it.
    leaveUsView: () => set({ usView: false }),
    highlight: (ids) => set({ highlights: Array.isArray(ids) ? ids : [] }),
    setPaused: (paused) => set({ paused: Boolean(paused) }),
    reset: () => set({ ...initialState }),
  }));

export const useMapStore = createMapStore();
