import PropTypes from "prop-types";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import TravelInfoPage from "./TravelInfoPage";

const TravelInfoWrapper = ({ history, authUser }) => (
  <TravelInfoPage history={history} userID={authUser.ID} authUser={authUser} />
);

TravelInfoWrapper.propTypes = {
  history: PropTypes.object,
  authUser: PropTypes.object,
};

export default withAuthUser(TravelInfoWrapper);
