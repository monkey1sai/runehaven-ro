import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRequest, inspectImage, validateResponse, model, endpoint } from './image-acceptance.mjs';
const png = Buffer.from([137,80,78,71,13,10,26,10]);
const reply = () => ({model,answers:{play_visible:{type:'noul',noul:0.9},play_box:{type:'box',confidence:0.8,box:{left:0.1,right:0.2,top:0.3,bottom:0.4}},phase:{type:'choice',choice:'ready',confidence:0.9}},usage:{input_tokens:200,output_tokens:30}});
test('multipart references image once; box accompanied by presence judgment', () => {
  const {request, form} = makeRequest(png);
  assert.equal(request.assets[request.state.screen].part,'screen');
  assert.equal(form.get('screen').type,'image/png');
  assert.equal(request.questions.play_visible.type,'noul');
  assert.equal(request.questions.play_box.type,'box');
});
test('detect JPEG bytes instead of trusting screenshot extension',()=>{
  assert.equal(makeRequest(Buffer.from([255,216,255,224])).form.get('screen').type,'image/jpeg');
  assert.throws(()=>makeRequest(Buffer.from('not an image')));
});
test('fixed endpoint, image header, no redirects or automatic retries', async () => {
  let calls=0;
  const result=await inspectImage(png,'fixture-key',async(url,options)=>{
    calls++;assert.equal(url,endpoint);assert.equal(options.headers['TypeSafe-Danger-Zone-Images'],'true');
    assert.equal(options.headers.Authorization,'Bearer fixture-key');assert.equal(options.redirect,'error');
    return new Response(JSON.stringify(reply()));
  });
  assert.equal(calls,1);assert.equal(result.verdict,'MODEL_OBSERVATION_ONLY');
});
test('missing key never calls provider; response cannot invent executable action', async()=>{
  let calls=0;await assert.rejects(inspectImage(png,'',async()=>{calls++;}));assert.equal(calls,0);
  const value=reply();value.answers.phase.choice='run-shell';assert.throws(()=>validateResponse(value));
});
test('absent target remains absent even with valid returned box; invalid coordinates rejected',()=>{
  const value=reply();value.answers.play_visible.noul=0;
  assert.equal(validateResponse(value).visibleProbability,0);
  value.answers.play_box.box.right=NaN;assert.throws(()=>validateResponse(value));
});
test('non-success HTTP not retried; no raw response in error', async()=>{
  let calls=0;await assert.rejects(inspectImage(png,'fixture-key',async()=>{calls++;return new Response('private',{status:401});}),/Provider HTTP 401/);
  assert.equal(calls,1);
});
