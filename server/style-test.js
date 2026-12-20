'use strict';
const assert = require('assert');
const { validate, pickStyledMove } = require('./engine-server.js');

const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

// 1. Validate style & automatic MultiPV >= 4
const vAgg = validate({ fen, movetime: 250, style: 'aggressive' });
assert.strictEqual(vAgg.style, 'aggressive');
assert.ok(vAgg.multipv >= 4, 'aggressive should force multipv >= 4');

const vCon = validate({ fen, movetime: 250, style: 'conservative' });
assert.strictEqual(vCon.style, 'conservative');
assert.ok(vCon.multipv >= 4, 'conservative should force multipv >= 4');

const vBal = validate({ fen, movetime: 250, style: 'balanced' });
assert.strictEqual(vBal.style, 'balanced');
assert.strictEqual(vBal.multipv, 1);

assert.strictEqual(typeof validate({ fen, style: 'invalid' }), 'string');

// 2. Style move selection avoids blunders and differentiates aggressive vs conservative
const lines = [
  { multipv: 1, score: { type: 'cp', value: 30 }, pv: ['e1g1'] },
  { multipv: 2, score: { type: 'cp', value: 15 }, pv: ['f3g5'] },
  { multipv: 3, score: { type: 'cp', value: 25 }, pv: ['d2d3'] },
  { multipv: 4, score: { type: 'cp', value: -260 }, pv: ['c4f7'] },
];
assert.strictEqual(pickStyledMove(fen, lines, 'aggressive').pv[0], 'f3g5');
assert.strictEqual(pickStyledMove(fen, lines, 'conservative').pv[0], 'e1g1');

// 3. Forced mate is never blundered by either style
const mateFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const mateLines = [
  { multipv: 1, score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
  { multipv: 2, score: { type: 'cp', value: 50 }, pv: ['b1c3'] },
];
assert.strictEqual(pickStyledMove(mateFen, mateLines, 'conservative').pv[0], 'h5f7');
assert.strictEqual(pickStyledMove(mateFen, mateLines, 'aggressive').pv[0], 'h5f7');

console.log('style-test.js: all assertions passed');
