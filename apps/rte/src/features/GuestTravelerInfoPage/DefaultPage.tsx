import { useMemo, useState } from "react";
import { isEmpty, omit, orderBy } from "lodash";
import memoize from "memoize-one";
import { useMutation, useQuery } from "react-apollo";

import { RoleCode } from "@core/access-checker";
import { Card, Col, FormattedNumber, Notifier, Row } from "@core/ui-legacy";
import colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import DynamicFormContext from "../../common/DynamicFormContext";
import { useDynamicForm } from "../../common/useDynamicForm";
import { userHasFeatures } from "../../common/userHasFeatures";
import CardApprovalRequestModal from "../../components/CardModals/CardApprovalRequestModal";
import IssueCardModal from "../../components/CardModals/IssueCardModal";
import CardPreviewWrapper from "../../components/CardPreview/CardPreviewWrapper";
import ComponentError from "../../components/ComponentError";
import DeactivateUserModal from "../../components/DeactivationUserModal";
import DynamicForm from "../../components/DynamicForm";
import fieldTypeMap from "../../components/DynamicForm/FieldTypesMap";
import PageTitle from "../../components/PageTitle";
import { Desktop } from "../../components/Responsive";
import {
  GET_USER_FORM,
  GET_USER_FULLNAMES,
  GET_USER_INFO,
  REACTIVATE_USER,
} from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { canIssueCards, getActiveCards } from "../../utils";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import FeatureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { getPartners } from "../../utils/tmc";
import { ActionsStyled, BlueLinkStyled, SectionStyled } from "../UserInfoPage/UserInfoPage-styled";
import {
  ActionBtnStyled,
  ActionButtonsWrapper,
  CardActionBtnStyled,
  DeactivateButton,
  DefaultPageWrapper,
  DynamicFormWrapper,
  HeadingStyled,
  OverlineLabelStyled,
  ReactivateButton,
  TextStyled,
} from "./styledComponents";
import { ActionsEnum, type GuestTravelerInfoPageProps } from "./types";

const DefaultPage = ({ history, match, authUser }: GuestTravelerInfoPageProps) => {
  const {
    organization: { partnerFields, cardPrograms, currencyCode },
    toggles,
    roles: authUserRoles,
  } = authUser;

  const isFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  const [action, setAction] = useState();

  const { data, loading, error } = useQuery(GET_USER_INFO, {
    variables: {
      id: match.params.id,
      orgID: authUser.organization.ID,
      withTravelPolicies: !isEmpty(getPartners(partnerFields)),
      tmc: "spotnana",
      withOffices: !!partnerFields?.spotnana,
      showcarditems: true,
    },
    fetchPolicy: "network-only",
  });

  const [updateUser, { loading: loadingOnUpdate }] = useMutation(REACTIVATE_USER, {
    refetchQueries: [
      {
        query: GET_USER_FULLNAMES,
        variables: { limit: -1, archived: false },
      },
    ],
  });

  const {
    ID,
    firstName,
    lastName,
    fullName,
    cardItems,
    archived,
    costCenters,
    defaultCostCenter,
    cardOrdering,
    billingAddress,
    loginRestricted,
    roles,
  } = data?.user ?? {};
  const isLoading = !data?.user && loading;

  const activeCards = useMemo(() => getActiveCards(cardItems), [cardItems]);
  const canIssue = useMemo(
    () => canIssueCards(cardPrograms, activeCards),
    [cardPrograms, activeCards],
  );

  const activeCostCentersSet = new Set((data?.costCenters ?? []).map((x) => x.ID));

  const handleDeactivateSuccess = () => {
    history.replace(Routes.GUEST_TRAVELERS);
  };

  const handleOnEditUser = () => {
    const editUserRoute = Routes.constructRoute(Routes.GUEST_TRAVELER_EDIT, {
      id: ID,
    });
    history.push(editUserRoute);
  };

  const handleOnReactivateUser = () => {
    const mutationParams = {
      variables: { id: ID },
    };
    updateUser(mutationParams)
      .then(() => {
        Notifier.notification({
          type: "success",
          message: "User reactivated",
          description: `The user ${fullName} was reactivated.`,
        });
      })
      .catch(() => {
        Notifier.notification({
          type: "error",
          message: "Error",
          description:
            "We have encountered an issue reactivating this user, please contact Center Support at support@getcenter.com.",
        });
      });
  };

  const getUserCostCenters = () => {
    if (!Array.isArray(costCenters)) return null;
    if (costCenters.length === 0) {
      return "None assigned";
    }
    const filteredCostCenters = costCenters.filter((item) => activeCostCentersSet.has(item.ID));
    const defaultCostCenterID = defaultCostCenter?.ID ?? null;
    const userCCs = orderBy(
      filteredCostCenters.map(({ ID: ccID, name }) => {
        const isDefault = ccID === defaultCostCenterID;
        return {
          name: isDefault ? `${name} (default)` : name,
          isDefault,
        };
      }),
      ["isDefault", "name"],
      ["desc", "asc"],
    );
    return userCCs.map(({ name }) => name).join(", ");
  };

  const toggleModal = (card, newAction) => {
    setAction(newAction);
  };

  const handleOnDeactivateUser = () => {
    toggleModal(null, ActionsEnum.deactivateUser);
  };

  const handleCreateCardRequest = () => {
    toggleModal(null, ActionsEnum.createCardRequest);
  };

  const handleIssueCard = () => {
    toggleModal(null, ActionsEnum.issueCard);
  };

  const userCostCenters = memoize(() => getUserCostCenters())();

  const handleSendWelcomeEmail = () => {
    API.sendWelcomeEmail(ID)
      .then(() =>
        Notifier.notification({
          type: "success",
          message: `Send welcome email`,
          description: `${fullName} has been sent a welcome email`,
        }),
      )
      .catch(() => {
        Notifier.notification({
          type: "error",
          message: "Send welcome email",
          description: "Oops. There was a problem sending the welcome email. Please try again.",
        });
      });
  };

  const handleIssueCardSuccess = (name) => {
    toggleModal(null, null);
    Notifier.notification({
      type: "success",
      message: `Card issued to ${name}`,
      description: `New CenterCard for ${name} is being sent to company address.`,
    });
  };

  const handleCreateCardRequestSuccess = (name) => {
    toggleModal(null, null);
    Notifier.notification({
      type: "success",
      message: `Card requested to ${name}`,
      description: `New CenterCard requested for ${name}.`,
    });
  };

  const handleOnRedirectMyApprovalsCards = () => {
    history.push(Routes.MY_APPROVALS_CARDS);
  };

  const renderActionButtons = () => (
    <>
      {!archived && !loginRestricted && (
        <ActionBtnStyled
          {...{
            id: "send-welcome-email-btn",
            key: "send-welcome-email-btn",
            "data-testid": "send-welcome-email-btn",
            type: "primary",
            size: "large",
            icon: "mail",
            onClick: handleSendWelcomeEmail,
          }}
        >
          Send Welcome Email
        </ActionBtnStyled>
      )}
      <ActionBtnStyled
        id="edit-btn"
        key="edit-btn"
        data-testid="edit-user-btn"
        type="primary"
        size="large"
        disabled={archived}
        onClick={handleOnEditUser}
      >
        Edit info
      </ActionBtnStyled>
    </>
  );

  const [form, setForm] = useState(null);

  const user = useMemo(() => data?.user ?? {}, [data]);
  const offices = useMemo(() => data?.offices ?? [], [data]);

  const capitalizeFirst = (s) => {
    if (!s) return "Unknown";
    return s[0].toUpperCase() + s.slice(1);
  };

  const preparedUser = useMemo(() => {
    if (isEmpty(user)) return null;
    return {
      ...omit(user, ["insightsViewerOf", "billingAddress", "integrationInfo", "cardOrdering"]),
      delegateOf:
        (user.delegateOf ?? []).map(({ fullName: name }) => name).join(", ") || "None assigned",
      travelArrangerOf:
        (user.travelArrangerOf ?? []).map(({ fullName: name }) => name).join(", ") ||
        "None assigned",
      costCenters: userCostCenters,
      defaultCostCenter: user.defaultCostCenter?.ID ?? null,
      defaultApprover: user.defaultApprover?.name || "No approver selected",
      sendNotification: user.emailStatus !== "undeliverable",
      emailStatus: capitalizeFirst(user.emailStatus),
      formType: "guestDetails",
      insightsViewerOfCostCenters:
        (user.insightsViewerOf?.costCenters ?? []).map(({ name }) => name).join(", ") ||
        "None assigned",
      billing: user.billingAddress,
      spotnanaPersonaType: user.integrationInfo?.spotnana?.persona,
      toggles,
      partnerField: partnerFields?.spotnana ? "spotnana" : null,
    };
  }, [offices, partnerFields?.spotnana, toggles, user, userCostCenters]);

  const renderCardHeader = () => <HeadingStyled as="h4">CenterCard</HeadingStyled>;

  const getActions = (card) => {
    if (loginRestricted || card) return;
    const getBtn = (params, text) => (
      <CardActionBtnStyled {...params} size="large">
        {text}
      </CardActionBtnStyled>
    );

    const issueCardRequestBtn = getBtn(
      {
        id: "issue-card-request-btn",
        key: "issue-card-request-btn",
        icon: "credit-card",
        "data-testid": "issue-card-request-btn",
        onClick: () => handleCreateCardRequest(),
      },
      "Request card",
    );

    const issueCardBtn = getBtn(
      {
        id: "issue-card-btn",
        key: "issue-card-btn",
        icon: "credit-card",
        "data-testid": "issue-card-btn",
        onClick: () => handleIssueCard(),
      },
      "Issue card",
    );

    if (authUserRoles?.includes(RoleCode.FM)) {
      return [issueCardBtn];
    }

    return [issueCardRequestBtn];
  };

  const renderField = (label, value) => {
    if (!value) return null;
    const opacity = archived ? 0.4 : 1;
    const styleLabel = { fontSize: "0.75rem", fontWeight: 700, opacity };
    const styleText = {
      fontSize: "0.875rem",
      fontWeight: "normal",
      color: colors.midnight,
      opacity,
    };
    return (
      <OverlineLabelStyled
        label={label}
        text={value}
        styleLabel={styleLabel}
        styleText={styleText}
      />
    );
  };

  const renderCardLimit = (card) => {
    const { limit } = card;
    if (limit) {
      return renderField(
        "Limit",
        <FormattedNumber value={limit} decimalPrecision={0} currencyCode={currencyCode} />,
      );
    }
    // TODO: If there is no active card do we show limit?
    return null;
  };

  const renderCardDetails = (card) => {
    if (!card) return null;
    const { last4, typeLabel } = card;
    if (last4 && typeLabel) {
      return (
        <Row gutter={48}>
          <Desktop>
            <Col md={10} lg={10}>
              <CardPreviewWrapper {...{ card, fullName }} />
            </Col>
          </Desktop>
          <Col md={14} lg={12}>
            {renderField("Card", `${typeLabel} (…${last4})`)}
            {renderCardLimit(card)}
          </Col>
        </Row>
      );
    }
    return null;
  };

  const renderCards = () => {
    const renderCard = (card, key, isCardRequested = false) => (
      <SectionStyled key={`${card?.ID}${key}`}>
        <Card loading={isLoading || entityLoading}>
          <Row gutter={24}>
            <Col span={8}>{renderCardHeader()}</Col>
          </Row>
          {renderCardDetails(card)}
          {isCardRequested ? (
            isFM ? (
              <>
                <TextStyled>
                  Request is pending approval. Please review the request from My Approvals.
                </TextStyled>
                <BlueLinkStyled
                  id="card-approval-requested"
                  onClick={handleOnRedirectMyApprovalsCards}
                >
                  Click here to review
                </BlueLinkStyled>
              </>
            ) : (
              <TextStyled>
                Request is submitted. Card will be issued to the cardholder once approved.
              </TextStyled>
            )
          ) : (
            <ActionsStyled items={getActions(card)} />
          )}
        </Card>
      </SectionStyled>
    );

    const showEmptyCard = renderCard(null, "issue-new-card-request");
    const showAvailableCards = activeCards.map((card, idx) => renderCard(card, idx));
    if (
      cardOrdering?.status === "cardApprovalRequested" &&
      !userHasFeatures(authUser.toggles, [FeatureFlags.VIRTUAL_MULTI_CARD])
    ) {
      return renderCard(null, "card-request-approval", true);
    }
    // Check if there are no cards in any existing card programs
    if (canIssue && !showAvailableCards.length) {
      return showEmptyCard;
    }

    return [showAvailableCards, canIssue && showEmptyCard];
  };

  const { fieldsData, entityError, filedRulesNormalizer, actionsMap, dividersMap, entityLoading } =
    useDynamicForm({
      context: data,
      entityQuery: GET_USER_FORM,
      variables: {
        user: preparedUser,
      },
    });

  const renderModals = () => {
    const showDeactivateModal = action === ActionsEnum.deactivateUser;
    const showCreateCardRequestModal = action === ActionsEnum.createCardRequest;
    const showIssueCardModal = action === ActionsEnum.issueCard;
    return (
      <>
        {showDeactivateModal && (
          <DeactivateUserModal
            {...{
              userID: ID,
              userName: fullName,
              roles,
              onClose: () => toggleModal(null, null),
              onDeactivate: handleDeactivateSuccess,
            }}
          />
        )}
        {showCreateCardRequestModal && (
          <CardApprovalRequestModal
            user={user}
            authUser={authUser}
            onOk={handleCreateCardRequestSuccess}
            onCancel={toggleModal}
            history={history}
          />
        )}
        {showIssueCardModal && (
          <IssueCardModal
            {...{
              user: { ID, fullName, billingAddress, firstName, lastName },
              authUser,
              history,
              onOk: handleIssueCardSuccess,
              onCancel: toggleModal,
              queryVariables: { showcarditems: true },
            }}
          />
        )}
      </>
    );
  };

  const renderDeacrivateButtons = () => {
    if (archived) {
      return (
        <ReactivateButton
          id="reactivate-btn"
          key="reactivate-btn"
          data-testid="reactivate-btn"
          type="primary"
          size="large"
          loading={loadingOnUpdate}
          onClick={handleOnReactivateUser}
        >
          Reactivate
        </ReactivateButton>
      );
    }
    return (
      <DeactivateButton
        ghost
        id="deactivate-btn"
        key="deactivate-btn"
        data-testid="deactivate-user-btn"
        type="danger"
        size="large"
        disabled={authUser.ID === ID}
        onClick={handleOnDeactivateUser}
      >
        Deactivate user
      </DeactivateButton>
    );
  };

  const dynamicFormContext = useMemo(
    () => ({
      form,
      setForm,
      canEdit: false,
      fieldTypeMap,
      filedRulesNormalizer,
      initialUserFromContext: {},
      actionsMap,
      dividersMap,
    }),
    [form, setForm, filedRulesNormalizer, actionsMap, dividersMap],
  );

  if (error || entityError) return <ComponentError size="large" />;

  const showCardSection = !archived && !loginRestricted;

  return (
    <DefaultPageWrapper>
      <PageTitle goBack={() => history.replace(Routes.GUEST_TRAVELERS)} goBackTitle="Guest Users">
        {fullName}
      </PageTitle>
      <SectionStyled isDeactivated={archived}>
        <Card loading={isLoading || entityLoading}>
          <ActionButtonsWrapper>{renderActionButtons()}</ActionButtonsWrapper>
          {fieldsData && (
            <DynamicFormContext.Provider
              {...{
                value: dynamicFormContext,
              }}
            >
              <DynamicFormWrapper archived={user.archived}>
                <DynamicForm
                  {...{
                    fields: fieldsData?.userForm?.fields,
                    entity: preparedUser,
                    actions: () => {},
                    onSubmit: () => {},
                  }}
                />
              </DynamicFormWrapper>
            </DynamicFormContext.Provider>
          )}
          {renderDeacrivateButtons()}
          {archived && <p>This user is currently deactivated.</p>}
        </Card>
      </SectionStyled>
      {showCardSection && renderCards()}
      {renderModals()}
    </DefaultPageWrapper>
  );
};

export default withAuthUser(DefaultPage);
