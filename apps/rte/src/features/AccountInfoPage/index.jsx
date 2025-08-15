import { useContext } from "react";
import { Col, Row } from "antd";
import PropTypes from "prop-types";

import { Spin } from "@core/ui-legacy";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import useAccountInfo from "../../common/useAccountInfo";
import { userHasFeatures } from "../../common/userHasFeatures";
import ComponentError from "../../components/ComponentError";
import featureFlags from "../../utils/featureFlags";
import ContactInfo from "./components/ContactInfo";
import PersonalInfo from "./components/PersonalInfo";
import UserAvatar from "./components/UserAvatar";
import { Body, Wrapper } from "./styledComponents";

const AccountInfoPage = ({ history, authUser }) => {
  const { data, loading, error } = useAccountInfo(authUser.ID);
  const { toggles } = useContext(AuthUserContext);
  const canChangeAvatar = userHasFeatures(toggles, [featureFlags.CHANGE_AVATAR]);

  if (error) return <ComponentError size="large" />;

  return (
    <Wrapper>
      <Wrapper.Title>Account info</Wrapper.Title>
      <Spin spinning={loading}>
        <Row>
          {canChangeAvatar ? (
            <Col xs={24} sm={10} md={8} lg={8} xl={6}>
              <Wrapper.Body>
                <Body.UserAvatar>{data.ID && <UserAvatar user={data} />}</Body.UserAvatar>
              </Wrapper.Body>
            </Col>
          ) : null}
          <Col xs={24} sm={14} md={16} lg={16} xl={18}>
            <Wrapper.Body>
              <Body.PersonalInfo>
                <PersonalInfo user={data} />
              </Body.PersonalInfo>
              <Body.ContactsInfo>
                <ContactInfo phone={data.phone} userID={data.ID} history={history} />
              </Body.ContactsInfo>
            </Wrapper.Body>
          </Col>
        </Row>
      </Spin>
    </Wrapper>
  );
};

AccountInfoPage.propTypes = {
  history: PropTypes.object,
  authUser: PropTypes.object,
};

export default withAuthUser(AccountInfoPage);
