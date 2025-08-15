import type { PropsWithChildren } from "react";

import type { Role } from "@core/entitlements-sdk";

import RoleListRow from "./RoleListRow";

type RoleListProps = {
  roles: Role[];
};

const HeaderCell = ({ children }: PropsWithChildren<unknown>) => (
  <th scope="col" className="pb-2 text-xs uppercase text-[#849099]">
    {children}
  </th>
);

const RoleList = ({ roles }: RoleListProps) => {
  return (
    <table className="w-full">
      <thead>
        <tr className="border-0 border-b border-solid border-[#E6E6E6]">
          <HeaderCell>Role</HeaderCell>
          <HeaderCell>Users</HeaderCell>
          <HeaderCell>Last Edited</HeaderCell>
        </tr>
      </thead>
      <tbody>
        {roles.map((role) => (
          <RoleListRow key={role.ID} role={role} />
        ))}
      </tbody>
    </table>
  );
};

export default RoleList;
