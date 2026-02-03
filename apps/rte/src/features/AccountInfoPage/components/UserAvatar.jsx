import { useState } from "react";
import PropTypes from "prop-types";

import { Avatar, Col, Notifier, OverlineLabel, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { AVATAR_COLORS, getColorFromString } from "@core/ui-legacy/utils/getColorFromString";

import { useUpdateUserColor } from "../../../common/useAccountInfo";
import {
  Block,
  CellStyled,
  CheckIcon,
  ColorBlock,
  ColorButtonStyled,
  ProfileButton,
  Title,
  Wrapper,
} from "./styledComponents";

const TitleText = Title.Text;

const UserAvatar = ({ user }) => {
  const initialColor = user.avatarBackgroundColor || getColorFromString(user.ID);
  const [isEditMode, setEditMode] = useState(false);
  const [color, setColor] = useState(initialColor);
  const { updateUserColor, loading } = useUpdateUserColor();
  const colors = AVATAR_COLORS;

  const changeColor = () => setEditMode(true);

  const cancelColor = () => {
    setEditMode(false);
    setColor(initialColor);
  };

  const saveColor = async () => {
    if (color === initialColor) {
      setEditMode(false);
      return;
    }

    try {
      await updateUserColor({
        variables: {
          id: user.ID,
          input: {
            avatarBackgroundColor: color,
          },
        },
      });

      setEditMode(false);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Changes not saved",
        description: "Avatar color has not been saved.",
      });
    }
  };

  const handleSelectColor = (index) => {
    const selectedColor = colors[index];
    setColor(selectedColor);
  };

  const handleKeyDown = (event, index) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleSelectColor(index);
    }
  };

  const showSelected = (index) => {
    const selectedIndex = colors.indexOf(color);
    const display = selectedIndex === index;
    if (!display) return null;
    return (
      <CheckIcon
        id={`select-${index}`}
        data-testid={`select-${index}`}
        key={`select-${index}`}
        type="check-circle"
      />
    );
  };

  const showColorTable = () => {
    const rowList = [];
    const rowCount = Number.parseInt(Math.sqrt(colors.length), 10);
    const colCount = colors.length / rowCount;
    const selectedIndex = colors.indexOf(color);

    for (let i = 0; i < rowCount; i++) {
      const colList = [];
      for (let j = 0; j < colCount; j++) {
        const colorIndex = i + rowCount * j;
        const isSelected = selectedIndex === colorIndex;

        colList.push(
          <Col span={4} id={`col-${colorIndex}`} key={`col-${colorIndex}`}>
            <CellStyled
              role="radio"
              aria-checked={isSelected}
              aria-label={`Avatar color option ${colorIndex + 1}`}
              tabIndex={0}
              background={colors[colorIndex]}
              key={`radio-${colorIndex}`}
              id={`radio-${colorIndex}`}
              data-testid={`radio-${colorIndex}`}
              onClick={() => handleSelectColor(colorIndex)}
              onKeyDown={(event) => handleKeyDown(event, colorIndex)}
            >
              {showSelected(colorIndex)}
            </CellStyled>
          </Col>,
        );
      }
      rowList.push(
        <Row
          align="middle"
          gutter={[8, 16]}
          key={`row-${rowList.length}`}
          data-testid={`row-${rowList.length}`}
          style={{
            display: "flex",
          }}
        >
          {colList}
        </Row>,
      );
    }
    return <>{rowList}</>;
  };

  return (
    <>
      <Wrapper>
        <Avatar
          id="user-avatar"
          data-testid="user-avatar"
          name={user.fullName}
          userID={user.ID}
          userColor={color}
          size={100}
          styleAvatar={{
            border: Colors.white,
            color: Colors.white,
            fontSize: "2rem",
          }}
        />
      </Wrapper>
      <Block>
        <Title>
          <TitleText>Profile</TitleText>
        </Title>
        {isEditMode ? (
          <Block>
            <OverlineLabel label="Change Color" align="left" id="change-color-label" />
          </Block>
        ) : (
          <ProfileButton
            id="change-color-btn"
            data-testid="change-color-btn"
            type="blue-link"
            onClick={changeColor}
          >
            Change Color
          </ProfileButton>
        )}
      </Block>
      <Block>
        {isEditMode ? (
          <div id="choose-color-table" role="radiogroup" aria-labelledby="change-color-label">
            {showColorTable()}
          </div>
        ) : null}
      </Block>

      <ColorBlock>
        {isEditMode ? (
          <>
            <ColorButtonStyled
              id="cancel-color-btn"
              data-testid="cancel-color-btn"
              type="quaternary"
              onClick={cancelColor}
            >
              Cancel
            </ColorButtonStyled>
            <ColorButtonStyled
              id="save-color-btn"
              data-testid="save-color-btn"
              type="primary"
              background={Colors.midnight}
              onClick={saveColor}
              loading={loading}
            >
              Save
            </ColorButtonStyled>
          </>
        ) : null}
      </ColorBlock>
    </>
  );
};

UserAvatar.propTypes = {
  user: PropTypes.shape({
    ID: PropTypes.string,
    fullName: PropTypes.string,
    avatarBackgroundColor: PropTypes.string,
  }),
};

export default UserAvatar;
