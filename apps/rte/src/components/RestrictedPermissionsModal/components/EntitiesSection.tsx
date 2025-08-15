import { Icon, ScrollArea, Text } from "@core/ui";
import { Collapse } from "@core/ui-legacy";

import SuccessIcon from "../../../assets/imgs/success.svg?react";
import RestrictedIcon from "../../../assets/imgs/x-circle.svg?react";
import { useEntityTypeText } from "../hooks";
import type { EntitiesSectionMode, EntityDescription } from "../types";

type EntitiesSectionProps = {
  entities: EntityDescription[];
  mode: EntitiesSectionMode;
};

const EntitiesSection = ({ entities, mode }: EntitiesSectionProps) => {
  const { plural, singular } = useEntityTypeText();

  return (
    <Collapse
      bordered={false}
      className="!rounded-lg !border !border-solid !border-neutrals-300 !bg-neutrals-100 [&_.ant-collapse-item]:!border-0"
      expandIconPosition="right"
      expandIcon={({ isActive }) => (
        <div>
          <Icon
            name="ChevronDown"
            color="text-400"
            className={`transition-transform ${isActive ? "rotate-180" : ""} !size-auto`}
          />
        </div>
      )}
    >
      <Collapse.Panel
        key="entities-panel"
        header={
          <div className="flex items-center gap-2">
            {mode === "permitted" ? (
              <SuccessIcon className="size-[1.125rem] text-success-500" />
            ) : (
              <RestrictedIcon />
            )}
            <Text>
              {entities.length} {entities.length === 1 ? singular : plural}{" "}
              {mode === "restricted" ? "restricted" : "permitted"}
            </Text>
          </div>
        }
        forceRender
        className="[&_.ant-collapse-content-box]:!p-0"
      >
        <ScrollArea className="flex max-h-56 flex-col overflow-auto px-4 pb-3">
          <div className="flex flex-col gap-2">
            {entities.map(({ ID, title, subtitle }) => (
              <div key={ID} className="flex gap-1">
                <Text weight="bold">{title}</Text>
                <Text>{subtitle}</Text>
              </div>
            ))}
          </div>
        </ScrollArea>
      </Collapse.Panel>
    </Collapse>
  );
};

export default EntitiesSection;
