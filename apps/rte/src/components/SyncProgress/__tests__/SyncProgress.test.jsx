import { fireEvent, render } from "@testing-library/react";

import SyncProgress from "../index";

describe("SyncProgress", () => {
  it("should use message input as label for progress bar", () => {
    const msg = "Test sync";
    const { getByText } = render(<SyncProgress message={msg} />);
    const msgLabel = getByText(msg);
    expect(msgLabel).toBeInTheDocument();
    expect(msgLabel.htmlFor).toBe("sync-progress");
  });

  it("should display progressText if provided", () => {
    const progressText = "5/72 thingies";
    const { getByText } = render(<SyncProgress progressText={progressText} />);
    expect(getByText(progressText)).toBeInTheDocument();
  });

  it("should NOT display a View Details button if no onViewDetails function is provided", () => {
    const { queryByText } = render(<SyncProgress />);
    const viewDetailsBtn = queryByText(/View details/i);
    expect(viewDetailsBtn).not.toBeInTheDocument();
  });

  it("should display a View Details button if a onViewDetails function is provided", () => {
    const { queryByText } = render(<SyncProgress onViewDetails={() => {}} />);
    const viewDetailsBtn = queryByText(/View details/i);
    expect(viewDetailsBtn).toBeInTheDocument();
  });

  it("should call the provided onViewDetails function when View Details button is clicked", () => {
    const onViewDetails = jest.fn();
    const { queryByText } = render(<SyncProgress onViewDetails={onViewDetails} />);
    const viewDetailsBtn = queryByText(/View details/i);
    fireEvent.click(viewDetailsBtn);
    expect(onViewDetails).toHaveBeenCalled();
  });

  it("should visually show progress", () => {
    const { container } = render(<SyncProgress percent={30} />);
    const progressBar = container.querySelector(".ant-progress-bg");
    expect(progressBar).toHaveStyle("width:30%");
  });
});
