import type { HTMLAttributes } from "react";
import type { Meta } from "@storybook/react";
import { fn } from "@storybook/test";

import { Carousel, type CarouselProps } from ".";
import { Button } from "../Button";

export default {
  title: "Components/Carousel",
  component: Carousel,
  tags: ["autodocs"],
  argTypes: {
    buttonVariant: {
      options: ["primary", "secondary", "ghost", "link", "destructive", "subtle"],
      control: {
        type: "select",
      },
    },
    orientation: {
      options: ["vertical", "horizontal"],
      control: {
        type: "select",
      },
    },
    loop: {
      control: {
        type: "boolean",
      },
    },
  },
} satisfies Meta<typeof Carousel>;
const tableStyles = "border-solid border-neutrals-700 bg-red-50 p-4";

const children = [
  <img src="https://images.dog.ceo/breeds/redbone/n02090379_4334.jpg" alt="pupper" key="1" />,
  "Hello",
  <table className="border-collapse  border-solid border-neutrals-700 p-4" key="table">
    <tr>
      <h4 className="m-2">HTML table</h4>
    </tr>
    <tr className={tableStyles}>
      {["z", "y", "x"].map((val) => (
        <th key={val} className={tableStyles}>
          {val}
        </th>
      ))}
    </tr>
    <tr>
      {["a", "b", "c"].map((val) => (
        <th key={val} className={tableStyles}>
          {val}
        </th>
      ))}
    </tr>
  </table>,
  <Button onClick={() => {}} key="btn" text="Learn More" variant="secondary" />,
];
const caption = [
  "Slide with an image",
  "Slide with string",
  "Slide with HTML",
  "Slide with JSX component",
];

export const Default = (args: CarouselProps & HTMLAttributes<HTMLDivElement>) => (
  <Carousel {...args} />
);
Default.args = {
  wrapperClassName: "w-full max-w-xs mx-auto",
  children,
  orientation: "horizontal",
  onChange: fn(),
};

export const LoopsThrough = (args: CarouselProps & HTMLAttributes<HTMLDivElement>) => (
  <Carousel {...args} />
);
LoopsThrough.args = {
  children,
  opts: {
    loop: true,
  },
  wrapperClassName: "w-full max-w-xs mx-auto",
  orientation: "horizontal",
  onChange: fn(),
};

export const WithCaptions = (args: CarouselProps & HTMLAttributes<HTMLDivElement>) => (
  <Carousel {...args} />
);
WithCaptions.args = {
  caption,
  children,
  orientation: "horizontal",
  wrapperClassName: "w-full max-w-xs mx-auto",
  onChange: fn(),
};

export const Vertical = (args: CarouselProps & HTMLAttributes<HTMLDivElement>) => (
  <Carousel {...args} />
);
Vertical.args = {
  wrapperClassName: "w-full max-w-xs mx-auto mt-10 mx-auto",
  children,
  orientation: "vertical",
  onChange: fn(),
  opts: {
    loop: true,
  },
};
