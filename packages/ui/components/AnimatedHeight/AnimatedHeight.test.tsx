/* eslint-disable testing-library/no-node-access */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable function-name/starts-with-verb */
/* eslint-disable class-methods-use-this */
import { cleanup, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { AnimatedHeight } from "./index";

(global as any).ResizeObserver = class {
  observe() {}

  unobserve() {}

  disconnect() {}
};

const originalScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => 100,
  });
});
afterAll(() => {
  if (originalScrollHeight) {
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", originalScrollHeight);
  }
});

describe("AnimatedHeight Component", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(global, "setTimeout");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders collapsed when isExpanded is false", () => {
    render(
      <AnimatedHeight isExpanded={false}>
        <div>Content</div>
      </AnimatedHeight>,
    );
    const wrapper = screen.getByText("Content").parentElement?.parentElement;
    expect(wrapper).toHaveStyle("height: 0px");
  });

  it("renders expanded when isExpanded is true", () => {
    render(
      <AnimatedHeight isExpanded duration={500}>
        <div>Expanded Content</div>
      </AnimatedHeight>,
    );
    const wrapper = screen.getByText("Expanded Content").parentElement?.parentElement;
    expect(wrapper?.style.height).toBe("100px");
  });

  it("sets overflow to visible after animation ends", () => {
    render(
      <AnimatedHeight isExpanded duration={300}>
        <div>Test Content</div>
      </AnimatedHeight>,
    );
    const wrapper = screen.getByText("Test Content").parentElement?.parentElement;
    vi.advanceTimersByTime(300);
    expect(wrapper).toHaveStyle("overflow: visible");
  });

  it("respects custom easing and duration", () => {
    render(
      <AnimatedHeight isExpanded duration={700} easing="linear">
        <div>Custom Props</div>
      </AnimatedHeight>,
    );
    const wrapper = screen.getByText("Custom Props").parentElement?.parentElement;
    expect(wrapper).toHaveStyle("transition-duration: 700ms");
    expect(wrapper).toHaveStyle("transition-timing-function: linear");
  });

  it("respects custom static height", () => {
    render(
      <AnimatedHeight isExpanded height="150px">
        <div>Fixed Height</div>
      </AnimatedHeight>,
    );
    const wrapper = screen.getByText("Fixed Height").parentElement?.parentElement;
    expect(wrapper).toHaveStyle("height: 150px");
  });
});
