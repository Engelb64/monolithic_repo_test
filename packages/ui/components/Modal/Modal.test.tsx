import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogTitle,
  DialogTrigger,
} from "@radix-ui/react-dialog";
import userEvent, { type UserEvent } from "@testing-library/user-event";

import { Button } from "../Button";
import { DialogFooter, DialogHeader } from "./dialog";
import { Modal } from "./index";

beforeAll(() => {
  const mockMutationObserver = vi.fn(() => ({
    observe: vi.fn(),
    disconnect: vi.fn(),
    takeRecords: vi.fn(),
  }));
  vi.stubGlobal("MutationObserver", mockMutationObserver);
  document.body.insertAdjacentElement = vi.fn();
  if (!document.getSelection) {
    Object.defineProperty(document, "getSelection", {
      value: vi.fn(() => {
        const mockSelection: Partial<Selection> = {
          rangeCount: 0,
          getRangeAt: vi.fn(),
          removeAllRanges: vi.fn(),
          addRange: vi.fn(),
        };
        return mockSelection as Selection;
      }),
      writable: true,
    });
  }
  if (!document.createRange) {
    document.createRange = vi.fn(() => {
      const range: Partial<Range> = {
        setStart: vi.fn(),
        setEnd: vi.fn(),
        collapse: vi.fn(),
        cloneRange: vi.fn(),
        commonAncestorContainer: document.body,
      };
      return range as Range;
    });
  }
});

describe("Modal Component", () => {
  const mockCloseModal = vi.fn();

  it("renders the modal with a title and subtitle", () => {
    render(
      <Modal open closeModal={mockCloseModal} title="Modal Title" subtitle="This is a subtitle" />,
    );
    const title = screen.getByText("Modal Title");
    const subtitle = screen.getByText("This is a subtitle");
    expect(title).toBeInTheDocument();
    expect(subtitle).toBeInTheDocument();
  });

  it("renders children content", () => {
    render(
      <Modal open closeModal={mockCloseModal}>
        <div>Child Content</div>
      </Modal>,
    );
    const childContent = screen.getByText("Child Content");
    expect(childContent).toBeInTheDocument();
  });

  it("renders the close button when `showCloseButton` is true", async () => {
    const user: UserEvent = userEvent.setup();
    render(<Modal open closeModal={mockCloseModal} showCloseButton />);

    const closeButton = screen.getByTestId("closeButton");
    expect(closeButton).toBeInTheDocument();
    await user.click(closeButton);
    expect(mockCloseModal).toHaveBeenCalled();
  });

  it("renders action buttons", () => {
    render(
      <Modal
        open
        closeModal={mockCloseModal}
        actionButtons={[
          <Button key="save" variant="primary" text="Save" />,
          <Button key="cancel" variant="secondary" text="Cancel" />,
        ]}
      />,
    );
    const saveButton = screen.getByText("Save");
    const cancelButton = screen.getByText("Cancel");
    expect(saveButton).toBeInTheDocument();
    expect(cancelButton).toBeInTheDocument();
  });

  it("renders the step indicator when steps are provided", () => {
    render(
      <Modal
        open
        closeModal={mockCloseModal}
        steps={["Step 1", "Step 2", "Step 3"]}
        currentStep={1}
      />,
    );

    const stepIndicator = screen.getByText("Step 2");
    expect(stepIndicator).toBeInTheDocument();
  });

  it("renders the leading icon in the correct position", () => {
    render(
      <Modal
        open
        closeModal={mockCloseModal}
        leadingIcon={<div data-testid="leading-icon">Icon</div>}
        iconPosition="center"
      />,
    );

    const leadingIcon = screen.getByTestId("leading-icon");
    expect(leadingIcon).toBeInTheDocument();
  });

  it("calls `closeModal` when the overlay is clicked", async () => {
    const user = userEvent.setup();
    render(<Modal open closeModal={mockCloseModal} closeOnClickOutside />);

    const overlay = screen.getByRole("dialog");
    expect(overlay).toBeInTheDocument();
    await user.click(overlay);
    expect(mockCloseModal).toHaveBeenCalled();
  });

  it("renders the modal with the correct width", () => {
    render(<Modal open closeModal={mockCloseModal} width="large" />);

    const modalContent = screen.getByRole("dialog");
    expect(modalContent).toHaveClass("max-w-[50rem]");
  });

  it("renders the modal with the correct height", () => {
    render(<Modal open closeModal={mockCloseModal} height="large" />);

    const modalContent = screen.getByRole("dialog");
    expect(modalContent).toHaveClass("min-h-[40rem]");
  });

  it("renders the warning message when provided", () => {
    render(<Modal open closeModal={mockCloseModal} warning="This is a warning!" />);

    const warningMessage = screen.getByTestId("warning");
    expect(warningMessage).toBeInTheDocument();
    expect(warningMessage).toHaveClass("border-accent-500 bg-accent-300");
  });

  it("renders the header close button when `showHeaderCloseButton` is true", async () => {
    const user: UserEvent = userEvent.setup();
    render(<Modal open closeModal={mockCloseModal} showHeaderCloseButton />);

    const headerCloseButton = screen.getByTestId("closeButtonHeader");
    expect(headerCloseButton).toBeInTheDocument();
    await user.click(headerCloseButton);
    expect(mockCloseModal).toHaveBeenCalled();
  });

  it("renders the modal with a title in horizontal layout", () => {
    render(<Modal open closeModal={mockCloseModal} title="Modal Title" layout="horizontal" />);
    const title = screen.getByText("Modal Title");
    expect(title).toBeInTheDocument();
  });

  it("renders children content in horizontal layout", () => {
    render(
      <Modal open closeModal={mockCloseModal} layout="horizontal">
        <div>Child Content</div>
      </Modal>,
    );
    const childContent = screen.getByText("Child Content");
    expect(childContent).toBeInTheDocument();
  });

  it("renders the close button when `showCloseButton` is true in horizontal layout", async () => {
    const user: UserEvent = userEvent.setup();
    render(<Modal open closeModal={mockCloseModal} showCloseButton layout="horizontal" />);

    const closeButton = screen.getByTestId("closeButton");
    expect(closeButton).toBeInTheDocument();
    await user.click(closeButton);
    expect(mockCloseModal).toHaveBeenCalled();
  });

  it("renders action buttons in horizontal layout", () => {
    render(
      <Modal
        open
        closeModal={mockCloseModal}
        actionButtons={[
          <Button key="save" variant="primary" text="Save" />,
          <Button key="cancel" variant="secondary" text="Cancel" />,
        ]}
        layout="horizontal"
      />,
    );
    const saveButton = screen.getByText("Save");
    const cancelButton = screen.getByText("Cancel");
    expect(saveButton).toBeInTheDocument();
    expect(cancelButton).toBeInTheDocument();
  });

  it("renders the step indicator when steps are provided in horizontal layout", () => {
    render(
      <Modal
        open
        closeModal={mockCloseModal}
        steps={["Step 1", "Step 2", "Step 3"]}
        currentStep={1}
        layout="horizontal"
      />,
    );

    const stepIndicator = screen.getByText("Step 2");
    expect(stepIndicator).toBeInTheDocument();
  });

  it("opens with DialogTrigger and closes with DialogClose, calling onOpenChange", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    render(
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent data-testid="dlg-body">
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Description</DialogDescription>
          <DialogClose aria-label="close">x</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByText("Open"));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId("dlg-body")).toBeInTheDocument();

    await user.click(screen.getByLabelText("close"));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.queryByTestId("dlg-body")).not.toBeInTheDocument();
  });

  it("DialogContent merges className and renders its Overlay", () => {
    render(
      <Dialog open>
        <DialogContent data-testid="dlg-content" className="mt-2">
          body
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId("dlg-content")).toHaveClass("mt-2");
  });

  it("DialogOverlay forwards className and ref", () => {
    const refs: HTMLElement[] = [];

    render(
      <Dialog open>
        <DialogOverlay ref={(el) => el && refs.push(el)} className="ring-0" data-testid="dlg-ov" />
        <DialogContent>body</DialogContent>
      </Dialog>,
    );

    const overlay = screen.getByTestId("dlg-ov");
    expect(overlay).toHaveClass("ring-0");
    expect(refs.at(-1)).toBe(overlay);
  });

  it("DialogHeader and DialogFooter merge className", () => {
    render(
      <DialogHeader data-testid="hdr" className="mt-2">
        Header
      </DialogHeader>,
    );
    expect(screen.getByTestId("hdr")).toHaveClass("mt-2");

    render(
      <DialogFooter data-testid="ftr" className="mt-2">
        Footer
      </DialogFooter>,
    );
    expect(screen.getByTestId("ftr")).toHaveClass("mt-2");
  });

  it("DialogTitle and DialogDescription forward refs", () => {
    const tRef: { current: HTMLHeadingElement | null } = { current: null };
    const dRef: { current: HTMLParagraphElement | null } = { current: null };

    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle ref={(el) => (tRef.current = el)}>Title</DialogTitle>
          <DialogDescription ref={(el) => (dRef.current = el)}>Description</DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    expect(tRef.current?.textContent).toBe("Title");
    expect(dRef.current?.textContent).toBe("Description");
  });

  it("displayNames are defined", () => {
    expect(typeof DialogOverlay.displayName).toBe("string");
    expect(typeof DialogContent.displayName).toBe("string");
  });
});
