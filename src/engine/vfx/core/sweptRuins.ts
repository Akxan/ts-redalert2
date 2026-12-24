/**
 * Dead buildings that stay on the map as rubble, but of which one of the strongest explosions has left nothing to see.
 * The match knows nothing of that, only the ground and both views ask here.
 */
export const sweptRuins = new WeakSet<object>();
