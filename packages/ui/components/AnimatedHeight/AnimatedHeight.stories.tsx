import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { Button } from "../Button";
import { Dropdown, type DropdownOption } from "../Dropdown";
import { AnimatedHeight, type AnimatedHeightProps } from "./index";

const meta: Meta<typeof AnimatedHeight> = {
  title: "Components/AnimatedHeight",
  component: AnimatedHeight,
  tags: ["autodocs"],
  argTypes: {
    duration: {
      control: "number",
      description: "Animation duration in milliseconds.",
    },
    easing: {
      control: "text",
      description: "Easing function used in CSS transition.",
    },
    overflow: {
      control: { type: "radio", options: ["hidden", "visible"] },
      description: "CSS overflow property of the container.",
    },
  },
};
export default meta;

export type AnimatedHeightStoryArgs = Pick<
  AnimatedHeightProps,
  "duration" | "easing" | "overflow" | "height"
>;

type Story = StoryObj<typeof AnimatedHeight>;

const allOptions: DropdownOption<string>[] = Array.from({ length: 50 }, (_, i) => ({
  value: `value-${i + 1}`,
  label: `Option ${i + 1}`,
}));

const ToggleHeightComponent = (args: AnimatedHeightStoryArgs) => {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <>
      <Button
        className="mb-4 rounded bg-blue-500 px-4 py-2 text-white"
        onClick={() => setIsExpanded((prev) => !prev)}
        text={isExpanded ? "Collapse" : "Expand"}
      />
      <AnimatedHeight {...args} isExpanded={isExpanded}>
        <div className="rounded border border-solid border-neutrals-300 bg-neutrals-100 p-4">
          Content that expands and collapses smoothly.
        </div>
      </AnimatedHeight>
    </>
  );
};

export const ToggleHeight: Story = {
  render: (args) => <ToggleHeightComponent {...args} />,
  args: {
    duration: 500,
    easing: "ease-out",
    overflow: "hidden",
  },
};

const DynamicContentComponent = (args: AnimatedHeightStoryArgs) => {
  const [items, setItems] = useState([1, 2, 3]);
  const addItem = () => setItems((prev) => [...prev, prev.length + 1]);
  const removeItem = () => setItems((prev) => prev.slice(0, -1));

  return (
    <div>
      <Button
        className="mb-2 mr-2 rounded bg-green-500 px-4 py-2 text-white"
        variant="secondary"
        onClick={addItem}
        text="Add Item"
      />
      <Button
        className="mb-2 rounded bg-red-500 px-4 py-2 text-white"
        variant="destructive"
        onClick={removeItem}
        text="Remove Item"
      />
      <AnimatedHeight {...args} isExpanded>
        <div className="rounded border border-solid border-neutrals-300 bg-neutrals-100 p-4">
          <ul className="rounded-sm  p-4">
            {items.map((item) => (
              <li key={item} className="py-1">
                Item {item}
              </li>
            ))}
          </ul>
        </div>
      </AnimatedHeight>
    </div>
  );
};

export const DynamicContent: Story = {
  render: (args) => <DynamicContentComponent {...args} />,
  args: {
    duration: 500,
    easing: "ease-in-out",
    overflow: "hidden",
  },
};

const NestedAnimatedHeightComponent = (args: AnimatedHeightStoryArgs) => {
  const [isParentExpanded, setIsParentExpanded] = useState(false);
  const [isChildExpanded, setIsChildExpanded] = useState(false);

  const handleToggleParent = () => {
    setIsParentExpanded((prev) => !prev);
    if (isParentExpanded) setIsChildExpanded(false);
  };

  return (
    <div>
      <Button
        className="mb-4 rounded bg-blue-500 px-4 py-2 text-white"
        onClick={handleToggleParent}
        text={isParentExpanded ? "Collapse Parent" : "Expand Parent"}
      />

      <AnimatedHeight {...args} isExpanded={isParentExpanded}>
        <div className=" rounded border border-solid border-neutrals-300 bg-neutrals-100 p-4">
          <div className="flex flex-row items-center justify-center gap-10">
            Parent container content.
            <Button
              className="mb-4 mt-2 rounded bg-green-500 px-4 py-2 text-white"
              onClick={() => setIsChildExpanded((prev) => !prev)}
              variant="subtle"
              text={isChildExpanded ? "Collapse Child" : "Expand Child"}
            />
          </div>

          <AnimatedHeight {...args} isExpanded={isChildExpanded}>
            <div className="rounded border border-solid border-neutrals-500 bg-neutrals-300 p-4">
              Child container content.
            </div>
          </AnimatedHeight>
        </div>
      </AnimatedHeight>
    </div>
  );
};

export const NestedAnimatedHeight: Story = {
  render: (args) => <NestedAnimatedHeightComponent {...args} />,
  args: {
    duration: 500,
    easing: "ease-out",
    overflow: "hidden",
  },
};

const DropdownInAnimatedHeightComponent = (args: AnimatedHeightStoryArgs) => {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <>
      <button
        className="mb-4 rounded bg-blue-500 px-4 py-2 text-white"
        onClick={() => setIsExpanded((prev) => !prev)}
      >
        {isExpanded ? "Collapse Dropdown" : "Expand Dropdown"}
      </button>
      <AnimatedHeight {...args} isExpanded={isExpanded}>
        <div className="rounded border border-solid border-neutrals-300 bg-neutrals-100 p-4">
          <Dropdown {...args} options={allOptions} />
        </div>
      </AnimatedHeight>
    </>
  );
};

export const DropdownInAnimatedHeight: Story = {
  render: (args) => <DropdownInAnimatedHeightComponent {...args} />,
  args: {
    duration: 500,
    easing: "ease-out",
    overflow: "hidden",
  },
};
