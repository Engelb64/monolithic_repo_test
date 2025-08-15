import styled from "styled-components";

import { Button, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  height: 100%;

  & > * {
    width: 65%;
  }
`;

export const SpinStyled = styled(Spin)`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  width: 100%;
  background-color: transparent !important;
`;

export const Section = styled.div`
  width: 100%;
  padding: 1.5rem;
  border-radius: 0.5rem;
  border: 1px solid ${Colors.lunar_gray};
  background: ${Colors.bg_gray};
`;

export const SectionContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
`;

export const CardOverviewContainer = styled.div`
  display: flex;
  gap: 1.5rem;
`;

export const FieldList = styled.div<{ gapRem: number }>`
  display: flex;
  flex-direction: column;
  position: relative;
  gap: ${({ gapRem }) => `${gapRem}rem`};
`;

export const Field = styled.div``;

export const FieldLabel = styled.div`
  line-height: 1.5rem;
  font-weight: 600;
`;

export const FieldValue = styled.div`
  line-height: 1.5rem;
`;

export const ExpiresPlaceholder = styled.div`
  margin-top: 0.25rem;
  width: 2.75rem;
  height: 1.25rem;
  background-color: ${Colors.lunar_gray};
  border-radius: 0.125rem;
`;

export const FieldDescription = styled.div`
  color: ${Colors.dark_gray};
  font-size: 0.75rem;
  line-height: 1.25rem;
`;

export const DescriptiveFieldContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
`;

export const Capitalize = styled.span`
  text-transform: capitalize;
`;

export const FieldListHeader = styled.h2`
  margin: 0;
  font-size: 1.125rem;
  line-height: 1.5rem;
  font-weight: 650;
`;

export const ViewProfileButton = styled(Button)`
  position: absolute;
  top: 0;
  right: 0;
  padding: 0.25rem 0.75rem;
  line-height: 1.5rem;
`;

export const CardPreviewSpin = styled(Spin)`
  background-color: unset !important;
`;

export const CardPreviewContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
`;

export const ToggleSecurityInfoButton = styled(Button)`
  height: 1.5rem;
  font-size: 1rem;
  line-height: 1.5rem;

  &::after {
    display: none;
  }

  &[disabled] {
    color: ${Colors.sky_blue} !important;
    opacity: 0.4 !important;
    background-color: unset !important;
    border: none !important;
  }
`;
