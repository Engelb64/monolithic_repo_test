import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation as useTanstackMutation } from "@tanstack/react-query";
import dayjs from "dayjs";
import gql from "graphql-tag";
import { get, intersection, isEmpty, isNil, uniq } from "lodash";
import PropTypes from "prop-types";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";

import { Permissions, RoleCode } from "@core/access-checker";
import { CardBehavior } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import { Button, Notifier } from "@core/ui-legacy";
import { convertToPennies } from "@core/ui-legacy/utils";

import withUserAuth from "../../common/core-refactor/withUserAuth";
import DynamicFormContext from "../../common/DynamicFormContext";
import { useDynamicForm } from "../../common/useDynamicForm";
import { userHasFeatures } from "../../common/userHasFeatures";
import useUserUpdate from "../../common/useUserUpdate";
import { createScheduleObject } from "../../components/CardControlsSidebar/utils";
import ComponentError from "../../components/ComponentError";
import DynamicForm from "../../components/DynamicForm";
import { userTypeEnum } from "../../components/DynamicForm/CardField";
import { UNASSIGNED } from "../../components/DynamicForm/DropDownListField";
import { getSubmitValuesFromEntitlements } from "../../components/DynamicForm/Entitlements/utils";
import fieldTypeMap from "../../components/DynamicForm/FieldTypesMap";
import PageTitle from "../../components/PageTitle";
import CreateEmailConfirmationModal from "../../components/UserModals/CreateEmailConfirmationModal";
import { CREATE_USER } from "../../services/graphql/mutations";
import {
  GET_COST_CENTERS_LIST,
  GET_USER_FORM,
  GET_USER_ORGS,
  GET_USERS,
} from "../../services/graphql/queries";
import { createCardSchedulesBulk } from "../../services/rest/schedules/api";
import { getCardProgram, sortData } from "../../utils";
import { GUEST_RESTRICTION } from "../../utils/constants";
import { useHasAccessToUserCard, useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { getPartners } from "../../utils/tmc";
import skeletonProps from "./skeleton";
import {
  ActionsStyled,
  ActionsWrapper,
  Container,
  DynamicFormWrapper,
  OldContainer,
  OldDynamicFormWrapper,
  OldSkeletonStyled,
  PageTitleStyled,
  SkeletonStyled,
} from "./styledComponents";

export const GET_PAGE_CONTEXT = gql`
  query pageContext(
    $orgID: ID!
    $withTravelPolicies: Boolean!
    $tmc: String
    $withOffices: Boolean!
  ) {
    costCenters(archived: false, applyConstraints: "users") {
      ID
      name
    }
    travelPolicies(orgID: $orgID) @include(if: $withTravelPolicies) {
      ID
      name
      isDefault
    }
    offices(tmc: $tmc) @include(if: $withOffices) {
      id
      name
    }
  }
`;

export const GET_DELEGATE_OF = gql`
  {
    me {
      ID
      delegateOf {
        ID
        avatarURI
        firstName
        fullName @client
        lastName
      }
    }
  }
`;

const limit = 25;

const getErrorCode = (e) =>
  e?.graphQLErrors?.[0]?.errorType ? Number(e.graphQLErrors[0].errorType) : null;

const UserCreatePage = (props) => {
  const {
    authUser: {
      organization,
      toggles,
      roles: authUserRoles,
      ID: authUserID,
      permissions: authUserPermissions,
    },
    history,
  } = props;
  const isMultiEntityFeatureEnabled = userHasFeatures(toggles, [featureFlags.MULTI_ENTITY]);
  const areEntitlementsEnabled = useFlag("release-entitlements");
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  const cardPrograms = get(organization, "cardPrograms");
  const creatorType = get(history, "location.state.creatorType", RoleCode.FM);
  const { data, loading, error } = useQuery(GET_PAGE_CONTEXT, {
    variables: {
      orgID: organization.ID,
      withTravelPolicies: !isEmpty(getPartners(organization.partnerFields)),
      tmc: "spotnana",
      withOffices: !!organization.partnerFields?.spotnana,
    },
  });

  const approverPlannerEnabled = useFlag("release-effective-approver");

  const [userOrgs, setUserOrgs] = useState(null);
  const [showCreateEmailConfirmationModal, setShowCreateEmailConfirmationModal] = useState(false);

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

  const createSchedulesMutation = useTanstackMutation({
    mutationFn: createCardSchedulesBulk,
  });

  const refetchQueries = [{ query: GET_COST_CENTERS_LIST }];
  if (intersection(authUserRoles, [RoleCode.travelArranger, RoleCode.TM]).length) {
    refetchQueries.push({ query: GET_DELEGATE_OF });
  }

  // User object is empty because we are creating a new user
  const canIssueBasedOnPermission = useHasAccessToUserCard(Permissions.cards.action.issue, {});
  const canIssueBasedOnRole = useIsUserEntitledTo({
    roles: [RoleCode.FM, RoleCode.TM, RoleCode.travelArranger],
  });

  const canIssueOrRequestCard = canIssueBasedOnRole || canIssueBasedOnPermission;

  const preparedUser = useMemo(
    () => ({
      formType: "create",
      billing: {
        address: organization?.shippingAddress?.address1,
        address2: organization?.shippingAddress?.address2,
        state: organization?.shippingAddress?.state,
        city: organization?.shippingAddress?.city,
        postalCode: organization?.shippingAddress?.postalCode,
      },
      roles: [RoleCode.SP],
      toggles,
      creatorType,
      creatorRoles: authUserRoles,
      creatorPermissions: authUserPermissions,
      userType: [RoleCode.TM, RoleCode.travelArranger].includes(creatorType)
        ? userTypeEnum.guest
        : userTypeEnum.user,
      partnerField: organization?.partnerFields?.spotnana ? "spotnana" : null,
      issueCardSectionToggle: canIssueOrRequestCard,
      disableCardSection: !canIssueOrRequestCard,
    }),
    [organization, toggles, creatorType, authUserRoles, canIssueOrRequestCard, authUserPermissions],
  );

  const handleRedirectAllUsers = useCallback(() => {
    if ([RoleCode.TM, RoleCode.travelArranger].includes(creatorType)) {
      history.replace(Routes.GUEST_TRAVELERS);
    } else {
      history.replace(Routes.USERS);
    }
  }, [creatorType, history]);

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
  const [form, setForm] = useState(null);
  const [areSchedulesLoading, setAreSchedulesLoading] = useState(false);

  const handleSetCardSchedules = useCallback(
    async (card) => {
      const {
        isTemporaryLimitOpen,
        temporaryCardLimit,
        temporaryCardLimitDateRange,
        temporaryCardLimitDateRangeType,
        autoCloseDate,
        scheduledLockStartDate,
        scheduledLockEndDate,
        isAutoCloseOpen,
        isCardLockOpen,
        frequency,
      } = form.getFieldsValue();

      const schedules = [];

      if (isTemporaryLimitOpen) {
        const schedule = {
          type: "limit-change",
          effectiveDate: temporaryCardLimitDateRange?.from,
          endDate: temporaryCardLimitDateRange?.to,
          limit: temporaryCardLimit,
        };
        if (temporaryCardLimitDateRangeType === "default" && frequency !== "neverReset") {
          schedule.effectiveDate = dayjs().startOf("day").toDate();
          schedule.endDate = dayjs().startOf("day").endOf("month").add(1, "day").toDate();
        }
        schedules.push(createScheduleObject(schedule));
      }

      if (isAutoCloseOpen) {
        const schedule = createScheduleObject({
          type: "close",
          effectiveDate: autoCloseDate,
        });
        schedules.push(schedule);
      }
      if (isCardLockOpen) {
        const schedule = createScheduleObject({
          type: "admin-lock",
          effectiveDate: scheduledLockStartDate,
          endDate: scheduledLockEndDate,
        });
        schedules.push(schedule);
      }

      if (schedules.length) {
        try {
          setAreSchedulesLoading(true);
          await createSchedulesMutation.mutateAsync([
            {
              cardID: card.ID,
              schedules,
            },
          ]);
        } catch {
          Notifier.notification({
            type: "error",
            message: "Create card schedules",
            description: "Failed to create card schedules.",
          });
        } finally {
          setAreSchedulesLoading(false);
        }
      }
    },
    [createSchedulesMutation, form],
  );

  const [createUser, { loading: createUserLoading }] = useMutation(CREATE_USER, {
    refetchQueries,
    update: (proxy, { data: { createUser: createUserData } }) => {
      try {
        const result = proxy.readQuery({ query: GET_USERS });
        // TODO: Refactor logic to insert into collection into a reusable util func
        result.users.items.push(createUserData);
        result.users.items = sortData(result.users.items, ["firstName", "lastName"]);
        const shouldPopLastUser =
          result.users.items.length > limit && result.users.items.length % limit > 0;
        if (shouldPopLastUser) {
          result.users.items.pop();
        }
        proxy.writeQuery({
          query: GET_USERS,
          data: { ...result },
        });
      } catch (err) {
        window.console.error(err);
      }
    },
    onCompleted: async (result) => {
      const card = result.createUser?.cardItems?.[0];
      if (card) {
        await handleSetCardSchedules(card);
      }
      Notifier.notification({
        type: "success",
        message: "Create new user",
        description: "New user created successfully.",
      });
      handleRedirectAllUsers();
    },
    onError: (err) => {
      let errorDescription = "Failed to create new user. Please try again.";
      if (err.message.includes("loginID")) {
        errorDescription = "A user with this email address already exists.";
      }
      if (err.message) {
        errorDescription = err.message
          .replace("Error:", "")
          .replace("GraphQL error:", "")
          .replace("Invalid request. ", "");
      }
      Notifier.notification({
        type: "error",
        message: "Create new user",
        description: errorDescription,
      });
    },
  });

  const { onChange } = useUserUpdate(form, data, refetch, preparedUser);

  const proceedSubmit = useCallback(() => {
    form.validateFields((err, values) => {
      if (!err) {
        const {
          billing,
          issueCard,
          firstName,
          lastName,
          employeeID,
          emailAddress,
          costCenters,
          defaultCostCenter,
          delegateOf,
          travelArrangerOf,
          travelArrangerOfInfo,
          insightsViewerOfCostCenters,
          roles,
          cardLimit,
          defaultApprover,
          defaultApproverSchedule,
          restriction,
          phone,
          travelPolicies,
          userType,
          insightsForAllCostCenters,
          issueCardSectionToggle,
          customCardName,
          cardFormat: _cardFormat,
          cardRequestPurpose,
          office,
          sendNotification,
          frequency,
          entitlements,
          cadence,
          templateID,
        } = values;

        const selectCardProgram = (programs) => getCardProgram(programs);
        const selectedCardProgram = cardPrograms && selectCardProgram(cardPrograms);

        const billingAddress = {
          address: billing.address.trim(),
          address2: billing.address2?.trim(),
          state: billing.state,
          postalCode: billing.postalCode,
          city: billing.city,
          country: organization?.shippingAddress?.country ?? "USA", // Falling back to org country because UX doesn't have a country input
        };

        let cardDetails = null;
        if (issueCard || issueCardSectionToggle) {
          let cardFormat = _cardFormat;
          let cardBehavior = "standard";
          if (_cardFormat === "singleTransaction") {
            cardFormat = "virtual";
            cardBehavior = _cardFormat;
          }
          if (frequency === "neverReset") {
            cardBehavior = frequency;
          }
          if (hasAdvancedCardControls) {
            cardBehavior = CardBehavior.customCycle;
          }
          cardDetails = {
            address: billingAddress,
            limit: convertToPennies(cardLimit),
            cardProgramInstanceID: selectedCardProgram.ID,
            cardFormat,
            cardBehavior,
            firstName: customCardName?.firstName,
            lastName: customCardName?.lastName,
          };
          if (hasAdvancedCardControls && templateID) {
            cardDetails.templateID = templateID;
          }
          if (hasAdvancedCardControls && cadence && cardBehavior === CardBehavior.customCycle) {
            cardDetails.cadence = cadence;
          }
          if (userType === userTypeEnum.guest && !authUserRoles.includes(RoleCode.FM)) {
            cardDetails.requestor = authUserID;
            cardDetails.requestPurpose = cardRequestPurpose;
          }
        }

        let spotnanaPersonaType;
        let userRoles;
        let loginRestricted = false;
        let insightsViewerOf = null;
        let delegateOfInput = null;
        let travelArrangerOfInput = null;
        let travelArrangerOfInfoInput = null;

        if (restriction) {
          spotnanaPersonaType = "GUEST";
          if (restriction === GUEST_RESTRICTION.noAccess) {
            loginRestricted = true;
          }

          if (restriction === GUEST_RESTRICTION.centerAndSpotnana) {
            spotnanaPersonaType = "EMPLOYEE";
          }
        }

        if (areEntitlementsEnabled) {
          const submitValues = getSubmitValuesFromEntitlements(
            restriction ? "guest" : "employee",
            entitlements,
          );

          userRoles = submitValues.userRoles;
          delegateOfInput = submitValues.delegateOf;
          insightsViewerOf = submitValues.insightsViewerOf;
          travelArrangerOfInput = submitValues.travelArrangerOf;
          travelArrangerOfInfoInput = submitValues.travelArrangerOfInfo;
        } else {
          delegateOfInput = delegateOf;
          travelArrangerOfInput = travelArrangerOf;
          travelArrangerOfInfoInput = travelArrangerOfInfo;
          userRoles = isNil(restriction) ? roles : [RoleCode.guestTraveler, RoleCode.SP];

          if (Array.isArray(delegateOf) && delegateOf?.length) {
            userRoles.push(RoleCode.expenseDelegate);
          }

          if (
            Array.isArray(insightsViewerOfCostCenters) &&
            insightsViewerOfCostCenters?.length &&
            !insightsForAllCostCenters
          ) {
            insightsViewerOf = {
              costCenterIDs: insightsViewerOfCostCenters?.map((cc) => get(cc, "ID", cc)),
            };

            userRoles.push(RoleCode.insightsViewer);
          }

          if (insightsForAllCostCenters) {
            insightsViewerOf = {
              costCenterIDs: data.costCenters.map((costCenter) => costCenter.ID),
            };

            userRoles.push(RoleCode.insightsViewer);
          }

          userRoles = uniq(userRoles);

          if (travelArrangerOfInfoInput?.costCenters && data?.costCenters) {
            travelArrangerOfInfoInput.costCenters = travelArrangerOfInfoInput.costCenters.map(
              (id) => data?.costCenters.find(({ ID }) => ID === id),
            );
          }

          if (travelArrangerOfInfoInput?.users) {
            travelArrangerOfInfoInput.users = travelArrangerOfInfoInput.users.map((ID) => ({
              ID,
            }));
          }
        }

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
          orgID: organization.ID,
          billingAddress,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          employeeID,
          emailAddress,
          loginID: emailAddress,
          roles: userRoles,
          card: cardDetails,
          costCenterIDs: costCenters,
          defaultApprover: {
            ID: defaultApprover === UNASSIGNED ? null : defaultApprover,
            ruleID: null,
          },
          // If user did not provide all data for the schedule, don't include schedule into update
          defaultApproverSchedule: defaultApproverScheduleInput?.length
            ? defaultApproverScheduleInput
            : undefined,
          defaultCostCenterID: defaultCostCenter,
          insightsViewerOf,
          delegateOf: delegateOfInput,
          travelArrangerOfInfo: travelArrangerOfInfoInput,
          travelArrangerOf: travelArrangerOfInput,
          spotnanaPersonaType,
          phone,
          travelPolicies,
          loginRestricted,
          emailsDisabled: sendNotification === false,
        };
        if (office) {
          input.office = office;
        }

        createUser({ variables: { input, flags: { approverPlannerEnabled } } });
      }

      setShowCreateEmailConfirmationModal(false);
      setUserOrgs(null);
    });
  }, [
    approverPlannerEnabled,
    areEntitlementsEnabled,
    authUserID,
    authUserRoles,
    cardPrograms,
    createUser,
    data?.costCenters,
    form,
    organization.ID,
  ]);

  useEffect(() => {
    if (isMultiEntityFeatureEnabled && userOrgs) {
      const isEmailAlreadyExistsInAnotherOrg = userOrgs.some(
        ({ orgID }) => orgID !== organization.ID,
      );
      if (isEmailAlreadyExistsInAnotherOrg) {
        setShowCreateEmailConfirmationModal(true);
      } else {
        proceedSubmit();
      }
    }
  }, [userOrgs, organization, isMultiEntityFeatureEnabled, proceedSubmit]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isMultiEntityFeatureEnabled) {
      const newEmail = form.getFieldValue("emailAddress");
      getUsersByLoginID({
        variables: {
          loginID: newEmail,
        },
      });
      return;
    }

    proceedSubmit();
  };

  const dynamicFormContext = useMemo(
    () => ({
      form,
      setForm,
      canEdit: true,
      fieldTypeMap,
      onChange,
      filedRulesNormalizer,
      initialUserFromContext: {},
      rulesMap,
      actionsMap,
      dividersMap,
      externalData: data,
    }),
    [form, onChange, filedRulesNormalizer, rulesMap, actionsMap, dividersMap, data],
  );

  const renderCreateEmailConfirmationModal = () => (
    <CreateEmailConfirmationModal
      {...{
        email: form.getFieldValue("emailAddress"),
        onSubmit: proceedSubmit,
        onClose: () => {
          setShowCreateEmailConfirmationModal(false);
          setUserOrgs(null);
        },
      }}
    />
  );

  if (error || entityError) return <ComponentError size="large" />;

  if (userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD])) {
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
              goBack: handleRedirectAllUsers,
              goBackTitle: [RoleCode.TM, RoleCode.travelArranger].includes(creatorType)
                ? "Guests"
                : "Users",
              flex: true,
              actions: [
                <Button
                  {...{
                    id: "cancel-btn",
                    key: "cancel-btn",
                    type: "quaternary",
                    size: "large",
                    onClick: handleRedirectAllUsers,
                    role: "button",
                    "aria-label": "Cancel creating user",
                  }}
                >
                  Cancel
                </Button>,
                <Button
                  {...{
                    id: "create-new-user-btn",
                    key: "create-new-user-btn",
                    "data-testid": "create-new-user-btn",
                    type: "primary",
                    size: "large",
                    loading: createUserLoading || isUserOrgsLoading || areSchedulesLoading,
                    onClick: handleSubmit,
                    disabled: hasErrors,
                    role: "button",
                    "aria-label": "Create new user",
                  }}
                >
                  Create user
                </Button>,
              ],
            }}
          >
            Create {[RoleCode.TM, RoleCode.travelArranger].includes(creatorType) ? "guest" : "user"}
          </PageTitleStyled>
          {fieldsData && (
            <DynamicFormContext.Provider
              {...{
                value: dynamicFormContext,
              }}
            >
              <DynamicFormWrapper>
                <DynamicForm
                  {...{
                    fields: fieldsData?.userForm?.fields,
                    entity: fieldsData?.userForm?.user,
                    onSubmit: handleSubmit,
                  }}
                />
              </DynamicFormWrapper>
            </DynamicFormContext.Provider>
          )}
          {showCreateEmailConfirmationModal && renderCreateEmailConfirmationModal()}
        </SkeletonStyled>
      </Container>
    );
  }
  const renderAction = () => (
    <ActionsWrapper>
      <ActionsStyled
        {...{
          items: [
            <Button
              {...{
                id: "cancel-btn",
                key: "cancel-btn",
                type: "cancel",
                size: "large",
                onClick: handleRedirectAllUsers,
                role: "button",
                "aria-label": "Cancel creating user",
              }}
            >
              Cancel
            </Button>,
            <Button
              {...{
                id: "create-new-user-btn",
                key: "create-new-user-btn",
                "data-testid": "create-new-user-btn",
                type: "primary",
                size: "large",
                loading: createUserLoading,
                htmlType: "submit",
                disabled: hasErrors,
                role: "button",
                "aria-label": "Save new user",
              }}
            >
              Save
            </Button>,
          ],
        }}
      />
    </ActionsWrapper>
  );
  return (
    <OldContainer>
      <OldSkeletonStyled
        {...{
          loading,
          active: true,
          paragraph: skeletonProps,
        }}
      >
        <PageTitle
          {...{
            goBack: handleRedirectAllUsers,
            goBackTitle: "Users",
          }}
        >
          Create new user
        </PageTitle>
        {fieldsData && (
          <DynamicFormContext.Provider
            {...{
              value: dynamicFormContext,
            }}
          >
            <OldDynamicFormWrapper>
              <DynamicForm
                {...{
                  fields: fieldsData?.userForm?.fields,
                  entity: fieldsData?.userForm?.user,
                  actions: renderAction,
                  onSubmit: handleSubmit,
                }}
              />
            </OldDynamicFormWrapper>
          </DynamicFormContext.Provider>
        )}
        {showCreateEmailConfirmationModal && renderCreateEmailConfirmationModal()}
      </OldSkeletonStyled>
    </OldContainer>
  );
};

UserCreatePage.propTypes = {
  authUser: PropTypes.object,
  history: PropTypes.object,
};

export default withUserAuth(UserCreatePage);
