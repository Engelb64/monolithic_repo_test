import { useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Button, Modal } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";

export const DISCONNECT_ERP = gql`
  mutation disconnectErp($id: ID!) {
    disconnectErp(id: $id) {
      ID
      connected
    }
  }
`;

const Wrapper = styled.div`
  max-width: 37.5rem;
`;

export const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const ERPDisconnect = ({ connector }) => {
  const [showModal, setShowModal] = useState(false);
  const [disconnectErp, { loading, error }] = useMutation(DISCONNECT_ERP, {
    optimisticResponse: {
      __typename: "Mutation",
      disconnectErp: {
        ID: connector.ID,
        connected: false,
        __typename: "ERPConnector",
      },
    },
  });

  if (!connector) return null;

  const toggleModal = () => {
    setShowModal(!showModal);
  };

  const handleDisconnect = (e) => {
    e.preventDefault();
    disconnectErp({ variables: { id: connector.ID } });
  };

  return (
    <Wrapper>
      <PageTitle
        headingAs="h4"
        subTitle={`By disconnecting ${connector.shortName}, expenses will not be exportable to ${connector.shortName}. Your import settings will be saved if you decide to re-connect ${connector.shortName} in the future.`}
      >
        Disconnect
      </PageTitle>
      <Button
        id="disconnect-btn"
        data-testid="disconnect-btn"
        type="danger"
        ghost
        size="large"
        onClick={toggleModal}
      >
        Disconnect {connector.shortName}
      </Button>
      {showModal && (
        <Modal
          visible
          centered
          title={`Disconnect ${connector.shortName}`}
          okText="Disconnect"
          cancelText="Back"
          onOk={handleDisconnect}
          onCancel={toggleModal}
          okButtonProps={{
            "data-testid": "disconnect-modal-btn",
            id: "disconnect-modal-btn",
            type: "danger",
            loading,
          }}
          cancelButtonProps={{ id: "disconnect-cancel-btn", type: "cancel" }}
        >
          {error && (
            <AlertStyled
              message="Oops! Something went wrong. Please try again."
              type="error"
              showIcon
            />
          )}
          <p>
            Are you sure that you want to disconnect {connector.name}? Expenses will no longer be
            exportable to {connector.shortName}.
          </p>
        </Modal>
      )}
    </Wrapper>
  );
};

ERPDisconnect.propTypes = {
  connector: PropTypes.object,
};

export default ERPDisconnect;
