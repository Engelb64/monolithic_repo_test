import { useCallback } from "react";
import type { CheckboxChangeEvent } from "antd/lib/checkbox";

import { Text } from "@core/ui";
import { Checkbox } from "@core/ui-legacy";

type TravelCheckboxProps = {
  checked: boolean;
  description: string;
  label: string;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

const TravelCheckbox = ({
  label,
  description,
  checked,
  onChange,
  disabled,
}: TravelCheckboxProps) => {
  const handleChange = useCallback(
    (e: CheckboxChangeEvent) => {
      onChange(e.target.checked);
    },
    [onChange],
  );

  return (
    <div className="flex flex-col">
      <Checkbox
        className="!m-0 [&>.ant-checkbox+span]:pl-2"
        checked={checked}
        onChange={handleChange}
        disabled={disabled}
      >
        {label}
      </Checkbox>
      <Text variant="subtext" className="ml-6 text-[#6C7580]">
        {description}
      </Text>
    </div>
  );
};

export default TravelCheckbox;
