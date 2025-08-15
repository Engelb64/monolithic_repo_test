import { memo } from "react";
import styled from "styled-components";

import { Avatar } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { AVATAR_COLORS } from "@core/ui-legacy/utils/getColorFromString";

import type { Employee, OrgConfig } from "../../../services/rest/hris";
import { selectFieldsForEmployee } from "./employee";

const getAvatarColor = (idx: number) => AVATAR_COLORS[idx % AVATAR_COLORS.length];

const NameTypeWrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

const FullName = styled.span`
  color: ${Colors.midnight};
  font-size: 1rem;
  font-weight: 350;
  line-height: 1.5;
`;

const Email = styled.span`
  font-weight: 350;
  font-size: 0.75rem;
  color: ${Colors.monumental};
`;

type EmployeeAvatarProps = {
  employee: Employee;
  idx: number;
  orgConfig: OrgConfig;
};

export const EmployeeAvatar = memo(
  ({ orgConfig, employee, idx }: EmployeeAvatarProps) => {
    const { id } = employee;
    const { name, email } = selectFieldsForEmployee(employee, orgConfig);
    return (
      <Avatar
        name={name}
        value={name}
        userColor={getAvatarColor(idx)}
        label={
          <NameTypeWrapper>
            <FullName>{name}</FullName>
            <Email>{email}</Email>
          </NameTypeWrapper>
        }
        userID={id}
        ellipsis={{ lines: 1 }}
        styleAvatar={{
          display: "inline-block",
        }}
      />
    );
  },
  () => true,
);
