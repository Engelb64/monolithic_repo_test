import { useCallback, useContext, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import noop from "lodash/noop";
import styled from "styled-components";

import { Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import EmptyState from "../../assets/imgs/expenses_empty_state.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import { useChannel } from "../../common/useChannel";
import { createOrgConfig, orgConfigQueryKey } from "../../services/rest/hris";
import type { IAuthUser } from "../UserInfoPage/types";
import { LinkComponent } from "./LinkComponent";

const SpinStyled = styled(Spin)`
  margin-top: 20rem;
  grid-column: 1/-1;
`;

const EmptyStateIcon = styled(EmptyState)`
  fill: transparent;
`;

const NoHRISIntegration = styled.div`
  border-radius: 0.5rem;
  grid-column: 1/-1;
  height: 8.125rem;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  background: ${Colors.bg_gray};
  color: ${Colors.dark_gray};
  justify-content: space-between;

  p {
    margin-bottom: 0;
  }
`;

type NoIntegrationProps = {
  refetch: () => void;
};

export const NoIntegration = ({ refetch }: NoIntegrationProps) => {
  const {
    ID,
    defaultCostCenter,
    organization: { ID: orgId = "" },
  }: IAuthUser = useContext(AuthUserContext);

  const queryClient = useQueryClient();
  const createOrgConfigMutation = useMutation({
    mutationFn: createOrgConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgConfigQueryKey({ orgId }) });
    },
  });

  const channel = useChannel("hrisOrgActions", {
    variables: { orgID: orgId ?? "" },
    isEnabled: true,
  });

  useEffect(() => {
    if (!channel) return noop;
    channel.bind("orgCfgCreated", refetch);
    return () => {
      channel.unbind_all();
    };
  }, [channel, refetch, orgId]);

  const onSuccess = useCallback(
    (publicToken: string) => {
      if (!defaultCostCenter?.ID) {
        return;
      }
      createOrgConfigMutation.mutate({
        publicToken,
        defaultCostCenter: defaultCostCenter.ID,
        userId: ID,
      });
    },
    [ID, createOrgConfigMutation, defaultCostCenter],
  );

  if (createOrgConfigMutation.isLoading) return <SpinStyled size="large" />;

  return (
    <>
      <LinkComponent
        type="quaternary"
        icon="plus"
        disabled={createOrgConfigMutation.isLoading}
        onSuccess={onSuccess}
      >
        Add an integration
      </LinkComponent>
      <NoHRISIntegration>
        <EmptyStateIcon />
        <p>No HR system is connected</p>
      </NoHRISIntegration>
    </>
  );
};
