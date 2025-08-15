import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

const blockStyles = `
    width: 100%;
    border-radius: 0.5rem;
    background-color: ${Colors.bg_gray};
    padding: 1.75rem;
    box-sizing: border-box;
`;

const profileStyles = `
    width: 100%;
    border-radius: 0.5rem;
    background: transparent !important;
    padding: 0rem;
    box-sizing: border-box;
`;

export const Wrapper = styled.div`
  padding: 0 1rem;
`;

Wrapper.Title = styled.h1`
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 2rem;
  margin: 0;
`;

export const Body = styled.div`
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  flex-direction: column;
  margin-top: 4.7rem;
`;

Body.PersonalInfo = styled.div`
  ${blockStyles};
`;
Body.ContactsInfo = styled.div`
  ${blockStyles};
  margin-top: 1.5rem;
`;
Body.UserAvatar = styled.div`
  ${profileStyles};
  justify-content: flex-start;
`;

Wrapper.Body = Body;
