import Responsive from "react-responsive";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";

const { MOBILE, DESKTOP } = MQBreakPoints;

export const Mobile = (props) => <Responsive {...props} {...MOBILE} />;
export const Desktop = (props) => <Responsive {...props} {...DESKTOP} />;
