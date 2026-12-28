// Loans, credit and the way a company goes under.
import { rateCycle } from './city.mjs';
export const LOAN = 6000;
export const STEP = 500;
export const STRIKES = 3;

export function newFinance() {
  return { credit: 60, missed: 0, history: [] };
}

// Monthly interest: 0.4% with perfect credit, 1% with none.
export function interestRate(state) {
  const mode = state.mode ?? {};
  const shock = mode.rateBump && state.month >= (mode.startMonth ?? 1) + mode.bumpFrom ? mode.rateBump : 0;
  return Math.max(.002, .004 + (100 - state.finance.credit) * .00006 + rateCycle(state) + shock);
}

export function creditLimit(state, rent) {
  return Math.floor((3000 + 20 * rent) * (.5 + state.finance.credit / 100) / STEP) * STEP;
}

export function quoteBorrow(state, rent) {
  if (state.over) return { reason: 'The bank has closed your account', amount: 0 };
  const room = creditLimit(state, rent) - state.debt;
  return room >= STEP ? { reason: '', amount: STEP } : { reason: 'Earn more rent or improve your credit to borrow', amount: 0 };
}

export function borrow(state, rent) {
  const quote = quoteBorrow(state, rent);
  if (quote.reason) return { ok: false, ...quote };
  state.cash += quote.amount;
  state.debt += quote.amount;
  return { ok: true, amount: quote.amount };
}

export function quoteRepay(state) {
  const amount = Math.min(STEP, state.debt);
  if (!amount) return { reason: 'No loan left', amount: 0 };
  return state.cash >= amount ? { reason: '', amount } : { reason: 'Insufficient cash', amount };
}

export function repay(state) {
  const quote = quoteRepay(state);
  if (quote.reason) return { ok: false, ...quote };
  state.cash -= quote.amount;
  state.debt -= quote.amount;
  return { ok: true, amount: quote.amount };
}

export function loanPayment(state) {
  const principal = Math.min(state.debt, Math.ceil(state.debt / 60));
  const interest = Math.ceil(state.debt * interestRate(state));
  return { principal, interest };
}

// After the month's bills: credit moves, missed payments count toward foreclosure.
export function settleFinance(state, statement, news) {
  const finance = state.finance;
  if (state.cash < 0) {
    finance.missed++;
    finance.credit = Math.max(0, finance.credit - 15);
    news.push({ text: finance.missed >= STRIKES ? 'Foreclosed' : finance.missed === STRIKES - 1 ? 'Final notice · cash below zero' : 'Payment missed · cash below zero', warn: true });
  } else {
    if (finance.missed) news.push({ text: 'Account back in good standing' });
    finance.missed = 0;
    finance.credit = Math.min(100, finance.credit + (statement.net >= 0 ? 3 : 1));
  }
  finance.history.push({ month: state.month, cash: Math.round(state.cash), net: statement.net });
  if (finance.history.length > 24) finance.history.shift();
  if (finance.missed >= STRIKES && !state.mode?.relaxed) state.over = { month: state.month, reason: 'foreclosure' };
}
