import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import moment from "moment-timezone";
import { MemoryRouter, Route } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import ReceiptsBinPanel from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_RECEIPTS_BIN } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import {
  MYCARD,
  MYCARD_EXPENSE_DETAILS,
  MYCARD_EXPENSES,
  MYCARD_OVERVIEW,
} from "../../../utils/routes";

const mockCache = new InMemoryCache();

const authUserMock = {
  roles: [RoleCode.SP, RoleCode.FM],
};

const apolloMocks = [
  {
    request: {
      query: GET_RECEIPTS_BIN,
      variables: { delegateOf: undefined },
    },
    result: {
      data: {
        receipts: [
          {
            fileID: "1",
            URI: "foo.png",
            hdResThumbURI: "foox2.png",
            type: "image/png",
            uploadDate: moment().toISOString(),
            __typename: "Receipt",
          },
        ],
        __typename: "Receipts",
      },
    },
  },
  {
    request: {
      query: GET_RECEIPTS_BIN,
      variables: { delegateOf: "46" },
    },
    result: {
      data: {
        receipts: [
          {
            fileID: "2",
            URI: "foo.png",
            hdResThumbURI: "foox2.png",
            type: "image/png",
            uploadDate: moment().toISOString(),
            __typename: "Receipt",
          },
        ],
        __typename: "Receipts",
      },
    },
  },
];

jest.mock("../../../services/rest/api", () => ({
  uploadReceipt: () => Promise.resolve({ fileID: "xyz", URI: "bar.png" }),
  deleteReceipt: () => Promise.resolve({ fileID: "xyz", URI: "bar.png" }),
  getUriWithCorsProxy: () => {},
}));

const TestComponent = ({ mocks, path = "/", authUser = authUserMock }) => (
  <MemoryRouter initialEntries={[path]}>
    <MockedProvider
      mocks={mocks}
      cache={mockCache}
      addTypename
      resolvers={localResolvers.resolvers}
    >
      <Route path={path}>
        <AuthUserContext.Provider value={authUser}>
          <div id="affix-receipt-bin-panel" />
          <ReceiptsBinPanel />
        </AuthUserContext.Provider>
      </Route>
    </MockedProvider>
  </MemoryRouter>
);

// Setup function to prepare the test environment
const setupTest = (delegateUser = null, path = "/") => {
  localResolvers.data.delegateUser = delegateUser;
  localResolvers.data.showReceiptsBinPanel.visible = true;
  mockCache.writeData({ data: localResolvers.data });

  return render(<TestComponent mocks={apolloMocks} path={path} />);
};

describe("Receipts bin panel component", () => {
  beforeEach(() => {
    mockCache.reset();
  });

  it("should render the receipts bin panel for default user", async () => {
    setupTest();

    expect(screen.getByText("Receipts")).toBeInTheDocument();
  });

  it.each([[MYCARD], [MYCARD_EXPENSES], [MYCARD_EXPENSE_DETAILS], [MYCARD_OVERVIEW]])(
    "should render the receipts bin panel for a delegatee if on %s page",
    async (path) => {
      const delegateUser = {
        ID: "46",
        firstName: "Bernie",
        lastName: "Sanders",
        fullName: "Bernie Sanders",
        avatarURI: null,
        avatarBackgroundColor: null,
        __typename: "Delegate",
      };
      await setupTest(delegateUser, path);

      expect(await screen.findByText("Bernie Sanders's Receipts")).toBeInTheDocument();
      expect(await screen.findByTestId("bin-receipt-image-2")).toBeInTheDocument();
    },
  );

  it("should render the receipts bin panel for default user if not on any mycard page", async () => {
    const delegateUser = {
      ID: "46",
      firstName: "Bernie",
      lastName: "Sanders",
      fullName: "Bernie Sanders",
      avatarURI: null,
      __typename: "Delegate",
    };
    await setupTest(delegateUser);

    expect(await screen.findByText("Receipts")).toBeInTheDocument();
    expect(screen.getByTestId("bin-receipt-image-1")).toBeInTheDocument();
  });

  it("should delete file from receipts bin panel", async () => {
    setupTest();

    expect(await screen.findByText("Receipts")).toBeInTheDocument();
    expect(screen.getAllByTestId("receipt-img-skeleton")).toHaveLength(1);

    // Delete file
    fireEvent.click(screen.getByTestId("delete-receipt-button"));

    const removeButton = await screen.findByText("Remove");
    expect(removeButton).toBeInTheDocument();

    // Click remove confirm button
    fireEvent.click(removeButton);

    const noReceiptsAdded = await screen.findByText("No receipts added");
    expect(noReceiptsAdded).toBeInTheDocument();
  });

  it("should upload file to receipts bin panel", async () => {
    setupTest();

    expect(await screen.findByText("Receipts")).toBeInTheDocument();
    expect(await screen.findAllByTestId("receipt-img-skeleton")).toHaveLength(1);

    // Drop file
    // Create file to drop
    const file = new File(["(⌐□_□)"], "bar.png", { type: "image/png" });

    // Get drop zone and add files property
    const fileDropzone = screen.getByTestId("drop-zone");
    Object.defineProperty(fileDropzone, "files", { value: [file] });

    fireEvent.drop(fileDropzone);

    await waitFor(() => {
      expect(screen.getAllByTestId("receipt-img-skeleton")).toHaveLength(2);
    });
  });
});
