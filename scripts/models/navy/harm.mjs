// What a fight leaves of a ship: `damaged` still swims and fires, `wreck` is what sinks.
import { vehicle } from '../lib/wreck.mjs';

/** A ship in its three states. */
export const vessel = (build, def = {}) => vehicle(build, { kind: 'ship', budget: 'works', ...def });
