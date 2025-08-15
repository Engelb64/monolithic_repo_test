import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { useFlag } from "@core/feature-flags/clients";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import SimpleTextField from "../../../components/DynamicForm/SimpleTextField";
import {
  emailOptionsMap,
  getEmployeeByUserId,
  getEmployeeQueryKey,
  getOrgConfig,
  orgConfigQueryKey,
  useHasHRIS,
} from "../../../services/rest/hris";
import type { IAuthUser } from "../../UserInfoPage/types";
import { HRISField } from "./HRISField";
import type { Field } from "./types";

type HRISEnabledEmailFieldProps = {
  entity: Record<string, unknown>;
  field: Field;
};
export const HRISEnabledEmailField = ({ entity, field }: HRISEnabledEmailFieldProps) => {
  const shouldAllowEmail = useFlag("release-email-change");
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

  if (shouldAllowEmail && orgConfig && employee && field.property === "emailAddress") {
    return (
      <HRISField
        employeeProperty={emailOptionsMap[orgConfig.fieldMappings.emailAddress]}
        employee={employee}
        orgConfig={orgConfig}
        entity={entity}
        field={field}
      />
    );
  }
  return <SimpleTextField entity={entity} field={field} />;
};
