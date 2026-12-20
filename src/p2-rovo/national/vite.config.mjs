import base from '../../../static/command-map/vite.config.js';
import { fileURLToPath } from 'node:url';

const modules = fileURLToPath(new URL('../../../static/command-map/node_modules/', import.meta.url));
export default {
  ...base,
  resolve: {
    ...base.resolve,
    alias: [...base.resolve.alias, { find: /^(three|@react-three\/fiber|@react-three\/drei)(\/.*)?$/, replacement: modules + '$1$2' }],
  },
};
