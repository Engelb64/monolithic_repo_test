import { Button, Icon, Text } from "@core/ui";

const DisplayNoItems = () => {
  return (
    <div className="flex flex-row items-center justify-between rounded-lg border border-solid border-primary-400 bg-primary-200 p-3">
      <div className="flex flex-row">
        <Icon
          className="items-start"
          background="transparent"
          name="Sparkles"
          color="primary-400"
        />
        <div className="flex flex-col">
          <Text className="leading-6">Get started with setting up your first template</Text>
          <Text color="text-500" variant="medium" className="font-[350]">
            Use a template to easily assign a card with the controls you’ve set at the point of
            issuance.
          </Text>
        </div>
      </div>
      <Button text="Set up" variant="ghost" color="primary-500" className="" />
    </div>
  );
};

export default DisplayNoItems;
