import { memo } from "react";
import PropTypes from "prop-types";

import { Block, Title } from "./styledComponents";

const PersonalInfo = ({ user }) => (
  <>
    <Title>
      <Title.Text>Personal info</Title.Text>
    </Title>
    <Block>
      <Block.Title>Name</Block.Title>
      <Block.Value>{user.fullName}</Block.Value>
    </Block>
    <Block>
      <Block.Title>Email</Block.Title>
      <Block.Value>{user.emailAddress}</Block.Value>
    </Block>
    <Block>
      <Block.Title>Work address</Block.Title>
      <Block.Value>{`${user.billingAddress?.address} ${
        user.billingAddress?.address2 || ""
      }`}</Block.Value>
      <Block.Value>{`${user.billingAddress?.city}, ${user.billingAddress?.state} ${user.billingAddress?.postalCode}`}</Block.Value>
    </Block>
  </>
);

PersonalInfo.propTypes = {
  user: PropTypes.shape({
    ID: PropTypes.string,
    phone: PropTypes.string,
    fullName: PropTypes.string,
    emailAddress: PropTypes.string,
    billingAddress: PropTypes.shape({
      city: PropTypes.string,
      state: PropTypes.string,
      country: PropTypes.string,
      address: PropTypes.string,
      address2: PropTypes.string,
      postalCode: PropTypes.string,
    }),
  }),
};

export default memo(PersonalInfo);
