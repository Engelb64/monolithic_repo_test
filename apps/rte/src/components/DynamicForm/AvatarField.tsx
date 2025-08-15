import { useContext } from "react";
import _get from "lodash/get";

import { Avatar } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import SimpleTextField from "./SimpleTextField";
import type { FieldProps } from "./types";

const AvatarField = ({ entity, field }: FieldProps) => {
  const { canEdit } = useContext(DynamicFormContext);
  const { defaultValue, readOnly, property } = field;
  const initialValue = (_get(entity, property) ?? defaultValue) as string | undefined;

  if (!canEdit || readOnly) {
    return (
      <Avatar
        name={initialValue}
        label={initialValue}
        userID={initialValue}
        styleName={{ fontWeight: 400 }}
        styleAvatar={{ marginTop: "-0.875rem" }}
      />
    );
  }

  return <SimpleTextField entity={entity} field={field} />;
};

export default AvatarField;
