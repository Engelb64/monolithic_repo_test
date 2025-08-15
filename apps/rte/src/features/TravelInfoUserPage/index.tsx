import PropTypes from "prop-types";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import ComponentError from "../../components/ComponentError";
import TravelInfoPage from "../TravelInfoPage/TravelInfoPage";

const TravelerInfoUserPage = ({ history, match, authUser }) => {
  if (!match?.params?.id) return <ComponentError size="large" />;

  return (
    <TravelInfoPage
      history={history}
      userID={match.params.id}
      goBackName="Travelers"
      authUser={authUser}
    />
  );
};

TravelerInfoUserPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
  authUser: PropTypes.object,
};

export default withAuthUser(TravelerInfoUserPage);
