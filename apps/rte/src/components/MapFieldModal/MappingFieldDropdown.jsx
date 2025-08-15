import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import DataSelector from "../DataSelector";

const MappingFieldDropdown = ({ isNameMapping, dimensions, sourceTypes, form, field, as }) => {
  // filter out fields we need for Name/Entty field mapping
  // projects, vendors, and customers are from NetSuite V1, but they are looked up as
  // job, vendor, and customer in NetSuite V2.
  const nameMapOptions = sourceTypes?.filter(
    (x) =>
      ["projects", "project", "jobs", "job", "vendors", "vendor", "customers", "customer"].includes(
        x.sourceType,
      ) && x.label !== "Name",
  );
  // find out which field was mapped before
  const oldNameMapping = sourceTypes?.find((x) => x.isNameField === true);
  // form settings for various cases:
  const defaultFormSetting = {
    initialValue:
      (field?.mappingField?.meta?.scriptID ?? field?.scriptID)
        ? {
            key: field.mappingField?.meta?.scriptID ?? field.scriptID,
            label: field.mappingName,
          }
        : null,
    element: {
      allowClear: !isNameMapping,
      size: "large",
      labelInValue: true,
      notFoundContent: "No transaction line fields found",
      optionValue: "name",
      optionKey: "scriptID",
      placeholder: "Select a Mapping Field",
      children: dimensions.map((x) => ({
        name: x.name,
        scriptID: x.meta?.scriptID ?? x.scriptID,
      })),
    },
  };

  const nameFieldSetting = {
    ...defaultFormSetting,
    initialValue: oldNameMapping
      ? {
          key: oldNameMapping.label,
          label: oldNameMapping.label,
        }
      : null,
    element: {
      labelInValue: true,
      size: "large",
      optionValue: "label",
      optionKey: "label",
      placeholder: "Select field to map Name filed to",
      children: nameMapOptions,
    },
  };

  const settings = isNameMapping ? nameFieldSetting : defaultFormSetting;
  return (
    <Form.Field
      data-testid="dropdown-item"
      as={as ?? DataSelector}
      options={{
        id: "mappingField",
        initialValue: settings.initialValue,
      }}
      item={{ label: "Mapping", form }}
      element={settings.element}
    />
  );
};

MappingFieldDropdown.propTypes = {
  isNameMapping: PropTypes.bool,
  dimensions: PropTypes.array,
  sourceTypes: PropTypes.array,
  form: PropTypes.object,
  field: PropTypes.object,
  as: PropTypes.elementType,
};

export default MappingFieldDropdown;
