import type {
  Component,
  FC,
  FunctionComponent,
  ReactNode,
  SVGProps,
} from "react";
import type { ButtonProps } from "antd/lib/button";
import type { FormProps } from "antd/lib/form";
import type { SpinProps } from "antd/lib/spin";
import type {
  FormCreateOption,
  GetFieldDecoratorOptions,
  WrappedFormUtils,
} from "antd/lib/form/Form";
import type { ModalProps } from "antd/lib/modal";
import type { ColumnProps } from "antd/lib/table";
import type { PaginationProps } from "antd/lib/pagination";
import type { DropDownProps } from "antd/lib/dropdown";
import type { IconProps } from "antd/lib/icon";
import type { MenuProps } from "antd/lib/menu";
import type { MenuItemProps } from "antd/lib/menu/MenuItem";
import type AntdDrawer from "antd/lib/drawer";
import type { SwitchProps } from "antd/lib/switch";
import type { InputProps } from "antd/lib/input";
import type AntdCheckbox from "antd/lib/checkbox";
import type AntDatePicker from "antd/lib/date-picker";
import type { CSSProperties } from "styled-components";
import type AntdTag from "antd/lib/tag";
import type { TabPaneProps, TabsProps } from "antd/lib/tabs";
import { type ColProps } from "antd/lib/col";
import type AntRadio from "antd/lib/radio";
import type { TooltipProps } from "antd/lib/tooltip";
import type { Group } from "antd/lib/radio";
import type { AlertProps } from "antd/lib/alert";
import type { ToastPosition, ToasterProps } from "react-hot-toast";
import type { BadgeProps } from "antd/lib/badge";
import type { PopoverProps } from "antd/lib/popover";
import type { SkeletonProps } from "antd/lib/skeleton";
import type { DividerProps } from "antd/lib/divider";
import type { SubMenuProps } from "antd/lib/menu/SubMenu";
import type { CollapseProps, CollapsePanelProps } from "antd/lib/collapse";

export const Card: FC<{ children: ReactNode; loading?: boolean }>;
export const Heading: FC<{
  as: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  children: ReactNode;
}>;

type FormField = FC<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  as: React.Component<Record<string, unknown>> | ((args: any) => JSX.Element) | React.FunctionComponent<Record<string, unknown>>;
  options: {
    id: string;
    onChange?: (value: string | string[]) => void;
  } & GetFieldDecoratorOptions;
  element?: Record<string, unknown>;
  item?: { form: WrappedFormUtils; label?: string, showError?: boolean };
}>;

export const Form: ((args: FormProps) => JSX.Element) & {
  Field: FormField;
  create: <T extends Record<string, unknown>>(
    createArgs?: FormCreateOption<T>,
  ) => (
    component: (props: T) => ReactNode,
  ) => (props: Omit<T, "form">) => JSX.Element;
  createFormField: (arg: Record<string, unknown>) => unknown;
};

export type ButtonType =
  | ButtonProps["type"]
  | "cancel"
  | "secondary"
  | "tertiary"
  | "quaternary"
  | "copy-btn"
  | "blue-link"
  | "danger-link"
  | "danger-btn"
  | "deny";

export type CenterButtonProps = Omit<ButtonProps, "type"> & {
  key: string;
  children?: ReactNode;
  type?: ButtonType;
};
export const Button: FC<
  Omit<ButtonProps, "type"> & {
    children?: ReactNode;
    type?: ButtonType;
  }
>;
export const Spin: FC<
  SpinProps & {
    blur?: boolean;
    bordered?: boolean;
    loadingOutlined?: FunctionComponent<SVGProps<SVGSVGElement>>;
  }
>;
export const FormattedNumber: FC<{
  value: number;
  className?: string;
  currencyCode?: string;
  decimalPrecision?: number;
  transform?: <T>(value: T) => T;
}>;

export const Alert: FC<AlertProps>;

export const Notifier: FC<ToasterProps> & {
  destroy: (toastId?: string) => void;
  notification: (args: {
    message: ReactNode;
    type: "error" | "success" | "plain" | "warning" | "loading";
    btn?: ReactNode;
    className?: string;
    closeIcon?: ReactNode;
    description?: ReactNode;
    duration?: number;
    hideCloseIcon?: boolean;
    id?: string;
    key?: string;
    onClose?: () => void;
    placement?: ToastPosition;
    rightContent?: ReactNode;
    showHidden?: boolean;
  }) => string;
  remove: () => void;
};

type TableComp<T> = FC<{
  pagination: PaginationProps & {
    onPaginationClick?: (newPage: number) => void;
    position?: string;
  };
  title: ReactNode;
  className?: string;
  columns?: ColumnProps<T>[];
  dataSource?: T[];
  fetchingMore?: boolean;
  footer?: Component;
  id?: string;
  loading?: boolean;
  onLoadMore?: ButtonProps["onClick"];
  onPaginationClick?: (newPage: number, pageSize: number) => void;
  onSortChanged?: (
    args: { direction: string, fieldId: string; },
  ) => void;
  sortDirection?: string | string[];
  sortFieldId?: string | string[];
}>;

export const Table: TableComp<unknown>;
export const InputCurrencyNumber: Component;
export const Modal: FC<
  Omit<ModalProps, "cancelButtonProps" | "okButtonProps"> & {
    cancelButtonProps?: Omit<
      NonNullable<ModalProps["cancelButtonProps"]>,
      "type"
    > & {
      "data-testid"?: string;
      type?: ButtonType;
    };
    okButtonProps?: Omit<NonNullable<ModalProps["okButtonProps"]>, "type"> & {
      "data-testid"?: string;
      type?: ButtonType;
    };
    onCancel?: (e?: unknown) => void;
    overloadModalButtonStyling?: boolean
  }
>;

export const Dropdown: FC<DropDownProps>;

export const Icon: FC<IconProps>;

export const Menu: FC<MenuProps & { children: ReactNode }> & {
  Item: FC<MenuItemProps & { children: ReactNode }>;
  ItemGroup: FC<{ children: ReactNode, title?: string | ReactNode; }>;
  SubMenu: FC<SubMenuProps & { children: ReactNode }>;
};

export const Divider: FC<DividerProps>;

export const Checkbox: typeof AntdCheckbox;

export const DatePicker: typeof AntDatePicker;

export const Radio: typeof AntRadio & { Group: Group };

export const Input: FunctionComponent<InputProps>;

export const Tabs: FC<TabsProps & { children: ReactNode }> & {
  TabPane: FC<TabPaneProps & { children?: ReactNode }>;
};
export const Drawer: typeof AntdDrawer;

export const Inline: FC<{
  className?: string;
  flex?: boolean;
  left?: ReactNode;
  leftStyle?: CSSProperties;
  right?: ReactNode;
  rightStyle?: CSSProperties;
}>;

export const Actions: FC<{
  gutter?: string;
  items?: ReactNode[];
}>;

export const Switch: FC<SwitchProps>;

export const Select: (args: unknown) => ReactNode

export const Tag: typeof AntdTag;

export const Avatar: FC<{
  ellipsis?: { length?: number; lines?: number };
  header?: ReactNode;
  icon?: ReactNode;
  label?: ReactNode;
  labelid?: string;
  name?: string;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  showBadge?: boolean;
  showInitials?: boolean;
  size?: number | "large" | "default" | "small";
  src?: string;
  styleAvatar?: CSSProperties;
  styleHeader?: CSSProperties;
  styleLabel?: CSSProperties;
  styleName?: CSSProperties;
  type?: string;
  userColor?: string;
  userID?: string;
  value?: string;
}>;

export const Ellipsis: FC<{
  lines?: number;
  tooltip?: string;
}>;

export const Date: FC<{
  date: string;
  mode: "horizontal" | "vertical";
}>;

export const Cards: React.FunctionComponent<{
  loading?: boolean;
}>;

export const Tooltip: FC<TooltipProps>;

export const Row: React.FunctionComponent<{ gutter?: number, id?: string, type?: string }>;

type OverlineLabelProps = {
  "data-testid"?: string;
  defaultValue?: React.ReactNode;
  disabled?: boolean;
  label?: string | React.ReactNode;
  required?: boolean;
  styleLabel?: {
    fontSize?: string;
    fontWeight?: number;
    opacity?: number;
  };
  styleText?: {
    color?: string;
    fontSize?: string;
    fontWeight?: string;
    opacity?: number;
  };
  text?: string | React.ReactNode;
  tooltip?: {
    title:string;
    option?: {
      type: string
    };
  };
};

export const OverlineLabel: React.FunctionComponent<OverlineLabelProps>;

export const RadioGroup: Component<unknown>;

export const Col: FC<ColProps>;

export const Popover: FC<PopoverProps>;

export const Badge: FC<BadgeProps>;

export const Skeleton: FC<SkeletonProps>;

export const Empty: FC<{ description: string }>;

export const Collapse: FC<CollapseProps> & {
  Panel: FC<CollapsePanelProps>;
};
