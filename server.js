import express from 'express';
import {fileURLToPath} from 'node:url';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as c from './core.js';
import {mcpServer} from './mcp.js';
import {chat} from './agent.js';
export const app=express();app.use(express.json({limit:'50kb'}),express.static(fileURLToPath(new URL('public',import.meta.url))));
const h=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){res.headersSent?res.end():res.status(400).json({error:e.message})}};
const authed=fn=>h((req,res)=>{const u=c.auth(req.headers.authorization?.replace(/^Bearer /,''));return u?fn(u,req,res):res.status(401).json({error:'Unauthorized'})});
app.post('/api/signup',h((q,s)=>s.json({token:c.signup(q.body)})));
app.post('/api/login',h((q,s)=>s.json({token:c.login(q.body)})));
app.post('/api/eval/token',h((q,s)=>s.json({token:c.evalUser(q.body)})));
app.get('/api/restaurants/search',authed((u,q,s)=>{const f={...q.query};for(const k of['max_price','min_rating','max_eta_minutes','min_spice','max_spice'])if(f[k])f[k]=+f[k];f.veg_only=f.veg_only==='true';s.json(c.search(u,f))}));
app.get('/api/restaurants/:id/menu',authed((u,q,s)=>s.json(c.menu(u,q.params.id))));
app.get('/api/cart',authed((u,q,s)=>s.json(c.cart(u))));
app.get('/api/orders/:id',authed((u,q,s)=>s.json(c.track(u,{order_id:q.params.id}))));
app.post('/api/chat',authed(async(u,q,s)=>{
 s.set({'content-type':'text/event-stream','cache-control':'no-cache'});
 const emit=(event,data)=>s.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
 try{emit('reply',(await chat(u,String(q.body.message||''),emit)).reply)}catch(e){emit('reply',e.message)}
 s.end()}));
app.all('/mcp',authed(async(u,req,res)=>{
 const t=new StreamableHTTPServerTransport({sessionIdGenerator:undefined}),server=mcpServer(u);
 res.on('close',()=>{t.close();server.close()});await server.connect(t);await t.handleRequest(req,res,req.body)}));
if(process.argv[1]===fileURLToPath(import.meta.url))app.listen(process.env.PORT||3000,()=>console.log('http://localhost:'+(process.env.PORT||3000)));
