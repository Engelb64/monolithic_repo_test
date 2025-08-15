import { render } from "@testing-library/react";

import Section from "..";

describe("Section component", () => {
  it("matches the snapshot", () => {
    const { container } = render(<Section>Test</Section>);
    expect(container.firstChild).toMatchSnapshot();
  });

  it("should have bottom margin", () => {
    const { container } = render(<Section>Test</Section>);
    expect(container.firstChild).toHaveStyleRule("margin-bottom", "1.5rem");
  });
});
