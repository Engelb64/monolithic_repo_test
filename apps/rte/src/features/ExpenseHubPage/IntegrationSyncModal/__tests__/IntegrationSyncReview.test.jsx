import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { cloneDeep } from "lodash";
import moment from "moment-timezone";

import AuthUserContext from "../../../../common/contexts/AuthUserContext";
import localResolvers from "../../../../services/graphql/resolvers";
import IntegrationSyncReview from "../IntegrationSyncReview";

const authUserMock = {
  organization: { ID: "123", currencyCode: "USD" },
};

const TestComponent = ({ authUser = authUserMock, mocks = [], ...rest }) => (
  <MockedProvider mocks={mocks} resolvers={localResolvers.resolvers}>
    <AuthUserContext.Provider value={authUser}>
      <IntegrationSyncReview {...rest} />
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("IntegrationSyncReview", () => {
  const data = {
    erpChangeList: {
      total: 2000,
      changeSets: [],
    },
    postingDate: moment(),
    syncRange: [moment(), moment()],
  };
  it("should render", () => {
    const { getByText } = render(<TestComponent data={data} />);
    expect(getByText("Amount")).toBeInTheDocument();
    expect(getByText("Posting date")).toBeInTheDocument();
  });

  it("should use total from passed erpChangeList data", () => {
    const { getByLabelText } = render(<TestComponent data={data} />);
    const amount = getByLabelText("Amount");
    expect(amount.textContent.trim()).toBe("$20.00");
  });

  it("should calculate an amount of zero if no expenses passed", () => {
    const newData = cloneDeep(data);
    newData.erpChangeList.total = undefined;
    const { getByLabelText } = render(<TestComponent data={newData} />);
    const amount = getByLabelText("Amount");
    expect(amount.textContent.trim()).toBe("$0.00");
  });

  it("should mention erpType to make it clear where we are syncing", () => {
    const { getByText } = render(<TestComponent data={data} erpName="blamo" />);
    expect(getByText(/sync with Blamo/i)).toBeInTheDocument();
  });

  it("should use a passed onClose function", async () => {
    const onClose = jest.fn();
    const { getByText } = render(<TestComponent data={data} erpType="Blamo" onClose={onClose} />);
    const cancelBtn = getByText("Cancel");
    fireEvent.click(cancelBtn);
    await wait();
    expect(onClose).toHaveBeenCalled();
  });

  it("should use a passed previousStep function", async () => {
    const previousStep = jest.fn();
    const { getByText } = render(
      <TestComponent data={data} erpType="Blamo" previousStep={previousStep} />,
    );
    const previousBtn = getByText("Back");
    previousBtn.click();
    await wait();
    expect(previousStep).toHaveBeenCalled();
  });

  it("should use postingDate month as posting period", () => {
    const mockData = { ...data, postingDate: moment() };
    const { getByText } = render(<TestComponent data={mockData} />);
    const match = `${mockData.postingDate.format("MMMM")}\\s+posting\\s+period\\.`;

    expect(getByText(new RegExp(match))).toBeInTheDocument();
  });
});
