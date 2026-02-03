// Be aware that these are in order of "level" priority (e.g. CR has the highest level),
// so don't rearrange them unless you want to give one role a different level of access.
export enum RoleCode {
  /** CR - CID-Admin - root user */
  CR = "CR",
  /** Finance-Manager - manages the budget for a company */
  FM = "FM",
  /** Expense-Approver - can approve or reject expenses */
  EA = "EA",
  expenseDelegate = "expenseDelegate",
  insightsViewer = "insightsViewer",
  /** Center Travel Manager = Spotnana company admin and report admin */
  TM = "travelManager",
  travelArranger = "travelArranger",
  /** role to limit the employees that are able to book travel that have Spotnana enabled service */
  traveler = "traveler",
  /** Churn Zero Admin */
  CZ = "CZ",
  /** SP - Spender - a user who can make spend requests */
  SP = "SP",
  guestTraveler = "guestTraveler",
}
