import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { wrapRequest } from "../../../services/rest/utils";
import { CardTemplatesPage } from "../CardTemplatesPage";

jest.mock("../../../services/rest/cardTemplates/cardTemplates", () => ({
  CardTemplatePaginationDtoSchema: {},
  handleDeleteAction: jest.fn(() => Promise.resolve()),
  handleSetDefaultAction: jest.fn(() => Promise.resolve()),
}));
jest.mock("../../../services/rest/utils", () => ({
  wrapRequest: jest.fn(() =>
    Promise.resolve({
      items: [
        { name: "Template 1", 0: { ID: "1", isDefault: false } },
        { name: "Template 2", 0: { ID: "2", isDefault: true } },
      ],
      pagination: {
        totalItems: 2,
        next: "http://example.com/?page=2",
        previous: null,
      },
    }),
  ),
}));

jest.mock("../../../components/PageTitle", () => ({ children }) => <div>{children}</div>);
jest.mock("../CardTemplatesList", () => () => <div>CardTemplatesList</div>);
jest.mock("../FilterBar", () => () => <div>FilterBar</div>);
jest.mock("../CardTemplateConfirmationModal", () => ({ type }: { type: string }) => (
  <div data-testid="confirmation-modal">{type}</div>
));
jest.mock(
  "../CreateCardTemplate/CreateCardTemplateModal",
  () =>
    ({ isOpen }: { isOpen: boolean }) =>
      isOpen ? <div data-testid="create-template-modal">Modal Open</div> : null,
);

const queryClient = new QueryClient();

const renderWithProviders = (ui: JSX.Element) =>
  render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);

describe("CardTemplatesPage", () => {
  it("renders the title and 'New Template' button", async () => {
    renderWithProviders(<CardTemplatesPage />);
    expect(screen.getByText(/Card Templates/i)).toBeInTheDocument();
    expect(screen.getByText(/New Template/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/CardTemplatesList|EmptyElement/i)).toBeInTheDocument();
    });
  });

  it("opens the creation modal when clicking on 'New Template'", async () => {
    renderWithProviders(<CardTemplatesPage />);
    fireEvent.click(screen.getByText(/New Template/i));
    expect(await screen.findByTestId("create-template-modal")).toBeInTheDocument();
  });

  it("displays the empty template when no data is present", async () => {
    (wrapRequest as jest.Mock).mockImplementationOnce(() => Promise.resolve({ items: [] }));
    renderWithProviders(<CardTemplatesPage />);
    await waitFor(() => {
      expect(
        screen.getByText(/Get started with setting up your first template/i),
      ).toBeInTheDocument();
    });
  });
});
