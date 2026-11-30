import test from 'node:test';
import assert from 'node:assert/strict';
import {createGovernor, START_CAP, MIN_CAP} from '../perf-governor.mjs';

test('smooth play keeps full resolution', () => {
 const g = createGovernor();
 for (let i = 0; i < 2000; i++) g.sample(16.7);
 assert.equal(g.cap, START_CAP);
});

test('sustained slow frames step resolution down, never below 1x, and never back up', () => {
 const steps = [];
 const g = createGovernor({onChange: c => steps.push(c)});
 for (let i = 0; i < 5000; i++) g.sample(60);
 assert.equal(g.cap, MIN_CAP);
 assert.deepEqual(steps, [1.75, 1.5, 1.25, 1]);
 for (let i = 0; i < 2000; i++) g.sample(10);
 assert.equal(g.cap, MIN_CAP);
});

test('stalls and brief hitches are ignored', () => {
 const g = createGovernor();
 for (let i = 0; i < 500; i++) g.sample(i % 30 ? 16.7 : 120);
 for (let i = 0; i < 50; i++) g.sample(1000);
 g.sample(0); g.sample(NaN);
 assert.equal(g.cap, START_CAP);
});
