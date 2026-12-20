// Owner: P3 · Data and solver
// The evidence box: click any number on the map → the inputs behind it and the policy sections that set them.
import React from 'react';
import { xrayView } from './xray-view.js';
import './xray.css';

export default function XrayPanel({ state, onClose }) {
  const view = xrayView(state?.selected, state);
  if (!view) return <aside data-testid="pg-xray-slot" className="pg-xray pg-xray-empty" aria-hidden="true" />;
  return (
    <aside data-testid="pg-xray-slot" className="pg-xray" aria-label="Evidence">
      <header>
        <strong data-testid="pg-xray-title">{view.title}</strong>
        <button type="button" className="pg-button pg-button-small" onClick={onClose} aria-label="Close evidence">
          ×
        </button>
      </header>
      <p className="pg-xray-value" data-testid="pg-xray-value">
        {view.value}
      </p>
      {view.rows.length > 0 && (
        <dl className="pg-xray-rows">
          {view.rows.map((row) => (
            <div key={row.label} className="pg-xray-row">
              <dt>{row.label}</dt>
              <dd>
                {row.text} {row.citation && <cite className="pg-cite">{row.citation}</cite>}
                {row.quote && <q className="pg-xray-quote">{row.quote}</q>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {view.source && <p className="pg-xray-source">Source: {view.source}</p>}
    </aside>
  );
}
