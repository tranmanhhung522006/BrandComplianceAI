import {unzipSync} from 'fflate';
import {SaxesParser} from 'saxes';
import {getDocumentProxy} from 'unpdf';
import type {SourcePart} from './scoring-rubric.js';
const MAX_TEXT=1_000_000;
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const STRICT_W='http://purl.oclc.org/ooxml/wordprocessingml/main';
function wordText(xml:string){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsupported XML declaration');
 let output='',inText=false,deleted=0;
 const parser=new SaxesParser({xmlns:true});
 parser.on('opentag',tag=>{if(tag.uri!==W&&tag.uri!==STRICT_W)return;if(tag.local==='del'||tag.local==='moveFrom')deleted++;if(tag.local==='t'&&!deleted)inText=true;if(!deleted&&['tab','br','cr'].includes(tag.local))output+=' ';});
 parser.on('text',text=>{if(inText&&!deleted)output+=text;if(output.length>MAX_TEXT)throw Error('Policy too large')});
 parser.on('closetag',tag=>{if(tag.uri!==W&&tag.uri!==STRICT_W)return;if(tag.local==='t')inText=false;if(tag.local==='p'||tag.local==='tc'||tag.local==='tr')output+='\n';if(tag.local==='del'||tag.local==='moveFrom')deleted=Math.max(0,deleted-1)});
 parser.write(xml).close();
 return output.trim();
}
export async function extractPolicy(bytes:Uint8Array,filename:string):Promise<SourcePart[]|null>{
 if(!bytes.length||bytes.length>20*1024*1024)return null;
 const parts:SourcePart[]=[];
 const decode=(data:Uint8Array)=>new TextDecoder('utf-8',{fatal:true}).decode(data);
 if(/\.(txt|md|markdown)$/i.test(filename)){if(bytes.length>2_000_000)return null;parts.push({label:'Document text',text:decode(bytes)})}
 else if(/\.docx$/i.test(filename)){
  let total=0;
  const entries=unzipSync(bytes,{filter:file=>{
   if(!/^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(file.name))return false;
   total+=file.originalSize;if(total>2_000_000)throw Error('Policy XML too large');return true;
  }});
  if(!entries['word/document.xml'])return null;
  for(const [name,data] of Object.entries(entries)){if(data.length>2_000_000)throw Error('Policy XML too large');parts.push({label:name==='word/document.xml'?'Document body':name.replace('word/','').replace('.xml',''),text:wordText(decode(data))})}
 }else if(/\.pdf$/i.test(filename)){
  const pdf=await getDocumentProxy(bytes,{isEvalSupported:false});
  try{if(pdf.numPages>100)return null;let total=0;
   for(let page=1;page<=pdf.numPages;page++){
    const p=await pdf.getPage(page);const content=await p.getTextContent();
    const text=content.items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':' '):'').join('').trim();
    total+=text.length;if(total>MAX_TEXT)return null;parts.push({label:'Page '+page,text});p.cleanup();
   }
  }finally{await pdf.destroy()}
 }else return null;
 if(parts.reduce((n,p)=>n+p.text.length,0)>MAX_TEXT)return null;
 const readable=parts.filter(p=>p.text.trim().length>0);
 return readable.length?readable:null;
}
