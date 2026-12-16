import { expect, it } from "vitest";
import { compactRequest } from "./context-compactor";

it("retains a dense full-length request and its final constraint", () => {
  const end = "\nNever send customer names to analytics.";
  const prompt = Array.from({length:500},(_,i)=>"Region "+i+" must support "+(i*20)+" requests per second.").join("\n").slice(0,12000-end.length)+end;
  const request = {prompt,preferredStack:"Go",cloudProvider:"AWS"};
  expect(prompt).toHaveLength(12000);
  expect(compactRequest(request)).toEqual({request});
});

it.each(["    preserve indentation", "~~~sql", "```json", "[repeat:1]"])("preserves literal samples containing %s", text => {
  const request = {prompt:"Design the following system\n\n"+text+"\n\nKeep spacing"};
  expect(compactRequest(request)).toEqual({request});
});
