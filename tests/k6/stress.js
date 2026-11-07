// Stress test: where does the system break, how does it fail, and does it recover?
// Run against Testing only. Watch HPA, pod restarts and Datadog monitors while it runs.
// Gate "stress" evidence = the arrival rate where error rate or p95 crossed the limit, plus recovery time.
import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export const options = {
  scenarios: {
    ramp: {
      executor: 'ramping-arrival-rate',
      startRate: 20,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 600,
      stages: [
        { target: 100, duration: '2m' },
        { target: 200, duration: '2m' },
        { target: 400, duration: '2m' },
        { target: 400, duration: '2m' }, // hold at overload
        { target: 20, duration: '2m' },  // recovery: latency and errors must return to normal
      ],
    },
  },
  // Thresholds mark the safe operating limit; they are expected to fail at overload.
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: false }],
    http_req_duration: [{ threshold: 'p(95)<1500', abortOnFail: false }],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/api/v1/apps`, { tags: { endpoint: 'list' }, timeout: '10s' });
  check(res, { 'not 5xx': (r) => r.status < 500 });
}
