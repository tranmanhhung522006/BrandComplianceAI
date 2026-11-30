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

function samplePdf(text:string):Uint8Array {
 const stream='BT /F1 12 Tf 72 720 Td ('+text+') Tj ET';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let pdf='%PDF-1.4\n';const offsets=[0];
 for(let i=0;i<objs.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n'}
 const xref=Buffer.byteLength(pdf);
 pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new Uint8Array(Buffer.from(pdf));
}
it('extracts literal PDF text and retains page attribution',async()=>{
 expect(await extractPolicy(samplePdf('No guaranteed returns'),'policy.pdf')).toEqual([{label:'Page 1',text:'No guaranteed returns'}]);
});
