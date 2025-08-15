import { ConditionalCollapsableSection } from "./ConditionalCollapsableSection";

export const CollapsableSection = ({ title, children }) => {
  return (
    <ConditionalCollapsableSection title={title} condition>
      {children}
    </ConditionalCollapsableSection>
  );
};
