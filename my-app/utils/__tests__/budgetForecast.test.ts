import { computeBudgetForecast, getBudgetRiskMessage } from '../budgetForecast';

describe('computeBudgetForecast', () => {
  it('counts the end day and the elapsed days by calendar day', () => {
    const forecast = computeBudgetForecast({
      startDate: '2026-03-07',
      endDate: '2026-03-10',
      budget: 400,
      spent: 0,
      today: '2026-03-09',
    });

    expect(forecast.totalDays).toBe(4);
    expect(forecast.elapsedDays).toBe(3);
    expect(forecast.remainingDays).toBe(1);
  });

  it('keeps pre-paid bookings out of the daily burn rate', () => {
    const forecast = computeBudgetForecast({
      startDate: '2026-11-01',
      endDate: '2026-11-10',
      budget: 1000,
      spent: 650,
      prepaid: 600,
      today: '2026-11-01',
    });

    expect(forecast.burnRatePerDay).toBe(50);
    expect(forecast.projectedTotal).toBe(1100);
    expect(forecast.riskLevel).toBe('risk');
  });

  it('treats a trip that has not started as zero elapsed days', () => {
    const forecast = computeBudgetForecast({
      startDate: '2026-12-01',
      endDate: '2026-12-05',
      budget: 500,
      spent: 0,
      today: '2026-11-01',
    });

    expect(forecast.elapsedDays).toBe(0);
    expect(getBudgetRiskMessage(forecast)).toMatch(/not started/);
  });

  it('says so when bookings already exceed the budget before the trip', () => {
    const forecast = computeBudgetForecast({
      startDate: '2026-12-01',
      endDate: '2026-12-05',
      budget: 500,
      spent: 700,
      prepaid: 700,
      today: '2026-11-01',
    });

    expect(getBudgetRiskMessage(forecast)).toMatch(/already exceed/);
  });

  it('formats the recovery amount with the given formatter', () => {
    const forecast = computeBudgetForecast({
      startDate: '2026-11-01',
      endDate: '2026-11-10',
      budget: 100,
      spent: 90,
      today: '2026-11-02',
    });

    expect(getBudgetRiskMessage(forecast, (amount) => `€${amount.toFixed(0)}`)).toMatch(/by €\d+/);
  });
});
