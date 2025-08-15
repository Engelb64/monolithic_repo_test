import styled from "styled-components";
import media from "styled-media-query";

import { Button, Card, Form, Heading, ListDraggable } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const DetailsCard = styled(Card)`
  ${media.lessThan("991px")`
		margin-right: -0.5rem;
	`}
  background-color: ${Colors.bg_gray};
  border-radius: 0.5rem;
  border-color: ${Colors.lunar_gray};
  margin-bottom: 1rem;

  div.ant-card-body {
    padding: 1rem;
  }
`;

export const ThreeFieldsWrapper = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  margin-top: 1.5rem;
`;

export const CardContent = styled.div`
  margin-top: 1.5rem;
`;

export const StyledForm = styled(Form)`
  ${media.lessThan("1004px")`
    width: 655px;
	`};
  ${media.lessThan("1400px")`
    width: 500px;
	`};
  width: 655px;
`;

export const Text = styled.p`
  color: ${Colors.midnight};
  font-size: 1rem;
  line-height: 1;
  margin-bottom: 0;
  font-weight: 350;
`;

export const CheckboxWrapper = styled.div`
  display: flex;
  align-items: center;
  margin: 1rem 0;

  & > div:first-of-type {
    margin: 0 !important;
    padding-bottom: 0;
  }

  column-gap: 0.5rem;
`;

export const FormWithPreviewWrapper = styled.div`
  display: flex;
  column-gap: 40px;
  padding-top: 2rem;
`;

export const StyledBtn = styled(Button)`
  margin-bottom: 1.5rem;
`;

export const ListItem = styled(ListDraggable.Item)`
  padding: 0.5rem;
  background-color: ${Colors.bg_gray};
  border-top: 1px solid ${Colors.cool_gray};

  &:last-of-type {
    border-bottom: 1px solid ${Colors.cool_gray};
  }

  div {
    div {
      svg {
        top: -2px;
        position: relative;
      }
    }
  }
`;

export const StyledListDraggable = styled(ListDraggable)`
  margin-top: 1.5rem;
  margin-bottom: 1rem;
`;

export const NavLinkPath = styled.span`
  font-size: 0.75rem;
  font-weight: 500;
  margin-left: 0.5rem;
`;

export const InternalLinkSpan = styled.span`
  color: ${Colors.monumental};
`;

export const TopSection = styled.div`
  display: flex;
  justify-content: space-between;
  max-height: 3rem;
`;

export const Section = styled.section`
  max-width: 1360px;
`;

export const LastEditedBy = styled.p`
  font-weight: 350;
  font-size: 0.75rem;
  line-height: 1.25rem;
  color: ${Colors.monumental};
`;

export const ExternalLink = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;

  > button > i.anticon {
    line-height: 1.15;
  }
`;

export const StyledHeading = styled(Heading)`
  margin-bottom: 5px;
`;
