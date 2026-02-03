import { CardApprovalRequests } from "./CardApprovalRequest";
import { CostCenter } from "./CostCenter";
import { Expense } from "./Expense";
import { Organization } from "./Organization";

// key should be the same as collection name in lower case
export default {
  organization: Organization,
  costcenter: CostCenter,
  expense: Expense,
  cardapprovalrequests: CardApprovalRequests,
};
