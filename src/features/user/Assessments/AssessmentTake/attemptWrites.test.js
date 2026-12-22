import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createAttemptWrites } from './attemptWrites.js';

const source = fs.readFileSync(new URL('./AssessmentTake.jsx', import.meta.url), 'utf8');
const block = (from, to) => source.slice(source.indexOf('  const ' + from + ' ='), source.indexOf('  const ' + to + ' ='));
const ok = {ok:true, json:async () => ({})};
const noop = () => {};

test('slow writes stay ordered per question, and flush waits for the last answer', async () => {
  const writes = createAttemptWrites();
  const sent = [];
  const gate = Promise.withResolvers();
  writes.enqueue(1, () => {sent.push('old'); return gate.promise;});
  writes.enqueue(1, () => {sent.push('latest'); return ok;});
  await writes.enqueue(2, () => {sent.push('other'); return ok;});
  assert.deepEqual(sent, ['old','other']);
  gate.resolve(ok);
  await writes.flush();
  assert.deepEqual(sent, ['old','other','latest']);
});

test('clearing a draft supersedes older in-flight code and persists the empty value', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const writes = createAttemptWrites();
  let sent = 0;
  const gate = Promise.withResolvers();
  writes.enqueue(1, () => gate.promise);
  writes.schedule(1,'code', () => {sent++; return ok;},assert.fail);
  t.mock.timers.tick(2999);
  writes.schedule(1,'', () => {sent++; return ok;}, assert.fail);
  gate.reject(new Error('offline'));
  t.mock.timers.tick(3001);
  await writes.flush();
  await writes.flush();
  assert.equal(sent,1);
});

test('HTTP 500 and offline saves prevent advance until retry succeeds', async () => {
  const writes = createAttemptWrites();
  const responses = [{ok:false,status:500},null,ok];
  const save = async () => {const result = responses.shift(); if (!result) throw Error('offline'); return result;};
  await assert.rejects(writes.enqueue(2,save),/retry/);
  let locked = true;
  const context = {
    runExclusive:fn=>fn(), cacheCurrentSegmentAnswers:noop, saveCurrentProgress:writes.flush,
    exitingRef:{current:false}, segmentTimeoutFiredRef:{current:true}, apiBaseUrl:'', mappingId:1,
    console:{error:noop}, getAuthHeader:noop, currentSegmentIndex:0, assessmentData:{segments:[]},
    authFetch:async()=>({ok:true,json:async()=>({questions:[{id:2}]})}),
    setShowSegmentEndModal:value=>{locked=value;}, setShowSegmentSubmitModal:noop,
    setCurrentSegmentIndex:noop, setQuestions:noop, setCurrentQuestionIndex:noop,
    setSegmentTimeRemaining:noop, setAnswers:noop, mergeSegmentAnswers:noop,
    segmentAnswersCacheRef:{}, questionEnterTsRef:{}, performance
  };
  const advance = vm.runInNewContext(block('handleMoveToNextSegment','handleSegmentSwitch')+'handleMoveToNextSegment', context);
  await assert.rejects(advance(),/retry/);
  assert.equal(locked,true);
  assert.equal(context.segmentTimeoutFiredRef.current,true);
  await advance();
  assert.equal(locked,false);
  assert.equal(responses.length,0);
});

test('countdown installed before edits shares one submission with the deadline using latest answers', async () => {
  let tick, now = 0;
  const requests = [];
  const context = {
    timeoutActionsRef:{current:{}}, autoSubmitFiredRef:{current:false}, exitingRef:{current:false},
    countdownTimerRef:{current:null}, setInterval:fn=>{tick=fn;return 1;}, clearInterval:noop,
    Date:{now:()=>now}, setTabSwitchCountdown:noop, setForcedReason:noop,
    setSubmissionFailed:noop, setSubmitting:noop, writes:createAttemptWrites(),
    submitSavedProgrammingAnswers:noop, apiBaseUrl:'', mappingId:1, assessmentData:{},
    AbortSignal, timeRemaining:0, document:{}, toast:{success:noop,error:assert.fail},
    setShowSubmitModal:noop, isSecureWindow:false, navigate:noop,
    authFetch:async(url,opts)=>{requests.push(JSON.parse(opts.body));return ok;}
  };
  const render = vm.runInNewContext('(answers)=>{'+block('handleAutoSubmit','updateSegmentAnswerCache')+
    block('submitAssessment','formatTime')+'return startExceededCountdown;}',context);
  render({1:'old'})();
  render({1:'latest'});
  now=5000;
  tick();
  await context.timeoutActionsRef.current.autoSubmit();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests.length,1);
  assert.equal(requests[0].answers[1],'latest');
});

test('fullscreen rejection provides a retry instruction', async () => {
  const enter = vm.runInNewContext(block('enterFullScreen','handleConfirmExitFullscreen')+'enterFullScreen',
    {document:{documentElement:{requestFullscreen:async()=>{throw Error('Denied');}}}});
  await assert.rejects(enter(), /Allow fullscreen/);
});
