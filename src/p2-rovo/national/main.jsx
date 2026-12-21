import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import App from '../../../static/command-map/src/App.jsx';
import bridge, { forgeInvoke, RESOLVER_KEYS } from '../../../static/command-map/src/shared/bridge-api.js';
import { createMapStore } from '../../../static/command-map/src/store/useMapStore.js';
import { PLACEMENTS, project } from '../../../static/command-map/src/p1-map/geo/arizona.js';
import USTerrain from '../../../static/command-map/src/p1-map/geo/USTerrain.jsx';
import { heightAt, WATER } from '../../../static/command-map/src/p1-map/geo/relief.js';
import ViewScale, { viewScale } from '../../../static/command-map/src/p1-map/scene/ViewScale.jsx';
import { usViewFor } from '../../../static/command-map/src/p1-map/scene/MapCamera.jsx';
import { SEED_NETWORK, SEED_INVENTORY, SEED_REGIONS } from '../../p4-records/seed/seed-data.generated.js';
import { nationalInventory, previewApi } from './inventory.mjs';
import { regionName } from '../../../static/command-map/src/shared/regions.js';
import '../../../static/command-map/src/styles.css';
import './national.css';

const rows = nationalInventory(SEED_NETWORK, SEED_INVENTORY, PLACEMENTS, SEED_REGIONS.regions);
const transferRows = rows.filter((r) => r.region);
const transferStates = [...new Set(transferRows.map((r) => regionName(r.region)))];
const low = (row) => row.days < SEED_NETWORK.safetyStockDays;
const api = previewApi(bridge, SEED_NETWORK, SEED_INVENTORY);
const store = createMapStore();
store.setState({ usView: true });
const inset = (row) => ['AK', 'HI'].includes(row.state);

function Marker({ row, active, choose }) {
  const ref = useRef();
  const [x, z] = project(row.lon, row.lat);
  useFrame(() => ref.current?.scale.setScalar(viewScale.value));
  return (
    <group ref={ref} position={[x, heightAt(x, z) + 1, z]}
      onClick={(event) => {
        if (event.delta > 5) return;
        event.stopPropagation();
        choose(row);
      }}>
      <mesh position={[0, 4, 0]}>
        <cylinderGeometry args={[1.3, 1.3, 8, 10]} />
        <meshBasicMaterial color="#0b192c" />
      </mesh>
      <mesh position={[0, 9, 0]}>
        <sphereGeometry args={[active ? 8 : 5.5, 18, 12]} />
        <meshBasicMaterial color={active ? 'white' : '#081624'} />
      </mesh>
      <mesh position={[0, 9, 0]}>
        <sphereGeometry args={[active ? 6 : 4, 18, 12]} />
        <meshBasicMaterial color={low(row) ? '#ff825e' : '#4ef5cc'} depthTest={false} transparent />
      </mesh>
    </group>
  );
}

// The 3D map's US view leaves margin around the country; this page fills its box with it.
const NATIONAL_FIT = 0.85;
function closer(view, k) {
  const position = view.position.map((v, i) => view.target[i] + (v - view.target[i]) * k);
  return { ...view, position, fit: view.fit * k };
}

function Landscape({ selected, choose, reset }) {
  const aspect = useThree((s) => s.size.width / s.size.height);
  const home = closer(usViewFor(aspect), NATIONAL_FIT);
  const camera = useThree((s) => s.camera);
  React.useLayoutEffect(() => {
    camera.position.set(...home.position);
    camera.lookAt(...home.target);
  }, [aspect, reset, camera]);
  return <>
    <color attach="background" args={[WATER]} />
    <OrbitControls key={reset} makeDefault target={home.target} minDistance={42} maxDistance={home.fit * 1.6}
      maxPolarAngle={1.15} zoomToCursor zoomSpeed={3.5} screenSpacePanning={false} />
    <ViewScale />
    <USTerrain />
    {rows.filter((r) => !inset(r)).map((row) =>
      <Marker key={row.id} row={row} active={row.id === selected.id} choose={choose} />)}
  </>;
}

function BriefRepair({ plan }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const records = plan?.approval?.records;
  if (api.mode !== 'live' || plan?.status !== 'approved' || records?.status !== 'written' || records.brief) return null;
  // No channel means this installation never saved the approval (#82); the repair rebuilds the brief from the current
  // plan and its Jira tasks (repair-brief.js), so the button is offered either way.
  async function repair() {
    setBusy(true);
    try {
      const result = await forgeInvoke(RESOLVER_KEYS.approvePlan, { planId: plan.planId, repairBrief: true });
      if (result.error) setMessage(result.error);
      else await store.getState().refresh(api, { quiet: true });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <><button disabled={busy} onClick={repair}>Restore missing brief</button><span role="status">{message}</span></>;
}

function National() {
  const [selected, choose] = useState(rows.find((r) => r.id === 'H1'));
  const [reset, setReset] = useState(0);
  // Reset on initial entry frames the country. After US view, return to the last active region.
  const [enteredDemo, setEnteredDemo] = useState(false);
  const national = store((s) => s.usView);
  const preview = store((s) => s.network?.preview);
  const plan = store((s) => s.plan);
  // Only a transfer-region hospital opens the 3D demo. A monitoring site has no transfer routes, so the button stays
  // disabled instead of opening another state and looking like the wrong hospital was chosen.
  const demoRegion = selected.region;
  function openDemo() {
    if (!demoRegion) return;
    setEnteredDemo(true);
    store.getState().chooseRegion(demoRegion);
    store.getState().resetView();
  }
  if (!national) return <div className="regional">
    <nav className="us-nav">
      <button onClick={store.getState().toggleUsView}>← US hospitals</button>
      <BriefRepair plan={plan} key={plan?.planId} />
      {preview && <span>Sample preview · Open Demo setup to seed this installation.</span>}
      {plan?.status === 'superseded' && <strong>Closed plan · Active plan {plan.approval.supersededBy}</strong>}
      {plan?.earlierPlan && <strong>{plan.earlierPlan.message}</strong>}
    </nav>
    <App api={api} store={store} />
  </div>;
  return <main className="national">
    <header className="us-nav">
      <h1>PharmaGuard <span>/ US inventory</span></h1>
      <button onClick={() => enteredDemo ? store.getState().resetView() : setReset((n) => n + 1)}>
        Reset view
      </button>
      <button className="primary" onClick={openDemo} disabled={!demoRegion} title={demoRegion ? undefined : 'This hospital is monitoring only. Choose a hospital in Arizona, Texas, Florida, New York or California.'}>
        {demoRegion ? `Open 3D transfer demo · ${regionName(demoRegion)} →` : 'Monitoring only · no transfer demo'}
      </button>
    </header>
    <div className="us-layout">
      <section className="us-terrain" aria-label="US hospital stock map">
        <Canvas dpr={[1, 1.5]} camera={{ fov: 45, near: 0.5, far: 3500 }}>
          <Landscape selected={selected} choose={choose} reset={reset} />
        </Canvas>
        <div className="us-insets">
          {rows.filter(inset).map((r) => <button key={r.id} onClick={() => choose(r)} aria-pressed={selected.id === r.id}>
            {r.state} · {r.city} · {r.days.toFixed(1)} d
          </button>)}
        </div>
      </section>
      <aside>
        <small>SYNTHETIC INVENTORY · 50 STATES</small>
        <h2>{rows.length} hospitals</h2>
        <p>IV saline 0.9% · 1 L bags</p>
        <p><b className="low">● {rows.filter(low).length} below 3 days</b>　<b>● 3+ days</b></p>
        <label htmlFor="site">Inspect a hospital</label>
        <select id="site" value={selected.id} onChange={(e) => choose(rows.find((r) => r.id === e.target.value))}>
          {[...rows].sort((a,b) => a.state.localeCompare(b.state)).map((r) =>
            <option key={r.id} value={r.id}>{r.state} · {r.name}</option>)}
        </select>
        <section aria-live="polite">
          <h3>{selected.name}</h3>
          <p>{selected.city}, {selected.state}</p>
          <strong className={low(selected) ? 'low' : ''}>{selected.days.toFixed(1)} days</strong>
          <p>{selected.stockUnits} bags ÷ {selected.dailyUseUnits} per day</p>
          <p>{selected.region ? `Transfer region: ${regionName(selected.region)}` : 'Monitoring only'}</p>
          {!selected.region && <p>This hospital has no transfer routes. Choose a hospital in Arizona, Texas, Florida, New York or California to open the 3D transfer demo.</p>}
        </section>
        <p>Sample opening stock. {transferRows.length} hospitals in {transferStates.length} transfer regions ({transferStates.join(', ')}) take part in the transfer simulation; stock moves only between hospitals in the same region. The other {rows.length - transferRows.length} sites are monitoring only.</p>
        <p>Drag to rotate. Scroll to zoom. Use the hospital list to select overlapping sites.</p>
      </aside>
    </div>
  </main>;
}

createRoot(document.getElementById('root')).render(<National />);
