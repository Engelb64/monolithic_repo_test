import styled from "styled-components";

import { Modal, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const Wrapper = styled.div`
  height: 10rem;
`;

const LoadingDiv = styled.div`
  display: flex;
  justify-content: center;
  margin-top: 3rem;
`;

const SpinStyled = styled(Spin)`
  color: ${Colors.baby_blue};
`;

const ConnectionModal = () => (
  <Modal
    data-testid="sftp-connection-modal"
    width="650px"
    title="Connect to Center using SFTP"
    footer={null}
    visible
  >
    <Wrapper>
      Center is configuring SFTP for your organization...
      <LoadingDiv>
        <SpinStyled size="large" spinning loadingOutlined />
      </LoadingDiv>
    </Wrapper>
  </Modal>
);

export default ConnectionModal;
