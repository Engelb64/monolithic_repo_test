import { useCallback, useContext } from "react";
import _, { difference } from "lodash";
import { useApolloClient } from "react-apollo";

import { Permissions, RoleCode } from "@core/access-checker";

import { GET_USER_FORM } from "../services/graphql/queries";
import { isValidUUID } from "../utils";
import { getCardPermissions } from "../utils/entitlements/utils";
import AuthUserContext from "./contexts/AuthUserContext";

export const useUserUpdate = (form, context, getForm, entity) => {
  const client = useApolloClient();
  const authUser = useContext(AuthUserContext);

  const optimistResponse = useCallback(
    async (updates) => {
      const data = await client.readQuery({ query: GET_USER_FORM });
      const currentUser = data.userForm.user;
      if (
        _.has(updates, "insightsViewerOfCostCenters") &&
        currentUser?.roles?.includes(RoleCode.FM)
      ) {
        _.set(updates, ["insightsViewerOfCostCenters"], null);
        form.setFieldsValue({ insightsViewerOfCostCenters: null });
      }
      const updatedUser = _.cloneDeep(currentUser);
      Object.entries(updates).forEach(([key, value]) => {
        _.set(updatedUser, key, value);
      });
      data.userForm.user = updatedUser;

      await client.writeQuery({ query: GET_USER_FORM, data });
      return _.cloneDeep(updatedUser);
    },
    [client, form],
  );

  const onChange = useCallback(
    async (field, updates, childNodeIDs) => {
      if (entity && getForm) {
        // in case of deactivated cost center presents it will pass name of CC
        // because deactivated cost centers doesn't exist in options list
        // after saving of updates all deactivated CCs should disappear
        if (_.has(updates, "costCenters")) {
          const list = Array.isArray(updates.costCenters) ? updates.costCenters : [];
          const filtered = list.filter(isValidUUID);
          if (!_.isEqual(filtered, updates.costCenters)) {
            _.set(updates, ["costCenters"], filtered);
          }
        }

        const defaultCostCenterFormValue = form.getFieldValue("defaultCostCenter");
        let defaultCostCenterID =
          updates?.defaultCostCenter?.ID ??
          updates?.defaultCostCenter ??
          defaultCostCenterFormValue?.ID ??
          defaultCostCenterFormValue;

        if (field.property === "costCenters") {
          const selectedCostCentersRaw = _.get(updates, "costCenters", []);
          const selectedCostCenters = Array.isArray(selectedCostCentersRaw)
            ? selectedCostCentersRaw
            : [];

          if (!selectedCostCenters.includes(defaultCostCenterID)) {
            form.setFieldsValue({ defaultCostCenter: null });
            // eslint-disable-next-line no-param-reassign
            updates.defaultCostCenter = null;
            defaultCostCenterID = null;
          }
        }

        if (field.property === "defaultCostCenter" || field.property === "costCenters") {
          const permissions = getCardPermissions(authUser, {
            defaultCostCenterID,
          });

          const canRequestCard =
            authUser.roles.includes(RoleCode.TM) ||
            authUser.roles.includes(RoleCode.travelArranger);

          // eslint-disable-next-line no-param-reassign
          updates.disableCardSection =
            !permissions.has(Permissions.cards.action.issue) && !canRequestCard;

          if (updates.disableCardSection) {
            if (form.getFieldValue("issueCardSectionToggle") !== false) {
              form.setFieldsValue({ issueCardSectionToggle: false });
            }
            // eslint-disable-next-line no-param-reassign
            updates.issueCardSectionToggle = false;
          }
        }

        if (field.property === "userType") {
          switch (updates.userType) {
            case "user": {
              _.set(updates, "roles", [RoleCode.SP]);
              _.set(updates, "restriction", undefined);
              break;
            }
            case "guest": {
              _.set(updates, "roles", [RoleCode.SP, RoleCode.guestTraveler]);
              break;
            }
            default:
              break;
          }
        }

        if (updates["travelArrangerOfInfo.userType"] === "selectedUsers") {
          _.set(updates, ["travelArrangerOfInfo.users"], []);
          _.set(updates, ["travelArrangerOfInfo.scope"]);
          _.set(updates, ["travelArrangerOfInfo.costCenters"]);
        } else if (updates["travelArrangerOfInfo.userType"]) {
          _.set(updates, ["travelArrangerOfInfo.costCenters"]);
          // Set default value for scope if it's empty
          if (!form.getFieldValue("travelArrangerOfInfo.scope")) {
            _.set(updates, ["travelArrangerOfInfo.scope"], "company");
          }
        }

        if (
          !updates["travelArrangerOfInfo.users"] &&
          Object.keys(updates).find((item) => item.includes("travelArrangerOfInfo"))
        ) {
          _.set(updates, ["travelArrangerOfInfo.users"]);
        }

        if (updates["travelArrangerOfInfo.scope"] === "company") {
          _.set(updates, ["travelArrangerOfInfo.costCenters"]);
        }

        if (updates["travelArrangerOfInfo.scope"] === "costCenter") {
          _.set(updates, ["travelArrangerOfInfo.costCenters"], []);
        }

        childNodeIDs?.forEach((childNodeID) => {
          const fieldValue = form?.getFieldValue(childNodeID);
          if (!_.has(updates, childNodeID)) {
            _.set(updates, [childNodeID], fieldValue);
          }
        });

        if (field.property === "restriction") {
          switch (updates.restriction) {
            case "noAccess": {
              form.setFieldsValue({ sendNotification: false });
              _.set(updates, "sendNotification", false);
              break;
            }
            case "centerAndSpotnana":
            case "center": {
              form.setFieldsValue({ sendNotification: true });
              _.set(updates, "sendNotification", true);
              break;
            }
            default:
              break;
          }
        }

        if (field.property === "insightsViewerOfCostCenters" && context?.costCenters) {
          const costCenterIDs = context.costCenters.map((costCenter) => costCenter.ID);
          const viewer = Array.isArray(updates.insightsViewerOfCostCenters)
            ? updates.insightsViewerOfCostCenters
            : [];

          const accessToAllCostCenters = difference(costCenterIDs, viewer).length === 0;

          if (updates.insightsForAllCostCenters !== accessToAllCostCenters) {
            _.set(updates, "insightsForAllCostCenters", accessToAllCostCenters);
            form.setFieldsValue({ insightsForAllCostCenters: accessToAllCostCenters });
          }
        }

        if (
          field.property === "insightsForAllCostCenters" &&
          updates.insightsForAllCostCenters &&
          context?.costCenters
        ) {
          const costCenterIDs = context.costCenters.map((costCenter) => costCenter.ID);
          if (!_.isEqual(updates.insightsViewerOfCostCenters, costCenterIDs)) {
            _.set(updates, "insightsViewerOfCostCenters", costCenterIDs);
            form.setFieldsValue({ insightsViewerOfCostCenters: costCenterIDs });
          }
        }

        const userToUpdate = await optimistResponse(updates);

        getForm({
          user: userToUpdate,
        });
      }
    },
    [entity, getForm, form, context?.costCenters, optimistResponse, authUser],
  );
  return { entity, onChange };
};

export default useUserUpdate;
