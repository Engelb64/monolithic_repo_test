import { PureComponent } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Ellipsis, Icon, Input } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { generateRandomString } from "@core/ui-legacy/utils";

const EditableStyled = styled.div`
  position: relative;
`;

const Wrapper = styled.div`
  width: auto;
  line-height: 0px;
`;

const IconStyled = styled(Icon)`
  position: absolute;
  cursor: pointer;
`;

const IconCheckStyled = styled(IconStyled)`
  top: 9px;
  padding: 0 4px;
`;

const IconEditStyled = styled(IconStyled)`
  top: 5px;
  margin-left: 5px;
  display: none !important;
  ${EditableStyled}:hover & {
    display: inline-block !important;
    color: ${Colors.link_blue};
  }
`;

const EllipsisStyled = styled(Ellipsis)`
  display: -webkit-inline-box !important;
  width: auto;
  line-height: 1.5625rem;

  ${EditableStyled}:hover & {
    display: inline-block;
    color: ${Colors.link_blue};
  }
`;

class EditableCell extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      value: props.value,
      editable: false,
    };
  }

  handleChange = (e) => {
    const { value } = e.target;
    this.setState({ value });
  };

  check = () => {
    this.setState({ editable: false });
    const { onChange } = this.props;
    const { value } = this.state;
    if (onChange) {
      onChange(value);
    }
  };

  edit = () => {
    this.setState({ editable: true });
  };

  render() {
    const { className } = this.props;
    const { value, editable } = this.state;
    return (
      <EditableStyled className={className}>
        {editable ? (
          <Wrapper>
            <Input
              id={generateRandomString("EditableCellInput")}
              value={value}
              onChange={this.handleChange}
              onPressEnter={this.check}
            />
            <IconCheckStyled
              id={generateRandomString("EditableCellBtn")}
              type="check"
              onClick={this.check}
            />
          </Wrapper>
        ) : (
          <Wrapper>
            <EllipsisStyled lines={1}>{value || " "}</EllipsisStyled>
            <IconEditStyled type="edit" onClick={this.edit} />
          </Wrapper>
        )}
      </EditableStyled>
    );
  }
}

EditableCell.propTypes = {
  className: PropTypes.string,
  value: PropTypes.string,
  onChange: PropTypes.func,
};

export default EditableCell;
