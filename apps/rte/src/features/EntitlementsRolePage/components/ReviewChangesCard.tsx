import type { PropsWithChildren } from "react";

import { ScrollArea, Text } from "@core/ui";

import type { RolePageChanges } from "../types";

type ReviewChangesCardProps = {
  changes: RolePageChanges;
};

const SectionHeader = ({ children }: PropsWithChildren<unknown>) => {
  return (
    <Text variant="small" weight="bold" color="[#6C7580]" className="leading-[0.625rem]">
      {children}
    </Text>
  );
};

const ReviewChangesCard = ({ changes }: ReviewChangesCardProps) => {
  const removedPermissionClass = "line-through text-[#6C7580]";
  const removedConstraintClass =
    "text-[#6C7580] bg-[#F1F1F5] after:absolute after:inset-x-0 after:top-1/2 after:border-0 after:border-t after:border-solid after:content-['']";

  return (
    <div className="rounded-lg border border-solid border-neutrals-200 bg-[#F8F8FA] ">
      <ScrollArea className="flex max-h-96 max-w-xl flex-col overflow-auto">
        <div className="flex flex-col gap-6 px-3 py-[1.12rem]">
          {changes.name && (
            <div>
              <SectionHeader>Role name</SectionHeader>
              <div className="flex gap-1">
                <Text color="[#6C7580]" className="whitespace-nowrap line-through">
                  {changes.name.original}
                </Text>
                <Text className="whitespace-nowrap">{changes.name.current}</Text>
              </div>
            </div>
          )}
          {changes.permissionSections.map((section) => (
            <div key={section.title} className="flex flex-col gap-2">
              <SectionHeader>{section.title}</SectionHeader>
              {section.changes.map((permissionChange) => (
                <div key={permissionChange.title} className="flex flex-col gap-2">
                  {permissionChange.constraints.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {permissionChange.constraints.map((constraintChange) => (
                        <Text
                          key={constraintChange.title}
                          variant="subtext"
                          className={`relative flex h-6 items-center justify-center whitespace-nowrap rounded-full bg-neutrals-300 px-3 text-[#0F4C81] ${
                            constraintChange.changeKind === "removed" ? removedConstraintClass : ""
                          }`}
                        >
                          {constraintChange.title}
                        </Text>
                      ))}
                    </div>
                  )}
                  <Text
                    className={
                      permissionChange.changeKind === "removed" ? removedPermissionClass : ""
                    }
                  >
                    {permissionChange.title}
                  </Text>
                </div>
              ))}
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
};

export default ReviewChangesCard;
