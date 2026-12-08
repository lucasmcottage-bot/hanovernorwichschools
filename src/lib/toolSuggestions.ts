export type ToolSuggestion={view:'graphing'|'calculator'|'school';label:string;input:string;tool?:string;graphExpression?:string;calculatorExpression?:string};
export type ToolLaunch=ToolSuggestion&{id:string};
export function suggestTool(request:string):ToolSuggestion|null{
 const input=request.trim().slice(0,60000);if(!input)return null;
 const text=input.toLowerCase();
 if(/\b(?:don't|do not|without)\s+(?:use|open|make|create|graph|plot)\b/.test(text))return null;
 const action=/\b(?:make|create|generate|build|turn|convert|give|prepare|start|open|use|help|review|check|solve|draw|show|plot|graph|visualize|calculate)\b/.test(text);
 if(!action)return null;
 const school=(tool:string,label:string):ToolSuggestion=>({view:'school',tool,label,input});
 if(/\b(?:flash\s?cards|study cards)\b/.test(text))return school('Flashcards','Make flashcards');
 if(/\b(?:quiz|practice (?:test|exam)|multiple.choice test)\b/.test(text))return school('Practice test','Open quiz maker');
 if(/\b(?:study guide|study notes|revision guide)\b/.test(text))return school('Study guide','Make study guide');
 if(/\b(?:graph|plot|coordinate plane|graphing calculator)\b/.test(text)){
 const expr=input.match(/(?:\by\s*=|\bf\s*\(x\)\s*=)\s*([0-9xXπe+*/^().\s−²³-]+)(?=$|[?!,;]|\s+(?:please|on|and|for)\b)/i);
 return {view:'graphing',label:'Open graphing calculator',input,graphExpression:expr?'y='+expr[1].trim():undefined};
 }
 if(/\b(?:diagram|flowchart|concept map)\b/.test(text))return school('Diagrams','Open diagram maker');
 if(/\b(?:review|check|improve|edit)\b.*\b(?:essay|paragraph|writing|draft)\b/.test(text))return school('Essay review','Review writing');
 if(/\b(?:check|review)\b.*\b(?:homework|work|answer)\b/.test(text))return school('Homework check','Check homework');
 if(/\b(?:calculator|calculate|compute)\b/.test(text)){
 const expr=input.replace(/^(?:can you |please )*(?:calculate|compute|use (?:the )?calculator (?:to )?calculate)\s*/i,'').replace(/[?]$/,'').trim();
 return {view:'calculator',label:'Open calculator',input,calculatorExpression:/^[0-9πe+*/^().%\s−×÷²³-]+$/.test(expr)?expr:undefined};
 }
 return null;
}
