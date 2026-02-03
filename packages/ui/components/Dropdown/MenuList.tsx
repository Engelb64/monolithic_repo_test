import { useEffect, useRef, type ReactNode, type Ref } from "react";

export const MenuList = ({
  children,
  enableInfiniteScroll,
  hasMoreOptions,
  isLoading,
  fetchMoreOptions,
  innerRef,
  maxMenuHeight,
}: {
  children: ReactNode;
  enableInfiniteScroll: boolean;
  hasMoreOptions: boolean;
  innerRef: Ref<HTMLDivElement>;
  isLoading: boolean;
  maxMenuHeight: number;
  fetchMoreOptions?: () => void;
}) => {
  const observerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const menuEl = observerRef.current?.parentElement;
    if (!menuEl || !enableInfiniteScroll) {
      return () => {};
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && hasMoreOptions && !isLoading && fetchMoreOptions) {
          fetchMoreOptions();
        }
      },
      { root: menuEl, threshold: 0.8 },
    );

    const currentObserverRef = observerRef.current;
    if (currentObserverRef) {
      observer.observe(currentObserverRef);
    }

    return () => {
      if (currentObserverRef) {
        observer.unobserve(currentObserverRef);
      }
    };
  }, [enableInfiniteScroll, fetchMoreOptions, hasMoreOptions, isLoading]);

  return (
    <div ref={innerRef} className="overflow-y-auto" style={{ maxHeight: maxMenuHeight }}>
      {children}
      <div ref={observerRef} className="h-10" />
    </div>
  );
};
