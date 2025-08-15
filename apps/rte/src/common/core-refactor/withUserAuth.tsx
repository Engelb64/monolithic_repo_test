import AuthUserContext from "../contexts/AuthUserContext";

const withAuthUser = (Component) => (props) => (
  <AuthUserContext.Consumer>
    {(me) => <Component {...props} authUser={me} />}
  </AuthUserContext.Consumer>
);

export default withAuthUser;
