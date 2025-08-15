import PropTypes from "prop-types";

import { Form, Heading } from "@core/ui-legacy";

import DataBlock from "../DataBlock";
import { Block, RadioGroupContainer, RadioGroupStyled, RadioStyled } from "../styledComponents";

const MethodBlock = ({ isEditMode, form, nonSSOText, isSSOEnabled }) =>
  isEditMode ? (
    <>
      <Block>
        <Block.Value isDisabled>
          Select how users access the web and mobile apps. Please contact customer <br /> service if
          you need any additional information about how to configure the <br /> Single-Sign-On (SSO)
          option.
        </Block.Value>
      </Block>
      <Block>
        <Heading as="h5">Method</Heading>
        <Form.Field
          as={RadioGroupStyled}
          options={{
            id: "loginOption",
            initialValue: isSSOEnabled ? "sso" : "emailandpassword",
          }}
          item={{
            form,
            required: true,
          }}
          element={{
            children: (
              <RadioGroupContainer>
                <RadioStyled value="emailandpassword" selected>
                  {nonSSOText}
                </RadioStyled>
                <RadioStyled value="sso">Single-Sign-On (SSO)</RadioStyled>
              </RadioGroupContainer>
            ),
            size: "large",
          }}
        />
      </Block>
    </>
  ) : (
    <DataBlock title="Method" value={isSSOEnabled ? "Single-Sign-On (SSO)" : nonSSOText} />
  );

MethodBlock.propTypes = {
  nonSSOText: PropTypes.string,
  isSSOEnabled: PropTypes.bool,
  form: PropTypes.object,
  isEditMode: PropTypes.bool,
};

export default MethodBlock;
