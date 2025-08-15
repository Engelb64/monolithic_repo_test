import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Card, Icon, Inline, List } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

const ListStyled = styled(List)`
  .ant-list-item {
    border: none !important;
  }

  max-height: 28.75rem !important;
  overflow-y: scroll !important;
`;

const ListWrapper = styled(Card)`
  .ant-card-head {
    padding: 0 1.5rem !important;
    min-height: 1.5rem;
  }

  .ant-card-head-title {
    padding: 0 !important;
  }

  .ant-card-body {
    padding: 0 0 0 0.5rem !important;
  }

  .ant-list {
    margin-top: 0.75rem;
  }
`;

const ListItemStyled = sansProps(styled, { active: true })(List.Item)`
  margin: 0.125rem 0;
  border-radius: 4px;
  background-color: ${({ active }) => (active ? Colors.lunar_gray : "transparent")};
  :hover {
    background-color: ${Colors.lunar_gray};
  }
`;

const IconStyled = styled(Icon)`
  color: ${Colors.link_blue} !important;
  font-size: 1rem;
  align-self: center;
`;

const InlineStyled = styled(Inline)`
  width: 100%;
  padding-left: 1rem;
  padding-right: 1rem;
`;

const UserList = ({ title, me, users, selectedUserID, onSelectUser }) => {
  const handleSelectUser = (user) => {
    if (onSelectUser) onSelectUser(user);
  };

  const renderSelectedIcon = () => <IconStyled type="check-circle" theme="filled" />;

  return (
    <ListWrapper title={title} bordered={false}>
      <ListStyled
        rowKey="ID"
        dataSource={me ? [me, ...users] : users}
        renderItem={(user) => {
          const isMe = user.ID === me.ID;
          const isSelected = user.ID === selectedUserID;
          const { fullName } = user;
          return (
            <ListItemStyled
              id={`${user.ID}-user-selection`}
              data-testid={`${user.ID}-user-selection`}
              onClick={() => handleSelectUser(user)}
              active={isSelected}
            >
              <InlineStyled
                left={
                  <Avatar
                    name={fullName}
                    label={isMe ? `${fullName} (Me)` : fullName}
                    userID={user.ID}
                    userColor={user.avatarBackgroundColor}
                    styleName={{ fontWeight: 400 }}
                    src={user.avatarURI}
                  />
                }
                right={isSelected ? renderSelectedIcon() : null}
                rightStyle={{ display: "flex" }}
              />
            </ListItemStyled>
          );
        }}
      />
    </ListWrapper>
  );
};

UserList.propTypes = {
  title: PropTypes.string,
  me: PropTypes.object,
  users: PropTypes.array,
  selectedUserID: PropTypes.string,
  onSelectUser: PropTypes.func,
};

export default UserList;
