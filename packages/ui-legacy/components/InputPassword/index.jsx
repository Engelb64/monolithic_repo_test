import { PureComponent } from "react";

import Icon from "../Icon";
import Input from "../Input";

class InputPassword extends PureComponent {
  // eslint-disable-next-line react/state-in-constructor
  state = { showText: false };

  onShowText = () => this.setState((state) => ({ showText: !state.showText }));

  render() {
    const { showText } = this.state;
    const fieldProps = {
      ...this.props,
      type: showText ? "text" : "password",
      suffix: (
        <Icon type="eye" theme={showText ? "outlined" : "filled"} onClick={this.onShowText} />
      ),
    };
    // eslint-disable-next-line react/jsx-props-no-spreading
    return <Input {...fieldProps} />;
  }
}

export default InputPassword;
