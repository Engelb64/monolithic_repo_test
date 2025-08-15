import type { CheckboxValueType } from "antd/lib/checkbox/Group";

type Option<T extends CheckboxValueType> = {
  label: string;
  value: T;
};

export type CheckboxGroupDropdownProps<T extends CheckboxValueType> = {
  label: string;
  onApply: (checkedValues: T[]) => void;
  options: Option<T>[];
  overlayDataTestID: string;
  triggerDataTestID: string;
  defaultChecked?: T[];
};

export type OverlayProps<T extends CheckboxValueType> = {
  dataTestID: string;
  defaultChecked: T[];
  onApply: (checkedValues: T[]) => void;
  options: Option<T>[];
};
