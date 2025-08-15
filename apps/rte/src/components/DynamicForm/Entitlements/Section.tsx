import type { PropsWithChildren } from "react";

const Section = ({ children }: PropsWithChildren<unknown>) => (
  <div className="rounded-lg border border-solid border-neutrals-200 bg-[#f8f8fa] p-6">
    {children}
  </div>
);

export default Section;
