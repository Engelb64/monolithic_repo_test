import styled from "styled-components";
import media from "styled-media-query";

import { Card } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

const DetailsCard = sansProps(styled, { noTopMargin: true })(Card)`
	${media.lessThan("991px")`
		margin-right: -0.5rem;
	`}
	background-color: ${Colors.bg_gray};
	border-radius: 0.5rem;
	border-color: ${Colors.lunar_gray};
	margin-bottom: 1.5rem;
`;

export default DetailsCard;
