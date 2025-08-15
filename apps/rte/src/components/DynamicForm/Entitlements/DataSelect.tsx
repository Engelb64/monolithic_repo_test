import { Text } from "@core/ui";

import FieldLabel from "./FieldLabel";
import { DataSelectorStyled } from "./styled-components";

type DataSelectProps = {
  [key: string]: unknown;
  disabled?: boolean;
  error?: string;
  id?: string;
  label?: string;
  required?: boolean;
};

const DataSelect = ({ id, label, required, error, disabled, ...rest }: DataSelectProps) => {
  return (
    <div>
      {label && <FieldLabel title={label} htmlFor={id} required={required} disabled={disabled} />}
      <DataSelectorStyled
        id={id}
        className={error ? "[&>div]:!border-[#af2712]" : ""}
        disabled={disabled}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...rest}
      />
      {error && <Text className="text-[#af2712]">{error}</Text>}
    </div>
  );
};

export default DataSelect;
