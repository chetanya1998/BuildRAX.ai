import { repositoryFileUrl, type RepositorySource } from "./source";

function plain(line: string) {
  return line.slice(0, 600).replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>|[*_`]/g, "").trim();
}

// Treat documentation as untrusted text. Never render its HTML or follow its links.
export function describeReadme(text: string) {
  const headings: {depth:number; title:string}[] = [];
  const intro: string[] = [];
  const tree: string[] = [];
  let fence = "";
  let inTree = false;
  for (const line of text.split(/\r?\n/)) {
    const marker = line.trimStart().match(/^```|^~~~/)?.[0];
    if (marker) {
      fence = fence ? "" : marker;
      inTree = false;
      continue;
    }
    if (/^\s*[│ |]*(?:├─|└─|\+--|\|--|`--)/.test(line)) inTree = true;
    if (!line.trim()) inTree = false;
    if (inTree && tree.length < 60) tree.push(line.slice(0,160));
    if (fence || inTree) continue;
    const heading = line.match(/^(#{1,6})\s+(.+)/);
    if (heading) {
      if (headings.length < 60) headings.push({depth:heading[1].length,title:plain(heading[2])});
      continue;
    }
    const value = plain(line);
    if (intro.length < 3 && value.length > 24 && !/^(?:https?:|\[|[|#>]|[-+] |\$ |!)/.test(value)) intro.push(value);
  }
  return {intro:intro.join(" ").slice(0,560), headings, tree:tree.join("\n")};
}

export function repositoryReview(source: RepositorySource, files: RepositorySource["files"]) {
  const evidence = (path:string) => ({path, url:repositoryFileUrl(source.location, source.revision, path)});
  const readme = source.files.find(file => /(?:^|\/)readme\.md$/i.test(file.path));
  return {
    revision:source.revision,
    readme:readme && {...evidence(readme.path), ...describeReadme(readme.text)},
    files:files.map(file => evidence(file.path)).sort((a,b)=>a.path.localeCompare(b.path)),
  };
}
