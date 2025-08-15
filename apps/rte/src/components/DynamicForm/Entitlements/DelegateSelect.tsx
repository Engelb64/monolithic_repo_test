import { useCallback, useMemo } from "react";

import { SEARCH_USERS } from "../../Forms/queries";
import DataSelect from "./DataSelect";
import type { OnChangeValue, User } from "./types";

const ID = "delegate-select";

type DelegateSelectProps = {
  onChange: (value: User[]) => void;
  value: User[];
};

const DelegateSelect = ({ value, onChange }: DelegateSelectProps) => {
  const adjustedValue = useMemo(
    () => value.map((user) => ({ key: user.ID, label: user.name })),
    [value],
  );

  const handleChange = useCallback(
    (users: OnChangeValue[]) => {
      onChange(users.map(({ key, label }) => ({ ID: key, name: label })));
    },
    [onChange],
  );

  return (
    <DataSelect
      id={ID}
      label="Can delegate expenses for the following users"
      value={adjustedValue}
      onChange={handleChange}
      mode="multiple"
      size="large"
      allowClear
      notFoundContent="No users found"
      placeholder="Add user"
      queryDataField="users"
      query={SEARCH_USERS}
      optionKey="ID"
      optionValue="fullName"
      serverSearchKey="prefix"
      labelInValue
    />
  );
};

export default DelegateSelect;
