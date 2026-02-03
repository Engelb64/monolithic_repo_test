import { get, isEmpty, kebabCase } from "lodash";
import PropTypes from "prop-types";
import styled, { css } from "styled-components";

import { Dropdown, Icon, Menu, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import HistoryIcon from "../../assets/imgs/History.svg?react";
import NoBookingIcon from "../../assets/imgs/no-trip.svg?react";
import ProfileIcon from "../../assets/imgs/Profile.svg?react";
import BookingIcon from "../../assets/imgs/travel-bag-grey.svg?react";
import useRunAction from "../../common/useRunAction";
import SimpleButton from "../SimpleButton";

const buttonStyle = css`
  padding: 0.3125rem 0.75rem;
  width: 100%;
  text-align: left;
`;

const StyledMenuItem = styled(Menu.Item)`
  padding: 0;
`;

const IconStyled = styled(Icon)`
  font-size: 1.125rem;
  vertical-align: 0 !important;
  width: 2rem;
  height: 2rem;
  background-color: ${Colors.lunar_gray};
  line-height: 1.9rem !important;
  border-radius: 50%;
  margin-left: 1rem;

  svg {
    color: ${({ disabled }) => (disabled ? Colors.fog_gray : "unset")};
  }
`;

const StyledSimpleButton = styled(SimpleButton)(...buttonStyle.toString());

const iconActions = {
  BOOKING: "This is a booking expense",
  NOT_BOOKING: "This is not a booking",
  DIFF_BOOKING: "Choose a different booking",
  EXTERNAL_BOOKING: "Change to external",
};

const FormActions = ({ actions, obj, showIcons, refetchQueries, successMessage }) => {
  const params = isEmpty(refetchQueries) ? null : { refetchQueries };
  const { runAction, loading } = useRunAction(params);

  const actionClick = async (action, data) => {
    const input = {};
    if (!isEmpty(action?.definitionParams)) {
      for (const param of action?.definitionParams) {
        input[param] = get(data, param, null);
      }
    }
    try {
      await runAction({
        variables: {
          actionID: action?.referenceID || action?.ID,
          input: JSON.stringify(input),
        },
      });
      if (successMessage) {
        Notifier.notification({
          type: "success",
          message: action?.name,
          description: successMessage,
        });
      }
    } catch {
      Notifier.notification({
        type: "error",
        message: action?.name,
        description: `Failed to run action "${action?.name}". Please try again.`,
      });
    }
  };

  const getIcon = (name) => {
    const iconMapper = {
      [iconActions.BOOKING]: BookingIcon,
      [iconActions.NOT_BOOKING]: NoBookingIcon,
      [iconActions.DIFF_BOOKING]: ProfileIcon,
      [iconActions.EXTERNAL_BOOKING]: HistoryIcon,
    };
    return iconMapper[name];
  };
  const getActionItems = () => {
    const menuItems = [];

    actions.forEach((action) => {
      const { name, referenceID, descriptions } = action;
      const icon = getIcon(name);
      const ActionIconStyled =
        icon &&
        styled(icon)`
          margin-right: 0.5em;
          fill: grey !important;
        `;

      menuItems.push({
        actionID: referenceID,
        actionLabel: descriptions,
        onClick: async () => {
          await actionClick(action, obj);
        },
        render: () => (
          <StyledSimpleButton inline>
            {showIcons === true && icon && <ActionIconStyled />}
            {name}
          </StyledSimpleButton>
        ),
      });
    });

    return menuItems.map((m) => {
      const id = `${kebabCase(m.actionID)}`;
      return (
        <StyledMenuItem key={id} id={id} disabled={m.disabled} onClick={m.onClick}>
          {m.render()}
        </StyledMenuItem>
      );
    });
  };
  const actionsMenu = <Menu>{getActionItems()}</Menu>;
  return (
    <Dropdown
      id="receipt-actions"
      overlay={actionsMenu}
      trigger={["click"]}
      placement="bottomRight"
      disabled={loading}
    >
      <IconStyled
        disabled={loading}
        type="ellipsis"
        role="img"
        data-testid="receipt-actions"
        aria-label="More options"
      />
    </Dropdown>
  );
};

FormActions.propTypes = {
  obj: PropTypes.object,
  actions: PropTypes.array,
  showIcons: PropTypes.bool,
  refetchQueries: PropTypes.arrayOf(PropTypes.string),
  successMessage: PropTypes.string,
};

FormActions.defaultProps = {
  actions: [],
  showIcons: false,
  refetchQueries: [],
  successMessage: null,
};

export default FormActions;
