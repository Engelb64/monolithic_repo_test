import { useCallback, useMemo, useRef, useState } from "react";
import { isEmpty, omit, orderBy } from "lodash";
import memoize from "memoize-one";
import { useMutation, useQuery } from "react-apollo";

import { RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";
import { Button as ButtonLegacy, Card, Icon, Notifier, Tabs } from "@core/ui-legacy";

import MailIcon from "../../assets/imgs/email-solid.svg?react";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import DynamicFormContext from "../../common/DynamicFormContext";
import type { CardType } from "../../common/types";
import { useDynamicForm } from "../../common/useDynamicForm";
import { AdjustLimitSidebar } from "../../components/AdjustLimitSidebar";
import CloseAndReplaceModal from "../../components/CardActionModals/CloseAndReplaceModal";
import CloseCardModal from "../../components/CardActionModals/CloseCardModal";
import DeleteCardRequestModal from "../../components/CardActionModals/DeleteCardRequestModal";
import LockCardModal from "../../components/CardActionModals/LockCardModal";
import UnlockCardModal from "../../components/CardActionModals/UnlockCardModal";
import UpdateCardLimitModal from "../../components/CardActionModals/UpdateCardLimitModal";
import { CardControlsSidebar } from "../../components/CardControlsSidebar";
import CardApprovalRequestModalV2 from "../../components/CardModals/CardApprovalRequestModalV2/CardApprovalRequestModalV2";
import IssueCardModal from "../../components/CardModals/IssueCardModal";
import { CloseCardModal as CloseCardModalV2 } from "../../components/CardModalsV2/CloseCardModal";
import { LockCardModal as LockCardModalV2 } from "../../components/CardModalsV2/LockCardModal";
import { SpenderLockCardModal } from "../../components/CardModalsV2/SpenderLockCardModal";
import { UnlockCardModal as UnlockCardModalV2 } from "../../components/CardModalsV2/UnlockCardModal";
import type { CardRequest } from "../../components/CardPreview/types";
import ComponentError from "../../components/ComponentError";
import DeactivateUserModal from "../../components/DeactivationUserModal";
import DynamicForm from "../../components/DynamicForm";
import fieldTypeMap from "../../components/DynamicForm/FieldTypesMap";
import ReviewCardRequestModalV2 from "../../components/ReviewCardRequestModalV2";
import {
  CARD_REQUEST_SEARCH,
  GET_USER_FORM,
  GET_USER_FULLNAMES,
  GET_USER_INFO,
  REACTIVATE_USER,
} from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { CARD_REQUEST_STATUS, EmailStatuses } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import * as Routes from "../../utils/routes";
import { getPartners } from "../../utils/tmc";
import type { OnCompleteProps } from "../CardsPage/types";
import {
  ActivationButtonStyle,
  BadgeStyled,
  CardWrapper,
  DynamicFormWrapper,
  PageTitleStyled,
  UserContainer,
  VirtualCardTabsStyled,
} from "../UserInfoPage/UserInfoPage-styled";
import GuestPageCardsTab from "./GuestPageCardsTab";
import {
  ActionBtnStyled,
  ActionButtonsWrapper,
  BottomAlignedText,
  CardRequestButton,
  NewCardButton,
} from "./styledComponents";
import { ActionsEnum, type GuestTravelerInfoPageProps, type StateProps } from "./types";

const { TabPane } = Tabs;

const defaultState: StateProps = {
  selectedCards: [],
  selectedRequests: [],
  selectedAction: null,
};

const VirtualCardsPage = ({ history, match, authUser }: GuestTravelerInfoPageProps) => {
  const {
    organization: { partnerFields },
    toggles,
  } = authUser;

  const isUserTA = useIsUserEntitledTo({ roles: [RoleCode.travelArranger] });
  const isUserFM = useIsUserEntitledTo({ roles: [RoleCode.FM] });
  const isUserTM = useIsUserEntitledTo({ roles: [RoleCode.TM] });
  const hasAdminLockAbility = isUserFM || isUserTA || isUserTM;
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const hasAdminLock = useFlag("release-admin-lock");
  const areEntitlementsEnabled = useFlag("release-entitlements");

  const [{ selectedCards, selectedAction, selectedRequests }, setAction] =
    useState<StateProps>(defaultState);

  const cardsTabRef = useRef<{ refetchCards: () => void }>(null);

  const userInfoVars = {
    id: match.params.id,
    orgID: authUser.organization.ID,
    withTravelPolicies: !isEmpty(getPartners(partnerFields)),
    showcarditems: false,
    withCardholderID: true,
    tmc: "spotnana",
    withOffices: !!partnerFields?.spotnana,
  };

  const { data, loading, error } = useQuery(GET_USER_INFO, {
    variables: userInfoVars,
    fetchPolicy: "network-only",
  });
  const cardRequestsSearchVars = {
    input: {
      requestedForIDs: [match.params.id],
      statuses: [CARD_REQUEST_STATUS.IN_REVIEW],
    },
  };

  const {
    data: cardRequestSearch,
    loading: cardRequestsLoading,
    error: cardRequestsError,
    refetch: refetchCardRequests,
  } = useQuery(CARD_REQUEST_SEARCH, {
    variables: cardRequestsSearchVars,
    fetchPolicy: "cache-and-network",
  });

  const cardRequests = cardRequestSearch?.cardRequestSearch ?? [];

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
    fullName,
    firstName,
    lastName,
    archived,
    costCenters,
    defaultCostCenter,
    billingAddress,
    loginRestricted,
    roles,
  } = data?.user ?? {};
  const isLoading = (!data?.user && loading) || loadingOnUpdate;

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

  const toggleModal = useCallback(
    (card: CardType | null, cardRequest: CardRequest | null, newAction: ActionsEnum | null) => {
      setAction({
        selectedCards: card ? [card] : [],
        selectedRequests: cardRequest ? [cardRequest] : [],
        selectedAction: newAction,
      });
    },
    [],
  );

  const handleOnDeactivateUser = () => {
    toggleModal(null, null, ActionsEnum.deactivateUser);
  };

  const handleCreateCardRequest = () => {
    toggleModal(null, null, ActionsEnum.createCardRequest);
  };

  const handleIssueCard = () => {
    toggleModal(null, null, ActionsEnum.issueCard);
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

  const renderActionButtons = () => (
    <>
      {!loginRestricted && (
        <ButtonLegacy onClick={handleSendWelcomeEmail} type="quaternary" size="default">
          <Icon component={MailIcon} />
          Send welcome email
        </ButtonLegacy>
      )}
      <ActionBtnStyled
        id="edit-btn"
        key="edit-btn"
        data-testid="edit-user-btn"
        type="quaternary"
        size="default"
        onClick={handleOnEditUser}
      >
        Edit info
      </ActionBtnStyled>
    </>
  );

  const [form, setForm] = useState(null);

  const user = useMemo(() => data?.user ?? {}, [data]);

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
      sendNotification: user.emailStatus !== EmailStatuses.undeliverable,
      emailStatus: capitalizeFirst(user.emailStatus),
      formType: "guestDetails",
      insightsViewerOfCostCenters:
        (user.insightsViewerOf?.costCenters ?? []).map(({ name }) => name).join(", ") ||
        "None assigned",
      billing: user.billingAddress,
      spotnanaPersonaType: user.integrationInfo?.spotnana?.persona,
      toggles,
    };
  }, [toggles, user, userCostCenters]);

  const { fieldsData, entityError, filedRulesNormalizer, actionsMap, dividersMap, entityLoading } =
    useDynamicForm({
      context: data,
      entityQuery: GET_USER_FORM,
      variables: {
        user: preparedUser,
      },
    });

  const handleOnComplete = (props?: OnCompleteProps) => {
    if (
      selectedAction &&
      [ActionsEnum.reviewCardRequest, ActionsEnum.deleteCardRequest].includes(selectedAction)
    ) {
      refetchCardRequests(cardRequestsSearchVars);
    }

    if (
      cardsTabRef.current &&
      selectedAction &&
      [
        ActionsEnum.issueCard,
        ActionsEnum.closeCard,
        ActionsEnum.lockCard,
        ActionsEnum.editLock,
        ActionsEnum.reviewCardRequest,
        ActionsEnum.replaceCard,
        ActionsEnum.editCard,
      ].includes(selectedAction)
    ) {
      cardsTabRef.current.refetchCards();
    }

    if (props?.message && props.description) {
      Notifier.notification({
        type: "success",
        message: props.message,
        description: props.description,
      });
    }

    setAction(defaultState);
  };

  const handleOnCancel = useCallback(() => {
    setAction(defaultState);
  }, [setAction]);

  const renderModals = () => {
    const showDeactivateModal = selectedAction === ActionsEnum.deactivateUser;
    const showCreateCardRequestModal = selectedAction === ActionsEnum.createCardRequest;
    const showIssueCardModal = selectedAction === ActionsEnum.issueCard;
    const showLockCardModal = selectedAction === ActionsEnum.lockCard;
    const showUnlockCardModal = selectedAction === ActionsEnum.unlockCard;
    const showCloseCardModal = selectedAction === ActionsEnum.closeCard;
    const showAdjustLimitModal = selectedAction === ActionsEnum.adjustLimit;
    const showReplaceCardModal = selectedAction === ActionsEnum.replaceCard;
    const showDeleteCardRequestModal = selectedAction === ActionsEnum.deleteCardRequest;
    const showEditCardRequestModal = selectedAction === ActionsEnum.editCardRequest;
    const showEditLockModal = selectedAction === ActionsEnum.editLock;
    const showEditCardControls = selectedAction === ActionsEnum.editCard;

    return (
      <>
        {showDeactivateModal && (
          <DeactivateUserModal
            {...{
              userID: ID,
              userName: fullName,
              roles,
              onClose: () => toggleModal(null, null, null),
              onDeactivate: handleDeactivateSuccess,
            }}
          />
        )}
        {(showCreateCardRequestModal || showEditCardRequestModal) && (
          <CardApprovalRequestModalV2
            user={user}
            authUser={authUser}
            onCancel={() => toggleModal(null, null, null)}
            history={history}
            refetchQuery={{
              query: CARD_REQUEST_SEARCH,
              variables: cardRequestsSearchVars,
            }}
            cardRequest={selectedRequests[0]}
          />
        )}
        {showIssueCardModal && (
          <IssueCardModal
            {...{
              user: { ID, fullName, billingAddress, firstName, lastName },
              authUser,
              history,
              onCancel: handleOnCancel,
              onOk: handleOnComplete,
              isCardholderEditable: false,
            }}
          />
        )}
        {showLockCardModal &&
          (hasCardManagementEnhancements ? (
            <>
              <LockCardModalV2
                isOpen={hasAdminLockAbility && !!hasAdminLock}
                card={selectedCards[0]!}
                cardholder={selectedCards[0]?.cardholder}
                onClose={handleOnCancel}
                onConfirm={handleOnComplete}
              />
              <SpenderLockCardModal
                isOpen={!hasAdminLockAbility || !hasAdminLock}
                card={selectedCards[0]!}
                onClose={handleOnCancel}
                onConfirm={handleOnComplete}
              />
            </>
          ) : (
            <LockCardModal
              {...{
                cards: selectedCards,
                onOk: handleOnComplete,
                onCancel: handleOnCancel,
              }}
            />
          ))}
        {showUnlockCardModal &&
          (hasCardManagementEnhancements ? (
            <UnlockCardModalV2
              isOpen
              card={selectedCards[0]!}
              cardholder={selectedCards[0]?.cardholder}
              onClose={handleOnCancel}
              onConfirm={handleOnComplete}
            />
          ) : (
            <UnlockCardModal
              {...{
                cards: selectedCards,
                onOk: handleOnComplete,
                onCancel: handleOnCancel,
              }}
            />
          ))}
        {showCloseCardModal &&
          (hasCardManagementEnhancements ? (
            <CloseCardModalV2
              isOpen
              card={selectedCards[0]!}
              cardholder={selectedCards[0]?.cardholder}
              onClose={handleOnCancel}
              onConfirm={handleOnComplete}
            />
          ) : (
            <CloseCardModal
              {...{
                cards: selectedCards,
                onOk: handleOnComplete,
                onCancel: handleOnCancel,
              }}
            />
          ))}
        {showDeleteCardRequestModal && (
          <DeleteCardRequestModal
            {...{
              cards: selectedRequests,
              onOk: handleOnComplete,
              onCancel: handleOnCancel,
            }}
          />
        )}
        {showEditCardControls && (
          <CardControlsSidebar
            open
            card={selectedCards[0]!}
            cardholder={selectedCards[0]?.cardholder}
            onClose={handleOnCancel}
            onConfirm={handleOnComplete}
          />
        )}
        {showAdjustLimitModal &&
          (hasCardManagementEnhancements ? (
            <AdjustLimitSidebar
              open
              selectedCards={selectedCards}
              onClose={handleOnCancel}
              onConfirm={handleOnComplete}
            />
          ) : (
            <UpdateCardLimitModal
              {...{
                cards: selectedCards,
                onOk: handleOnComplete,
                onCancel: handleOnCancel,
              }}
            />
          ))}
        {showReplaceCardModal && (
          <CloseAndReplaceModal
            {...{
              cards: selectedCards,
              onOk: handleOnComplete,
              onCancel: handleOnCancel,
            }}
          />
        )}
        {showEditLockModal && hasAdminLock && (
          <LockCardModalV2
            isOpen
            card={selectedCards[0]!}
            cardholder={selectedCards[0]?.cardholder}
            onClose={handleOnCancel}
            onConfirm={handleOnComplete}
          />
        )}
        {/* @ts-expect-error This is an existing TS error that should be handled in future edit */}
        <ReviewCardRequestModalV2
          {...{
            onCancel: handleOnCancel,
            onOk: handleOnComplete,
            isModalVisible: selectedAction === ActionsEnum.reviewCardRequest,
            cardRequestID: selectedRequests[0]?.ID,
            onRequestCompleted: handleOnComplete,
          }}
        />
      </>
    );
  };

  const renderDeactivateUserButton = () =>
    data && (
      <ActivationButtonStyle>
        <ButtonLegacy
          type="quaternary"
          size="default"
          loading={loadingOnUpdate}
          onClick={archived ? handleOnReactivateUser : handleOnDeactivateUser}
          id={archived ? "reactivate-usr-btn" : "deactivate-usr-btn"}
          data-testid={archived ? "reactivate-user-btn" : "deactivate-user-btn"}
          key={archived ? "reactivate-usr-btn" : "deactivate-usr-btn"}
          disabled={authUser.ID === ID}
        >
          {archived ? "Reactivate user" : "Deactivate user"}
        </ButtonLegacy>
      </ActivationButtonStyle>
    );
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

  const getPageTitleActions = () => {
    if (isUserFM && !loading && !loginRestricted) {
      return hasCardManagementEnhancements
        ? [
            <Button
              key="new-card-btn"
              size="large"
              iconName="Plus"
              iconPosition="left"
              text="New card"
              onClick={handleIssueCard}
            />,
          ]
        : [
            <NewCardButton
              type="primary"
              id="new-card-btn"
              key="new-card-btn"
              icon="plus"
              data-testid="new-card-btn"
              onClick={handleIssueCard}
            >
              New card
            </NewCardButton>,
          ];
    }

    if ((isUserTA || isUserTM) && !loading && !loginRestricted) {
      return [
        <CardRequestButton
          id="request-card-btn"
          key="request-card-btn"
          icon="credit-card"
          data-testid="request-card-btn"
          onClick={handleCreateCardRequest}
        >
          Request Card
        </CardRequestButton>,
      ];
    }

    return [];
  };

  return (
    <UserContainer flag>
      <PageTitleStyled
        {...{
          goBack: () => history.replace(Routes.GUEST_TRAVELERS),
          goBackTitle: "Guest Users",
          actions: getPageTitleActions(),
          flag: true,
          flex: true,
        }}
      >
        <BottomAlignedText>{fullName}</BottomAlignedText>
      </PageTitleStyled>
      <VirtualCardTabsStyled
        {...{
          defaultActiveKey: "user-info",
          animated: false,
          destroyInactiveTabPane: true,
          guestInfoPage: true,
        }}
      >
        <TabPane {...{ tab: "User Details", key: "0" }}>
          <CardWrapper {...{ className: "wrapper" }}>
            <Card {...{ loading: isLoading || entityLoading }}>
              <ActionButtonsWrapper {...{ virtualcards: "true" }}>
                {renderActionButtons && renderActionButtons()}
              </ActionButtonsWrapper>
              {fieldsData && (
                <DynamicFormContext.Provider {...{ value: dynamicFormContext }}>
                  <DynamicFormWrapper
                    {...{
                      isVirtualMultiCardEnabled: true,
                      areEntitlementsEnabled,
                      archived: user?.archived,
                    }}
                  >
                    <DynamicForm
                      {...{
                        fields: fieldsData?.userForm?.fields || [],
                        entity: fieldsData?.userForm?.user,
                        actions: () => undefined,
                        onSubmit: () => undefined,
                      }}
                    />
                  </DynamicFormWrapper>
                </DynamicFormContext.Provider>
              )}
              {archived && <p>This user is currently deactivated.</p>}
            </Card>
            {renderDeactivateUserButton?.()}
          </CardWrapper>
        </TabPane>
        <TabPane
          {...{
            key: "user-cards",
            tab: <BadgeStyled {...{ dot: cardRequests.length > 0 }}>Cards</BadgeStyled>,
          }}
        >
          <GuestPageCardsTab
            {...{
              user,
              userLoading: isLoading,
              cardRequests,
              cardRequestsLoading,
              cardRequestsError,
              onActionClick: toggleModal,
              ref: cardsTabRef,
            }}
          />
        </TabPane>
      </VirtualCardTabsStyled>
      {renderModals()}
    </UserContainer>
  );
};

export default withAuthUser(VirtualCardsPage);
