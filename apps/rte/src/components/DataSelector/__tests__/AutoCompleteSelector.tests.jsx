import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import gql from "graphql-tag";

import DataSelector from "..";

const query = gql`
  {
    fakequery {
      ID
      name
    }
  }
`;

const successMock = [
  {
    request: {
      query,
    },
    result: { data: { fakequery: [{ ID: "0", name: "fakeName" }] } },
  },
];

describe("AutoCompleteSelector component", () => {
  it("should render without crashing", () => {
    const { getByRole } = render(
      <MockedProvider mocks={[]}>
        <DataSelector />
      </MockedProvider>,
    );
    expect(getByRole("combobox")).toBeInTheDocument();
  });

  it("should render options", async () => {
    const { findAllByRole, findByRole } = render(
      <MockedProvider mocks={[]}>
        <DataSelector>
          {[
            { ID: "1", name: "value1" },
            { ID: "2", name: "value2" },
          ]}
        </DataSelector>
      </MockedProvider>,
    );
    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);
    const input = await findByRole("textbox");
    fireEvent.click(input);
    const options = await findAllByRole("option");
    expect(options.length).toBe(2);
  });

  it("should render option that matches search value", async () => {
    const { findByRole } = render(
      <MockedProvider mocks={[]}>
        <DataSelector>
          {[
            { ID: "1", name: "value1" },
            { ID: "2", name: "value2" },
          ]}
        </DataSelector>
      </MockedProvider>,
    );
    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);
    const input = await findByRole("textbox");
    fireEvent.change(input, { target: { value: "value1" } });
    const option = await findByRole("option");
    expect(option.title).toBe("value1");
  });

  it("should render options that start with search value", async () => {
    const { findByRole, findAllByRole } = render(
      <MockedProvider mocks={[]}>
        <DataSelector>
          {[
            { ID: "1", name: "foo" },
            { ID: "2", name: "moon" },
            { ID: "3", name: "move" },
          ]}
        </DataSelector>
      </MockedProvider>,
    );
    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);
    const input = await findByRole("textbox");
    fireEvent.change(input, { target: { value: "mo" } });
    const options = await findAllByRole("option");
    expect(options.length).toBe(2);
  });

  it("should skip query if options are provided", async () => {
    const { findAllByRole } = render(
      <MockedProvider mocks={successMock} addTypename={false}>
        <DataSelector dataField="fakequery" defaultOpen>
          {[
            { ID: "1", name: "test1" },
            { ID: "2", name: "test2" },
          ]}
        </DataSelector>
      </MockedProvider>,
    );

    const options = await findAllByRole("option");
    expect(options.length).toBe(2);
  });

  it("should get options from query", async () => {
    const { findAllByRole } = render(
      <MockedProvider mocks={successMock} addTypename={false}>
        <DataSelector dataField="fakequery" defaultOpen />
      </MockedProvider>,
    );
    await wait();
    const options = await findAllByRole("option");
    expect(options.length).toBe(1);
  });
});
