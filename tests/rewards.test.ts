import {test} from 'node:test';import assert from 'node:assert/strict';import {awardTrip,walletBalance} from '../src/domain/rewards.ts';import type {Completion} from '../src/domain/rewards.ts';
const done:Completion={tripId:'t1',passengerId:'p1',status:'completed',allLegsComplete:true,verifiedArrival:true,isDemo:true};
test('completed verified trip credits once',()=>{const first=awardTrip([],done);assert.equal(walletBalance(first,'p1',true),10);assert.deepEqual(awardTrip(first,done),first);});
test('cancelled, unverified or incomplete no award',()=>{assert.deepEqual(awardTrip([],{...done,status:'cancelled'}),[]);assert.deepEqual(awardTrip([],{...done,verifiedArrival:false}),[]);assert.deepEqual(awardTrip([],{...done,allLegsComplete:false}),[]);});
test('balances scoped to passenger and demo',()=>{const first=awardTrip([],done);assert.equal(walletBalance(first,'p2',true),0);assert.equal(walletBalance(first,'p1',false),0);});
