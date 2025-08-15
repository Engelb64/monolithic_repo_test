import styled from "styled-components";
import media from "styled-media-query";

import { Heading } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import CenterLogo from "../../../components/CenterLogo";

export const FauxChrome = styled.div`
  /* stylelint-disable-next-line font-family-no-missing-generic-family-keyword */
  font-family: ${(props) => props.font}, "Whitney B";
  border-radius: 0.5rem;
  overflow: hidden;
  box-shadow: 0 4px 32px rgb(0 0 0 / 8%);
  width: 100%;
`;

export const HeaderButtons = styled.div`
  display: flex;
  column-gap: 0.5rem;
  margin-bottom: 2.5rem;
  justify-content: flex-end;
`;

export const CenterLogoStyled = styled(CenterLogo)`
  text-align: left;
  width: 5.5rem;
`;
export const PreviewWrapper = styled.div`
  position: fixed;
  top: 128px;
  height: 500px;

  --right-padding: 24px;

  left: 960px;
  width: calc(100vw - 960px - var(--right-padding));
  ${media.lessThan("1400px")`
    left: 760px;
    width: calc(100vw - 760px - var(--right-padding));
    `};
  ${media.lessThan("1004px")`
    width: calc(100vw - 550px - var(--right-padding));
    left: 550px;
	`};
  ${media.lessThan("800px")`
    display: none;
	`};
`;

export const PreviewChromeBar = styled.div`
  background-color: ${Colors.placeholder_gray};
  padding-top: 0.5rem;
  display: flex;
`;

export const WhiteSquare = styled.div`
  position: relative;
  height: 0.5rem;
  width: 0.5rem;
  background-color: white;
  margin-top: 1rem;
`;

export const LeftTabCurve = styled.div`
  position: absolute;
  background-color: ${Colors.placeholder_gray};
  top: 0;
  left: 0;
  height: 0.5rem;
  width: 0.5rem;
  border-bottom-right-radius: 0.5rem;
  overflow: hidden;
`;

export const RightTabCurve = styled.div`
  position: absolute;
  background-color: ${Colors.placeholder_gray};
  top: 0;
  left: 0;
  height: 0.5rem;
  width: 0.5rem;
  border-bottom-left-radius: 0.5rem;
  overflow: hidden;
`;

export const ChromeTab = styled.div`
  display: flex;
  align-items: center;
  font-family: sans-serif;
  font-weight: bold;
  background-color: ${Colors.white};
  border-top-left-radius: 0.5rem;
  border-top-right-radius: 0.5rem;
  width: fit-content;
  padding: 0 0.5rem;
  color: #737374;
  font-size: 0.75rem;
`;

export const ChromeTopNav = styled.div`
  padding: 0 1rem;
  background-color: ${(props) => props.backgroundColor};
  display: flex;
  align-items: center;
  height: 40px;
`;

export const ChromeContent = styled.div`
  padding-left: 1rem;
  margin-top: 1.5rem;
`;

export const LogoImage = styled.img`
  height: 0.75rem;
  margin-right: 0.25rem;
`;

export const FaviconImage = styled.img`
  width: 12px;
  margin-right: 4px;
`;

export const FauxLink = styled.div`
  height: 100%;
  display: flex;
  align-items: center;

  & > div {
    background-color: ${(props) => (props.isExternal ? Colors.medium_gray : props.backgroundColor)};
    height: 0.5rem;
    width: 1.5rem;
  }

  &:first-of-type {
    margin-top: 0.25rem;
    height: calc(100% - 0.25rem);
    border-bottom: 0.25rem solid ${(props) => props.activeColor};
  }
`;

export const Links = styled.div`
  margin-left: 1rem;
  display: grid;
  grid-template-columns: repeat(7, auto) 1fr;
  height: 100%;
  column-gap: 0.25rem;
  align-items: center;
  ${media.lessThan("1150px")`
    width: 20px;
    overflow: hidden;
	`};
  ${media.lessThan("1004px")`
    width: unset;
    overflow: unset;
	`};
  ${media.lessThan("900px")`
    width: 20px;
    overflow: hidden;
	`};
`;

export const FauxBtn = styled.button`
  background-color: ${(props) => props.backgroundColor};
  color: ${(props) => props.color};
  border: 0;
  box-shadow: none;
  border-radius: 0.25rem;
  line-height: 1;
  height: 2rem;
  padding: 0 15px;
`;

export const BtnWrapper = styled.div`
  margin-right: 1.5rem;
  display: flex;
  column-gap: 0.25rem;
  height: 1.5rem;
`;

export const TopRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  ${media.lessThan("1400px")`
    flex-direction: column;
    align-items: unset;
	`};
`;

export const Square = styled.div`
  height: 1rem;
  width: 1rem;
  background-color: ${Colors.lunar_gray};
`;

export const Rectangle = styled.div`
  height: 1rem;
  width: 7rem;
  background-color: ${Colors.lunar_gray};
`;

export const SkeletonRow = styled.div`
  display: flex;
  justify-content: space-between;
  padding-right: 1.5rem;
  margin-bottom: 1rem;
`;

export const StyledHeading = styled(Heading)`
  color: ${(props) => props.color};
`;

export const FauxText = styled.p`
  color: ${(props) => props.color};
  margin-top: 0.5rem;
`;

export const FauxLinkText = styled.p`
  color: ${(props) => props.color};
  text-decoration: underline;
  cursor: pointer;
`;

export const FauxTabsWrapper = styled.div`
  display: flex;
  border-bottom: 1px solid #e8e8e8;
  column-gap: 0.5rem;
  margin-bottom: 1rem;
  margin-right: 1rem;
`;

export const FauxTab = styled.div`
  color: ${Colors.monumental};

  &:first-of-type {
    color: ${(props) => props.color};
    border-bottom: 1px solid ${(props) => props.color};
  }
`;
