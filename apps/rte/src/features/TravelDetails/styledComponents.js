import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

const blockStyles = `
    width: 53.25rem;
    border-radius: 0.5rem;
    background-color: ${Colors.bg_gray};
    padding: 1.75rem;
    box-sizing: border-box;
    
    @media (min-width: 1005px) and (max-width: 1090px) {
        width: 47rem;
    }
`;

export const Wrapper = styled.div`
  padding: 0 1rem;
`;
Wrapper.title = styled.h1`
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 2rem;
  margin: 0 0 1.375rem;
`;

Wrapper.description = styled.div`
  font-size: 1rem;
  line-height: 1.5rem;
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

Body.travelInfo = styled.section`
  ${blockStyles};
`;

Wrapper.Body = Body;
