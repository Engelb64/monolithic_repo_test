import PropTypes from "prop-types";

const RequestedForColumn = ({ name }) => <div>{name}</div>;

RequestedForColumn.propTypes = {
  name: PropTypes.string,
};

export default RequestedForColumn;
