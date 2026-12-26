// A document can pass the figure check after a mistaken "repair" of shared
// definitions. Diagnose this separately from byte-exact proposal acceptance.
import { isDeepStrictEqual } from 'node:util';
import { loadGuide } from './read.mjs';
import { compare } from './compare.mjs';
import { need, sha } from './common.mjs';

export function compareLinks(before, after) {
  const old=before.linksInOrder, now=after.linksInOrder;
  // Do not guess the correspondence if links were inserted, reordered,
  // relabelled or converted. The exact proposal check still rejects a drift.
  if(old.length!==now.length || old.some((x,i)=>
    x.text!==now[i].text ||
    before.destinations[i][0]!==after.destinations[i][0] ||
    before.destinations[i][1]!==after.destinations[i][1])) return null;
  return old.map((x,i)=>({
    line:now[i].line, name:x.text, definition:now[i].definition,
    before:x.url, after:now[i].url, moved:x.url!==now[i].url,
  }));
}

export function proposalProblem(input, file) {
  const links=compareLinks(loadGuide(input),loadGuide(file));
  const moved=links?.filter(x=>x.moved);
  if(!moved?.length)return '';
  const rows=[...new Set(moved.map(x=>'L'+x.line))].join(', ');
  // No submitted URLs or labels in a command-line error message.
  return ' Figures match, but '+moved.length+' ordinary link destination'+
    (moved.length===1?' changed':'s changed')+' at '+rows+'.';
}

// Only for the two public examples. A second proposal changes two definitions
// instead of two uses. Measure both with the same live, verified plate records.
export function contrast(input, proposal, counterexample, sheet) {
  const original=loadGuide(input),right=loadGuide(proposal),other=loadGuide(counterexample);
  const a=compare(original,sheet.plates), b=compare(right,sheet.plates), c=compare(other,sheet.plates);
  need(a.decision==='relink'&&b.decision==='match'&&c.decision==='match',
    'Both comparison proposals must pass the same figure check');
  const kept=compareLinks(original,right),links=compareLinks(original,other);
  need(kept?.length>0 && kept.every(x=>!x.moved) && links?.filter(x=>x.moved).length===2,
    'Expected two redirected downloads in the alternative proposal only');
  need(isDeepStrictEqual(original.records,right.records),'The safe proposal changed definitions');
  const before=original.source.split(/\r?\n/),after=other.source.split(/\r?\n/);
  const lines=[...new Set(links.filter(x=>x.moved).map(x=>x.definition))];
  need(lines.length===2&&lines.every(Number.isInteger)&&before.length===after.length&&
    before.every((s,i)=>(s!==after[i])===lines.includes(i+1)),'Expected only two definition edits');
  return {figures:b.readable,links,lines,alternative:sha(other.source),proposal:sha(right.source),
    submission:sha(original.source)};
}
