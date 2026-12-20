// @vitest-environment jsdom
// Owner: P1 · 3D map
// #86: always a way back to the overview after focusing a hospital (click it again, Reset view), and a click on a
// label never reaches the 3D object behind it. The camera side is in camera-focus.test.jsx.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import { LabelClicks } from '../../static/command-map/src/p1-map/DeferredHtml.jsx';

afterEach(cleanup);

describe('store', () => {
  it('clicking the focused hospital again clears the focus; another hospital moves it', () => {
    const s = createMapStore();
    s.getState().toggleHospitalFocus('H5');
    expect(s.getState().focusedHospitalId).toBe('H5');
    s.getState().toggleHospitalFocus('H3');
    expect(s.getState().focusedHospitalId).toBe('H3');
    s.getState().toggleHospitalFocus('H3');
    expect(s.getState().focusedHospitalId).toBe(null);
  });

  it('resetView clears the focus and asks the camera to go home, even when nothing was focused', () => {
    const s = createMapStore();
    s.getState().focusHospital('H1');
    s.getState().resetView();
    expect(s.getState().focusedHospitalId).toBe(null);
    expect(s.getState().viewResets).toBe(1);
    s.getState().resetView();
    expect(s.getState().viewResets).toBe(2);
  });
});

describe('LabelClicks', () => {
  // Like the map: drei mounts the label's React root inside the element R3F listens on.
  function mountInsideMap(onButton) {
    const map = document.createElement('div');
    const labelRoot = document.createElement('div');
    map.appendChild(labelRoot);
    document.body.appendChild(map);
    const heard = [];
    for (const type of ['pointerdown', 'pointerup', 'click', 'wheel', 'pointermove']) {
      map.addEventListener(type, () => heard.push(type));
    }
    render(
      <LabelClicks>
        <button type="button" onClick={onButton}>
          1.5 d
        </button>
      </LabelClicks>,
      { container: labelRoot },
    );
    return { map, heard, button: labelRoot.querySelector('button') };
  }

  it('a click on a label runs the label, and the map underneath never hears it', () => {
    const onButton = vi.fn();
    const { map, heard, button } = mountInsideMap(onButton);
    for (const type of ['pointerdown', 'pointerup']) button.dispatchEvent(new Event(type, { bubbles: true }));
    button.click();
    expect(onButton).toHaveBeenCalledTimes(1);
    expect(heard).toEqual([]);
    map.remove();
  });

  it('wheel and pointer moves still reach the map, so zooming over a label works', () => {
    const { map, heard, button } = mountInsideMap(() => {});
    button.dispatchEvent(new Event('wheel', { bubbles: true }));
    button.dispatchEvent(new Event('pointermove', { bubbles: true }));
    expect(heard).toEqual(['wheel', 'pointermove']);
    map.remove();
  });
});
