import { Avatar, Icon } from "@core/ui-legacy";
import colors from "@core/ui-legacy/themes/colors";

import type { IExpenseFormFieldProps } from "./Types";

const MessageField = ({ field }: IExpenseFormFieldProps) => {
  if (!field || !field.isVisible) {
    return null;
  }
  const { data } = field;
  if (!data?.title && !data?.subtitle) {
    // we don't have enough info to present anything
    return null;
  }
  return (
    <Avatar
      icon={<Icon type="info-circle" />}
      label={data?.subtitle}
      header={data?.title}
      styleHeader={{
        fontSize: "0.75rem",
        fontWeight: 375,
        color: `${colors.dark_gray}`,
      }}
      styleLabel={{
        fontSize: "0.875rem",
        color: `${colors.dark_gray}`,
      }}
      styleAvatar={{
        background: "transparent",
        color: `${colors.dark_gray}`,
        border: "transparent",
      }}
    />
  );
};

export default MessageField;
