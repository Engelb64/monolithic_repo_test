import {
  ConditionalFormInputWrapper,
  type ConditionalFormInputWrapperProps,
} from "./ConditionalFormInputWrapper";

export type FormInputWrapperProps = Omit<ConditionalFormInputWrapperProps, "condition">;

export const FormInputWrapper = ({
  children,
  title,
  subtitle,
  iconName,
}: FormInputWrapperProps) => {
  return (
    <ConditionalFormInputWrapper condition title={title} subtitle={subtitle} iconName={iconName}>
      {children}
    </ConditionalFormInputWrapper>
  );
};
