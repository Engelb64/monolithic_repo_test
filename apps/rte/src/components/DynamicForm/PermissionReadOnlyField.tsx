import { RoleCode } from "@core/access-checker";

import PermissionReadOnlyOption, {
  type PermissionReadOnlyFieldOption,
} from "./PermissionReadOnlyOption";
import PermissionReadOnlyTravelArrangerOption from "./PermissionReadOnlyTravelArrangerOption";
import type { FieldProps } from "./types";

export type PermissionReadOnlyFieldProps = FieldProps & {
  options: PermissionReadOnlyFieldOption[];
};

const PermissionReadOnlyField = ({ entity, field, options }: PermissionReadOnlyFieldProps) => {
  const { isEnabled } = field;

  return (
    <>
      {options.map((option) =>
        option.ID === (RoleCode.travelArranger as string) &&
        (entity.roles as string[]).includes(option.ID) ? (
          <PermissionReadOnlyTravelArrangerOption
            key={option.ID}
            isEnabled={!!isEnabled}
            entity={entity}
            option={option}
          />
        ) : (
          <PermissionReadOnlyOption
            key={option.ID}
            isEnabled={!!isEnabled}
            entity={entity}
            option={option}
          />
        ),
      )}
    </>
  );
};

export default PermissionReadOnlyField;
