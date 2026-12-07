import { registerHooks } from 'node:module';
import { readFileSync,existsSync } from 'node:fs';
import { fileURLToPath,pathToFileURL } from 'node:url';
import path from 'node:path';
import ts from 'typescript';
registerHooks({
  resolve(specifier,context,nextResolve){
    if((specifier.startsWith('.')||specifier.startsWith('file:'))&&context.parentURL){
      const url=new URL(specifier,context.parentURL);
      if(!path.extname(url.pathname))for(const ext of ['.ts','.tsx','/index.ts'])if(existsSync(fileURLToPath(new URL(url.href+ext))))return {url:url.href+ext,shortCircuit:true};
    }
    return nextResolve(specifier,context);
  },
  load(url,context,nextLoad){
    if(/\.tsx?$/.test(url))return {format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{fileName:fileURLToPath(url),compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText};
    return nextLoad(url,context);
  }
});
const target=path.resolve(process.argv[2]);process.argv.splice(1,1);process.argv[1]=target;
await import(pathToFileURL(target).href);
