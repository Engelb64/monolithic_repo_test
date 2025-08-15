import type { ReactNode } from "react";
import type { CSSProperties } from "styled-components";

export type PageTitleProps = {
  actions?: ReactNode[];
  children?: ReactNode;
  className?: string;
  flag?: ReactNode;
  flex?: boolean;
  goBack?: () => void;
  goBackTitle?: string;
  headingAs?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  layoutV2?: boolean;
  leftStyle?: CSSProperties;
  rightStyle?: CSSProperties;
  subTitle?: ReactNode;
  subTitleOptions?: {
    restrictWidth: boolean;
  };
};
