import { Text } from "@core/ui";

export const Label = ({
  text,
  htmlFor,
  required = false,
}: {
  required: boolean;
  text: string;
  htmlFor?: string;
}) => (
  <label htmlFor={htmlFor} className="flex items-start">
    <Text variant="subtext" weight="bold" color="text-500">
      {text}
    </Text>
    {required && (
      <Text variant="subtext" weight="bold" color="text-500">
        *
      </Text>
    )}
  </label>
);
