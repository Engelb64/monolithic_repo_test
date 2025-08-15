import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import moment from "moment-timezone";

import { GET_ERP_CHANGE_LIST } from "../../../../services/graphql/queries";
import localResolvers from "../../../../services/graphql/resolvers";
import { ERP_TYPE_CODE } from "../../../../utils/erp";
import IntegrationSyncForm from "../IntegrationSyncForm";

const knownSyncRange = [moment("2020-03-01T08:00:00.000Z"), moment("2020-04-01T06:59:59.999Z")];

const knownPostingDate = moment("2020-04-01T06:59:59.999Z");

const mockChangeListSuccess = {
  request: {
    query: GET_ERP_CHANGE_LIST,
    variables: {
      from: knownSyncRange[0],
      to: knownSyncRange[1],
      postingDate: knownPostingDate.format(),
    },
  },
  result: {
    data: {
      erpChangeList: {
        total: 300,
        changeSets: [],
        __typename: "erpChangeList",
      },
    },
  },
};

const mockChangeListSuccessQBO = {
  request: {
    query: GET_ERP_CHANGE_LIST,
    variables: {
      from: knownSyncRange[0],
      to: knownSyncRange[1],
      postingDate: knownPostingDate,
    },
  },
  result: {
    data: {
      erpChangeList: {
        total: 300,
        changeSets: [],
        __typename: "erpChangeList",
      },
    },
  },
};

describe("IntegrationSyncForm", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });
  it("should render", async () => {
    const { getByText } = render(
      <MockedProvider mocks={[]}>
        <IntegrationSyncForm />
      </MockedProvider>,
    );
    await wait();
    expect(getByText("Select a date range")).toBeInTheDocument();
    expect(getByText("Choose a posting date")).toBeInTheDocument();
  });

  it("should have a cancel button", async () => {
    const cancel = jest.fn();
    const { getByText } = render(
      <MockedProvider mocks={[]}>
        <IntegrationSyncForm onClose={cancel} />
      </MockedProvider>,
    );
    await wait();
    const cancelBtn = getByText("Cancel");
    expect(cancelBtn).toBeInTheDocument();
    cancelBtn.click();
    expect(cancel).toHaveBeenCalled();
  });

  it("should have a next button", async () => {
    const { getByText } = render(
      <MockedProvider mocks={[]}>
        <IntegrationSyncForm />
      </MockedProvider>,
    );
    await wait();
    const nextBtn = getByText("Next");
    expect(nextBtn).toBeInTheDocument();
  });

  it("should not allow next if errors in form, and should show errors", async () => {
    const next = jest.fn();
    const { getByText } = render(
      <MockedProvider mocks={[]} nextStep={next}>
        <IntegrationSyncForm />
      </MockedProvider>,
    );
    await wait();
    const nextBtn = getByText("Next");
    expect(nextBtn).toBeInTheDocument();
    fireEvent.submit(nextBtn);
    await wait();
    expect(getByText("Select a posting date.")).toBeInTheDocument();
    expect(next).not.toHaveBeenCalled();
  });

  it("should use passed syncRange and postingDate", async () => {
    const { getByPlaceholderText } = render(
      <MockedProvider mocks={[]} resolvers={localResolvers.resolvers} addTypename>
        <IntegrationSyncForm
          nextStep={() => {}}
          data={{ syncRange: knownSyncRange, postingDate: moment() }}
        />
      </MockedProvider>,
    );
    await wait();
    const startDate = getByPlaceholderText("Start date");
    const endDate = getByPlaceholderText("End date");
    const postingDate = getByPlaceholderText("Select date");
    expect(startDate.value).toBe(knownSyncRange[0].format("MMMM DD, YYYY"));
    expect(endDate.value).toBe(knownSyncRange[1].format("MMMM DD, YYYY"));
    expect(postingDate.value).toBe(moment().format("MMMM DD, YYYY"));
  });

  it("should use GET_CHANGE_LIST to get changelist on next", async () => {
    // add test because hard time matching up query in test
    let queryCalled = false;
    const mockedResponse = { ...mockChangeListSuccess };
    mockedResponse.result = () => {
      queryCalled = true;
      return mockChangeListSuccess.result;
    };
    const { getByText } = render(
      <MockedProvider mocks={[mockedResponse]} resolvers={localResolvers.resolvers} addTypename>
        <IntegrationSyncForm
          nextStep={() => {}}
          data={{ syncRange: knownSyncRange, postingDate: knownPostingDate }}
        />
      </MockedProvider>,
    );
    await wait();
    const nextBtn = getByText("Next");
    expect(nextBtn).toBeInTheDocument();
    fireEvent.submit(nextBtn);
    await wait();
    expect(queryCalled).toBe(true);
  });

  it("should expect nextStep function from parent wizard to be called on successful next", async () => {
    const nextStep = jest.fn();
    const { getByText } = render(
      <MockedProvider mocks={[mockChangeListSuccess]}>
        <IntegrationSyncForm
          nextStep={nextStep}
          data={{ syncRange: knownSyncRange, postingDate: knownPostingDate }}
        />
      </MockedProvider>,
    );
    await wait();
    const nextBtn = getByText("Next");
    expect(nextBtn).toBeInTheDocument();
    fireEvent.submit(nextBtn);
    await wait();
    expect(nextStep).toHaveBeenCalled();
  });
});
