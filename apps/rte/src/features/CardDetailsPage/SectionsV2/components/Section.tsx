import type { ReactNode } from "react";

export const Section = ({ children }: { children: ReactNode }) => {
  return (
    <div className="border-neutrals-200 bg-neutrals-100 flex items-start self-stretch rounded-lg border border-solid p-6">
      {children}
    </div>
  );
};
