import styled from "styled-components";

import { Tabs } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const StyledTabs = styled(Tabs)`
  .ant-tabs-bar {
    border-bottom: unset !important;
  }

  .ant-tabs-nav {
    color: #b9c4d3;
  }
`;

export const Header = styled.div`
  display: flex;
  flex-direction: column;
  color: ${Colors.midnight};
`;
export const Title = styled.div`
  font-weight: 600;
  font-size: 1.125rem;
`;
export const Text = styled.div`
  font-size: 12px;
  margin-bottom: 0.938rem;
`;

export const FrameStyled = styled.iframe`
  width: 100%;
  height: 100vh;
  border: none;
`;

export const FrameWrapper = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  border-radius: 0.5rem;
  background-color: ${Colors.bg_gray};
`;

export const ApiErrorMessage = styled.section`
  width: 53.25rem;
  border-radius: 0.5rem;
  background-color: ${Colors.bg_gray};
  padding: 1.75rem;
  box-sizing: border-box;

  @media (width >= 1005px) and (width <= 1090px) {
    width: 47rem;
  }

  justify-content: center;
  align-items: center;
  display: flex;
  height: 16.75rem;
`;

export const SubTitleWrap = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
`;

export const SmallTitleValue = styled.h5`
  font-size: 1rem;
  line-height: 1.5rem;
  margin: 0;
`;

export const SubTitle = styled.h4`
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0 0 1.5rem;
`;

export const PolicySection = styled.section`
  border-radius: 0.5rem;
  background-color: ${Colors.bg_gray};
  padding: 1.5rem;
  margin: 0 0 1.5rem;
`;

export const Description = styled.div`
  font-size: 1rem;
  line-height: 1.5rem;
  max-width: 47rem;
  margin-bottom: 1.5rem;

  span {
    color: ${Colors.monumental};
  }
`;

export const Content = styled.div`
  width: 100%;
  min-height: 10vh;
  margin: 0 auto;
  max-width: 90rem;
`;
