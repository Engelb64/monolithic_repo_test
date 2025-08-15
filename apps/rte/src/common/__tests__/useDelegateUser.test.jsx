import { MockedProvider } from "@apollo/react-testing";
import { cleanup, fireEvent, render, wait } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";

import localResolvers from "../../services/graphql/resolvers";
import useDelegateUser from "../useDelegateUser";

const cache = new InMemoryCache();

jest.mock("../../utils/storage", () => {
  const cached = {};
  return {
    getItem: (key) => cached[key],
    setItem: (key, value) => {
      cached[key] = value;
    },
  };
});

const Wrapped = ({ otherUser }) => {
  const [, setDelegateUser] = useDelegateUser();
  const delegateUser = cache.data.data["$ROOT_QUERY.delegateUser"];
  return (
    <button type="button" onClick={() => setDelegateUser(otherUser || { ID: null })}>
      {delegateUser ? delegateUser.ID : delegateUser}
    </button>
  );
};

const TestComponent = ({ otherUser }) => (
  <MockedProvider addTypename={false} cache={cache} resolvers={localResolvers.resolvers}>
    <Wrapped otherUser={otherUser} />
  </MockedProvider>
);

const mockUsers = [
  {
    ID: "1",
    avatarURI: "https://i.pravatar.cc/63",
    firstName: "Carrie",
    lastName: "Fisher",
  },
  {
    ID: "2",
    avatarURI: "https://i.pravatar.cc/64",
    firstName: "Mark",
    lastName: "Hamill",
  },
  {
    ID: "3",
    avatarURI: "https://i.pravatar.cc/65",
    firstName: "Harrison",
    lastName: "Ford",
  },
];

describe("useDelegateUser hook", () => {
  beforeEach(() => {
    cache.reset();
    cache.writeData({ data: localResolvers.data });
  });

  it("should persist delegateUser on page reload", async () => {
    const { getAllByRole: getAllByRole1 } = render(<TestComponent otherUser={mockUsers[0]} />);
    let buttons = getAllByRole1("button");
    expect(buttons.length).toBe(1);
    buttons.forEach((button) => {
      expect(button).toBeEmptyDOMElement();
    });

    fireEvent.click(buttons[0]);
    await wait();
    buttons = getAllByRole1("button");
    expect(buttons.length).toBe(1);
    buttons.forEach((button) => {
      expect(button.innerHTML).toBe(mockUsers[0].ID);
    });

    cleanup();
    const { getAllByRole: getAllByRole2 } = render(<TestComponent />);
    buttons = getAllByRole2("button");
    expect(buttons.length).toBe(1);
    buttons.forEach((button) => {
      expect(button.innerHTML).toBe(mockUsers[0].ID);
    });
    fireEvent.click(buttons[0]);
    await wait();
    buttons = getAllByRole2("button");
    expect(buttons.length).toBe(1);
    buttons.forEach((button) => {
      expect(button).toBeEmptyDOMElement();
    });
  });

  it("should render component with updated value when it's setDelegateUser is called", async () => {
    const { getAllByRole } = render(
      <>
        <TestComponent otherUser={mockUsers[0]} />
        <TestComponent otherUser={mockUsers[1]} />
        <TestComponent />
      </>,
    );
    let buttons = getAllByRole("button");
    expect(buttons.length).toBe(3);
    buttons.forEach((button) => {
      expect(button).toBeEmptyDOMElement();
    });

    fireEvent.click(buttons[0]);
    await wait();
    buttons = getAllByRole("button");
    expect(buttons.length).toBe(3);
    expect(buttons[0].innerHTML).toBe(mockUsers[0].ID);

    fireEvent.click(buttons[1]);
    await wait();
    buttons = getAllByRole("button");
    expect(buttons.length).toBe(3);
    expect(buttons[1].innerHTML).toBe(mockUsers[1].ID);

    fireEvent.click(buttons[2]);
    await wait();
    buttons = getAllByRole("button");
    expect(buttons.length).toBe(3);
    expect(buttons[2]).toBeEmptyDOMElement();
  });
});
