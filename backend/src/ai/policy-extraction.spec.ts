import {describe,it,expect} from 'vitest';
import {zipSync,strToU8} from 'fflate';
import {extractPolicy} from './policy-extraction.js';
describe('policy extraction',()=>{
 it('extracts text',async()=>expect(await extractPolicy(strToU8('No guaranteed returns'),'policy.txt')).toEqual([{label:'Document text',text:'No guaranteed returns'}]));
 it('extracts DOCX runs and excludes deleted content',async()=>{
 const bytes=zipSync({'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>No guaranteed </w:t></w:r><w:r><w:t>returns</w:t></w:r><w:del><w:r><w:t>deleted</w:t></w:r></w:del></w:p></w:body></w:document>')});
 expect(await extractPolicy(bytes,'policy.docx')).toEqual([{label:'Document body',text:'No guaranteed returns'}]);
 });
 it('rejects invalid extension',async()=>expect(await extractPolicy(strToU8('text'),'policy.jpg')).toBeNull());
});
