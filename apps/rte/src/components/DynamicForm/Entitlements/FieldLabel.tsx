import { Label } from "@core/ui";

type FieldLabelProps = {
  title: string;
  disabled?: boolean;
  htmlFor?: string;
  required?: boolean;
};

const FieldLabel = ({ title, required, htmlFor, disabled }: FieldLabelProps) => {
  const baseClass = "m-0 !text-sm font-semibold";
  const disabledClass = disabled ? "text-[#6C7580]" : "";
  const requiredClass = required ? "tracking-[-0.0125rem] after:content-['*']" : "";

  return (
    <Label htmlFor={htmlFor} className={`${baseClass} ${disabledClass} ${requiredClass}`}>
      {title}
    </Label>
  );
};

export default FieldLabel;
