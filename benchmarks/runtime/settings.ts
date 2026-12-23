/** Target duration of one sample; each implementation gets its own iteration count. */
export const TARGET_SAMPLE_MS = 20

/** First iteration count tried during calibration. */
export const CALIBRATION_START = 64

/** Calibration multiplies the iteration count by this until a sample is long enough. */
export const CALIBRATION_GROWTH = 4

/** Upper bound for one sample's iteration count. */
export const MAX_ITERATIONS = 50_000_000

/** Measured rounds per implementation, unless `--rounds` overrides it. */
export const DEFAULT_ROUNDS = 9

/** Unmeasured rounds after calibration. */
export const WARMUP_ROUNDS = 2

/** Distinct tags in the wide-union scenarios. */
export const WIDE_TAG_COUNT = 60
