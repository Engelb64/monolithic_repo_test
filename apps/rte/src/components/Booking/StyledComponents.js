import styled from "styled-components";

import { Icon, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import AirplaneIcon from "../../assets/imgs/airplane.svg?react";
import CarIcon from "../../assets/imgs/car.svg?react";
import HotelIcon from "../../assets/imgs/lodging.svg?react";
import SpotnanaLogo from "../../assets/imgs/tmc/spotnana.svg?react";

export const AirplaneTypeIcon = styled(AirplaneIcon)`
  transform: rotate(-45deg);
  margin-bottom: 0.25rem;
  color: ${Colors.midnight};
  width: 15px;
`;

export const CarTypeIcon = styled(CarIcon)`
  margin-bottom: 0.25rem;
  color: ${Colors.midnight};
  width: 15px;
`;

export const HotelTypeIcon = styled(HotelIcon)`
  margin-bottom: 0.25rem;
  color: ${Colors.midnight};
  width: 15px;
`;

export const Items = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 0;
  gap: 0.625rem;
  margin-top: 0.625rem;
`;

export const SpinStyled = styled(Spin)`
  width: 100%;
  margin-top: 1rem;
  background-color: transparent !important;
`;

export const MissingBooking = styled.div`
  font-size: 0.75rem;
  line-height: 1.25rem;
  color: ${Colors.monumental};
`;

export const MatchItem = sansProps(styled, { selected: true })("div")`
  background-color: ${({ selected }) => (selected ? `${Colors.sky}` : `${Colors.white}`)};
  border: 1px solid ${Colors.fog_gray};
    border-color: ${({ selected }) => (selected ? `${Colors.royal}` : `${Colors.fog_gray}`)};
  border-radius: 0.25rem;
  padding: 0.5rem;
  display: grid;
  grid-template-columns: 8% 33% 35% 17% 7%;
  width: 100%;
  margin: auto;
`;

export const ExternalItem = sansProps(styled, { selected: true })("div")`
  background-color: ${({ selected }) => (selected ? `${Colors.sky}` : `${Colors.white}`)};
  border: 1px solid ${Colors.fog_gray};
    border-color: ${({ selected }) => (selected ? `${Colors.royal}` : `${Colors.fog_gray}`)};
  border-radius: 0.25rem;
  padding: 1.1rem;
  width: 100%;
  margin: auto;
  color:  ${({ selected }) => (selected ? `${Colors.text}` : `${Colors.monumental}`)};
  display: grid;
  grid-template-columns: 93% 7%;
  gap: 1%;
`;

export const GroupedMatchItem = styled.div`
  @media (width >= 1005px) and (width <= 1480px) {
    display: none;
  }

  display: flex;
  gap: 0.25rem;

  div {
    min-width: auto;
  }
`;

export const MatchInfo = styled.div`
  min-width: 10rem;
  font-weight: 400;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding-right: 0.625rem;
  box-sizing: border-box;
`;

export const MatchInfoTop = styled.div`
  font-weight: 400;
  color: ${Colors.midnight};
  font-size: 1rem;
  line-height: 1.5rem;
`;

export const MatchInfoBottom = styled.div`
  font-weight: 400;
  color: ${Colors.monumental};
  font-size: 0.75rem;
  line-height: 1.25rem;
`;

export const MatchInfoBottomLast = styled(MatchInfoBottom)`
  text-align: right;
`;

export const MatchInfoTopLast = styled(MatchInfoTop)`
  text-align: right;
`;

export const SpotnanaLogoStyled = styled(SpotnanaLogo)`
  height: 1rem;
  width: 0.75rem;
  position: relative;
  top: -0.25rem;
  margin-right: 0.25rem;
`;

export const LogoWrapper = styled.div`
  display: flex;
`;

export const AirlineLogo = sansProps(styled, { url: true })("div")`
	position: relative;
	width: 2.5rem;
	height: 2.5rem;
	left: 0px;
	// this styling should work if we start getting url for logos as well
	background: url(${({ url }) => JSON.stringify(url)});
	background-repeat: no-repeat;
	background-position: center;
	border: 1.25px solid #F0F0F0;
	box-sizing: border-box;
	border-radius: 3.75rem;
`;

export const DivStyled = styled.div`
  margin: 1rem 0;
`;

export const SelectedIndicatorContainer = styled.div`
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding-right: 0.75rem;
`;

export const CheckIcon = sansProps(styled, { show: true })(Icon)`
  visibility: ${({ show }) => (show ? "visible" : "hidden")};
	line-height: 1.25rem;
  font-size: 0.75rem;
  height: 1.5rem;
  width: 1.5rem;
  border-radius: 50%;
  border: none;
  background-color: ${Colors.royal};
  color: ${Colors.white};
`;

export const NoValueLabel = styled.label`
  color: ${Colors.monumental};
`;

export { Button } from "@core/ui-legacy";
