export function actionTitle(title:string) {
  const match=title.match(/^(.+?) API · (GET|POST|PUT|DELETE|PATCH) (.+)$/);
  if(!match) return title;
  const [,area,method,path]=match;
  if(path==="/") return method==="POST" ? "Submit a "+area : "Open the "+area+" page";
  if(path.endsWith("/login")) return "Sign in";
  if(path.endsWith("/follow")) return method==="DELETE"?"Unfollow a profile":"Follow a profile";
  if(path.endsWith("/favorite")) return method==="DELETE"?"Remove from favorites":"Save to favorites";
  const item=path.split("/").filter(p=>p && !p.startsWith(":")).pop()?.replace(/[-_]/g," ") ?? area;
  const verb=method==="POST"?"Create":method==="DELETE"?"Remove":method==="GET"?"View":"Update";
  return verb+" "+(method==="GET" && !path.split("/").at(-1)?.startsWith(":")?item:item.replace(/s$/,""));
}
