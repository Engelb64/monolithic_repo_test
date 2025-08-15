import { useContext } from "react";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import CardRequestTable from "../../components/CardRequestTable";
import { CARD_REQUEST_TABLE_MODE } from "../../components/CardRequestTable/constants";
import PageTitle from "../../components/PageTitle";
import featureFlags from "../../utils/featureFlags";
import { ExpirationBanner } from "../cards-expiration/banners";
import { TabPaneStyled, TabsStyled } from "./styles";

let firstTabTitle = "To review";
let secondTabTitle = "Card Approval History";

const MyCardRequestApprovals = () => {
  const user = useContext(AuthUserContext);
  const virtualMultiCardsEnabled = userHasFeatures(user.toggles, [featureFlags.VIRTUAL_MULTI_CARD]);

  if (virtualMultiCardsEnabled) {
    firstTabTitle = "Requests";
    secondTabTitle = "Approval History";
  }

  return (
    <>
      <PageTitle>Cards</PageTitle>
      <div className="mb-6">
        <ExpirationBanner field={{ name: "virtual" }} />
      </div>
      <TabsStyled
        {...{
          animated: false,
          destroyInactiveTabPane: true,
          virtualMultiCardsEnabled,
        }}
      >
        <TabPaneStyled
          {...{
            key: CARD_REQUEST_TABLE_MODE.REVIEW,
            tab: firstTabTitle,
          }}
        >
          <CardRequestTable
            {...{
              mode: CARD_REQUEST_TABLE_MODE.REVIEW,
              virtualMultiCardsEnabled,
            }}
          />
        </TabPaneStyled>
        <TabPaneStyled
          {...{
            key: CARD_REQUEST_TABLE_MODE.HISTORY,
            tab: secondTabTitle,
          }}
        >
          <CardRequestTable
            {...{
              mode: CARD_REQUEST_TABLE_MODE.HISTORY,
              virtualMultiCardsEnabled,
            }}
          />
        </TabPaneStyled>
      </TabsStyled>
    </>
  );
};

export default MyCardRequestApprovals;
