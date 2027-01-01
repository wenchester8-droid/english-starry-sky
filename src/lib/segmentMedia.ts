/** An internal adapter for textbook segment audio. Never fetch these opaque identifiers. */
const segments = new Map<string, { play:(rate:number)=>Promise<boolean>; stop:()=>void }>();
let active: { stop:()=>void } | undefined;
export function registerSegment(id:string, media:{play:(rate:number)=>Promise<boolean>;stop:()=>void}) { const url=`textbook-segment:${encodeURIComponent(id)}`; segments.set(url,media); return url; }
export const isSegment=(url:string|null|undefined)=>!!url?.startsWith('textbook-segment:');
export function stopSegment(){active?.stop();active=undefined;}
export async function playSegment(url:string,rate:number){const media=segments.get(url);if(!media)return 'unsupported' as const;active=media;try{return await media.play(rate)?'recorded' as const:'stopped' as const;}finally{if(active===media)active=undefined;}}
