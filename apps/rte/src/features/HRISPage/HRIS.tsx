import { useCallback, useContext, useEffect, type Context } from "react";
import { useQuery } from "@tanstack/react-query";
import noop from "lodash/noop";
import styled from "styled-components";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { useChannel } from "../../common/useChannel";
import PageTitle from "../../components/PageTitle";
import { getOrgConfig, orgConfigQueryKey, useHasHRIS } from "../../services/rest/hris";
import type { IAuthUser } from "../UserInfoPage/types";
import { NoIntegration } from "./NoIntegration";
import { OrgConfiguration } from "./OrgConfiguration";

const Wrapper = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
`;

const Content = styled.div`
  width: 58rem;
  display: grid;
  grid-template-columns: 1fr auto;
`;

export const HRIS = () => {
  const {
    organization: { ID: orgId },
  } = useContext<IAuthUser>(AuthUserContext as Context<IAuthUser>);

  const hasHRIS = useHasHRIS();
  const { data: orgConfig, refetch } = useQuery({
    queryKey: orgConfigQueryKey({ orgId }),
    enabled: hasHRIS,
    queryFn: getOrgConfig,
  });

  const handleRefetch = useCallback(() => {
    void refetch();
  }, [refetch]);

  const channel = useChannel("hrisOrgActions", {
    variables: { orgID: orgId ?? "" },
    isEnabled: true,
    unsubscribeOnUnmount: false,
  });

  useEffect(() => {
    if (!channel) return noop;
    void channel.bind("orgCfgCreated", handleRefetch);
    return () => {
      channel.unbind_all();
    };
  }, [channel, handleRefetch]);

  return (
    <Wrapper>
      <Content>
        <PageTitle subTitle={<>Center integrates with the HR systems that power your business.</>}>
          HR Connect
        </PageTitle>
        {orgConfig ? (
          <OrgConfiguration orgConfig={orgConfig} refetch={handleRefetch} />
        ) : (
          <NoIntegration refetch={handleRefetch} />
        )}
      </Content>
    </Wrapper>
  );
};
