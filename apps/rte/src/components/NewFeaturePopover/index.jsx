import { useEffect, useState } from "react";
import { includes } from "lodash";
import PropTypes from "prop-types";
import { useApolloClient, useMutation } from "react-apollo";
import styled from "styled-components";

import { Button, Popover } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { GET_ME, UPDATE_USER_FLAGS } from "../../services/graphql/queries";

const CloseButton = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    color: white !important;
    font-size: 1rem;
    float: right;
  }
`;

const NewFeaturePopover = ({
  children,
  content,
  flag,
  authUser,
  loading,
  placement,
  autoAdjustOverflow,
  offset,
  ...otherProps
}) => {
  const { flags } = authUser;
  const apolloClient = useApolloClient();
  const [newAlert, setNewAlert] = useState(!!(!flags || !includes(flags, flag)));

  useEffect(() => {
    setNewAlert(!!(!flags || !includes(flags, flag)));
  }, [flag, flags]);
  const [updateUser] = useMutation(UPDATE_USER_FLAGS);

  const hideAlert = async () => {
    setNewAlert(false);
    const flagsData = Array.isArray(flags) ? [...flags] : [];
    flagsData.push(flag);

    const getMeQuery = apolloClient.readQuery({
      query: GET_ME,
    });

    apolloClient.writeQuery({
      query: GET_ME,
      data: {
        ...getMeQuery,
        me: {
          ...getMeQuery.me,
          flags: flagsData,
        },
      },
    });

    try {
      await updateUser({
        variables: { id: authUser.ID, input: { flags: flagsData } },
      });
    } catch (e) {
      apolloClient.writeQuery({
        query: GET_ME,
        data: getMeQuery,
      });

      throw e;
    }
  };

  return (
    <Popover
      styles={{
        color: "#fff",
      }}
      align={{
        offset,
      }}
      autoAdjustOverflow={autoAdjustOverflow}
      title={
        <>
          New!
          <CloseButton type="link" className="ant-popover-close" onClick={hideAlert}>
            x
          </CloseButton>
        </>
      }
      content={content}
      visible={newAlert && !loading}
      overlayClassName="popover-alert"
      placement={placement}
      {...otherProps}
    >
      {children || <span />}
    </Popover>
  );
};

NewFeaturePopover.defaultProps = {
  placement: "top",
  autoAdjustOverflow: false,
  offset: [0, -16],
};

NewFeaturePopover.propTypes = {
  children: PropTypes.element,
  content: PropTypes.string,
  flag: PropTypes.string,
  authUser: PropTypes.object,
  loading: PropTypes.bool,
  placement: PropTypes.string,
  autoAdjustOverflow: PropTypes.bool,
  offset: PropTypes.array,
};

export default withAuthUser(NewFeaturePopover);
