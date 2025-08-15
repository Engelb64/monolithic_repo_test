import { useContext, useState } from "react";
import { useQuery as useTanstackQuery } from "@tanstack/react-query";
import { useQuery } from "react-apollo";

import { Heading, Spin } from "@core/ui-legacy";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { GET_FLAGS, GET_NOTIFICATIONS_EMAILS } from "../../services/graphql/queries";
import { getOrgConfig, orgConfigQueryKey, useHasHRIS } from "../../services/rest/hris";
import NotificationsField from "./components/NotificationsForms";
import { Body, Header, Wrapper } from "./styledComponents";

const NotificationsPage = () => {
  const [update, setUpdate] = useState(false);

  const { loading: loadingFlags } = useQuery(GET_FLAGS, {
    fetchPolicy: "network-only",
  });

  const { data: notificationsEmailsData, loading: loadingNotificationsEmails } = useQuery(
    GET_NOTIFICATIONS_EMAILS,
    {
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
  );

  const isRenderForm = !loadingNotificationsEmails && !loadingFlags;

  const reRender = () => setUpdate(!update);

  const hasHRIS = useHasHRIS();

  const {
    organization: { ID: orgId },
  } = useContext(AuthUserContext);

  const { data: orgConfig } = useTanstackQuery({
    queryKey: orgConfigQueryKey({ orgId }),
    enabled: hasHRIS,
    queryFn: getOrgConfig,
  });

  return (
    <Wrapper>
      <Header>
        <Heading as="h1">Notifications</Heading>
        <Header.Body>
          Configure email notifications. You can turn email notifications on or off,
          <br />
          select recipients, set thresholds and choose frequencies.
        </Header.Body>
      </Header>
      <Spin spinning={!isRenderForm}>
        <Body.Fields>
          {isRenderForm ? (
            <NotificationsField
              orgConfig={orgConfig}
              data={notificationsEmailsData?.notificationsEmails}
              onUpdate={reRender}
            />
          ) : null}
        </Body.Fields>
      </Spin>
    </Wrapper>
  );
};
NotificationsPage.propTypes = {};

export default NotificationsPage;
