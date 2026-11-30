import type {SourcePart} from './scoring-rubric.js';
export type CheckKey='foreignLogo'|'brandCompliance'|'masAdvertising';
const queries:Record<CheckKey,string>={
 foreignLogo:'logo trademark third party brand mark authorization permission licensed prohibited exception endorsement partner nhãn hiệu biểu trưng',
 brandCompliance:'brand logo typography font colour color layout clear space size placement disclaimer approved design exception thương hiệu màu sắc',
 masAdvertising:'advertising claim guarantee returns risk disclaimer disclosure prominence misleading investment performance exception financial lợi nhuận rủi ro'
};
const words=(s:string)=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)??[];
// Local lexical retrieval only. Full original policy remains in the model input.
export function retrievePolicy(parts:SourcePart[]|null,key:CheckKey,observation='',limit=4):SourcePart[]{
 if(!parts)return [];
 const query=new Set(words(queries[key])), observed=new Set(words(observation.slice(0,1500)));
 const ranked:{label:string;text:string;rank:number;order:number}[]=[];
 let order=0;
 for(const part of parts){
  const text=part.text.replace(/\s+/gu,' ').trim();
  for(let start=0;start<text.length;start+=600){
   const chunk=text.slice(start,start+850);const tokens=new Set(words(chunk));
   const rank=[...tokens].reduce((n,w)=>n+(query.has(w)?1:0)+(observed.has(w)?3:0),0);
   if(rank>0)ranked.push({label:part.label,text:chunk,rank,order:order++});
  }
 }
 return ranked.sort((a,b)=>b.rank-a.rank||a.order-b.order).slice(0,Math.max(0,Math.min(limit,4))).map(({label,text})=>({label,text}));
}
export function retrievalHint(parts:SourcePart[]|null,key:CheckKey,observation='',limit=3):string{
 return retrievePolicy(parts,key,observation,limit).map(p=>p.label+': '+p.text).join('\n');
}
