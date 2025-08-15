import { useState } from "react";
import type * as React from "react";
import gql from "graphql-tag";
import { Mutation, type MutationFunction, type MutationResult } from "react-apollo";
import styled from "styled-components";

import { Alert, Col, Form, Heading, Modal, OverlineLabel, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import type {
  AlertStyledProps,
  IssueReplacementCardModalProps,
  OverlineLabelProps,
} from "../../features/UserInfoPage/types";
import { CARD_FRAGMENT } from "../../services/graphql/fragments";
import { getCardProgram, isCredit, shippingOptions } from "../../utils";

const ISSUE_REPLACEMENT_CARD = gql`
  mutation issueReplacementCard($input: IssueReplacementCardInput!) {
    issueReplacementCard(input: $input) {
      ID
      cardItems {
        ...CardFragment
      }
    }
  }
  ${CARD_FRAGMENT}
`;

export const GET_USER = gql`
  query user($id: ID!, $showcarditems: Boolean) {
    user(id: $id, showcarditems: $showcarditems) {
      ID
      cardItems {
        ...CardFragment
      }
    }
  }
  ${CARD_FRAGMENT}
`;

const OverlineLabelStyled = styled(OverlineLabel)<OverlineLabelProps>`
  margin-bottom: 1rem !important;
`;

const HeadingReasons = styled(Heading)`
  margin-bottom: 0.75rem !important;
  margin-top: 0.75rem !important;
`;

const ColStyled = styled(Col)`
  #shippingMethod {
    width: 100%;
  }
`;

const HeadingStyled = styled(Heading)`
  margin-bottom: 0.5rem !important;
  margin-top: 1.5rem !important;
`;

const ActionMessage = styled.p`
  color: ${Colors.monumental} !important;
  margin-top: 2.5rem !important;
`;

const AlertStyled = styled(Alert)<AlertStyledProps>`
  margin-bottom: 1.25rem !important;
`;

const RadioStyled = styled(Radio)`
  margin-bottom: 0.3rem !important;
  display: block !important;
  width: 100%;

  i {
    display: inline !important;
    text-align: left !important;
    font-size: 14px !important;
    margin-left: 9px !important;
  }

  .ant-tooltip-inner {
    min-width: 300px !important;
    font-size: 12px !important;
  }

  .right {
    float: right;
    font-weight: 550;
  }
`;

const styleLabel = { fontSize: "0.75rem", fontWeight: 700 };

const styleText = {
  fontSize: "0.875rem",
  fontWeight: "normal",
  color: Colors.midnight,
};

const Warning = styled.p`
  font-size: 0.75rem;
  vertical-align: middle;
  margin-top: 0;
  margin-bottom: 0.25rem;
  margin-left: 1.5rem;
  color: rgb(0 0 0 / 25%);
`;

const FeeInfo = styled.div`
  font-size: 0.75rem;
  padding-left: 1.5rem;
  padding-top: 0.5rem;
  display: flex;
  width: 100%;
  flex-direction: column;
`;

const FeeTitle = styled.div`
  white-space: normal;
`;

const FeeBody = styled.div`
  padding-top: 0.5rem;
  display: flex;
  width: 100%;
  flex-direction: row;
  justify-content: space-between;
`;

const FeeLeftBlock = styled.div`
  display: flex;
  flex-direction: column;
  text-align: left;
`;

const FeeRightBlock = styled.div`
  display: flex;
  flex-direction: column;
  text-align: right;
  font-weight: 550;
`;

const poBoxesAddress = /^(PO BOX|POBOX|P\.O\. BOX|P\.O\. BOX\.)/i;

const UpdatedFeeInfoSection = () => (
  <FeeInfo>
    <FeeTitle>Priority shipping fees are based on the number of packages shipped + tax.</FeeTitle>
    <FeeBody>
      <FeeLeftBlock>
        <span>Domestic package (up to 20 cards per package)</span>
        <span>International package (up to 100 cards per package)</span>
      </FeeLeftBlock>
      <FeeRightBlock>
        <span>$30.00 + tax</span>
        <span>$80.00 + tax</span>
      </FeeRightBlock>
    </FeeBody>
  </FeeInfo>
);

const IssueReplacementCardModal = ({
  authUser,
  user,
  card,
  form,
  onCancel,
  onOk,
  ...otherProps
}: IssueReplacementCardModalProps) => {
  const [isLostOrStolen, setIsLostOrStolen] = useState<boolean>(true);
  const [feeStructure, setFeeStructure] = useState(false);
  const {
    organization: { cardPrograms, shippingAddress },
  } = authUser;

  const selectedCardProgram = getCardProgram(cardPrograms);

  let { address } = shippingAddress;
  let address2 = "";
  let { city, state, postalCode } = shippingAddress;
  if (isCredit(selectedCardProgram) && user.billingAddress) {
    ({ address, address2 } = user.billingAddress);
    ({ city, state, postalCode } = user.billingAddress);
  }

  const isNotValidAddress = () =>
    !!poBoxesAddress.test((address || "").trim()) || !!poBoxesAddress.test((address2 || "").trim());

  const RadioGroup = Radio.Group;

  const handleIssueReplacementCard = (issueReplacementCard) => {
    form.validateFields((err, values) => {
      if (!err) {
        const input = {
          replacedCardID: card.ID,
          reasonCode: isLostOrStolen ? "lost" : "damaged",
          userID: user.ID,
          shippingMethod: values.shippingMethod,
        };
        issueReplacementCard({
          variables: { input },
        });
      }
    });
  };

  const renderShippingMethod = () => (
    <>
      <RadioStyled value={shippingOptions.STANDARD} onClick={() => setFeeStructure(false)}>
        Standard Shipping (3-4 business days)
        <span className="right">Free</span>
      </RadioStyled>
      <RadioStyled
        value={shippingOptions.PRIORITY}
        disabled={isNotValidAddress()}
        data-testid="priority-shipping"
        onClick={() => setFeeStructure(true)}
      >
        Priority Shipping (1-2 business days)
        <span className="right">Variable</span>
      </RadioStyled>
      {isNotValidAddress() ? (
        <Warning>Priority shipping is not available for PO Boxes</Warning>
      ) : null}
      {feeStructure && <UpdatedFeeInfoSection />}
    </>
  );

  const handleReasonChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsLostOrStolen(!!e.target.value);
  };

  const getReasonSection = () => (
    <>
      <RadioStyled value>Lost or stolen card</RadioStyled>
      <RadioStyled value={false}>Damaged card</RadioStyled>
    </>
  );

  const getActionMessage = () => {
    if (isLostOrStolen) {
      return "This action will close the user’s current CenterCard and order a replacement card.";
    }
    return "This action will order a replacement card. The damaged card will remain active until the replacement is activated by user.";
  };

  return (
    <Mutation
      mutation={ISSUE_REPLACEMENT_CARD}
      refetchQueries={[
        {
          query: GET_USER,
          variables: { id: user.ID, showcarditems: true },
        },
      ]}
      onCompleted={() => {
        if (onOk) onOk(user.fullName || "");
      }}
    >
      {(
        issueReplacementCard: MutationFunction<unknown>,
        { loading, error }: MutationResult<unknown>,
      ) => (
        <Modal
          {...otherProps}
          visible
          title={`Issue replacement card to ${user.fullName}`}
          okText="Issue new card"
          onOk={() => handleIssueReplacementCard(issueReplacementCard)}
          okButtonProps={{ type: "primary", loading }}
          cancelButtonProps={{ type: "cancel" }}
          onCancel={() => onCancel && onCancel()}
        >
          <>
            {error && (
              <AlertStyled
                message="Oops! Something went wrong. Please try again."
                type="error"
                showIcon
              />
            )}
            {isCredit(selectedCardProgram) ? null : (
              <>
                <HeadingReasons as="h5">Reasons:</HeadingReasons>
                <Form>
                  <Form.Field
                    as={RadioGroup}
                    options={{
                      id: "cardReplacementReason",
                      initialValue: true,
                    }}
                    item={{
                      form,
                    }}
                    element={{
                      children: getReasonSection(),
                      onChange: handleReasonChange,
                    }}
                  />
                </Form>
              </>
            )}
            <HeadingStyled as="h5">The replacement card will be sent to:</HeadingStyled>
            <OverlineLabelStyled
              label="Address"
              text={
                <>
                  {[address, address2 || ""].filter(Boolean).join(", ")}
                  <div>{`${city}, ${state} ${postalCode}`}</div>
                </>
              }
              styleLabel={styleLabel}
              styleText={styleText}
            />
            {/* Shoose a shipping method */}
            <ColStyled>
              <HeadingStyled as="h6">Choose a shipping method</HeadingStyled>
              <Form.Field
                as={RadioGroup}
                options={{
                  id: "shippingMethod",
                  initialValue: shippingOptions.STANDARD,
                }}
                item={{
                  form,
                }}
                element={{
                  children: renderShippingMethod(),
                }}
              />
            </ColStyled>
            <ActionMessage>{getActionMessage()}</ActionMessage>
          </>
        </Modal>
      )}
    </Mutation>
  );
};

export default Form.create<IssueReplacementCardModalProps>()(IssueReplacementCardModal);
