import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { CardFormat, CardType } from "../../../common/types";
import { wrapRequest } from "../../../services/rest/utils";
import ApplyTemplateModal from "../ApplyTemplate/ApplyTemplateModal";

beforeAll(() => {
  if (!document.getSelection) {
    document.getSelection = () =>
      ({
        removeAllRanges: jest.fn(),
        addRange: jest.fn(),
        anchorNode: null,
        anchorOffset: 0,
        focusNode: null,
        focusOffset: 0,
        isCollapsed: true,
        type: "None",
        getRangeAt: jest.fn(),
        rangeCount: 0,
      }) as unknown as Selection;
  }

  if (!document.createRange) {
    document.createRange = () =>
      ({
        setStart: jest.fn(),
        setEnd: jest.fn(),
        cloneRange: jest.fn(() => ({
          setStart: jest.fn(),
          setEnd: jest.fn(),
          cloneRange: jest.fn(),
          getBoundingClientRect: () =>
            ({
              x: 0,
              y: 0,
              width: 0,
              height: 0,
              bottom: 0,
              left: 0,
              right: 0,
              top: 0,
              toJSON: jest.fn(),
            }) as unknown as DOMRect,
          getClientRects: () =>
            ({
              length: 0,
              item: () => null,
              [Symbol.iterator]: jest.fn(),
            }) as unknown as DOMRectList,
        })),
        getBoundingClientRect: () =>
          ({
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            bottom: 0,
            left: 0,
            right: 0,
            top: 0,
            toJSON: jest.fn(),
          }) as unknown as DOMRect,
        getClientRects: () =>
          ({
            length: 0,
            item: () => null,
            [Symbol.iterator]: jest.fn(),
          }) as unknown as DOMRectList,
        commonAncestorContainer: document.body,
      }) as unknown as Range;
  }
});

jest.mock("../../../services/rest/api", () => ({
  graphqlResolvers: {
    getData: jest.fn(() => ({})),
    data: {},
  },
  logout: jest.fn(),
  fetchWithToken: jest.fn(() => Promise.resolve({})),
  getUriWithCorsProxy: jest.fn(() => "mocked-url"),
}));

type MockedWrapRequestResponse =
  | { ID: string; isDefault: boolean; name: string; type: "customCycle" | "singleTransaction" }[]
  | { name: string; rules: unknown[] }
  | { success: boolean };

jest.mock("../../../services/rest/utils", () => ({
  ...(jest.requireActual("../../../services/rest/utils") as object),
  wrapRequest: jest.fn(async ({ url }): Promise<MockedWrapRequestResponse> => {
    if ((url as string).includes("/card-templates/v3.0/dropdown-list")) {
      return [
        {
          ID: "1",
          name: "Template A",
          isDefault: true,
          cardBehavior: "customCycle",
        },
        {
          ID: "2",
          name: "Template B",
          isDefault: false,
          cardBehavior: "singleTransaction",
        },
      ] as unknown as MockedWrapRequestResponse;
    }
    if ((url as string).includes("/card-templates/v3.0/1")) {
      return {
        name: "Template A",
        rules: [{ enabled: true }],
      } as MockedWrapRequestResponse;
    }
    if ((url as string).includes("/cards/v3.0/template/bulk")) {
      return { success: true } as MockedWrapRequestResponse;
    }
    return [
      { ID: "1", name: "Template A", isDefault: true, type: "customCycle" },
    ] as MockedWrapRequestResponse;
  }),
}));

jest.mock("@core/ui", () => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const actual = jest.requireActual("@core/ui");

  // eslint-disable-next-line @typescript-eslint/no-unsafe-return
  return {
    ...actual,
    Dropdown: ({
      onChange,
      options,
    }: {
      onChange: (option: { label: string; value: string } | undefined) => void;
      options: { label: string; value: string }[];
    }) => {
      const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const selectedOption = options.find((option) => option.value === event.target.value);
        onChange(selectedOption);
      };

      return (
        <select data-testid="mock-dropdown" onChange={handleChange} aria-label="mocked-dropdown">
          <option hidden>Choose template</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    },
  };
});

beforeAll(() => {
  if (!document.body.insertAdjacentElement) {
    document.body.insertAdjacentElement = jest.fn();
  }
});

const queryClient = new QueryClient();
const card: CardType[] = [
  {
    ID: "c123e4567-e89b-12d3-a456-426614174000",
    balance: 1500,
    cardFormat: "virtual" as CardFormat,
    cardProgramInstanceID: "prog-9876",
    cardholder: {
      firstName: "John",
      lastName: "Doe",
      ID: "",
      billingAddress: {
        address: "",
        city: "",
        country: "",
        postalCode: "",
        state: "",
        address2: undefined,
        isChanged: undefined,
        isVerified: undefined,
        timestamp: undefined,
      },
      defaultCostCenter: {
        ID: "",
        name: "",
      },
      fraudEnrolled: false,
      fullName: "",
      roles: [],
    },
    cardholderID: "ch-1234",
    expirationYYMM: "2506",
    firstName: "John",
    last4: "1234",
    lastName: "Doe",
    isAdminLocked: false,
    limit: 2000,
    orgID: "org-9999",
    statusCode: "Inactive",
    type: "credit",
    cardBehavior: "customCycle",
    isActive: true,
    cardInfo: {
      ID: "",
      activeState: false,
      canUnlock: false,
      isClosed: false,
      isLocked: false,
      isRequested: false,
      hasReissued: undefined,
      reissuedReason: undefined,
    },
    isProvisioning: false,
  },
];

describe("ApplyTemplateModal", () => {
  it("initial render: shows title and 'Choose template' text", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ApplyTemplateModal onCancel={jest.fn()} cards={card} />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Apply template")).toBeInTheDocument();

    expect(screen.getByText("Choose template")).toBeInTheDocument();

    const continueBtn = screen.getByRole("button", { name: /continue/i });
    expect(continueBtn).toBeInTheDocument();
  });

  it("see the second modal when you click 'continue'", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ApplyTemplateModal onCancel={jest.fn()} cards={card} />
      </QueryClientProvider>,
    );

    await screen.findByText("Template A");
    const dropdown = await screen.findByTestId("mock-dropdown");
    await userEvent.selectOptions(dropdown, "1");

    await userEvent.click(screen.getByRole("button", { name: /continue/i }));

    expect(
      await screen.findByText(
        /The following controls will replace the card controls of the selected cards\./i,
      ),
    ).toBeInTheDocument();
  });

  it("calls onCancel when clicking Cancel", async () => {
    const onCancel = jest.fn();
    render(
      <QueryClientProvider client={queryClient}>
        <ApplyTemplateModal onCancel={onCancel} cards={[]} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalled();
  });

  it("fires wrapRequest when clicking 'Apply template'", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ApplyTemplateModal onCancel={jest.fn()} cards={card} />
      </QueryClientProvider>,
    );

    await screen.findByText("Template A");
    const dropdown = await screen.findByTestId("mock-dropdown");
    await userEvent.selectOptions(dropdown, "1");

    await userEvent.click(screen.getByRole("button", { name: /continue/i }));

    expect(
      await screen.findByText(
        /The following controls will replace the card controls of the selected cards\./i,
      ),
    ).toBeInTheDocument();
    await screen.findByRole("button", { name: /apply template/i });
    await userEvent.click(screen.getByRole("button", { name: /apply template/i }));

    expect(wrapRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "/cards/v3.0/template/bulk",
        method: "POST",
        data: {
          templateID: "1",
          cardIds: ["c123e4567-e89b-12d3-a456-426614174000"],
        },
      }),
    );
  });
});
