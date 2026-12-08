// Reject a promise that takes longer than `ms`.
export function withTimeout(promise, ms, message) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message ?? 'Timed out')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Wrap an async task so overlapping calls share the run already in flight. */
export function singleFlight(task) {
  let inFlight = null;
  return (...args) => {
    if (inFlight) return inFlight;
    let started;
    try {
      started = Promise.resolve(task(...args));
    } catch (err) {
      started = Promise.reject(err);
    }
    inFlight = started
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}
