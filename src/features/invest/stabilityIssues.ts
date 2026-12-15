import { TFunction } from 'i18next';
import { ReturnDataIssue } from '../../services/invest/investServices.ts';

// Data issues that mean the time-weighted return may be distorted, not that data is missing.
export const STABILITY_ISSUES: ReturnDataIssue['code'][] = [
  'cash_flow_timing_sensitivity',
  'income_after_large_withdrawal',
];

const MAX_LISTED_MONTHS = 3;

// One docs section explains every return warning.
export const RETURN_WARNINGS_DOCS_URL =
  'https://myfinbudget.com/goto/wiki-invest-return-warnings';

const formatIssueDate = (issue: ReturnDataIssue) =>
  issue.month === undefined ? `${issue.year}` : `${issue.month}/${issue.year}`;

/**
 * One sentence per kind of warning, listing every affected month in date order
 * (the first few, then "and N more"), instead of repeating the same sentence for each month.
 */
export const describeStabilityIssues = (
  t: TFunction<'translation', undefined>,
  language: string,
  issues: ReturnDataIssue[] | undefined,
) =>
  STABILITY_ISSUES.flatMap((code) => {
    const months = (issues ?? [])
      .filter((issue) => issue.code === code)
      .sort((a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0))
      .map(formatIssueDate)
      .filter((date, index, dates) => dates.indexOf(date) === index);
    if (months.length === 0) return [];

    const listed = months.slice(0, MAX_LISTED_MONTHS);
    const hidden = months.length - listed.length;
    if (hidden > 0) {
      listed.push(t('investments.returnMetrics.moreMonths', { count: hidden }));
    }

    return [
      {
        code,
        docsUrl: RETURN_WARNINGS_DOCS_URL,
        text: t(`investments.snapshotIssues.${code}`, {
          count: months.length,
          date: new Intl.ListFormat(language, {
            style: 'long',
            type: 'conjunction',
          }).format(listed),
        }),
      },
    ];
  });
