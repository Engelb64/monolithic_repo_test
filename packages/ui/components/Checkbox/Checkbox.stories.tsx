import { useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { Checkbox, type CheckboxProps } from "./index";

export default {
  title: "Components/Checkbox",
  component: Checkbox,
  tags: ["autodocs"],
  argTypes: {
    label: {
      control: "text",
    },
    disabled: {
      control: {
        type: "boolean",
      },
    },
    checked: {
      options: [true, false, "indeterminate"],
      control: {
        type: "select",
      },
    },
  },
} satisfies Meta<typeof Checkbox>;

type Story = StoryObj<CheckboxProps>;

export const Default: Story = {
  args: {
    label: "Label",
    disabled: false,
  },
};

export const NoLabel: Story = {
  args: {
    label: "",
    disabled: false,
  },
};

const CheckboxGroup = () => {
  const [parentChecked, setParentChecked] = useState<true | false | "indeterminate">(false);
  const [childCheckboxes, setChildCheckboxes] = useState({
    checkbox1: false,
    checkbox2: false,
    checkbox3: false,
  });

  useEffect(() => {
    const allChecked = Object.values(childCheckboxes).every(Boolean);
    const someChecked = Object.values(childCheckboxes).some(Boolean);
    if (allChecked) {
      setParentChecked(true);
    } else if (someChecked) {
      setParentChecked("indeterminate");
    } else {
      setParentChecked(false);
    }
  }, [childCheckboxes]);

  const handleParentChange = () => {
    const newState = parentChecked !== true;
    setParentChecked(!!newState);
    setChildCheckboxes({
      checkbox1: newState,
      checkbox2: newState,
      checkbox3: newState,
    });
  };

  const handleChildChange = (name) => (checked) => {
    setChildCheckboxes((prevState) => ({
      ...prevState,
      [name]: checked,
    }));
  };

  return (
    <div>
      <Checkbox
        label="Parent Checkbox"
        checked={parentChecked}
        onCheckedChange={handleParentChange}
      />
      <div className="m-2 space-y-2 pl-6">
        <Checkbox
          label="Child Checkbox 1"
          checked={childCheckboxes.checkbox1}
          onCheckedChange={handleChildChange("checkbox1")}
        />
        <Checkbox
          label="Child Checkbox 2"
          checked={childCheckboxes.checkbox2}
          onCheckedChange={handleChildChange("checkbox2")}
        />
        <Checkbox
          label="Child Checkbox 3"
          checked={childCheckboxes.checkbox3}
          onCheckedChange={handleChildChange("checkbox3")}
        />
      </div>
    </div>
  );
};

export const WithCheckboxGroup: Story = {
  render: () => <CheckboxGroup />,
};
