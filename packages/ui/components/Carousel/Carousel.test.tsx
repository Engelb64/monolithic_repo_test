/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react/jsx-props-no-spreading */
/* eslint-disable @typescript-eslint/no-unsafe-call */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  type RenderResult,
} from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi, type Mock } from "vitest";

import "@testing-library/jest-dom";

import { Carousel, type CarouselProps } from ".";

type EmblaApiMock = {
  __emit: (evt: "select" | "reInit") => void;
  __reset: () => void;
  __select: (i: number) => void;
  __setCan: (prev: boolean, next: boolean) => void;
  canScrollNext: Mock;
  canScrollPrev: Mock;
  on: Mock;
  scrollNext: Mock;
  scrollPrev: Mock;
  selectedScrollSnap: Mock;
};

vi.mock("embla-carousel-react", () => {
  type Listener = (api: EmblaApiMock) => void;
  const state = {
    listeners: { select: [] as Listener[], reInit: [] as Listener[] },
    currentIndex: 0,
    canPrev: true,
    canNext: true,
  };
  const api: EmblaApiMock = {
    canScrollPrev: vi.fn(() => state.canPrev) as Mock,
    canScrollNext: vi.fn(() => state.canNext) as Mock,
    scrollPrev: vi.fn() as Mock,
    scrollNext: vi.fn() as Mock,
    selectedScrollSnap: vi.fn(() => state.currentIndex) as Mock,
    on: vi.fn((evt, cb) => {
      state.listeners[evt].push(cb);
    }) as Mock,
    __emit: (evt) => {
      state.listeners[evt].forEach((cb) => cb(api));
    },
    __select: (i) => {
      state.currentIndex = i;
      api.__emit("select");
    },
    __setCan: (prev, next) => {
      state.canPrev = prev;
      state.canNext = next;
      api.__emit("reInit");
    },
    __reset: () => {
      state.currentIndex = 0;
      state.canPrev = true;
      state.canNext = true;
      state.listeners = { select: [], reInit: [] };
      api.scrollPrev.mockClear();
      api.scrollNext.mockClear();
      api.selectedScrollSnap.mockClear();
      api.canScrollPrev.mockClear();
      api.canScrollNext.mockClear();
      api.on.mockClear();
    },
  };

  const useEmblaCarousel = () => {
    const ref = vi.fn();
    return [ref, api] as const;
  };

  return {
    default: useEmblaCarousel,
    getApi: () => api,
  };
});

const emblaImport = (await import("embla-carousel-react")) as unknown as {
  getApi: () => EmblaApiMock;
};
const { getApi } = emblaImport;

const renderCarousel = ({
  children,
  caption,
  loop = false,
  orientation = "horizontal",
  ...rest
}: Partial<CarouselProps> = {}): RenderResult => {
  return render(
    <Carousel
      opts={{
        loop,
      }}
      orientation={orientation}
      wrapperClassName="w-full max-w-xs"
      caption={caption}
      {...(rest as any)}
    >
      {children}
    </Carousel>,
  );
};

describe("Carousel Component", () => {
  afterEach(() => {
    cleanup();
    getApi().__reset();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  beforeAll(() => {
    vi.stubGlobal("matchMedia", vi.fn());
    const mockObservers = vi.fn(() => ({
      disconnect: vi.fn(),
      observe: vi.fn(),
      takeRecords: vi.fn(),
      unobserve: vi.fn(),
    }));
    vi.stubGlobal("IntersectionObserver", mockObservers);
    vi.stubGlobal("ResizeObserver", mockObservers);
    vi.stubGlobal("MutationObserver", mockObservers);
  });

  describe("orientation prop", () => {
    it("renders as a column if orientation is vertical", () => {
      renderCarousel({ orientation: "vertical" });
      const divOverlay = screen.getByTestId("overlay");
      expect(divOverlay).toHaveClass("flex-col");
    });

    it("renders with horizontal as the orientation by default", () => {
      renderCarousel();
      const divOverlay = screen.getByTestId("overlay");
      expect(divOverlay).not.toHaveClass("flex-col");
    });
  });

  describe("caption text prop", () => {
    it("renders caption when it exists", () => {
      renderCarousel({ caption: ["Capshun"] });
      screen.getByRole("textbox");
      screen.getByText("Capshun");
    });

    it("does not render caption when it does not exist", () => {
      renderCarousel({ caption: [] });
      const caption = screen.queryByRole("textbox");
      expect(caption).not.toBeInTheDocument();
    });
  });

  describe("api & navigation", () => {
    it("calls setApi with the Embla api instance", () => {
      const setApi = vi.fn();
      renderCarousel({ setApi });
      const lastArg = setApi.mock.calls.at(-1)?.[0];
      expect(lastArg).toBe(getApi());
    });

    it("fires onChange when selection changes", () => {
      const onChange = vi.fn();
      renderCarousel({ onChange });

      const api = getApi();
      expect(onChange).toHaveBeenCalledWith(0);

      act(() => {
        api.__select(2);
      });

      expect(onChange).toHaveBeenLastCalledWith(2);
    });

    it("hides Previous when canScrollPrev=false and shows Next", () => {
      const api = getApi();
      act(() => {
        api.__setCan(false, true);
      });

      renderCarousel();

      const region = screen.getByRole("region", { name: /image carousel/i });
      expect(within(region).queryByLabelText(/previous slide/i)).not.toBeInTheDocument();
      expect(within(region).getByLabelText(/next slide/i)).toBeInTheDocument();
    });

    it("shows both buttons when canScrollPrev=true and canScrollNext=true", () => {
      const api = getApi();
      act(() => {
        api.__setCan(true, true);
      });

      renderCarousel();

      const region = screen.getByRole("region", { name: /image carousel/i });
      expect(within(region).getByLabelText(/previous slide/i)).toBeInTheDocument();
      expect(within(region).getByLabelText(/next slide/i)).toBeInTheDocument();
    });

    it("calls scrollPrev / scrollNext when clicking the buttons", () => {
      const api = getApi();
      act(() => {
        api.__setCan(true, true);
      });

      renderCarousel();

      const region = screen.getByRole("region", { name: /image carousel/i });
      fireEvent.click(within(region).getByLabelText(/previous slide/i));
      fireEvent.click(within(region).getByLabelText(/next slide/i));

      expect(api.scrollPrev).toHaveBeenCalledTimes(1);
      expect(api.scrollNext).toHaveBeenCalledTimes(1);
    });

    it("updates caption when slide changes", () => {
      renderCarousel({ caption: ["Cap 1", "Cap 2", "Cap 3"] });

      const api = getApi();

      expect(screen.getByRole("textbox")).toHaveTextContent("Cap 1");

      act(() => {
        api.__select(1);
      });

      expect(screen.getByRole("textbox")).toHaveTextContent("Cap 2");
    });
  });
});
