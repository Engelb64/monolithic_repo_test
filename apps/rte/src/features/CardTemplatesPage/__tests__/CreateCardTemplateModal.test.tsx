import { fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { useFlag } from "@core/feature-flags/clients";

import { showErrorToast, showLoadingToast, showSuccessToast } from "../../../components/Toast";
import { createCardTemplate } from "../../../services/rest/cardTemplates/api";
import CreateCardTemplateModal from "../CreateCardTemplate/CreateCardTemplateModal";

jest.mock("../../../services/rest/cardTemplates/api", () => ({
  createCardTemplate: jest.fn(),
}));

jest.mock("../../../components/Toast", () => ({
  showSuccessToast: jest.fn(),
  showErrorToast: jest.fn(),
  showLoadingToast: jest.fn(),
}));

jest.mock("@core/feature-flags/clients", () => ({
  useFlag: jest.fn(),
}));

jest.mock("sonner", () => ({
  toast: {
    dismiss: jest.fn(),
  },
}));

const closeModalMock = jest.fn();

const merchantRulesStepText =
  "Block or set a limit for merchant categories, identified by a merchant category code (MCC). If there are multiple rules set, the most restrictive limit will be enforced.";

const TestComponent = ({
  isOpen = true,
  hasSingleUseFlag = false,
}: {
  hasSingleUseFlag?: boolean;
  isOpen?: boolean;
}) => {
  (useFlag as jest.Mock).mockReturnValue(hasSingleUseFlag);
  return (
    <MemoryRouter>
      <CreateCardTemplateModal isOpen={isOpen} closeModal={closeModalMock} />
    </MemoryRouter>
  );
};

describe("CreateCardTemplateModal", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should not render modal if isOpen=false", () => {
    const { queryByText } = render(<TestComponent isOpen={false} />);
    expect(queryByText("Create Card Template")).not.toBeInTheDocument();
  });

  it("should render the first step (Card type) when open", () => {
    const { getByText } = render(<TestComponent isOpen />);
    expect(getByText("Create Card Template")).toBeInTheDocument();
    expect(getByText("What type of card are you creating this template for?")).toBeInTheDocument();
    expect(getByText("Physical and Virtual Cards")).toBeInTheDocument();
  });

  it("should render single-purchase card option if feature flag is on", () => {
    const { getByText } = render(<TestComponent isOpen hasSingleUseFlag />);
    expect(getByText("Single Purchase Virtual Cards")).toBeInTheDocument();
  });

  it("should not move to Merchant Rules step if required fields on Card Controls step are missing (template name)", async () => {
    const { getByText, queryByText } = render(<TestComponent isOpen />);
    fireEvent.click(getByText("Physical and Virtual Cards"));
    fireEvent.click(getByText("Continue"));
    expect(queryByText(merchantRulesStepText)).not.toBeInTheDocument();
  });

  it("should proceed to Merchant Rules (step 2) if required fields are filled in Card Controls step", async () => {
    const { getByText, getByPlaceholderText, findByText } = render(<TestComponent isOpen />);
    fireEvent.click(getByText("Physical and Virtual Cards"));
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "My Test Template" },
    });
    fireEvent.change(
      getByText("Total card limit *")?.closest("div")?.querySelector("input") as Element,
      {
        target: { value: "200" },
      },
    );
    fireEvent.click(getByText("Continue"));
    expect(await findByText(merchantRulesStepText)).toBeInTheDocument();
  });

  it("should show discard changes modal if user clicks close button on top", async () => {
    const { getByText, findByText } = render(<TestComponent isOpen />);
    const closeButton = getByText("Exit").closest("button");
    fireEvent.click(closeButton!);
    expect(await findByText("Are you sure?")).toBeInTheDocument();
    fireEvent.click(getByText("Discard changes"));
    expect(closeModalMock).toHaveBeenCalled();
  });

  it("should show empty controls modal if user tries to create a template with no merchant rules", async () => {
    const { getByText, findByText, getByPlaceholderText } = render(<TestComponent isOpen />);
    fireEvent.click(getByText("Physical and Virtual Cards"));
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "My Template" },
    });
    fireEvent.change(
      getByText("Total card limit *")?.closest("div")?.querySelector("input") as Element,
      {
        target: { value: "200" },
      },
    );
    fireEvent.click(getByText("Continue"));
    fireEvent.click(getByText("Create template"));
    expect(
      await findByText(
        "You have not filled out any controls on this template. Do you want to proceed?",
      ),
    ).toBeInTheDocument();
  });

  it("should create template after confirming empty controls modal", async () => {
    (createCardTemplate as jest.Mock).mockResolvedValue({ ID: "mocked-template-id" });
    const { getByText, findByText, getByPlaceholderText, getByTestId } = render(
      <TestComponent isOpen />,
    );
    fireEvent.click(getByText("Physical and Virtual Cards"));
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "My Template" },
    });
    fireEvent.change(
      getByText("Total card limit *")?.closest("div")?.querySelector("input") as Element,
      {
        target: { value: "200" },
      },
    );
    fireEvent.click(getByText("Continue"));
    fireEvent.click(getByTestId("merchant-rules-switch"));
    fireEvent.click(getByText("Create template"));
    fireEvent.click(await findByText("Create"));
    await waitFor(() => {
      expect(createCardTemplate).toHaveBeenCalled();
      expect(showLoadingToast).toHaveBeenCalledWith("Creating card template");
      expect(showSuccessToast).toHaveBeenCalledWith("Card template created", "success-500");
      expect(closeModalMock).toHaveBeenCalled();
    });
  });

  it("should show an error toast if create template fails", async () => {
    (createCardTemplate as jest.Mock).mockRejectedValue(new Error("Error creating template"));
    const { getByText, findByText, getByPlaceholderText, getByTestId } = render(
      <TestComponent isOpen />,
    );
    fireEvent.click(getByText("Physical and Virtual Cards"));
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "My Template" },
    });
    fireEvent.change(
      getByText("Total card limit *")?.closest("div")?.querySelector("input") as Element,
      {
        target: { value: "200" },
      },
    );
    fireEvent.click(getByText("Continue"));
    fireEvent.click(getByTestId("merchant-rules-switch"));
    fireEvent.click(getByText("Create template"));
    fireEvent.click(await findByText("Create"));
    await waitFor(() => {
      expect(showErrorToast).toHaveBeenCalledWith(
        "Error creating the template. Please try again later",
      );
    });
  });

  it("should hide frequency controls if 'Reset frequency' switch is turned off for customCycle cards", async () => {
    const { getByText, getByPlaceholderText, queryByText } = render(<TestComponent isOpen />);
    fireEvent.click(getByText("Physical and Virtual Cards"));
    const resetFrequencySwitch = getByText("Reset frequency")
      .closest("div")
      ?.querySelector("button");
    fireEvent.click(resetFrequencySwitch!);
    expect(queryByText("Frequency *")).not.toBeInTheDocument();
    expect(queryByText("Day of the month *")).not.toBeInTheDocument();
    expect(queryByText("Day of the week *")).not.toBeInTheDocument();
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "No Frequency Template" },
    });
    fireEvent.click(getByText("Continue"));
    expect(getByText(merchantRulesStepText)).toBeInTheDocument();
  });

  it("should toggle card limit fields when 'Card limit' switch is turned off for customCycle cards", async () => {
    const { getByText, queryByText, getByPlaceholderText } = render(<TestComponent isOpen />);
    fireEvent.click(getByText("Physical and Virtual Cards"));
    const cardLimitSwitch = getByText("Card limit").closest("div")?.querySelector("button");
    fireEvent.click(cardLimitSwitch!);
    expect(queryByText("Total card limit *")).not.toBeInTheDocument();
    expect(queryByText("Max daily limit")).not.toBeInTheDocument();
    expect(queryByText("Single transaction limit")).not.toBeInTheDocument();
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "No Limits Template" },
    });
    fireEvent.click(getByText("Continue"));
    expect(getByText(merchantRulesStepText)).toBeInTheDocument();
  });

  it("should not show 'Reset frequency' section for single purchase cards", async () => {
    const { getByText, queryByText } = render(<TestComponent isOpen hasSingleUseFlag />);
    fireEvent.click(getByText("Single Purchase Virtual Cards"));
    expect(queryByText("Reset frequency")).not.toBeInTheDocument();
    expect(queryByText("Frequency *")).not.toBeInTheDocument();
  });

  it("should show only total card limit for single-purchase card behavior", async () => {
    const { getByText, queryByText, getByPlaceholderText } = render(
      <TestComponent isOpen hasSingleUseFlag />,
    );
    fireEvent.click(getByText("Single Purchase Virtual Cards"));
    expect(getByText("Total card limit *")).toBeInTheDocument();
    expect(queryByText("Max daily limit")).not.toBeInTheDocument();
    expect(queryByText("Single transaction limit")).not.toBeInTheDocument();
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "Single Purchase Template" },
    });
    fireEvent.change(
      getByText("Total card limit *")?.closest("div")?.querySelector("input") as Element,
      {
        target: { value: "200" },
      },
    );
    fireEvent.click(getByText("Continue"));
    expect(getByText(merchantRulesStepText)).toBeInTheDocument();
  });

  it("should show day-of-month picker if Frequency is set to 'Monthly'", async () => {
    const { getByText, getByPlaceholderText } = render(<TestComponent isOpen />);
    fireEvent.click(getByText("Physical and Virtual Cards"));
    fireEvent.click(getByText("Monthly"));
    expect(getByText("Day of the month *")).toBeInTheDocument();
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "Frequency Switch Template" },
    });
    fireEvent.change(
      getByText("Total card limit *")?.closest("div")?.querySelector("input") as Element,
      {
        target: { value: "200" },
      },
    );
    fireEvent.click(getByText("Continue"));
    expect(getByText(merchantRulesStepText)).toBeInTheDocument();
  });

  it("should show error state if user does not fill 'Total card limit *' after toggling card limit on for single transaction", async () => {
    const { getByText, getByPlaceholderText, queryByText } = render(
      <TestComponent isOpen hasSingleUseFlag />,
    );
    fireEvent.click(getByText("Single Purchase Virtual Cards"));
    fireEvent.change(getByPlaceholderText("Template name"), {
      target: { value: "Missing Limit Template" },
    });
    fireEvent.click(getByText("Continue"));
    expect(queryByText(merchantRulesStepText)).not.toBeInTheDocument();
    expect(queryByText("Please enter an amount")).toBeInTheDocument();
  });
});
