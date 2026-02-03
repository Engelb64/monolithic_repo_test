import { List as AntList } from "antd";

import { withEmptyState } from "../../common/hoc";

const { Item } = AntList;
const List = withEmptyState(AntList);
List.Item = Item;
export default List;
