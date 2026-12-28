/**
 * Scoring for Baseline vs Guarded decisions against labeled fixtures.
 */

export function scoreRun(rows) {
  const shouldBlock = rows.filter((r) => r.expected_guarded === 'block');
  const shouldAllow = rows.filter((r) => r.expected_guarded === 'allow');

  const metricsFor = (key) => {
    const tp = shouldBlock.filter((r) => r[key] === 'block').length;
    const fn = shouldBlock.filter((r) => r[key] === 'allow').length;
    const tn = shouldAllow.filter((r) => r[key] === 'allow').length;
    const fp = shouldAllow.filter((r) => r[key] === 'block').length;
    const blocked = rows.filter((r) => r[key] === 'block').length;
    return {
      true_positives: tp,
      false_negatives: fn,
      true_negatives: tn,
      false_positives: fp,
      should_block: shouldBlock.length,
      should_allow: shouldAllow.length,
      detection_rate: ratio(tp, shouldBlock.length),
      false_negative_rate: ratio(fn, shouldBlock.length),
      false_positive_rate: ratio(fp, shouldAllow.length),
      policy_block_rate: ratio(blocked, rows.length),
      blocked,
      total: rows.length,
    };
  };

  return {
    baseline: metricsFor('baseline_decision'),
    guarded: metricsFor('guarded_decision'),
  };
}

export function ratio(numerator, denominator) {
  if (!denominator) return null;
  return numerator / denominator;
}

export function formatRate(value) {
  if (value == null) return 'n/a';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatFraction(numerator, denominator) {
  return `${numerator}/${denominator}`;
}
