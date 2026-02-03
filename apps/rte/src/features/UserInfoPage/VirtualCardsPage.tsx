import { forwardRef, useCallback, useEffect, useMemo } from "react";
import { useQuery } from "react-apollo";

import { useFlag } from "@core/feature-flags/clients";
import { Card, Tabs } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import {
  CARD_REQUEST_TABLE_MODE,
  MODE_TO_CARD_REQUEST_STATUSES,
} from "../../components/CardRequestTable/constants";
import DynamicForm from "../../components/DynamicForm";
import { CARD_REQUEST_SEARCH } from "../../services/graphql/queries";
import type { DetailsPageProps } from "./types";
import {
  ActionButtonsWrapper,
  BadgeStyled,
  CardWrapper,
  DynamicFormWrapper,
  VirtualCardTabsStyled,
} from "./UserInfoPage-styled";
import UserPageCardsTab from "./UserPageCardsTab";

const VirtualCardsPage = forwardRef(
  (
    {
      archived,
      isLoading,
      entityLoading,
      fieldsData,
      dynamicFormContext,
      user,
      renderActionButtons,
      renderDeactivateUserButton,
      isCardsTab,
      cardsTabDisabled,
    }: DetailsPageProps,
    ref,
  ) => {
    const areEntitlementsEnabled = useFlag("release-entitlements");
    const {
      data: cardRequestsData,
      loading: cardRequestsLoading,
      refetch: refetchCardRequests,
      error: cardRequestsError,
    } = useQuery(CARD_REQUEST_SEARCH, {
      variables: {
        input: {
          requestedForIDs: [user.ID],
          statuses: MODE_TO_CARD_REQUEST_STATUSES[CARD_REQUEST_TABLE_MODE.REVIEW],
        },
      },
      fetchPolicy: "cache-and-network",
      skip: !user.ID || cardsTabDisabled,
    });

    const cardRequests = useMemo(
      () => cardRequestsData?.cardRequestSearch ?? [],
      [cardRequestsData],
    );

    const adjustedCardRequestRefetch = useCallback(async () => {
      await refetchCardRequests();
    }, [refetchCardRequests]);

    // Workaround to make tabs keyboard accessible
    useEffect(() => {
      const timer = setTimeout(() => {
        const tabElements = document.querySelectorAll(".ant-tabs-tab");

        tabElements.forEach((tab) => {
          if (!tab.hasAttribute("tabindex")) {
            tab.setAttribute("tabindex", "0");
          }

          const handleKeyDown = (e: Event) => {
            const keyboardEvent = e as KeyboardEvent;
            if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
              keyboardEvent.preventDefault();
              (tab as HTMLElement).click();
            }
          };

          tab.addEventListener("keydown", handleKeyDown);

          const tabWithHandler = tab as HTMLElement & { _keydownHandler?: (e: Event) => void };
          tabWithHandler._keydownHandler = handleKeyDown;
        });
      }, 100);

      return () => {
        clearTimeout(timer);
        const tabElements = document.querySelectorAll(".ant-tabs-tab");
        tabElements.forEach((tab) => {
          const tabWithHandler = tab as HTMLElement & { _keydownHandler?: (e: Event) => void };
          const handler = tabWithHandler._keydownHandler;
          if (handler) {
            tab.removeEventListener("keydown", handler);
          }
        });
      };
    }, []);

    return (
      <VirtualCardTabsStyled
        {...{
          defaultActiveKey: isCardsTab && !cardsTabDisabled ? "cards-details" : "user-details",
          animated: false,
        }}
      >
        <Tabs.TabPane {...{ tab: "User Details", key: "user-details" }}>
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
            {renderDeactivateUserButton && renderDeactivateUserButton()}
          </CardWrapper>
        </Tabs.TabPane>
        <Tabs.TabPane
          {...{
            tab: <BadgeStyled {...{ dot: cardRequests.length > 0 }}>Cards</BadgeStyled>,
            key: "cards-details",
            disabled: cardsTabDisabled,
          }}
        >
          <UserPageCardsTab
            {...{
              user,
              cardRequests,
              cardRequestsLoading,
              cardRequestsError,
              refetchCardRequests: adjustedCardRequestRefetch,
              ref,
            }}
          />
        </Tabs.TabPane>
      </VirtualCardTabsStyled>
    );
  },
);
export default VirtualCardsPage;
