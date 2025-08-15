import { Link } from "react-router-dom";
import styled from "styled-components";

import { Card, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const StyledCard = styled(Card)`
  height: 150px;

  .ant-card-body {
    padding: 1rem;
  }
`;

const Title = styled.div`
  font-style: normal;
  font-weight: 375;
  font-size: 1rem;
  line-height: 2rem;
  color: ${Colors.midnight};
`;

const Description = styled.div`
  font-weight: 350;
  font-size: 0.75rem;
  line-height: 1rem;
  color: ${Colors.dark_gray};
`;

const StyledLink = styled(Link)<{ disabled?: boolean }>`
  opacity: ${(props) => (props.disabled ? 0.5 : 1)};
`;

type ToolCardProps = {
  description: string;
  icon: string;
  path: string;
  title: string;
  disabled?: boolean;
};
const ToolCard = ({ path, disabled, title, description, icon }: ToolCardProps) => (
  <StyledLink to={path} disabled={disabled}>
    <StyledCard>
      <Icon type={icon} />
      <Title>{title}</Title>
      <Description>{description}</Description>
    </StyledCard>
  </StyledLink>
);

export default ToolCard;
