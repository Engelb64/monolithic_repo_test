# Expense Migration Script

This script updates the `isOrgDirectPolicy` field on specified expense documents in MongoDB. It is intended for one-time migrations where certain expenses need to be marked as falling under an organization’s direct reimbursement policy.

---

## 🔧 Input Parameters

The script expects an `input/input.json` file with the following structure:

```json
{
  "dryRun": true,
  "env": "stage",
  "expenseIds": ["123", "456"],
  "orgID": "org-abc"
}
```
