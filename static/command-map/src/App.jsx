// Owner: P1 · 3D map
// Page shell: map canvas + panel slots for P3 (X-ray) and P4 (seed, tour, live feed, Teamwork Graph).
// App fetches through shared/bridge-api.js into the store and hands plain props to the 3D pieces; children never
// fetch. Mock mode (browser dev, tests) shows the offline snapshot; inside Jira it calls the resolver.
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import bridgeApi from './shared/bridge-api.js';
import { useMapStore } from './store/useMapStore.js';
import { selectBlockedMoves, selectPlanLegs, selectProjection, selectSafetyStockDays } from './store/selectors.js';
import NetworkScene from './p1-map/scene/NetworkScene.jsx';
import { boundsFor, positionsFor } from './p1-map/scene/layout.js';
import ArizonaTerrain from './p1-map/geo/ArizonaTerrain.jsx';
import { placeOnArizona } from './p1-map/geo/arizona.js';
import { WATER } from './p1-map/geo/relief.js';
import USTerrain from './p1-map/geo/USTerrain.jsx';
import MapCamera from './p1-map/scene/MapCamera.jsx';
import ViewScale from './p1-map/scene/ViewScale.jsx';
import StatusGlow from './p1-map/fx/StatusGlow.jsx';
import Overlays from './p1-map/panel/Overlays.jsx';
import { ringCaption } from './p1-map/display.js';
import SupplyRing from './p1-map/rings/SupplyRing.jsx';
import TransferArc from './p1-map/arcs/TransferArc.jsx';
import BlockedArc from './p1-map/arcs/BlockedArc.jsx';
import { arcLabelTs, blockedArcs, planArcs } from './p1-map/arcs/arc-geometry.js';
import SidePanel from './p1-map/panel/SidePanel.jsx';
import { displayDays } from './p1-map/display.js';

// P4's seed panel and live feed import @forge/bridge at module load, which throws outside Jira, so load them only in
// live mode. The guided tour has no bridge import; it starts on its own only inside Jira (first visit).
import GuidedTour, { shouldStartTour } from './p4-panels/tour/GuidedTour.jsx';
import { sidePanelHidden, tourFocus, tourReset } from './p4-panels/tour/tour-map.js';
const SeedButton = lazy(() => import('./p4-panels/seed/SeedButton.jsx'));
const LiveAgentFeed = lazy(() => import('./p4-panels/live-feed/LiveAgentFeed.jsx'));

// Live-feed events that change what the map shows: reload the data quietly (the map never invents numbers).
export const REFRESH_EVENT_KINDS = Object.freeze([
  'shortage.detected',
  'plan.proposed',
  'plan.approved',
  'records.written',
  'stock.updated',
]);

// The tour's effect on the map (focus per step, reset on close, panel shown during the tour) lives with the tour.
export { tourFocus, tourReset } from './p4-panels/tour/tour-map.js';

export const SAFETY_NOTICE =
  'Synthetic hospital network. PharmaGuard supports operations only and never makes clinical decisions; a pharmacist approves every change.';

function MapContents({ state, positions, labelAvoid }) {
  const safety = selectSafetyStockDays(state);
  const projection = selectProjection(state);
  const legs = selectPlanLegs(state);
  const maxUnits = Math.max(0, ...legs.map((l) => l.units));
  const arcs = planArcs({ legs, positions });
  const labelTs = arcLabelTs(arcs, labelAvoid);
  const blocked = state.mode === 'plan' ? blockedArcs({ blockedMoves: selectBlockedMoves(state), positions, legs }) : [];
  const blockedById = new Map(selectBlockedMoves(state).map((m) => [`${m.from}->${m.to}`, m]));
  const approved = state.plan?.status === 'approved';

  return (
    <>
      {projection.map((h) => {
        const pos = positions.get(h.hospitalId);
        if (!pos) return null;
        return (
          <React.Fragment key={h.hospitalId}>
          <StatusGlow position={pos} status={h.status} />
          <SupplyRing
            hospitalId={h.hospitalId}
            position={pos}
            daysOfSupply={displayDays(h, safety)}
            safetyStockDays={safety}
            status={h.status}
            source={state.supply?.hospitals?.find((s) => s.hospitalId === h.hospitalId)?.source}
            onSelect={state.select}
            caption={ringCaption(h)}
          />
          </React.Fragment>
        );
      })}
      {arcs.map((a) => (
        <TransferArc
          key={a.key}
          {...a}
          maxUnits={maxUnits}
          labelAtT={labelTs.get(a.key)}
          approved={approved}
          source={state.plan?.source}
          onSelect={state.select}
        />
      ))}
      {blocked.map((b) => {
        const move = blockedById.get(b.key) ?? b;
        return (
          <BlockedArc
            key={b.key}
            from={b.from}
            to={b.to}
            fromPos={b.fromPos}
            toPos={b.toPos}
            citation={move.citation}
            reason={move.reason}
            quote={move.quote}
            source={move.source}
            onSelect={state.select}
          />
        );
      })}
    </>
  );
}

function XraySlot({ selected, onClose }) {
  // P3's X-ray panel replaces this; it reads the same `selected` evidence from the store.
  if (!selected) return <aside data-testid="pg-xray-slot" className="pg-xray pg-xray-empty" aria-hidden="true" />;
  return (
    <aside data-testid="pg-xray-slot" className="pg-xray" aria-label="Evidence">
      <header>
        <strong>{selected.kind}</strong> {selected.id}
        <button type="button" className="pg-button pg-button-small" onClick={onClose} aria-label="Close evidence">
          ×
        </button>
      </header>
      <p className="pg-xray-value">{String(selected.value)}</p>
      {selected.source && <p className="pg-xray-source">{selected.source}</p>}
    </aside>
  );
}

export default function App({ api = bridgeApi, store = useMapStore }) {
  const state = store((s) => s);
  const [touring, setTouring] = useState(() => api.mode === 'live' && shouldStartTour());
  const [fullMap, setFullMap] = useState(false);
  const [wide, setWide] = useState(false); // the camera is far enough out that the map reads as the US
  // The tour talks about the hospitals, so it starts from the region.
  const openTour = useCallback(() => {
    if (store.getState().usView) store.getState().resetView();
    setTouring(true);
  }, [store]);
  const onTourStep = useCallback((step) => tourFocus(store, step?.focus), [store]);
  const onTourClose = useCallback(() => {
    setTouring(false);
    tourReset(store);
  }, [store]);
  const onFeedEvent = useCallback(
    (event) => {
      if (REFRESH_EVENT_KINDS.includes(event?.kind)) store.getState().refresh(api, { quiet: true });
    },
    [api, store],
  );
  const network = useMemo(() => placeOnArizona(state.network), [state.network]);
  const positions = useMemo(() => positionsFor(network), [network]);
  const hasNetwork = positions.size > 0;
  // Frame the active hospitals (not the out-of-state suppliers); MapCamera adds the US view around it.
  const framing = useMemo(() => {
    const ids = (network?.network?.hospitals ?? []).map((h) => h.id).concat(network?.network?.depot?.id ?? []);
    const active = new Map([...positions].filter(([id]) => ids.includes(id)));
    const raw = boundsFor(active.size ? active : positions);
    // Aim a little south of centre: the camera looks north, so the nearest (southern) hospitals need the room.
    return { center: [raw.center[0], 0, raw.center[2] + raw.radius * 0.18], radius: raw.radius * 1.45 };
  }, [network, positions]);

  // Arc labels keep clear of every hospital and the depot (their rings and names).
  const labelAvoid = useMemo(() => {
    const ids = (network?.network?.hospitals ?? []).map((h) => h.id).concat(network?.network?.depot?.id ?? []);
    return ids.map((id) => positions.get(id)).filter(Boolean);
  }, [network, positions]);
  // The camera flies to the focused hospital (map click or its card) and back to the overview when cleared: clicking
  // it again, Reset view, or zooming well out.
  const focusPosition = state.focusedHospitalId ? positions.get(state.focusedHospitalId) ?? null : null;

  useEffect(() => {
    if (api.mode === 'mock' && typeof window !== 'undefined') window.__PG_STORE__ = store;
    state.load(api);
  }, [api, store]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pg-app">
      <header className="pg-header">
        <h1>PharmaGuard command map</h1>
        {api.mode === 'mock' && <span className="pg-badge">Offline snapshot</span>}
        <button
          type="button"
          data-testid="pg-reset-view"
          className="pg-button pg-button-small pg-tour-button"
          title="Back to the hospital network"
          disabled={!hasNetwork}
          onClick={state.resetView}
        >
          Reset view
        </button>
        <button
          type="button"
          data-testid="pg-us-view"
          className="pg-button pg-button-small"
          title="The whole US, with the network's region highlighted"
          aria-pressed={state.usView}
          disabled={!hasNetwork}
          onClick={state.toggleUsView}
        >
          US view
        </button>
        <button
          type="button"
          data-testid="pg-full-map"
          className="pg-button pg-button-small pg-tour-button"
          aria-pressed={fullMap}
          onClick={() => setFullMap((v) => !v)}
        >
          {fullMap ? 'Show panel' : 'Full map'}
        </button>
        <button type="button" data-testid="pg-tour" className="pg-button pg-button-small" onClick={openTour}>
          Tour
        </button>
      </header>
      <main className={`pg-main${sidePanelHidden({ fullMap, touring }) ? ' pg-main--full' : ''}`}>
        <div className={`pg-canvas${wide ? ' pg-canvas--us' : ''}`} data-testid="pg-canvas" data-tour="map">
          <Canvas camera={{ position: [0, 18, 22], fov: 45, near: 0.5, far: 3000 }} dpr={[1, 2]} frameloop={state.paused ? 'demand' : 'always'}>
            <color attach="background" args={[WATER]} />
            <fog attach="fog" args={[WATER, 90, 220]} />
            <ViewScale onWide={setWide} />
            <USTerrain wide={wide} />
            <ArizonaTerrain wide={wide} />
            <NetworkScene
              network={network}
              onSelectHospital={state.toggleHospitalFocus}
              focusedHospitalId={state.focusedHospitalId}
              highlights={state.highlights}
            >
              <MapContents state={state} positions={positions} labelAvoid={labelAvoid} />
            </NetworkScene>
            <MapCamera
              network={network}
              bounds={framing}
              focus={focusPosition}
              usView={state.usView}
              resets={state.viewResets}
              paused={state.paused}
              enabled={hasNetwork}
              onBackToRegion={state.resetView}
              onLeaveUsView={state.leaveUsView}
            />
          </Canvas>
          {state.status === 'loading' && (
            <p data-testid="pg-loading" className="pg-overlay">
              Loading the hospital network…
            </p>
          )}
          {state.status === 'error' && (
            <div data-testid="pg-error" className="pg-overlay pg-overlay-error" role="alert">
              <p>{state.error}</p>
              <button type="button" className="pg-button" onClick={() => state.refresh(api)}>
                Try again
              </button>
            </div>
          )}
          {state.status === 'ready' && !hasNetwork && (
            <div data-testid="pg-empty" className="pg-overlay">
              <p>No hospital network yet. Seed the network to start.</p>
            </div>
          )}
          <Overlays state={state} api={api} />
          <XraySlot selected={state.selected} onClose={state.clearSelection} />
        </div>
        <aside className="pg-side" data-testid="pg-side" hidden={sidePanelHidden({ fullMap, touring })}>
          <SidePanel
            store={store}
            api={api}
            setup={
              api.mode === 'live' ? (
                <Suspense fallback={null}>
                  <SeedButton onSeeded={() => state.refresh(api)} onIncident={() => state.refresh(api, { quiet: true })} />
                </Suspense>
              ) : null
            }
            feed={
              api.mode === 'live' ? (
                <Suspense fallback={null}>
                  <LiveAgentFeed onEvent={onFeedEvent} showTitle={false} />
                </Suspense>
              ) : null
            }
          />
        </aside>
      </main>
      {touring && <GuidedTour onClose={onTourClose} onStep={onTourStep} />}
      <footer className="pg-notice" data-testid="pg-notice" role="note">
        {SAFETY_NOTICE}
      </footer>
    </div>
  );
}
