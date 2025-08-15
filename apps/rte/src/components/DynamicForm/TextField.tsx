import { Text } from "@core/ui";

const TextField = ({ field }) => {
  const { name } = field ?? {};

  return (
    <div className="pb-2">
      <Text variant="subtext">{name}</Text>
    </div>
  );
};

export default TextField;
