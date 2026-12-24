import assert from "node:assert/strict";
import test from "node:test";
import { scrubFamilyLink } from "../src/family/browserLink.ts";
const valid = "a".repeat(64);
function capture(pathname: string, hash: string, search = "") {
 const replacements: unknown[][] = [];
 const result= scrubFamilyLink({pathname,hash,search}, {replaceState: (...args: unknown[])=>{ replacements.push(args); }});
 return { result, replacements };
}
test("family fragment is accepted exactly, removed from URL and never put into browser state",()=>{
 assert.deepEqual(capture("/family", "#share="+valid), {result:{token:valid},replacements:[[null,"","/family"]]});
 assert.deepEqual(capture("/family/", "#share="+valid), {result:{token:valid},replacements:[[null,"","/family/"]]});
});
test("query-only and malformed fragments never provide a token; unrelated routes untouched",()=>{
 for(const [hash,search] of [["","?share="+valid],["#share="+valid+"&x=1",""],["#share="+valid.toUpperCase(),""],["#other", ""]])
  assert.deepEqual(capture("/family",hash,search),{result:{token:null},replacements:[[null,"","/family"]]});
 assert.deepEqual(capture("/trip", "#share="+valid), {result:null,replacements:[]});
 assert.deepEqual(capture("/family", ""), {result:null,replacements:[]});
});
