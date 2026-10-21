// Keep one in-flight update and one newest replacement, never a slider backlog.
export function createLiveDimmer(send, onError, interval = 50) {
  let pending, timer, busy = false, disposed = false, lastSent = -Infinity;
  let active = false, settleUntil = 0, expected;
  const pump = () => {
    if (disposed || busy || !pending) return;
    clearTimeout(timer);
    const delay = pending.final ? 0 : Math.max(0, interval - (Date.now() - lastSent));
    if (delay) { timer = setTimeout(pump, delay); return; }
    const item = pending;
    pending = undefined;
    busy = true;
    lastSent = Date.now();
    Promise.resolve().then(() => send(item.command, item.final)).catch(onError).finally(() => {
      busy = false;
      settleUntil = Date.now() + 500;
      pump();
    });
  };
  return {
    set(command, final = false) {
      if (disposed) return;
      active = !final;
      expected = command.brightness;
      settleUntil = Date.now() + 500;
      pending = {command, final};
      pump();
    },
    acceptsStatus(brightness) {
      return !(active || busy || pending) &&
        (brightness === expected || Date.now() >= settleUntil);
    },
    cancel() { pending = undefined; active = false; settleUntil = 0; clearTimeout(timer); },
    dispose() { disposed = true; pending = undefined; clearTimeout(timer); },
  };
}
