import { type ReactNode } from "react";

type CardContainerProps = {
  backgroundUrl: string;
  children: ReactNode;
  isPendingClose?: boolean;
};

export const CardContainer = ({ backgroundUrl, children, isPendingClose }: CardContainerProps) => {
  return (
    <div
      className={`${isPendingClose ? "opacity-60" : ""} h-[11.25rem] w-[18.125rem] shrink-0`}
      style={{ backgroundImage: `url(${JSON.stringify(backgroundUrl)})` }}
    >
      {children}
    </div>
  );
};
