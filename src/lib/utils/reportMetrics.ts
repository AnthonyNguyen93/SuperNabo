export function budgetTotals(categories: { amount: number; budget: number }[]) {
  return categories.reduce((total, category) => {
    if (category.budget > 0) {
      total.spent += category.amount;
      total.limit += category.budget;
      total.count++;
    }
    return total;
  }, { spent: 0, limit: 0, count: 0 });
}

export function budgetRate(spent: number, limit: number) {
  return limit > 0 ? (spent / limit) * 100 : 0;
}

export function pocketSavingsLabel(income: number, net: number) {
  return income <= 0 || net < -income ? 'Mới phát sinh' : `${((net / income) * 100).toFixed(1)}%`;
}
