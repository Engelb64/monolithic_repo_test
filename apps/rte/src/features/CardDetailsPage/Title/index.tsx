import { useHistory } from "react-router-dom";

import { useFlag } from "@core/feature-flags/clients";

import * as Routes from "../../../utils/routes";
import useActionsV2 from "./ActionsV2/useActions";
import { PageTitleStyled } from "./styles";
import type { TitleProps } from "./types";
import useActions from "./useActions";

const Title = ({ card, cardholder, mode, refetchCard }: TitleProps) => {
  const history = useHistory();
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");

  const { actions, Modals } = useActions(card, cardholder, mode, refetchCard);
  const { actions: actionsV2, Modals: ModalsV2 } = useActionsV2(
    card,
    cardholder,
    mode,
    refetchCard,
  );

  return (
    <>
      <PageTitleStyled
        goBackTitle={mode === "admin" ? "Manage Cards" : "Cards"}
        goBack={() => history.replace(mode === "admin" ? Routes.CARDS : Routes.SPEND_CARDS)}
        layoutV2
        actions={hasCardManagementEnhancements ? actionsV2 : actions}
        $hasCardManagementEnhancements={hasCardManagementEnhancements}
      />
      {hasCardManagementEnhancements ? <ModalsV2 /> : <Modals />}
    </>
  );
};

export default Title;
