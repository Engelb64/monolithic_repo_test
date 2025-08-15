import PropTypes from "prop-types";

import { Block } from "./styledComponents";

const DataBlock = ({ title, value }) => (
  <Block>
    <Block.Title>{title}</Block.Title>
    <Block.Value isDisabled={!value}>{value || `No ${title} yet.`}</Block.Value>
  </Block>
);

DataBlock.propTypes = {
  title: PropTypes.string,
  value: PropTypes.string,
};

export default DataBlock;
