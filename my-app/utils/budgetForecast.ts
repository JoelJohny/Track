import { differenceInDays, todayKey, toDateKey } from './date';

export type BudgetRiskLevel = 'safe' | 'watch' | 'risk';

export interface BudgetForecastInput {
    startDate: string;
    endDate: string;
    budget: number;
    spent: number;
    // Part of `spent` dated before the trip starts (flights, hotels booked ahead).
    // It counts toward the total but not toward the daily burn rate.
    prepaid?: number;
    today?: string;
}

export interface BudgetForecast {
    totalDays: number;
    elapsedDays: number;
    remainingDays: number;
    budget: number;
    spent: number;
    prepaid: number;
    budgetRemaining: number;
    burnRatePerDay: number;
    projectedTotal: number;
    projectedOverrun: number;
    recommendedDailyLimit: number;
    requiredDailyReduction: number;
    riskLevel: BudgetRiskLevel;
}

const normalizeDateRange = (startDate: string, endDate: string, fallbackKey: string) => {
    const start = toDateKey(startDate) || fallbackKey;
    const endBase = toDateKey(endDate) || start;

    return {
        start,
        end: endBase < start ? start : endBase,
    };
};

export const getBudgetRiskLabel = (riskLevel: BudgetRiskLevel) => {
    switch (riskLevel) {
        case 'safe':
            return 'Safe';
        case 'watch':
            return 'Watch';
        case 'risk':
        default:
            return 'Risk';
    }
};

export const getBudgetRiskMessage = (
    forecast: BudgetForecast,
    formatAmount: (amount: number) => string = (amount) => amount.toFixed(2),
) => {
    if (forecast.elapsedDays === 0) {
        if (forecast.budget > 0 && forecast.spent > forecast.budget) {
            return 'Bookings made before the trip already exceed the budget.';
        }

        return 'Trip has not started yet. Forecast updates after your first active day.';
    }

    if (forecast.riskLevel === 'safe') {
        return 'At this pace, you are likely to stay within budget.';
    }

    if (forecast.riskLevel === 'watch') {
        return 'You are trending close to budget. Keep daily spend in check.';
    }

    if (forecast.requiredDailyReduction > 0 && forecast.remainingDays > 0) {
        return `Current pace may exceed budget. Reduce daily spend by ${formatAmount(forecast.requiredDailyReduction)} to recover.`;
    }

    return 'Current pace may exceed budget. Consider reducing spending.';
};

const getRiskLevel = (budget: number, spent: number, projectedTotal: number): BudgetRiskLevel => {
    if (budget <= 0) {
        return 'risk';
    }

    if (spent > budget * 1.02) {
        return 'risk';
    }

    const projectedRatio = projectedTotal / budget;

    if (projectedRatio <= 0.9) {
        return 'safe';
    }

    if (projectedRatio <= 1.02) {
        return 'watch';
    }

    return 'risk';
};

export const computeBudgetForecast = (input: BudgetForecastInput): BudgetForecast => {
    const today = input.today || todayKey();
    const dateRange = normalizeDateRange(input.startDate, input.endDate, today);

    const totalDays = differenceInDays(dateRange.end, dateRange.start) + 1;

    let elapsedDays = 0;
    if (today < dateRange.start) {
        elapsedDays = 0;
    } else if (today > dateRange.end) {
        elapsedDays = totalDays;
    } else {
        elapsedDays = differenceInDays(today, dateRange.start) + 1;
    }

    const remainingDays = Math.max(totalDays - elapsedDays, 0);
    const budget = Number.isFinite(input.budget) && input.budget > 0 ? input.budget : 0;
    const spent = Number.isFinite(input.spent) ? input.spent : 0;
    const prepaid = Number.isFinite(input.prepaid) ? Math.min(Math.max(input.prepaid || 0, 0), Math.max(spent, 0)) : 0;

    const burnRatePerDay = elapsedDays > 0 ? (spent - prepaid) / elapsedDays : 0;
    const projectedTotal = remainingDays > 0 ? spent + burnRatePerDay * remainingDays : spent;
    const budgetRemaining = budget - spent;
    const projectedOverrun = projectedTotal - budget;
    const recommendedDailyLimit = remainingDays > 0 ? Math.max(budgetRemaining / remainingDays, 0) : 0;
    const requiredDailyReduction = remainingDays > 0 && projectedOverrun > 0 ? projectedOverrun / remainingDays : 0;

    return {
        totalDays,
        elapsedDays,
        remainingDays,
        budget,
        spent,
        prepaid,
        budgetRemaining,
        burnRatePerDay,
        projectedTotal,
        projectedOverrun,
        recommendedDailyLimit,
        requiredDailyReduction,
        riskLevel: getRiskLevel(budget, spent, projectedTotal),
    };
};
