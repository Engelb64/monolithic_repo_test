import { useState } from "react";

import { Button, Text } from "@core/ui";

export const ConditionalCollapsableSection = ({ title, children, condition }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!condition) return children;

  return (
    <div className="flex w-[37.625rem] flex-col items-start gap-3 rounded-lg border-[1px] border-solid border-neutrals-200 bg-neutrals-100 px-4 py-3">
      <div className="flex w-full items-center justify-between self-start">
        <div className="flex items-center">
          {isExpanded ? (
            <Button
              variant="ghost"
              size="medium"
              iconName="ChevronUp"
              iconPosition="only"
              onClick={() => setIsExpanded(false)}
              aria-label={`Collapse ${title}`}
            />
          ) : (
            <Button
              variant="ghost"
              size="medium"
              iconName="ChevronDown"
              iconPosition="only"
              onClick={() => setIsExpanded(true)}
              aria-label={`Expand ${title}`}
            />
          )}
          <Text variant="body" color="text-500">
            {title}
          </Text>
        </div>
      </div>
      {isExpanded && <>{children}</>}
    </div>
  );
};
