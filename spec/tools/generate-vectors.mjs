import fs from 'node:fs';
const cat = JSON.parse(fs.readFileSync('spec/gate-catalog.json','utf8'));
const req = env => cat.gates.filter(g => g.requiredFor.includes(env)).map(g => g.id);
const done = id => ({ id, status: 'complete', owner: 'platform-team', evidence: `https://example.com/evidence/${id}` });
const all = (env, skip=[]) => req(env).filter(i => !skip.includes(i)).map(done);
const internalProd = all('production', ['exposure-review','pen-test']);
const v = [
 { name: 'testing: all required gates complete -> ready', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: all('testing') }, expect: { ready:true, blocking:[], errors:[] } },
 { name: 'testing: missing gate defaults to not-started and blocks', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: all('testing',['static-analysis']) }, expect: { ready:false, blocking:['static-analysis'], errors:[] } },
 { name: 'n/a with a reason and verified sign-off satisfies a gate', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: [...all('testing',['identity']), { id:'identity', status:'n/a', reason:'Static site with no cloud identity', evidence:'https://github.com/example/app/pull/3' }] }, expect: { ready:true, blocking:[], errors:[] } },
 { name: 'n/a without a reason is an error and does not satisfy', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: [...all('testing',['identity']), { id:'identity', status:'n/a' }] }, expect: { ready:false, blocking:['identity'], errors:['LP003'] } },
 { name: 'complete without evidence is an error and does not satisfy', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: [...all('testing',['container']), { id:'container', status:'complete' }] }, expect: { ready:false, blocking:['container'], errors:['LP004'] } },
 ...[['free text', 'lol trust me'], ['a javascript link', 'javascript:alert(1)'], ['an unencrypted link', 'http://example.com/x'], ['a path outside the repository', '../secrets/report.pdf']].map(([label, evidence]) => (
 { name: `evidence that is ${label} is an error and does not satisfy`, environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: [...all('testing',['container']), { id:'container', status:'complete', evidence }] }, expect: { ready:false, blocking:['container'], errors:['LP006'] } })),
 { name: 'in-progress and blocked gates block', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: [...all('testing',['container','pipeline']), { id:'container', status:'in-progress' }, { id:'pipeline', status:'blocked', notes:'waiting on namespace' }] }, expect: { ready:false, blocking:['container','pipeline'], errors:[] } },
 { name: 'unknown gate id is an error', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: [...all('testing'), { id:'made-up-gate', status:'complete', evidence:'https://example.com' }] }, expect: { ready:false, blocking:[], errors:['LP001'] } },
 { name: 'duplicate gate id is an error', environment: 'testing', input: { environments:['testing','production'], exposure:'internal', gates: [...all('testing'), done('app-scope')] }, expect: { ready:false, blocking:[], errors:['LP002'] } },
 { name: 'environment not declared by the app is an error', environment: 'production', input: { environments:['testing'], exposure:'internal', gates: internalProd }, expect: { ready:false, blocking:[], errors:['LP005'] } },
 { name: 'production: internal app does not need exposure gates', environment: 'production', input: { environments:['testing','production'], exposure:'internal', gates: internalProd }, expect: { ready:true, blocking:[], errors:[] } },
 { name: 'production: public app requires exposure review and pen test', environment: 'production', input: { environments:['testing','production'], exposure:'public', gates: internalProd }, expect: { ready:false, blocking:['exposure-review','pen-test'], errors:[] } },
 { name: 'production: testing-only gates are not enough', environment: 'production', input: { environments:['testing','production'], exposure:'internal', gates: all('testing') }, expect: { ready:false, blocking: req('production').filter(i => !req('testing').includes(i) && !['exposure-review','pen-test'].includes(i)), errors:[] } }
];
const byId = new Map(cat.gates.map(g => [g.id, g]));
// Cases describe claims; unless a case supplies its own checks, the pipeline has confirmed every claim that needs it.
for (const c of v) c.input.checks ??= [...new Set(c.input.gates.filter(g => byId.has(g.id) && (g.status === 'complete' || g.status === 'n/a')).map(g => g.id))].map(gateId => ({ gateId, state: 'verified', detail: 'Checked.' }));
const testing = gates => ({ environments:['testing','production'], exposure:'internal', gates });
const confirmed = (gates, override = {}) => gates.map(g => ({ gateId: g.id, state: 'verified', detail: 'Checked.', ...(override[g.id] ?? {}) }));
const claims = all('testing');
for (const [state, gate, ready] of [['failed','container',false], ['reopened','container',false], ['unchecked','container',false], ['linked','container',false], ['linked','identity',true]])
  v.push({ name: `evidence that is ${state} on ${byId.get(gate).proof === 'document' ? 'a document' : 'an automated'} gate ${ready ? 'satisfies' : 'blocks'}`, environment:'testing', input: { ...testing(claims), checks: confirmed(claims, { [gate]: { state } }) }, expect: { ready, blocking: ready ? [] : [gate], errors:[] } });
v.push({ name: 'conflicting checks for one gate block, whatever their order', environment:'testing', input: { ...testing(claims), checks: [...confirmed(claims), { gateId:'container', state:'failed', detail:'Run failed.' }, { gateId:'container', state:'verified', detail:'Checked.' }] }, expect: { ready:false, blocking:['container'], errors:[] } });
v.push({ name: 'claims nobody checked block', environment:'testing', input: { ...testing(claims), checks: [] }, expect: { ready:false, blocking: req('testing'), errors:[] } });
const skipped = { id:'load', status:'n/a', reason:'Low traffic' };
const signedOff = { ...skipped, evidence:'https://github.com/example/app/pull/7' };
v.push({ name: 'skipping a test with only a reason blocks', environment:'production', input: { ...testing([...internalProd.filter(g => g.id !== 'load'), skipped]), checks: confirmed(internalProd.filter(g => g.id !== 'load')) }, expect: { ready:false, blocking:['load'], errors:[] } });
const docSkip = { id:'identity', status:'n/a', reason:'Static site with no cloud identity' };
v.push({ name: 'skipping a document gate with only a reason blocks', environment:'testing', input: { ...testing([...claims.filter(g => g.id !== 'identity'), docSkip]), checks: confirmed(claims.filter(g => g.id !== 'identity')) }, expect: { ready:false, blocking:['identity'], errors:[] } });
v.push({ name: 'skipping a test with verified sign-off satisfies', environment:'production', input: { ...testing([...internalProd.filter(g => g.id !== 'load'), signedOff]), checks: confirmed(internalProd) }, expect: { ready:true, blocking:[], errors:[] } });
fs.writeFileSync('spec/test-vectors/evaluation.json', JSON.stringify({ $comment: 'Shared evaluation test vectors. Both the gate-check Action (TypeScript) and the Readiness API (Java) must pass every case. Generated by spec/tools/generate-vectors.mjs; edit that script, not this file.', cases: v }, null, 2) + '\n');
console.log(v.length, 'cases');
