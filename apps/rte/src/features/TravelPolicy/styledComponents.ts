import styled from "styled-components";

import { Button, Divider, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const Wrapper = styled.div`
  padding: 0 1rem;
  display: flex;
  flex-direction: column;
`;
export const Content = styled.div`
  max-width: 58rem;
  width: 100%;
  min-height: 10vh;
  margin: 0 auto;
`;

export const Title = styled.h1`
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 2rem;
  margin: 0 0 1rem;
`;

export const Subtitle = styled.h4`
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0 0 0.5rem;
`;

export const SmallTitle = styled.h5`
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.5rem;
  margin: 0;
`;

export const Clickable = styled.div`
  padding: 1rem 0 0.5rem;
  cursor: pointer;
`;

export const SubText = styled.div`
  font-size: 0.75rem;
  font-weight: normal;
  line-height: 1.25rem;
  color: ${Colors.monumental};
`;

export const Description = styled.div`
  font-size: 1rem;
  line-height: 1.5rem;
  max-width: 36rem;
  margin-bottom: 1.5rem;

  span {
    color: ${Colors.monumental};
  }
`;

export const Head = styled.div`
  display: flex;
  justify-content: space-between;
`;

export const PolicySection = styled.section`
  border-radius: 0.5rem;
  background-color: ${Colors.bg_gray};
  padding: 1.5rem;
`;

export const DividerStyled = styled(Divider)`
  margin: 0;
`;

export const AddBtn = styled(Button)`
  padding: 0 12px;

  & > i {
    margin-right: 0;
  }
`;

export const AddIcon = styled(Icon)`
  vertical-align: 0.0625rem !important;
  margin-right: 0.625rem;
`;
