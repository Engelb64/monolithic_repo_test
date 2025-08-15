import { useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useApolloClient } from "react-apollo";

import { Cascader } from "@core/ui-legacy";

export const GET_ERP_CUSTOM_FORMS = gql`
  query erpCustomForms($formType: String!) {
    erpCustomForms(formType: $formType) {
      name
      internalID
    }
  }
`;

const CustomFormsSelector = ({
  children,
  parentId,
  onChange,
  optionKey,
  optionValue,
  value,
  ...props
}) => {
  const client = useApolloClient();
  const [notLoadedInitialValue, setNotLoadedInitialValue] = useState(value?.[1]);
  const [cascaderOptions, setCascaderOptions] = useState(children);

  const loadCustomForms = async (selectedOptions) => {
    const targetOption = selectedOptions[0];
    if (targetOption) {
      targetOption.loading = true;
      const formType = targetOption.ID;
      const { data } = await client.query({
        query: GET_ERP_CUSTOM_FORMS,
        variables: { formType },
      });
      targetOption.loading = false;
      targetOption.children = data?.erpCustomForms?.map((d) => ({
        ID: d.internalID,
        name: d.name,
        isLeaf: true,
      }));
      setCascaderOptions([...cascaderOptions]);
      if (
        value?.[0].ID === formType &&
        targetOption.children.find((x) => x.ID === notLoadedInitialValue?.ID)
      ) {
        setNotLoadedInitialValue(null);
      }
    }
  };

  // In AntD 3.x Cascader does not show previously selected value
  // if it is not present in the options, e.g.
  // if particular submenu is dynamically loaded
  const displayRender = (labels) =>
    notLoadedInitialValue ? notLoadedInitialValue.name : labels.at(-1);

  // Cascader only returns an IDs of selected path.
  // We want to return entiry custom form to еру outer code instead
  const handleChange = (values) => {
    let lookup = cascaderOptions;
    const valueObjects = values.map((v) => {
      const newValue = lookup?.find((x) => x.ID === v);
      lookup = newValue?.children;
      setNotLoadedInitialValue(null);
      return newValue;
    });
    onChange(valueObjects);
  };

  return (
    <Cascader
      fieldNames={{
        label: optionValue,
        value: optionKey,
      }}
      displayRender={displayRender}
      options={cascaderOptions}
      loadData={loadCustomForms}
      allowClear={false}
      expandTrigger="click"
      getPopupContainer={parentId && (() => document.getElementById(parentId))}
      onChange={handleChange}
      value={value.map((x) => x.ID)}
      {...props}
    />
  );
};

CustomFormsSelector.propTypes = {
  value: PropTypes.arrayOf(
    PropTypes.shape({
      ID: PropTypes.string,
      name: PropTypes.string,
    }),
  ),
  children: PropTypes.array,
  onChange: PropTypes.func,
  optionKey: PropTypes.string,
  optionValue: PropTypes.string,
  parentId: PropTypes.string,
};

export default CustomFormsSelector;
