import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useQueryClient,
  useMutation as useTanstackMutation,
  useQuery as useTanstackQuery,
} from "@tanstack/react-query";
import gql from "graphql-tag";
import { capitalize, cloneDeep, isEmpty, isNil, omit, union } from "lodash";
import memoize from "memoize-one";
import PropTypes from "prop-types";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Button, Col, Notifier, Skeleton } from "@core/ui-legacy";
import { convertToPennies } from "@core/ui-legacy/utils";

import withUserAuth from "../../common/core-refactor/withUserAuth";
import DynamicFormContext from "../../common/DynamicFormContext";
import useDwollaInfo from "../../common/useDwollaInfo";
import { useDynamicForm } from "../../common/useDynamicForm";
import { userHasFeatures } from "../../common/userHasFeatures";
import useUserUpdate from "../../common/useUserUpdate";
import ChangeEmailUserModal from "../../components/ChangeEmailUserModal";
import ComponentError from "../../components/ComponentError";
import DeactivateUserModal from "../../components/DeactivationUserModal";
import DynamicForm from "../../components/DynamicForm";
import { userTypeEnum } from "../../components/DynamicForm/CardField";
import { UNASSIGNED } from "../../components/DynamicForm/DropDownListField";
import { getSubmitValuesFromEntitlements } from "../../components/DynamicForm/Entitlements/utils";
import commonFieldTypeMap from "../../components/DynamicForm/FieldTypesMap";
import PageTitle from "../../components/PageTitle";
import RestrictedCenterAccessModal from "../../components/RestrictedCenterAccessModal";
import { showErrorToast, showSuccessToast } from "../../components/Toast";
import UpdateEmailConfirmationModal from "../../components/UserModals/UpdateEmailConfirmationModal";
import { UPDATE_USER } from "../../services/graphql/mutations";
import {
  GET_ME,
  GET_USER_EDIT_PAGE_CONTEXT,
  GET_USER_FORM,
  GET_USER_ORGS,
} from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { getEntitlementsKey, useUserRolesQuery } from "../../services/rest/entitlements";
import {
  getEmployeeByUserId,
  getEmployeeQueryKey,
  updateEmployeeUnlinkedFields,
  useHasHRIS,
} from "../../services/rest/hris";
import { getCardProgram, getPrimaryCard, isCredit, isValidUUID } from "../../utils";
import {
  DYNAMIC_FORM_FIELDS_UI_TYPES,
  EmailStatuses,
  GUEST_RESTRICTION,
} from "../../utils/constants";
import { getUserPermissions, useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { getPartners } from "../../utils/tmc";
import {
  Container,
  DynamicFormWrapper,
  OldContainer,
  PageTitleStyled,
  SkeletonStyled,
} from "../UserCreatePage/styledComponents";
import { HRISEnabledDropdownField, HRISEnabledEmailField, HRISEnabledTextField } from "./hris";
import { GET_COST_CENTERS } from "./queries";
import skeletonProps from "./skeleton";
import { ActionsStyled, ActionsWrapper, RowStyled } from "./styledComponents";

const fieldTypeMap = (isHrisEnabled) =>
  isHrisEnabled
    ? {
        ...commonFieldTypeMap,
        [DYNAMIC_FORM_FIELDS_UI_TYPES.inputText]: HRISEnabledTextField,
        [DYNAMIC_FORM_FIELDS_UI_TYPES.inputEmail]: HRISEnabledEmailField,
        [DYNAMIC_FORM_FIELDS_UI_TYPES.dropdown]: HRISEnabledDropdownField,
      }
    : commonFieldTypeMap;

const OldSkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const OldDynamicFormWrapper = styled.div`
  & .section-header {
    margin-bottom: 1.25rem;
  }

  & .section-details {
    margin: 0 !important;
  }

  & .section-details__field {
    margin-bottom: 0.5rem !important;
  }
`;

const getRestriction = (user) => {
  const userRoles = user.roles ?? [];

  if (!userRoles.includes(RoleCode.guestTraveler)) return null;

  if (user.loginRestricted) return GUEST_RESTRICTION.noAccess;

  if (user.integrationInfo?.spotnana?.persona === "GUEST") return GUEST_RESTRICTION.center;

  return GUEST_RESTRICTION.centerAndSpotnana;
};

const getErrorCode = (e) =>
  e?.graphQLErrors?.[0]?.errorType ? Number(e.graphQLErrors[0].errorType) : null;

const ACCOUNT_INDEX = 4;
const REIMBURSEMENT_POLICY_INDEX = 5;

const UserEditPage = (props) => {
  const { history, match, authUser } = props;
  const { organization, ID: authUserID, roles: editorRoles, toggles } = authUser;

  const isEditorFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  const approverPlannerEnabled = useFlag("release-effective-approver");
  const areEntitlementsEnabled = useFlag("release-entitlements");
  const spotnanaDefaultApproverEnabled = useFlag("release-spotnana-default-approver");
  const virtualCardsFeatureFlag = userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]);
  const isReimbursementsFeatureEnabled = userHasFeatures(toggles, [featureFlags.REIMBURSEMENTS]);
  const isMultiEntityFeatureEnabled = userHasFeatures(toggles, [featureFlags.MULTI_ENTITY]);

  const { dwollaInfoLoading, orgDwollaCustomerInfo } = useDwollaInfo(
    organization?.ID,
    match.params.id,
    isReimbursementsFeatureEnabled,
  );

  const {
    data,
    loading: isPageContextLoading,
    error,
    client,
  } = useQuery(GET_USER_EDIT_PAGE_CONTEXT, {
    variables: {
      userId: match.params.id,
      orgID: organization.ID,
      withTravelPolicies: !isEmpty(getPartners(organization.partnerFields)),
      showcarditems: !virtualCardsFeatureFlag,
      tmc: "spotnana",
      withOffices: !!organization.partnerFields?.spotnana,
    },
    fetchPolicy: "network-only",
  });

  const {
    data: userRoles,
    isInitialLoading: isUserRolesLoading,
    error: userRolesError,
  } = useUserRolesQuery(data?.user);

  const loading = isPageContextLoading || isUserRolesLoading;

  const [userOrgs, setUserOrgs] = useState(null);

  const [getUsersByLoginID, { loading: isUserOrgsLoading }] = useLazyQuery(GET_USER_ORGS, {
    fetchPolicy: "network-only",
    onCompleted: (result) => {
      setUserOrgs(result.userOrgs);
    },
    onError: (e) => {
      const errorCode = getErrorCode(e);
      // 404 means that user with such email doesn't exist in any organization
      if (errorCode === 404) {
        setUserOrgs([]);
      } else {
        Notifier.notification({
          type: "error",
          message: "Get user organizations",
          description: "Failed to check if email already exists in another organization.",
        });
      }
    },
  });

  const usersRef = useRef({});

  useEffect(() => {
    usersRef.current = data?.user ?? {};
  }, [data]);

  const user = useMemo(() => data?.user ?? {}, [data]);

  useEffect(() => {
    if (!data?.user) {
      return;
    }

    const permissions = getUserPermissions(authUser, data.user);
    if (!permissions.has(Permissions.users.edit)) {
      history.replace(Routes.USERS);
    }
  }, [authUser, history, data]);

  const getRefetchQueries = () => {
    const queries = [{ query: GET_COST_CENTERS, variables: { archived: false } }];
    // auth user cache updating for delegates
    if (user?.ID === authUserID) {
      queries.push({ query: GET_ME });
    }
    return queries;
  };

  const [showUpdateEmailConfirmationModal, setShowUpdateEmailConfirmationModal] = useState(false);

  const hasHRIS = useHasHRIS();

  const userId = match.params.id;

  const { data: employee } = useTanstackQuery({
    queryKey: getEmployeeQueryKey({ userId }),
    enabled: hasHRIS,
    queryFn: () => getEmployeeByUserId({ userId }),
  });

  const queryClient = useQueryClient();
  const { mutate: updateUnlinkedFieldsMutation } = useTanstackMutation({
    mutationFn: updateEmployeeUnlinkedFields,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: getEmployeeQueryKey({ userId }),
      });
    },
  });

  const [updateUser, { loading: updateUserLoading }] = useMutation(UPDATE_USER, {
    refetchQueries: getRefetchQueries(),
    onCompleted: () => {
      if (areEntitlementsEnabled) {
        showSuccessToast("Changes saved");
      } else {
        Notifier.notification({
          type: "success",
          message: "Edit user",
          description: "User updated successfully.",
        });
      }

      void queryClient.invalidateQueries({
        queryKey: getEntitlementsKey(),
      });

      if (hasHRIS && employee) {
        updateUnlinkedFieldsMutation({ empId: employee.id, unlinkedFields: hrisUnlinkedFields });
      }

      if (fmEmailIsChanging) {
        API.logout();
      } else if (handleGoBack) handleGoBack();
    },
    onError: (err) => {
      setShowUpdateEmailConfirmationModal(false);

      if (areEntitlementsEnabled) {
        showErrorToast("An error occurred while saving");
      } else {
        let description = "Failed to edit user. Please try again.";
        if (err.message)
          description = err.message.replace("Error:", "").replace("GraphQL error:", "");
        Notifier.notification({
          type: "error",
          message: "Edit user",
          description,
        });
      }
    },
  });

  const cardPrograms = useMemo(() => organization.cardPrograms ?? [], [organization]);

  const isCreditProgram = useMemo(() => {
    const selectedCardProgram = getCardProgram(cardPrograms);
    return isCredit(selectedCardProgram);
  }, [cardPrograms]);

  const primaryCard = memoize((userCards) => getPrimaryCard(userCards))(user.cardItems);

  const preparedUser = useMemo(() => {
    if (isEmpty(user)) return null;
    const travelArrangerOfInfo = cloneDeep(user.travelArrangerOfInfo);
    if (travelArrangerOfInfo?.users) {
      travelArrangerOfInfo.users = travelArrangerOfInfo.users.map(({ ID }) => ID);
    }
    if (travelArrangerOfInfo?.costCenters) {
      travelArrangerOfInfo.costCenters = travelArrangerOfInfo.costCenters.map(({ ID }) => ID);
    }

    const initialUserType = (user.roles ?? []).includes(RoleCode.guestTraveler)
      ? userTypeEnum.guest
      : userTypeEnum.user;

    const isReimbursementsUserPolicyEnabled = userHasFeatures(toggles, [
      featureFlags.REIMBURSEMENTS_USER_POLICY,
    ]);

    return {
      ...omit(user, "insightsViewerOf", "billingAddress"),
      userType: initialUserType,
      initialUserType,
      restriction: getRestriction(user),
      delegateOf: user.delegateOf?.map((delegate) => delegate.ID),
      travelArrangerOf: user.travelArrangerOf?.map((item) => item?.ID),
      travelArrangerOfInfo,
      costCenters: (user?.costCenters || []).map((cc) => cc.ID),
      defaultCostCenter: user.defaultCostCenter?.ID ?? null,
      defaultApprover: user.defaultApprover?.ID ?? UNASSIGNED,
      defaultApproverSchedule: user.defaultApproverSchedule?.map((item) => ({
        defaultApprover: item.defaultApprover?.ID ?? UNASSIGNED,
        effectiveDate: item.effectiveDate,
        fromEffectiveDate: item.fromEffectiveDate,
      })),
      reimbursementPolicy: isReimbursementsUserPolicyEnabled
        ? capitalize(user.reimbursementPolicy) || "Direct"
        : null,
      sendNotification: user.emailStatus !== "undeliverable",
      cardLimit: primaryCard?.limit?.toString() || null,
      primaryCard,
      isCreditProgram,
      formType: "edit",
      insightsViewerOfCostCenters: user.insightsViewerOf?.costCenters?.map((cc) => cc.ID),
      billing: user.billingAddress,
      editorRoles,
      toggles,
      partnerField: organization.partnerFields?.spotnana ? "spotnana" : null,
    };
  }, [
    user,
    primaryCard,
    isCreditProgram,
    editorRoles,
    toggles,
    organization.partnerFields?.spotnana,
  ]);

  const {
    fieldsData,
    entityError,
    refetch,
    rulesMap,
    actionsMap,
    dividersMap,
    filedRulesNormalizer,
    hasErrors,
  } = useDynamicForm({
    context: data,
    entityQuery: GET_USER_FORM,
    variables: {
      user: preparedUser,
    },
  });

  // getting all cost centers from GET_ME query
  const { costCenters: fullListOfCostCenters } = useMemo(
    () =>
      client.readQuery({
        query: gql`
          {
            costCenters @connection(key: "costCenterList") {
              ID
              name
            }
          }
        `,
      }),
    [client],
  );
  // we need that to not show only IDs of deactivated CCs
  const fieldsDataCopy = cloneDeep(fieldsData);
  const entity = fieldsDataCopy?.userForm?.user;
  if (user.defaultApprover?.ID && entity?.defaultApprover === user.defaultApprover?.ID) {
    // Show name instead of ID when page is just open
    entity.defaultApprover = user.defaultApprover;
  }

  const userCCs = entity?.costCenters;
  if (userCCs?.length) {
    entity.costCenters = fullListOfCostCenters.filter((cc) => userCCs.includes(cc.ID));
  }
  const userDefaultCC = entity?.defaultCostCenter;
  if (userDefaultCC) {
    entity.defaultCostCenter = fullListOfCostCenters.find((cc) => userDefaultCC === cc.ID);
  }

  const [form, setForm] = useState(null);
  const [hrisUnlinkedFields, setHrisUnlinkedFields] = useState([]);
  const { onChange } = useUserUpdate(form, data, refetch, preparedUser);

  const handleUpdateUser = () => {
    setShowRestrictedCenterAccessModal(false);
    updateUser({ variables: updateUserVariables });
  };

  const handleGoBack = useCallback(() => {
    const route = history?.location.pathname.includes("users")
      ? Routes.USER_INFO
      : Routes.GUEST_TRAVELER_INFO;

    const infoUserRoute = Routes.constructRoute(route, {
      id: match.params.id,
    });
    history.push(infoUserRoute);
  }, [history, match.params.id]);

  const proceedSubmit = useCallback(() => {
    setUserOrgs(null);
    setShowUpdateEmailConfirmationModal(false);

    form.validateFields({ force: true }, (err, values) => {
      if (!isEmpty(err)) {
        return;
      }
      if (!hasHRIS && !form.isFieldsTouched()) {
        handleGoBack();
        return;
      }
      if (!err) {
        const {
          billing,
          firstName,
          lastName,
          employeeID,
          emailAddress,
          phone,
          sendNotification,
          delegateOf: delegateOfObjects,
          travelArrangerOf: travelArrangerOfObjects,
          travelArrangerOfInfo,
          insightsViewerOfCostCenters,
          insightsForAllCostCenters,
          costCenters,
          cardLimit,
          defaultApprover,
          defaultApproverSchedule,
          reimbursementPolicy,
          defaultCostCenter,
          travelPolicies,
          userType,
          office,
          restriction,
          roles,
          entitlements,
        } = values;

        const defaultApproverID = defaultApprover?.ID ?? defaultApprover;
        const costCenterIDs = costCenters?.map((cc) => cc?.ID ?? cc).filter(isValidUUID);
        const defaultCostCenterID = defaultCostCenter?.ID ?? defaultCostCenter;

        let emailStatus = user?.emailStatus;
        if (sendNotification) {
          if (user?.emailStatus !== EmailStatuses.deliverable) {
            emailStatus = EmailStatuses.deliverable;
          }
        } else if (user?.emailStatus !== EmailStatuses.undeliverable) {
          emailStatus = EmailStatuses.undeliverable;
        }
        // TODO check why packages/center-connect-web/src/features/UserEditPage/UserEditForm.js:370
        const addEmailStatus = emailStatus === null;

        // TODO Falling back to USA because UX doesn't have an country input
        billing.country = user?.billingAddress?.country ?? "USA";

        const card =
          restriction !== GUEST_RESTRICTION.noAccess && primaryCard && isEditorFM
            ? { ID: primaryCard.ID, limit: convertToPennies(cardLimit) }
            : null;

        let spotnanaPersonaType;
        let loginRestricted = false;
        let userRoles;
        let delegateOf = null;
        let insightsViewerOf = null;
        let travelArrangerOf;
        let travelArrangerOfInfoInput;

        if (!isNil(restriction)) {
          spotnanaPersonaType = "GUEST";
          if (restriction === GUEST_RESTRICTION.noAccess) loginRestricted = true;
          if (restriction === GUEST_RESTRICTION.centerAndSpotnana) spotnanaPersonaType = "EMPLOYEE";
        }

        if (areEntitlementsEnabled) {
          const submitValues = getSubmitValuesFromEntitlements(
            restriction ? "guest" : "employee",
            entitlements,
          );

          userRoles = submitValues.userRoles;
          delegateOf = submitValues.delegateOf;
          insightsViewerOf = submitValues.insightsViewerOf;
          travelArrangerOf = submitValues.travelArrangerOf;
          travelArrangerOfInfoInput = submitValues.travelArrangerOfInfo;
        } else {
          userRoles = roles ?? [];

          if (!isNil(restriction)) {
            userRoles = [...userRoles, RoleCode.guestTraveler, RoleCode.SP];
          } else if (userType === "user") {
            userRoles = [...userRoles, RoleCode.SP];
            userRoles = userRoles.filter((role) => role !== RoleCode.guestTraveler);
          }

          delegateOf = delegateOfObjects?.map((dOf) => dOf?.ID ?? dOf);
          if (Array.isArray(delegateOf) && delegateOf.length > 0) {
            userRoles.push(RoleCode.expenseDelegate);
          } else {
            userRoles = userRoles.filter((role) => role !== RoleCode.expenseDelegate);
          }

          if (
            (Array.isArray(insightsViewerOfCostCenters) && insightsViewerOfCostCenters?.length) ||
            insightsForAllCostCenters
          ) {
            insightsViewerOf = insightsForAllCostCenters
              ? {
                  costCenterIDs: data.costCenters.map((costCenter) => costCenter.ID),
                }
              : {
                  costCenterIDs: insightsViewerOfCostCenters?.map((cc) => cc?.ID ?? cc),
                };

            userRoles.push(RoleCode.insightsViewer);
          } else {
            userRoles = userRoles.filter((role) => role !== RoleCode.insightsViewer);
          }

          travelArrangerOf = travelArrangerOfObjects?.map((item) => item?.ID ?? item);

          travelArrangerOfInfoInput = travelArrangerOfInfo;
          if (travelArrangerOfInfoInput?.costCenters && data?.costCenters) {
            const allCostCenters = union(
              data.costCenters,
              user?.travelArrangerOfInfo?.costCenters || [],
            );

            travelArrangerOfInfoInput.costCenters = travelArrangerOfInfoInput.costCenters.map(
              (id) => allCostCenters.find(({ ID }) => ID === id),
            );
          }

          if (travelArrangerOfInfoInput?.users) {
            travelArrangerOfInfoInput.users = travelArrangerOfInfoInput.users.map((ID) => ({
              ID,
            }));
          }
        }

        userRoles = [...new Set(userRoles)];

        const defaultApproverScheduleInput = defaultApproverSchedule
          ?.map(({ defaultApprover: approver, effectiveDate, ...item }) =>
            effectiveDate && approver
              ? {
                  ...item,
                  effectiveDate: effectiveDate.format("YYYY-MM-DD"),
                  defaultApproverID: approver === UNASSIGNED ? null : approver,
                }
              : null,
          )
          .filter(Boolean);

        const input = {
          billingAddress: billing,
          firstName,
          lastName,
          emailAddress,
          phone,
          undeliverableReason: user.undeliverableReason,
          employeeID,
          roles: userRoles,
          card,
          costCenterIDs,
          defaultCostCenterID,
          delegateOf,
          emailStatus,
          addEmailStatus,
          insightsViewerOf,
          travelArrangerOf,
          travelArrangerOfInfo: travelArrangerOfInfoInput,
          defaultApprover: {
            ID: defaultApproverID === UNASSIGNED ? null : defaultApproverID,
            ruleID: user?.defaultApprover?.ruleID ?? null,
          },
          // If user did not provide all data for the schedule, don't include schedule into update
          defaultApproverSchedule: defaultApproverScheduleInput?.length
            ? defaultApproverScheduleInput
            : undefined,
          reimbursementPolicy,
          travelPolicies,
          loginRestricted,
        };

        if (spotnanaPersonaType) input.spotnanaPersonaType = spotnanaPersonaType;
        if (office) {
          input.office = office;
        }

        const variables = {
          id: user.ID,
          input,
          flags: { approverPlannerEnabled, spotnanaDefaultApproverEnabled },
        };

        if (
          usersRef.current?.loginRestricted === false &&
          restriction === GUEST_RESTRICTION.noAccess
        ) {
          setUpdateUserVariables(variables);
          setShowRestrictedCenterAccessModal(true);
        } else {
          updateUser({ variables });
        }
      }
    });
  }, [
    form,
    hasHRIS,
    handleGoBack,
    user?.emailStatus,
    user?.billingAddress?.country,
    user?.undeliverableReason,
    user?.defaultApprover?.ruleID,
    user?.ID,
    user?.travelArrangerOfInfo?.costCenters,
    primaryCard,
    isEditorFM,
    areEntitlementsEnabled,
    approverPlannerEnabled,
    spotnanaDefaultApproverEnabled,
    data?.costCenters,
    updateUser,
  ]);

  useEffect(() => {
    if (isMultiEntityFeatureEnabled && userOrgs) {
      const isEmailAlreadyExistsInAnotherOrg = userOrgs.some(
        ({ orgID }) => orgID !== authUser.orgID,
      );
      if (isEmailAlreadyExistsInAnotherOrg) {
        setShowUpdateEmailConfirmationModal(true);
      } else {
        proceedSubmit();
      }
    }
  }, [userOrgs, authUser, isMultiEntityFeatureEnabled, proceedSubmit]);

  const handleSubmit = (e) => {
    e.preventDefault();

    if (isMultiEntityFeatureEnabled && form.isFieldTouched("emailAddress")) {
      const newEmail = form.getFieldValue("emailAddress");
      const isFMChangedOwnEmail = newEmail !== data?.user?.emailAddress && user.ID === authUserID;
      if (isFMChangedOwnEmail) {
        setShowChangeEmailModal(true);
      } else {
        getUsersByLoginID({
          variables: {
            loginID: newEmail,
          },
        });
      }
      return;
    }

    proceedSubmit();
  };

  const dynamicFormContext = useMemo(
    () => ({
      form,
      setForm,
      canEdit: true,
      fieldTypeMap: fieldTypeMap(hasHRIS),
      onChange,
      filedRulesNormalizer,
      rulesMap,
      actionsMap,
      dividersMap,
      hrisUnlinkedFields,
      setHrisUnlinkedFields,
      initialUserFromContext: cloneDeep(preparedUser),
      externalData: {
        ...data,
        userRoles,
      },
    }),
    [
      form,
      hasHRIS,
      onChange,
      filedRulesNormalizer,
      rulesMap,
      actionsMap,
      dividersMap,
      hrisUnlinkedFields,
      preparedUser,
      data,
      userRoles,
    ],
  );

  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [showRestrictedCenterAccessModal, setShowRestrictedCenterAccessModal] = useState(false);
  const [showChangeEmailModal, setShowChangeEmailModal] = useState(false);
  const [fmEmailIsChanging, setFmEmailIsChanging] = useState(false);
  const [updateUserVariables, setUpdateUserVariables] = useState(null);

  if (error || entityError || userRolesError) return <ComponentError size="large" />;

  const handleDeactivateSuccess = () => {
    const route = history?.location.pathname.includes("users")
      ? Routes.USERS
      : Routes.GUEST_TRAVELERS;

    history.replace(route);
  };

  const getActions = (oldDesign) => [
    <Button
      {...{
        id: "cancel-btn",
        key: "cancel-btn",
        type: oldDesign ? "cancel" : "quaternary",
        size: "large",
        onClick: handleGoBack,
      }}
    >
      {oldDesign ? "Discard changes" : "Cancel"}
    </Button>,
    <Button
      {...{
        id: "edit-user-btn",
        key: "edit-user-btn",
        "data-testid": "edit-user-btn",
        type: "primary",
        size: "large",
        loading: updateUserLoading || isUserOrgsLoading,
        htmlType: "submit",
        onClick: !oldDesign && handleSubmit,
        disabled: hasErrors,
      }}
    >
      Save
    </Button>,
  ];

  const renderAction = () => (
    <>
      <RowStyled>
        <Col>
          <Button
            ghost
            id="deactivate-user-btn"
            key="deactivate-user-btn"
            data-testid="deactivate-user-btn"
            type="danger"
            size="large"
            disabled={authUserID === (data?.user ?? {}).ID}
            onClick={() => setShowDeactivateModal(true)}
          >
            Deactivate user
          </Button>
        </Col>
      </RowStyled>
      <ActionsWrapper>
        <ActionsStyled items={getActions(true)} />
      </ActionsWrapper>
    </>
  );

  // Confirmation modal when FM changes own email
  const renderChangeSelfEmailConfirmationModal = () => (
    <ChangeEmailUserModal
      {...{
        onClose: () => {
          setShowChangeEmailModal(false);
          handleGoBack();
        },
        onChange: () => {
          setFmEmailIsChanging(true);
          setShowChangeEmailModal(false);
          proceedSubmit();
        },
      }}
    />
  );

  // Confirmation modal when FM changes email of another user and email already exists in another organization
  const renderUpdateEmailConfirmationModal = () => (
    <UpdateEmailConfirmationModal
      {...{
        newEmail: form.getFieldValue("emailAddress"),
        oldEmail: data?.user?.emailAddress,
        onSubmit: proceedSubmit,
        onClose: () => {
          setShowUpdateEmailConfirmationModal(false);
          setUserOrgs(null);
        },
      }}
    />
  );

  if (virtualCardsFeatureFlag) {
    return (
      <Container>
        <SkeletonStyled
          {...{
            loading,
            active: true,
            paragraph: skeletonProps,
          }}
        >
          <PageTitleStyled
            {...{
              goBack: handleGoBack,
              goBackTitle: data?.user?.fullName || " ",
              flex: true,
              actions: getActions(),
            }}
          >
            Edit user
          </PageTitleStyled>
          {fieldsData && (
            <DynamicFormContext.Provider value={dynamicFormContext}>
              <DynamicFormWrapper>
                <DynamicForm
                  {...{
                    fields: fieldsDataCopy?.userForm?.fields,
                    entity,
                    onSubmit: handleSubmit,
                  }}
                />
              </DynamicFormWrapper>
            </DynamicFormContext.Provider>
          )}
          {showChangeEmailModal && renderChangeSelfEmailConfirmationModal()}
          {showUpdateEmailConfirmationModal && renderUpdateEmailConfirmationModal()}
          {showRestrictedCenterAccessModal && (
            <RestrictedCenterAccessModal
              {...{
                userID: data?.user?.ID,
                onClose: () => setShowRestrictedCenterAccessModal(false),
                onSave: handleUpdateUser,
              }}
            />
          )}
        </SkeletonStyled>
      </Container>
    );
  }

  // Enable/disable reimbursementPolicy on UserEditForm
  if (
    !dwollaInfoLoading &&
    !loading &&
    fieldsData &&
    fieldsData.userForm.fields[ACCOUNT_INDEX].fields[REIMBURSEMENT_POLICY_INDEX]
  ) {
    fieldsData.userForm.fields[ACCOUNT_INDEX].fields[REIMBURSEMENT_POLICY_INDEX].isEnabled =
      !!orgDwollaCustomerInfo?.isDirectReimbursable;
  }

  return (
    <OldContainer>
      <OldSkeletonStyled
        {...{
          loading: dwollaInfoLoading || loading,
          active: true,
          paragraph: skeletonProps,
        }}
      >
        <PageTitle
          {...{
            goBack: handleGoBack,
            goBackTitle: data?.user?.fullName || " ",
          }}
        >
          Edit user
        </PageTitle>
        {fieldsData && (
          <DynamicFormContext.Provider value={dynamicFormContext}>
            <OldDynamicFormWrapper>
              <DynamicForm
                {...{
                  fields: fieldsDataCopy?.userForm?.fields,
                  entity,
                  actions: renderAction,
                  onSubmit: handleSubmit,
                }}
              />
            </OldDynamicFormWrapper>
          </DynamicFormContext.Provider>
        )}
        {showChangeEmailModal && renderChangeSelfEmailConfirmationModal()}
        {showDeactivateModal && (
          <DeactivateUserModal
            {...{
              userID: data?.user?.ID,
              userName: data?.user?.fullName ?? "",
              roles: data?.user?.roles ?? [],
              onClose: () => setShowDeactivateModal(false),
              onDeactivate: handleDeactivateSuccess,
            }}
          />
        )}
        {showUpdateEmailConfirmationModal && renderUpdateEmailConfirmationModal()}
        {showRestrictedCenterAccessModal && (
          <RestrictedCenterAccessModal
            {...{
              userID: data?.user?.ID,
              onClose: () => setShowRestrictedCenterAccessModal(false),
              onSave: handleUpdateUser,
            }}
          />
        )}
      </OldSkeletonStyled>
    </OldContainer>
  );
};

UserEditPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
  authUser: PropTypes.object,
};

export default withUserAuth(UserEditPage);
