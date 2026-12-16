// Owner: P2 · Rovo agents
// Forge key-value storage (scope storage:app) behind the small { get, set } interface approve-plan uses.
import { kvs } from '@forge/kvs';

export const kvsStore = {
  get: (key) => kvs.get(key),
  set: (key, value, options) => kvs.set(key, value, options),
};
