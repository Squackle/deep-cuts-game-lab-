import { LEASE_UP } from '../austin-below/tower-ops.mjs';

// Tests about tenants and money skip the months of construction and lease-up:
// every queued floor is finished and a prospect waits for each kind of floor.
export function finish(state, id) {
  const property = state.holdings[id];
  property.ready = 0;
  property.built = property.floors.length;
  property.work = 0;
  property.permitted = true;
  property.operations.leads = Object.fromEntries(Object.keys(LEASE_UP).map(kind => [kind, 99]));
}
