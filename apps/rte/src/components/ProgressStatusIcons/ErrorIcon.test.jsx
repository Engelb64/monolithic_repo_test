import React from "react";
import { render, screen } from "@testing-library/react";

import ErrorIcon from "./ErrorIcon";

describe("ErrorIcon", () => {
  it("renders without crashing", () => {
    render(<ErrorIcon message="Test error message" />);
    expect(screen.getByLabelText("icon: exclamation-circle")).toBeInTheDocument();
  });
});
