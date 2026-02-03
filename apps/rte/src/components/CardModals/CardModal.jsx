import { useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { Mutation, Query } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import {
  Alert,
  Col,
  Form,
  Heading,
  InputCurrencyNumber,
  Modal,
  OverlineLabel,
  Radio,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToDollars } from "@core/ui-legacy/utils";

import { isCredit } from "../../utils";
import { isNameValid, shippingOptions, validateCardLimitInput } from "../../utils/cards";

export const GET_DEFAULT_CARD_LIMIT = gql`
  query defaultCardLimit($id: String!) {
    defaultCardLimit(id: $id) {
      ID
      limit
    }
  }
`;

const RadioGroup = styled(Radio.Group)`
  .ant-radio-wrapper:last-child {
    padding-bottom: 0 !important;
  }
`;

const RadioStyled = styled(Radio)`
  display: block !important;
  margin-bottom: 0.3rem !important;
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

const OverlineLabelStyled = styled(OverlineLabel)`
  margin-bottom: 1rem;
`;

const HeadingStyled = styled(Heading)`
  margin-bottom: 0.5rem;
`;

const CardLimitInput = styled(InputCurrencyNumber)`
  ${media.greaterThan("medium")`
    max-width: 17.5rem !important;
    width: 100% !important;
  `};
`;

const ColStyled = styled(Col)`
  #shippingMethod {
    width: 100%;
  }
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const LinkStyled = styled.a`
  color: ${Colors.link_blue} !important;
  text-decoration: underline;

  :hover {
    text-decoration: underline;
  }

  :focus {
    text-decoration: underline;
    outline: 2px solid ${Colors.link_blue};
    outline-offset: 2px;
  }
`;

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

const UpdatedFees = () => (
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

const CardModal = ({
  user,
  form,
  onOk,
  onError,
  redirectLinkComponent,
  handleRequest,
  mutation,
  query,
  okText,
  title,
  isCardRequest,
  shippingAddress,
  selectedCardProgram,
  ...otherProps
}) => {
  const [feeStructure, setFeeStructure] = useState(false);
  const { address, address2, city, state, postalCode } = shippingAddress;
  const isNotValidAddress = () =>
    !!poBoxesAddress.test((address || "").trim()) || !!poBoxesAddress.test((address2 || "").trim());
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
      {feeStructure && <UpdatedFees />}
    </>
  );

  const styleLabel = { fontSize: "0.75rem", fontWeight: 700 };
  const styleText = {
    fontSize: "0.875rem",
    fontWeight: "normal",
    color: Colors.midnight,
  };

  return (
    <Mutation
      mutation={mutation}
      refetchQueries={[query]}
      onCompleted={() => {
        if (onOk) onOk(user.fullName);
      }}
    >
      {(issueCard, { loading, error }) => {
        const isUserFullNameValid = !isNameValid(user.fullName);
        const disableIssueCard = !isUserFullNameValid;
        return (
          <Modal
            {...otherProps}
            visible
            title={`${title} ${user.fullName}`}
            okText={okText}
            onOk={() =>
              new Promise((resolve, reject) => {
                form.validateFields(async (err, values) => {
                  if (err) reject();
                  try {
                    await handleRequest(issueCard, values);
                    resolve();
                  } catch {
                    reject();
                  }
                });
              })
            }
            okButtonProps={{
              type: "primary",
              loading,
              disabled: disableIssueCard,
            }}
            cancelButtonProps={{ type: "cancel" }}
          >
            <>
              {disableIssueCard && (
                <AlertStyled
                  message={
                    <span>
                      Unable to issue card to this user because {user.fullName} has special
                      characters in their name. Please edit this user’s name and try again.
                      <LinkStyled onClick={() => redirectLinkComponent()}> Edit user</LinkStyled>
                    </span>
                  }
                  s
                  type="error"
                  showIcon
                />
              )}
              {error && (
                <AlertStyled
                  message="Oops! Something went wrong. Please try again."
                  type="error"
                  showIcon
                />
              )}
              {!isCredit(selectedCardProgram) && (
                <p>New CenterCard for {user.fullName} will be sent to your company address.</p>
              )}
              {!isCardRequest && (
                <OverlineLabelStyled
                  label="Employee"
                  text={user.fullName}
                  styleLabel={styleLabel}
                  styleText={styleText}
                />
              )}
              <Query
                query={GET_DEFAULT_CARD_LIMIT}
                fetchPolicy="cache-and-network"
                variables={{
                  id: selectedCardProgram.ID,
                }}
              >
                {({ error: e, data = {} }) => {
                  if (e) console.error(e, "could not get default card limit");
                  const { defaultCardLimit } = data;
                  return (
                    <Form hideRequiredMark>
                      <Form.Field
                        as={CardLimitInput}
                        options={{
                          id: "cardLimit",
                          initialValue:
                            defaultCardLimit && defaultCardLimit.limit
                              ? convertToDollars(defaultCardLimit.limit)
                              : "",
                          rules: [
                            {
                              validator: validateCardLimitInput,
                            },
                          ],
                        }}
                        item={{
                          label: "Monthly card limit",
                          form,
                        }}
                        element={{
                          disabled: disableIssueCard,
                          size: "large",
                        }}
                      />
                    </Form>
                  );
                }}
              </Query>
              <HeadingStyled as="h5">Card will be sent to:</HeadingStyled>
              <OverlineLabelStyled
                label="Address"
                text={
                  <>
                    <div>{[address, address2 || ""].filter(Boolean).join(", ")}</div>
                    <div>{`${city}, ${state} ${postalCode}`}</div>
                  </>
                }
                styleLabel={styleLabel}
                styleText={styleText}
              />
              {/* Choose a shipping method */}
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
            </>
          </Modal>
        );
      }}
    </Mutation>
  );
};

CardModal.propTypes = {
  user: PropTypes.object.isRequired,
  onOk: PropTypes.func,
  onError: PropTypes.func,
  form: PropTypes.object,
  redirectLinkComponent: PropTypes.func,
  handleRequest: PropTypes.func,
  mutation: PropTypes.func,
  query: PropTypes.func,
  okText: PropTypes.string,
  title: PropTypes.string,
  isCardRequest: PropTypes.bool,
  shippingAddress: PropTypes.object.isRequired,
  selectedCardProgram: PropTypes.object,
};

export default Form.create()(CardModal);
