import { useEffect, useRef, useState, type ReactNode } from "react";

export type AnimatedHeightProps = {
  children: ReactNode;
  isExpanded: boolean;
  duration?: number;
  easing?: string;
  height?: string | number;
  overflow?: string;
};

export const AnimatedHeight = ({
  isExpanded = true,
  children,
  duration = 300,
  easing = "ease-in-out",
  overflow = "hidden",
  height,
}: AnimatedHeightProps) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [currentOverflow, setCurrentOverflow] = useState(overflow);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const content = contentRef.current;
    if (!wrapper || !content) return () => {};
    const updateHeight = () => {
      if (isExpanded) {
        if (height) {
          wrapper.style.height = typeof height === "number" ? `${height}px` : height;
        } else {
          wrapper.style.height = `${content.scrollHeight}px`;
        }
      } else {
        wrapper.style.height = "0px";
      }

      if (isExpanded) {
        setTimeout(() => setCurrentOverflow("visible"), duration);
      } else {
        setCurrentOverflow("hidden");
      }
    };

    const resizeObserver = new ResizeObserver(updateHeight);
    resizeObserver.observe(content);
    updateHeight();

    return () => resizeObserver.disconnect();
  }, [isExpanded, height, children, duration]);

  return (
    <div
      ref={wrapperRef}
      className="transition-[height]"
      style={{
        overflow: currentOverflow,
        transitionDuration: `${duration}ms`,
        transitionTimingFunction: easing,
        height: 0,
      }}
    >
      <div ref={contentRef}>{children}</div>
    </div>
  );
};
