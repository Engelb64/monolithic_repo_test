import { useCallback, useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import noop from "lodash/noop";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button, Heading } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { useChannel } from "../../common/useChannel";
import {
  disconnectOrg,
  getEmployeesToDeactivateQueryKey,
  getEmployeesToOnboardQueryKey,
  orgConfigQueryKey,
  type OrgConfig,
} from "../../services/rest/hris";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { NOTIFICATIONS } from "../../utils/routes";
import { DisconnectModal } from "./DisconnectModal";
import { LinkComponent } from "./LinkComponent";
import { OrgConfigForm } from "./OrgConfigForm";

const ConfigurationSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  grid-column: 1/-1;
  margin-bottom: 8.5rem;
`;
const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  background: ${Colors.bg_gray};
  padding: 1.5rem;
  border-radius: 0.5rem;
`;

const P = styled.p<{ $bold?: boolean; $center?: boolean }>`
  font-size: 1rem;
  margin: 0;
  text-align: ${(props) => (props.$center ? "center" : "left")};
  font-weight: ${(props) => (props.$bold ? "600" : "500")};
`;

const BtnWrapper = styled.div`
  width: fit-content;
  align-self: center;
`;

const SectionHeader = styled.div`
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 0.5rem;
`;

type OrgConfigurationProps = {
  orgConfig: OrgConfig;
  refetch: () => void;
};

export const OrgConfiguration = ({ orgConfig, refetch }: OrgConfigurationProps) => {
  const history = useHistory();
  const queryClient = useQueryClient();
  const {
    mutate: disconnectMutation,
    isLoading,
    isSuccess,
  } = useMutation({
    mutationFn: disconnectOrg,
    onSuccess: () => {
      queryClient.setQueryData(orgConfigQueryKey(orgConfig), null);
      queryClient.setQueryData(getEmployeesToOnboardQueryKey(orgConfig), null);
      queryClient.setQueryData(getEmployeesToDeactivateQueryKey(orgConfig), null);
    },
  });

  const canGoToNotifications = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.notifications.read],
  });

  const [isDisconnectModalOpen, setIsDisconnectModalOpen] = useState(false);
  const handleOpenDisconnectModal = useCallback(() => {
    setIsDisconnectModalOpen(true);
  }, []);

  const handleDisconnect = useCallback(() => {
    disconnectMutation();
  }, [disconnectMutation]);

  const handleGoToNotifications = useCallback(() => {
    history.push(NOTIFICATIONS);
  }, [history]);

  const handleDisconnectModalClose = useCallback(() => {
    setIsDisconnectModalOpen(false);
  }, []);

  if (isSuccess && isDisconnectModalOpen) {
    setIsDisconnectModalOpen(false);
  }

  const channel = useChannel("hrisOrgActions", {
    variables: { orgID: orgConfig.orgId },
    isEnabled: true,
  });

  useEffect(() => {
    if (!channel) return noop;
    channel.bind("orgCfgCreated", refetch);
    return () => {
      channel.unbind_all();
    };
  }, [channel, refetch]);

  return (
    <>
      <DisconnectModal
        isOpen={isDisconnectModalOpen}
        isLoading={isLoading}
        integrationName={orgConfig.integrationName}
        onClose={handleDisconnectModalClose}
        onDisconnect={handleDisconnect}
      />
      <ConfigurationSection>
        {orgConfig.status === "RELINK_NEEDED" && (
          <Section>
            <P $bold $center>
              <span style={{ fontSize: "1.75rem" }} role="img" aria-label="disconnected emoji">
                🚧
              </span>
              &nbsp;&nbsp;{orgConfig.integrationName} is disconnected
            </P>
            <P $center>
              Please Re-authenticate {orgConfig.integrationName} to re-establish the connection.
            </P>
            <BtnWrapper>
              <LinkComponent type="primary" onSuccess={refetch}>
                Re-authenticate
              </LinkComponent>
            </BtnWrapper>
          </Section>
        )}
        {!orgConfig.initialSyncComplete && (
          <Section>
            <P $bold $center>
              <span style={{ fontSize: "1.75rem" }} role="img" aria-label="trolley bus emoji">
                🚎
              </span>
              &nbsp;&nbsp;Hang tight!
            </P>
            <div>
              <P $center>The initial sync with an HR system can take</P>
              <P $center>24+ hours before this feature can be used.</P>
            </div>
          </Section>
        )}
        <Section>
          <SectionHeader>
            <Heading as="h3">{orgConfig.integrationName}</Heading>
            <Button type="danger-link" onClick={handleOpenDisconnectModal}>
              Disconnect
            </Button>
            <LinkComponent type="quaternary" onSuccess={refetch}>
              Re-authenticate
            </LinkComponent>
          </SectionHeader>
          <P>Please note: some HR systems need to be re-authenticated every 3 months.</P>
        </Section>
        <Section>
          <OrgConfigForm orgConfig={orgConfig} refetch={refetch} />
        </Section>
        <Section>
          <SectionHeader>
            <Heading as="h3">Email Notifications</Heading>
            <Button
              type="quaternary"
              onClick={handleGoToNotifications}
              disabled={!canGoToNotifications}
            >
              Go to Notifications
            </Button>
          </SectionHeader>
          <P>
            The admin who authenticated this HR system is added as the default recipient for emails
            <br />
            regarding this integration. The recipients can be managed on the notifications page.
          </P>
        </Section>
      </ConfigurationSection>
    </>
  );
};
