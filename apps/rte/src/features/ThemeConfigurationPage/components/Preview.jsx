// Importing TS types for JSDocs for intellisense
import PropTypes from "prop-types";

import { Button } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import XIcon from "../../../assets/imgs/cancel-btn.svg?react";
import { FONT_VALUE_TO_URL } from "../constants";
import {
  BtnWrapper,
  CenterLogoStyled,
  ChromeContent,
  ChromeTab,
  ChromeTopNav,
  FauxBtn,
  FauxChrome,
  FauxLink,
  FauxLinkText,
  FauxTab,
  FauxTabsWrapper,
  FauxText,
  FaviconImage,
  HeaderButtons,
  LeftTabCurve,
  Links,
  LogoImage,
  PreviewChromeBar,
  PreviewWrapper,
  Rectangle,
  RightTabCurve,
  SkeletonRow,
  Square,
  StyledHeading,
  TopRow,
  WhiteSquare,
} from "./previewStyledComponents";

const Skeleton = () => (
  <SkeletonRow>
    <Square />
    <Rectangle />
    <Rectangle />
    <Rectangle />
    <Square />
  </SkeletonRow>
);

/**
 * @typedef NavLink
 * @type {object}
 * @property {string} path
 * @property {('EXTERNAL' | 'INTERNAL')} type
 *
 * @typedef Props
 * @type {object}
 * @property {WrappedFormUtils} form - form props
 * @property {NavLink[]} navLinks - nav links
 * @property {function():void} onDiscard - discard changes handler
 * @property {function():void} onSave - save changes handler
 * @property {string} [faviconURL] - base64 encoded favicon
 * @property {string} [logoURL] - base64 encoded logo
 * Theme Preview
 * @param {Props} props - form props and router props
 * @returns {React.ReactNode}
 */
export const Preview = ({ form, faviconURL, logoURL, onDiscard, onSave, navLinks }) => {
  const backgroundColor = form.getFieldValue("backgroundColor");
  const primaryColor = form.getFieldValue("primaryColor");
  const secondaryColor = form.getFieldValue("secondaryColor");
  const textColor = form.getFieldValue("textColor");
  const textElementColor = form.getFieldValue("textElementColor");
  const activeColor = form.getFieldValue("activeColor");
  const linkColor = form.getFieldValue("linkColor");
  const siteTitle = form.getFieldValue("siteTitle");
  const mainFont = form.getFieldValue("mainFont");
  const fontUrl = FONT_VALUE_TO_URL[mainFont];
  return (
    <PreviewWrapper>
      {fontUrl && <style>{`@import url("${fontUrl}");`}</style>}
      <HeaderButtons>
        <Button type="quaternary" onClick={onDiscard}>
          Discard Changes
        </Button>
        <Button type="primary" onClick={onSave}>
          Save
        </Button>
      </HeaderButtons>
      <FauxChrome font={mainFont}>
        <PreviewChromeBar>
          <WhiteSquare>
            <LeftTabCurve />
          </WhiteSquare>
          <ChromeTab>
            <FaviconImage
              src={faviconURL || `${window.origin}/favicon.ico`}
              alt="preview favicon"
            />
            {siteTitle}&nbsp;&nbsp;
            <XIcon height="8" width="8" />
          </ChromeTab>
          <WhiteSquare>
            <RightTabCurve />
          </WhiteSquare>
        </PreviewChromeBar>
        <ChromeTopNav backgroundColor={backgroundColor}>
          {logoURL ? (
            <LogoImage src={logoURL} alt="preview logo" />
          ) : (
            <CenterLogoStyled size={2} color={Colors.white} />
          )}
          <Links>
            {navLinks.map(({ path, type }) => (
              <FauxLink
                key={path}
                backgroundColor={textElementColor}
                activeColor={activeColor}
                isExternal={type === "EXTERNAL"}
              >
                <div />
              </FauxLink>
            ))}
          </Links>
        </ChromeTopNav>
        <ChromeContent>
          <TopRow>
            <StyledHeading as="h2" color={textColor}>
              {mainFont?.replaceAll('"', "")}
            </StyledHeading>
            <BtnWrapper>
              <FauxBtn color={textColor} backgroundColor={Colors.fog_gray}>
                Button
              </FauxBtn>
              <FauxBtn color="white" backgroundColor={primaryColor}>
                Button
              </FauxBtn>
            </BtnWrapper>
          </TopRow>
          <FauxText color={textColor}>{mainFont?.replaceAll('"', "")}</FauxText>
          <FauxLinkText color={linkColor}>link</FauxLinkText>
          <FauxTabsWrapper>
            <FauxTab color={secondaryColor}>Unsubmitted</FauxTab>
            <FauxTab color={Colors.monumental}>In Review</FauxTab>
            <FauxTab color={Colors.monumental}>All</FauxTab>
          </FauxTabsWrapper>
          <Skeleton />
          <Skeleton />
          <Skeleton />
          <Skeleton />
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </ChromeContent>
      </FauxChrome>
    </PreviewWrapper>
  );
};

Preview.propTypes = {
  form: PropTypes.object,
  faviconURL: PropTypes.string,
  logoURL: PropTypes.string,
  onDiscard: PropTypes.func,
  navLinks: PropTypes.arrayOf(PropTypes.object),
  onSave: PropTypes.func,
};
