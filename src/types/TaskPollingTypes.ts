export type TaskPollingRetryConfig = {
    /** HTTP status codes that are considered transient and safe to retry */
    retryableStatusCodes: readonly number[];
    /** Delay (ms) to wait before each consecutive retry; its length is the maximum number of retries */
    retryDelaysMs: readonly number[];
};
