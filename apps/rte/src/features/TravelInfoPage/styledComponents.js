import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

const widthStyle = `
    width: 58rem;
    @media (min-width: 1005px) and (max-width: 1160px) {
        width: 47rem;
    }
    
    @media (max-width: 950px) {
        width: 47rem;
    }
`;

const blockStyles = `
    ${widthStyle}
    border-radius: 0.5rem;
    background-color: ${Colors.bg_gray};
    padding: 1.5rem;
    box-sizing: border-box;
    border: 1px solid ${Colors.lunar_gray}
`;

export const Wrapper = styled.div`
  padding: 0 1rem;
  display: flex;
  flex-direction: column;
  align-items: center;
`;

Wrapper.GoBack = styled.div`
  ${widthStyle}

  & > div {
    margin-bottom: 1.5rem;

    & > button {
      margin: 0 0 0.58rem;
    }
  }
`;

export const Header = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 1.75rem;
`;

Header.Title = styled.h1`
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 2rem;
  margin: 0 0 0.5rem;
  ${widthStyle}
`;

Header.Text = styled.div`
  color: ${Colors.dark_gray};
  ${widthStyle}
`;

export const Body = styled.div`
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  ${({ isLoading }) => (isLoading ? "display: none" : "")};
`;

Body.TravelInfo = styled.section`
  ${blockStyles};
`;
Body.TravelDocuments = styled.section`
  ${blockStyles};
  margin-top: 1.5rem;
`;
Body.EmergencyContact = styled.section`
  ${blockStyles};
  margin-top: 1.5rem;
`;
Body.ApiErrorMessage = styled.section`
  ${blockStyles};
  justify-content: center;
  align-items: center;
  display: flex;
  height: 16.75rem;
`;
Body.InfoBlock = styled.section`
  ${blockStyles};
  \ &:not(:first-child) {
    margin-top: 1.5rem;
  }
`;

Wrapper.Body = Body;
Wrapper.Header = Header;
