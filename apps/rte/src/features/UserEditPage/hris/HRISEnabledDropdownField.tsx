import { useCallback, useContext, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import DropDownListField from "../../../components/DynamicForm/DropDownListField";
import {
  approverOptionsMap,
  getEmployeeByUserId,
  getEmployeeQueryKey,
  getOrgConfig,
  orgConfigQueryKey,
  useHasHRIS,
} from "../../../services/rest/hris";
import { getEmployeeByEmployeeId } from "../../../services/rest/hris/api";
import { type Employee } from "../../../services/rest/hris/employees";
import type { IAuthUser } from "../../UserInfoPage/types";
import { HRISDropDownListField } from "./HRISDropDownListField";
import type { Field } from "./types";

type Entity = Record<string, string | { ID: string; name: string }>;

type HRISEnabledDropdownFieldProps = {
  entity: Entity;
  field: Field;
};
export const HRISEnabledDropdownField = ({ entity, field }: HRISEnabledDropdownFieldProps) => {
  const { id: userId } = useParams<{ id: string }>();
  const authUser = useContext<IAuthUser>(AuthUserContext);

  const hasHRIS = useHasHRIS();
  const { data: orgConfig, isLoading } = useQuery({
    queryKey: orgConfigQueryKey({ orgId: authUser.organization.ID }),
    enabled: hasHRIS,
    queryFn: getOrgConfig,
  });

  const { data: employee } = useQuery({
    queryKey: getEmployeeQueryKey({ userId }),
    enabled: hasHRIS,
    queryFn: () => getEmployeeByUserId({ userId }),
  });

  const [manager, setManager] = useState<Employee | null | undefined>(null);

  const managerUseEffectFn = useCallback(async () => {
    if (!isLoading && employee?.managerId) {
      const managerData: Employee | null | undefined = await getEmployeeByEmployeeId({
        employeeId: String(employee?.managerId),
      });
      setManager(managerData);
    }
  }, [isLoading, employee, setManager]);

  useEffect(() => {
    void managerUseEffectFn();
  }, [managerUseEffectFn]);

  if (!orgConfig || !employee) {
    return <DropDownListField entity={entity} field={field} />;
  }

  if (field.property === "defaultApprover") {
    return (
      <HRISDropDownListField
        entity={entity}
        employeeProperty={approverOptionsMap[orgConfig.fieldMappings.defaultApprover]}
        field={field}
        orgConfig={orgConfig}
        employee={employee}
        manager={manager}
      />
    );
  }
  return <DropDownListField entity={entity} field={field} />;
};
