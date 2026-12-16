// Coalesce edits and serialize complete snapshots so an older sync cannot
// interleave clear/set messages with a newer one. Cache only successful sends.
export function createScheduleSynchronizer(send) {
  let sent = new Map();
  let pending = null;
  let running = null;
  let generation = 0;
  return {
    reset() { generation++; sent = new Map(); pending = null; },
    sync(commands) {
      pending = commands;
      if (running) return running;
      running = (async () => {
        while (pending) {
          const batch = pending;
          pending = null;
          const currentGeneration = generation;
          for (const command of batch) {
            if (currentGeneration !== generation) break;
            const key = JSON.stringify(command);
            if (sent.get(command.id) === key) continue;
            await send(command);
            if (currentGeneration === generation) sent.set(command.id, key);
          }
        }
      })().finally(() => { running = null; });
      return running;
    },
  };
}
