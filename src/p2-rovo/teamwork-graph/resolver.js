import { makeResolver } from '@forge/resolver';
import { incidentLinks } from './incident-links.js';

export const handler = makeResolver({ incidentLinks });
