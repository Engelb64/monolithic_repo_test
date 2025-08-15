import styled from "styled-components";
import media from "styled-media-query";

import { Actions } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const ActionsWrapper = styled.div`
  ${media.lessThan("medium")`
    position: fixed;
    bottom: 0;
    right: 0;
    background: ${Colors.white};
    padding: 1.5rem 3%;
    border-top: 1px solid ${Colors.lunar_gray};
    width: 100%;

  `};
`;

export const ActionsStyled = styled(Actions)`
  ${media.lessThan("medium")`
    position: relative;
    float: right;
  `};
`;

export const FieldWrapper = styled.div`
  max-width: 31.25rem;
  width: 100%;
`;

export const LargeFieldWrapper = styled.div`
  max-width: 46.875rem;
  width: 100%;
`;
