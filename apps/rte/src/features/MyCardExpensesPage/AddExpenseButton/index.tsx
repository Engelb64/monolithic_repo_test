import { useCallback, useContext, useMemo, useState } from "react";
import moment from "moment-timezone";
import { useMutation } from "react-apollo";
import { useHistory } from "react-router-dom";

import { Button, Dropdown, Menu, Notifier } from "@core/ui-legacy";

import CarImage from "../../../assets/imgs/car-2.svg?react";
import DollarCircle from "../../../assets/imgs/dollar-circle.svg?react";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../../common/userHasFeatures";
import { CREATE_OUT_OF_POCKET } from "../../../services/graphql/mutations";
import FeatureFlags from "../../../utils/featureFlags";
import {
  constructRoute,
  MYCARD_EXPENSE_DETAILS,
  SPEND_EXPENSE_DETAILS,
} from "../../../utils/routes";
import type { IAuthUser } from "../../UserInfoPage/types";
import {
  ButtonStyled,
  IconContainer,
  IconStyled,
  MenuStyled,
  OldCarImageStyled,
  OldReceiptImageStyled,
} from "./styles";
import type { AddExpenseButtonProps, AddExpenseType } from "./types";

const AddExpenseButton = ({ delegateOf }: AddExpenseButtonProps) => {
  const user = useContext<IAuthUser>(AuthUserContext);
  const history = useHistory();
  const [createOutOfPocket, { loading }] = useMutation(CREATE_OUT_OF_POCKET);
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const { isOOPEnabled, isMileageEnabled, virtualMultiCardEnabled } = useMemo(
    () => ({
      isOOPEnabled: userHasFeatures(user.toggles, [FeatureFlags.OUT_OF_POCKET]),
      isMileageEnabled: userHasFeatures(user.toggles, [FeatureFlags.MILEAGE]),
      virtualMultiCardEnabled: userHasFeatures(user.toggles, [FeatureFlags.VIRTUAL_MULTI_CARD]),
    }),
    [user.toggles],
  );

  const isAddExpenseButtonExist = isOOPEnabled || isMileageEnabled;

  const handleItemClick = useCallback(
    async (type: AddExpenseType) => {
      try {
        setDropdownVisible(false);
        const result = await createOutOfPocket({
          variables: {
            input: {
              dateTime: moment().format(),
              isMileage: type === "mileage",
            },
            delegateOf,
          },
        });

        const expenseID = result.data.createOutOfPocket.ID;

        history.push(
          constructRoute(virtualMultiCardEnabled ? SPEND_EXPENSE_DETAILS : MYCARD_EXPENSE_DETAILS, {
            id: expenseID,
          }),
        );
      } catch {
        Notifier.notification({
          key: "create-OOP-notifier-error",
          type: "error",
          message: "Create expense",
          description: "Failed to create a new expense. Please try again.",
        });
      }
    },
    [createOutOfPocket, delegateOf, history, virtualMultiCardEnabled],
  );

  if (!isAddExpenseButtonExist) return null;

  if (virtualMultiCardEnabled) {
    return (
      <Dropdown
        {...{
          trigger: ["click"],
          overlay: (
            <MenuStyled>
              <Menu.ItemGroup {...{ title: "Reimbursable" }}>
                {isOOPEnabled && (
                  <Menu.Item {...{ onClick: () => handleItemClick("oop") }}>
                    <IconContainer>
                      <DollarCircle {...{ role: "img", "aria-label": "manual expense" }} />
                    </IconContainer>
                    Out of Pocket
                  </Menu.Item>
                )}
                {isMileageEnabled && (
                  <Menu.Item {...{ onClick: () => handleItemClick("mileage") }}>
                    <IconContainer>
                      <CarImage {...{ role: "img", "aria-label": "mileage expense" }} />
                    </IconContainer>
                    Mileage
                  </Menu.Item>
                )}
              </Menu.ItemGroup>
            </MenuStyled>
          ),
          getPopupContainer: (triggerNode) => triggerNode.parentNode as HTMLElement,
          onVisibleChange: setDropdownVisible,
          placement: "bottomRight",
        }}
      >
        <ButtonStyled
          {...{
            id: "add-expense-btn",
            size: "large",
            loading,
            type: "primary",
          }}
        >
          Add expense <IconStyled {...{ type: "down", $dropdownVisible: dropdownVisible }} />
        </ButtonStyled>
      </Dropdown>
    );
  }

  return (
    <Dropdown
      {...{
        trigger: ["click"],
        overlay: (
          <Menu>
            {isOOPEnabled && (
              <Menu.Item {...{ onClick: () => handleItemClick("oop") }}>
                <OldReceiptImageStyled {...{ role: "img", "aria-label": "manual expense" }} />
                Manually create expense
              </Menu.Item>
            )}
            {isMileageEnabled && (
              <Menu.Item {...{ onClick: () => handleItemClick("mileage") }}>
                <OldCarImageStyled {...{ role: "img", "aria-label": "mileage expense" }} />
                Add mileage expense
              </Menu.Item>
            )}
          </Menu>
        ),
        getPopupContainer: (triggerNode) => triggerNode.parentNode as HTMLElement,
        onVisibleChange: setDropdownVisible,
      }}
    >
      <Button
        {...{
          id: "add-expense-btn",
          size: "large",
          loading,
        }}
      >
        Add expense
      </Button>
    </Dropdown>
  );
};

export default AddExpenseButton;
