import { render } from "@testing-library/react";

import UserList from "..";

const mockMe = {
  ID: "0",
  avatarURI: "https://i.pravatar.cc/63",
  fullName: "Tom Tran",
};

const mockUsers = [
  {
    ID: "1",
    avatarURI: "https://i.pravatar.cc/63",
    fullName: "Carrie Fisher",
  },
  {
    ID: "2",
    avatarURI: "https://i.pravatar.cc/64",
    fullName: "Mark Hamill",
  },
  {
    ID: "3",
    avatarURI: "https://i.pravatar.cc/65",
    fullName: "Harrison Ford",
  },
];

describe("UserList component", () => {
  it("should render Me and all users", () => {
    const { getAllByTestId, getByText } = render(
      <UserList
        title="Select user"
        me={mockMe}
        selectedUserID="0"
        users={mockUsers}
        onSelectUser={null}
      />,
    );
    expect(getAllByTestId(/user-selection/i).length).toBe(4);
    expect(getByText("Select user")).toBeInTheDocument();
    expect(getByText("Tom Tran (Me)")).toBeInTheDocument();
    expect(getByText("Carrie Fisher")).toBeInTheDocument();
    expect(getByText("Mark Hamill")).toBeInTheDocument();
    expect(getByText("Harrison Ford")).toBeInTheDocument();
  });

  it("should only render Me", () => {
    const { getAllByTestId, getByText } = render(
      <UserList
        title="Select user"
        me={mockMe}
        selectedUserID="0"
        users={[]}
        onSelectUser={null}
      />,
    );
    expect(getAllByTestId(/user-selection/i).length).toBe(1);
    expect(getByText("Select user")).toBeInTheDocument();
    expect(getByText("Tom Tran (Me)")).toBeInTheDocument();
  });
});
