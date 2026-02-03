import { vi } from "vitest";

Object.defineProperty(window, "scrollTo", {
  value: vi.fn(),
  writable: true,
});

if (!window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

class MockMutationObserver implements MutationObserver {
  private records: MutationRecord[] = [];

  constructor(_cb: MutationCallback) {
    void this;
  }

  observe(_target: Node, _options?: MutationObserverInit): void {
    void this;
  }

  disconnect(): void {
    void this;
  }

  takeRecords(): MutationRecord[] {
    return this.records;
  }
}

type IOEntry = {
  isIntersecting: boolean;
  target: Element;
};

type IOCallback = (entries: IOEntry[], observer: IntersectionObserver) => void;

class MockIntersectionObserver implements IntersectionObserver {
  static instances: MockIntersectionObserver[] = [];

  readonly root: Element | Document | null = null;

  readonly rootMargin = "0px";

  readonly thresholds: readonly number[] = [0];

  private cb: IOCallback;

  constructor(cb: IOCallback) {
    this.cb = cb;
    MockIntersectionObserver.instances.push(this);
  }

  observe(_target: Element): void {
    void this;
  }

  unobserve(_target: Element): void {
    void this;
  }

  disconnect(): void {
    void this;
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  static triggerAll(): void {
    for (const inst of MockIntersectionObserver.instances) {
      inst.cb(
        [{ isIntersecting: true, target: document.createElement("div") }],
        inst as unknown as IntersectionObserver,
      );
    }
  }
}

(globalThis as unknown as { MutationObserver: typeof MockMutationObserver }).MutationObserver =
  MockMutationObserver;

(
  globalThis as unknown as {
    IntersectionObserver: typeof MockIntersectionObserver & { triggerAll: () => void };
  }
).IntersectionObserver = Object.assign(MockIntersectionObserver, {
  triggerAll: MockIntersectionObserver.triggerAll,
});

let originalConsoleError: typeof console.error | null = null;

export function silenceJSDOMScrollToError(): void {
  if (!originalConsoleError) {
    originalConsoleError = console.error.bind(console);
  }
  vi.spyOn(console, "error").mockImplementation((...args) => {
    const [first] = args;
    if (typeof first === "string" && first.includes("Not implemented: window.scrollTo")) return;
    originalConsoleError?.(...(args as Parameters<typeof console.error>));
  });
}
