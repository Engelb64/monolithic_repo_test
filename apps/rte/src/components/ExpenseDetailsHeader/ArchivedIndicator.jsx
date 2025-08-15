import styled from "styled-components";

import { Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const DivStyled = styled.span`
  margin-left: 0.5rem;
`;

const IconStyled = styled(Icon)`
  color: ${Colors.monumental};
`;

const SpanStyled = styled.span`
  color: ${Colors.monumental};
`;

const ArchivedIndicator = () => (
  <DivStyled>
    <IconStyled type="file-done" />
    <SpanStyled>Archived</SpanStyled>
  </DivStyled>
);

export default ArchivedIndicator;
