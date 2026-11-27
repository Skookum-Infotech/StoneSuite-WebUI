// Chart-of-accounts category codes (lkp_coa_category.category_code) each item
// account may come from. The backend enforces the same lists
// (inventory/item_accounts.go); these only narrow what the pickers offer.

/** Revenue and Other Income. */
export const INCOME_CATEGORY_CODES = [4000, 8000];

/** Cost of Goods Sold, Operating Expenses and Finance Costs. */
export const EXPENSE_CATEGORY_CODES = [5000, 6000, 7000];

/** Assets. */
export const ASSET_CATEGORY_CODES = [1000];
