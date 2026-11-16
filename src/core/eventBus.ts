/** Minimal typed pub/sub. */
export class EventBus<T> {
  private handlers = new Set<(event: T) => void>();

  /** Subscribe; returns an unsubscribe function. */
  on(handler: (event: T) => void): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  emit(event: T): void {
    for (const handler of [...this.handlers]) handler(event);
  }
}
