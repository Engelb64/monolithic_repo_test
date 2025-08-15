import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import MediaQuery from "react-responsive";
import { withRouter } from "react-router-dom";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Drawer, Heading } from "@core/ui-legacy";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import useDelegateUser from "../../common/useDelegateUser";
import { withShowReceiptsBinPanelFlag } from "../../services/graphql/hoc";
import { TOGGLE_SHOW_RECEIPTS_BIN_PANEL } from "../../services/graphql/mutations";
import { shouldUseDelegateContext } from "../../utils";
import ReceiptBinDropZone from "./ReceiptBinDropZone";
import ReceiptsBinContent from "./ReceiptsBinContent";

const { MOBILE, DESKTOP } = MQBreakPoints;

const media = generateMedia({
  medium: `${DESKTOP.minWidth}px`,
});

const DrawerStyled = styled(Drawer)`
  margin-top: 3.25rem;

  ${media.greaterThan("medium")`
    margin-top: 4rem;
  `};
  .ant-drawer-content-wrapper {
    max-height: calc(100% - 3.25rem);
    ${media.greaterThan("medium")`
      max-height: calc(100% - 4rem);
    `};
  }

  .ant-drawer-content {
    height: 100%;
    ${media.greaterThan("medium")`
      padding: 0 !important;
    `};
  }

  .ant-drawer-header {
    padding: 1rem 1rem 0 !important;
    ${media.greaterThan("medium")`
      margin-top: 2rem !important;
    `};
  }

  .ant-drawer-title {
    padding-left: 24px;
  }

  .ant-drawer-body {
    padding: 0 2.5rem !important;
    display: flex;
    flex-direction: column;
    flex: 1;
    overflow: hidden;
  }

  .ant-drawer-close-x {
    font-size: 1.125rem;
    ${media.greaterThan("medium")`
      margin-top: 2rem !important;
      margin-right: 2rem !important;
    `};
  }

  .ant-drawer-wrapper-body {
    display: flex;
    flex-direction: column;
    overflow: hidden !important;
  }
`;

const ReceiptsBinPanel = ({ match, isReceiptsBinPanelVisible }) => {
  const [delegateUser] = useDelegateUser();
  const delegateOf =
    delegateUser && shouldUseDelegateContext(match.path) ? delegateUser.ID : undefined;

  const handleToggleReceiptsBin = (setShowReceiptsBinPanel) => {
    setShowReceiptsBinPanel({
      variables: { visible: !isReceiptsBinPanelVisible },
    });
  };

  return (
    <Mutation mutation={TOGGLE_SHOW_RECEIPTS_BIN_PANEL} ignoreResults>
      {(setShowReceiptsBinPanel) => (
        <MediaQuery {...MOBILE}>
          {(isMobile) => (
            <DrawerStyled
              title={
                <Heading as="h2">
                  {delegateUser && shouldUseDelegateContext(match.path)
                    ? `${delegateUser.fullName}'s Receipts`
                    : "Receipts"}
                </Heading>
              }
              placement="right"
              width={isMobile ? "100%" : 570}
              mask={false}
              closable
              zIndex={1}
              onClose={() => {
                handleToggleReceiptsBin(setShowReceiptsBinPanel);
              }}
              visible={isReceiptsBinPanelVisible}
              level={null}
              getContainer={() => document.querySelector("#affix-receipt-bin-panel")}
            >
              <ReceiptBinDropZone delegateOf={delegateOf}>
                {({ openFileDialog }) => (
                  <ReceiptsBinContent
                    match={match}
                    delegateOf={delegateOf}
                    openFileDialog={openFileDialog}
                  />
                )}
              </ReceiptBinDropZone>
            </DrawerStyled>
          )}
        </MediaQuery>
      )}
    </Mutation>
  );
};

ReceiptsBinPanel.propTypes = {
  match: PropTypes.shape({
    params: PropTypes.shape({
      id: PropTypes.string,
    }),
    path: PropTypes.string,
  }),
  isReceiptsBinPanelVisible: PropTypes.bool,
};

export default withShowReceiptsBinPanelFlag(withRouter(ReceiptsBinPanel));
