import { useMemo } from "react";
import { useHistory, useParams } from "react-router-dom";

import * as Routes from "../../../utils/routes";
import { constructRoute } from "../../../utils/routes";
import type { PageMode } from "../types";

const usePageMode = (): PageMode => {
  const { id } = useParams<{ id: string }>();
  const history = useHistory();

  const spenderRoute = useMemo(() => constructRoute(Routes.SPEND_CARD_DETAILS, { id }), [id]);

  return spenderRoute === history.location.pathname ? "spender" : "admin";
};

export default usePageMode;
