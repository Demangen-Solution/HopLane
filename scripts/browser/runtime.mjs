import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
export async function launchBrowser(toolDir){
  const external=toolDir||process.env.PLAYWRIGHT_TOOL_DIR;
  const dir=external||dirname(fileURLToPath(import.meta.url));
  const requireTool=createRequire(resolve(dir,"package.json"));
  if(external){
    const pkg=requireTool("@sparticuz/chromium");
    const chromium=pkg.default??pkg;
    const {chromium:pw}=requireTool("playwright-core");
    return pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
  }
  const {chromium}=requireTool("playwright");
  return chromium.launch({headless:true});
}
