import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

export const Wrapper = styled.div`
  padding: 0 1rem;
`;
Wrapper.Title = styled.h1`
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 2rem;
  margin: 0 0 4.765rem;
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

Body.LoginOptions = styled.section`
  width: 53.25rem;
  border-radius: 0.5rem;
  background-color: ${Colors.bg_gray};
  padding: 1.75rem;
  box-sizing: border-box;

  @media (width >= 1005px) and (width <= 1090px) {
    width: 47rem;
  }
`;

Wrapper.Body = Body;
