import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as React from "react";
import { useIsAuthenticated } from "@frontegg/react";
import { capitalize, isEmpty, kebabCase, omit, orderBy } from "lodash";
import memoize from "memoize-one";
import { useMutation, useQuery } from "react-apollo";
import { useHistory } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";
import {
  Button as ButtonLegacy,
  Card,
  Col,
  Dropdown,
  FormattedNumber,
  Icon,
  Menu,
  Notifier,
  Row,
  type CenterButtonProps,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import cardImg from "../../assets/imgs/centercard-card.svg";
import EllipsisImage from "../../assets/imgs/ellipsis_bg_gray.svg?react";
import MailIcon from "../../assets/imgs/email-solid.svg?react";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import type { CardType, UserType } from "../../common/types";
import { useDynamicForm } from "../../common/useDynamicForm";
import { userHasFeatures } from "../../common/userHasFeatures";
import IssueCardModal from "../../components/CardModals/IssueCardModal";
import IssueReplacementCardModal from "../../components/CardModals/IssueReplacementCardModal";
import SetCardStatusModal from "../../components/CardModals/SetCardStatusModal";
import ComponentError from "../../components/ComponentError";
import DeactivateUserModal from "../../components/DeactivationUserModal";
import { DisableUserModal } from "../../components/DisableUserModal";
import { userTypeEnum } from "../../components/DynamicForm/CardField";
import fieldTypeMap from "../../components/DynamicForm/FieldTypesMap";
import { Desktop } from "../../components/Responsive";
import {
  GET_USER_FORM,
  GET_USER_FULLNAMES,
  GET_USER_INFO,
  REACTIVATE_USER,
} from "../../services/graphql/queries";
import API, {
  enableUser,
  getLockoutStatus,
  getUserStatus,
  resetUserLockout,
} from "../../services/rest/api";
import { useUserRolesQuery } from "../../services/rest/entitlements";
import { canIssueCards, canReissueCards, cardStatusCodesEnums, getActiveCards } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import {
  useHasAccessToUser,
  useIsUserEntitledTo,
  useUserCardPermissions,
} from "../../utils/entitlements";
import FeatureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { getPartners } from "../../utils/tmc";
import Page from "./Page";
import type { CardActions, ICostCenter, IUserInfoPage, IUserInfoPageProps } from "./types";
import {
  ActionBtn,
  ActionsStyled,
  ActivationButtonStyle,
  BlueLinkStyled,
  CenterCardStatus,
  DeactivateMenuItem,
  DisableMenuItem,
  EditButton,
  HeadingStyled,
  MenuStyled,
  NoCardStatus,
  OverlineLabelStyled,
  PageTitleStyled,
  SectionStyled,
  StyledLock,
  TextStyled,
  UserContainer,
} from "./UserInfoPage-styled";
import VirtualCardsPage from "./VirtualCardsPage";

const { Open, Closed, Inactive } = cardStatusCodesEnums;

const capitalizeFirst = (str: string) => {
  if (!str) return "Unknown";
  return `${str[0]?.toUpperCase() ?? ""}${str.slice(1)}`;
};

const UserInfoPage: IUserInfoPage = ({ match, authUser }: IUserInfoPageProps) => {
  const [isEnabling, setIsEnabling] = useState(false);
  const [isUserDisabled, setIsUserDisabled] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const [isUnlockLoading, setIsUnlockLoading] = useState(false);
  const canManageUserEnablement = useFlag("release-manage-user-enablement");
  const canUnlockUser = useFlag("release-user-unlock");
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const isAuthenticatedViaFrontegg = useIsAuthenticated();
  const [selectedCard, setSelectedCard] = useState<Partial<CardType> | null>(null);
  const [action, setAction] = useState<CardActions | null | undefined>(null);
  const virtualCardsFeatureFlag = userHasFeatures(authUser.toggles, [
    FeatureFlags.VIRTUAL_MULTI_CARD,
  ]);

  const history = useHistory<{
    goBackRoute?: string;
    goBackTitle?: string;
    isCardsTab?: boolean;
  }>();

  const isCardsTab = history.location?.state?.isCardsTab ?? false;

  const {
    organization: { currencyCode, cardPrograms, partnerFields },
    toggles,
  } = authUser;

  const { data, loading, error } = useQuery(GET_USER_INFO, {
    variables: {
      id: match?.params?.id,
      orgID: authUser.organization.ID,
      withTravelPolicies: !isEmpty(getPartners(partnerFields)),
      showcarditems: !virtualCardsFeatureFlag,
      tmc: "spotnana",
      withOffices: !!partnerFields?.spotnana,
    },
    fetchPolicy: "network-only",
  });

  const {
    data: userRoles,
    isInitialLoading: isUserRolesLoading,
    error: userRolesError,
  } = useUserRolesQuery(data?.user);

  const [updateUser, { loading: loadingOnUpdate }] = useMutation(REACTIVATE_USER, {
    refetchQueries: [
      {
        query: GET_USER_FULLNAMES,
        variables: { limit: -1, archived: false },
      },
    ],
  });

  const hasEditAccess = useHasAccessToUser(Permissions.users.edit, data?.user ?? {});
  const cardPermissions = useUserCardPermissions(data?.user ?? {});

  const {
    ID,
    fullName,
    firstName,
    lastName,
    billingAddress,
    cardItems,
    archived,
    emailAddress,
    costCenters,
    defaultCostCenter,
    loginRestricted,
    cardOrdering,
    roles,
  } = data?.user ?? {};

  const email: string | undefined = data?.user?.emailAddress;
  const checkIfUserIsDisabled = useCallback(async () => {
    if (!canManageUserEnablement || !email) return;
    const { status } = await getUserStatus({ email });
    setIsUserDisabled(!status.enabled);
  }, [canManageUserEnablement, email]);

  const checkIfUserLocked = useCallback(async () => {
    if (!canUnlockUser || !email || isAuthenticatedViaFrontegg) return;
    const { locked } = await getLockoutStatus({ email });
    setShowUnlock(locked);
  }, [canUnlockUser, email, isAuthenticatedViaFrontegg]);

  useEffect(() => {
    void checkIfUserLocked();
    void checkIfUserIsDisabled();
  }, [checkIfUserLocked, checkIfUserIsDisabled]);

  const isLoading = (!data?.user && loading) || isUserRolesLoading;

  const activeCostCentersSet = new Set((data?.costCenters ?? []).map((x: { ID: string }) => x.ID));
  const activeCards = useMemo(() => getActiveCards(cardItems), [cardItems]);
  const canIssue = useMemo(
    () => canIssueCards(cardPrograms, activeCards),
    [cardPrograms, activeCards],
  );
  const childRef = useRef<{
    refetchCards: () => void;
  }>(null);

  const toggleModal = (card?: CardType | null, newAction?: CardActions | null) => {
    setSelectedCard(card as Partial<CardType>);
    setAction(newAction);
  };

  const handleIssueCard = () => toggleModal(null, "issue");
  const handleIssueReplacementCard = (card: CardType) => toggleModal(card, "replace");
  const handleSetCardStatus = (card: CardType, newStatus: CardType["newStatus"]) =>
    toggleModal({ ...card, newStatus }, "setStatus");

  const handleSetCardStatusSuccess = (config: { description: string; message: string }) => {
    toggleModal();
    if (config != null) {
      Notifier.notification({
        type: "success",
        message: config.message,
        description: config.description,
      });
    }
  };

  const handleIssueCardSuccess = (name: string) => {
    toggleModal();
    if (virtualCardsFeatureFlag) {
      if (childRef.current) {
        childRef.current.refetchCards();
      }
    } else {
      Notifier.notification({
        type: "success",
        message: `Card issued to ${name}`,
        description: `New CenterCard for ${name} is being sent.`,
      });
    }
  };

  const handleIssueReplacementCardSuccess = (name: string) => {
    toggleModal();
    Notifier.notification({
      type: "success",
      message: `Replacement card issued`,
      description: `${name}’s new CenterCard is on its way. `,
    });

    if (selectedCard?.cardFormat === CARD_TYPE.VIRTUAL) {
      void API.sendReplacementCardEmail(ID);
    }
  };

  const handleDeactivateSuccess = () => history.replace(Routes.USERS);
  const handleOnEnableUser = useCallback(async () => {
    try {
      setIsEnabling(true);
      await enableUser({ loginID: email });
      Notifier.notification({
        type: "success",
        message: `User enabled`,
        description: `The user has been enabled successfully.`,
      });
      setIsUserDisabled(false);
    } catch (e) {
      let message = "Something went wrong";
      if (
        e &&
        typeof e === "object" &&
        "message" in e &&
        e.message &&
        typeof e.message === "string"
      ) {
        message = e.message.split("Invalid request. ").at(-1) ?? message;
      }

      Notifier.notification({
        type: "error",
        message: `User could not be enabled`,
        description: message,
      });
      window.console.error(e);
    } finally {
      setIsEnabling(false);
    }
  }, [email]);

  const handleOnDisableUser = () => toggleModal(null, "disable");
  const handleOnDeactivateUser = () => toggleModal(null, "deactivate");

  const handleUnlockUser = useCallback(async () => {
    if (!email) return;
    setIsUnlockLoading(true);
    try {
      const result = await resetUserLockout({ emails: [email] });
      if (result?.successEmails?.map((em) => em.toLowerCase()).includes(email.toLowerCase())) {
        setShowUnlock(false);
        Notifier.notification({
          type: "success",
          message: "Success",
          description: "User has been unlocked.",
        });
        return;
      }
      throw new Error("User was not unlocked");
    } catch (err) {
      Notifier.notification({
        type: "error",
        message: "Error",
        description: "We were unable to unlock this user. Please try again later.",
      });
      window.console.error(err);
    } finally {
      setIsUnlockLoading(false);
    }
  }, [email]);

  const handleOnEditUser = () => {
    const editUserRoute = Routes.constructRoute(Routes.USER_EDIT, { id: ID });
    history.push(editUserRoute);
  };

  const handleOnReactivateUser = () => {
    const mutationParams = {
      variables: { id: ID },
    };
    updateUser(mutationParams)
      .then(() => {
        setIsUserDisabled(false);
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

  const handleOnRedirectMyApprovalsCards = () => {
    history.push(Routes.MY_APPROVALS_CARDS);
  };

  const getActions = (card: Partial<CardType> | null) => {
    const getBtn = (params: CenterButtonProps, text: string) => (
      <ButtonLegacy {...params} size="large">
        {text}
      </ButtonLegacy>
    );

    const issueCardBtn = getBtn(
      {
        id: "issue-card-btn",
        key: "issue-card-btn",
        icon: "credit-card",
        onClick: () => handleIssueCard(),
      },
      "Issue card",
    );
    const issueReplacementCardBtn = getBtn(
      {
        id: "issue-replacement-card-btn",
        key: "issue-replacement-card-btn",
        icon: "credit-card",
        onClick: () => handleIssueReplacementCard(card as CardType),
      },
      "Issue replacement card",
    );
    const closeCard = getBtn(
      {
        id: "close-card-btn",
        key: "close-card-btn",
        icon: "credit-card",
        type: "danger",
        ghost: true,
        onClick: () => handleSetCardStatus(card as CardType, Closed),
      },
      "Close card",
    );
    const lockCard = getBtn(
      {
        id: "lock-card-btn",
        key: "lock-card-btn",
        icon: "lock",
        onClick: () => handleSetCardStatus(card as CardType, Inactive),
      },
      "Lock card",
    );
    const unlockCard = getBtn(
      {
        id: "unlock-card-btn",
        key: "unlock-card-btn",
        icon: "unlock",
        onClick: () => handleSetCardStatus(card as CardType, Open),
      },
      "Unlock card",
    );

    if (card) {
      const { cardInfo } = card;

      // Disable card reissue if active card is not from active card program
      const toggleUnlock = cardInfo?.isLocked ? unlockCard : lockCard;
      if (canReissueCards(cardPrograms, card)) {
        if (cardInfo?.isLocked) {
          return [unlockCard, issueReplacementCardBtn, closeCard];
        }
        if (cardInfo?.isRequested) {
          return [issueReplacementCardBtn, closeCard];
        }
        if (!cardInfo?.isLocked && !cardInfo?.isRequested) {
          return [lockCard, issueReplacementCardBtn, closeCard];
        }
      }
      return [toggleUnlock, closeCard];
    }

    return [issueCardBtn];
  };

  const getUserCostCenters = (CCenters?: ICostCenter[], defaultCCenter?: ICostCenter) => {
    if (!Array.isArray(CCenters)) return null;
    if (CCenters.length === 0) {
      return "None assigned";
    }
    const filteredCostCenters = CCenters.filter((item) => activeCostCentersSet.has(item.ID));
    const defaultCostCenterID = defaultCCenter?.ID ?? null;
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

  const userCostCenters = memoize((ccs, defaultCc) => getUserCostCenters(ccs, defaultCc))(
    costCenters,
    defaultCostCenter,
  );

  const renderField = (value: string | React.ReactNode, description?: string) => {
    if (!value) return null;
    const opacity = archived ? 0.4 : 1;
    const styleLabel = { fontSize: "0.75rem", fontWeight: 700, opacity };
    const styleText = {
      fontSize: virtualCardsFeatureFlag ? "0.875rem" : "1rem",
      fontWeight: "normal",
      color: Colors.midnight,
      opacity,
    };
    return (
      <OverlineLabelStyled
        flag={virtualCardsFeatureFlag}
        label={description}
        text={value}
        styleLabel={styleLabel}
        styleText={styleText}
      />
    );
  };

  const renderCardLimit = (card: CardType) => {
    const { limit } = card;
    if (limit) {
      return renderField(
        <FormattedNumber value={limit} decimalPrecision={0} currencyCode={currencyCode} />,
        "Monthly limit",
      );
    }
    // TODO: If there is no active card do we show limit?
    return null;
  };

  const renderCardDetails = (card: CardType | null) => {
    if (!card) return null;
    const { last4, typeLabel } = card;
    if (last4 && typeLabel) {
      return (
        <Row gutter={48}>
          <Desktop>
            <Col md={10} lg={7}>
              <img alt="CenterCard illustration showing card details" src={cardImg} width="100%" />
            </Col>
          </Desktop>
          <Col md={14} lg={17}>
            {renderField("Card", `${typeLabel} (…${last4})`)}
            {renderCardLimit(card)}
          </Col>
        </Row>
      );
    }
    return null;
  };

  const renderCardHeader = () => <HeadingStyled as="h5">CenterCard</HeadingStyled>;

  const renderCardStatus = (card: CardType | null) => {
    if (!card) return <NoCardStatus>No card issued</NoCardStatus>;
    const { statusCode, statusLabel } = card;
    return <CenterCardStatus statusCode={statusCode} statusLabel={statusLabel} />;
  };

  const user: UserType = useMemo(() => data?.user ?? {}, [data]);

  const getActionItems = () => {
    const { ID: userID } = user;
    const { ID: authID } = authUser;
    const menuItems: {
      actionLabel: string;
      disabled: boolean;
      onClick: () => void;
      render: () => React.ReactNode;
    }[] = [];
    menuItems.push(
      isUserDisabled
        ? {
            actionLabel: "Enable user",
            onClick: () => {
              void handleOnEnableUser();
            },
            disabled: authID === userID || isEnabling || !hasEditAccess,
            render: () => (
              <DisableMenuItem $isDisabled={authID === userID}>Enable user</DisableMenuItem>
            ),
          }
        : {
            actionLabel: "Disable user",
            onClick: handleOnDisableUser,
            disabled: authID === userID || !hasEditAccess,
            render: () => (
              <DisableMenuItem $isDisabled={authID === userID}>Disable user</DisableMenuItem>
            ),
          },
      {
        actionLabel: "Deactivate user",
        onClick: archived ? handleOnReactivateUser : handleOnDeactivateUser,
        disabled: authID === userID || !hasEditAccess,
        render: () => {
          const btnType = archived ? "reactivate-usr-btn" : "deactivate-usr-btn";
          return (
            <DeactivateMenuItem
              $isDisabled={authID === userID}
              id={btnType}
              data-testid={btnType}
              key={btnType}
            >
              {archived ? "Reactivate user" : "Deactivate user"}
            </DeactivateMenuItem>
          );
        },
      },
    );

    return menuItems.map((item) => {
      const id = `${kebabCase(item.actionLabel)}-${userID}`;
      return (
        <Menu.Item key={id} id={id} disabled={item.disabled} onClick={item.onClick}>
          {item.render ? item.render() : item.actionLabel}
        </Menu.Item>
      );
    });
  };
  const renderDeactivateUserButton = () =>
    // Show reactivation button if user is archived and canManageUserEnablement is enabled
    // because ui doesn't have any action buttons if the user is archived
    (!canManageUserEnablement || archived) &&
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
          disabled={authUser.ID === ID || !hasEditAccess}
        >
          {archived ? "Reactivate user" : "Deactivate user"}
        </ButtonLegacy>
      </ActivationButtonStyle>
    );

  const renderActionButtons = () => {
    // Virtual Cards Feature flag enabled UI has its own reactivation button
    if (archived && virtualCardsFeatureFlag) {
      return null;
    }
    if (archived) {
      return (
        <EditButton
          id="reactivate-btn"
          key="reactivate-btn"
          data-testid="reactivate-btn"
          type="primary"
          size="large"
          loading={loadingOnUpdate}
          onClick={handleOnReactivateUser}
          disabled={!hasEditAccess}
        >
          Reactivate
        </EditButton>
      );
    }

    return (
      <span style={{ display: "flex" }}>
        {virtualCardsFeatureFlag ? (
          !loginRestricted && (
            <ButtonLegacy
              {...{
                onClick: actionsMap.handleSendWelcomeEmail,
                type: "quaternary",
                size: "default",
                disabled: !hasEditAccess,
              }}
            >
              <Icon {...{ component: MailIcon }} aria-label="Send welcome email" />
              Send welcome email
            </ButtonLegacy>
          )
        ) : (
          <EditButton
            ghost
            id="deactivate-btn"
            key="deactivate-btn"
            data-testid="deactivate-user-btn"
            type="danger"
            size="large"
            disabled={authUser.ID === ID || !hasEditAccess}
            onClick={handleOnDeactivateUser}
          >
            Deactivate user
          </EditButton>
        )}
        <EditButton
          id="edit-btn"
          key="edit-btn"
          data-testid="edit-user-btn"
          type={virtualCardsFeatureFlag ? "quaternary" : "secondary"}
          size={virtualCardsFeatureFlag ? "default" : "large"}
          onClick={handleOnEditUser}
          disabled={!hasEditAccess}
        >
          Edit info
        </EditButton>
        {canManageUserEnablement && (
          <Dropdown
            overlay={<MenuStyled>{getActionItems()}</MenuStyled>}
            trigger={["click"]}
            placement="bottomRight"
            disabled={!hasEditAccess}
          >
            <ActionBtn $disabled={!hasEditAccess} aria-label="More options">
              <EllipsisImage role="img" aria-label="More options menu" />
            </ActionBtn>
          </Dropdown>
        )}
      </span>
    );
  };

  const renderModals = () => {
    const showDeactivateModal = action === "deactivate";
    const showDisableUserModal = action === "disable";
    const showIssueCardModal = !selectedCard && action === "issue";
    const showSetCardStatusModal = selectedCard && action === "setStatus";
    const showIssueReplacementCardModal = selectedCard && action === "replace";

    return (
      <>
        {showIssueCardModal && (
          <IssueCardModal
            {...{
              user: { ID, fullName, billingAddress, firstName, lastName },
              authUser,
              history,
              onOk: handleIssueCardSuccess,
              onCancel: toggleModal,
              isCardholderEditable: false,
              queryVariables: { showcarditems: !virtualCardsFeatureFlag },
            }}
          />
        )}
        {showIssueReplacementCardModal && (
          <IssueReplacementCardModal
            user={{ ID, fullName, billingAddress }}
            card={selectedCard}
            authUser={authUser}
            onOk={handleIssueReplacementCardSuccess}
            onCancel={toggleModal}
          />
        )}
        {showSetCardStatusModal && (
          <SetCardStatusModal
            user={{ fullName }}
            card={selectedCard}
            newStatus={selectedCard.newStatus}
            onOk={handleSetCardStatusSuccess}
            onCancel={toggleModal}
            onError={undefined}
          />
        )}
        {showDisableUserModal && (
          <DisableUserModal
            userEmail={emailAddress}
            userName={fullName}
            onClose={toggleModal}
            onDisable={handleDeactivateSuccess}
          />
        )}
        {showDeactivateModal && (
          <DeactivateUserModal
            {...{
              userID: ID,
              userName: fullName,
              roles,
              onClose: toggleModal,
              onDeactivate: handleDeactivateSuccess,
            }}
          />
        )}
      </>
    );
  };
  const [form, setForm] = useState(null);

  const preparedUser = useMemo(() => {
    if (isEmpty(user)) {
      return null;
    }

    const travelArrangerOfInfo = user.travelArrangerOfInfo
      ? {
          ...user.travelArrangerOfInfo,
          users: Array.isArray(user.travelArrangerOfInfo.users)
            ? user.travelArrangerOfInfo.users.map(({ fullName: name }) => name).join(", ")
            : user.travelArrangerOfInfo.users,
          costCenters: Array.isArray(user.travelArrangerOfInfo.costCenters)
            ? user.travelArrangerOfInfo.costCenters.map(({ name }) => name).join(", ")
            : user.travelArrangerOfInfo.costCenters,
        }
      : null;

    const userType = user.roles?.includes(RoleCode.guestTraveler)
      ? userTypeEnum.guest
      : userTypeEnum.user;

    const isReimbursementsUserPolicyEnabled = userHasFeatures(toggles, [
      FeatureFlags.REIMBURSEMENTS_USER_POLICY,
    ]);

    return {
      ...omit(user, ["insightsViewerOf", "billingAddress", "integrationInfo", "cardOrdering"]),
      delegateOf: (user.delegateOf ?? []).map(({ fullName: name }) => name).join(", "),
      travelArrangerOf: (user.travelArrangerOf ?? []).map(({ fullName: name }) => name).join(", "),
      travelArrangerOfInfo,
      costCenters: userCostCenters,
      defaultCostCenter: user.defaultCostCenter?.ID ?? null,
      defaultApprover: user.defaultApprover?.name || "No approver selected",
      defaultApproverSchedule: user.defaultApproverSchedule?.map((item) => ({
        defaultApprover: item.defaultApprover?.name || "No approver selected",
        effectiveDate: item.effectiveDate,
        fromEffectiveDate: item.fromEffectiveDate,
      })),
      reimbursementPolicy: isReimbursementsUserPolicyEnabled
        ? capitalize(user.reimbursementPolicy) || "Direct"
        : null,
      sendNotification: user.emailStatus !== "undeliverable",
      emailStatus: capitalizeFirst(user.emailStatus),
      formType: "details",
      spotnanaPersonaType: user.integrationInfo?.spotnana?.persona,
      insightsViewerOfCostCenters: (user.insightsViewerOf?.costCenters ?? [])
        .map(({ name }) => name)
        .join(", "),
      billing: user.billingAddress,
      toggles,
      partnerField: partnerFields?.spotnana ? "spotnana" : null,
      userType,
    };
  }, [partnerFields?.spotnana, toggles, user, userCostCenters]);
  const { fieldsData, entityError, filedRulesNormalizer, actionsMap, dividersMap, entityLoading } =
    useDynamicForm({
      context: data,
      entityQuery: GET_USER_FORM,
      variables: {
        user: preparedUser,
      },
    });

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
      externalData: {
        ...data,
        userRoles,
      },
    }),
    [form, filedRulesNormalizer, actionsMap, dividersMap, data, userRoles],
  );

  const isFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  const renderCards = () => {
    const renderCardRequested = (key: string) => (
      <SectionStyled key={key}>
        <Card loading={isLoading || entityLoading}>
          <Row gutter={24}>
            <Col span={8}>{renderCardHeader()}</Col>
          </Row>
          {isFM ? (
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
          )}
        </Card>
      </SectionStyled>
    );

    const renderCard = (card: CardType | null, key: string | number) => (
      <SectionStyled key={`${card?.ID}${key}`}>
        <Card loading={isLoading || entityLoading}>
          <Row gutter={24}>
            <Col span={8}>{renderCardHeader()}</Col>
            <Col span={16}>{renderCardStatus(card)}</Col>
          </Row>
          {renderCardDetails(card)}
          <ActionsStyled items={getActions(card)} />
        </Card>
      </SectionStyled>
    );

    const showEmptyCard = renderCard(null, "issue-new-card");
    const showAvailableCards = activeCards.map((card, idx) => renderCard(card, idx));
    if (
      cardOrdering?.status === "cardApprovalRequested" &&
      !userHasFeatures(authUser.toggles, [FeatureFlags.VIRTUAL_MULTI_CARD])
    ) {
      return renderCardRequested("card-request-approval");
    }
    // Check if there are no cards in any existing card programs
    if (canIssue && !showAvailableCards.length) {
      return showEmptyCard;
    }

    return [showAvailableCards, canIssue && showEmptyCard];
  };

  if (error || entityError || userRolesError) return <ComponentError size="large" />;

  const showCardSection = !archived && !loginRestricted;
  return (
    <UserContainer flag={virtualCardsFeatureFlag}>
      <PageTitleStyled
        {...{
          goBack: () => history.replace(history?.location?.state?.goBackRoute ?? Routes.USERS),
          goBackTitle: history?.location?.state?.goBackTitle ?? "Users",
          flex: true,
          actions: [
            virtualCardsFeatureFlag && !isLoading && !loginRestricted && (
              <>
                {showUnlock && (
                  <ButtonLegacy
                    id="unlock-btn"
                    key="unlock-btn"
                    icon="unlock"
                    loading={isUnlockLoading}
                    data-testid="edit-user-btn"
                    size="large"
                    type="danger"
                    style={{ marginRight: "0.5rem", position: "relative", top: -20 }}
                    disabled={!hasEditAccess}
                    onClick={() => {
                      void handleUnlockUser();
                    }}
                  >
                    Unlock User
                  </ButtonLegacy>
                )}
                {hasCardManagementEnhancements ? (
                  <Button
                    size="large"
                    iconName="Plus"
                    iconPosition="left"
                    text="New card"
                    disabled={
                      (data && user?.archived) ||
                      !cardPermissions.has(Permissions.cards.action.issue)
                    }
                    onClick={handleIssueCard}
                  />
                ) : (
                  <ButtonLegacy
                    id="issue-card-btn"
                    onClick={handleIssueCard}
                    type="primary"
                    icon="plus"
                    size="large"
                    disabled={
                      (data && user?.archived) ||
                      !cardPermissions.has(Permissions.cards.action.issue)
                    }
                    style={{ marginRight: 0, marginLeft: "auto" }}
                  >
                    New card
                  </ButtonLegacy>
                )}
              </>
            ),
          ],
          flag: virtualCardsFeatureFlag,
        }}
      >
        {fullName}
        &nbsp;
        {isUserDisabled && <StyledLock type="lock" theme="filled" aria-label="User is disabled" />}
      </PageTitleStyled>
      {virtualCardsFeatureFlag ? (
        <VirtualCardsPage
          {...{
            renderCards,
            showCardSection,
            archived,
            isLoading,
            entityLoading,
            renderActionButtons,
            fieldsData,
            dynamicFormContext,
            user,
            renderDeactivateUserButton,
            ref: childRef,
            isCardsTab,
            cardsTabDisabled: !cardPermissions.has(Permissions.cards.read),
          }}
        />
      ) : (
        <Page
          {...{
            archived,
            isLoading,
            entityLoading,
            fieldsData,
            dynamicFormContext,
            user,
            renderCards,
            showCardSection,
            renderActionButtons,
          }}
        />
      )}
      {renderModals()}
    </UserContainer>
  );
};

export default withAuthUser(UserInfoPage);
