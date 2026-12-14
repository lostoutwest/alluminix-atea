import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseVoiceCommand as parse} from './commands.js';
test('roof positions use the existing 160 degree full range',()=>{
 assert.deepEqual(parse('Open the roof halfway.'),{kind:'roof',value:80});
 assert.deepEqual(parse('Set the roof to 30 percent'),{kind:'roof',value:48});
 assert.deepEqual(parse('Close the louvres'),{kind:'roof',value:0});
});
test('lighting and heater on/off',()=>{
 assert.deepEqual(parse('Turn the heater off'),{kind:'heater',value:false});
 assert.deepEqual(parse('Set lights to 30%'),{kind:'brightness',value:30});
 assert.deepEqual(parse('Stop'),{kind:'stop'});
});
test('reject ambiguity, negation, unsupported scope and unsafe ranges',()=>{
 for(const s of ['do not open the roof','open zone one halfway','set lights to 101 percent','turn heater on and close roof','set heater to 35 degrees','maybe open the roof','set roof to -1 percent']) assert.equal(parse(s),null,s);
});
