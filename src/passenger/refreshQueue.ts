// A mutation or a focus change must not reuse a read that started before it.
// Periodic polls, however, may join the current read without scheduling another.
export function createRefreshQueue(work: () => Promise<void>) {
  let running: Promise<void> | null = null;
  let rerun = false;
  return function refresh(forceAfterCurrent = false): Promise<void> {
    if (running) {
      if (forceAfterCurrent) rerun = true;
      return running;
    }
    running = Promise.resolve().then(async () => {
      try {
        do {
          rerun = false;
          await work();
        } while (rerun);
      } finally {
        running = null;
      }
    });
    return running;
  };
}
