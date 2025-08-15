import type { Role } from "@core/entitlements-sdk";

import RoleInfoCard from "./RoleInfoCard";

type RoleGridProps = {
  roles: Role[];
};

const RoleGrid = ({ roles }: RoleGridProps) => {
  return (
    <div className="flex flex-wrap gap-4">
      {roles.map((role) => (
        <RoleInfoCard key={role.ID} role={role} />
      ))}
    </div>
  );
};

export default RoleGrid;
