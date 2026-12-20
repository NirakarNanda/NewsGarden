/*
 * Process-wide concurrency gate for AI calls.
 *
 * Every agent owns its own AIService instance, so without this a
 * workflow fan-out (discovery, research, judging, writing) can
 * fire dozens of requests at Ollama/Groq at once. The semaphore
 * caps in-flight AI calls; excess callers wait their turn.
 */

export class Semaphore {

  private available: number;

  private readonly max: number;

  private readonly waiters: Array<
    () => void
  > = [];

  constructor(maxConcurrent: number) {

    this.max =
      Number.isFinite(maxConcurrent) &&
      maxConcurrent > 0
        ? Math.floor(maxConcurrent)
        : 1;

    this.available = this.max;
  }

  async acquire(): Promise<() => void> {

    if (this.available > 0) {

      this.available -= 1;

      return this.makeRelease();
    }

    return new Promise<() => void>(
      (resolve) => {

        // Slot is handed over by release(): available stays
        // decremented. (Previously the waiter decremented again,
        // leaking one slot per queued waiter until deadlock.)
        this.waiters.push(() => {

          resolve(this.makeRelease());
        });
      }
    );
  }

  private makeRelease(): () => void {

    let released = false;

    return () => {

      if (released) {

        return;
      }

      released = true;

      this.release();
    };
  }

  private release(): void {

    const waiter = this.waiters.shift();

    if (waiter) {

      waiter();

    } else if (this.available < this.max) {

      this.available += 1;
    }
  }
}
