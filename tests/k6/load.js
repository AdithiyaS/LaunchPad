// Load test: does the Readiness Board + API meet agreed targets at expected and peak traffic?
// Run: k6 run -e BASE_URL=https://board-testing.example.com tests/k6/load.js
// Gate "load" evidence = the k6 summary (attach the run URL or exported JSON).
import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const APP = __ENV.APP_NAME || 'readiness-api';

export const options = {
  scenarios: {
    expected: { executor: 'constant-arrival-rate', rate: 20, timeUnit: '1s', duration: '3m', preAllocatedVUs: 20, maxVUs: 60 },
    peak: { executor: 'constant-arrival-rate', rate: 60, timeUnit: '1s', duration: '2m', startTime: '3m', preAllocatedVUs: 60, maxVUs: 150 },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],                      // < 1% errors
    'http_req_duration{scenario:expected}': ['p(95)<300'], // p95 under 300 ms at expected load
    'http_req_duration{scenario:peak}': ['p(95)<600'],     // p95 under 600 ms at peak
    checks: ['rate>0.99'],
  },
};

export default function () {
  const responses = http.batch([
    ['GET', `${BASE_URL}/api/v1/apps`, null, { tags: { endpoint: 'list' } }],
    ['GET', `${BASE_URL}/api/v1/apps/${APP}`, null, { tags: { endpoint: 'detail' } }],
    ['GET', `${BASE_URL}/`, null, { tags: { endpoint: 'board' } }],
  ]);
  check(responses[0], { 'list is 200': (r) => r.status === 200 });
  check(responses[1], { 'detail is 200': (r) => r.status === 200 });
  check(responses[2], { 'board is 200': (r) => r.status === 200 });
}
