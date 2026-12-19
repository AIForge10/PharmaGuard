// Owner: P4 · Records and launch (with P1's map store)
// What the guided tour does to the map. Pure store calls, so it is tested without a WebGL canvas.
//   tourFocus(store, focus)  on each step: 'red' shows the do-nothing story on the red hospitals, 'arcs' shows the plan,
//                            anything else clears the highlights. Every step starts from the overview (no hospital
//                            focused), so the highlighted rings are in view.
//   tourReset(store)         when the tour closes (Finish, Skip or Esc): back to a clean overview (#84): today, do
//                            nothing, no highlights, camera home.
//   sidePanelHidden(...)     the side panel stays visible while the tour runs, even in Full map, because steps point at
//                            its Seed, Approve and feed controls (#84). Full map comes back when the tour closes.
import { selectPlanLegs, selectProjection } from '../../store/selectors.js';

export function tourFocus(store, focus) {
  const s = store.getState();
  s.focusHospital(null);
  if (focus === 'red') {
    s.setMode('doNothing');
    s.highlight(selectProjection(store.getState()).filter((h) => h.status === 'red').map((h) => h.hospitalId));
  } else if (focus === 'arcs') {
    s.setMode('plan');
    const legs = selectPlanLegs(store.getState());
    s.highlight([...new Set(legs.flatMap((l) => [l.from, l.to]))]);
  } else {
    s.highlight([]);
  }
}

export function tourReset(store) {
  const s = store.getState();
  s.highlight([]);
  s.setMode('doNothing');
  s.setDay(0);
  s.focusHospital(null); // CameraFocus flies back to the overview when nothing is focused
}

export const sidePanelHidden = ({ fullMap, touring }) => Boolean(fullMap) && !touring;
