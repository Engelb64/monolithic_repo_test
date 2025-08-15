import type { Cardholder, CardType } from "../../../../common/types";
import type { PageMode, RefetchCard } from "../../types";
import useAdminModeActions from "./adminModeActions/useAdminModeActions";
import useSpenderModeActions from "./spenderModeActions/useSpenderModeActions";

const useActions = (
  card: CardType,
  cardholder: Cardholder,
  mode: PageMode,
  refetchCard: RefetchCard,
) => {
  const adminModeActions = useAdminModeActions(card, cardholder, refetchCard);
  const spenderModeActions = useSpenderModeActions(card, cardholder, refetchCard);

  return mode === "admin" ? adminModeActions : spenderModeActions;
};

export default useActions;
