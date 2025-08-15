import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import SimpleTextField from "../../../components/DynamicForm/SimpleTextField";
import {
  firstNameOptionsMap,
  getEmployeeByUserId,
  getEmployeeQueryKey,
  getOrgConfig,
  lastNameOptionsMap,
  orgConfigQueryKey,
  useHasHRIS,
} from "../../../services/rest/hris";
import type { IAuthUser } from "../../UserInfoPage/types";
import { HRISAddressField, HRISSubAddressField } from "./HRISAddressField";
import { HRISField } from "./HRISField";
import type { Field } from "./types";

const HRISFieldProperties = new Set(["firstName", "lastName"]);
const HRISAddressFieldProperties = new Set([
  "billing.address",
  "billing.address2",
  "billing.city",
  "billing.state",
  "billing.postalCode",
]);

type HRISEnabledTextFieldProps = {
  entity: Record<string, unknown>;
  field: Field;
};

export const HRISEnabledTextField = ({ entity, field }: HRISEnabledTextFieldProps) => {
  const { id: userId } = useParams<{ id: string }>();
  const authUser = useContext<IAuthUser>(AuthUserContext);

  const hasHRIS = useHasHRIS();
  const { data: orgConfig } = useQuery({
    queryKey: orgConfigQueryKey({ orgId: authUser.organization.ID }),
    enabled: hasHRIS,
    queryFn: getOrgConfig,
  });

  const { data: employee } = useQuery({
    queryKey: getEmployeeQueryKey({ userId }),
    enabled: hasHRIS,
    queryFn: () => getEmployeeByUserId({ userId }),
  });

  if (!orgConfig || !employee) {
    return <SimpleTextField entity={entity} field={field} />;
  }

  if (HRISFieldProperties.has(field.property)) {
    const employeeProperty =
      field.property === "firstName"
        ? firstNameOptionsMap[orgConfig.fieldMappings.firstName]
        : lastNameOptionsMap[orgConfig.fieldMappings.lastName];

    return (
      <HRISField
        employeeProperty={employeeProperty}
        employee={employee}
        orgConfig={orgConfig}
        entity={entity}
        field={field}
      />
    );
  }
  if (field.property === "billing.address") {
    return (
      <HRISAddressField employee={employee} orgConfig={orgConfig} entity={entity} field={field} />
    );
  }

  if (HRISAddressFieldProperties.has(field.property)) {
    return <HRISSubAddressField entity={entity} field={field} />;
  }

  return <SimpleTextField entity={entity} field={field} />;
};
