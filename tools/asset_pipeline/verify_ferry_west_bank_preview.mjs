import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

assert.equal(process.argv.length, 5, 'Pass the output folder, Playwright MCP cli.js, and MCP SDK client directory.');
const [output, launcher, sdk] = process.argv.slice(2).map(item => path.resolve(item).replaceAll('\\', '/'));
const { Client } = await import(pathToFileURL(path.join(sdk, 'index.js')));
const { StdioClientTransport } = await import(pathToFileURL(path.join(sdk, 'stdio.js')));
await mkdir(output, {recursive: true});
const client = new Client({ name: 'ferry-west-bank-comparison', version: '1.0.0' });
try {
  await client.connect(new StdioClientTransport({
    command: 'node',
    args: [launcher,
      '--isolated','--browser','chrome','--viewport-size','1351x900','--output-dir',output,
      '--timeout-action','80000','--timeout-navigation','80000'],
    cwd: output,
    stderr: 'ignore',
  }));
  const result = await client.callTool({name:'browser_run_code_unsafe', arguments:{code:`async page => {
    const output = ${JSON.stringify(output)};
    const observed = { frames: [], response: [], errors: [] };
    page.on('pageerror', error => observed.errors.push(String(error)));
    page.on('response', response => {
      const url = response.url();
      if (url.includes('riparian-ash') || url.includes('ferry-lookdev.glb'))
        observed.response.push([url, response.status()]);
    });
    await page.goto('http://127.0.0.1:5270/tools/shore-model-stage/');
    await page.waitForFunction(() => document.querySelector('#status').textContent === '場景已就緒');
    await page.getByRole('button',{name:'載入工作樹渡口配置',exact:true}).click();
    const select = page.getByRole('combobox',{name:'渡口植被',exact:true});
    const canvas = page.locator('#stage');
    const probe = ['04a87c02','0cf0243d','a7910efa'];
    for (const [mode, angle, id] of [
      ['candidate',0,'original-0'],['low-west',0,'low-0'],
      ['candidate',-30,'original-minus30'],['low-west',-30,'low-minus30'],
      ['candidate',-30,'restored-minus30']
    ]) {
      const orbit = page.getByRole('spinbutton',{name:'鏡頭方位',exact:true});
      await orbit.fill(String(angle));
      await orbit.blur();
      await select.selectOption(mode);
      const low = mode === 'low-west';
      await page.waitForFunction(({low, angle, probe}) => {
        const proof = document.querySelector('#evidence').textContent;
        return document.querySelector('#status').textContent === '場景已就緒'
          && probe.every(hash => proof.includes(hash))
          && proof.includes('2f9f7d63') === low
          && proof.includes('鏡頭 ' + angle + '°');
      }, {low,angle,probe}, {timeout:80000});
      await canvas.click({position:{x:30,y:30}});
      const image = output + '/' + id + '.png';
      await canvas.screenshot({path:image});
      observed.frames.push({id,image,proof:await page.locator('#evidence').textContent(),
        browser:await page.evaluate(() => ({visibility:document.visibilityState,focus:document.hasFocus(),
          webgl2:!!document.querySelector('#stage').getContext('webgl2')}))});
    }
    if (observed.frames.some(frame => frame.browser.visibility !== 'visible' || !frame.browser.focus || !frame.browser.webgl2)) {
      throw new Error('Expected a visible, focused WebGL 2 viewport for every shot');
    }
    if (observed.frames[2].proof !== observed.frames[4].proof) throw new Error('Reverting the bank changed the play view');
    if (observed.errors.length) throw new Error(observed.errors.join(' || '));
    return observed;
  }`}},undefined,{timeout:320000});
  await writeFile(output+'/readback.json',JSON.stringify(result,null,2)+'\n');
  for(const block of result.content) if(block.type==='text') console.log(block.text);
  assert.ok(!result.isError);
} finally { await client.close(); }
