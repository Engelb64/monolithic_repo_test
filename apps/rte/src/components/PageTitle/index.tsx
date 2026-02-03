import styled, { css } from "styled-components";
import { generateMedia } from "styled-media-query";

import { Actions, Heading, Icon, Inline } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Section from "../Section";
import type { PageTitleProps } from "./types";

const media = generateMedia({
  medium: "62.75rem",
});

const HeadingStyled = styled(Heading)`
  margin-bottom: 0 !important;
  display: inline;
  ${media.lessThan("medium")`
    margin-bottom: 0.75rem !important;
  `};
`;

type GoBackBtnProps = {
  layoutV2: boolean;
};

const commonButtonStyles = css`
  background-color: transparent;
  display: inherit;
  align-items: center;
  color: ${Colors.monumental};
  border: 0;
  cursor: pointer;
  padding: 0;

  :focus {
    outline: none;
  }
`;

const GoBackBtn = styled("button")<GoBackBtnProps>`
  ${commonButtonStyles}
  ${({ layoutV2 }) =>
    !layoutV2 &&
    `margin-top: -1.3125rem;`} /* This is necessary to show the button outside the page layout padding */
`;

const IconStyled = styled(Icon)`
  line-height: 1 !important;
  vertical-align: 0.0625rem !important;
`;

const InlineStyled = styled(Inline)`
  align-items: flex-start !important;
`;

const FlagStyled = styled("span")`
  color: ${Colors.monumental};
  size: 1.25rem;
  margin-left: 0.5rem;
`;

const SubTitle = styled.div<{ restrictWidth?: boolean }>`
  margin: 0.75rem 0;
  color: ${Colors.monumental};
  ${({ restrictWidth }) => restrictWidth && "max-width: 36rem"}
`;

const ActionsStyled = styled(Actions)`
  li {
    padding-right: 0.5rem;
  }
`;

const PageTitle = ({
  className,
  children,
  subTitle,
  subTitleOptions,
  headingAs = "h1",
  actions,
  goBack,
  goBackTitle,
  leftStyle,
  rightStyle,
  flag,
  flex,
  layoutV2 = false,
}: PageTitleProps) => {
  const renderLeft = () => (
    <>
      <HeadingStyled as={headingAs}>{children}</HeadingStyled>
      {flag && <FlagStyled>{flag}</FlagStyled>}
    </>
  );

  const renderActions = () => {
    return actions && actions.length > 0 ? <ActionsStyled items={actions} /> : null;
  };

  return (
    <Section className={className}>
      {goBack && (
        <GoBackBtn
          layoutV2={layoutV2}
          id="go-back-btn"
          onClick={goBack}
          role="button"
          aria-label={`Go back to ${goBackTitle || "previous page"}`}
        >
          <IconStyled type="left" aria-hidden="true" /> {goBackTitle || "Back"}
        </GoBackBtn>
      )}
      <InlineStyled
        className={`${className}__inlinestyled`}
        flex={flex}
        leftStyle={leftStyle}
        rightStyle={rightStyle}
        left={renderLeft()}
        right={renderActions()}
      />
      {subTitle && (
        <SubTitle
          restrictWidth={subTitleOptions?.restrictWidth}
          className={`${className}__subtitle`}
        >
          {subTitle}
        </SubTitle>
      )}
    </Section>
  );
};

export default PageTitle;
