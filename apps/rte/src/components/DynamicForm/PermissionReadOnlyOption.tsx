import ReadOnlyField from "./ReadOnlyField";
import type { Entity, Field } from "./types";

export type PermissionReadOnlyFieldOption = {
  ID: string;
  name: string;
  childNode?: Field;
  text?: string;
  textForDisabledRole?: string;
};

export type PermissionReadOnlyProps = {
  entity: Entity;
  isEnabled: boolean;
  option: PermissionReadOnlyFieldOption;
};

const PermissionReadOnlyOption = ({ option, entity, isEnabled }: PermissionReadOnlyProps) => {
  const { childNode, name, ID, text, textForDisabledRole } = option;
  const { property: childNodeProperty } = childNode || {};
  const roles = entity.roles as string[];

  const optionText: string = roles.includes(ID)
    ? (((childNodeProperty ? (entity[`${childNodeProperty}`] as string | undefined) : null) ||
        text) ??
      "Yes")
    : textForDisabledRole || "No";

  return (
    <ReadOnlyField
      {...{
        entity,
        field: { name, isEnabled },
        text: optionText,
      }}
    />
  );
};

export default PermissionReadOnlyOption;
