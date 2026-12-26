import {env} from 'cloudflare:workers'
import {randomBytes,createHash,scryptSync,timingSafeEqual} from 'node:crypto'
import {Buffer} from 'node:buffer'
import {z} from 'zod'
export const dynamic='force-dynamic'
const labels=['cardboard','glass','metal','paper','plastic','trash'] as const
const material=z.enum([...labels,'unknown','food','textile','vegetation','battery','footwear','electronics'])
const creds=z.object({username:z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,32}$/),password:z.string().min(10).max(128)})
const unit=z.number().finite().min(0).max(1)
const scan=z.object({id:z.string().uuid(),source:z.enum(['sample','batch','upload','camera','scene']),sample:z.string().regex(/^[a-z0-9]{0,24}$/),
  suggestion:z.enum(['','food','textile','vegetation','battery','footwear','electronics']).optional(),label:z.enum([...labels,'unknown']),score:unit,ms:z.number().nonnegative(),inference_ms:z.number().nonnegative(),
  scores:z.object({cardboard:unit,glass:unit,metal:unit,paper:unit,plastic:unit,trash:unit}),
  reason:z.enum(['','low','outside','uncertain','exposure','detail']),model:z.literal('4.0')})
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
const derive=(s:string,salt:string)=>scryptSync(s,salt,32,{N:16384,r:8,p:5})
function output(data:unknown,status=200,cookie?:string){
  const headers=new Headers({'cache-control':'no-store','X-Content-Type-Options':'nosniff'})
  if(cookie)headers.set('Set-Cookie',cookie)
  return Response.json(data,{headers,status})
}
const fail=(detail:string,status=400)=>output({detail},status)
async function route(req:Request){
  const url=new URL(req.url),op=req.method+' '+url.pathname.slice(5),db=env.DB!
  const sql=(q:string,...v:(string|number)[])=>db.prepare(q).bind(...v)
  const now=Date.now()
  const sid=digest(req.headers.get('cookie')?.match(/(?:^|;\s*)eco4=([0-9a-f]{64})/)?.[1]||'')
  const attrs='; Path=/; HttpOnly; SameSite=Strict'+(url.protocol==='https:'?'; Secure':'')
  if(req.method!=='GET'){
    if(req.headers.get('sec-fetch-site')==='cross-site'||req.headers.get('x-ecosort')!=='4')return fail('Request refused',403)
    if(Number(req.headers.get('content-length')||0)>4096)return fail('Request too large',413)
  }
  if(op==='POST register'||op==='POST login'){
    const key=digest((req.headers.get('cf-connecting-ip')||'preview')+Math.floor(now/60000))
    const rate=await sql('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits',key,now+120000).first<number>('hits')
    if(!rate||rate>12)return fail('Please wait a minute and try again.',429)
    const parsed=creds.safeParse(await req.json())
    if(!parsed.success)return fail('Use 3–32 letters, numbers or underscores and a 10–128 character password.',422)
    const {username,password}=parsed.data
    const old=await sql('SELECT salt,verifier FROM users WHERE name=?',username).first<{salt:string,verifier:string}>()
    const salt=old?.salt||randomBytes(16).toString('hex')
    const keyBytes=derive(password,salt)
    if(op==='POST register'){
      const saved=await sql('INSERT OR IGNORE INTO users VALUES(?,?,?)',username,salt,keyBytes.toString('hex')).run()
      if(!saved.meta.changes)return fail('Username unavailable. Choose another.',409)
    }else if(!old||!timingSafeEqual(keyBytes,Buffer.from(old.verifier,'hex')))return fail('Username or password is incorrect.',401)
    const token=randomBytes(32).toString('hex')
    await db.batch([sql('DELETE FROM sessions WHERE expires<=? OR id=?',now,sid),sql('DELETE FROM limits WHERE expires<=?',now),
                    sql('INSERT INTO sessions VALUES(?,?,?)',digest(token),username,now+86400000)])
    return output({username},200,'eco4='+token+'; Max-Age=86400'+attrs)
  }
  if(op==='POST logout'){
    await sql('DELETE FROM sessions WHERE id=?',sid).run()
    return output({},200,'eco4=; Max-Age=0'+attrs)
  }
  const owner=await sql('SELECT owner FROM sessions WHERE id=? AND expires>?',sid,now).first<string>('owner')
  if(op==='GET session')return output({username:owner})
  if(!owner)return fail('Sign in again to access your history.',401)
  if(op==='DELETE account'){
    await sql('DELETE FROM users WHERE name=?',owner).run()
    return output({},200,'eco4=; Max-Age=0'+attrs)
  }
  if(op==='GET history'){
    const offset=Math.max(0,Number(url.searchParams.get('offset'))||0)
    const list=await sql('SELECT s.payload,s.created,r.label FROM scans s LEFT JOIN reviews r ON s.id=r.id WHERE s.owner=? ORDER BY s.created DESC LIMIT 1000 OFFSET ?',owner,offset).all<{payload:string,created:string,label:string}>()
    return output(list.results.map(r=>({...JSON.parse(r.payload),created:r.created,...(r.label?{confirmed:r.label,decision:'reviewed'}:{})})))
  }
  if(op==='POST history'){
    const data=scan.safeParse(await req.json())
    if(!data.success)return fail('Invalid prediction.',422)
    const r=data.data,values=Object.values(r.scores)
    if(Math.abs(values.reduce((a,b)=>a+b,0)-1)>.0001||Math.abs(Math.max(...values)-r.score)>.0001)return fail('Invalid scores',422)
    const payload={...r,decision:r.reason||r.score<.8||r.label==='unknown'?'pending':'accepted'}
    const created=new Date().toISOString()
    const result=await sql('INSERT OR IGNORE INTO scans VALUES(?,?,?,?)',r.id,owner,created,JSON.stringify(payload)).run()
    return result.meta.changes?output({...payload,created}):fail('Already saved',409)
  }
  if(op==='DELETE history'){
    await sql('DELETE FROM scans WHERE owner=?',owner).run()
    return output({})
  }
  const id=url.pathname.split('/')[3]
  if(id&&op.startsWith('DELETE history/')){
    const r=await sql('DELETE FROM scans WHERE owner=? AND id=?',owner,id).run()
    return r.meta.changes?output({}):fail('Not found',404)
  }
  if(id&&op.startsWith('PUT history/')){
    const {label}=z.object({label:material}).parse(await req.json())
    const r=await sql('INSERT OR IGNORE INTO reviews SELECT id,?,? FROM scans WHERE owner=? AND id=?',label,new Date().toISOString(),owner,id).run()
    return r.meta.changes?output({confirmed:label,decision:'reviewed'}):fail('Missing or previously reviewed record.',409)
  }
  return fail('Not found',404)
}
async function handle(req:Request){
  try{return await route(req)}
  catch(e){
    if(e instanceof SyntaxError||e instanceof z.ZodError)return fail('Invalid request.',422)
    console.error('EcoSort request failed',e instanceof Error?e.name:'Unknown')
    return fail('Service unavailable. Try again shortly.',503)
  }
}
export {handle as GET,handle as POST,handle as DELETE,handle as PUT}
