/** Injected time source (domain code never reads the system clock). Milliseconds since the Unix epoch, UTC. */
export interface Clock {
  now(): number;
}
/** Injected random source (domain code never calls Math.random). Returns a float in [0, 1). */
export interface Rng {
  next(): number;
}
