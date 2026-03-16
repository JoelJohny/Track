export type BudgetRiskLevel = 'safe' | 'watch' | 'risk';

export interface BudgetForecastInput {
    startDate: string;
    endDate: string;
    budget: number;
    spent: number;
    now?: Date;
}

export interface BudgetForecast {
    totalDays: number;
    elapsedDays: number;
    remainingDays: number;
    budget: number;
    spent: number;
    budgetRemaining: number;
    burnRatePerDay: number;
    projectedTotal: number;
    projectedOverrun: number;
    recommendedDailyLimit: number;
    requiredDailyReduction: number;
    riskLevel: BudgetRiskLevel;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

const getInclusiveDays = (start: Date, end: Date) => {
    const diff = Math.floor((startOfDay(end).getTime() - startOfDay(start).getTime()) / DAY_MS);
    return Math.max(1, diff + 1);
};

const normalizeDateRange = (startDate: string, endDate: string, fallbackDate: Date) => {
    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);

    const safeStart = Number.isNaN(parsedStart.getTime()) ? startOfDay(fallbackDate) : startOfDay(parsedStart);
    const safeEndBase = Number.isNaN(parsedEnd.getTime()) ? safeStart : startOfDay(parsedEnd);
    const safeEnd = safeEndBase.getTime() < safeStart.getTime() ? safeStart : safeEndBase;

    return {
        start: safeStart,
        end: safeEnd,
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

export const getBudgetRiskMessage = (forecast: BudgetForecast) => {
    if (forecast.elapsedDays === 0) {
        return 'Trip has not started yet. Forecast updates after your first active day.';
    }

    if (forecast.riskLevel === 'safe') {
        return 'At this pace, you are likely to stay within budget.';
    }

    if (forecast.riskLevel === 'watch') {
        return 'You are trending close to budget. Keep daily spend in check.';
    }

    if (forecast.requiredDailyReduction > 0 && forecast.remainingDays > 0) {
        return `Current pace may exceed budget. Reduce daily spend by ${forecast.requiredDailyReduction.toFixed(2)} to recover.`;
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
    const now = input.now ? startOfDay(input.now) : startOfDay(new Date());
    const dateRange = normalizeDateRange(input.startDate, input.endDate, now);

    const totalDays = getInclusiveDays(dateRange.start, dateRange.end);

    let elapsedDays = 0;
    if (now.getTime() < dateRange.start.getTime()) {
        elapsedDays = 0;
    } else if (now.getTime() > dateRange.end.getTime()) {
        elapsedDays = totalDays;
    } else {
        elapsedDays = getInclusiveDays(dateRange.start, now);
    }

    const remainingDays = Math.max(totalDays - elapsedDays, 0);
    const budget = Number.isFinite(input.budget) && input.budget > 0 ? input.budget : 0;
    const spent = Number.isFinite(input.spent) ? input.spent : 0;

    const burnRatePerDay = elapsedDays > 0 ? spent / elapsedDays : 0;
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
        budgetRemaining,
        burnRatePerDay,
        projectedTotal,
        projectedOverrun,
        recommendedDailyLimit,
        requiredDailyReduction,
        riskLevel: getRiskLevel(budget, spent, projectedTotal),
    };
};
