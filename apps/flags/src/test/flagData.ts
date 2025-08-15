export const flagMockData: any[] = [
  {
    ID: "01",
    title: "Amount exceeds policy ",
    description: "The limit for \\<expense type\\> is $50 per expense",
    group: { name: "Policy Violation", type: "policyViolation" },
    type: "amountExceedsPolicy",
    isDeleted: false,
  },
  {
    ID: "02",
    title: "Exceeds attendee limit",
    description: "The limit for \\<thing\\> is $50 per person",
    group: { name: "Policy Violation", type: "policyViolation" },
    type: "exceedsAttendeeLimit",
    isDeleted: false,
  },
  {
    ID: "03",
    title: "Delinquent approval",
    description: "Expense must be reviewed \\<time\\> after submission",
    group: { name: "Overdue", type: "overdue" },
    type: "delinquentApproval",
    isDeleted: false,
  },
  {
    ID: "04",
    title: "Delinquent submission",
    description: "Expense must be submitted within \\<time\\> of settlement",
    group: { name: "Overdue", type: "overdue" },
    type: "delinquentSubmission",
    isDeleted: false,
  },
];
