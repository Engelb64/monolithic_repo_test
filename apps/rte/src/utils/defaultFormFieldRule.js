import { has } from "lodash";

export const ACTION_LIST = [
  {
    label: "hidden",
    key: "hidden",
    selectable: true,
    properties: {
      isRequired: {
        value: false,
        valueLabel: "",
      },
      isVisible: {
        value: false,
        valueLabel: "hidden",
      },
    },
    excludeForFields: ["receipt"],
  },
  {
    label: "visible and required",
    key: "visibleAndRequired",
    selectable: true,
    properties: {
      isRequired: {
        value: true,
        valueLabel: "required",
      },
      isVisible: {
        value: true,
        valueLabel: "visible",
      },
    },
  },
  {
    label: "visible and optional",
    key: "visibleAndOptional",
    selectable: true,
    properties: {
      isRequired: {
        value: false,
        valueLabel: "optional",
      },
      isVisible: {
        value: true,
        valueLabel: "visible",
      },
    },
  },
  {
    label: "hidden and required",
    key: "hiddenAndRequired",
    selectable: false,
    properties: {
      isRequired: {
        value: true,
        valueLabel: "required",
      },
      isVisible: {
        value: false,
        valueLabel: "hidden",
      },
    },
  },
  {
    label: "optional",
    key: "optional",
    selectable: false,
    properties: {
      isRequired: {
        value: false,
        valueLabel: "optional",
      },
    },
  },
  {
    label: "required",
    key: "required",
    selectable: false,
    properties: {
      isRequired: {
        value: true,
        valueLabel: "required",
      },
    },
  },
  {
    label: "visible",
    key: "visible",
    selectable: false,
    properties: {
      isVisible: {
        value: true,
        valueLabel: "visible",
      },
    },
  },
  {
    label: "hidden",
    key: "hidden",
    selectable: false,
    properties: {
      isVisible: {
        value: false,
        valueLabel: "hidden",
      },
    },
  },
];

export const getSelectedItemByProps = (isVisible, isRequired) => {
  const selectedItem = ACTION_LIST.find(
    (item) =>
      item.properties.isRequired?.value === isRequired &&
      item.properties.isVisible?.value === isVisible,
  );

  return selectedItem || null;
};

export const getSelectedItemByValue = (value) => {
  const selectedItem = ACTION_LIST.find((item) => item.key === value);

  return selectedItem || null;
};

export const getSelectableActionList = (property) =>
  ACTION_LIST.filter(({ selectable }) => selectable).filter((item) => {
    if (has(item, "excludeForFields")) {
      return !item.excludeForFields.includes(property);
    }
    return true;
  });
