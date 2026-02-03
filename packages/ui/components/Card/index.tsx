import { useEffect, useRef, type ReactNode } from "react";
import { cva } from "class-variance-authority";
import clsx from "clsx";

import { ScrollArea } from "../ScrollArea";
import { CardContent, CardHeader, CardTitle, Card as ShadCNCard } from "./Card";

export type CardProps = {
  children: ReactNode;
  "aria-label"?: string;
  className?: string;
  customPadding?: string;
  focusTrap?: boolean;
  initialFocus?: string;
  size?: "small" | "medium" | "large";
  title?: string;
  variant?: "default" | "section";
};

const baseStylesCard = "rounded-lg border border-solid";
const cardStyles = cva(baseStylesCard, {
  variants: {
    size: {
      small: "col-span-3",
      medium: "col-span-4 flex flex-col",
      large: "col-span-6",
    },
    variant: {
      default: "border-neutrals-200 bg-neutrals-50 shadow-card",
      section: "border-neutral-200 bg-neutrals-100",
    },
  },
  defaultVariants: {
    size: "small",
    variant: "default",
  },
});

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const Card = ({
  className,
  size = "small",
  title,
  customPadding,
  variant = "default",
  "aria-label": ariaLabel,
  children,
  focusTrap = false,
  initialFocus,
}: CardProps) => {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusTrap) return undefined;
    const root = cardRef.current;
    if (!root) return undefined;

    const getFocusables = () => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const tryFocusInitial = () => {
      const el = initialFocus
        ? (root.querySelector(initialFocus) as HTMLElement | null)
        : getFocusables()[0];
      el?.focus();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const els = getFocusables();
      if (!els.length) return;

      const first = els[0];
      const last = els.at(-1);
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (active === first || !els.includes(active!)) {
          e.preventDefault();
          last?.focus();
        }
      } else if (active === last || !els.includes(active!)) {
        e.preventDefault();
        first?.focus();
      }
    };

    root.addEventListener("keydown", onKeyDown);
    tryFocusInitial();

    return () => {
      root.removeEventListener("keydown", onKeyDown);
    };
  }, [focusTrap, initialFocus]);

  const cardClass = clsx(cardStyles({ size, variant }), className);
  const content = (
    <CardContent tabIndex={-1} data-testid="card-content" className={customPadding}>
      {children}
    </CardContent>
  );

  return (
    <ShadCNCard
      ref={cardRef}
      className={cardClass}
      aria-label={ariaLabel ?? title}
      role={focusTrap ? "dialog" : "region"}
      aria-modal={focusTrap || undefined}
    >
      {title && (
        <>
          <CardHeader>{title && <CardTitle>{title}</CardTitle>}</CardHeader>
          <div className="h-[0.25px] w-full bg-neutrals-200" role="separator" />
        </>
      )}

      {variant === "section" ? (
        content
      ) : (
        <ScrollArea
          tabIndex={-1}
          className="h-full [&_li:last-of-type]:pb-6"
          data-testid="scroll-area"
        >
          {content}
        </ScrollArea>
      )}
    </ShadCNCard>
  );
};

export { Card };
